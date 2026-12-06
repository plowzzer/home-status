import { describe, expect, it } from "vitest";
import { generateHash, validatePassword, verifyPassword } from "./password";

describe("password", () => {
  it("o hash confere com a senha certa e recusa a errada", async () => {
    const hash = await generateHash("uma-senha-bem-longa");
    expect(await verifyPassword("uma-senha-bem-longa", hash)).toBe(true);
    expect(await verifyPassword("outra-senha-longa", hash)).toBe(false);
  });

  it("não repete o hash para a mesma senha (sal aleatório) e não guarda a senha", async () => {
    const a = await generateHash("uma-senha-bem-longa");
    const b = await generateHash("uma-senha-bem-longa");
    expect(a).not.toBe(b);
    expect(a).not.toContain("uma-senha-bem-longa");
  });

  it("hash malformado nunca confere", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "scrypt$1$2")).toBe(false);
    expect(await verifyPassword("x", "md5$aaa$bbb")).toBe(false);
  });

  it("exige tamanho mínimo e recusa senha igual ao e-mail", () => {
    expect(validatePassword("curta", "a@b.com")).toMatch(/10 caracteres/);
    expect(validatePassword("a@b.com-a@b.com", "a@b.com")).toBeNull();
    expect(validatePassword("A@B.COM", "a@b.com")).not.toBeNull();
    expect(validatePassword("x".repeat(201), "a@b.com")).toMatch(/200/);
    expect(validatePassword("uma-senha-bem-longa", "a@b.com")).toBeNull();
  });
});
