import { describe, expect, it } from "vitest";
import { matchesName, stripAccents } from "./search";

describe("semAcento", () => {
  it("tira acentos e maiúsculas", () => {
    expect(stripAccents("  José da Conceição ")).toBe("jose da conceicao");
  });
});

describe("combinaNome", () => {
  it("ignora acento e maiúscula", () => {
    expect(matchesName("José Antônio", "jose antonio")).toBe(true);
    expect(matchesName("Maria", "MARIA")).toBe(true);
  });

  it("acha por parte do nome, em qualquer ordem", () => {
    expect(matchesName("Maria Souza Lima", "lima maria")).toBe(true);
    expect(matchesName("Maria Souza Lima", "sou")).toBe(true);
  });

  it("recusa quando falta alguma palavra", () => {
    expect(matchesName("Maria Souza", "maria pereira")).toBe(false);
  });

  it("busca vazia combina com todos", () => {
    expect(matchesName("Maria", "")).toBe(true);
    expect(matchesName("Maria", "   ")).toBe(true);
  });
});
