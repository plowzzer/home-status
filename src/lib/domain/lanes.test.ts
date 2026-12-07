import { describe, expect, it } from "vitest";
import { dayFraction, placeSegments, stayFractions } from "./lanes";

const seg = (item: string, start: string, end: string, startAt?: number, endAt?: number) => ({ item, start, end, startAt, endAt });

describe("dayFraction", () => {
  it("é a parte do dia já passada no horário", () => {
    expect(dayFraction("00:00")).toBe(0);
    expect(dayFraction("12:00")).toBe(0.5);
    expect(dayFraction("15:00")).toBe(0.625);
  });
});

describe("stayFractions", () => {
  it("começa no horário do check-in e termina no do check-out", () => {
    expect(stayFractions("15:00", "12:00")).toEqual({ startAt: 0.625, endAt: 0.5 });
  });

  it("check-out cadastrado depois do check-in não passa dele, para a virada ficar numa pista só", () => {
    const { startAt, endAt } = stayFractions("14:00", "16:00");
    expect(endAt).toBe(startAt);
    const placed = placeSegments([seg("a", "2026-12-08", "2026-12-12", startAt, endAt), seg("b", "2026-12-12", "2026-12-15", startAt, endAt)], "2026-12-05", 14);
    expect(placed.map((p) => p.lane)).toEqual([0, 0]);
  });
});

describe("placeSegments", () => {
  it("sem horários, a faixa cobre dias inteiros de start até antes de end", () => {
    const [a] = placeSegments([seg("a", "2026-12-08", "2026-12-12")], "2026-12-05", 14);
    expect(a).toMatchObject({ from: 3, to: 7, lane: 0, cutBefore: false, cutAfter: false });
  });

  it("com horários, começa no meio do dia da entrada e termina no meio do dia da saída", () => {
    const [a] = placeSegments([seg("a", "2026-12-06", "2026-12-07", 0.625, 0.5)], "2026-12-06", 7);
    expect(a).toMatchObject({ from: 0.625, to: 1.5 });
  });

  it("na virada do mesmo dia (sai antes de o outro entrar) as duas ficam na mesma pista", () => {
    const placed = placeSegments([seg("a", "2026-12-08", "2026-12-12", 0.625, 0.45), seg("b", "2026-12-12", "2026-12-15", 0.625, 0.45)], "2026-12-05", 14);
    expect(placed.map((p) => p.lane)).toEqual([0, 0]);
  });

  it("faixas que se sobrepõem vão para pistas diferentes", () => {
    const placed = placeSegments([seg("a", "2026-12-08", "2026-12-12"), seg("b", "2026-12-10", "2026-12-14")], "2026-12-05", 14);
    expect(placed.map((p) => [p.item, p.lane])).toEqual([["a", 0], ["b", 1]]);
  });

  it("corta o que passa da janela e marca o corte", () => {
    const [a, b] = placeSegments([seg("a", "2026-12-01", "2026-12-07"), seg("b", "2026-12-17", "2026-12-25")], "2026-12-05", 14);
    expect(a).toMatchObject({ from: 0, to: 2, cutBefore: true, cutAfter: false });
    expect(b).toMatchObject({ from: 12, to: 14, cutBefore: false, cutAfter: true });
  });

  it("a saída no primeiro dia da janela ainda aparece, na parte da manhã", () => {
    const [a] = placeSegments([seg("a", "2026-12-03", "2026-12-05", 0.625, 0.45)], "2026-12-05", 7);
    expect(a).toMatchObject({ from: 0, to: 0.45, cutBefore: true, cutAfter: false });
  });

  it("ignora o que está fora da janela", () => {
    expect(placeSegments([seg("a", "2026-12-01", "2026-12-05"), seg("b", "2026-12-19", "2026-12-21", 0.625, 0.45)], "2026-12-05", 14)).toEqual([]);
  });
});
