import type { ApiEnv } from "../server/api";
import { handleMcpRequest } from "../server/mcp";

interface PagesContext {
  request: Request;
  env: ApiEnv;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleMcpRequest(context.request, context.env);
}
