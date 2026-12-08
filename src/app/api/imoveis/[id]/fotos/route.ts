import { revalidatePath } from "next/cache";
import { connection, NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { currentUser } from "@/lib/access/session";
import { can } from "@/lib/access/policies";
import { MAX_PHOTO_BYTES, PHOTO_TOO_BIG } from "@/lib/photos/limits";
import { addPhoto } from "@/lib/photos/service";

// Envio de uma Foto: o corpo é o próprio arquivo. É rota, e não Server Action, para não aumentar o limite de corpo
// de todas as ações (inclusive o login). Exigir Content-Type de imagem faz outro site esbarrar na checagem de CORS.

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Lê o corpo parando assim que passa do limite; null quando passou. */
async function readLimited(request: Request, max: number): Promise<Uint8Array | null> {
  if (Number(request.headers.get("content-length") ?? 0) > max) return null;
  if (!request.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const chunk = part.value;
    size += chunk.length;
    if (size > max) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: Request, { params }: RouteContext<"/api/imoveis/[id]/fotos">) {
  await connection();
  const u = await currentUser();
  if (!u) return refuse("Sua sessão terminou. Entre de novo.", 401);
  // Antes de ler o corpo: quem não pode enviar não faz o servidor guardar nada na memória.
  if (!can(u.role, "property", "write")) return refuse("Você não tem permissão para isso.", 403);
  if (!request.headers.get("content-type")?.startsWith("image/")) return refuse("Envie uma foto.", 415);
  const bytes = await readLimited(request, MAX_PHOTO_BYTES);
  if (!bytes) return refuse(PHOTO_TOO_BIG, 413);
  const r = addPhoto(getDb(), u, Number((await params).id), bytes);
  if (!r.ok) return refuse(r.message, r.reason === "not_found" ? 404 : 400);
  revalidatePath("/", "layout");
  return NextResponse.json({ id: r.id }, { status: 201 });
}
