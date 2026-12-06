import { describe, expect, it } from "vitest";
import { gerarToken, hashDoToken, iguaisEmTempoConstante } from "./tokens";

describe("tokens", () => {
  it("gera tokens longos e diferentes", () => {
    const a = gerarToken();
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(a).not.toBe(gerarToken());
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("o hash é estável para o mesmo segredo e muda com outro segredo", () => {
    expect(hashDoToken("t", "s1")).toBe(hashDoToken("t", "s1"));
    expect(hashDoToken("t", "s1")).not.toBe(hashDoToken("t", "s2"));
    expect(hashDoToken("t", "s1")).not.toContain("t".repeat(10));
  });

  it("compara em tempo constante sem quebrar com tamanhos diferentes", () => {
    expect(iguaisEmTempoConstante("abc", "abc")).toBe(true);
    expect(iguaisEmTempoConstante("abc", "abd")).toBe(false);
    expect(iguaisEmTempoConstante("abc", "abcd")).toBe(false);
  });
});
