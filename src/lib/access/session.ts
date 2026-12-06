import { cache } from "react";
import { cookies, headers } from "next/headers";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { can, type Action, type Role, type Resource } from "./policies";
import { sessionSecret } from "./secret";
import { userExists, endSession, userByToken, type PublicUser } from "./service";

const COOKIE = "session";

function secret(): string {
  return sessionSecret(getDb());
}

/** Endereço público do app, usado nos links de convite e recuperação. */
export async function urlBase(): Promise<string> {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function startSession(token: string, expiresAt: Date): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) endSession(getDb(), secret(), token);
  jar.delete(COOKIE);
}

/** Quem está logado agora (null se ninguém). Uma consulta por requisição. */
export const currentUser = cache(async (): Promise<PublicUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  // A validade da sessão depende da hora atual: isso só pode rodar a cada requisição, nunca no HTML pré-gerado.
  await io();
  return userByToken(getDb(), secret(), token);
});

/** Para páginas protegidas: sem sessão, vai para o login (ou para o primeiro acesso se o app é novo). */
export async function requireUser(): Promise<PublicUser> {
  const u = await currentUser();
  if (u) return u;
  redirect(userExists(getDb()) ? "/entrar" : "/primeiro-acesso");
}

/** Para páginas: quem não pode ver o recurso recebe "não encontrado", sem revelar que ele existe. */
export async function requireAccess(resource: Resource, action: Action = "read"): Promise<PublicUser> {
  const u = await requireUser();
  if (!can(u.role as Role, resource, action)) notFound();
  return u;
}
