import { connection } from "next/server";
import { getDb } from "@/db/client";
import { currentUser } from "@/lib/access/session";
import { readPhoto } from "@/lib/photos/service";

export async function GET(_: Request, { params }: RouteContext<"/api/fotos/[id]">) {
  await connection();
  const u = await currentUser();
  if (!u) return new Response(null, { status: 401 });
  const photo = readPhoto(getDb(), u, Number((await params).id));
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo.bytes, {
    headers: {
      "Content-Type": photo.mime,
      "X-Content-Type-Options": "nosniff",
      // Uma foto nunca muda e o id não se repete; "private" porque depende de quem está logado.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
