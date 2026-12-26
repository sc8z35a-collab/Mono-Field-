import { applySecurityHeaders } from "../server/security";

interface PagesMiddlewareContext {
  request: Request;
  next: () => Promise<Response>;
}

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  const response = await context.next();
  return applySecurityHeaders(response);
}
