import { handleApiRequest, withSecurityHeaders, type ApiEnv } from "../server/api";
import { buildLlmsTxt, buildWellKnownMcp, handleMcpRequest } from "../server/mcp";

type WorkerEnv = Env &
  ApiEnv & {
    ASSETS?: Fetcher;
  };

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const workerEnv = env as WorkerEnv;
    const url = new URL(request.url);
    if (url.pathname === "/mcp" || url.pathname === "/api/mcp") {
      return handleMcpRequest(request, workerEnv);
    }
    if (url.pathname === "/llms.txt") {
      return new Response(buildLlmsTxt(), {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Access-Control-Allow-Origin": "*" },
      });
    }
    if (url.pathname === "/.well-known/mcp.json") {
      return new Response(JSON.stringify(buildWellKnownMcp(), null, 2), {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
      });
    }
    if (url.pathname.startsWith("/api/")) {
      return handleApiRequest(request, workerEnv);
    }
    if (workerEnv.ASSETS) {
      const assetResponse = await workerEnv.ASSETS.fetch(request);
      return withSecurityHeaders(assetResponse);
    }
    return new Response("Not Found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
