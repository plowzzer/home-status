import { describe, expect, it } from "vitest";
import {
  channelReport,
  describeBalance,
  expensesByCategory,
  groupTotals,
  monthlyReport,
  reservationBalance,
  totals,
  validateEntry,
  validatePayout,
  type Line,
} from "./finance";

const rent = (amountCents: number): Line => ({ direction: "in", system: "rent", amountCents });
const otherIncome = (amountCents: number): Line => ({ direction: "in", system: null, amountCents });
const fee = (amountCents: number): Line => ({ direction: "out", system: "platform_fee", amountCents });
const refund = (amountCents: number): Line => ({ direction: "out", system: "refund", amountCents });
const expense = (amountCents: number): Line => ({ direction: "out", system: null, amountCents });

const confirmed = { grossAmountCents: 100000, cancelled: false, retainedAmountCents: 0 };
const cancelled = { grossAmountCents: 100000, cancelled: true, retainedAmountCents: 30000 };

describe("saldo a receber da Reserva", () => {
  it("sem lançamentos, falta o valor bruto", () => {
    expect(reservationBalance(confirmed, []).balanceCents).toBe(100000);
  });

  it("repasse líquido mais a taxa igual ao bruto fecha em zero", () => {
    expect(reservationBalance(confirmed, [rent(85000), fee(15000)])).toEqual({
      dueCents: 100000,
      receivedCents: 85000,
      feeCents: 15000,
      refundedCents: 0,
      extraCents: 0,
      balanceCents: 0,
    });
  });

  it("repasse parcial deixa o resto em aberto, e o segundo fecha", () => {
    const first = [rent(42500), fee(7500)];
    expect(reservationBalance(confirmed, first).balanceCents).toBe(50000);
    expect(reservationBalance(confirmed, [...first, rent(42500), fee(7500)]).balanceCents).toBe(0);
  });

  it("toda entrada ligada à reserva abate, mesmo de outra categoria (um sinal, por exemplo)", () => {
    expect(reservationBalance(confirmed, [otherIncome(40000)]).balanceCents).toBe(60000);
  });

  it("outras saídas ligadas à reserva (limpeza) não mexem no saldo", () => {
    expect(reservationBalance(confirmed, [rent(100000), expense(12000)]).balanceCents).toBe(0);
  });

  it("recebido a mais fica negativo", () => {
    expect(reservationBalance(confirmed, [rent(110000)]).balanceCents).toBe(-10000);
  });

  it("desistência: só o valor retido é devido, não o bruto", () => {
    expect(reservationBalance(cancelled, []).balanceCents).toBe(30000);
    expect(reservationBalance(cancelled, [rent(25500), fee(4500)]).balanceCents).toBe(0);
  });

  it("desistência sem valor retido não deixa nada a receber", () => {
    expect(reservationBalance({ ...cancelled, retainedAmountCents: 0 }, []).balanceCents).toBe(0);
  });

  it("quem já tinha pago tudo: o saldo fica negativo até a devolução, e a devolução fecha", () => {
    expect(reservationBalance(cancelled, [rent(100000)]).balanceCents).toBe(-70000);
    expect(reservationBalance(cancelled, [rent(100000), refund(70000)])).toMatchObject({ refundedCents: 70000, balanceCents: 0 });
  });
});

describe("como o saldo é dito na tela", () => {
  it("falta receber, nada a receber, veio a mais ou falta devolver", () => {
    expect(describeBalance(500, false)).toEqual({ label: "Falta receber", amountCents: 500 });
    expect(describeBalance(0, true)).toEqual({ label: "Nada a receber", amountCents: null });
    expect(describeBalance(-500, false)).toEqual({ label: "Recebido a mais", amountCents: 500 });
    expect(describeBalance(-500, true)).toEqual({ label: "A devolver", amountCents: 500 });
  });
});

describe("totais do livro", () => {
  it("a taxa retida não é descontada duas vezes: o resultado é o que entrou na conta", () => {
    expect(totals([rent(85000), fee(15000)])).toEqual({ revenueCents: 100000, feeCents: 15000, expenseCents: 15000, resultCents: 85000 });
  });

  it("devolução abate a receita, não entra como despesa", () => {
    expect(totals([rent(100000), refund(70000), expense(5000)])).toEqual({ revenueCents: 30000, feeCents: 0, expenseCents: 5000, resultCents: 25000 });
  });

  it("sem lançamentos, tudo zero", () => {
    expect(totals([])).toEqual({ revenueCents: 0, feeCents: 0, expenseCents: 0, resultCents: 0 });
  });
});

describe("relatórios", () => {
  const dated = (date: string, line: Line) => ({ date, ...line });

  it("por mês: os doze meses do ano, na data em que o dinheiro entrou ou saiu", () => {
    const months = monthlyReport(
      [dated("2026-01-31", rent(50000)), dated("2026-02-01", expense(8000)), dated("2025-01-10", rent(999)), dated("2027-01-10", rent(999))],
      2026,
    );
    expect(months).toHaveLength(12);
    expect(months[0]).toMatchObject({ month: 1, revenueCents: 50000, resultCents: 50000 });
    expect(months[1]).toMatchObject({ month: 2, expenseCents: 8000, resultCents: -8000 });
    expect(months[2]).toMatchObject({ month: 3, resultCents: 0 });
  });

  it("agrupa por uma chave, sem ratear o que não tem imóvel", () => {
    const lines = [
      { property: 1, ...rent(50000) },
      { property: null, ...expense(3000) },
      { property: 1, ...expense(1000) },
    ];
    const groups = groupTotals(lines, (l) => l.property);
    expect(groups.get(1)?.resultCents).toBe(49000);
    expect(groups.get(null)?.resultCents).toBe(-3000);
  });

  it("por canal: bruto, taxa e líquido só dos lançamentos ligados a reservas", () => {
    const rows = channelReport([
      { channel: "Airbnb", ...rent(85000) },
      { channel: "Airbnb", ...fee(15000) },
      { channel: "Airbnb", ...expense(12000) }, // limpeza da reserva: não é do canal
      { channel: "Direto", ...rent(60000) },
      { channel: "Direto", ...refund(10000) },
      { channel: null, ...rent(999) },
    ]);
    expect(rows).toEqual([
      { channel: "Airbnb", grossCents: 100000, feeCents: 15000, netCents: 85000 },
      { channel: "Direto", grossCents: 50000, feeCents: 0, netCents: 50000 },
    ]);
  });

  it("canal que só teve despesa comum não aparece", () => {
    expect(channelReport([{ channel: "Booking", ...expense(100) }])).toEqual([]);
  });

  it("despesas por categoria, da maior para a menor, sem entradas nem devoluções", () => {
    expect(
      expensesByCategory([
        { category: "Limpeza", ...expense(3000) },
        { category: "Taxa de plataforma", ...fee(15000) },
        { category: "Limpeza", ...expense(2000) },
        { category: "Devolução ao hóspede", ...refund(70000) },
        { category: "Aluguel", ...rent(85000) },
      ]),
    ).toEqual([
      { category: "Taxa de plataforma", amountCents: 15000 },
      { category: "Limpeza", amountCents: 5000 },
    ]);
  });
});

describe("validação de um Lançamento", () => {
  const valid = { date: "2026-12-07", amountCents: 100, system: null, hasReservation: false, note: "" };

  it("aceita o mínimo", () => {
    expect(validateEntry(valid)).toBeNull();
  });

  it("recusa data inválida, valor zero, negativo, quebrado ou absurdo", () => {
    expect(validateEntry({ ...valid, date: "2026-02-31" })).toMatch(/data/i);
    for (const amountCents of [0, -1, 1.5, 100_000_000_000]) expect(validateEntry({ ...valid, amountCents })).toMatch(/valor/i);
  });

  it("recusa observação longa demais", () => {
    expect(validateEntry({ ...valid, note: "a".repeat(501) })).toMatch(/observação/i);
  });

  it("taxa da plataforma e devolução só existem ligadas a uma Reserva", () => {
    for (const system of ["platform_fee", "refund"] as const) {
      expect(validateEntry({ ...valid, system })).toMatch(/reserva/i);
      expect(validateEntry({ ...valid, system, hasReservation: true })).toBeNull();
    }
    expect(validateEntry({ ...valid, system: "rent" })).toBeNull();
  });
});

describe("validação do repasse", () => {
  const valid = { date: "2026-12-07", receivedCents: 85000, feeCents: 15000 };

  it("aceita com e sem taxa", () => {
    expect(validatePayout(valid)).toBeNull();
    expect(validatePayout({ ...valid, feeCents: 0 })).toBeNull();
  });

  it("exige data e um valor recebido; a taxa não pode ser negativa", () => {
    expect(validatePayout({ ...valid, date: "" })).toMatch(/data/i);
    expect(validatePayout({ ...valid, receivedCents: 0 })).toMatch(/recebido/i);
    expect(validatePayout({ ...valid, feeCents: -1 })).toMatch(/taxa/i);
  });
});
