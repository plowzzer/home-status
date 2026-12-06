import { listNights, type DateString } from "./dates";

/** Vale para as noites de [inicio, fim). */
export type Adjustment = { id: number; start: DateString; end: DateString; priceCents: number; minimumStay: number | null };

/** Entre ajustes que cobrem a mesma noite, o mais recente (maior id) vence. */
export function nightAdjustment(date: DateString, adjustments: Adjustment[]): Adjustment | null {
  let winner: Adjustment | null = null;
  for (const a of adjustments) {
    if (a.start <= date && date < a.end && (!winner || a.id > winner.id)) winner = a;
  }
  return winner;
}

export function nightPrice(date: DateString, basePrice: number, adjustments: Adjustment[]): number {
  return nightAdjustment(date, adjustments)?.priceCents ?? basePrice;
}

export function suggestedAmount(checkIn: DateString, checkOut: DateString, basePrice: number, adjustments: Adjustment[]): number {
  return listNights(checkIn, checkOut).reduce((total, n) => total + nightPrice(n, basePrice, adjustments), 0);
}

export function minimumStayAtCheckIn(checkIn: DateString, adjustments: Adjustment[]): number | null {
  return nightAdjustment(checkIn, adjustments)?.minimumStay ?? null;
}
