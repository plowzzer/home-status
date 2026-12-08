import { beforeEach, describe, expect, it } from "vitest";
import * as cal from "@/lib/calendar/service";
import * as customers from "@/lib/customers/service";
import * as messages from "@/lib/messages/service";
import { dataCustomer, newScenario, ok, baseReservation, type Scenario } from "@/lib/testing/helpers";
import * as s from "./service";

let c: Scenario;
let reservationId: number;
let customerId: number;

beforeEach(() => {
  c = newScenario();
  customerId = ok(customers.createCustomer(c.db, c.owner, dataCustomer("Maria Souza"))).id;
  reservationId = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-20", "2026-12-27", { customerId, guests: 4, grossAmountCents: 210000 }))).id;
});

describe("Desistência", () => {
  const withdraw = (actor = c.owner, extra = {}) =>
    cal.registerCancellation(c.db, actor, reservationId, { cancelledBy: "guest", date: "2026-12-01", retainedAmountCents: 50000, ...extra });

  it("guarda quem desistiu, quando e o valor retido, e a reserva fica no histórico", () => {
    ok(withdraw());
    const d = ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation;
    expect(d.cancelled).toBe(true);
    expect(d.cancellation).toEqual({ cancelledBy: "guest", date: "2026-12-01", retainedAmountCents: 50000 });
  });

  it("libera as datas para nova reserva", () => {
    ok(withdraw());
    expect(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-20", "2026-12-27")).ok).toBe(true);
  });

  it("aceita desistência do anfitrião e da plataforma sem valor retido", () => {
    ok(cal.registerCancellation(c.db, c.manager, reservationId, { cancelledBy: "platform", date: "2026-12-01", retainedAmountCents: 0 }));
    const d = ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation;
    expect(d.cancellation?.cancelledBy).toBe("platform");
    expect(d.cancellation?.retainedAmountCents).toBe(0);
  });

  it("recusa valor retido maior que o valor bruto, quem inválido e data inválida", () => {
    expect(withdraw(c.owner, { retainedAmountCents: 210001 })).toMatchObject({ ok: false, reason: "invalid" });
    expect(withdraw(c.owner, { cancelledBy: "vizinho" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(withdraw(c.owner, { date: "2026-02-31" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation.cancelled).toBe(false);
  });

  it("não desiste duas vezes", () => {
    ok(withdraw());
    expect(withdraw()).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("Equipe não registra desistência", () => {
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    expect(withdraw(c.staff)).toMatchObject({ ok: false, reason: "no_permission" });
  });

  it("o calendário mostra a desistência para o Gestor e nunca para a Equipe", () => {
    ok(withdraw());
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    const month = { year: 2026, month: 12 };
    const manager = ok(cal.monthReservations(c.db, c.manager, c.houseId, month)).reservations[0];
    expect(manager.cancellation).toEqual({ cancelledBy: "guest", date: "2026-12-01", retainedAmountCents: 50000 });
    const staff = ok(cal.monthReservations(c.db, c.staff, c.houseId, month));
    expect(staff.reservations[0].cancellation).toBeUndefined();
    expect(JSON.stringify(staff)).not.toMatch(/50000|210000|amount|retained|cancellation/i);
  });

  it("reserva cancelada na Fase 2, sem registro de quem desistiu, continua legível", () => {
    // Simula o dado antigo: estado cancelado sem os campos novos.
    c.db.$client.prepare("UPDATE reservation SET state = 'cancelled' WHERE id = ?").run(reservationId);
    const d = ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation;
    expect(d.cancelled).toBe(true);
    expect(d.cancellation).toEqual({ cancelledBy: null, date: null, retainedAmountCents: 0 });
  });
});

describe("Anotações", () => {
  it("ficam datadas, com o autor, da mais recente para a mais antiga", () => {
    ok(s.addNote(c.db, c.owner, reservationId, "Combinado: chega às 22h", new Date("2026-12-01T10:00:00Z")));
    ok(s.addNote(c.db, c.manager, reservationId, "  Pediu berço  ", new Date("2026-12-02T10:00:00Z")));
    const notes = ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation.notes!;
    expect(notes.map((n) => [n.text, n.author])).toEqual([
      ["Pediu berço", "User manager"],
      ["Combinado: chega às 22h", "User owner"],
    ]);
    expect(notes[0].createdAt).toEqual(new Date("2026-12-02T10:00:00Z"));
  });

  it("recusa texto vazio ou longo demais e reserva inexistente", () => {
    expect(s.addNote(c.db, c.owner, reservationId, "   ")).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.addNote(c.db, c.owner, reservationId, "x".repeat(2001))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.addNote(c.db, c.owner, 999, "oi")).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("Equipe não lê nem escreve anotações", () => {
    ok(s.addNote(c.db, c.owner, reservationId, "segredo combinado"));
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    expect(s.addNote(c.db, c.staff, reservationId, "tentando")).toMatchObject({ ok: false, reason: "no_permission" });
    const d = ok(s.getReservationDetail(c.db, c.staff, reservationId)).reservation;
    expect(d.notes).toBeUndefined();
    expect(JSON.stringify(d)).not.toMatch(/segredo/);
  });

  it("remove a anotação, mas só quem pode escrever", () => {
    const id = ok(s.addNote(c.db, c.owner, reservationId, "apagar")).id;
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    expect(s.removeNote(c.db, c.staff, id)).toMatchObject({ ok: false, reason: "no_permission" });
    ok(s.removeNote(c.db, c.manager, id));
    expect(ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation.notes).toEqual([]);
    expect(s.removeNote(c.db, c.owner, id)).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("anotações acompanham a reserva no histórico depois da desistência", () => {
    ok(s.addNote(c.db, c.owner, reservationId, "combinado antes"));
    ok(cal.registerCancellation(c.db, c.owner, reservationId, { cancelledBy: "guest", date: "2026-12-01", retainedAmountCents: 0 }));
    expect(ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation.notes).toHaveLength(1);
  });
});

describe("detalhe da reserva e visibilidade", () => {
  it("Dono vê tudo: valor, contato do cliente e documento", () => {
    const d = ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation;
    expect(d.grossAmountCents).toBe(210000);
    expect(d.customer).toEqual({ id: customerId, name: "Maria Souza" });
    expect(d.customerDetails).toMatchObject({ phone: "(11) 99999-0000", document: "123.456.789-09" });
  });

  it("Equipe do imóvel vê datas, canal e nome, e nada de valor, contato ou dados do cliente fora da Lista de hóspedes", () => {
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    const d = ok(s.getReservationDetail(c.db, c.staff, reservationId)).reservation;
    expect(d).toMatchObject({ checkIn: "2026-12-20", checkOut: "2026-12-27", guests: 4, customer: { name: "Maria Souza" } });
    expect(JSON.stringify(d)).not.toMatch(/210000|99999|Chega tarde|amount|customerDetails|phone/i);
  });

  it("Equipe sem o imóvel liberado recebe 'não encontrado', não 'sem permissão'", () => {
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.apartmentId]));
    expect(s.getReservationDetail(c.db, c.staff, reservationId)).toMatchObject({ ok: false, reason: "not_found" });
    expect(s.getReservationDetail(c.db, c.owner, 999)).toMatchObject({ ok: false, reason: "not_found" });
  });
});

describe("Modelos de mensagem", () => {
  const template = (text: string, extra: Partial<{ propertyId: number; title: string }> = {}) =>
    messages.createTemplate(c.db, c.owner, { propertyId: c.houseId, title: "Boas-vindas", text, ...extra });

  it("a reserva mostra os modelos do imóvel já preenchidos", () => {
    ok(template("Olá, {nome}! {imovel}: entrada {entrada} às {checkin}, saída {saida} às {checkout}. {hospedes} hóspedes, {noites} noites."));
    const m = ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation.messages!;
    expect(m).toHaveLength(1);
    expect(m[0].text).toBe("Olá, Maria Souza! Casa da Praia: entrada 20/12/2026 às 15:00, saída 27/12/2026 às 11:00. 4 hóspedes, 7 noites.");
  });

  it("sem cliente a mensagem usa 'hóspede'", () => {
    const without = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2027-01-10", "2027-01-12")));
    ok(template("Oi, {nome}!"));
    expect(ok(s.getReservationDetail(c.db, c.owner, without.id)).reservation.messages![0].text).toBe("Oi, hóspede!");
  });

  it("modelo de outro imóvel não aparece", () => {
    ok(template("do apartamento", { propertyId: c.apartmentId }));
    expect(ok(s.getReservationDetail(c.db, c.owner, reservationId)).reservation.messages).toEqual([]);
  });

  it("só Dono e Gestor escrevem; Equipe nem vê os modelos", () => {
    expect(messages.createTemplate(c.db, c.staff, { propertyId: c.houseId, title: "x", text: "y" })).toMatchObject({ ok: false, reason: "no_permission" });
    ok(messages.createTemplate(c.db, c.manager, { propertyId: c.houseId, title: "Do gestor", text: "text" }));
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    expect(messages.listTemplates(c.db, c.staff)).toMatchObject({ ok: false, reason: "no_permission" });
    const d = ok(s.getReservationDetail(c.db, c.staff, reservationId)).reservation;
    expect(d.messages).toBeUndefined();
  });

  it("valida título, texto e imóvel", () => {
    expect(template("   ")).toMatchObject({ ok: false, reason: "invalid" });
    expect(template("ok", { title: " " })).toMatchObject({ ok: false, reason: "invalid" });
    expect(template("ok", { title: "t".repeat(81) })).toMatchObject({ ok: false, reason: "invalid" });
    expect(template("x".repeat(4001))).toMatchObject({ ok: false, reason: "invalid" });
    expect(template("ok", { propertyId: 999 })).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("avisa de campo desconhecido, mas salva", () => {
    const r = ok(template("Oi {nome}, sua senha é {senha_wifi}"));
    expect(r.warning).toMatch(/\{senha_wifi\}/);
    expect(ok(template("Oi {nome}")).warning).toBeUndefined();
  });

  it("edita e remove", () => {
    const id = ok(template("antigo")).id;
    ok(messages.updateTemplate(c.db, c.manager, id, { title: "Novo título", text: "novo {nome}" }));
    expect(ok(messages.listTemplates(c.db, c.owner, c.houseId)).templates[0]).toMatchObject({ title: "Novo título", text: "novo {nome}" });
    expect(messages.updateTemplate(c.db, c.owner, id, { title: "", text: "x" })).toMatchObject({ ok: false, reason: "invalid" });
    ok(messages.removeTemplate(c.db, c.manager, id));
    expect(ok(messages.listTemplates(c.db, c.owner)).templates).toEqual([]);
    expect(messages.removeTemplate(c.db, c.owner, id)).toMatchObject({ ok: false, reason: "not_found" });
  });
});

describe("lista de reservas", () => {
  const TODAY = "2026-12-10";
  const list = (actor: Parameters<typeof s.listReservations>[1], scope: s.ReservationScope, propertyId?: number) =>
    ok(s.listReservations(c.db, actor, { scope, today: TODAY, propertyId })).reservations;

  it("separa próximas, passadas e canceladas", () => {
    const past = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-01", "2026-12-05"))).id;
    const cancelled = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2027-01-10", "2027-01-12"))).id;
    ok(cal.registerCancellation(c.db, c.owner, cancelled, { cancelledBy: "host", date: "2026-12-02", retainedAmountCents: 1000 }));
    expect(list(c.owner, "upcoming").map((r) => r.id)).toEqual([reservationId]);
    expect(list(c.owner, "past").map((r) => r.id)).toEqual([past]);
    const [gone] = list(c.owner, "cancelled");
    expect(gone).toMatchObject({ id: cancelled, cancellation: { cancelledBy: "host", date: "2026-12-02", retainedAmountCents: 1000 } });
  });

  it("uma reserva que termina hoje já é passada", () => {
    const ending = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-08", "2026-12-10"))).id;
    expect(list(c.owner, "past").map((r) => r.id)).toEqual([ending]);
  });

  it("filtra por imóvel e ordena as próximas pela entrada", () => {
    const apartment = ok(cal.createReservation(c.db, c.owner, baseReservation(c.apartmentId, "2026-12-15", "2026-12-17"))).id;
    expect(list(c.owner, "upcoming").map((r) => r.id)).toEqual([apartment, reservationId]);
    expect(list(c.owner, "upcoming", c.apartmentId).map((r) => r.id)).toEqual([apartment]);
  });

  it("Equipe só vê os imóveis liberados e nenhum valor", () => {
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.apartmentId, "2026-12-15", "2026-12-17")));
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    const staffList = list(c.staff, "upcoming");
    expect(staffList.map((r) => r.id)).toEqual([reservationId]);
    expect(staffList[0].customer?.name).toBe("Maria Souza");
    expect(JSON.stringify(staffList)).not.toMatch(/210000|grossAmountCents|retained/);
  });

  it("quem não pode ler reservas recebe 'sem permissão'", () => {
    const nobody = { id: 999, role: "visitor" as never };
    expect(s.listReservations(c.db, nobody, { scope: "upcoming", today: TODAY })).toMatchObject({ ok: false, reason: "no_permission" });
  });
});
