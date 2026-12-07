import { listNights, weekday, type DateString } from "./dates";
import { ruleNightPrice, type ActiveRule } from "./price-rules";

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

/**
 * O preço de uma noite: o Ajuste de preço da data vence por inteiro; sem ele, a Regra de preço do dia da semana
 * em que a noite começa; sem ela, o Preço-base. `rules` são as regras vigentes no dia em que a reserva é lançada.
 */
export function nightPrice(date: DateString, basePrice: number, adjustments: Adjustment[], rules: ActiveRule[] = []): number {
  const adjustment = nightAdjustment(date, adjustments);
  if (adjustment) return adjustment.priceCents;
  const rule = rules.find((r) => r.weekdays.includes(weekday(date)));
  return rule ? ruleNightPrice(rule, basePrice) : basePrice;
}

export function suggestedAmount(checkIn: DateString, checkOut: DateString, basePrice: number, adjustments: Adjustment[], rules: ActiveRule[] = []): number {
  return listNights(checkIn, checkOut).reduce((total, n) => total + nightPrice(n, basePrice, adjustments, rules), 0);
}

export function minimumStayAtCheckIn(checkIn: DateString, adjustments: Adjustment[]): number | null {
  return nightAdjustment(checkIn, adjustments)?.minimumStay ?? null;
}
