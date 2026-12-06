import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { settings } from "@/db/schema";

const KEY = "session_secret";

/**
 * Segredo que protege os hashes de sessão. Vem de SESSION_SECRET quando definido;
 * sem ele, geramos um uma vez e guardamos no próprio banco, assim o app funciona sem configuração
 * e as sessões sobrevivem a reinícios.
 */
export function sessionSecret(db: Db, env: Record<string, string | undefined> = process.env): string {
  const fromEnvironment = env.SESSION_SECRET?.trim();
  if (fromEnvironment) {
    if (fromEnvironment.length < 32) throw new Error("SESSION_SECRET precisa ter pelo menos 32 caracteres.");
    return fromEnvironment;
  }
  const existing = db.select().from(settings).where(eq(settings.key, KEY)).get();
  if (existing) return existing.value;
  const generated = randomBytes(32).toString("hex");
  // onConflictDoNothing: dois processos iniciando juntos acabam usando o mesmo valor.
  db.insert(settings).values({ key: KEY, value: generated }).onConflictDoNothing().run();
  return db.select().from(settings).where(eq(settings.key, KEY)).get()!.value;
}
