import { MONTH_NAMES, weekday, WEEKDAY_SHORT, type DateString } from "./dates";

/** Soma das noites e, se todas custam o mesmo, o preço da noite ("5 noites × R$ 420"). */
export function summarizePrices(nightPrices: number[]): { totalCents: number; perNightCents: number | null } {
  const totalCents = nightPrices.reduce((a, b) => a + b, 0);
  const uniform = nightPrices.length > 0 && nightPrices.every((p) => p === nightPrices[0]);
  return { totalCents, perNightCents: uniform ? nightPrices[0] : null };
}

const short = (month: number) => MONTH_NAMES[month - 1].slice(0, 3);

/** "22 a 27 dez"; se mudar de mês, "28 dez a 3 jan". Entrada e saída entram, como na tela de reserva. */
export function formatShortPeriod(checkIn: DateString, checkOut: DateString): string {
  const [, im, id] = checkIn.split("-").map(Number);
  const [, om, od] = checkOut.split("-").map(Number);
  return im === om ? `${id} a ${od} ${short(om)}` : `${id} ${short(im)} a ${od} ${short(om)}`;
}

/** "ter, 22/12": o ano fica por conta do título do mês. */
export function formatDayMonth(d: DateString): string {
  return `${WEEKDAY_SHORT[weekday(d)]}, ${d.slice(8)}/${d.slice(5, 7)}`;
}

/** Agrupa pelo mês da entrada ("Dezembro de 2026"), mantendo a ordem em que a lista veio. */
export function groupByCheckInMonth<T extends { checkIn: DateString }>(items: T[]): { month: string; label: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const month = item.checkIn.slice(0, 7);
    const group = groups.get(month);
    if (group) group.push(item);
    else groups.set(month, [item]);
  }
  return [...groups].map(([month, grouped]) => {
    const name = MONTH_NAMES[Number(month.slice(5)) - 1];
    return { month, label: `${name[0].toUpperCase()}${name.slice(1)} de ${month.slice(0, 4)}`, items: grouped };
  });
}
