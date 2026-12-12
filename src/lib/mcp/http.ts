// Endereços do servidor MCP. Com APP_URL definido (obrigatório para o claude.ai), tudo sai dele.
export const mcpResource = (base: string) => `${base}/mcp`;

export const protectedResourceMetadata = (base: string) => ({
  resource: mcpResource(base),
  authorization_servers: [base],
  bearer_methods_supported: ["header"],
  resource_name: "Gestão de Imóveis",
});

export const authorizationServerMetadata = (base: string) => ({
  issuer: base,
  authorization_endpoint: `${base}/autorizar`,
  token_endpoint: `${base}/oauth/token`,
  registration_endpoint: `${base}/oauth/register`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  authorization_response_iss_parameter_supported: true,
});

export const unauthorized = (base: string) =>
  new Response(JSON.stringify({ error: "invalid_token" }), {
    status: 401,
    headers: { "Content-Type": "application/json", "WWW-Authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"` },
  });
