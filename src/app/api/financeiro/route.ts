import { connection } from "next/server";
import { NextResponse } from "next/server";
import { can, type Role } from "@/lib/access/policies";
import { currentUser } from "@/lib/access/session";

// Prova de ponta a ponta de que a API respeita o papel: quem não é Dono não recebe nem o formato dos dados.
export async function GET() {
  await connection();
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (!can(u.role as Role, "finance", "read")) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  return NextResponse.json({ entries: [] });
}
