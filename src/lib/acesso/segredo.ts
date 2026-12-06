import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { configuracao } from "@/db/schema";

const CHAVE = "segredo_sessao";

/**
 * Segredo que protege os hashes de sessão. Vem de SESSION_SECRET quando definido;
 * sem ele, geramos um uma vez e guardamos no próprio banco, assim o app funciona sem configuração
 * e as sessões sobrevivem a reinícios.
 */
export function segredoDaSessao(db: Db, env: Record<string, string | undefined> = process.env): string {
  const doAmbiente = env.SESSION_SECRET?.trim();
  if (doAmbiente) {
    if (doAmbiente.length < 32) throw new Error("SESSION_SECRET precisa ter pelo menos 32 caracteres.");
    return doAmbiente;
  }
  const existente = db.select().from(configuracao).where(eq(configuracao.chave, CHAVE)).get();
  if (existente) return existente.valor;
  const novo = randomBytes(32).toString("hex");
  // onConflictDoNothing: dois processos iniciando juntos acabam usando o mesmo valor.
  db.insert(configuracao).values({ chave: CHAVE, valor: novo }).onConflictDoNothing().run();
  return db.select().from(configuracao).where(eq(configuracao.chave, CHAVE)).get()!.valor;
}
