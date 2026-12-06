import { dateInMonth, daysInMonth, type DateString, type Month } from "./dates";
import type { ActiveRule } from "./price-rules";
import { nightAdjustment, nightPrice, type Adjustment } from "./prices";

type Range = { id: number; checkIn: DateString; checkOut: DateString };

export type CalendarDay = {
  date: DateString;
  /** A noite que começa nesta data está ocupada por quê? */
  night: { type: "reservation" | "block"; id: number } | null;
  /** Reservas que terminam (saída) nesta data. */
  checkOuts: number[];
  withAdjustment: boolean;
  minimumStay: number | null;
  /** Ausente quando quem consulta não pode ver valores. */
  priceCents?: number;
};

export type PropertyData = {
  basePrice: number;
  adjustments: Adjustment[];
  /** Regras de preço por dia da semana vigentes na data de consulta. */
  rules?: ActiveRule[];
  reservations: (Range & { cancelled: boolean })[];
  blocks: Range[];
};

/**
 * Monta os dias de um mês. `comValores` é o ponto único que decide se preços e ajustes saem:
 * sem ele, nenhum valor entra no resultado, só a ocupação.
 */
export function buildMonth(month: Month, data: PropertyData, withValues: boolean): CalendarDay[] {
  const dates = Array.from({ length: daysInMonth(month.year, month.month) }, (_, i) => dateInMonth(month, i + 1));
  return buildDays(dates, data, withValues);
}

/** Os mesmos dias, para qualquer lista de datas (uma quinzena, por exemplo). */
export function buildDays(dates: DateString[], data: PropertyData, withValues: boolean): CalendarDay[] {
  const confirmed = data.reservations.filter((r) => !r.cancelled);
  return dates.map((date) => {
    const reservation = confirmed.find((r) => r.checkIn <= date && date < r.checkOut);
    const block = data.blocks.find((b) => b.checkIn <= date && date < b.checkOut);
    const day: CalendarDay = {
      date,
      night: reservation ? { type: "reservation", id: reservation.id } : block ? { type: "block", id: block.id } : null,
      checkOuts: confirmed.filter((r) => r.checkOut === date).map((r) => r.id),
      withAdjustment: false,
      minimumStay: null,
    };
    if (withValues) {
      const adjustment = nightAdjustment(date, data.adjustments);
      day.priceCents = nightPrice(date, data.basePrice, data.adjustments, data.rules ?? []);
      day.withAdjustment = adjustment !== null;
      day.minimumStay = adjustment?.minimumStay ?? null;
    }
    return day;
  });
}
