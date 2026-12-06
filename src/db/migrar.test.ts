import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { criarDb } from "./client";
import { aplicarMigracoes, lerInicios, registrarInicio } from "./migrar";

describe("banco", () => {
  it("aplica as migrações e pode repeti-las sem erro", () => {
    const db = criarDb(":memory:");
    aplicarMigracoes(db);
    aplicarMigracoes(db);
    const tabelas = db.all<{ name: string }>(sql`select name from sqlite_master where type = 'table' and name = 'configuracao'`);
    expect(tabelas).toHaveLength(1);
  });

  it("conta os inícios do servidor", () => {
    const db = criarDb(":memory:");
    aplicarMigracoes(db);
    expect(lerInicios(db)).toBe(0);
    expect(registrarInicio(db)).toBe(1);
    expect(registrarInicio(db)).toBe(2);
  });

  it("liga as chaves estrangeiras", () => {
    const db = criarDb(":memory:");
    expect(db.get<{ foreign_keys: number }>(sql`pragma foreign_keys`)?.foreign_keys).toBe(1);
  });
});
