import { createHash } from "node:crypto";
import { desc, eq, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { mcpCode, mcpConnection, user } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { constantTimeEqual, generateToken, tokenHash } from "@/lib/access/tokens";

// Autorização das conexões do Claude (OAuth 2.1 com PKCE). Não há cadastro de clientes: qualquer client_id serve,
// porque o código só é entregue num endereço desta lista fechada e só é trocado por quem tem o verificador do PKCE.

export const CODE_DURATION_MS = 5 * 60 * 1000;
export const ACCESS_DURATION_MS = 60 * 60 * 1000;
export const REFRESH_DURATION_MS = 90 * 24 * 60 * 60 * 1000;

export const LEVELS = ["read", "write"] as const;
export type Level = (typeof LEVELS)[number];

const CLAUDE_CALLBACKS = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"];

/** O nome de quem vai receber o acesso, ou null se o endereço de volta não é aceito. */
export function clientFor(redirectUri: string): string | null {
  if (CLAUDE_CALLBACKS.includes(redirectUri)) return "Claude (claude.ai, celular e Desktop)";
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return null;
  }
  const loopback = url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  return loopback && !url.username && !url.password && !url.hash ? "Claude Code (neste computador)" : null;
}

export type AuthorizationRequest = { clientId: string; redirectUri: string; challenge: string; state: string; client: string };

/**
 * Confere o pedido de autorização. Sem `redirect` no erro, nada pode ser devolvido ao endereço pedido:
 * ele não é confiável.
 */
export function parseAuthorization(params: Record<string, unknown>, resource: string): { ok: true; request: AuthorizationRequest } | { ok: false; message: string } {
  const get = (name: string) => (typeof params[name] === "string" ? (params[name] as string) : "");
  const redirectUri = get("redirect_uri");
  const client = clientFor(redirectUri);
  if (!client) return { ok: false, message: "O endereço de volta deste pedido não é do Claude." };
  const clientId = get("client_id");
  if (!clientId || clientId.length > 500) return { ok: false, message: "Pedido sem identificação do aplicativo." };
  if (get("response_type") !== "code") return { ok: false, message: "Tipo de resposta não aceito." };
  const challenge = get("code_challenge");
  if (get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return { ok: false, message: "Pedido sem a proteção PKCE." };
  if (get("resource") && get("resource") !== resource) return { ok: false, message: "O pedido é para outro endereço. Confira o APP_URL do servidor." };
  return { ok: true, request: { clientId, redirectUri, challenge, state: get("state"), client } };
}

/** Só quem administra o app (Dono) pode conectar o Claude. */
const mayConnect = (u: { role: string; active: boolean; mustChangePassword: boolean } | undefined) =>
  !!u && u.active && !u.mustChangePassword && can(u.role as "owner", "settings", "write");

export function createAuthorizationCode(db: Db, secret: string, userId: number, level: Level, request: AuthorizationRequest, now = new Date()): string | null {
  if (!mayConnect(db.select().from(user).where(eq(user.id, userId)).get())) return null;
  db.delete(mcpCode).where(lt(mcpCode.expiresAt, now)).run();
  const code = generateToken();
  const { clientId, redirectUri, challenge, client } = request;
  db.insert(mcpCode)
    .values({ id: tokenHash(code, secret), userId, level, client, clientId, redirectUri, challenge, expiresAt: new Date(now.getTime() + CODE_DURATION_MS) })
    .run();
  return code;
}

export type TokenResponse = { access_token: string; refresh_token: string; token_type: "Bearer"; expires_in: number };

function newTokens(secret: string, now: Date) {
  const access = generateToken();
  const refresh = generateToken();
  return {
    response: { access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: ACCESS_DURATION_MS / 1000 } satisfies TokenResponse,
    columns: {
      accessHash: tokenHash(access, secret),
      accessExpiresAt: new Date(now.getTime() + ACCESS_DURATION_MS),
      refreshHash: tokenHash(refresh, secret),
      refreshExpiresAt: new Date(now.getTime() + REFRESH_DURATION_MS),
    },
  };
}

export function exchangeCode(db: Db, secret: string, d: { code: string; clientId: string; redirectUri: string; verifier: string }, now = new Date()): TokenResponse | null {
  // Apagar e devolver na mesma instrução: o código só pode ser trocado uma vez, mesmo com pedidos simultâneos.
  const c = db.delete(mcpCode).where(eq(mcpCode.id, tokenHash(d.code, secret))).returning().get();
  if (!c || c.expiresAt <= now || c.clientId !== d.clientId || c.redirectUri !== d.redirectUri) return null;
  if (!constantTimeEqual(createHash("sha256").update(d.verifier).digest("base64url"), c.challenge)) return null;
  if (!mayConnect(db.select().from(user).where(eq(user.id, c.userId)).get())) return null;
  const tokens = newTokens(secret, now);
  db.insert(mcpConnection).values({ userId: c.userId, level: c.level, client: c.client, createdAt: now, ...tokens.columns }).run();
  return tokens.response;
}

/** Troca o token de renovação: o anterior deixa de valer. */
export function refreshTokens(db: Db, secret: string, refreshToken: string, now = new Date()): TokenResponse | null {
  return db.transaction(
    (tx) => {
      const c = tx.select().from(mcpConnection).where(eq(mcpConnection.refreshHash, tokenHash(refreshToken, secret))).get();
      if (!c || c.refreshExpiresAt <= now) return null;
      if (!mayConnect(tx.select().from(user).where(eq(user.id, c.userId)).get())) return null;
      const tokens = newTokens(secret, now);
      tx.update(mcpConnection).set(tokens.columns).where(eq(mcpConnection.id, c.id)).run();
      return tokens.response;
    },
    { behavior: "immediate" },
  );
}

export type Access = { connectionId: number; level: Level; actor: { id: number; role: "owner" } };

export function verifyAccess(db: Db, secret: string, token: string, now = new Date()): Access | null {
  const c = db.select().from(mcpConnection).where(eq(mcpConnection.accessHash, tokenHash(token, secret))).get();
  if (!c || c.accessExpiresAt <= now) return null;
  const u = db.select().from(user).where(eq(user.id, c.userId)).get();
  if (!mayConnect(u)) return null;
  db.update(mcpConnection).set({ lastUsedAt: now }).where(eq(mcpConnection.id, c.id)).run();
  return { connectionId: c.id, level: c.level, actor: { id: c.userId, role: u!.role as "owner" } };
}

export type Connection = { id: number; client: string; level: Level; createdAt: Date; lastUsedAt: Date | null; userName: string };

export function listConnections(db: Db, actor: { role: string }, now = new Date()): Connection[] {
  if (!can(actor.role as "owner", "settings", "read")) return [];
  db.delete(mcpConnection).where(lt(mcpConnection.refreshExpiresAt, now)).run();
  return db
    .select({ id: mcpConnection.id, client: mcpConnection.client, level: mcpConnection.level, createdAt: mcpConnection.createdAt, lastUsedAt: mcpConnection.lastUsedAt, userName: user.name })
    .from(mcpConnection)
    .innerJoin(user, eq(user.id, mcpConnection.userId))
    .orderBy(desc(mcpConnection.createdAt))
    .all();
}

export function revokeConnection(db: Db, actor: { role: string }, id: number): boolean {
  if (!can(actor.role as "owner", "settings", "write")) return false;
  return db.delete(mcpConnection).where(eq(mcpConnection.id, id)).run().changes > 0;
}
