import { connection } from "next/server";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { getDb } from "@/db/client";
import { sessionSecret } from "@/lib/access/secret";
import { urlBase } from "@/lib/access/session";
import { unauthorized } from "@/lib/mcp/http";
import { verifyAccess, type Access } from "@/lib/mcp/oauth";
import { buildServer } from "@/lib/mcp/server";

const handler = createMcpHandler(({ authInfo }) => buildServer(getDb(), authInfo!.extra as unknown as Access));

async function serve(request: Request) {
  await connection();
  const base = await urlBase();
  // Pedido de página de outro site (DNS rebinding): o Claude chama do servidor dele, sem Origin.
  const origin = request.headers.get("origin");
  if (origin && ![new URL(base).origin, "https://claude.ai", "https://claude.com"].includes(origin)) return new Response(null, { status: 403 });
  const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const db = getDb();
  const access = token ? verifyAccess(db, sessionSecret(db), token) : null;
  if (!token || !access) return unauthorized(base);
  return handler.fetch(request, { authInfo: { token, clientId: String(access.connectionId), scopes: [access.level], extra: access as unknown as Record<string, unknown> } });
}

export { serve as GET, serve as POST, serve as DELETE };
