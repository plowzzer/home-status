import { MONTH_NAMES, type DateString } from "./dates";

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
