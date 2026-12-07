/** Data de estadia: texto AAAA-MM-DD, sem hora nem fuso. */
export type DateString = string;

const FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function toUtc(d: DateString): number {
  const [a, m, day] = d.split("-").map(Number);
  return Date.UTC(a, m - 1, day);
}

function fromUtc(ms: number): DateString {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isDate(s: string): boolean {
  const m = FORMAT.exec(s);
  if (!m) return false;
  const [, a, month, day] = m.map(Number);
  const d = new Date(Date.UTC(a, month - 1, day));
  return d.getUTCFullYear() === a && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/** AAAA-MM-DD → dd/mm/aaaa, para mostrar na tela. */
export function formatDateBr(d: DateString): string {
  return d.split("-").reverse().join("/");
}

export function addDays(d: DateString, n: number): DateString {
  return fromUtc(toUtc(d) + n * DAY_MS);
}

export function nightsBetween(checkIn: DateString, checkOut: DateString): number {
  return Math.round((toUtc(checkOut) - toUtc(checkIn)) / DAY_MS);
}

/** As noites ocupadas por [entrada, saída): a data de saída não entra. */
export function listNights(checkIn: DateString, checkOut: DateString): DateString[] {
  return Array.from({ length: Math.max(0, nightsBetween(checkIn, checkOut)) }, (_, i) => addDays(checkIn, i));
}

// Nomes dos dias da semana, na ordem de weekday() (0 = domingo).
export const WEEKDAY_NAMES: readonly string[] = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const WEEKDAY_PLURALS: readonly string[] = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];
export const WEEKDAY_SHORT: readonly string[] = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
/** "Dom", "Seg"…: para cabeçalhos e botões. */
export const WEEKDAY_LABELS: readonly string[] = WEEKDAY_SHORT.map((d) => d[0].toUpperCase() + d.slice(1));
/** A semana de segunda a domingo, como aparece nas telas. */
export const MONDAY_FIRST: readonly number[] = [1, 2, 3, 4, 5, 6, 0];

/** 0 = domingo. */
export function weekday(d: DateString): number {
  return new Date(toUtc(d)).getUTCDay();
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export type Month = { year: number; month: number };

export function parseMonth(text: string | undefined | null): Month | null {
  const m = /^(\d{4})-(\d{2})$/.exec(text ?? "");
  if (!m) return null;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? { year: Number(m[1]), month } : null;
}

export function formatMonth({ year, month }: Month): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function monthOfDate(d: DateString): Month {
  return { year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)) };
}

export function shiftMonth({ year, month }: Month, n: number): Month {
  const total = year * 12 + (month - 1) + n;
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

export function dateInMonth({ year, month }: Month, day: number): DateString {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** "Hoje" no fuso configurado (o app guarda datas sem fuso; só o "hoje" depende dele). */
export function todayIn(timezone: string, now = new Date()): DateString {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "7 a 13 de dezembro de 2026"; se mudar de mês, "28 de dezembro a 3 de janeiro de 2027". Os dois extremos entram. */
export function formatPeriod(first: DateString, last: DateString): string {
  const [, fm, fd] = first.split("-").map(Number);
  const [ly, lm, ld] = last.split("-").map(Number);
  return `${fd}${fm === lm ? "" : ` de ${MONTH_NAMES[fm - 1]}`} a ${ld} de ${MONTH_NAMES[lm - 1]} de ${ly}`;
}
