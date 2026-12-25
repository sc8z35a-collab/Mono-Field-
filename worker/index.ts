import { handleApiRequest, withSecurityHeaders, type ApiEnv } from "../server/api";

type WorkerEnv = Env &
  ApiEnv & {
    ASSETS?: Fetcher;
  };

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const workerEnv = env as WorkerEnv;
    const url = new URL(request.url);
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
