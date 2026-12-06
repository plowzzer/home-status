import { describe, expect, it } from "vitest";
import { formatarReais, formatarReaisCurto, lerReais } from "./dinheiro";

describe("lerReais", () => {
  it("lê valores no formato brasileiro", () => {
    expect(lerReais("350")).toBe(35000);
    expect(lerReais("350,5")).toBe(35050);
    expect(lerReais("1.234,56")).toBe(123456);
    expect(lerReais("R$ 1.234,56")).toBe(123456);
    expect(lerReais(" 0,99 ")).toBe(99);
  });
  it("aceita ponto como decimal quando não há vírgula e há 1 ou 2 casas", () => {
    expect(lerReais("350.50")).toBe(35050);
  });
  it("rejeita lixo, negativo e mais de 2 casas", () => {
    expect(lerReais("")).toBeNull();
    expect(lerReais("abc")).toBeNull();
    expect(lerReais("-10")).toBeNull();
    expect(lerReais("10,999")).toBeNull();
  });
});

describe("formatarReais", () => {
  it("formata centavos em reais", () => {
    expect(formatarReais(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
    expect(formatarReais(0).replace(/\s/g, " ")).toBe("R$ 0,00");
  });
});

describe("formatarReaisCurto", () => {
  it("arredonda para reais inteiros", () => {
    expect(formatarReaisCurto(30000).replace(/\s/g, " ")).toBe("R$ 300");
    expect(formatarReaisCurto(123456).replace(/\s/g, " ")).toBe("R$ 1.235");
  });
});
