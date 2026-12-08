import { createWriteStream, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import { revalidatePath } from "next/cache";
import { connection, NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { currentUser, signOut } from "@/lib/access/session";
import { can } from "@/lib/access/policies";
import { confirmPassword } from "@/lib/access/service";
import { createBackup, MAX_BACKUP_BYTES, restoreBackup } from "@/lib/backup/service";

// Exportar (GET) e importar (POST) todos os dados. É rota, e não Server Action, porque o arquivo pode ser grande.

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

async function owner() {
  await connection();
  const u = await currentUser();
  if (!u) return { refused: refuse("Sua sessão terminou. Entre de novo.", 401) };
  if (!can(u.role, "settings", "write")) return { refused: refuse("Você não tem permissão para isso.", 403) };
  return { user: u };
}

export async function GET() {
  const { refused } = await owner();
  if (refused) return refused;
  const name = `gestao-de-imoveis-${new Date().toLocaleDateString("sv-SE")}.tar.gz`;
  return new Response(Readable.toWeb(createBackup(getDb())) as BodyInit, {
    headers: { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const { user, refused } = await owner();
  if (refused) return refused;
  // Exigir este Content-Type faz outro site esbarrar na checagem de CORS.
  if (request.headers.get("content-type") !== "application/gzip" || !request.body) return refuse("Envie o arquivo de backup.", 415);
  // A senha vem antes de ler o corpo: sem ela o servidor não guarda nada. Codificada, porque cabeçalho só leva ASCII.
  let password: string;
  try {
    password = decodeURIComponent(request.headers.get("x-password") ?? "");
  } catch {
    return refuse("Senha atual incorreta.", 400);
  }
  const confirmed = await confirmPassword(getDb(), user.id, password);
  if (!confirmed.ok) return refuse(confirmed.message, 400);

  const work = mkdtempSync(join(tmpdir(), "upload-"));
  try {
    const archive = join(work, "backup.tar.gz");
    let size = 0;
    const limit = new Transform({
      transform(chunk: Buffer, _, done) {
        size += chunk.length;
        done(size > MAX_BACKUP_BYTES ? new Error("grande demais") : null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(request.body as ReadableStream), limit, createWriteStream(archive));
    } catch {
      return refuse(size > MAX_BACKUP_BYTES ? "O backup é grande demais." : "O envio foi interrompido.", size > MAX_BACKUP_BYTES ? 413 : 400);
    }
    const r = await restoreBackup(getDb(), archive);
    if (!r.ok) return refuse(r.message, 400);
    await signOut();
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
