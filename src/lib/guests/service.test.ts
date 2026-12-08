import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { reservation } from "@/db/schema";
import * as calendar from "@/lib/calendar/service";
import * as customers from "@/lib/customers/service";
import * as reservations from "@/lib/reservations/service";
import { baseReservation, dataCustomer, newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import * as s from "./service";

let c: Scenario;
let customerId: number;
let id: number;

const person = (name: string, extra = {}) => ({ name, document: "", birthDate: "", ...extra });
const guests = (reservationId: number) => c.db.select().from(reservation).where(eq(reservation.id, reservationId)).get()!.guests;
const detail = (actor = c.owner, reservationId = id) => ok(reservations.getReservationDetail(c.db, actor, reservationId)).reservation;

beforeEach(() => {
  c = newScenario();
  customerId = ok(customers.createCustomer(c.db, c.owner, dataCustomer("Maria Souza", { birthDate: "1990-02-01", idCard: "RG-SECRETO", address: "Rua Secreta" }))).id;
  id = ok(calendar.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-10", "2026-12-12", { customerId }))).id;
});

describe("acompanhantes", () => {
  it("o número de hóspedes sobe quando a lista passa dele e não desce ao remover", () => {
    ok(s.addCompanion(c.db, c.manager, id, person("João")));
    expect(guests(id)).toBe(2);
    const ana = ok(s.addCompanion(c.db, c.manager, id, person("Ana"))).id;
    expect(guests(id)).toBe(3);
    ok(s.removeCompanion(c.db, c.manager, ana));
    expect(guests(id)).toBe(3);
  });

  it("o número de hóspedes pode ser corrigido, sem ficar menor que a lista", () => {
    const car = { carPlate: "", carModel: "", customerNotStaying: false };
    ok(s.saveStayDetails(c.db, c.owner, id, { ...car, guests: 1 }));
    expect(guests(id)).toBe(1);
    ok(s.addCompanion(c.db, c.owner, id, person("João")));
    expect(s.saveStayDetails(c.db, c.owner, id, { ...car, guests: 1 }).ok).toBe(false);
    expect(s.saveStayDetails(c.db, c.owner, id, { ...car, guests: 0 }).ok).toBe(false);
    ok(s.saveStayDetails(c.db, c.owner, id, { ...car, guests: 4 }));
    expect(guests(id)).toBe(4);
  });

  it("Cliente que não vai se hospedar sai da lista e da contagem", () => {
    ok(s.saveStayDetails(c.db, c.owner, id, { carPlate: " abc1d23 ", carModel: "Onix", customerNotStaying: true }));
    ok(s.addCompanion(c.db, c.owner, id, person("Pai")));
    ok(s.addCompanion(c.db, c.owner, id, person("Mãe")));
    expect(guests(id)).toBe(2);
    const text = detail().guestList!.text;
    expect(text).not.toContain("Maria Souza");
    expect(text).toContain("placa ABC1D23");
  });

  it("recusa sem nome e com nascimento no futuro", () => {
    expect(s.addCompanion(c.db, c.owner, id, person(" "))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.addCompanion(c.db, c.owner, id, person("A", { birthDate: "2999-01-01" }))).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("Equipe lê a lista com documentos, mas não grava nem vê o resto do Cliente", () => {
    const joao = ok(s.addCompanion(c.db, c.owner, id, person("João", { document: "999" }))).id;
    expect(s.addCompanion(c.db, c.staff, id, person("X")).ok).toBe(false);
    expect(s.updateCompanion(c.db, c.staff, joao, person("X")).ok).toBe(false);
    expect(s.removeCompanion(c.db, c.staff, joao).ok).toBe(false);
    expect(s.saveStayDetails(c.db, c.staff, id, { carPlate: "", carModel: "", customerNotStaying: true }).ok).toBe(false);
    // Equipe só enxerga imóveis liberados.
    expect(reservations.getReservationDetail(c.db, c.staff, id).ok).toBe(false);
    ok(calendar.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    const d = detail(c.staff);
    expect(d.guestList!.holder).toEqual({ name: "Maria Souza", document: "123.456.789-09", birthDate: "1990-02-01" });
    expect(d.guestList!.companions).toMatchObject([{ name: "João", document: "999" }]);
    expect(d.guestList!.canRepeat).toBe(false);
    expect(JSON.stringify(d)).not.toMatch(/SECRETO|Secreta|99999|Chega tarde/);
  });

  it("repete os acompanhantes da última estadia do Cliente, só numa lista vazia", () => {
    ok(s.addCompanion(c.db, c.owner, id, person("João", { document: "999" })));
    const next = ok(calendar.createReservation(c.db, c.owner, baseReservation(c.houseId, "2027-01-10", "2027-01-12", { customerId }))).id;
    expect(detail(c.owner, next).guestList!.canRepeat).toBe(true);
    ok(s.repeatPreviousCompanions(c.db, c.owner, next));
    expect(s.companionsOf(c.db, next)).toMatchObject([{ name: "João", document: "999" }]);
    expect(s.repeatPreviousCompanions(c.db, c.owner, next).ok).toBe(false);
    expect(detail(c.owner, next).guestList!.canRepeat).toBe(false);
  });

  it("a busca de clientes também acha pelo nome do acompanhante", () => {
    ok(s.addCompanion(c.db, c.owner, id, person("João Pereira")));
    const found = ok(customers.listCustomers(c.db, c.owner, "joao")).customers;
    expect(found).toMatchObject([{ name: "Maria Souza", companionMatch: "João Pereira" }]);
    expect(ok(customers.listCustomers(c.db, c.owner, "maria")).customers[0].companionMatch).toBeNull();
    expect(ok(customers.customerProfile(c.db, c.owner, customerId)).reservations[0].companions).toEqual(["João Pereira"]);
  });

  it("grava o CPF dos acompanhantes com máscara", () => {
    ok(s.addCompanion(c.db, c.owner, id, person("João", { document: "12345678909" })));
    expect(s.companionsOf(c.db, id)[0].document).toBe("123.456.789-09");
  });

  it("ligar um Cliente a uma reserva com acompanhantes conta o titular", () => {
    const alone = ok(calendar.createReservation(c.db, c.owner, baseReservation(c.houseId, "2027-02-10", "2027-02-12", { guests: 1 }))).id;
    ok(s.addCompanion(c.db, c.owner, alone, person("João")));
    expect(guests(alone)).toBe(1);
    ok(customers.linkCustomer(c.db, c.owner, alone, customerId));
    expect(guests(alone)).toBe(2);
  });

  it("recusa Cliente com nascimento inválido ou no futuro", () => {
    for (const birthDate of ["1990-02-31", "2999-01-01"]) {
      expect(customers.createCustomer(c.db, c.owner, dataCustomer("X", { birthDate }))).toMatchObject({ ok: false, reason: "invalid" });
      expect(customers.updateCustomer(c.db, c.owner, customerId, dataCustomer("X", { birthDate }))).toMatchObject({ ok: false, reason: "invalid" });
    }
  });

  it("trocar o Cliente zera a marca de 'não vai se hospedar'", () => {
    ok(s.saveStayDetails(c.db, c.owner, id, { carPlate: "", carModel: "", customerNotStaying: true }));
    const other = ok(customers.createCustomer(c.db, c.owner, dataCustomer("Outro"))).id;
    ok(customers.linkCustomer(c.db, c.owner, id, other));
    expect(detail().guestList!.customerNotStaying).toBe(false);
  });
});
