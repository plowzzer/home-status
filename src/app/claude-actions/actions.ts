"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { sessionSecret } from "@/lib/access/secret";
import { requireAccess, urlBase } from "@/lib/access/session";
import { mcpResource } from "@/lib/mcp/http";
import { createAuthorizationCode, parseAuthorization, revokeConnection } from "@/lib/mcp/oauth";
import type { FormState } from "@/app/access/state";

/** Resposta do Dono à tela de autorização: volta para o Claude com o código, ou com a recusa. */
export async function authorizeAction(params: Record<string, string>, allow: boolean, data: FormData): Promise<void> {
  const me = await requireAccess("settings", "write");
  const base = await urlBase();
  const parsed = parseAuthorization(params, mcpResource(base));
  if (!parsed.ok) redirect("/");
  const back = new URL(parsed.request.redirectUri);
  if (parsed.request.state) back.searchParams.set("state", parsed.request.state);
  back.searchParams.set("iss", base);
  const db = getDb();
  const code = allow ? createAuthorizationCode(db, sessionSecret(db), me.id, data.get("level") === "write" ? "write" : "read", parsed.request) : null;
  if (code) back.searchParams.set("code", code);
  else back.searchParams.set("error", "access_denied");
  redirect(back.toString());
}

export async function revokeConnectionAction(id: number): Promise<FormState> {
  const me = await requireAccess("settings", "write");
  revokeConnection(getDb(), me, id);
  revalidatePath("/configuracoes/claude");
  return undefined;
}
