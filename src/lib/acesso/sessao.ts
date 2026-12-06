import { cache } from "react";
import { cookies, headers } from "next/headers";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { pode, type Acao, type Papel, type Recurso } from "./politicas";
import { segredoDaSessao } from "./segredo";
import { existeUsuario, encerrarSessao, usuarioPorToken, type UsuarioPublico } from "./servico";

const COOKIE = "sessao";

function segredo(): string {
  return segredoDaSessao(getDb());
}

/** Endereço público do app, usado nos links de convite e recuperação. */
export async function urlBase(): Promise<string> {
  const configurado = process.env.APP_URL?.trim();
  if (configurado) return configurado.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function iniciarSessao(token: string, expiraEm: Date): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
    path: "/",
    expires: expiraEm,
  });
}

export async function sairDaSessao(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) encerrarSessao(getDb(), segredo(), token);
  jar.delete(COOKIE);
}

/** Quem está logado agora (null se ninguém). Uma consulta por requisição. */
export const usuarioAtual = cache(async (): Promise<UsuarioPublico | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  // A validade da sessão depende da hora atual: isso só pode rodar a cada requisição, nunca no HTML pré-gerado.
  await io();
  return usuarioPorToken(getDb(), segredo(), token);
});

/** Para páginas protegidas: sem sessão, vai para o login (ou para o primeiro acesso se o app é novo). */
export async function exigirUsuario(): Promise<UsuarioPublico> {
  const u = await usuarioAtual();
  if (u) return u;
  redirect(existeUsuario(getDb()) ? "/entrar" : "/primeiro-acesso");
}

/** Para páginas: quem não pode ver o recurso recebe "não encontrado", sem revelar que ele existe. */
export async function exigirPode(recurso: Recurso, acao: Acao = "ler"): Promise<UsuarioPublico> {
  const u = await exigirUsuario();
  if (!pode(u.papel as Papel, recurso, acao)) notFound();
  return u;
}
