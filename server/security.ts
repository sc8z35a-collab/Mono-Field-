// Mono FIELD — Commercial Security Layer
// Rate Limiting (D1 sliding window), CSRF Origin Enforcement, Strict Security Headers (Firebase-popup-safe), & Immutable Audit Logging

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
} {
  const jstMs = Date.now() + 9 * 60 * 60 * 1000 + offsetDays * 86400 * 1000;
  const d = new Date(jstMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return {
    isoDate: `${y}-${m}-${day}`,
    compact: `${y}${m}${day}`,
    isoTimestamp: `${y}-${m}-${day}T${hh}:${mm}:${ss}+09:00`,
  };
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
  // Public stateless MCP endpoint uses explicit CORS
  if (url.pathname === "/mcp" || url.pathname === "/api/mcp") {
    return { ok: true };
  }

  const origin = request.headers.get("Origin");
  const referer = request.headers.get("Referer");
  const expectedOrigin = url.origin;

  if (origin) {
    if (origin === expectedOrigin) return { ok: true };
    // Allow local dev previews hitting local worker
    if (
      (origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) &&
      (expectedOrigin.startsWith("http://localhost:") || expectedOrigin.startsWith("http://127.0.0.1:"))
    ) {
      return { ok: true };
    }
    return { ok: false, reason: "不正な送信元オリジンが検出されました（CSRF保護）。" };
  }

  // If Cookie is present on a mutating request without Origin, verify Referer when provided
  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (refUrl.origin !== expectedOrigin) {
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

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://*.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://accounts.google.com https://apis.google.com",
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export function applySecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(self)");
  // Required for Firebase Google Sign-In popup communication
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");

  const ct = (headers.get("Content-Type") || "").toLowerCase();
  if (ct.includes("text/html") && !headers.has("Content-Security-Policy")) {
    headers.set("Content-Security-Policy", CSP_POLICY);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
