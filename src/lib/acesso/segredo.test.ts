import { describe, expect, it } from "vitest";
import { criarDb } from "@/db/client";
import { aplicarMigracoes } from "@/db/migrar";
import { segredoDaSessao } from "./segredo";

function dbMigrado() {
  const db = criarDb(":memory:");
  aplicarMigracoes(db);
  return db;
}

describe("segredoDaSessao", () => {
  it("usa SESSION_SECRET quando definido", () => {
    const s = "x".repeat(40);
    expect(segredoDaSessao(dbMigrado(), { SESSION_SECRET: s })).toBe(s);
  });

  it("recusa um SESSION_SECRET curto", () => {
    expect(() => segredoDaSessao(dbMigrado(), { SESSION_SECRET: "curto" })).toThrow(/32/);
  });

  it("sem variável, gera uma vez e reaproveita", () => {
    const db = dbMigrado();
    const a = segredoDaSessao(db, {});
    expect(a).toHaveLength(64);
    expect(segredoDaSessao(db, {})).toBe(a);
    expect(segredoDaSessao(dbMigrado(), {})).not.toBe(a);
  });
});
