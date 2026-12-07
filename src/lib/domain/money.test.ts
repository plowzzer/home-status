import { describe, expect, it } from "vitest";
import { centsToField, formatCurrency, formatCurrencyShort, parseCurrency } from "./money";

describe("lerReais", () => {
  it("lê valores no formato brasileiro", () => {
    expect(parseCurrency("350")).toBe(35000);
    expect(parseCurrency("350,5")).toBe(35050);
    expect(parseCurrency("1.234,56")).toBe(123456);
    expect(parseCurrency("R$ 1.234,56")).toBe(123456);
    expect(parseCurrency(" 0,99 ")).toBe(99);
  });
  it("aceita ponto como decimal quando não há vírgula e há 1 ou 2 casas", () => {
    expect(parseCurrency("350.50")).toBe(35050);
  });
  it("rejeita lixo, negativo e mais de 2 casas", () => {
    expect(parseCurrency("")).toBeNull();
    expect(parseCurrency("abc")).toBeNull();
    expect(parseCurrency("-10")).toBeNull();
    expect(parseCurrency("10,999")).toBeNull();
  });
});

describe("formatarReais", () => {
  it("formata centavos em reais", () => {
    expect(formatCurrency(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
    expect(formatCurrency(0).replace(/\s/g, " ")).toBe("R$ 0,00");
  });
});

describe("formatarReaisCurto", () => {
  it("arredonda para reais inteiros", () => {
    expect(formatCurrencyShort(30000).replace(/\s/g, " ")).toBe("R$ 300");
    expect(formatCurrencyShort(123400).replace(/\s/g, " ")).toBe("R$ 1.234");
    expect(formatCurrencyShort(22050).replace(/\s/g, " ")).toBe("R$ 220,50");
  });
});

describe("centsToField", () => {
  it("escreve centavos como o campo do formulário espera, e parseCurrency lê de volta", () => {
    expect(centsToField(35000)).toBe("350,00");
    expect(centsToField(5)).toBe("0,05");
    expect(centsToField(123456)).toBe("1234,56");
    expect(parseCurrency(centsToField(123456))).toBe(123456);
  });
});
