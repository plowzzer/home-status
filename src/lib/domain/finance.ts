import { isDate, type DateString } from "./dates";

// Regras do Financeiro (ADR 0003): saldo a receber de uma Reserva, totais e relatórios. Módulo puro.
//
// A Taxa da plataforma é sempre o que o Canal reteve antes de repassar: é uma saída que nunca passou pela sua conta.
// Por isso ela entra dos dois lados: soma na receita (bruto = repasse + taxa) e conta como despesa. Assim o resultado
// é o que de fato entrou e saiu. A devolução ao hóspede faz o contrário de uma entrada: abate a receita e reabre o saldo.

export const DIRECTIONS = ["in", "out"] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** Categorias que as contas conhecem: repasse, Taxa da plataforma, devolução ao hóspede e Recebimento à parte. */
export const SYSTEM_CATEGORIES = ["rent", "platform_fee", "refund", "extra"] as const;
export type SystemCategory = (typeof SYSTEM_CATEGORIES)[number];

/** Um Lançamento, só com o que as contas precisam. O valor é sempre positivo; o sentido vem de `direction`. */
export type Line = { direction: Direction; system: SystemCategory | null; amountCents: number };

const MAX_ENTRY_CENTS = 10_000_000_000; // R$ 100.000.000,00
export const MAX_ENTRY_NOTE_LENGTH = 500;

function sum(lines: Line[], match: (l: Line) => boolean): number {
  return lines.reduce((total, l) => (match(l) ? total + l.amountCents : total), 0);
}

const isIncome = (l: Line) => l.direction === "in";
const isFee = (l: Line) => l.system === "platform_fee";
const isRefund = (l: Line) => l.system === "refund";
const isExtra = (l: Line) => l.system === "extra";
const isExpense = (l: Line) => l.direction === "out" && !isRefund(l);

// ---------- saldo da Reserva ----------

export type ReservationAmounts = { grossAmountCents: number; cancelled: boolean; retainedAmountCents: number };

export type ReservationBalance = {
  /** O Valor bruto; numa Desistência, só o valor retido. */
  dueCents: number;
  receivedCents: number;
  feeCents: number;
  refundedCents: number;
  /** Recebimentos à parte: aparecem na Reserva, mas não abatem o saldo. */
  extraCents: number;
  /** Positivo: falta receber. Negativo: veio a mais (numa Desistência, é o que falta devolver). */
  balanceCents: number;
};

/** `lines` são os Lançamentos ligados à Reserva. Toda entrada abate, menos o Recebimento à parte; das saídas, só a taxa e a devolução. */
export function reservationBalance(reservation: ReservationAmounts, lines: Line[]): ReservationBalance {
  const dueCents = reservation.cancelled ? reservation.retainedAmountCents : reservation.grossAmountCents;
  const receivedCents = sum(lines, (l) => isIncome(l) && !isExtra(l));
  const extraCents = sum(lines, isExtra);
  const feeCents = sum(lines, isFee);
  const refundedCents = sum(lines, isRefund);
  return { dueCents, receivedCents, feeCents, refundedCents, extraCents, balanceCents: dueCents - receivedCents - feeCents + refundedCents };
}

export function describeBalance(balanceCents: number, cancelled: boolean): { label: string; amountCents: number | null } {
  if (balanceCents === 0) return { label: "Nada a receber", amountCents: null };
  if (balanceCents > 0) return { label: "Falta receber", amountCents: balanceCents };
  return { label: cancelled ? "A devolver" : "Recebido a mais", amountCents: -balanceCents };
}

// ---------- totais e relatórios ----------

export type Totals = {
  /** Entradas + taxa retida − devoluções. */
  revenueCents: number;
  feeCents: number;
  /** Saídas, com a taxa; as devoluções já saíram da receita. */
  expenseCents: number;
  resultCents: number;
};

export function totals(lines: Line[]): Totals {
  const feeCents = sum(lines, isFee);
  const revenueCents = sum(lines, isIncome) + feeCents - sum(lines, isRefund);
  const expenseCents = sum(lines, isExpense);
  return { revenueCents, feeCents, expenseCents, resultCents: revenueCents - expenseCents };
}

export function groupTotals<L extends Line, K>(lines: L[], keyOf: (line: L) => K): Map<K, Totals> {
  const groups = new Map<K, L[]>();
  for (const l of lines) {
    const key = keyOf(l);
    const group = groups.get(key);
    if (group) group.push(l);
    else groups.set(key, [l]);
  }
  return new Map([...groups].map(([key, group]) => [key, totals(group)]));
}

/** Os doze meses do ano, cada Lançamento no mês em que o dinheiro entrou ou saiu. */
export function monthlyReport(lines: (Line & { date: DateString })[], year: number): ({ month: number } & Totals)[] {
  return Array.from({ length: 12 }, (_, i) => {
    const prefix = `${year}-${String(i + 1).padStart(2, "0")}-`;
    return { month: i + 1, ...totals(lines.filter((l) => l.date.startsWith(prefix))) };
  });
}

export type ChannelRow = { channel: string; grossCents: number; feeCents: number; netCents: number };

/** Bruto, taxa e líquido por Canal. Só contam os Lançamentos ligados a Reservas, e as despesas comuns delas ficam fora. */
export function channelReport(lines: (Line & { channel: string | null })[]): ChannelRow[] {
  const ofChannel = lines.filter((l): l is Line & { channel: string } => l.channel !== null && (isIncome(l) || isFee(l) || isRefund(l)));
  return [...groupTotals(ofChannel, (l) => l.channel)]
    .map(([channel, t]) => ({ channel, grossCents: t.revenueCents, feeCents: t.feeCents, netCents: t.revenueCents - t.feeCents }))
    .sort((a, b) => b.grossCents - a.grossCents || a.channel.localeCompare(b.channel, "pt-BR"));
}

export function expensesByCategory(lines: (Line & { category: string })[]): { category: string; amountCents: number }[] {
  return [...groupTotals(lines.filter(isExpense), (l) => l.category)]
    .map(([category, t]) => ({ category, amountCents: t.expenseCents }))
    .sort((a, b) => b.amountCents - a.amountCents || a.category.localeCompare(b.category, "pt-BR"));
}

// ---------- validação ----------

const isAmount = (cents: number) => Number.isInteger(cents) && cents > 0 && cents <= MAX_ENTRY_CENTS;

export type EntryCheck = { date: string; amountCents: number; system: SystemCategory | null; hasReservation: boolean; note: string };

/** null quando está tudo certo; senão a mensagem para mostrar. */
export function validateEntry(e: EntryCheck): string | null {
  if (!isDate(e.date)) return "Informe uma data válida.";
  if (!isAmount(e.amountCents)) return "Informe um valor maior que zero.";
  if (e.note.length > MAX_ENTRY_NOTE_LENGTH) return `A observação pode ter no máximo ${MAX_ENTRY_NOTE_LENGTH} caracteres.`;
  if ((e.system === "platform_fee" || e.system === "refund" || e.system === "extra") && !e.hasReservation) return "Essa categoria precisa de uma reserva ligada.";
  return null;
}

export type PayoutData = { date: string; receivedCents: number; feeCents: number };

/** O atalho "recebi o repasse": uma entrada e, se houve, a taxa retida. */
export function validatePayout(p: PayoutData): string | null {
  if (!isDate(p.date)) return "Informe a data em que o dinheiro entrou.";
  if (!isAmount(p.receivedCents)) return "Informe o valor recebido, maior que zero.";
  if (p.feeCents !== 0 && !isAmount(p.feeCents)) return "Informe uma taxa válida, ou deixe em branco.";
  return null;
}
