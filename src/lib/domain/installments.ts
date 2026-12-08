import { dateInMonth, daysInMonth, isDate, monthOfDate, shiftMonth, type DateString } from "./dates";

// Parcelas de uma Reserva (ADR 0007): a agenda de quanto vence quando. Módulo puro.

export type Installment = { dueDate: DateString; amountCents: number };

export type InstallmentStatus = "paid" | "upcoming" | "late";

export const MAX_INSTALLMENTS = 120;
const MAX_INSTALLMENT_CENTS = 10_000_000_000; // o mesmo teto de um Lançamento

const dayOf = (d: DateString) => Number(d.slice(8, 10));

/** O mesmo dia `n` meses depois; num mês mais curto, o último dia dele. */
export function addMonths(d: DateString, n: number, day = dayOf(d)): DateString {
  const month = shiftMonth(monthOfDate(d), n);
  return dateInMonth(month, Math.min(day, daysInMonth(month.year, month.month)));
}

/** Quantos meses começam entre a entrada e a saída. */
function monthsStarted(checkIn: DateString, checkOut: DateString): number {
  let n = 0;
  while (n < MAX_INSTALLMENTS && addMonths(checkIn, n) < checkOut) n++;
  return n;
}

/** Uma Parcela por mês começado, a primeira na entrada e as outras no mesmo dia dos meses seguintes. */
export function monthlyInstallments(checkIn: DateString, checkOut: DateString, monthlyCents: number): Installment[] {
  return Array.from({ length: monthsStarted(checkIn, checkOut) }, (_, i) => ({ dueDate: addMonths(checkIn, i), amountCents: monthlyCents }));
}

/**
 * A agenda depois que a saída muda de `from` para `to`. Conta meses, não datas: quem mudou um vencimento ou um valor
 * continua com ele. Saindo antes, saem as últimas, mas sempre sobra uma;
 * ficando mais, entram novas depois da última.
 */
export function reschedule(
  current: Installment[],
  stay: { checkIn: DateString; from: DateString; to: DateString },
  monthlyCents: number,
): Installment[] {
  const sorted = [...current].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const change = monthsStarted(stay.checkIn, stay.to) - monthsStarted(stay.checkIn, stay.from);
  if (change <= 0) return sorted.slice(0, Math.max(1, sorted.length + change));
  const last = sorted.at(-1)?.dueDate;
  if (!last) return monthlyInstallments(stay.checkIn, stay.to, monthlyCents);
  // Última no fim de um mês curto (31 que virou 28): volta ao dia da entrada.
  const clamped = dayOf(addMonths(last, 0, 31)) === dayOf(last) && dayOf(stay.checkIn) > dayOf(last);
  const day = clamped ? dayOf(stay.checkIn) : dayOf(last);
  const added = Array.from({ length: change }, (_, i) => ({ dueDate: addMonths(last, i + 1, day), amountCents: monthlyCents }));
  return [...sorted, ...added].slice(0, MAX_INSTALLMENTS);
}

export type AllocatedInstallment = Installment & { remainingCents: number; status: InstallmentStatus };

/** `paidCents` é o que já entrou do Valor bruto: quita da Parcela mais antiga em diante. */
export function allocate<T extends Installment>(installments: T[], paidCents: number, today: DateString): (T & AllocatedInstallment)[] {
  let left = Math.max(0, paidCents);
  return [...installments]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((i) => {
      const used = Math.min(left, i.amountCents);
      left -= used;
      const remainingCents = i.amountCents - used;
      const status: InstallmentStatus = remainingCents === 0 ? "paid" : i.dueDate < today ? "late" : "upcoming";
      return { ...i, remainingCents, status };
    });
}

export const installmentsTotal = (list: Installment[]) => list.reduce((total, i) => total + i.amountCents, 0);

/** null quando está tudo certo; senão a mensagem para mostrar. */
export function validateInstallments(list: Installment[]): string | null {
  if (list.length > MAX_INSTALLMENTS) return `Uma reserva pode ter no máximo ${MAX_INSTALLMENTS} parcelas.`;
  if (list.some((i) => !isDate(i.dueDate))) return "Informe uma data válida em cada parcela.";
  if (list.some((i) => !Number.isInteger(i.amountCents) || i.amountCents <= 0 || i.amountCents > MAX_INSTALLMENT_CENTS)) return "Informe um valor maior que zero em cada parcela.";
  return null;
}
