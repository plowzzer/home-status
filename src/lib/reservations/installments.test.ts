import { beforeEach, describe, expect, it } from "vitest";
import * as cal from "@/lib/calendar/service";
import * as finance from "@/lib/finance/service";
import { baseReservation, newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import { getReservationDetail } from "./service";

let c: Scenario;
let id: number;

beforeEach(() => {
  c = newScenario();
  id = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2027-03-15", "2027-07-15", { monthlyAmountCents: 300000 }))).id;
});

const detail = (actor = c.owner) => ok(getReservationDetail(c.db, actor, id, new Date("2027-05-01T12:00:00Z"))).reservation;
const categoryId = (name: string) => ok(finance.listCategories(c.db, c.owner)).categories.find((x) => x.name === name)!.id;
const receive = (amountCents: number, category: string) =>
  ok(finance.createEntry(c.db, c.owner, { date: "2027-03-15", amountCents, categoryId: categoryId(category), propertyId: null, reservationId: id, note: "" }));
const stay = (checkOut: string, extra: Partial<cal.StayData> = {}): cal.StayData => ({
  checkOut,
  grossAmountCents: 0,
  monthlyAmountCents: 300000,
  ...extra,
  installments: extra.installments ?? detail().installments!.map(({ dueDate, amountCents }) => ({ dueDate, amountCents })),
});

describe("pagamento mensal", () => {
  it("nasce com uma parcela por mês e o Valor bruto somado", () => {
    expect(detail()).toMatchObject({ grossAmountCents: 1200000, balanceCents: 1200000, monthlyAmountCents: 300000 });
    expect(detail().installments!.map((i) => [i.dueDate, i.status])).toEqual([
      ["2027-03-15", "late"],
      ["2027-04-15", "late"],
      ["2027-05-15", "upcoming"],
      ["2027-06-15", "upcoming"],
    ]);
  });

  it("recusa um contrato com parcelas demais", () => {
    const r = cal.createReservation(c.db, c.owner, baseReservation(c.apartmentId, "2027-01-01", "2037-02-01", { monthlyAmountCents: 100 }));
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("o que entra quita da mais antiga; o Recebimento à parte não quita nem abate", () => {
    receive(400000, "Aluguel");
    receive(18000, "Recebimento à parte");
    expect(detail().balanceCents).toBe(800000);
    expect(detail().installments!.slice(0, 2).map((i) => i.remainingCents)).toEqual([0, 200000]);
    expect(ok(finance.getReservationFinance(c.db, c.owner, id)).finance).toMatchObject({ receivedCents: 400000, extraCents: 18000 });
    expect(ok(finance.getReport(c.db, c.owner, { year: 2027 })).totals.revenueCents).toBe(418000);
  });

  it("o Recebimento à parte exige reserva", () => {
    const r = finance.createEntry(c.db, c.owner, { date: "2027-03-15", amountCents: 100, categoryId: categoryId("Recebimento à parte"), propertyId: null, reservationId: null, note: "" });
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("a Equipe não recebe parcelas nem valores", () => {
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    expect(detail(c.staff).installments).toBeUndefined();
    expect(detail(c.staff).monthlyAmountCents).toBeUndefined();
  });
});

describe("mudar a saída", () => {
  it("saindo antes, o valor é a soma do que ficou e as datas liberam", () => {
    ok(cal.updateStay(c.db, c.owner, id, stay("2027-04-30", { installments: [{ dueDate: "2027-03-15", amountCents: 300000 }, { dueDate: "2027-04-15", amountCents: 150000 }] })));
    expect(detail()).toMatchObject({ checkOut: "2027-04-30", grossAmountCents: 450000 });
    expect(detail().installments).toHaveLength(2);
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2027-04-30", "2027-05-05")));
  });

  it("não estende por cima de outra reserva, e então nada muda", () => {
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2027-07-20", "2027-07-25")));
    expect(cal.updateStay(c.db, c.owner, id, stay("2027-07-22", { installments: [] }))).toMatchObject({ ok: false, reason: "conflict" });
    expect(detail()).toMatchObject({ checkOut: "2027-07-15", grossAmountCents: 1200000 });
    expect(detail().installments).toHaveLength(4);
  });

  it("sem parcelas vale o valor digitado, e dá para passar a ser mensal depois", () => {
    const other = ok(cal.createReservation(c.db, c.owner, baseReservation(c.apartmentId, "2027-03-01", "2027-03-10", { grossAmountCents: 90000 }))).id;
    ok(cal.updateStay(c.db, c.owner, other, { checkOut: "2027-03-12", grossAmountCents: 110000, installments: [], monthlyAmountCents: 0 }));
    expect(ok(getReservationDetail(c.db, c.owner, other)).reservation).toMatchObject({ checkOut: "2027-03-12", grossAmountCents: 110000, installments: [] });
    ok(cal.updateStay(c.db, c.owner, other, { checkOut: "2027-05-01", grossAmountCents: 0, installments: [{ dueDate: "2027-03-01", amountCents: 200000 }], monthlyAmountCents: 200000 }));
    expect(ok(getReservationDetail(c.db, c.owner, other)).reservation).toMatchObject({ grossAmountCents: 200000, monthlyAmountCents: 200000 });
  });

  it("recusa cancelada, saída antes da entrada, parcela inválida e quem não pode", () => {
    expect(cal.updateStay(c.db, c.staff, id, stay("2027-08-01"))).toMatchObject({ ok: false, reason: "no_permission" });
    expect(cal.updateStay(c.db, c.owner, id, stay("2027-03-15"))).toMatchObject({ ok: false, reason: "invalid" });
    expect(cal.updateStay(c.db, c.owner, id, stay("2027-07-15", { installments: [{ dueDate: "2027-03-15", amountCents: 0 }] }))).toMatchObject({ ok: false, reason: "invalid" });
    ok(cal.registerCancellation(c.db, c.owner, id, { cancelledBy: "guest", date: "2027-03-01", retainedAmountCents: 0 }));
    expect(cal.updateStay(c.db, c.owner, id, stay("2027-08-01", { installments: [] }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(detail().installments).toBeUndefined();
  });
});
