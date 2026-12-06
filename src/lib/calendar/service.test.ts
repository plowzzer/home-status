import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/db/client";
import { applyMigrations } from "@/db/migrate";
import { user } from "@/db/schema";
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
  db = createDb(":memory:");
  applyMigrations(db);
  owner = newUser("owner", "dono@x.com");
  manager = newUser("manager", "gestor@x.com");
  staff = newUser("staff", "equipe@x.com");
  houseId = ok(s.createProperty(db, owner, { name: "Casa da Praia", checkinTime: "15:00", checkoutTime: "11:00", basePriceCents: 30000 })).id;
  apartmentId = ok(s.createProperty(db, owner, { name: "Apartamento", checkinTime: "14:00", checkoutTime: "10:00", basePriceCents: 20000 })).id;
});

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
