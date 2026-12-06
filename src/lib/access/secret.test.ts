import { describe, expect, it } from "vitest";
import { createDb } from "@/db/client";
import { applyMigrations } from "@/db/migrate";
import { sessionSecret } from "./secret";

function migratedDb() {
  const db = createDb(":memory:");
  applyMigrations(db);
  return db;
}

describe("segredoDaSessao", () => {
  it("usa SESSION_SECRET quando definido", () => {
    const s = "x".repeat(40);
    expect(sessionSecret(migratedDb(), { SESSION_SECRET: s })).toBe(s);
  });

  it("recusa um SESSION_SECRET curto", () => {
    expect(() => sessionSecret(migratedDb(), { SESSION_SECRET: "short" })).toThrow(/32/);
  });

  it("sem variável, gera uma vez e reaproveita", () => {
    const db = migratedDb();
    const a = sessionSecret(db, {});
    expect(a).toHaveLength(64);
    expect(sessionSecret(db, {})).toBe(a);
    expect(sessionSecret(migratedDb(), {})).not.toBe(a);
  });
});
