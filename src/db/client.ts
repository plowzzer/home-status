import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import * as schema from "./schema";

export type Db = ReturnType<typeof criarDb>;

/** Abre o SQLite com as opções que o app assume: WAL, chaves estrangeiras e espera por trava. */
export function criarDb(caminho: string) {
  if (caminho !== ":memory:") mkdirSync(dirname(caminho), { recursive: true });
  const sqlite = new Database(caminho);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("synchronous = NORMAL");
  return drizzle(sqlite, { schema });
}

export function caminhoDoBanco() {
  return process.env.DATABASE_PATH ?? "./data/app.db";
}

// Uma conexão por processo; em desenvolvimento o cache global evita abrir outra a cada recarga.
const globalComDb = globalThis as typeof globalThis & { __db?: Db };

export function getDb(): Db {
  globalComDb.__db ??= criarDb(caminhoDoBanco());
  return globalComDb.__db;
}
