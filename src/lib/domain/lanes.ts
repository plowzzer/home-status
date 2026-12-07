import { nightsBetween, type DateString } from "./dates";

// Posiciona faixas de datas (reservas e bloqueios) numa janela de dias, em linhas ("pistas") sem sobreposição.
// Módulo puro: a tela só desenha o que sai daqui.

/**
 * Uma faixa do dia `start` ao dia `end`. `startAt` e `endAt` são a fração do dia em que ela começa e termina
 * (check-in às 15h = 0,625). Sem elas, cobre dias inteiros: de `start` até antes de `end`.
 */
export type Segment<T> = { item: T; start: DateString; end: DateString; startAt?: number; endAt?: number };

export type Placed<T> = {
  item: T;
  /** Em dias contados do começo da janela, com fração: 0 é o começo do primeiro dia. */
  from: number;
  to: number;
  lane: number;
  /** A faixa começa antes / termina depois da janela. */
  cutBefore: boolean;
  cutAfter: boolean;
};

/** "15:00" → 0,625. */
export function dayFraction(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h * 60 + m) / (24 * 60);
}

/**
 * As frações de uma estada. O check-out nunca passa do check-in: com um imóvel cadastrado ao contrário,
 * quem sai e quem entra no mesmo dia ainda ficam na mesma pista.
 */
export function stayFractions(checkInTime: string, checkOutTime: string): { startAt: number; endAt: number } {
  const startAt = dayFraction(checkInTime);
  return { startAt, endAt: Math.min(dayFraction(checkOutTime), startAt) };
}

export function placeSegments<T>(segments: Segment<T>[], windowStart: DateString, days: number): Placed<T>[] {
  const inside = segments
    .map((s) => ({ item: s.item, from: nightsBetween(windowStart, s.start) + (s.startAt ?? 0), to: nightsBetween(windowStart, s.end) + (s.endAt ?? 0) }))
    .filter((s) => s.from < days && s.to > 0)
    .map((s) => ({ item: s.item, from: Math.max(0, s.from), to: Math.min(days, s.to), cutBefore: s.from < 0, cutAfter: s.to > days }))
    .sort((a, b) => a.from - b.from || b.to - a.to);
  const laneEnds: number[] = [];
  return inside.map((s) => {
    let lane = laneEnds.findIndex((end) => end <= s.from);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = s.to;
    return { ...s, lane };
  });
}
