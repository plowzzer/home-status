import { getDb } from "@/db/client";
import { sessionSecret } from "@/lib/access/secret";
import { exchangeCode, refreshTokens } from "@/lib/mcp/oauth";

const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const get = (name: string) => String(form?.get(name) ?? "");
  const db = getDb();
  const secret = sessionSecret(db);
  const type = get("grant_type");
  if (type !== "authorization_code" && type !== "refresh_token") return Response.json({ error: "unsupported_grant_type" }, { status: 400, headers: noStore });
  const tokens =
    type === "authorization_code"
      ? exchangeCode(db, secret, { code: get("code"), clientId: get("client_id"), redirectUri: get("redirect_uri"), verifier: get("code_verifier") })
      : refreshTokens(db, secret, get("refresh_token"));
  return tokens ? Response.json(tokens, { headers: noStore }) : Response.json({ error: "invalid_grant" }, { status: 400, headers: noStore });
}
