import { describe, expect, it } from "vitest";
import { placeSegments } from "./lanes";

const seg = (item: string, start: string, end: string) => ({ item, start, end });

describe("placeSegments", () => {
  it("coloca a faixa nas colunas das noites: a saída não ocupa a coluna", () => {
    const [a] = placeSegments([seg("a", "2026-12-08", "2026-12-12")], "2026-12-05", 14);
    expect(a).toMatchObject({ colStart: 4, colEnd: 8, lane: 0, cutBefore: false, cutAfter: false });
  });

  it("faixas em sequência (virada no mesmo dia) ficam na mesma pista", () => {
    const placed = placeSegments([seg("a", "2026-12-08", "2026-12-12"), seg("b", "2026-12-12", "2026-12-15")], "2026-12-05", 14);
    expect(placed.map((p) => p.lane)).toEqual([0, 0]);
  });

  it("faixas que se sobrepõem vão para pistas diferentes", () => {
    const placed = placeSegments([seg("a", "2026-12-08", "2026-12-12"), seg("b", "2026-12-10", "2026-12-14")], "2026-12-05", 14);
    expect(placed.map((p) => [p.item, p.lane])).toEqual([["a", 0], ["b", 1]]);
  });

  it("corta o que passa da janela e marca o corte", () => {
    const [a, b] = placeSegments([seg("a", "2026-12-01", "2026-12-07"), seg("b", "2026-12-17", "2026-12-25")], "2026-12-05", 14);
    expect(a).toMatchObject({ colStart: 1, colEnd: 3, cutBefore: true, cutAfter: false });
    expect(b).toMatchObject({ colStart: 13, colEnd: 15, cutBefore: false, cutAfter: true });
  });

  it("ignora o que está fora da janela, inclusive o que termina no primeiro dia", () => {
    expect(placeSegments([seg("a", "2026-12-01", "2026-12-05"), seg("b", "2026-12-19", "2026-12-21")], "2026-12-05", 14)).toEqual([]);
  });
});
