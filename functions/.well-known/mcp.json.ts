import { buildWellKnownMcp } from "../../server/mcp";

export async function onRequestGet(): Promise<Response> {
  return new Response(JSON.stringify(buildWellKnownMcp(), null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
