import { connection } from "next/server";
import { urlBase } from "@/lib/access/session";
import { protectedResourceMetadata } from "@/lib/mcp/http";

export async function GET() {
  await connection();
  return Response.json(protectedResourceMetadata(await urlBase()), { headers: { "Access-Control-Allow-Origin": "*" } });
}
