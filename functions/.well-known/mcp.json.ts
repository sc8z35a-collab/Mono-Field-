import { buildWellKnownMcp, MCP_DOC_LAST_MODIFIED } from "../../server/mcp";
import { applySecurityHeaders } from "../../server/security";

async function sha256Short(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function handleWellKnownMcp(request: Request, isHead: boolean): Promise<Response> {
  const bytes = new TextEncoder().encode(JSON.stringify(buildWellKnownMcp(), null, 2));
  const etag = `"mcp-${await sha256Short(bytes)}"`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(bytes.byteLength),
    "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
    ETag: etag,
    "Last-Modified": MCP_DOC_LAST_MODIFIED,
  };
  const inm = request.headers.get("If-None-Match");
  if (inm && inm.replace(/^W\//, "") === etag) {
    return applySecurityHeaders(new Response(null, { status: 304, headers }));
  }
  return applySecurityHeaders(new Response(isHead ? null : bytes, { status: 200, headers }));
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  return handleWellKnownMcp(context.request, false);
}

export async function onRequestHead(context: { request: Request }): Promise<Response> {
  return handleWellKnownMcp(context.request, true);
}
