import { isDate, type DateString } from "./dates";

/** Ocupa as noites de [entrada, saída): sair e entrar no mesmo dia não conflita. */
export type Range = { checkIn: DateString; checkOut: DateString };

export type Occupancy = Range & { id: number; type: "reservation" | "block"; cancelled?: boolean };

export function overlaps(a: Range, b: Range): boolean {
  return a.checkIn < b.checkOut && b.checkIn < a.checkOut;
}

export function validateRange(f: Range): string | null {
  if (!isDate(f.checkIn) || !isDate(f.checkOut)) return "Informe datas válidas.";
  if (f.checkOut <= f.checkIn) return "A saída precisa ser depois da entrada.";
  return null;
}

/**
 * Devolve a ocupação que impede o período, ou null se está livre.
 * Reserva confirmada impede qualquer coisa; Bloqueio só impede Reserva; Bloqueios podem se sobrepor;
 * Reserva cancelada libera as datas.
 */
export function findConflict(
  candidate: Range & { type: "reservation" | "block" },
  existing: Occupancy[],
  ignore?: { type: "reservation" | "block"; id: number },
): Occupancy | null {
  for (const o of existing) {
    if (ignore && o.type === ignore.type && o.id === ignore.id) continue;
    if (o.type === "reservation" && o.cancelled) continue;
    if (candidate.type === "block" && o.type === "block") continue;
    if (overlaps(candidate, o)) return o;
  }
  return null;
}
