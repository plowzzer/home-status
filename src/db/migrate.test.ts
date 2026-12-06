import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb } from "./client";
import { applyMigrations, readStartCount, recordStart } from "./migrate";

describe("database", () => {
  it("aplica as migrações e pode repeti-las sem erro", () => {
    const db = createDb(":memory:");
    applyMigrations(db);
    applyMigrations(db);
    const tables = db.all<{ name: string }>(sql`select name from sqlite_master where type = 'table' and name = 'settings'`);
    expect(tables).toHaveLength(1);
  });

  it("conta os inícios do servidor", () => {
    const db = createDb(":memory:");
    applyMigrations(db);
    expect(readStartCount(db)).toBe(0);
    expect(recordStart(db)).toBe(1);
    expect(recordStart(db)).toBe(2);
  });

  it("liga as chaves estrangeiras", () => {
    const db = createDb(":memory:");
    expect(db.get<{ foreign_keys: number }>(sql`pragma foreign_keys`)?.foreign_keys).toBe(1);
  });
});
