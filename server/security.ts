// Mono FIELD — Commercial Security Layer
// Rate Limiting (D1 sliding window), CSRF Origin Enforcement, Strict Security Headers, CORS Allowlist & Immutable Audit Logging

export interface AuditEntry {
  actor: string;
  actorType: "customer" | "admin" | "system" | "mcp";
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  detail?: string | Record<string, unknown> | null;
}

export function getJstNow(offsetDays = 0): {
  isoDate: string;
  compact: string;
  isoTimestamp: string;
  year: number;
  month: number;
  day: number;
  dow: number;
  mmdd: string;
} {
  const jstMs = Date.now() + 9 * 60 * 60 * 1000 + offsetDays * 86400 * 1000;
  const d = new Date(jstMs);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const dow = d.getUTCDay();
  const m = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return {
    isoDate: `${year}-${m}-${dd}`,
    compact: `${year}${m}${dd}`,
    isoTimestamp: `${year}-${m}-${dd}T${hh}:${mm}:${ss}+09:00`,
    year,
    month,
    day,
    dow,
    mmdd: `${m}-${dd}`,
  };
}

// Unified National Holidays + Year-End/New-Year Closure (12/29 - 01/03)
export const CLOSED_MMDD = new Set([
  "01-01", "01-02", "01-03",
  "02-11", "02-23", "03-20", "04-29",
  "05-03", "05-04", "05-05", "05-06",
  "08-11", "09-21", "09-22", "09-23",
  "11-03", "11-23", "12-29", "12-30", "12-31",
]);

export function isBusinessDayJst(offsetDays: number): boolean {
  const p = getJstNow(offsetDays);
  if (p.dow === 0 || p.dow === 6) return false;
  if (CLOSED_MMDD.has(p.mmdd)) return false;
  return true;
}

/**
 * Computes a payment due date at least `minDays` calendar days ahead,
 * automatically rolling forward to the next Japanese business day if it lands
 * on a weekend, national holiday, or year-end/New-Year bank closure (12/29-01/03).
 */
export function getBusinessSafeDueDateJst(minDays = 7): { isoDate: string; compact: string; isoTimestamp: string } {
  let offset = minDays;
  while (!isBusinessDayJst(offset) && offset < minDays + 14) {
    offset += 1;
  }
  return getJstNow(offset);
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp) return cfIp.trim().slice(0, 64);
  const xff = request.headers.get("X-Forwarded-For");
  if (xff) return xff.split(",")[0].trim().slice(0, 64);
  return "unknown";
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export function isAllowedBrowserOrigin(origin: string | null, requestUrl: URL): boolean {
  if (!origin) return true; // Non-browser CLI / server-to-server clients do not send Origin
  if (origin === requestUrl.origin) return true;
  if (origin === "https://mono-field.pages.dev") return true;
  if (origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) return true;
  return false;
}

export function getRestrictedCorsHeaders(request: Request, methods = "GET, POST, DELETE, OPTIONS"): Record<string, string> {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const base: Record<string, string> = {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Authorization, Idempotency-Key",
    "Access-Control-Expose-Headers": "Mcp-Session-Id",
    Vary: "Origin",
  };
  if (origin && isAllowedBrowserOrigin(origin, url)) {
    base["Access-Control-Allow-Origin"] = origin;
    base["Access-Control-Allow-Credentials"] = "true";
  }
  return base;
}

export async function checkRateLimit(
  db: D1Database,
  bucketKey: string,
  maxHits: number,
  windowSec: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    const existing = await db
      .prepare("SELECT hits, window_start FROM rate_limits WHERE bucket_key = ?")
      .bind(bucketKey)
      .first<{ hits: number; window_start: number }>();

    if (!existing || nowSec - existing.window_start >= windowSec) {
      await db
        .prepare(
          "INSERT INTO rate_limits (bucket_key, hits, window_start) VALUES (?, 1, ?) ON CONFLICT(bucket_key) DO UPDATE SET hits = 1, window_start = excluded.window_start"
        )
        .bind(bucketKey, nowSec)
        .run();
      return { allowed: true, remaining: Math.max(0, maxHits - 1), retryAfterSec: 0 };
    }

    if (existing.hits >= maxHits) {
      const retryAfterSec = Math.max(1, windowSec - (nowSec - existing.window_start));
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    const nextHits = existing.hits + 1;
    await db
      .prepare("UPDATE rate_limits SET hits = ? WHERE bucket_key = ?")
      .bind(nextHits, bucketKey)
      .run();
    return { allowed: true, remaining: Math.max(0, maxHits - nextHits), retryAfterSec: 0 };
  } catch (err) {
    console.error("Rate limit fallback (fail-open):", err);
    return { allowed: true, remaining: maxHits, retryAfterSec: 0 };
  }
}

export function verifyCsrfOrigin(request: Request): { ok: boolean; reason?: string } {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const referer = request.headers.get("Referer");

  if (origin) {
    if (isAllowedBrowserOrigin(origin, url)) return { ok: true };
    return { ok: false, reason: "不正な送信元オリジンが検出されました（CSRF保護）。" };
  }

  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (!isAllowedBrowserOrigin(refUrl.origin, url)) {
        return { ok: false, reason: "不正なリファラ元が検出されました（CSRF保護）。" };
      }
    } catch {
      return { ok: false, reason: "リクエスト元情報の検証に失敗しました。" };
    }
  }

  return { ok: true };
}

export async function writeAuditLog(db: D1Database, entry: AuditEntry): Promise<void> {
  try {
    const detailStr =
      entry.detail == null
        ? null
        : typeof entry.detail === "string"
          ? entry.detail.slice(0, 1500)
          : JSON.stringify(entry.detail).slice(0, 1500);
    await db
      .prepare(
        `INSERT INTO audit_logs (actor, actor_type, action, resource_type, resource_id, ip_address, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        entry.actor.slice(0, 120),
        entry.actorType,
        entry.action.slice(0, 80),
        entry.resourceType.slice(0, 60),
        entry.resourceId ? entry.resourceId.slice(0, 80) : null,
        entry.ipAddress ? entry.ipAddress.slice(0, 64) : null,
        detailStr,
        getJstNow().isoTimestamp
      )
      .run();
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}

export const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://*.gstatic.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://accounts.google.com https://apis.google.com",
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export function applySecurityHeaders(response: Response, options?: { noindex?: boolean }): Response {
  const headers = new Headers(response.headers);
  if (options?.noindex) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  } else {
    headers.delete("X-Robots-Tag");
  }
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(self)");
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  if (!headers.has("Content-Security-Policy")) {
    headers.set("Content-Security-Policy", CSP_POLICY);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
