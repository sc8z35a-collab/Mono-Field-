import { handleApiRequest, withSecurityHeaders, type ApiEnv } from "../server/api";
import { buildLlmsTxt, buildWellKnownMcp, handleMcpRequest } from "../server/mcp";
import { applySecurityHeaders } from "../server/security";

type WorkerEnv = Env &
  ApiEnv & {
    ASSETS?: Fetcher;
  };

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const workerEnv = env as WorkerEnv;
    const url = new URL(request.url);
    if (url.pathname === "/mcp/" || url.pathname === "/api/mcp/") {
      return Response.redirect(`${url.origin}${url.pathname.slice(0, -1)}${url.search}`, 308);
    }
    if (url.pathname === "/mcp" || url.pathname === "/api/mcp") {
      return handleMcpRequest(request, workerEnv);
    }
    if (url.pathname === "/llms.txt") {
      const body = new TextEncoder().encode(buildLlmsTxt());
      return applySecurityHeaders(
        new Response(body, {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Length": String(body.byteLength),
            "Cache-Control": "public, max-age=300",
          },
        })
      );
    }
    if (url.pathname === "/.well-known/mcp.json") {
      const body = new TextEncoder().encode(JSON.stringify(buildWellKnownMcp(), null, 2));
      return applySecurityHeaders(
        new Response(body, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": String(body.byteLength),
            "Cache-Control": "public, max-age=300",
          },
        })
      );
    }
    if (url.pathname.startsWith("/api/")) {
      return handleApiRequest(request, workerEnv);
    }
    if (workerEnv.ASSETS) {
      const assetResponse = await workerEnv.ASSETS.fetch(request);
      if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/images/")) {
        return assetResponse;
      }
      return withSecurityHeaders(assetResponse);
    }
    return applySecurityHeaders(new Response("Not Found", { status: 404 }), { noindex: true });
  },
} satisfies ExportedHandler<Env>;
