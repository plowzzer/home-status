import { generateToken } from "@/lib/access/tokens";
import { clientFor } from "@/lib/mcp/oauth";

// Registro dinâmico (RFC 7591) sem nada gravado: o que protege é a lista fechada de endereços de volta e o PKCE.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { redirect_uris?: unknown; client_name?: unknown } | null;
  const uris = body?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every((u) => typeof u === "string" && clientFor(u))) {
    return Response.json({ error: "invalid_redirect_uri" }, { status: 400 });
  }
  return Response.json(
    { client_id: generateToken(), redirect_uris: uris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] },
    { status: 201 },
  );
}
