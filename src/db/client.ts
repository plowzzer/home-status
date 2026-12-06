import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import * as schema from "./schema";

export type Db = ReturnType<typeof createDb>;

/** Abre o SQLite com as opções que o app assume: WAL, chaves estrangeiras e espera por trava. */
export function createDb(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("synchronous = NORMAL");
  return drizzle(sqlite, { schema });
}

export function databasePath() {
  return process.env.DATABASE_PATH ?? "./data/app.db";
}

// Uma conexão por processo; em desenvolvimento o cache global evita abrir outra a cada recarga.
const globalWithDb = globalThis as typeof globalThis & { __db?: Db };

export function getDb(): Db {
  globalWithDb.__db ??= createDb(databasePath());
  return globalWithDb.__db;
}
