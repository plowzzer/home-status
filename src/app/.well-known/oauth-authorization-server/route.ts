import { connection } from "next/server";
import { urlBase } from "@/lib/access/session";
import { authorizationServerMetadata } from "@/lib/mcp/http";

export async function GET() {
  await connection();
  return Response.json(authorizationServerMetadata(await urlBase()), { headers: { "Access-Control-Allow-Origin": "*" } });
}
