import { describe, expect, it } from "vitest";
import { ajusteDaNoite, estadiaMinimaNaEntrada, precoDaNoite, valorSugerido, type Ajuste } from "./precos";

const base = 30000;
const natal: Ajuste = { id: 1, inicio: "2026-12-20", fim: "2027-01-03", precoCentavos: 55000, estadiaMinima: 5 };
const fds: Ajuste = { id: 2, inicio: "2026-12-26", fim: "2026-12-28", precoCentavos: 70000, estadiaMinima: null };

describe("precoDaNoite", () => {
  it("sem ajuste vale o preço-base", () => {
    expect(precoDaNoite("2026-12-10", base, [natal])).toBe(30000);
  });
  it("dentro do ajuste vale o preço do ajuste; o dia do fim já não conta", () => {
    expect(precoDaNoite("2026-12-20", base, [natal])).toBe(55000);
    expect(precoDaNoite("2027-01-02", base, [natal])).toBe(55000);
    expect(precoDaNoite("2027-01-03", base, [natal])).toBe(30000);
  });
  it("ajustes sobrepostos: o mais recente (maior id) vence", () => {
    expect(precoDaNoite("2026-12-26", base, [natal, fds])).toBe(70000);
    expect(precoDaNoite("2026-12-26", base, [fds, natal])).toBe(70000);
    expect(ajusteDaNoite("2026-12-25", [natal, fds])?.id).toBe(1);
  });
});

describe("valorSugerido", () => {
  it("soma as noites, cada uma no seu preço (a saída não conta)", () => {
    // 18, 19 a 30000; 20 a 55000  => entrada 18, saída 21
    expect(valorSugerido("2026-12-18", "2026-12-21", base, [natal])).toBe(30000 + 30000 + 55000);
  });
  it("atravessa o mês", () => {
    expect(valorSugerido("2026-12-31", "2027-01-02", base, [natal])).toBe(55000 * 2);
  });
  it("zero noites vale zero", () => {
    expect(valorSugerido("2026-12-10", "2026-12-10", base, [])).toBe(0);
  });
});

describe("estadiaMinimaNaEntrada", () => {
  it("vem do ajuste que cobre a noite de entrada", () => {
    expect(estadiaMinimaNaEntrada("2026-12-22", [natal])).toBe(5);
    expect(estadiaMinimaNaEntrada("2026-12-10", [natal])).toBeNull();
    expect(estadiaMinimaNaEntrada("2026-12-26", [natal, fds])).toBeNull(); // o mais recente não exige mínimo
  });
});
