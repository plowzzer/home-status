import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { join } from "node:path";
import type { Db } from "./client";
import { configuracao } from "./schema";

export function pastaDeMigracoes() {
  return process.env.MIGRATIONS_DIR ?? join(process.cwd(), "drizzle");
}

/** Aplica as migrações pendentes. Idempotente: pode rodar a cada subida do servidor. */
export function aplicarMigracoes(db: Db, pasta = pastaDeMigracoes()) {
  migrate(db, { migrationsFolder: pasta });
}

/** Conta quantas vezes o servidor subiu com este banco. Serve de prova de que o volume persiste. */
export function registrarInicio(db: Db): number {
  db.insert(configuracao)
    .values({ chave: "inicios", valor: "1" })
    .onConflictDoUpdate({
      target: configuracao.chave,
      set: { valor: sql`cast(${configuracao.valor} as integer) + 1`, atualizadoEm: new Date() },
    })
    .run();
  return lerInicios(db);
}

export function lerInicios(db: Db): number {
  const linha = db.select().from(configuracao).where(eq(configuracao.chave, "inicios")).get();
  return linha ? Number(linha.valor) : 0;
}
