import { describe, expect, it } from "vitest";
import { generateToken, tokenHash, constantTimeEqual } from "./tokens";

describe("tokens", () => {
  it("gera tokens longos e diferentes", () => {
    const a = generateToken();
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(a).not.toBe(generateToken());
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("o hash é estável para o mesmo segredo e muda com outro segredo", () => {
    expect(tokenHash("t", "s1")).toBe(tokenHash("t", "s1"));
    expect(tokenHash("t", "s1")).not.toBe(tokenHash("t", "s2"));
    expect(tokenHash("t", "s1")).not.toContain("t".repeat(10));
  });

  it("compara em tempo constante sem quebrar com tamanhos diferentes", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});
