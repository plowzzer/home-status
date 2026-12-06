import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { lerInicios } from "@/db/migrar";

export async function GET() {
  await connection(); // dinâmica: lê o banco a cada chamada, nunca no build
  const db = getDb();
  const modo = db.get<{ journal_mode: string }>(sql`pragma journal_mode`);
  return Response.json({
    ok: true,
    journalMode: modo?.journal_mode,
    inicios: lerInicios(db),
  });
}
