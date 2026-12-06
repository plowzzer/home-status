import { describe, expect, it } from "vitest";
import { checkAttempts } from "./limit";

const t = (min: number) => new Date(Date.UTC(2026, 11, 6, 12, min));

describe("limite de tentativas de login", () => {
  it("libera com poucas falhas", () => {
    expect(checkAttempts([t(0), t(1), t(2), t(3)], t(4)).blocked).toBe(false);
  });

  it("bloqueia na quinta falha dentro da janela e diz até quando", () => {
    const r = checkAttempts([t(0), t(1), t(2), t(3), t(4)], t(5));
    expect(r.blocked).toBe(true);
    expect(r.until).toEqual(t(19)); // última falha + 15 min
  });

  it("falhas antigas (fora da janela de 15 min) não contam", () => {
    expect(checkAttempts([t(0), t(1), t(2), t(3), t(4)], t(30)).blocked).toBe(false);
  });

  it("depois do tempo de bloqueio volta a liberar", () => {
    expect(checkAttempts([t(0), t(1), t(2), t(3), t(4)], t(19)).blocked).toBe(false);
  });
});
