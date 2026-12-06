import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { customer, reservation } from "@/db/schema";
import * as cal from "@/lib/calendar/service";
import { dataCustomer, newScenario, ok, baseReservation, type Scenario } from "@/lib/testing/helpers";
import * as s from "./service";

let c: Scenario;

beforeEach(() => {
  c = newScenario();
});

describe("cadastro de clientes", () => {
  it("Dono e Gestor cadastram e editam; Equipe não", () => {
    const id = ok(s.createCustomer(c.db, c.manager, dataCustomer("Maria Souza"))).id;
    ok(s.updateCustomer(c.db, c.owner, id, dataCustomer("Maria S. Lima", { contact: "maria@x.com" })));
    expect(s.createCustomer(c.db, c.staff, dataCustomer("X"))).toMatchObject({ ok: false, reason: "no_permission" });
    expect(s.updateCustomer(c.db, c.staff, id, dataCustomer("Y"))).toMatchObject({ ok: false, reason: "no_permission" });
    const profile = ok(s.customerProfile(c.db, c.owner, id));
    expect(profile.customer).toMatchObject({ name: "Maria S. Lima", contact: "maria@x.com" });
  });

  it("valida nome obrigatório e tamanhos", () => {
    expect(s.createCustomer(c.db, c.owner, dataCustomer("  "))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createCustomer(c.db, c.owner, dataCustomer("A".repeat(121)))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createCustomer(c.db, c.owner, dataCustomer("A", { remarks: "x".repeat(1001) }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.updateCustomer(c.db, c.owner, 999, dataCustomer("A"))).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("guarda a marca 'não aceitar de novo'", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Fulano", { doNotAcceptAgain: true }))).id;
    expect(ok(s.customerProfile(c.db, c.owner, id)).customer.doNotAcceptAgain).toBe(true);
  });

  it("não detecta duplicados: dois clientes com o mesmo nome são permitidos", () => {
    ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria Souza")));
    expect(s.createCustomer(c.db, c.owner, dataCustomer("Maria Souza")).ok).toBe(true);
    expect(ok(s.listCustomers(c.db, c.owner, "maria")).customers).toHaveLength(2);
  });
});

describe("busca por nome", () => {
  beforeEach(() => {
    for (const n of ["José da Silva", "Maria Souza", "Ana Souza Lima"]) ok(s.createCustomer(c.db, c.owner, dataCustomer(n)));
  });

  it("acha sem acento, sem maiúscula e por qualquer parte", () => {
    expect(ok(s.listCustomers(c.db, c.owner, "jose")).customers.map((x) => x.name)).toEqual(["José da Silva"]);
    expect(ok(s.listCustomers(c.db, c.manager, "SOUZA")).customers.map((x) => x.name)).toEqual(["Ana Souza Lima", "Maria Souza"]);
    expect(ok(s.listCustomers(c.db, c.owner, "lima ana")).customers.map((x) => x.name)).toEqual(["Ana Souza Lima"]);
  });

  it("sem busca lista todos em ordem de nome", () => {
    expect(ok(s.listCustomers(c.db, c.owner)).customers.map((x) => x.name)).toEqual(["Ana Souza Lima", "José da Silva", "Maria Souza"]);
  });

  it("opções para o seletor só trazem id, nome e marca", () => {
    const options = s.customerOptions(c.db, c.owner);
    expect(options).toHaveLength(3);
    expect(Object.keys(options[0]).sort()).toEqual(["doNotAcceptAgain", "id", "name"]);
    expect(JSON.stringify(options)).not.toMatch(/999|123\.456|Chega tarde/);
  });
});

describe("Equipe nunca vê dados de cliente", () => {
  it("não lista, não abre a ficha e não recebe opções", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria"))).id;
    expect(s.listCustomers(c.db, c.staff)).toMatchObject({ ok: false, reason: "no_permission" });
    expect(s.customerProfile(c.db, c.staff, id)).toMatchObject({ ok: false, reason: "no_permission" });
    expect(s.customerOptions(c.db, c.staff)).toEqual([]);
  });

  it("no calendário a Equipe vê só o nome do cliente da reserva, sem contato nem documento", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria Souza"))).id;
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { customerId: id })));
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    const month = ok(cal.monthReservations(c.db, c.staff, c.houseId, { year: 2026, month: 12 }));
    expect(month.reservations[0].customer).toEqual({ id, name: "Maria Souza" });
    const json = JSON.stringify(month);
    expect(json).not.toMatch(/99999|123\.456|Chega tarde|contact|document|remarks|doNotAccept/i);
  });
});

describe("cliente ligado à reserva", () => {
  it("reserva pode existir sem cliente", () => {
    const r = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12")));
    expect(c.db.select().from(reservation).where(eq(reservation.id, r.id)).get()?.customerId).toBeNull();
  });

  it("cria a reserva com um cliente existente", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria"))).id;
    const r = ok(cal.createReservation(c.db, c.manager, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { customerId: id })));
    expect(c.db.select().from(reservation).where(eq(reservation.id, r.id)).get()?.customerId).toBe(id);
    expect(r.warning).toBeUndefined();
  });

  it("cliente marcado 'não aceitar de novo' cria a reserva, mas com aviso", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Fulano Problema", { doNotAcceptAgain: true }))).id;
    const r = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { customerId: id })));
    expect(r.warning).toMatch(/Fulano Problema/);
    expect(r.warning).toMatch(/não aceitar de novo/);
  });

  it("aviso de cliente e aviso de estadia mínima aparecem juntos", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Fulano", { doNotAcceptAgain: true }))).id;
    ok(cal.createAdjustment(c.db, c.owner, { propertyId: c.houseId, firstNight: "2026-12-10", lastNight: "2026-12-20", priceCents: 50000, minimumStay: 5 }));
    const r = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { customerId: id })));
    expect(r.warning).toMatch(/não aceitar de novo/);
    expect(r.warning).toMatch(/estadia mínima/);
  });

  it("cliente inexistente recusa a reserva", () => {
    expect(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { customerId: 999 }))).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("cria o cliente novo junto com a reserva", () => {
    const r = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { newCustomer: { name: " Joana ", contact: "joana@x.com" } })));
    const row = c.db.select().from(reservation).where(eq(reservation.id, r.id)).get()!;
    expect(c.db.select().from(customer).where(eq(customer.id, row.customerId!)).get()).toMatchObject({ name: "Joana", contact: "joana@x.com" });
  });

  it("reserva em conflito não deixa cliente novo órfão", () => {
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-15")));
    const r = cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-12", "2026-12-14", { newCustomer: { name: "Joana" } }));
    expect(r).toMatchObject({ ok: false, reason: "conflict" });
    expect(c.db.select().from(customer).all()).toHaveLength(0);
  });

  it("Equipe não cria reserva, com ou sem cliente", () => {
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    expect(cal.createReservation(c.db, c.staff, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { newCustomer: { name: "X" } }))).toMatchObject({ ok: false, reason: "no_permission" });
    expect(c.db.select().from(customer).all()).toHaveLength(0);
  });

  it("vincula e desvincula o cliente de uma reserva existente", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria"))).id;
    const r = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12")));
    ok(s.linkCustomer(c.db, c.manager, r.id, id));
    expect(c.db.select().from(reservation).where(eq(reservation.id, r.id)).get()?.customerId).toBe(id);
    ok(s.linkCustomer(c.db, c.manager, r.id, null));
    expect(c.db.select().from(reservation).where(eq(reservation.id, r.id)).get()?.customerId).toBeNull();
    expect(s.linkCustomer(c.db, c.staff, r.id, id)).toMatchObject({ ok: false, reason: "no_permission" });
    expect(s.linkCustomer(c.db, c.owner, r.id, 999)).toMatchObject({ ok: false, reason: "not_found" });
    expect(s.linkCustomer(c.db, c.owner, 999, id)).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("vincular cliente marcado devolve o aviso", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Fulano", { doNotAcceptAgain: true }))).id;
    const r = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12")));
    expect(ok(s.linkCustomer(c.db, c.owner, r.id, id)).warning).toMatch(/não aceitar de novo/);
  });
});

describe("ficha com histórico", () => {
  it("mostra as reservas do cliente da mais recente para a mais antiga, com desistência e valor retido", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria"))).id;
    const a = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-11-01", "2026-11-04", { customerId: id, grossAmountCents: 90000 })));
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.apartmentId, "2026-12-10", "2026-12-12", { customerId: id, grossAmountCents: 40000 })));
    ok(cal.registerCancellation(c.db, c.owner, a.id, { cancelledBy: "guest", date: "2026-10-20", retainedAmountCents: 20000 }));
    const profile = ok(s.customerProfile(c.db, c.owner, id));
    expect(profile.reservations.map((r) => [r.property, r.cancelled])).toEqual([
      ["Apartamento", false],
      ["Casa da Praia", true],
    ]);
    expect(profile.reservations[1].cancellation).toEqual({ cancelledBy: "guest", date: "2026-10-20", retainedAmountCents: 20000 });
  });

  it("conta as reservas na lista", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria"))).id;
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { customerId: id })));
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-20", "2026-12-22", { customerId: id })));
    expect(ok(s.listCustomers(c.db, c.owner)).customers[0].reservations).toBe(2);
  });
});

describe("estadias e canal mais usado", () => {
  it("conta só as estadias não canceladas e acha o canal mais usado, na lista e na ficha", () => {
    const id = ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria"))).id;
    const stay = (checkIn: string, checkOut: string, channelId: number) =>
      ok(cal.createReservation(c.db, c.owner, { ...baseReservation(c.houseId, checkIn, checkOut, { customerId: id }), channelId })).id;
    stay("2026-10-01", "2026-10-03", 3);
    stay("2026-11-01", "2026-11-03", 1);
    stay("2026-12-01", "2026-12-03", 1);
    const cancelled = stay("2026-12-10", "2026-12-12", 3);
    ok(cal.registerCancellation(c.db, c.owner, cancelled, { cancelledBy: "guest", date: "2026-12-02", retainedAmountCents: 0 }));
    const item = ok(s.listCustomers(c.db, c.owner)).customers[0];
    expect(item).toMatchObject({ reservations: 4, stays: 3, topChannel: cal.listChannels(c.db).find((x) => x.id === 1)!.name });
    expect(ok(s.customerProfile(c.db, c.owner, id)).topChannel).toBe(item.topChannel);
  });

  it("cliente sem estadias não tem canal", () => {
    ok(s.createCustomer(c.db, c.owner, dataCustomer("Maria")));
    expect(ok(s.listCustomers(c.db, c.owner)).customers[0]).toMatchObject({ stays: 0, topChannel: null });
  });
});
