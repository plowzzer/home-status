import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { readStartCount } from "@/db/migrate";

export async function GET() {
  await connection(); // dinâmica: lê o banco a cada chamada, nunca no build
  const db = getDb();
  const mode = db.get<{ journal_mode: string }>(sql`pragma journal_mode`);
  return Response.json({
    ok: true,
    journalMode: mode?.journal_mode,
    starts: readStartCount(db),
  });
}
