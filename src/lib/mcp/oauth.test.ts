import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { user } from "@/db/schema";
import { newScenario } from "@/lib/testing/helpers";
import { ACCESS_DURATION_MS, CODE_DURATION_MS, clientFor, createAuthorizationCode, exchangeCode, listConnections, parseAuthorization, refreshTokens, revokeConnection, verifyAccess } from "./oauth";

const SECRET = "s".repeat(32);
const NOW = new Date("2026-12-10T12:00:00Z");
const later = (ms: number) => new Date(NOW.getTime() + ms);
const VERIFIER = "v".repeat(64);
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const params = {
  client_id: "abc",
  redirect_uri: CALLBACK,
  response_type: "code",
  code_challenge: createHash("sha256").update(VERIFIER).digest("base64url"),
  code_challenge_method: "S256",
  state: "xyz",
  resource: "https://x.test/mcp",
};

function request() {
  const r = parseAuthorization(params, "https://x.test/mcp");
  if (!r.ok) throw new Error(r.message);
  return r.request;
}

function connected(level: "read" | "write" = "read") {
  const s = newScenario();
  const code = createAuthorizationCode(s.db, SECRET, s.owner.id, level, request(), NOW)!;
  const exchange = (extra: Partial<Parameters<typeof exchangeCode>[2]> = {}, now = NOW) =>
    exchangeCode(s.db, SECRET, { code, clientId: "abc", redirectUri: CALLBACK, verifier: VERIFIER, ...extra }, now);
  return { ...s, exchange };
}

describe("endereço de volta", () => {
  it("aceita o Claude e o computador local", () => {
    for (const uri of [CALLBACK, "https://claude.com/api/mcp/auth_callback", "http://localhost:3118/callback", "http://127.0.0.1:5000/callback"]) expect(clientFor(uri)).not.toBeNull();
  });
  it("recusa qualquer outro", () => {
    for (const uri of ["https://evil.com/api/mcp/auth_callback", "https://claude.ai.evil.com/x", "http://localhost.evil.com/callback", "http://localhost@evil.com/", "javascript:alert(1)", ""]) {
      expect(clientFor(uri)).toBeNull();
    }
  });
});

describe("pedido de autorização", () => {
  it("exige PKCE S256 e o endereço deste servidor", () => {
    expect(parseAuthorization({ ...params, code_challenge_method: "plain" }, "https://x.test/mcp").ok).toBe(false);
    expect(parseAuthorization({ ...params, code_challenge: "" }, "https://x.test/mcp").ok).toBe(false);
    expect(parseAuthorization(params, "https://outro.test/mcp").ok).toBe(false);
  });
});

describe("tokens", () => {
  it("só o Dono autoriza", () => {
    const s = newScenario();
    for (const actor of [s.manager, s.staff]) expect(createAuthorizationCode(s.db, SECRET, actor.id, "read", request(), NOW)).toBeNull();
  });

  it("troca o código uma vez e o nível vem da autorização", () => {
    const s = connected("write");
    const tokens = s.exchange()!;
    expect(verifyAccess(s.db, SECRET, tokens.access_token, NOW)).toMatchObject({ level: "write", actor: { id: s.owner.id } });
    expect(s.exchange()).toBeNull();
  });

  it.each([
    ["verificador errado", { verifier: "w".repeat(64) }],
    ["outro cliente", { clientId: "zzz" }],
    ["outro endereço", { redirectUri: "http://localhost:1/callback" }],
  ])("recusa %s, e o código se perde", (_, extra) => {
    const s = connected();
    expect(s.exchange(extra)).toBeNull();
    expect(s.exchange()).toBeNull();
  });

  it("código vencido não vale", () => {
    expect(connected().exchange({}, later(CODE_DURATION_MS))).toBeNull();
  });

  it("acesso vence e a renovação troca os dois tokens", () => {
    const s = connected();
    const first = s.exchange()!;
    const after = later(ACCESS_DURATION_MS);
    expect(verifyAccess(s.db, SECRET, first.access_token, after)).toBeNull();
    const second = refreshTokens(s.db, SECRET, first.refresh_token, after)!;
    expect(verifyAccess(s.db, SECRET, second.access_token, after)).not.toBeNull();
    expect(refreshTokens(s.db, SECRET, first.refresh_token, after)).toBeNull();
  });

  it("desconectar ou desativar o usuário corta o acesso", () => {
    const s = connected();
    const tokens = s.exchange()!;
    const [c] = listConnections(s.db, s.owner, NOW);
    expect(revokeConnection(s.db, s.manager, c.id)).toBe(false);
    s.db.update(user).set({ active: false }).where(eq(user.id, s.owner.id)).run();
    expect(verifyAccess(s.db, SECRET, tokens.access_token, NOW)).toBeNull();
    expect(refreshTokens(s.db, SECRET, tokens.refresh_token, NOW)).toBeNull();
    s.db.update(user).set({ active: true }).where(eq(user.id, s.owner.id)).run();
    expect(revokeConnection(s.db, s.owner, c.id)).toBe(true);
    expect(verifyAccess(s.db, SECRET, tokens.access_token, NOW)).toBeNull();
  });
});
