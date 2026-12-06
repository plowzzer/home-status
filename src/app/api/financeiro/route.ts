import { connection } from "next/server";
import { NextResponse } from "next/server";
import { pode, type Papel } from "@/lib/acesso/politicas";
import { usuarioAtual } from "@/lib/acesso/sessao";

// Prova de ponta a ponta de que a API respeita o papel: quem não é Dono não recebe nem o formato dos dados.
export async function GET() {
  await connection();
  const u = await usuarioAtual();
  if (!u) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  if (!pode(u.papel as Papel, "financeiro", "ler")) return NextResponse.json({ erro: "Sem permissão." }, { status: 403 });
  return NextResponse.json({ lancamentos: [] });
}
