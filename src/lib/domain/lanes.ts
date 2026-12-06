import { addDays, nightsBetween, type DateString } from "./dates";

// Posiciona faixas de datas (reservas e bloqueios) numa janela de dias, em linhas ("pistas") sem sobreposição.
// Módulo puro: a tela só desenha o que sai daqui.

/** Faixa de noites [start, end): a saída não ocupa a noite. */
export type Segment<T> = { item: T; start: DateString; end: DateString };

export type Placed<T> = {
  item: T;
  /** Colunas de grade (começam em 1): a faixa ocupa de `colStart` até antes de `colEnd`. */
  colStart: number;
  colEnd: number;
  lane: number;
  /** A faixa começa antes / termina depois da janela. */
  cutBefore: boolean;
  cutAfter: boolean;
};

export function placeSegments<T>(segments: Segment<T>[], windowStart: DateString, days: number): Placed<T>[] {
  const windowEnd = addDays(windowStart, days);
  const inside = segments
    .filter((s) => s.start < windowEnd && s.end > windowStart)
    .map((s) => ({
      item: s.item,
      colStart: 1 + nightsBetween(windowStart, s.start < windowStart ? windowStart : s.start),
      colEnd: 1 + nightsBetween(windowStart, s.end > windowEnd ? windowEnd : s.end),
      cutBefore: s.start < windowStart,
      cutAfter: s.end > windowEnd,
    }))
    .sort((a, b) => a.colStart - b.colStart || b.colEnd - b.colStart - (a.colEnd - a.colStart));
  const laneEnds: number[] = [];
  return inside.map((s) => {
    let lane = laneEnds.findIndex((end) => end <= s.colStart);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = s.colEnd;
    return { ...s, lane };
  });
}
