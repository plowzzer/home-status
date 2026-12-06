import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { join } from "node:path";
import type { Db } from "./client";
import { settings } from "./schema";

export function migrationsFolder() {
  return process.env.MIGRATIONS_DIR ?? join(process.cwd(), "drizzle");
}

/** Aplica as migrações pendentes. Idempotente: pode rodar a cada subida do servidor. */
export function applyMigrations(db: Db, folder = migrationsFolder()) {
  migrate(db, { migrationsFolder: folder });
}

/** Conta quantas vezes o servidor subiu com este banco. Serve de prova de que o volume persiste. */
export function recordStart(db: Db): number {
  db.insert(settings)
    .values({ key: "starts", value: "1" })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: sql`cast(${settings.value} as integer) + 1`, updatedAt: new Date() },
    })
    .run();
  return readStartCount(db);
}

export function readStartCount(db: Db): number {
  const row = db.select().from(settings).where(eq(settings.key, "starts")).get();
  return row ? Number(row.value) : 0;
}
