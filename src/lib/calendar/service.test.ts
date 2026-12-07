import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb, type Db } from "@/db/client";
import { applyMigrations } from "@/db/migrate";
import { eq } from "drizzle-orm";
import { note as noteTable, reservation as reservationTable, user } from "@/db/schema";
import * as pricing from "@/lib/pricing/service";
import type { Role } from "@/lib/access/policies";
import * as s from "./service";

let db: Db;
let owner: s.Actor;
let manager: s.Actor;
let staff: s.Actor;
let houseId: number;
let apartmentId: number;

function newUser(role: Role, email: string): s.Actor {
  const u = db.insert(user).values({ name: role, email, passwordHash: "x", role, createdAt: new Date() }).returning().get();
  return { id: u.id, role };
}

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error("esperava ok: " + JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
}

const reservation = (propertyId: number, checkIn: string, checkOut: string, extra: Partial<s.ReservationData> = {}): s.ReservationData => ({
  propertyId,
  channelId: 1,
  checkIn,
  checkOut,
  guests: 2,
  grossAmountCents: null,
  ...extra,
});

const CANCELLATION = { cancelledBy: "guest", date: "2026-12-01", retainedAmountCents: 0 };

beforeEach(() => {
  vi.stubEnv("TZ", "America/Sao_Paulo"); // `todayOf` lê o fuso do ambiente
  db = createDb(":memory:");
  applyMigrations(db);
  owner = newUser("owner", "dono@x.com");
  manager = newUser("manager", "gestor@x.com");
  staff = newUser("staff", "equipe@x.com");
  houseId = ok(s.createProperty(db, owner, { name: "Casa da Praia", checkinTime: "15:00", checkoutTime: "11:00", basePriceCents: 30000 })).id;
  apartmentId = ok(s.createProperty(db, owner, { name: "Apartamento", checkinTime: "14:00", checkoutTime: "10:00", basePriceCents: 20000 })).id;
});

afterEach(() => vi.unstubAllEnvs());

describe("imóveis e quem os vê", () => {
  it("só o Dono cadastra imóvel", () => {
    const r = s.createProperty(db, manager, { name: "X", checkinTime: "15:00", checkoutTime: "11:00", basePriceCents: 1000 });
    expect(r).toMatchObject({ ok: false, reason: "no_permission" });
    expect(s.createProperty(db, staff, { name: "X", checkinTime: "15:00", checkoutTime: "11:00", basePriceCents: 1000 }).ok).toBe(false);
  });

  it("valida nome, horários e preço", () => {
    expect(s.createProperty(db, owner, { name: " ", checkinTime: "15:00", checkoutTime: "11:00", basePriceCents: 1000 })).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createProperty(db, owner, { name: "A", checkinTime: "25:00", checkoutTime: "11:00", basePriceCents: 1000 })).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createProperty(db, owner, { name: "A", checkinTime: "15:00", checkoutTime: "11:00", basePriceCents: 0 })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("Dono e Gestor veem todos, com preço-base", () => {
    expect(s.listProperties(db, manager).map((i) => [i.name, i.basePriceCents])).toEqual([
      ["Apartamento", 20000],
      ["Casa da Praia", 30000],
    ]);
  });

  it("Equipe vê só os imóveis liberados e nunca o preço-base", () => {
    expect(s.listProperties(db, staff)).toEqual([]);
    ok(s.setStaffProperties(db, owner, staff.id, [apartmentId]));
    const list = s.listProperties(db, staff);
    expect(list.map((i) => i.name)).toEqual(["Apartamento"]);
    expect(JSON.stringify(list)).not.toMatch(/price|cents|20000/i);
    expect(s.staffProperties(db, staff.id)).toEqual([apartmentId]);
  });

  it("só o Dono libera imóveis, e só para quem é Equipe", () => {
    expect(s.setStaffProperties(db, manager, staff.id, [apartmentId])).toMatchObject({ ok: false, reason: "no_permission" });
    expect(s.setStaffProperties(db, owner, manager.id, [apartmentId])).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("imóvel desativado some das listas normais", () => {
    ok(s.updateProperty(db, owner, apartmentId, { active: false }));
    expect(s.listProperties(db, owner).map((i) => i.name)).toEqual(["Casa da Praia"]);
    expect(s.listProperties(db, owner, { includeInactive: true })).toHaveLength(2);
  });
});

describe("reservations", () => {
  it("sugere o valor pelo calendário quando não é informado", () => {
    ok(s.createAdjustment(db, owner, { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-31", priceCents: 55000, minimumStay: null }));
    const r = ok(s.createReservation(db, owner, reservation(houseId, "2026-12-19", "2026-12-22")));
    const list = ok(s.monthReservations(db, owner, houseId, { year: 2026, month: 12 }));
    expect(list.reservations.find((x) => x.id === r.id)?.grossAmountCents).toBe(30000 + 55000 + 55000);
  });

  it("aceita valor informado, inclusive diferente do sugerido", () => {
    const r = ok(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-12", { grossAmountCents: 41000 })));
    expect(ok(s.monthReservations(db, owner, houseId, { year: 2026, month: 12 })).reservations.find((x) => x.id === r.id)?.grossAmountCents).toBe(41000);
  });

  it("Gestor lança reserva; Equipe não", () => {
    expect(s.createReservation(db, manager, reservation(houseId, "2026-12-10", "2026-12-12")).ok).toBe(true);
    expect(s.createReservation(db, staff, reservation(houseId, "2026-12-14", "2026-12-16"))).toMatchObject({ ok: false, reason: "no_permission" });
  });

  it("recusa sobreposição, mas aceita sair e entrar no mesmo dia", () => {
    ok(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-15")));
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-14", "2026-12-16"))).toMatchObject({ ok: false, reason: "conflict" });
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-15", "2026-12-18")).ok).toBe(true);
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-08", "2026-12-10")).ok).toBe(true);
  });

  it("imóveis diferentes não se atrapalham", () => {
    ok(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-15")));
    expect(s.createReservation(db, owner, reservation(apartmentId, "2026-12-10", "2026-12-15")).ok).toBe(true);
  });

  it("reserva cancelada libera as datas e continua no histórico", () => {
    const r = ok(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-15")));
    ok(s.registerCancellation(db, owner, r.id, CANCELLATION));
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-15")).ok).toBe(true);
    const inMonth = ok(s.monthReservations(db, owner, houseId, { year: 2026, month: 12 })).reservations;
    expect(inMonth.find((x) => x.id === r.id)?.cancelled).toBe(true);
  });

  it("não cancela duas vezes nem reserva inexistente", () => {
    const r = ok(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-15")));
    ok(s.registerCancellation(db, owner, r.id, CANCELLATION));
    expect(s.registerCancellation(db, owner, r.id, CANCELLATION)).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.registerCancellation(db, owner, 999, CANCELLATION)).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("valida datas, hóspedes, canal e imóvel", () => {
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-15", "2026-12-15"))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-12", { guests: 0 }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-12", { channelId: 99 }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createReservation(db, owner, reservation(999, "2026-12-10", "2026-12-12"))).toMatchObject({ ok: false, reason: "not_found" });
    ok(s.updateProperty(db, owner, apartmentId, { active: false }));
    expect(s.createReservation(db, owner, reservation(apartmentId, "2026-12-10", "2026-12-12"))).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("avisa, sem bloquear, quando a estadia é menor que o mínimo do ajuste", () => {
    ok(s.createAdjustment(db, owner, { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-31", priceCents: 55000, minimumStay: 5 }));
    const r = ok(s.createReservation(db, owner, reservation(houseId, "2026-12-22", "2026-12-24")));
    expect(r.warning).toMatch(/5 noites/);
    expect(ok(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-12"))).warning).toBeUndefined();
  });
});

describe("blocks", () => {
  it("bloqueio sobre reserva existente é recusado; reserva sobre bloqueio também", () => {
    ok(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-15")));
    expect(s.createBlock(db, owner, { propertyId: houseId, firstNight: "2026-12-12", lastNight: "2026-12-13", reason: "obra" })).toMatchObject({ ok: false, reason: "conflict" });
    ok(s.createBlock(db, owner, { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-22", reason: "obra" }));
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-21", "2026-12-23"))).toMatchObject({ ok: false, reason: "conflict" });
  });

  it("a última noite do bloqueio é inclusiva: a saída seguinte fica livre", () => {
    ok(s.createBlock(db, owner, { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-22", reason: "" }));
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-23", "2026-12-25")).ok).toBe(true);
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-22", "2026-12-24"))).toMatchObject({ ok: false, reason: "conflict" });
  });

  it("remover o bloqueio libera as datas; Equipe não bloqueia", () => {
    const b = ok(s.createBlock(db, owner, { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-22", reason: "" }));
    expect(s.createBlock(db, staff, { propertyId: houseId, firstNight: "2026-12-01", lastNight: "2026-12-02", reason: "" })).toMatchObject({ ok: false, reason: "no_permission" });
    ok(s.removeBlock(db, owner, b.id));
    expect(s.createReservation(db, owner, reservation(houseId, "2026-12-20", "2026-12-23")).ok).toBe(true);
  });
});

describe("ajustes de preço", () => {
  it("só quem vê preços os cria (Dono e Gestor); Equipe não", () => {
    const data = { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-31", priceCents: 55000, minimumStay: null };
    expect(s.createAdjustment(db, manager, data).ok).toBe(true);
    expect(s.createAdjustment(db, staff, data)).toMatchObject({ ok: false, reason: "no_permission" });
  });

  it("valida período, preço e mínimo", () => {
    const base = { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-31", priceCents: 55000, minimumStay: null };
    expect(s.createAdjustment(db, owner, { ...base, lastNight: "2026-12-19" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createAdjustment(db, owner, { ...base, priceCents: 0 })).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createAdjustment(db, owner, { ...base, minimumStay: 0 })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("recusa preço da noite acima de R$ 1.000.000,00", () => {
    const base = { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-31", minimumStay: null };
    expect(s.createAdjustment(db, owner, { ...base, priceCents: 100_000_000 }).ok).toBe(true);
    const r = s.createAdjustment(db, owner, { ...base, priceCents: 100_000_001 });
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
    expect(!r.ok && r.message.replace(/\u00a0/g, " ")).toBe("O preço da noite não pode passar de R$ 1.000.000,00.");
  });

  it("remover o ajuste volta ao preço-base", () => {
    const a = ok(s.createAdjustment(db, owner, { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-31", priceCents: 55000, minimumStay: null }));
    expect(ok(s.monthCalendar(db, owner, houseId, { year: 2026, month: 12 })).days[19].priceCents).toBe(55000);
    ok(s.removeAdjustment(db, owner, a.id));
    expect(ok(s.monthCalendar(db, owner, houseId, { year: 2026, month: 12 })).days[19].priceCents).toBe(30000);
  });
});

describe("calendário por papel", () => {
  beforeEach(() => {
    ok(s.createAdjustment(db, owner, { propertyId: apartmentId, firstNight: "2026-12-20", lastNight: "2026-12-31", priceCents: 77700, minimumStay: 4 }));
    ok(s.createReservation(db, owner, reservation(apartmentId, "2026-12-28", "2027-01-03", { grossAmountCents: 123456 })));
    ok(s.createBlock(db, owner, { propertyId: apartmentId, firstNight: "2026-12-05", lastNight: "2026-12-06", reason: "pintura" }));
    ok(s.setStaffProperties(db, owner, staff.id, [apartmentId]));
  });

  it("Dono vê ocupação, preços e valor da reserva", () => {
    const c = ok(s.monthCalendar(db, owner, apartmentId, { year: 2026, month: 12 }));
    expect(c.days[29].night?.type).toBe("reservation");
    expect(c.days[19].priceCents).toBe(77700);
    expect(c.reservations[0].grossAmountCents).toBe(123456);
    expect(c.adjustments?.[0].priceCents).toBe(77700);
  });

  it("Equipe vê a ocupação, mas nenhum valor, em lugar nenhum da resposta", () => {
    const c = ok(s.monthCalendar(db, staff, apartmentId, { year: 2026, month: 12 }));
    expect(c.days[29].night?.type).toBe("reservation");
    expect(c.blocks[0].reason).toBe("pintura");
    const text = JSON.stringify(c);
    expect(text).not.toMatch(/123456|77700|20000|price|amount|cents/i);
    expect(c.adjustments).toBeUndefined();
  });

  it("Equipe não abre imóvel que não foi liberado", () => {
    expect(s.monthCalendar(db, staff, houseId, { year: 2026, month: 12 })).toMatchObject({ ok: false, reason: "not_found" });
    expect(s.monthReservations(db, staff, houseId, { year: 2026, month: 12 })).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("reserva que cruza o mês aparece nos dois meses", () => {
    const dec = ok(s.monthCalendar(db, owner, apartmentId, { year: 2026, month: 12 }));
    const jan = ok(s.monthCalendar(db, owner, apartmentId, { year: 2027, month: 1 }));
    expect(dec.reservations).toHaveLength(1);
    expect(jan.reservations).toHaveLength(1);
    expect(jan.days[0].night?.type).toBe("reservation");
    expect(jan.days[2].night).toBeNull();
    expect(jan.days[2].checkOuts).toHaveLength(1);
  });

  it("a linha do tempo junta os imóveis visíveis e respeita o papel", () => {
    expect(ok(s.timeline(db, owner, [houseId, apartmentId], { year: 2026, month: 12 })).properties.map((i) => i.property.name)).toEqual(["Casa da Praia", "Apartamento"]);
    const asStaff = ok(s.timeline(db, staff, [houseId, apartmentId], { year: 2026, month: 12 }));
    expect(asStaff.properties.map((i) => i.property.name)).toEqual(["Apartamento"]);
    expect(JSON.stringify(asStaff)).not.toMatch(/price|amount|cents|77700/i);
  });
});

describe("estado da reserva", () => {
  it("deriva Concluída da data de saída", () => {
    expect(s.reservationState({ cancelled: false, checkOut: "2026-12-10" }, "2026-12-09")).toBe("confirmed");
    expect(s.reservationState({ cancelled: false, checkOut: "2026-12-10" }, "2026-12-10")).toBe("completed");
    expect(s.reservationState({ cancelled: true, checkOut: "2026-12-10" }, "2026-12-20")).toBe("cancelled");
  });
});

describe("calendário por período", () => {
  it("cobre um período que cruza o mês, com ocupação e preço por noite", () => {
    ok(s.createReservation(db, owner, reservation(houseId, "2026-12-30", "2027-01-03")));
    const r = s.periodCalendar(db, owner, [houseId], "2026-12-28", "2027-01-11");
    const [house] = r.properties;
    expect(house.days).toHaveLength(14);
    expect(house.days[0].date).toBe("2026-12-28");
    expect(house.days[13].date).toBe("2027-01-10");
    expect(house.days.filter((d) => d.night?.type === "reservation").map((d) => d.date)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(house.days[0].priceCents).toBeGreaterThan(0);
    expect(house.reservations).toHaveLength(1);
  });

  it("não traz reservas que terminam no primeiro dia nem as que começam no dia seguinte ao fim", () => {
    ok(s.createReservation(db, owner, reservation(houseId, "2026-12-20", "2026-12-28")));
    ok(s.createReservation(db, owner, reservation(houseId, "2027-01-11", "2027-01-13")));
    expect(s.periodCalendar(db, owner, [houseId], "2026-12-28", "2027-01-11").properties[0].reservations).toEqual([]);
  });

  it("Equipe só recebe os imóveis liberados e nenhum preço", () => {
    ok(s.setStaffProperties(db, owner, staff.id, [houseId]));
    const r = s.periodCalendar(db, staff, [houseId, apartmentId], "2026-12-28", "2027-01-11");
    expect(r.properties.map((p) => p.property.id)).toEqual([houseId]);
    expect(r.properties[0].days.every((d) => d.priceCents === undefined)).toBe(true);
  });

  it("lista os ajustes de preço de um imóvel, só para quem vê preços", () => {
    ok(s.createAdjustment(db, owner, { propertyId: houseId, firstNight: "2026-12-24", lastNight: "2026-12-26", priceCents: 70000, minimumStay: 3 }));
    expect(ok(s.listAdjustments(db, manager, houseId)).adjustments).toMatchObject([{ start: "2026-12-24", end: "2026-12-27", priceCents: 70000, minimumStay: 3 }]);
    ok(s.setStaffProperties(db, owner, staff.id, [houseId]));
    expect(s.listAdjustments(db, staff, houseId)).toMatchObject({ ok: false, reason: "no_permission" });
  });
});

describe("anotação inicial da reserva", () => {
  it("grava a anotação junto com a reserva, com o autor", () => {
    const { id } = ok(s.createReservation(db, owner, reservation(houseId, "2026-12-20", "2026-12-22", { note: "  Chega às 18h  " })));
    const rows = db.select().from(noteTable).where(eq(noteTable.reservationId, id)).all();
    expect(rows).toMatchObject([{ text: "Chega às 18h", authorId: owner.id }]);
  });

  it("sem anotação, não cria linha vazia", () => {
    const { id } = ok(s.createReservation(db, owner, reservation(houseId, "2026-12-20", "2026-12-22", { note: "   " })));
    expect(db.select().from(noteTable).where(eq(noteTable.reservationId, id)).all()).toEqual([]);
  });
});

describe("resumo da nova reserva", () => {
  const preview = (checkIn: string, checkOut: string, actor = owner, propertyId = houseId) => s.previewReservation(db, actor, { propertyId, checkIn, checkOut });

  it("conta as noites, sugere o valor e diz que as datas estão livres", () => {
    const { preview: p } = ok(preview("2026-12-22", "2026-12-27"));
    expect(p.nights).toBe(5);
    expect(p.free).toBe(true);
    expect(p.suggestion?.totalCents).toBe(5 * 30000);
    expect(p.suggestion?.perNightCents).toBe(30000);
  });

  it("soma os preços quando há ajuste no meio do período", () => {
    ok(s.createAdjustment(db, owner, { propertyId: houseId, firstNight: "2026-12-24", lastNight: "2026-12-25", priceCents: 60000, minimumStay: null }));
    const { preview: p } = ok(preview("2026-12-22", "2026-12-27"));
    expect(p.suggestion).toEqual({ totalCents: 3 * 30000 + 2 * 60000, perNightCents: null });
  });

  it("avisa de conflito com reserva ou bloqueio, mas deixa sair e entrar no mesmo dia", () => {
    ok(s.createReservation(db, owner, reservation(houseId, "2026-12-22", "2026-12-27")));
    expect(ok(preview("2026-12-25", "2026-12-28")).preview).toMatchObject({ free: false });
    expect(ok(preview("2026-12-25", "2026-12-28")).preview.conflict).toMatch(/reserva/);
    expect(ok(preview("2026-12-27", "2026-12-29")).preview.free).toBe(true);
    ok(s.createBlock(db, owner, { propertyId: houseId, firstNight: "2026-12-30", lastNight: "2026-12-31", reason: "" }));
    expect(ok(preview("2026-12-29", "2027-01-02")).preview.conflict).toMatch(/bloqueio/);
  });

  it("avisa quando a estadia é menor que o mínimo do ajuste", () => {
    ok(s.createAdjustment(db, owner, { propertyId: houseId, firstNight: "2026-12-20", lastNight: "2026-12-31", priceCents: 55000, minimumStay: 5 }));
    expect(ok(preview("2026-12-22", "2026-12-24")).preview.minimumStay).toBe(5);
    expect(ok(preview("2026-12-22", "2026-12-28")).preview.minimumStay).toBeUndefined();
  });

  it("recusa datas inválidas e quem não pode lançar reservas", () => {
    expect(preview("2026-12-27", "2026-12-22").ok).toBe(false);
    expect(preview("2026-12-22", "2026-12-27", staff).ok).toBe(false);
  });
});

describe("preço com regras por dia da semana", () => {
  const today = new Date("2026-12-06T15:00:00Z"); // domingo 6/12 em São Paulo
  const weekendRule = (over: Partial<pricing.RuleInput> = {}) =>
    ok(pricing.createPriceRule(db, owner, houseId, { weekdays: [5, 6], kind: "percent", value: 10, effectiveFrom: "2026-12-06", ...over }, today));

  it("a reserva sem valor digitado sugere cada noite com a regra: sexta e sábado +10%", () => {
    weekendRule();
    // entrada quinta 10, saída domingo 13: quinta 30000 + sexta 33000 + sábado 33000
    const { id } = ok(s.createReservation(db, owner, reservation(houseId, "2026-12-10", "2026-12-13"), today));
    expect(db.select().from(reservationTable).where(eq(reservationTable.id, id)).get()?.grossAmountCents).toBe(96000);
  });

  it("o Ajuste de preço da data vence a regra", () => {
    weekendRule();
    ok(s.createAdjustment(db, owner, { propertyId: houseId, firstNight: "2026-12-12", lastNight: "2026-12-12", priceCents: 55000, minimumStay: null }));
    const { preview } = ok(s.previewReservation(db, owner, { propertyId: houseId, checkIn: "2026-12-11", checkOut: "2026-12-13" }, today));
    expect(preview.suggestion?.totalCents).toBe(33000 + 55000);
  });

  it("uma mudança agendada só vale para reservas lançadas a partir da data", () => {
    const rule = weekendRule();
    ok(pricing.changePriceRule(db, owner, rule.id, { weekdays: [5, 6], kind: "percent", value: 20, effectiveFrom: "2026-12-20" }, today));
    const range = { propertyId: houseId, checkIn: "2026-12-25", checkOut: "2026-12-27" }; // sexta e sábado, depois da vigência
    // lançada hoje: ainda usa +10%, mesmo para uma noite depois de 20/12
    expect(ok(s.previewReservation(db, owner, range, today)).preview.suggestion?.totalCents).toBe(2 * 33000);
    // lançada em 21/12: usa +20%
    expect(ok(s.previewReservation(db, owner, range, new Date("2026-12-21T15:00:00Z"))).preview.suggestion?.totalCents).toBe(2 * 36000);
  });

  it("o calendário mostra o preço de uma reserva lançada hoje e não destaca a noite da regra", () => {
    weekendRule();
    const { days } = ok(s.monthCalendar(db, owner, houseId, { year: 2026, month: 12 }, today));
    const friday = days.find((d) => d.date === "2026-12-11")!;
    const monday = days.find((d) => d.date === "2026-12-14")!;
    expect(friday.priceCents).toBe(33000);
    expect(friday.withAdjustment).toBe(false);
    expect(monday.priceCents).toBe(30000);
  });

  it("Equipe não recebe preço nenhum, nem o da regra", () => {
    weekendRule();
    ok(s.setStaffProperties(db, owner, staff.id, [houseId]));
    const { properties } = s.periodCalendar(db, staff, [houseId], "2026-12-10", "2026-12-14", today);
    expect(properties[0].days.every((d) => d.priceCents === undefined)).toBe(true);
  });
});

describe("periodCalendar e a saída no primeiro dia", () => {
  it("só traz a reserva que sai no primeiro dia quando pedido, para desenhar a manhã dela", () => {
    ok(s.createReservation(db, owner, reservation(houseId, "2026-12-08", "2026-12-10")));
    const ids = (departures: boolean) => s.periodCalendar(db, owner, [houseId], "2026-12-10", "2026-12-17", new Date(), departures).properties[0].reservations.length;
    expect(ids(false)).toBe(0);
    expect(ids(true)).toBe(1);
  });
});
