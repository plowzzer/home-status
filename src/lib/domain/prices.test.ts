import { describe, expect, it } from "vitest";
import { nightAdjustment, minimumStayAtCheckIn, nightPrice, suggestedAmount, type Adjustment } from "./prices";

const base = 30000;
const christmas: Adjustment = { id: 1, start: "2026-12-20", end: "2027-01-03", priceCents: 55000, minimumStay: 5 };
const weekend: Adjustment = { id: 2, start: "2026-12-26", end: "2026-12-28", priceCents: 70000, minimumStay: null };

describe("precoDaNoite", () => {
  it("sem ajuste vale o preço-base", () => {
    expect(nightPrice("2026-12-10", base, [christmas])).toBe(30000);
  });
  it("dentro do ajuste vale o preço do ajuste; o dia do fim já não conta", () => {
    expect(nightPrice("2026-12-20", base, [christmas])).toBe(55000);
    expect(nightPrice("2027-01-02", base, [christmas])).toBe(55000);
    expect(nightPrice("2027-01-03", base, [christmas])).toBe(30000);
  });
  it("ajustes sobrepostos: o mais recente (maior id) vence", () => {
    expect(nightPrice("2026-12-26", base, [christmas, weekend])).toBe(70000);
    expect(nightPrice("2026-12-26", base, [weekend, christmas])).toBe(70000);
    expect(nightAdjustment("2026-12-25", [christmas, weekend])?.id).toBe(1);
  });
});

describe("valorSugerido", () => {
  it("soma as noites, cada uma no seu preço (a saída não conta)", () => {
    // 18, 19 a 30000; 20 a 55000  => entrada 18, saída 21
    expect(suggestedAmount("2026-12-18", "2026-12-21", base, [christmas])).toBe(30000 + 30000 + 55000);
  });
  it("atravessa o mês", () => {
    expect(suggestedAmount("2026-12-31", "2027-01-02", base, [christmas])).toBe(55000 * 2);
  });
  it("zero noites vale zero", () => {
    expect(suggestedAmount("2026-12-10", "2026-12-10", base, [])).toBe(0);
  });
});

describe("estadiaMinimaNaEntrada", () => {
  it("vem do ajuste que cobre a noite de entrada", () => {
    expect(minimumStayAtCheckIn("2026-12-22", [christmas])).toBe(5);
    expect(minimumStayAtCheckIn("2026-12-10", [christmas])).toBeNull();
    expect(minimumStayAtCheckIn("2026-12-26", [christmas, weekend])).toBeNull(); // o mais recente não exige mínimo
  });
});
