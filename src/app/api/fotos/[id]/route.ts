import { connection } from "next/server";
import { getDb } from "@/db/client";
import { currentUser } from "@/lib/access/session";
import { readPhoto } from "@/lib/photos/service";

export async function GET(request: Request, { params }: RouteContext<"/api/fotos/[id]">) {
  await connection();
  const u = await currentUser();
  if (!u) return new Response(null, { status: 401 });
  const photo = readPhoto(getDb(), u, Number((await params).id));
  if (!photo) return new Response(null, { status: 404 });
  // O navegador guarda a foto, mas pergunta antes de mostrar de novo: quem perdeu o acesso ou saiu deixa de vê-la.
  // Uma foto nunca muda e o nome do arquivo não se repete, nem depois de importar um backup: ele serve de ETag.
  const etag = `"${photo.file}"`;
  const cache = { "Cache-Control": "private, no-cache", ETag: etag };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: cache });
  return new Response(photo.bytes, { headers: { ...cache, "Content-Type": photo.mime, "X-Content-Type-Options": "nosniff" } });
}
