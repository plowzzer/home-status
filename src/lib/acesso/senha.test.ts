import { describe, expect, it } from "vitest";
import { gerarHash, validarSenha, verificarSenha } from "./senha";

describe("senha", () => {
  it("o hash confere com a senha certa e recusa a errada", async () => {
    const hash = await gerarHash("uma-senha-bem-longa");
    expect(await verificarSenha("uma-senha-bem-longa", hash)).toBe(true);
    expect(await verificarSenha("outra-senha-longa", hash)).toBe(false);
  });

  it("não repete o hash para a mesma senha (sal aleatório) e não guarda a senha", async () => {
    const a = await gerarHash("uma-senha-bem-longa");
    const b = await gerarHash("uma-senha-bem-longa");
    expect(a).not.toBe(b);
    expect(a).not.toContain("uma-senha-bem-longa");
  });

  it("hash malformado nunca confere", async () => {
    expect(await verificarSenha("x", "")).toBe(false);
    expect(await verificarSenha("x", "scrypt$1$2")).toBe(false);
    expect(await verificarSenha("x", "md5$aaa$bbb")).toBe(false);
  });

  it("exige tamanho mínimo e recusa senha igual ao e-mail", () => {
    expect(validarSenha("curta", "a@b.com")).toMatch(/10 caracteres/);
    expect(validarSenha("a@b.com-a@b.com", "a@b.com")).toBeNull();
    expect(validarSenha("A@B.COM", "a@b.com")).not.toBeNull();
    expect(validarSenha("x".repeat(201), "a@b.com")).toMatch(/200/);
    expect(validarSenha("uma-senha-bem-longa", "a@b.com")).toBeNull();
  });
});
