import { beforeEach, describe, expect, it } from "vitest";
import * as cal from "@/lib/calendar/service";
import * as reservations from "@/lib/reservations/service";
import { baseReservation, newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import * as s from "./service";

let c: Scenario;
let reservationId: number;

beforeEach(() => {
  c = newScenario();
  // Canal 1 = Airbnb.
  reservationId = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-20", "2026-12-27", { grossAmountCents: 100000 }))).id;
});

const categories = () => ok(s.listCategories(c.db, c.owner)).categories;
const categoryId = (name: string) => categories().find((x) => x.name === name)!.id;
const entry = (extra: Partial<s.EntryData> = {}): s.EntryData => ({
  date: "2026-12-07",
  amountCents: 12000,
  categoryId: categoryId("Limpeza"),
  propertyId: null,
  reservationId: null,
  note: "",
  ...extra,
});
const payout = (extra = {}) => s.registerPayout(c.db, c.owner, reservationId, { date: "2026-12-21", receivedCents: 85000, feeCents: 15000, ...extra });
const finance = () => ok(s.getReservationFinance(c.db, c.owner, reservationId)).finance;

describe("categorias", () => {
  it("nascem com a lista do plano, separadas por sentido", () => {
    const names = (direction: "in" | "out") => categories().filter((x) => x.direction === direction).map((x) => x.name).sort();
    expect(names("in")).toEqual(["Aluguel", "Outras receitas", "Recebimento à parte"]);
    expect(names("out")).toEqual(["Condomínio", "Devolução ao hóspede", "Impostos", "Limpeza", "Manutenção", "Outros", "Serviços", "Taxa de plataforma", "Utensílios"]);
  });

  it("o Dono cria, renomeia e remove as que não estão em uso", () => {
    const id = ok(s.createCategory(c.db, c.owner, { name: "  Jardim ", direction: "out" })).id;
    ok(s.renameCategory(c.db, c.owner, id, "Jardinagem"));
    expect(categories().find((x) => x.id === id)?.name).toBe("Jardinagem");
    ok(s.removeCategory(c.db, c.owner, id));
    expect(categories().some((x) => x.id === id)).toBe(false);
  });

  it("não repete nome no mesmo sentido, nem mudando acento ou maiúscula", () => {
    expect(s.createCategory(c.db, c.owner, { name: "condominio", direction: "out" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.renameCategory(c.db, c.owner, categoryId("Outros"), "LIMPEZA")).toMatchObject({ ok: false, reason: "invalid" });
    ok(s.createCategory(c.db, c.owner, { name: "Outros", direction: "in" }));
    // Salvar sem mudar o nome não é repetição.
    ok(s.renameCategory(c.db, c.owner, categoryId("Limpeza"), "Limpeza"));
  });

  it("recusa nome vazio ou longo demais", () => {
    expect(s.createCategory(c.db, c.owner, { name: "  ", direction: "out" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createCategory(c.db, c.owner, { name: "a".repeat(61), direction: "out" })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("as que as contas usam podem mudar de nome, mas não podem ser removidas", () => {
    for (const name of ["Aluguel", "Taxa de plataforma", "Devolução ao hóspede"]) {
      expect(s.removeCategory(c.db, c.owner, categoryId(name))).toMatchObject({ ok: false, reason: "invalid" });
    }
    ok(s.renameCategory(c.db, c.owner, categoryId("Aluguel"), "Repasse"));
    ok(payout());
    expect(finance().balanceCents).toBe(0);
  });

  it("categoria com lançamento não pode ser removida", () => {
    ok(s.createEntry(c.db, c.owner, entry()));
    expect(s.removeCategory(c.db, c.owner, categoryId("Limpeza"))).toMatchObject({ ok: false, reason: "invalid" });
    expect(categories().find((x) => x.name === "Limpeza")?.inUse).toBe(true);
  });
});

describe("Lançamentos", () => {
  const list = (options = {}) => ok(s.listEntries(c.db, c.owner, options));

  it("guarda um lançamento geral, com o sentido vindo da categoria", () => {
    ok(s.createEntry(c.db, c.owner, entry({ note: " faxina " })));
    expect(list().entries).toEqual([
      expect.objectContaining({ date: "2026-12-07", amountCents: 12000, direction: "out", note: "faxina", property: null, reservation: null }),
    ]);
  });

  it("ligado a uma reserva, o imóvel é o dela, mesmo que se informe outro", () => {
    ok(s.createEntry(c.db, c.owner, entry({ reservationId, propertyId: c.apartmentId })));
    expect(list().entries[0].property?.id).toBe(c.houseId);
    expect(list().entries[0].reservation).toMatchObject({ id: reservationId, channel: "Airbnb" });
  });

  it("recusa categoria, imóvel ou reserva que não existem", () => {
    expect(s.createEntry(c.db, c.owner, entry({ categoryId: 999 }))).toMatchObject({ ok: false });
    expect(s.createEntry(c.db, c.owner, entry({ propertyId: 999 }))).toMatchObject({ ok: false });
    expect(s.createEntry(c.db, c.owner, entry({ reservationId: 999 }))).toMatchObject({ ok: false });
  });

  it("taxa e devolução precisam de reserva", () => {
    expect(s.createEntry(c.db, c.owner, entry({ categoryId: categoryId("Taxa de plataforma") }))).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createEntry(c.db, c.owner, entry({ categoryId: categoryId("Devolução ao hóspede") }))).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("filtra por mês e por imóvel, ou só os gerais", () => {
    ok(s.createEntry(c.db, c.owner, entry({ date: "2026-11-30" })));
    ok(s.createEntry(c.db, c.owner, entry({ date: "2026-12-01", propertyId: c.houseId })));
    ok(s.createEntry(c.db, c.owner, entry({ date: "2026-12-31" })));
    const month = { year: 2026, month: 12 };
    expect(list({ month }).entries.map((e) => e.date)).toEqual(["2026-12-31", "2026-12-01"]);
    expect(list({ month, propertyId: c.houseId }).entries).toHaveLength(1);
    expect(list({ month, propertyId: null }).entries.map((e) => e.date)).toEqual(["2026-12-31"]);
    expect(list({ month }).totals).toMatchObject({ expenseCents: 24000, resultCents: -24000 });
  });

  it("edita e remove", () => {
    const id = ok(s.createEntry(c.db, c.owner, entry())).id;
    ok(s.updateEntry(c.db, c.owner, id, entry({ amountCents: 500, categoryId: categoryId("Outras receitas") })));
    expect(list().entries[0]).toMatchObject({ amountCents: 500, direction: "in" });
    ok(s.removeEntry(c.db, c.owner, id));
    expect(list().entries).toEqual([]);
    expect(s.removeEntry(c.db, c.owner, id)).toMatchObject({ ok: false, reason: "not_found" });
    expect(s.updateEntry(c.db, c.owner, id, entry())).toMatchObject({ ok: false, reason: "not_found" });
  });
});

describe("recebi o repasse", () => {
  it("cria a entrada líquida e a saída da taxa de uma vez, e o saldo fecha em zero", () => {
    ok(payout());
    expect(finance()).toMatchObject({ dueCents: 100000, receivedCents: 85000, feeCents: 15000, balanceCents: 0 });
    expect(finance().entries.map((e) => [e.category.name, e.amountCents, e.date])).toEqual(
      expect.arrayContaining([
        ["Aluguel", 85000, "2026-12-21"],
        ["Taxa de plataforma", 15000, "2026-12-21"],
      ]),
    );
    expect(finance().entries.every((e) => e.property?.id === c.houseId)).toBe(true);
  });

  it("sem taxa cria só a entrada", () => {
    ok(payout({ receivedCents: 40000, feeCents: 0 }));
    expect(finance().entries).toHaveLength(1);
    expect(finance().balanceCents).toBe(60000);
  });

  it("recusa valores inválidos sem gravar nada", () => {
    expect(payout({ receivedCents: 0 })).toMatchObject({ ok: false, reason: "invalid" });
    expect(payout({ feeCents: -5 })).toMatchObject({ ok: false, reason: "invalid" });
    expect(payout({ date: "ontem" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(finance().entries).toEqual([]);
  });

  it("numa desistência, o saldo parte do valor retido", () => {
    ok(cal.registerCancellation(c.db, c.owner, reservationId, { cancelledBy: "guest", date: "2026-12-01", retainedAmountCents: 30000 }));
    expect(finance().balanceCents).toBe(30000);
    ok(payout({ receivedCents: 25500, feeCents: 4500 }));
    expect(finance().balanceCents).toBe(0);
  });
});

describe("relatório", () => {
  const report = (period: { year: number; month?: number } = { year: 2026, month: 12 }) => ok(s.getReport(c.db, c.owner, period));

  beforeEach(() => {
    ok(payout()); // casa, Airbnb: 850 + taxa 150
    ok(s.createEntry(c.db, c.owner, entry({ date: "2026-12-05", amountCents: 12000, propertyId: c.houseId })));
    ok(s.createEntry(c.db, c.owner, entry({ date: "2026-12-10", amountCents: 5000, categoryId: categoryId("Impostos") })));
    ok(s.createEntry(c.db, c.owner, entry({ date: "2026-11-10", amountCents: 7000, categoryId: categoryId("Outras receitas"), propertyId: c.apartmentId })));
  });

  it("o resultado do mês é o que entrou menos o que saiu da conta", () => {
    expect(report().totals).toEqual({ revenueCents: 100000, feeCents: 15000, expenseCents: 32000, resultCents: 68000 });
  });

  it("por mês traz o ano inteiro, mesmo com um mês escolhido", () => {
    expect(report().months[10]).toMatchObject({ month: 11, resultCents: 7000 });
    expect(report().months[11]).toMatchObject({ month: 12, resultCents: 68000 });
  });

  it("sem mês, o período é o ano", () => {
    expect(report({ year: 2026 }).totals.resultCents).toBe(75000);
    expect(report({ year: 2025 }).totals.resultCents).toBe(0);
  });

  it("por imóvel, com o que não tem imóvel em Geral, sem rateio", () => {
    expect(report().properties.map((p) => [p.name, p.resultCents])).toEqual([
      ["Casa da Praia", 73000],
      ["Geral", -5000],
    ]);
  });

  it("por canal: bruto, taxa e líquido", () => {
    expect(report().channels).toEqual([{ channel: "Airbnb", grossCents: 100000, feeCents: 15000, netCents: 85000 }]);
  });

  it("despesas por categoria", () => {
    expect(report().expenses).toEqual([
      { category: "Taxa de plataforma", amountCents: 15000 },
      { category: "Limpeza", amountCents: 12000 },
      { category: "Impostos", amountCents: 5000 },
    ]);
  });

  it("lista os anos com lançamento", () => {
    ok(s.createEntry(c.db, c.owner, entry({ date: "2024-03-01" })));
    expect(report().years).toEqual([2026, 2024]);
  });
});

describe("só o Dono acessa o financeiro", () => {
  it("Gestor e Equipe não leem nem gravam nada", () => {
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    const id = ok(s.createEntry(c.db, c.owner, entry())).id;
    const data = entry();
    for (const actor of [c.manager, c.staff]) {
      const attempts = [
        s.listCategories(c.db, actor),
        s.createCategory(c.db, actor, { name: "X", direction: "out" }),
        s.renameCategory(c.db, actor, data.categoryId, "X"),
        s.removeCategory(c.db, actor, data.categoryId),
        s.listEntries(c.db, actor, {}),
        s.createEntry(c.db, actor, data),
        s.updateEntry(c.db, actor, id, data),
        s.removeEntry(c.db, actor, id),
        s.registerPayout(c.db, actor, reservationId, { date: "2026-12-21", receivedCents: 1, feeCents: 0 }),
        s.getReservationFinance(c.db, actor, reservationId),
        s.reservationOptions(c.db, actor),
        s.getReport(c.db, actor, { year: 2026 }),
      ];
      for (const r of attempts) expect(r).toMatchObject({ ok: false, reason: "no_permission" });
    }
    expect(ok(s.listEntries(c.db, c.owner, {})).entries).toHaveLength(1);
  });

  it("o Gestor vê só o saldo a receber da reserva; a Equipe, nada", () => {
    ok(payout({ receivedCents: 40000, feeCents: 0 }));
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    const manager = ok(reservations.getReservationDetail(c.db, c.manager, reservationId)).reservation;
    expect(manager.balanceCents).toBe(60000);
    expect(JSON.stringify(manager)).not.toMatch(/40000|received|entries/i);
    const staff = ok(reservations.getReservationDetail(c.db, c.staff, reservationId)).reservation;
    expect(staff.balanceCents).toBeUndefined();
    expect(JSON.stringify(staff)).not.toMatch(/60000|40000|100000|balance/i);
  });
});
