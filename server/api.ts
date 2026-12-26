// Mono FIELD — Shared Edge API Handler (Cloudflare Pages Functions & Cloudflare Workers)
// Verifies real Google Sign-In via Firebase Auth RS256 JWKS -> Cloudflare D1 Session Cookie
// Supports server-side auto-saved checkout info for logged-in Google users & live sales rankings

import {
  executeOrderCancellation,
  handleAdminRequest,
  RMA_TYPE_LABELS,
  type AdminEnv,
} from "./admin";
import {
  dispatchOrderOfficialEmails,
  dispatchRmaStatusEmail,
  dispatchSystemSecurityEmail,
  getEmailsForOrders,
  type MailEnv,
  type StoredOrderEmail,
} from "./email";
import { handleMcpRequest } from "./mcp";
import {
  applySecurityHeaders,
  checkRateLimit,
  getBusinessSafeDueDateJst,
  getClientIp,
  isAuthorizedTestRequest,
  isBusinessDayJst,
  maskIpPrefix,
  parseDeviceLabel,
  verifyCsrfOrigin,
  writeAuditLog,
} from "./security";
import {
  calculateShippingFee,
  canonicalizeEmail,
  detectCardBrand as detectCardBrandSpec,
  detectPublicPiiLeakage,
  detectReviewProhibitedContent,
  generateHighEntropyCode,
  getShippingScheduleJst,
  hasEmojiOrControl,
  isConsumableOrHygieneProduct,
  isOfficialImpersonation,
  isValidCardholderName,
  isValidCustomerKana,
  isValidCustomerName,
  isValidEmail,
  isValidJapaneseMobilePhone,
  isValidJapanesePhone,
  isValidLuhn,
  isValidOrderNumberFormat,
  isValidPostalCode,
  isValidRmaNumberFormat,
  normalizePostalCode,
  VALID_BOARD_CATEGORIES,
  VALID_DELIVERY_TIMES,
  VALID_INQUIRY_CATEGORIES,
  VALID_INSTALLMENTS,
  VALID_KONBINI_STORES,
  VALID_PREFECTURES,
  VALID_SAFETY_SYMPTOMS,
  validateCardExpiry,
  validateDeliveryDate,
} from "./validation";

export interface ApiEnv extends MailEnv, AdminEnv {
  DB: D1Database;
  FIREBASE_PROJECT_ID?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  ADMIN_PASSWORD?: string;
  STRIPE_SECRET_KEY?: string;
  TEST_MODE?: string;
  TEST_MODE_SECRET?: string;
}

const DEFAULT_FIREBASE_PROJECT_ID = "advance-crossbar-zvdpx";
const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

interface JwkWithKid extends JsonWebKey {
  kid?: string;
}

let cachedJwks: { keys: JwkWithKid[]; fetchedAt: number } | null = null;

interface ProductRow {
  id: string;
  slug?: string;
  sku: string;
  brand?: string;
  name: string;
  english_name: string;
  category: string;
  price: number;
  release_date: string;
  stock: number;
  sales_count?: number;
  image_url: string;
  images_json?: string;
  short_description: string;
  description: string;
  design_note: string;
  variants_json: string;
  specs_json: string;
  care_json: string;
  features_json?: string;
  included_json?: string;
  is_featured: number;
  sort_order: number;
  review_count?: number;
  avg_rating?: number;
}

interface ReviewRow {
  id: number;
  product_id: string;
  author_name: string;
  author_meta: string;
  variant_purchased: string;
  rating: number;
  title: string;
  body: string;
  verified_purchase: number;
  helpful_count: number;
  created_at: string;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  points: number;
  first_coupon_used: number;
  created_at: string;
  last_login_at: string;
}

interface SavedCheckoutRow {
  user_id: string;
  customer_name: string;
  customer_kana: string;
  customer_email: string;
  customer_phone: string;
  postal_code: string;
  prefecture: string;
  address_line1: string;
  address_line2: string;
  delivery_time: string;
  payment_method: string;
  payment_token?: string;
  card_brand?: string;
  card_last4?: string;
  card_number: string;
  card_name: string;
  card_exp: string;
  card_csc: string;
  card_installments: string;
  paypay_phone: string;
  konbini_store: string;
  updated_at: string;
}

interface OrderRow {
  order_number: string;
  idempotency_key?: string | null;
  idempotency_hash?: string | null;
  is_test?: number;
  status: string;
  status_label: string;
  payment_status?: string;
  payment_due_at?: string | null;
  tracking_number?: string | null;
  carrier?: string | null;
  shipped_at?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  refunded_amount?: number;
  customer_name: string;
  customer_kana: string;
  customer_email: string;
  customer_phone: string;
  postal_code: string;
  prefecture: string;
  address_line1: string;
  address_line2: string | null;
  delivery_date: string | null;
  delivery_time: string;
  gift_wrapping: number;
  payment_method: string;
  payment_method_label: string;
  payment_detail_json: string;
  coupon_code: string | null;
  subtotal: number;
  discount: number;
  points_used?: number;
  shipping_fee: number;
  gift_fee: number;
  gift_style?: string;
  gift_message?: string;
  payment_fee: number;
  tax_included: number;
  total: number;
  items_json: string;
  created_at: string;
  updated_at?: string | null;
  user_id?: string | null;
  points_earned?: number;
  estimated_ship_date?: string | null;
  estimated_delivery_range?: string | null;
  cancel_deadline?: string | null;
}

interface CartItemInput {
  productId: string;
  variantCode?: string;
  variantLabel?: string;
  quantity: number;
}

interface CreateOrderInput {
  idempotencyKey?: string;
  items: CartItemInput[];
  customer: {
    name: string;
    kana?: string;
    email: string;
    phone: string;
    postalCode: string;
    prefecture: string;
    addressLine1: string;
    addressLine2?: string;
  };
  delivery: {
    date?: string;
    time: string;
    giftWrapping: boolean;
    giftStyle?: string;
    giftMessage?: string;
  };
  couponCode?: string;
  pointsToUse?: number;
  saveProfile?: boolean;
  payment: {
    method: "credit_card" | "paypay" | "bank_transfer" | "konbini";
    paymentToken?: string;
    cardNumber?: string;
    cardName?: string;
    cardExp?: string;
    cardCsc?: string;
    installments?: string;
    paypayPhone?: string;
    konbiniStore?: string;
    stripePaymentMethodId?: string;
  };
  accountEmail?: string;
}

const BANK_TRANSFER_INFO = {
  bankName: "三菱UFJ銀行",
  bankCode: "0005",
  branchName: "渋谷明治通支店",
  branchCode: "470",
  accountType: "普通",
  accountNumber: "4829103",
  accountHolder: "カ）モノフィールド",
  accountHolderFull: "株式会社Mono FIELD",
};

const FREE_SHIPPING_THRESHOLD = 3000;
const STANDARD_SHIPPING_FEE = 660;
const OKINAWA_SHIPPING_FEE = 1320;
const GIFT_WRAPPING_FEE = 550;
const KONBINI_FEE = 220;
const MAX_ITEM_QUANTITY = 5;
const POINTS_YEN_PER_POINT = 50;
const SESSION_COOKIE_NAME = "mf_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days absolute session expiration
const SESSION_IDLE_TIMEOUT_MS = 1000 * 60 * 60 * 24; // 24 hours idle expiration
const REAUTH_WINDOW_MS = 1000 * 60 * 10; // 10 minutes step-up re-authentication window

export function baseHeaders(extra?: Record<string, string>): Headers {
  const h = new Headers({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) h.set(k, v);
  }
  return h;
}

export function withSecurityHeaders(response: Response): Response {
  return applySecurityHeaders(response);
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const h = baseHeaders({
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(bytes.byteLength),
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  return applySecurityHeaders(new Response(bytes, { status, headers: h }), { noindex: true });
}

function randomDigits(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) out += String(bytes[i] % 10);
  return out;
}

function randomAlnum(length: number): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function randomBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get("Cookie") || "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function buildCookie(name: string, value: string, requestUrl: URL, maxAge: number): string {
  const isHttps = requestUrl.protocol === "https:";
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

function getJstDateParts(offsetDays = 0): { isoDate: string; compact: string; isoTimestamp: string } {
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000 + offsetDays * 86400 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mm = String(now.getUTCMinutes()).padStart(2, "0");
  const ss = String(now.getUTCSeconds()).padStart(2, "0");
  return {
    isoDate: `${y}-${m}-${d}`,
    compact: `${y}${m}${d}`,
    isoTimestamp: `${y}-${m}-${d}T${hh}:${mm}:${ss}+09:00`,
  };
}

function detectCardBrand(digits: string): string {
  if (/^4/.test(digits)) return "VISA";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^35(2[89]|[3-8])/.test(digits)) return "JCB";
  if (/^3[47]/.test(digits)) return "American Express";
  if (/^(30[0-5]|36|38)/.test(digits)) return "Diners Club";
  return "クレジットカード";
}

function calculatePoints(taxableAfterDiscount: number): number {
  return Math.floor(Math.max(0, taxableAfterDiscount) / POINTS_YEN_PER_POINT);
}

async function getFirebaseJwks(forceRefresh = false): Promise<JwkWithKid[]> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && now - cachedJwks.fetchedAt < 1000 * 60 * 30) {
    return cachedJwks.keys;
  }
  const res = await fetch(FIREBASE_JWKS_URL);
  if (!res.ok) throw new Error(`Failed to fetch Firebase JWKS (${res.status})`);
  const json = (await res.json()) as { keys?: JwkWithKid[] };
  const keys = json.keys || [];
  cachedJwks = { keys, fetchedAt: now };
  return keys;
}

interface VerifiedFirebaseClaims {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
}

async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<VerifiedFirebaseClaims> {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Invalid ID token format");

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encodedHeader))) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported JWT algorithm or missing kid");
  }

  let keys = await getFirebaseJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getFirebaseJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new Error("Matching Firebase public key not found");

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signedBytes = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
  const sigBytes = base64UrlToBytes(encodedSig);
  const validSig = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    sigBytes,
    signedBytes
  );
  if (!validSig) throw new Error("Invalid Firebase ID token signature");

  const claims = JSON.parse(
    new TextDecoder().decode(base64UrlToBytes(encodedPayload))
  ) as VerifiedFirebaseClaims;

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;

  if (claims.aud !== expectedProjectId) throw new Error("Token audience mismatch");
  if (claims.iss !== expectedIssuer) throw new Error("Token issuer mismatch");
  if (!claims.sub || !claims.email) throw new Error("Token missing sub or email");
  if (claims.exp <= nowSec) throw new Error("Token expired");
  if (claims.iat > nowSec + 300) throw new Error("Token issued in the future");

  return claims;
}

interface SessionContext {
  user: UserRow;
  authMethod: "session" | "mcp_token";
  sessionTokenHash: string | null;
  reauthVerifiedAt: string | null;
  sessionExpiresAt: number | null;
  scopes: string[];
}

function isReauthFresh(ctx: SessionContext | null): boolean {
  if (!ctx || ctx.authMethod !== "session" || !ctx.reauthVerifiedAt) return false;
  const ts = Date.parse(ctx.reauthVerifiedAt);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts <= REAUTH_WINDOW_MS;
}

function getReauthExpiresAtIso(reauthVerifiedAt: string | null): string | null {
  if (!reauthVerifiedAt) return null;
  const ts = Date.parse(reauthVerifiedAt);
  if (!Number.isFinite(ts)) return null;
  const exp = ts + REAUTH_WINDOW_MS;
  if (exp <= Date.now()) return null;
  return new Date(exp + 9 * 60 * 60 * 1000).toISOString().replace("Z", "+09:00");
}

function reauthRequiredResponse(): Response {
  return jsonResponse(
    {
      error: "保存済み個人情報・決済情報の閲覧や変更、アカウント操作には直近10分以内のGoogle再認証が必要です。",
      code: "REAUTH_REQUIRED",
      reauthRequired: true,
    },
    403
  );
}

async function getSessionContext(request: Request, env: ApiEnv): Promise<SessionContext | null> {
  // 1. Check Authorization: Bearer <token> (for authenticated MCP / API clients)
  const authHeader = request.headers.get("Authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const rawBearer = authHeader.slice(7).trim();
    if (rawBearer) {
      const tokenHash = await sha256Hex(rawBearer);
      const row = await env.DB.prepare(`
        SELECT u.*, t.scopes AS mcp_scopes, t.expires_at AS mcp_expires_at, t.revoked_at AS mcp_revoked_at
        FROM mcp_api_tokens t
        INNER JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = ? AND u.deleted_at IS NULL
      `)
        .bind(tokenHash)
        .first<UserRow & { mcp_scopes?: string; mcp_expires_at?: string | null; mcp_revoked_at?: string | null }>();
      if (row) {
        if (row.mcp_revoked_at) return null;
        if (row.mcp_expires_at && Date.parse(row.mcp_expires_at) <= Date.now()) return null;
        const scopes = (row.mcp_scopes || "read")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        return {
          user: row,
          authMethod: "mcp_token",
          sessionTokenHash: null,
          reauthVerifiedAt: null,
          sessionExpiresAt: row.mcp_expires_at ? Date.parse(row.mcp_expires_at) : null,
          scopes: scopes.length > 0 ? scopes : ["read"],
        };
      }
    }
    return null;
  }

  // 2. Check session cookie (enforce absolute TTL, idle timeout, and server-side revocation)
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const nowMs = Date.now();
  const row = await env.DB.prepare(`
    SELECT u.*, s.expires_at AS sess_expires_at, s.last_seen_at AS sess_last_seen_at,
           s.reauth_verified_at AS sess_reauth_verified_at, s.revoked_at AS sess_revoked_at
    FROM sessions s
    INNER JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND s.revoked_at IS NULL AND u.deleted_at IS NULL
  `)
    .bind(tokenHash, nowMs)
    .first<
      UserRow & {
        sess_expires_at: number;
        sess_last_seen_at?: string | null;
        sess_reauth_verified_at?: string | null;
        sess_revoked_at?: string | null;
      }
    >();
  if (!row) return null;

  // Enforce 24h idle timeout
  if (row.sess_last_seen_at) {
    const lastSeenMs = Date.parse(row.sess_last_seen_at);
    if (Number.isFinite(lastSeenMs) && nowMs - lastSeenMs > SESSION_IDLE_TIMEOUT_MS) {
      await env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE token_hash = ?")
        .bind(getJstDateParts().isoTimestamp, tokenHash)
        .run()
        .catch(() => {});
      return null;
    }
  }

  // Refresh sliding last_seen_at timestamp (throttled to >60s delta to avoid write amplification)
  const lastSeenMs = row.sess_last_seen_at ? Date.parse(row.sess_last_seen_at) : 0;
  if (!lastSeenMs || nowMs - lastSeenMs > 60_000) {
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?")
      .bind(getJstDateParts().isoTimestamp, tokenHash)
      .run()
      .catch(() => {});
  }

  return {
    user: row,
    authMethod: "session",
    sessionTokenHash: tokenHash,
    reauthVerifiedAt: row.sess_reauth_verified_at || null,
    sessionExpiresAt: row.sess_expires_at,
    scopes: ["read", "write"],
  };
}

async function getSessionUser(request: Request, env: ApiEnv): Promise<UserRow | null> {
  const ctx = await getSessionContext(request, env);
  return ctx?.user || null;
}

async function checkDuplicateAndCooldown(
  db: D1Database,
  scope: string,
  actorKey: string,
  contentFingerprint: string,
  cooldownSec = 12,
  dedupWindowSec = 600
): Promise<{ ok: boolean; reason?: string }> {
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    const cooldownKey = `cd:${actorKey}`;
    const cdRow = await db
      .prepare("SELECT created_at_sec FROM submission_dedup WHERE scope = ? AND fingerprint = ?")
      .bind(scope, cooldownKey)
      .first<{ created_at_sec: number }>();
    if (cdRow && nowSec - cdRow.created_at_sec < cooldownSec) {
      return { ok: false, reason: "連続投稿は制限されています。数秒おいてから再度お試しください。" };
    }

    const dupRow = await db
      .prepare("SELECT created_at_sec FROM submission_dedup WHERE scope = ? AND fingerprint = ?")
      .bind(scope, contentFingerprint)
      .first<{ created_at_sec: number }>();
    if (dupRow && nowSec - dupRow.created_at_sec < dedupWindowSec) {
      return { ok: false, reason: "同一内容の重複投稿が検出されました。" };
    }

    await db
      .prepare(
        "INSERT INTO submission_dedup (scope, fingerprint, created_at_sec) VALUES (?, ?, ?) ON CONFLICT(scope, fingerprint) DO UPDATE SET created_at_sec = excluded.created_at_sec"
      )
      .bind(scope, cooldownKey, nowSec)
      .run();
    await db
      .prepare(
        "INSERT INTO submission_dedup (scope, fingerprint, created_at_sec) VALUES (?, ?, ?) ON CONFLICT(scope, fingerprint) DO UPDATE SET created_at_sec = excluded.created_at_sec"
      )
      .bind(scope, contentFingerprint, nowSec)
      .run();
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

function maskPiiName(raw: string): string {
  const s = (raw || "").trim();
  if (!s) return "";
  if (s.length <= 1) return "*";
  return `${s[0]}${"*".repeat(Math.min(4, s.length - 1))}`;
}

function maskPiiPhone(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length < 7) return raw ? "***-****-****" : "";
  return `${digits.slice(0, 3)}-****-${digits.slice(-4)}`;
}

function maskPiiEmail(raw: string): string {
  const s = (raw || "").trim();
  const at = s.indexOf("@");
  if (at <= 1) return s ? "***" : "";
  return `${s.slice(0, 2)}***${s.slice(at)}`;
}

function maskPiiPostal(raw: string): string {
  const d = (raw || "").replace(/\D/g, "");
  if (d.length !== 7) return raw ? "***-****" : "";
  return `${d.slice(0, 3)}-****`;
}

function formatSavedCheckout(row: SavedCheckoutRow | null, options?: { reveal?: boolean }) {
  if (!row) return null;
  const reveal = options?.reveal === true;
  const last4 = (row.card_last4 || "").replace(/\D/g, "").slice(-4);
  const brand = row.card_brand || "";
  const hasPaymentToken = Boolean(row.payment_token && last4.length === 4);
  const cardMasked = last4.length === 4 ? `${brand ? `${brand} ` : ""}•••• •••• •••• ${last4}` : "";

  if (!reveal) {
    return {
      locked: true,
      customerName: maskPiiName(row.customer_name || ""),
      customerKana: row.customer_kana ? "***" : "",
      customerEmail: maskPiiEmail(row.customer_email || ""),
      customerPhone: maskPiiPhone(row.customer_phone || ""),
      postalCode: maskPiiPostal(row.postal_code || ""),
      prefecture: row.prefecture || "",
      addressLine1: row.address_line1 ? `${row.address_line1.slice(0, 3)}***（再認証後に表示）` : "",
      addressLine2: row.address_line2 ? "***" : "",
      deliveryTime: row.delivery_time || "指定なし（最短お届け）",
      paymentMethod: (row.payment_method || "credit_card") as "credit_card" | "paypay" | "bank_transfer" | "konbini",
      hasPaymentToken,
      paymentToken: "",
      cardBrand: brand,
      cardLast4: last4,
      cardMasked,
      cardNumber: "",
      cardName: row.card_name ? maskPiiName(row.card_name) : "",
      cardExp: row.card_exp ? "••/••" : "",
      cardCsc: "",
      cardInstallments: row.card_installments || "一括払い",
      paypayPhone: maskPiiPhone(row.paypay_phone || ""),
      konbiniStore: row.konbini_store || "",
      updatedAt: row.updated_at || "",
    };
  }

  return {
    locked: false,
    customerName: row.customer_name || "",
    customerKana: row.customer_kana || "",
    customerEmail: row.customer_email || "",
    customerPhone: row.customer_phone || "",
    postalCode: row.postal_code || "",
    prefecture: row.prefecture || "東京都",
    addressLine1: row.address_line1 || "",
    addressLine2: row.address_line2 || "",
    deliveryTime: row.delivery_time || "指定なし（最短お届け）",
    paymentMethod: (row.payment_method || "credit_card") as "credit_card" | "paypay" | "bank_transfer" | "konbini",
    hasPaymentToken,
    paymentToken: row.payment_token || "",
    cardBrand: brand,
    cardLast4: last4,
    cardMasked,
    // Raw PAN & CVV/CVC are NEVER persisted or returned by Mono FIELD
    cardNumber: "",
    cardName: row.card_name || "",
    cardExp: row.card_exp || "",
    cardCsc: "",
    cardInstallments: row.card_installments || "一括払い",
    paypayPhone: row.paypay_phone || "",
    konbiniStore: row.konbini_store || "セブン-イレブン",
    updatedAt: row.updated_at || "",
  };
}

async function getSavedCheckoutForUser(env: ApiEnv, userId: string, options?: { reveal?: boolean }) {
  const row = await env.DB.prepare("SELECT * FROM user_saved_checkout WHERE user_id = ?")
    .bind(userId)
    .first<SavedCheckoutRow>();
  return formatSavedCheckout(row || null, options);
}

/**
 * Validates raw card fields in-memory and issues an opaque payment gateway token (`tok_mf_...` or `pm_mf_...`).
 * Raw PAN and CVV/CSC are NEVER written to D1 or logs.
 */
async function tokenizeCardInMemory(
  env: ApiEnv,
  input: {
    cardNumber: string;
    cardName: string;
    cardExp: string;
    cardCsc: string;
    vault?: boolean;
    userId?: string | null;
  }
): Promise<
  | {
      ok: true;
      token: string;
      tokenType: "single_use" | "vault";
      brand: string;
      last4: string;
      maskedNumber: string;
      expMonth: number;
      expYear: number;
      expiry: string;
      holderName: string;
      cscLength: number;
      expiresAt: number;
    }
  | { ok: false; error: string; field: string }
> {
  const rawDigits = (input.cardNumber || "").replace(/[\s-]/g, "");
  const rawExp = (input.cardExp || "").trim();
  const rawCsc = (input.cardCsc || "").trim();
  const holderName = (input.cardName || "").trim();

  const brandSpec = detectCardBrandSpec(rawDigits);
  if (!/^\d{14,16}$/.test(rawDigits) || !brandSpec.expectedLengths.includes(rawDigits.length)) {
    return {
      ok: false,
      error: "カード番号の桁数が正しくありません（VISA/Mastercard/JCBは16桁、AMEXは15桁、Diners Clubは14桁の半角数字）。",
      field: "payment.cardNumber",
    };
  }
  if (!isValidLuhn(rawDigits)) {
    return {
      ok: false,
      error: "カード番号のチェックデジット（Luhn検証）に一致しません。入力番号をご確認ください。",
      field: "payment.cardNumber",
    };
  }
  const expCheck = validateCardExpiry(rawExp);
  if (!expCheck.ok || !expCheck.normalized) {
    return { ok: false, error: expCheck.reason || "有効期限が正しくありません。", field: "payment.cardExp" };
  }
  const cscRe = brandSpec.cscLength === 4 ? /^\d{4}$/ : /^\d{3}$/;
  if (!cscRe.test(rawCsc)) {
    return {
      ok: false,
      error:
        brandSpec.cscLength === 4
          ? "American Expressのセキュリティコード（CID）は4桁の半角数字で入力してください。"
          : "セキュリティコード（CVV/CVC）は3桁の半角数字で入力してください。",
      field: "payment.cardCsc",
    };
  }
  if (!isValidCardholderName(holderName)) {
    return {
      ok: false,
      error: "カード名義人は半角英字（例：TARO YAMADA）またはカタカナで入力してください（ひらがな・絵文字不可）。",
      field: "payment.cardName",
    };
  }

  const [mmStr, yyStr] = expCheck.normalized.split("/");
  const expMonth = Number(mmStr);
  const expYear = 2000 + Number(yyStr);
  const last4 = rawDigits.slice(-4);
  const fingerprintHash = await sha256Hex(`mf-card-fp:${rawDigits}:${expCheck.normalized}`);
  const tokenType: "single_use" | "vault" = input.vault ? "vault" : "single_use";
  const prefix = tokenType === "vault" ? "pm_mf_" : "tok_mf_";
  const token = `${prefix}${randomBase64Url(24)}`;
  const ttlMs = tokenType === "vault" ? 1000 * 60 * 60 * 24 * 365 : 1000 * 60 * 15;
  const expiresAt = Date.now() + ttlMs;
  const nowJst = getJstDateParts().isoTimestamp;

  await env.DB.prepare(`
    INSERT INTO payment_tokens (
      token, token_type, user_id, brand, last4, exp_month, exp_year,
      holder_name, fingerprint_hash, used_order_number, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `)
    .bind(
      token,
      tokenType,
      input.userId || null,
      brandSpec.brand,
      last4,
      expMonth,
      expYear,
      holderName,
      fingerprintHash,
      expiresAt,
      nowJst
    )
    .run();

  return {
    ok: true,
    token,
    tokenType,
    brand: brandSpec.brand,
    last4,
    maskedNumber: `•••• •••• •••• ${last4}`,
    expMonth,
    expYear,
    expiry: expCheck.normalized,
    holderName,
    cscLength: brandSpec.cscLength,
    expiresAt,
  };
}

async function reconcileUserPoints(env: ApiEnv, user: UserRow): Promise<number> {
  try {
    const emailLower = user.email.toLowerCase();
    // 1. Link any past production guest orders matching the user's email
    await env.DB.prepare(
      "UPDATE orders SET user_id = ? WHERE user_id IS NULL AND LOWER(customer_email) = ? AND COALESCE(is_test, 0) = 0"
    )
      .bind(user.id, emailLower)
      .run();

    // 2. Credit ONLY genuinely paid/captured production orders (NEVER unpaid awaiting_bank_transfer/awaiting_konbini, failed, cancelled, refunded, or chargeback_lost!)
    const uncredited = await env.DB.prepare(`
      SELECT o.order_number, o.subtotal, o.discount, o.points_used, o.points_earned, o.created_at
      FROM orders o
      WHERE (o.user_id = ? OR LOWER(o.customer_email) = ?)
        AND COALESCE(o.is_test, 0) = 0
        AND o.status IN ('paid', 'preparing', 'shipped', 'delivered')
        AND COALESCE(o.payment_status, 'captured') = 'captured'
        AND NOT EXISTS (
          SELECT 1 FROM point_transactions pt
          WHERE pt.user_id = ? AND pt.order_number = o.order_number AND pt.points_delta > 0
        )
    `)
      .bind(user.id, emailLower, user.id)
      .all<{
        order_number: string;
        subtotal: number;
        discount: number;
        points_used: number | null;
        points_earned: number | null;
        created_at: string;
      }>();

    for (const row of uncredited.results || []) {
      const pts = Number(
        row.points_earned ?? calculatePoints(Math.max(0, row.subtotal - row.discount - Number(row.points_used || 0)))
      );
      if (pts > 0) {
        await env.DB.prepare(
          "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
        )
          .bind(
            user.id,
            row.order_number,
            pts,
            "ご注文購入ポイント確定付与（50円につき1pt）",
            row.created_at
          )
          .run();
      }
    }

    // 3. Recompute exact authoritative point balance from ledger
    const sumRow = await env.DB.prepare(
      "SELECT COALESCE(SUM(points_delta), 0) AS bal FROM point_transactions WHERE user_id = ?"
    )
      .bind(user.id)
      .first<{ bal: number }>();
    const authoritativePoints = Math.max(0, Number(sumRow?.bal ?? 0));

    // Synchronize first_coupon_used strictly from committed non-cancelled production orders
    const orderCntRow = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM orders
       WHERE COALESCE(is_test, 0) = 0
         AND status NOT IN ('cancelled', 'payment_failed', 'chargeback_lost')
         AND (user_id = ? OR LOWER(customer_email) = ?)`
    )
      .bind(user.id, emailLower)
      .first<{ cnt: number }>();
    const shouldMarkFirstUsed = (orderCntRow?.cnt ?? 0) > 0 ? 1 : 0;

    if (authoritativePoints !== user.points || shouldMarkFirstUsed !== user.first_coupon_used) {
      await env.DB.prepare("UPDATE users SET points = ?, first_coupon_used = ? WHERE id = ?")
        .bind(authoritativePoints, shouldMarkFirstUsed, user.id)
        .run();
      user.points = authoritativePoints;
      user.first_coupon_used = shouldMarkFirstUsed;
    }
    return authoritativePoints;
  } catch (err) {
    console.error("reconcileUserPoints error:", err);
    return user.points;
  }
}

async function isFirstOrderCouponEligible(
  env: ApiEnv,
  user: UserRow | null,
  email?: string
): Promise<boolean> {
  const rawEmails: string[] = [];
  if (email && email.trim()) rawEmails.push(email.trim().toLowerCase());
  if (user) {
    rawEmails.push(user.email.toLowerCase());
    const saved = await env.DB.prepare(
      "SELECT customer_email FROM user_saved_checkout WHERE user_id = ?"
    )
      .bind(user.id)
      .first<{ customer_email: string }>();
    if (saved?.customer_email) rawEmails.push(saved.customer_email.trim().toLowerCase());
  }

  const uniqueEmails = Array.from(new Set(rawEmails.filter(Boolean)));
  const canonicalEmails = Array.from(new Set(uniqueEmails.map((e) => canonicalizeEmail(e))));

  // 1. Check permanent coupon_redemptions ledger by canonical email (survives cancellation & +alias)
  if (canonicalEmails.length > 0) {
    try {
      const cph = canonicalEmails.map(() => "?").join(",");
      const redeemed = await env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM coupon_redemptions WHERE coupon_code = 'FIRST150' AND canonical_email IN (${cph})`
      )
        .bind(...canonicalEmails)
        .first<{ cnt: number }>();
      if ((redeemed?.cnt ?? 0) > 0) return false;
    } catch {
      // table may not exist in older local snapshot
    }
  }

  // 2. Check existing production orders (by user_id, exact email, or canonical email match)
  if (user) {
    if (user.first_coupon_used === 1) return false;
    const ph = uniqueEmails.map(() => "?").join(",");
    const prior = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM orders
       WHERE COALESCE(is_test, 0) = 0
         AND status NOT IN ('cancelled', 'payment_failed')
         AND (user_id = ? OR LOWER(customer_email) IN (${ph}))`
    )
      .bind(user.id, ...uniqueEmails)
      .first<{ cnt: number }>();
    if ((prior?.cnt ?? 0) > 0) return false;
  }

  if (canonicalEmails.length > 0) {
    const recent = await env.DB.prepare(
      `SELECT customer_email FROM orders
       WHERE COALESCE(is_test, 0) = 0
         AND (status NOT IN ('cancelled', 'payment_failed') OR UPPER(COALESCE(coupon_code, '')) = 'FIRST150')
       ORDER BY created_at DESC LIMIT 500`
    ).all<{ customer_email: string }>();
    const canonSet = new Set(canonicalEmails);
    for (const row of recent.results || []) {
      if (canonSet.has(canonicalizeEmail(row.customer_email))) {
        return false;
      }
    }
  }

  return true;
}

async function isMemberEligibleForMember3(
  env: ApiEnv,
  user: UserRow | null,
  email?: string
): Promise<boolean> {
  if (user) return true;
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail || !isValidEmail(cleanEmail)) return false;
  const [sub, uRow] = await Promise.all([
    env.DB.prepare("SELECT 1 AS ok FROM newsletter_subscribers WHERE LOWER(email) = ?")
      .bind(cleanEmail)
      .first<{ ok: number }>(),
    env.DB.prepare("SELECT 1 AS ok FROM users WHERE LOWER(email) = ?")
      .bind(cleanEmail)
      .first<{ ok: number }>(),
  ]);
  return Boolean(sub?.ok || uRow?.ok);
}

const MEMBER3_MAX_DISCOUNT = 3000;

async function evaluateCoupon(
  env: ApiEnv,
  rawCode: string | undefined,
  subtotal: number,
  user: UserRow | null,
  email?: string
): Promise<{
  valid: boolean;
  code: string | null;
  label: string;
  discount: number;
  message: string;
  currency: "JPY";
  startsAt?: string;
  expiresAt?: string;
  maxUsesPerUser?: number;
  remainingUses?: number;
  stackable: boolean;
  eligibleScope: string;
  minSubtotal?: number;
  maxDiscount?: number | null;
  roundingRule?: string;
  bestAlternative?: { code: string; discount: number; reason: string } | null;
}> {
  const code = (rawCode || "").trim().toUpperCase();
  const baseMeta = {
    currency: "JPY" as const,
    stackable: false,
    eligibleScope: "全商品対象（送料・決済手数料・ギフト梱包料は割引対象外）",
  };

  if (!code) {
    return {
      ...baseMeta,
      valid: false,
      code: null,
      label: "",
      discount: 0,
      message: "クーポンコードを入力してください。",
    };
  }
  if (typeof subtotal !== "number" || !Number.isFinite(subtotal) || !Number.isInteger(subtotal) || subtotal < 1) {
    return {
      ...baseMeta,
      valid: false,
      code,
      label: "",
      discount: 0,
      message: "商品小計は1円以上の整数（税込）で指定してください。",
    };
  }

  // Compute optimal alternative hint
  const computeBestAlt = (currentCode: string, currentDiscount: number, firstEligible: boolean, memberEligible: boolean) => {
    const candidates: Array<{ code: string; discount: number; reason: string }> = [];
    if (subtotal >= 6000 && currentCode !== "MF1000") {
      candidates.push({ code: "MF1000", discount: 1000, reason: "税込6,000円以上のご注文で1,000円OFF" });
    }
    if (firstEligible && currentCode !== "FIRST150") {
      candidates.push({ code: "FIRST150", discount: Math.min(150, subtotal), reason: "初回ご注文限定150円OFF" });
    }
    if (memberEligible && subtotal >= 34 && currentCode !== "MEMBER3") {
      const m3 = Math.min(MEMBER3_MAX_DISCOUNT, Math.floor(subtotal * 0.03));
      candidates.push({ code: "MEMBER3", discount: m3, reason: `会員特典3%OFF（-¥${m3.toLocaleString("ja-JP")}）` });
    }
    candidates.sort((a, b) => b.discount - a.discount);
    const top = candidates[0];
    return top && top.discount > currentDiscount ? top : null;
  };

  if (code === "FIRST150") {
    const label = "初回ご注文限定 150円OFF（お一人様1回限り）";
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!user && (!cleanEmail || !isValidEmail(cleanEmail))) {
      return {
        ...baseMeta,
        valid: false,
        code,
        label,
        discount: 0,
        startsAt: "2026-01-01",
        expiresAt: "2027-12-31",
        maxUsesPerUser: 1,
        remainingUses: 0,
        minSubtotal: 1,
        maxDiscount: 150,
        message: "初回ご注文限定クーポン（FIRST150）の適用判定には、ログインまたは有効なメールアドレスの指定が必要です。",
      };
    }
    const eligible = await isFirstOrderCouponEligible(env, user, cleanEmail);
    if (!eligible) {
      return {
        ...baseMeta,
        valid: false,
        code,
        label,
        discount: 0,
        startsAt: "2026-01-01",
        expiresAt: "2027-12-31",
        maxUsesPerUser: 1,
        remainingUses: 0,
        minSubtotal: 1,
        maxDiscount: 150,
        message: "すでに当ストアでのご利用履歴（同一正規化メールアドレス含む）があるため、初回ご注文限定クーポン（FIRST150）はご利用いただけません。",
      };
    }
    const discount = Math.min(150, subtotal);
    const memberOk = await isMemberEligibleForMember3(env, user, cleanEmail);
    return {
      ...baseMeta,
      valid: true,
      code,
      label,
      discount,
      startsAt: "2026-01-01",
      expiresAt: "2027-12-31",
      maxUsesPerUser: 1,
      remainingUses: 1,
      minSubtotal: 1,
      maxDiscount: 150,
      message: `初回ご注文限定クーポン（-¥${discount.toLocaleString("ja-JP")}）を適用しました。`,
      bestAlternative: computeBestAlt(code, discount, true, memberOk),
    };
  }

  if (code === "MF1000") {
    const label = "オンライン限定 1,000円OFF（税込6,000円以上対象）";
    if (subtotal < 6000) {
      const shortage = 6000 - subtotal;
      return {
        ...baseMeta,
        valid: false,
        code,
        label,
        discount: 0,
        startsAt: "2026-01-01",
        expiresAt: "2027-03-31",
        maxUsesPerUser: 1,
        remainingUses: 1,
        minSubtotal: 6000,
        maxDiscount: 1000,
        message: `クーポン「MF1000」は商品小計 税込6,000円以上でご利用いただけます（あと ¥${shortage.toLocaleString("ja-JP")} 不足）。`,
      };
    }
    const memberOk = await isMemberEligibleForMember3(env, user, email);
    return {
      ...baseMeta,
      valid: true,
      code,
      label,
      discount: 1000,
      startsAt: "2026-01-01",
      expiresAt: "2027-03-31",
      maxUsesPerUser: 1,
      remainingUses: 1,
      minSubtotal: 6000,
      maxDiscount: 1000,
      message: "オンライン限定 1,000円OFFクーポン（-¥1,000・有効期限2027年3月31日）を適用しました。",
      bestAlternative: computeBestAlt(code, 1000, false, memberOk),
    };
  }

  if (code === "MEMBER3") {
    const label = "ニュースレター・会員特典 3%OFF（端数切捨・上限¥3,000）";
    const memberEligible = await isMemberEligibleForMember3(env, user, email);
    if (!memberEligible) {
      return {
        ...baseMeta,
        valid: false,
        code,
        label,
        discount: 0,
        startsAt: "2026-01-01",
        expiresAt: "2027-12-31",
        minSubtotal: 34,
        maxDiscount: MEMBER3_MAX_DISCOUNT,
        roundingRule: "小数点以下切り捨て（上限¥3,000）",
        message: "クーポン「MEMBER3」はGoogleログイン会員またはニュースレター登録済みメールアドレス限定です。ログインまたは登録済みメールをご指定ください。",
      };
    }
    const rawDiscount = Math.floor(subtotal * 0.03);
    if (rawDiscount < 1) {
      return {
        ...baseMeta,
        valid: false,
        code,
        label,
        discount: 0,
        startsAt: "2026-01-01",
        expiresAt: "2027-12-31",
        minSubtotal: 34,
        maxDiscount: MEMBER3_MAX_DISCOUNT,
        roundingRule: "小数点以下切り捨て（上限¥3,000）",
        message: "3%割引は小数点以下切り捨てのため、商品小計 税込34円以上から適用可能です。",
      };
    }
    const discount = Math.min(MEMBER3_MAX_DISCOUNT, rawDiscount);
    const firstOk = await isFirstOrderCouponEligible(env, user, email);
    return {
      ...baseMeta,
      valid: true,
      code,
      label,
      discount,
      startsAt: "2026-01-01",
      expiresAt: "2027-12-31",
      minSubtotal: 34,
      maxDiscount: MEMBER3_MAX_DISCOUNT,
      roundingRule: "小数点以下切り捨て（上限¥3,000）",
      message: `会員特典 3%OFFクーポン（-¥${discount.toLocaleString("ja-JP")}・端数切捨・上限¥3,000）を適用しました。`,
      bestAlternative: computeBestAlt(code, discount, firstOk, true),
    };
  }

  return {
    ...baseMeta,
    valid: false,
    code,
    label: "",
    discount: 0,
    message: `入力されたクーポンコード「${code}」は無効か、有効期限が切れています。`,
  };
}

function formatProduct(row: ProductRow) {
  let images: Array<{ url: string; label: string }> = [{ url: row.image_url, label: "メイン外観" }];
  if (row.images_json) {
    try {
      const parsed = JSON.parse(row.images_json) as Array<{ url: string; label: string }>;
      if (Array.isArray(parsed) && parsed.length > 0) images = parsed;
    } catch {
      // keep fallback single image
    }
  }
  const taxAmount = Math.floor((row.price * 10) / 110);
  return {
    id: row.id,
    slug: row.slug || row.id,
    sku: row.sku,
    brand: row.brand || "",
    name: row.name,
    englishName: row.english_name,
    category: row.category,
    price: row.price,
    regularPrice: row.price,
    salePrice: null,
    currency: "JPY" as const,
    taxIncluded: true,
    taxRate: 0.1,
    taxAmount,
    releaseDate: row.release_date,
    stock: row.stock,
    salesCount: Number(row.sales_count ?? 0),
    imageUrl: row.image_url,
    images,
    shortDescription: row.short_description,
    description: row.description,
    designNote: row.design_note,
    variants: JSON.parse(row.variants_json),
    specs: JSON.parse(row.specs_json),
    care: JSON.parse(row.care_json),
    features: row.features_json ? JSON.parse(row.features_json) : [],
    included: row.included_json ? JSON.parse(row.included_json) : [],
    isFeatured: row.is_featured === 1,
    sortOrder: row.sort_order,
    reviewCount: Number(row.review_count ?? 0),
    avgRating: row.avg_rating ? Math.round(Number(row.avg_rating) * 100) / 100 : 0,
  };
}

function formatOrder(row: OrderRow) {
  const isCancelled = row.status === "cancelled";
  const isUnpaid = row.status.startsWith("awaiting_");
  const pointsUsed = Number(row.points_used || 0);
  const pointsEarned = isCancelled
    ? 0
    : Number(row.points_earned ?? calculatePoints(Math.max(0, row.subtotal - row.discount - pointsUsed)));
  const pointsStatus: "cancelled" | "pending_payment" | "confirmed" = isCancelled
    ? "cancelled"
    : isUnpaid
      ? "pending_payment"
      : "confirmed";
  const normalizedStatusLabel =
    row.status === "paid" ? "注文受付済（決済完了・出荷手配待ち）" : row.status_label;

  return {
    orderNumber: row.order_number,
    invoiceNumber: "T5011001154829",
    currency: "JPY" as const,
    taxRate: 0.1,
    status: row.status,
    statusLabel: normalizedStatusLabel,
    paymentStatus: row.payment_status || (isUnpaid ? "pending" : isCancelled ? "voided" : "captured"),
    paymentDueAt: row.payment_due_at || null,
    trackingNumber: row.tracking_number || null,
    carrier: row.carrier || "ヤマト運輸 宅急便",
    estimatedShipDate: row.estimated_ship_date || null,
    estimatedDeliveryRange: row.estimated_delivery_range || null,
    cancelDeadline: row.cancel_deadline || null,
    shippedAt: row.shipped_at || null,
    deliveredAt: row.delivered_at || null,
    cancelledAt: row.cancelled_at || null,
    cancelReason: row.cancel_reason || null,
    refundedAmount: Number(row.refunded_amount || 0),
    customer: {
      name: row.customer_name,
      kana: row.customer_kana,
      email: row.customer_email,
      phone: row.customer_phone,
      postalCode: row.postal_code,
      prefecture: row.prefecture,
      addressLine1: row.address_line1,
      addressLine2: row.address_line2 || "",
    },
    delivery: {
      date: row.delivery_date || "",
      time: row.delivery_time,
      giftWrapping: row.gift_wrapping === 1,
      giftStyle: row.gift_style || "standard",
      giftMessage: row.gift_message || "",
    },
    paymentMethod: row.payment_method,
    paymentMethodLabel: row.payment_method_label,
    paymentDetail: JSON.parse(row.payment_detail_json),
    couponCode: row.coupon_code,
    subtotal: row.subtotal,
    discount: row.discount,
    pointsUsed,
    shippingFee: row.shipping_fee,
    giftFee: row.gift_fee,
    paymentFee: row.payment_fee,
    taxIncluded: row.tax_included,
    total: row.total,
    pointsEarned,
    pointsStatus,
    items: JSON.parse(row.items_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
  };
}

async function enrichOrders(db: D1Database, rows: OrderRow[]) {
  if (rows.length === 0) return [];
  const orderNums = rows.map((r) => r.order_number);
  const ph = orderNums.map(() => "?").join(",");

  const [emailMap, txRes, rmaRes, inqRes] = await Promise.all([
    getEmailsForOrders(db, orderNums),
    db
      .prepare(`SELECT * FROM payment_transactions WHERE order_number IN (${ph}) ORDER BY id ASC`)
      .bind(...orderNums)
      .all<{
        transaction_id: string;
        order_number: string;
        txn_type: string;
        gateway: string;
        amount: number;
        currency: string;
        status: string;
        masked_account: string | null;
        auth_code: string | null;
        note: string | null;
        created_at: string;
      }>(),
    db
      .prepare(`SELECT * FROM return_requests WHERE order_number IN (${ph}) ORDER BY id DESC`)
      .bind(...orderNums)
      .all<{
        rma_number: string;
        order_number: string;
        request_type: string;
        reason_category: string;
        reason_detail: string;
        refund_amount: number;
        status: string;
        status_label: string;
        shipping_cost_bearer: string;
        operator_note: string | null;
        created_at: string;
        updated_at: string;
      }>(),
    db
      .prepare(
        `SELECT ticket_number, order_number, category, message, status, created_at FROM inquiries WHERE order_number IN (${ph}) ORDER BY created_at DESC`
      )
      .bind(...orderNums)
      .all<{
        ticket_number: string;
        order_number: string;
        category: string;
        message: string;
        status: string;
        created_at: string;
      }>(),
  ]);

  const txMap = new Map<string, unknown[]>();
  for (const t of txRes.results || []) {
    const list = txMap.get(t.order_number) || [];
    list.push({
      transactionId: t.transaction_id,
      txnType: t.txn_type,
      gateway: t.gateway,
      amount: t.amount,
      currency: t.currency,
      status: t.status,
      maskedAccount: t.masked_account,
      authCode: t.auth_code,
      note: t.note,
      createdAt: t.created_at,
    });
    txMap.set(t.order_number, list);
  }

  const rmaMap = new Map<string, unknown[]>();
  for (const r of rmaRes.results || []) {
    const list = rmaMap.get(r.order_number) || [];
    list.push({
      rmaNumber: r.rma_number,
      orderNumber: r.order_number,
      requestType: r.request_type,
      requestTypeLabel: RMA_TYPE_LABELS[r.request_type] || r.request_type,
      reasonCategory: r.reason_category,
      reasonDetail: r.reason_detail,
      refundAmount: r.refund_amount,
      status: r.status,
      statusLabel: r.status_label,
      shippingCostBearer: r.shipping_cost_bearer,
      operatorNote: r.operator_note,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    });
    rmaMap.set(r.order_number, list);
  }

  const inqMap = new Map<string, unknown[]>();
  for (const q of inqRes.results || []) {
    const list = inqMap.get(q.order_number) || [];
    list.push({
      ticketNumber: q.ticket_number,
      category: q.category,
      message: q.message,
      status: q.status,
      createdAt: q.created_at,
    });
    inqMap.set(q.order_number, list);
  }

  return rows.map((row) => ({
    ...formatOrder(row),
    emails: emailMap.get(row.order_number) || [],
    transactions: txMap.get(row.order_number) || [],
    returnRequests: rmaMap.get(row.order_number) || [],
    inquiries: inqMap.get(row.order_number) || [],
  }));
}

export async function handleApiRequest(request: Request, env: ApiEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const ip = getClientIp(request);
  const firebaseProjectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;

  try {
    // Global CSRF Origin verification for mutating browser requests (exempts public stateless /mcp)
    const csrf = verifyCsrfOrigin(request);
    if (!csrf.ok) {
      await writeAuditLog(env.DB, {
        actor: ip,
        actorType: "system",
        action: "security.csrf_blocked",
        resourceType: "request",
        resourceId: path,
        ipAddress: ip,
        detail: csrf.reason,
      });
      return jsonResponse({ error: csrf.reason || "不正なリクエスト送信元です。" }, 403);
    }

    // Back-office Commercial Operations Console API (/api/admin/*)
    if (path.startsWith("/api/admin/")) {
      return handleAdminRequest(request, env);
    }

    // =========================================================================
    // 0. REAL GOOGLE ACCOUNT SIGN-IN (Firebase Auth ID Token -> D1 Session)
    // =========================================================================
    if (method === "GET" && path === "/api/auth/me") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) {
        return jsonResponse({
          authenticated: false,
          user: null,
          wishlistIds: [],
          firstCouponEligible: true,
          googleConfigured: true,
          savedCheckout: null,
          session: null,
        });
      }
      const user = ctx.user;
      const syncedPoints = await reconcileUserPoints(env, user);
      const reauthVerified = isReauthFresh(ctx);
      const [wl, eligible, savedCheckout] = await Promise.all([
        env.DB.prepare("SELECT product_id FROM wishlist WHERE user_id = ?")
          .bind(user.id)
          .all<{ product_id: string }>(),
        isFirstOrderCouponEligible(env, user),
        // Always return MASKED saved checkout summary on /api/auth/me — full PII requires explicit step-up reveal!
        getSavedCheckoutForUser(env, user.id, { reveal: false }),
      ]);

      return jsonResponse({
        authenticated: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          picture: user.picture,
          points: syncedPoints,
          firstCouponUsed: user.first_coupon_used === 1 || !eligible,
          firstCouponEligible: eligible,
        },
        wishlistIds: (wl.results || []).map((r) => r.product_id),
        firstCouponEligible: eligible,
        googleConfigured: true,
        savedCheckout,
        session: {
          expiresAt: ctx.sessionExpiresAt,
          reauthVerified,
          reauthExpiresAt: getReauthExpiresAtIso(ctx.reauthVerifiedAt),
        },
      });
    }

    if (method === "POST" && path === "/api/auth/firebase") {
      const rl = await checkRateLimit(env.DB, `auth_login:${ip}`, 20, 300);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "ログイン試行が短時間に集中しています。しばらく待ってから再度お試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const body = (await request.json()) as { idToken?: string };
      const idToken = (body.idToken || "").trim();
      if (!idToken) {
        return jsonResponse({ error: "認証トークンが送信されませんでした。" }, 400);
      }

      let claims: VerifiedFirebaseClaims;
      try {
        claims = await verifyFirebaseIdToken(idToken, firebaseProjectId);
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "firebase_token_verify_failed",
            error: err instanceof Error ? err.message : String(err),
          })
        );
        return jsonResponse({ error: "Googleアカウント認証の検証に失敗しました。再度ログインしてください。" }, 401);
      }

      const nowJst = getJstDateParts().isoTimestamp;
      const normalizedEmail = claims.email.toLowerCase();
      const displayName = claims.name || normalizedEmail.split("@")[0];

      const existingByEmail = await env.DB.prepare("SELECT id, deleted_at FROM users WHERE LOWER(email) = ?")
        .bind(normalizedEmail)
        .first<{ id: string; deleted_at?: string | null }>();
      const userId = existingByEmail?.id || claims.sub;

      await env.DB.prepare(`
        INSERT INTO users (id, email, name, picture, points, first_coupon_used, created_at, last_login_at, deleted_at)
        VALUES (?, ?, ?, ?, 0, 0, ?, ?, NULL)
        ON CONFLICT(id) DO UPDATE SET
          email = excluded.email,
          name = excluded.name,
          picture = excluded.picture,
          last_login_at = excluded.last_login_at,
          deleted_at = NULL
      `)
        .bind(userId, normalizedEmail, displayName, claims.picture || null, nowJst, nowJst)
        .run();

      const savedUser = await env.DB.prepare("SELECT * FROM users WHERE id = ?")
        .bind(userId)
        .first<UserRow>();
      const syncedPoints = savedUser ? await reconcileUserPoints(env, savedUser) : 0;

      const deviceLabel = parseDeviceLabel(request.headers.get("User-Agent"));
      const ipPrefix = maskIpPrefix(ip);

      // Detect login from a new device or network subnet for security alert email
      const priorMatchingDevice = await env.DB.prepare(
        "SELECT 1 AS ok FROM sessions WHERE user_id = ? AND device_label = ? AND ip_prefix = ? LIMIT 1"
      )
        .bind(userId, deviceLabel, ipPrefix)
        .first<{ ok: number }>()
        .catch(() => null);

      const rawSessionToken = randomBase64Url(32);
      const tokenHash = await sha256Hex(rawSessionToken);
      const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;

      // Note: reauth_verified_at starts NULL so saved PII/payment info requires explicit step-up re-authentication
      await env.DB.prepare(
        `INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_seen_at, reauth_verified_at, device_label, ip_prefix, revoked_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?, NULL)`
      )
        .bind(tokenHash, userId, expiresAt, nowJst, nowJst, deviceLabel, ipPrefix)
        .run();

      await writeAuditLog(env.DB, {
        actor: userId,
        actorType: "customer",
        action: "auth.login",
        resourceType: "session",
        resourceId: tokenHash.slice(0, 12),
        ipAddress: ip,
        detail: { deviceLabel, newDevice: !priorMatchingDevice },
      });

      if (!priorMatchingDevice) {
        await dispatchSystemSecurityEmail(
          env,
          {
            userId,
            emailType: "security_login_new_device",
            toAddress: normalizedEmail,
            subject: "【Mono FIELD】新しい端末・環境からのログイン通知",
            textBody: [
              `${displayName} 様`,
              "",
              "お客様のMono FIELDアカウントに新しい端末またはネットワークからGoogleログインが行われました。",
              `・ログイン日時：${nowJst}`,
              `・端末環境：${deviceLabel}`,
              `・ネットワーク帯域：${ipPrefix}`,
              "",
              "ご自身の操作である場合はそのままご利用いただけます。",
              "身に覚えがない場合は、直ちにマイページの「ログイン端末・セキュリティ」から全端末ログアウトを実行のうえ、Googleアカウントのパスワード変更および2段階認証の確認を行ってください。",
              "https://mono-field.pages.dev/account?tab=privacy",
            ].join("\n"),
          },
          nowJst
        );
      }

      const [wl, savedCheckout] = await Promise.all([
        env.DB.prepare("SELECT product_id FROM wishlist WHERE user_id = ?")
          .bind(userId)
          .all<{ product_id: string }>(),
        getSavedCheckoutForUser(env, userId, { reveal: false }),
      ]);
      const eligible = await isFirstOrderCouponEligible(env, savedUser || null);

      return jsonResponse(
        {
          authenticated: true,
          user: savedUser
            ? {
                id: savedUser.id,
                email: savedUser.email,
                name: savedUser.name,
                picture: savedUser.picture,
                points: syncedPoints,
                firstCouponUsed: savedUser.first_coupon_used === 1 || !eligible,
                firstCouponEligible: eligible,
              }
            : null,
          wishlistIds: (wl.results || []).map((r) => r.product_id),
          firstCouponEligible: eligible,
          googleConfigured: true,
          savedCheckout,
          session: {
            expiresAt,
            reauthVerified: false,
            reauthExpiresAt: null,
          },
        },
        200,
        {
          "Set-Cookie": buildCookie(SESSION_COOKIE_NAME, rawSessionToken, url, SESSION_MAX_AGE_SECONDS),
        }
      );
    }

    // Step-Up Re-Authentication (Required before viewing/editing saved PII, payment vault, export, deletion, or issuing write-scoped MCP tokens)
    if (method === "POST" && path === "/api/auth/reauth") {
      const ctx = await getSessionContext(request, env);
      if (!ctx || ctx.authMethod !== "session" || !ctx.sessionTokenHash) {
        return jsonResponse({ error: "再認証を行うにはまずGoogleアカウントでログインしてください。" }, 401);
      }
      const rl = await checkRateLimit(env.DB, `auth_reauth:${ctx.user.id}`, 10, 300);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "再認証の試行回数が上限に達しました。しばらく時間をおいてお試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const body = (await request.json().catch(() => ({}))) as { idToken?: string };
      const idToken = (body.idToken || "").trim();
      if (!idToken) {
        return jsonResponse({ error: "Google再認証トークンが送信されませんでした。" }, 400);
      }

      let claims: VerifiedFirebaseClaims;
      try {
        claims = await verifyFirebaseIdToken(idToken, firebaseProjectId);
      } catch {
        return jsonResponse({ error: "Google再認証の検証に失敗しました。再度お試しください。" }, 401);
      }

      if (claims.email.toLowerCase() !== ctx.user.email.toLowerCase()) {
        return jsonResponse(
          { error: "現在ログイン中のGoogleアカウントと異なるアカウントで認証されました。同一のアカウントで再認証してください。" },
          403
        );
      }

      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec - claims.iat > 600) {
        return jsonResponse({ error: "再認証トークンの有効期限が古いため、再度Google認証を行ってください。" }, 401);
      }

      const nowJst = getJstDateParts().isoTimestamp;
      await env.DB.prepare("UPDATE sessions SET reauth_verified_at = ?, last_seen_at = ? WHERE token_hash = ?")
        .bind(nowJst, nowJst, ctx.sessionTokenHash)
        .run();

      await writeAuditLog(env.DB, {
        actor: ctx.user.id,
        actorType: "customer",
        action: "auth.reauth_verified",
        resourceType: "session",
        resourceId: ctx.sessionTokenHash.slice(0, 12),
        ipAddress: ip,
        detail: { validSeconds: Math.floor(REAUTH_WINDOW_MS / 1000) },
      });

      await dispatchSystemSecurityEmail(
        env,
        {
          userId: ctx.user.id,
          emailType: "security_reauth",
          toAddress: ctx.user.email,
          subject: "【Mono FIELD】本人確認（Google再認証）完了のお知らせ",
          textBody: [
            `${ctx.user.name} 様`,
            "",
            `個人情報・決済設定・セキュリティ操作のためのGoogle再認証が完了しました（有効期間：10分間）。`,
            `・認証日時：${nowJst}`,
            `・端末環境：${parseDeviceLabel(request.headers.get("User-Agent"))}`,
            `・ネットワーク帯域：${maskIpPrefix(ip)}`,
            "",
            "お心当たりがない場合は直ちに全端末ログアウトおよびGoogleアカウントのパスワード保護を行ってください。",
          ].join("\n"),
        },
        nowJst
      );

      return jsonResponse({
        reauthenticated: true,
        reauthVerifiedAt: nowJst,
        reauthExpiresAt: getReauthExpiresAtIso(nowJst),
        validSeconds: Math.floor(REAUTH_WINDOW_MS / 1000),
      });
    }

    if (method === "POST" && path === "/api/auth/logout") {
      const cookies = parseCookies(request);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (rawToken) {
        const tokenHash = await sha256Hex(rawToken);
        await env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE token_hash = ?")
          .bind(getJstDateParts().isoTimestamp, tokenHash)
          .run()
          .catch(() => {});
        await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
      }
      return jsonResponse(
        { loggedOut: true },
        200,
        {
          "Set-Cookie": buildCookie(SESSION_COOKIE_NAME, "", url, 0),
          "Clear-Site-Data": '"cookies"',
        }
      );
    }

    if (method === "POST" && path === "/api/auth/logout-all") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(ctx.user.id).run();
      await writeAuditLog(env.DB, {
        actor: ctx.user.id,
        actorType: "customer",
        action: "auth.logout_all_devices",
        resourceType: "user",
        resourceId: ctx.user.id,
        ipAddress: ip,
      });
      return jsonResponse(
        { loggedOutAll: true, message: "すべての端末のセッションを失効させました。" },
        200,
        {
          "Set-Cookie": buildCookie(SESSION_COOKIE_NAME, "", url, 0),
          "Clear-Site-Data": '"cookies"',
        }
      );
    }

    // Active Multi-Device Session Management
    if (method === "GET" && path === "/api/account/sessions") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const rows = await env.DB.prepare(`
        SELECT token_hash, created_at, last_seen_at, expires_at, reauth_verified_at, device_label, ip_prefix
        FROM sessions
        WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
        ORDER BY COALESCE(last_seen_at, created_at) DESC
      `)
        .bind(ctx.user.id, Date.now())
        .all<{
          token_hash: string;
          created_at: string;
          last_seen_at: string | null;
          expires_at: number;
          reauth_verified_at: string | null;
          device_label: string | null;
          ip_prefix: string | null;
        }>();

      return jsonResponse({
        sessions: (rows.results || []).map((s) => ({
          id: s.token_hash.slice(0, 16),
          deviceLabel: s.device_label || "ブラウザセッション",
          ipPrefix: s.ip_prefix || "masked",
          createdAt: s.created_at,
          lastSeenAt: s.last_seen_at || s.created_at,
          expiresAt: s.expires_at,
          isCurrent: Boolean(ctx.sessionTokenHash && s.token_hash === ctx.sessionTokenHash),
          reauthVerified: Boolean(s.reauth_verified_at && Date.now() - Date.parse(s.reauth_verified_at) <= REAUTH_WINDOW_MS),
        })),
      });
    }

    if (method === "POST" && path === "/api/account/sessions/revoke-others") {
      const ctx = await getSessionContext(request, env);
      if (!ctx || !ctx.sessionTokenHash) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const res = await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
        .bind(ctx.user.id, ctx.sessionTokenHash)
        .run();
      await writeAuditLog(env.DB, {
        actor: ctx.user.id,
        actorType: "customer",
        action: "auth.revoke_other_sessions",
        resourceType: "user",
        resourceId: ctx.user.id,
        ipAddress: ip,
        detail: { revokedCount: Number(res.meta?.changes || 0) },
      });
      return jsonResponse({
        ok: true,
        revokedCount: Number(res.meta?.changes || 0),
        message: "現在の端末を除くすべてのログインセッションを強制終了しました。",
      });
    }

    const sessionDelMatch = path.match(/^\/api\/account\/sessions\/([a-f0-9]{16})$/i);
    if (method === "DELETE" && sessionDelMatch) {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const prefix = sessionDelMatch[1].toLowerCase();
      const res = await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND SUBSTR(token_hash, 1, 16) = ?")
        .bind(ctx.user.id, prefix)
        .run();
      await writeAuditLog(env.DB, {
        actor: ctx.user.id,
        actorType: "customer",
        action: "auth.session_revoked",
        resourceType: "session",
        resourceId: prefix,
        ipAddress: ip,
      });
      return jsonResponse({ revoked: Number(res.meta?.changes || 0) > 0, id: prefix });
    }

    // Payment Gateway Tokenization Endpoint (Never persists raw PAN or CVV/CVC)
    if (method === "POST" && path === "/api/payments/tokenize") {
      const rl = await checkRateLimit(env.DB, `tokenize:${ip}`, 30, 60);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "決済トークン発行の試行回数が上限に達しました。1分ほど時間をおいてお試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const body = (await request.json().catch(() => ({}))) as {
        cardNumber?: string;
        cardName?: string;
        cardExp?: string;
        cardCsc?: string;
        vault?: boolean;
      };

      const ctx = await getSessionContext(request, env);
      if (body.vault === true) {
        if (!ctx) return jsonResponse({ error: "カードのトークン登録にはGoogleログインが必要です。" }, 401);
        if (!isReauthFresh(ctx)) return reauthRequiredResponse();
      }

      const tok = await tokenizeCardInMemory(env, {
        cardNumber: String(body.cardNumber || ""),
        cardName: String(body.cardName || ""),
        cardExp: String(body.cardExp || ""),
        cardCsc: String(body.cardCsc || ""),
        vault: body.vault === true,
        userId: ctx?.user.id || null,
      });
      if (!tok.ok) {
        return jsonResponse({ error: tok.error, field: tok.field }, 400);
      }

      await writeAuditLog(env.DB, {
        actor: ctx?.user.id || ip,
        actorType: ctx ? "customer" : "system",
        action: tok.tokenType === "vault" ? "payment.token_vaulted" : "payment.tokenized",
        resourceType: "payment_token",
        resourceId: `${tok.token.slice(0, 10)}***`,
        ipAddress: ip,
        detail: { brand: tok.brand, last4: tok.last4, tokenType: tok.tokenType },
      });

      return jsonResponse(
        {
          paymentToken: tok.token,
          tokenType: tok.tokenType,
          brand: tok.brand,
          last4: tok.last4,
          maskedNumber: tok.maskedNumber,
          expiry: tok.expiry,
          holderName: tok.holderName,
          expiresAt: tok.expiresAt,
        },
        201
      );
    }

    // Personal MCP Bearer Token Management (Explicit read vs read+write scope separation)
    if (method === "GET" && path === "/api/account/mcp-tokens") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const rows = await env.DB.prepare(`
        SELECT token_id, token_prefix, label, scopes, created_at, last_used_at, expires_at
        FROM mcp_api_tokens
        WHERE user_id = ? AND revoked_at IS NULL
        ORDER BY created_at DESC
      `)
        .bind(ctx.user.id)
        .all<{
          token_id: string;
          token_prefix: string;
          label: string;
          scopes: string;
          created_at: string;
          last_used_at: string | null;
          expires_at: string | null;
        }>();
      return jsonResponse({
        tokens: (rows.results || []).map((t) => ({
          id: t.token_id || t.token_prefix,
          prefix: t.token_prefix || "mf_tok_****",
          label: t.label,
          scopes: (t.scopes || "read").split(",").map((s) => s.trim()).filter(Boolean),
          createdAt: t.created_at,
          lastUsedAt: t.last_used_at,
          expiresAt: t.expires_at,
        })),
      });
    }

    if (method === "POST" && path === "/api/account/mcp-token") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const body = (await request.json().catch(() => ({}))) as { label?: string; scopes?: string[] | string };
      const label = (body.label || "Personal MCP Client").trim().slice(0, 60);

      const rawScopes = Array.isArray(body.scopes)
        ? body.scopes
        : typeof body.scopes === "string"
          ? body.scopes.split(",")
          : ["read"];
      const normalizedScopes = Array.from(
        new Set(rawScopes.map((s) => String(s).trim().toLowerCase()).filter((s) => s === "read" || s === "write"))
      );
      if (normalizedScopes.length === 0) normalizedScopes.push("read");
      const hasWriteScope = normalizedScopes.includes("write");
      if (hasWriteScope && !normalizedScopes.includes("read")) normalizedScopes.unshift("read");

      // Issuing a write-capable MCP token requires fresh step-up re-authentication!
      if (hasWriteScope && !isReauthFresh(ctx)) {
        return reauthRequiredResponse();
      }

      const tokenId = `mcpt_${randomBase64Url(8)}`;
      const rawToken = `mf_tok_${randomBase64Url(24)}`;
      const tokenPrefix = `${rawToken.slice(0, 14)}…`;
      const tokenHash = await sha256Hex(rawToken);
      const nowJst = getJstDateParts().isoTimestamp;
      const ttlDays = hasWriteScope ? 30 : 90;
      const expiresAtIso = getJstDateParts(ttlDays).isoTimestamp;
      const scopesCsv = normalizedScopes.join(",");

      await env.DB.prepare(
        `INSERT INTO mcp_api_tokens (token_hash, user_id, label, created_at, token_id, token_prefix, scopes, expires_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`
      )
        .bind(tokenHash, ctx.user.id, label, nowJst, tokenId, tokenPrefix, scopesCsv, expiresAtIso)
        .run();

      await writeAuditLog(env.DB, {
        actor: ctx.user.id,
        actorType: "customer",
        action: "mcp_token.issued",
        resourceType: "mcp_token",
        resourceId: tokenId,
        ipAddress: ip,
        detail: { label, scopes: normalizedScopes, expiresAt: expiresAtIso },
      });

      await dispatchSystemSecurityEmail(
        env,
        {
          userId: ctx.user.id,
          emailType: "security_mcp_token_issued",
          toAddress: ctx.user.email,
          subject: "【Mono FIELD】個人用MCPアクセストークン発行のお知らせ",
          textBody: [
            `${ctx.user.name} 様`,
            "",
            "マイページより個人用MCPアクセストークンが新規発行されました。",
            `・トークン名：${label}`,
            `・付与権限（スコープ）：${scopesCsv}（${hasWriteScope ? "読み取り＋書き込み" : "読み取り専用"}）`,
            `・有効期限：${expiresAtIso}`,
            `・発行日時：${nowJst}`,
            "",
            "お心当たりがない場合は、直ちにマイページの「MCP接続トークン」から該当トークンを失効してください。",
          ].join("\n"),
        },
        nowJst
      );

      return jsonResponse(
        { id: tokenId, token: rawToken, prefix: tokenPrefix, label, scopes: normalizedScopes, createdAt: nowJst, expiresAt: expiresAtIso },
        201
      );
    }

    const mcpTokenSingleDel = path.match(/^\/api\/account\/mcp-token\/([a-zA-Z0-9_-]+)$/);
    if (method === "DELETE" && mcpTokenSingleDel) {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const tid = mcpTokenSingleDel[1];
      const res = await env.DB.prepare("DELETE FROM mcp_api_tokens WHERE user_id = ? AND token_id = ?")
        .bind(ctx.user.id, tid)
        .run();
      await writeAuditLog(env.DB, {
        actor: ctx.user.id,
        actorType: "customer",
        action: "mcp_token.revoked",
        resourceType: "mcp_token",
        resourceId: tid,
        ipAddress: ip,
      });
      return jsonResponse({ revoked: Number(res.meta?.changes || 0) > 0, id: tid });
    }

    if (method === "DELETE" && path === "/api/account/mcp-token") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      await env.DB.prepare("DELETE FROM mcp_api_tokens WHERE user_id = ?").bind(ctx.user.id).run();
      await writeAuditLog(env.DB, {
        actor: ctx.user.id,
        actorType: "customer",
        action: "mcp_token.revoked_all",
        resourceType: "user",
        resourceId: ctx.user.id,
        ipAddress: ip,
      });
      return jsonResponse({ revoked: true });
    }

    // Online Privacy / APPI Data Subject Request Portal (Disclosure / Correction / Deletion / Suspension / Auth Help)
    if (method === "POST" && path === "/api/privacy/requests") {
      const rl = await checkRateLimit(env.DB, `privacy_dsr:${ip}`, 10, 600);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "個人情報請求の連続送信が制限されました。時間をおいてお試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const ctx = await getSessionContext(request, env);
      const b = (await request.json().catch(() => ({}))) as {
        requestType?: string;
        requesterName?: string;
        requesterEmail?: string;
        details?: string;
      };
      const validTypes: Record<string, string> = {
        disclosure: "保有個人データの開示請求",
        correction: "個人データの訂正・追加・削除請求",
        deletion: "個人データの消去・アカウント完全削除請求",
        suspension: "利用停止・第三者提供停止請求",
        password_auth_help: "ログイン・パスワード・Google認証セキュリティ案内請求",
      };
      const reqType = (b.requestType || "").trim();
      if (!validTypes[reqType]) {
        return jsonResponse({ error: "請求種別を正しく選択してください。" }, 400);
      }
      const reqEmail = (b.requesterEmail || ctx?.user.email || "").trim().toLowerCase();
      const reqName = (b.requesterName || ctx?.user.name || "").trim();
      const details = (b.details || "").trim();
      if (!reqEmail || !isValidEmail(reqEmail)) {
        return jsonResponse({ error: "ご本人確認・回答送付用の有効なメールアドレスを入力してください。" }, 400);
      }
      if (!reqName || !isValidCustomerName(reqName)) {
        return jsonResponse({ error: "ご請求者氏名を正しく入力してください。" }, 400);
      }
      if (details.length > 1500) {
        return jsonResponse({ error: "請求内容の詳細は1,500文字以内でご入力ください。" }, 400);
      }

      const nowJst = getJstDateParts().isoTimestamp;
      const requestNumber = generateHighEntropyCode("DSR");
      await env.DB.prepare(`
        INSERT INTO privacy_requests (request_number, user_id, request_type, requester_name, requester_email, details, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'received', ?, ?)
      `)
        .bind(requestNumber, ctx?.user.id || null, reqType, reqName.slice(0, 60), reqEmail, details, nowJst, nowJst)
        .run();

      await writeAuditLog(env.DB, {
        actor: ctx?.user.id || ip,
        actorType: "customer",
        action: "privacy.dsr_submitted",
        resourceType: "privacy_request",
        resourceId: requestNumber,
        ipAddress: ip,
        detail: { requestType: reqType },
      });

      const isAuthHelp = reqType === "password_auth_help";
      await dispatchSystemSecurityEmail(
        env,
        {
          userId: ctx?.user.id || null,
          emailType: isAuthHelp ? "security_password_auth_notice" : "security_privacy_dsr",
          toAddress: reqEmail,
          subject: isAuthHelp
            ? `【Mono FIELD】アカウント認証・パスワード保護のご案内（受付番号：${requestNumber}）`
            : `【Mono FIELD】個人情報${validTypes[reqType]} 受付完了のお知らせ（${requestNumber}）`,
          textBody: isAuthHelp
            ? [
                `${reqName} 様`,
                "",
                `Mono FIELDではパスワードを自社サーバーに保存せず、GoogleアカウントのOAuth/OIDC認証（2段階認証・パスキー対応）を採用しております。`,
                `・パスワード変更・再設定・2段階認証設定：https://myaccount.google.com/security`,
                `・Mono FIELDの全端末ログアウト・連携解除：https://mono-field.pages.dev/account?tab=privacy`,
                `・受付番号：${requestNumber} ／ 受付日時：${nowJst}`,
                "",
                "不正アクセスの疑いがある場合は security@monofield.jp または 03-6412-8840（平日10:00〜18:00）へご連絡ください。",
              ].join("\n")
            : [
                `${reqName} 様`,
                "",
                `個人情報保護法に基づく「${validTypes[reqType]}」を受け付けました。`,
                `・受付番号：${requestNumber}`,
                `・請求区分：${validTypes[reqType]}`,
                `・受付日時：${nowJst}`,
                `・対応目安：ご本人確認完了後、原則10営業日以内に回答書面（PDF/JSON）または完了通知をご送付いたします。`,
                `・法定保存データ：商法・電子帳簿保存法に基づく注文会計・領収書記録（7年間保存）を除き、削除・利用停止の対象となります。`,
                "",
                "個人情報保護管理者（取締役COO 佐伯 健一）／ privacy@monofield.jp",
              ].join("\n"),
        },
        nowJst
      );

      return jsonResponse(
        {
          ok: true,
          requestNumber,
          requestType: reqType,
          requestTypeLabel: validTypes[reqType],
          status: "received",
          createdAt: nowJst,
          message: `${validTypes[reqType]}（受付番号：${requestNumber}）を受理し、受付確認メールを送信しました。原則10営業日以内に個人情報保護管理窓口よりご回答いたします。`,
        },
        201
      );
    }

    if (method === "GET" && path === "/api/privacy/requests") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const rows = await env.DB.prepare(
        "SELECT request_number, request_type, status, created_at, updated_at FROM privacy_requests WHERE user_id = ? OR LOWER(requester_email) = ? ORDER BY created_at DESC LIMIT 20"
      )
        .bind(ctx.user.id, ctx.user.email.toLowerCase())
        .all();
      return jsonResponse({ requests: rows.results || [] });
    }

    if (method === "GET" && path === "/api/account/security-emails") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const rows = await env.DB.prepare(
        `SELECT id, email_type, to_address, subject, text_body, delivery_status, delivery_provider, created_at
         FROM system_emails
         WHERE user_id = ? OR LOWER(to_address) = ?
         ORDER BY id DESC LIMIT 20`
      )
        .bind(ctx.user.id, ctx.user.email.toLowerCase())
        .all();
      return jsonResponse({ emails: rows.results || [] });
    }

    // =========================================================================
    // 1. ACCOUNT OVERVIEW, SAVED CHECKOUT INFO (STEP-UP GATED), WISHLIST, HISTORY & POINTS
    // =========================================================================
    if (method === "GET" && path === "/api/account/saved-checkout") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ savedCheckout: null }, 200);
      const wantReveal = url.searchParams.get("reveal") === "1";
      if (wantReveal && !isReauthFresh(ctx)) {
        return reauthRequiredResponse();
      }
      const savedCheckout = await getSavedCheckoutForUser(env, ctx.user.id, { reveal: wantReveal });
      return jsonResponse({
        savedCheckout,
        reauthVerified: isReauthFresh(ctx),
        reauthExpiresAt: getReauthExpiresAtIso(ctx.reauthVerifiedAt),
      });
    }

    if (method === "PUT" && path === "/api/account/saved-checkout") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) {
        return jsonResponse({ error: "保存設定を更新するにはGoogleアカウントでログインしてください。" }, 401);
      }
      // Step-up re-authentication REQUIRED to modify saved personal / payment profile!
      if (!isReauthFresh(ctx)) {
        return reauthRequiredResponse();
      }
      const user = ctx.user;
      const b = (await request.json()) as Partial<{
        customerName: string;
        customerKana: string;
        customerEmail: string;
        customerPhone: string;
        postalCode: string;
        prefecture: string;
        addressLine1: string;
        addressLine2: string;
        deliveryTime: string;
        paymentMethod: string;
        paymentToken: string;
        cardNumber: string;
        cardName: string;
        cardExp: string;
        cardCsc: string;
        cardInstallments: string;
        paypayPhone: string;
        konbiniStore: string;
      }>;

      const prev = await env.DB.prepare("SELECT * FROM user_saved_checkout WHERE user_id = ?")
        .bind(user.id)
        .first<SavedCheckoutRow>();

      let nextPaymentToken = prev?.payment_token || "";
      let nextCardBrand = prev?.card_brand || "";
      let nextCardLast4 = prev?.card_last4 || "";
      let nextCardName = b.cardName !== undefined ? b.cardName.trim().slice(0, 80) : prev?.card_name || "";
      let nextCardExp = b.cardExp !== undefined ? b.cardExp.trim().slice(0, 10) : prev?.card_exp || "";

      // Resolve vault paymentToken (NEVER store raw PAN or CVV in user_saved_checkout!)
      if (b.paymentToken !== undefined) {
        const cleanTok = b.paymentToken.trim();
        if (!cleanTok) {
          nextPaymentToken = "";
          nextCardBrand = "";
          nextCardLast4 = "";
          nextCardName = "";
          nextCardExp = "";
        } else {
          const tokRow = await env.DB.prepare(
            "SELECT token, user_id, brand, last4, exp_month, exp_year, holder_name, expires_at FROM payment_tokens WHERE token = ?"
          )
            .bind(cleanTok)
            .first<{
              token: string;
              user_id: string | null;
              brand: string;
              last4: string;
              exp_month: number;
              exp_year: number;
              holder_name: string;
              expires_at: number;
            }>();
          if (!tokRow || tokRow.expires_at <= Date.now() || (tokRow.user_id && tokRow.user_id !== user.id)) {
            return jsonResponse({ error: "指定された決済トークンは無効または期限切れです。カード情報を再入力してください。" }, 400);
          }
          nextPaymentToken = tokRow.token;
          nextCardBrand = tokRow.brand;
          nextCardLast4 = tokRow.last4;
          nextCardName = tokRow.holder_name || nextCardName;
          nextCardExp = `${String(tokRow.exp_month).padStart(2, "0")}/${String(tokRow.exp_year).slice(-2)}`;
        }
      } else if (b.cardNumber && b.cardNumber.replace(/\D/g, "").length >= 14) {
        return jsonResponse(
          {
            error: "カード番号は直接保存できません。先に /api/payments/tokenize で決済トークンを発行してから登録してください。",
            code: "TOKENIZATION_REQUIRED",
          },
          400
        );
      }

      const nowJst = getJstDateParts().isoTimestamp;

      await env.DB.prepare(`
        INSERT INTO user_saved_checkout (
          user_id, customer_name, customer_kana, customer_email, customer_phone,
          postal_code, prefecture, address_line1, address_line2, delivery_time,
          payment_method, payment_token, card_brand, card_last4, card_number, card_name, card_exp, card_csc, card_installments,
          paypay_phone, konbini_store, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, '', ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          customer_name = excluded.customer_name,
          customer_kana = excluded.customer_kana,
          customer_email = excluded.customer_email,
          customer_phone = excluded.customer_phone,
          postal_code = excluded.postal_code,
          prefecture = excluded.prefecture,
          address_line1 = excluded.address_line1,
          address_line2 = excluded.address_line2,
          delivery_time = excluded.delivery_time,
          payment_method = excluded.payment_method,
          payment_token = excluded.payment_token,
          card_brand = excluded.card_brand,
          card_last4 = excluded.card_last4,
          card_number = '',
          card_name = excluded.card_name,
          card_exp = excluded.card_exp,
          card_csc = '',
          card_installments = excluded.card_installments,
          paypay_phone = excluded.paypay_phone,
          konbini_store = excluded.konbini_store,
          updated_at = excluded.updated_at
      `)
        .bind(
          user.id,
          (b.customerName !== undefined ? b.customerName : prev?.customer_name || "").trim().slice(0, 80),
          (b.customerKana !== undefined ? b.customerKana : prev?.customer_kana || "").trim().slice(0, 80),
          (b.customerEmail !== undefined ? b.customerEmail : prev?.customer_email || user.email)
            .trim()
            .toLowerCase()
            .slice(0, 120),
          (b.customerPhone !== undefined ? b.customerPhone : prev?.customer_phone || "").trim().slice(0, 30),
          (b.postalCode !== undefined ? b.postalCode : prev?.postal_code || "").trim().slice(0, 16),
          (b.prefecture !== undefined ? b.prefecture : prev?.prefecture || "東京都").trim().slice(0, 20),
          (b.addressLine1 !== undefined ? b.addressLine1 : prev?.address_line1 || "").trim().slice(0, 160),
          (b.addressLine2 !== undefined ? b.addressLine2 : prev?.address_line2 || "").trim().slice(0, 160),
          (b.deliveryTime !== undefined ? b.deliveryTime : prev?.delivery_time || "指定なし（最短お届け）")
            .trim()
            .slice(0, 60),
          (b.paymentMethod !== undefined ? b.paymentMethod : prev?.payment_method || "credit_card")
            .trim()
            .slice(0, 30),
          nextPaymentToken,
          nextCardBrand,
          nextCardLast4,
          nextCardName,
          nextCardExp,
          (b.cardInstallments !== undefined ? b.cardInstallments : prev?.card_installments || "一括払い")
            .trim()
            .slice(0, 30),
          (b.paypayPhone !== undefined ? b.paypayPhone : prev?.paypay_phone || "").trim().slice(0, 30),
          (b.konbiniStore !== undefined ? b.konbiniStore : prev?.konbini_store || "セブン-イレブン")
            .trim()
            .slice(0, 40),
          nowJst
        )
        .run();

      await writeAuditLog(env.DB, {
        actor: user.id,
        actorType: "customer",
        action: "account.saved_checkout_updated",
        resourceType: "user_saved_checkout",
        resourceId: user.id,
        ipAddress: ip,
        detail: { hasPaymentToken: Boolean(nextPaymentToken), cardBrand: nextCardBrand, cardLast4: nextCardLast4 },
      });

      const savedCheckout = await getSavedCheckoutForUser(env, user.id, { reveal: true });
      return jsonResponse({ savedCheckout, message: "お届け先・トークン化決済情報を安全に保存しました。" });
    }

    if (method === "DELETE" && path === "/api/account/saved-checkout") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      if (!isReauthFresh(ctx)) return reauthRequiredResponse();
      const user = ctx.user;
      const scope = (url.searchParams.get("scope") || "all").toLowerCase();
      if (scope === "payment") {
        await env.DB.prepare("DELETE FROM payment_tokens WHERE user_id = ? AND token_type = 'vault'").bind(user.id).run();
        await env.DB.prepare(
          `UPDATE user_saved_checkout
           SET payment_token = '', card_brand = '', card_last4 = '', card_number = '', card_name = '', card_exp = '', card_csc = '',
               card_installments = '一括払い', paypay_phone = '', konbini_store = '', updated_at = ?
           WHERE user_id = ?`
        )
          .bind(getJstDateParts().isoTimestamp, user.id)
          .run();
        const savedCheckout = await getSavedCheckoutForUser(env, user.id, { reveal: true });
        return jsonResponse({ deleted: true, scope: "payment", savedCheckout });
      }
      if (scope === "address") {
        await env.DB.prepare(
          `UPDATE user_saved_checkout
           SET customer_name = '', customer_kana = '', customer_phone = '', postal_code = '',
               prefecture = '東京都', address_line1 = '', address_line2 = '', updated_at = ?
           WHERE user_id = ?`
        )
          .bind(getJstDateParts().isoTimestamp, user.id)
          .run();
        const savedCheckout = await getSavedCheckoutForUser(env, user.id, { reveal: true });
        return jsonResponse({ deleted: true, scope: "address", savedCheckout });
      }
      await env.DB.prepare("DELETE FROM payment_tokens WHERE user_id = ? AND token_type = 'vault'").bind(user.id).run();
      await env.DB.prepare("DELETE FROM user_saved_checkout WHERE user_id = ?").bind(user.id).run();
      return jsonResponse({ deleted: true, scope: "all", savedCheckout: null });
    }

    if (method === "GET" && path === "/api/account/overview") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) {
        return jsonResponse({ error: "Googleアカウントでのログインが必要です。" }, 401);
      }
      const user = ctx.user;
      const reauthVerified = isReauthFresh(ctx);
      const syncedPoints = await reconcileUserPoints(env, user);

      const [ordersRes, wishlistRes, historyRes, pointTxRes, savedCheckout, subRow, prefRow, addrRes] = await Promise.all([
        env.DB.prepare(
          "SELECT * FROM orders WHERE COALESCE(is_test, 0) = 0 AND (user_id = ? OR LOWER(customer_email) = ?) ORDER BY created_at DESC LIMIT 50"
        )
          .bind(user.id, user.email.toLowerCase())
          .all<OrderRow>(),
        env.DB.prepare(`
          SELECT p.*, COUNT(r.id) AS review_count, COALESCE(AVG(r.rating), 0) AS avg_rating, w.created_at AS wishlisted_at
          FROM wishlist w
          INNER JOIN products p ON p.id = w.product_id
          LEFT JOIN reviews r ON r.product_id = p.id AND COALESCE(r.is_test, 0) = 0
          WHERE w.user_id = ?
          GROUP BY p.id
          ORDER BY w.created_at DESC
        `)
          .bind(user.id)
          .all<ProductRow & { wishlisted_at: string }>(),
        env.DB.prepare(`
          SELECT p.*, COUNT(r.id) AS review_count, COALESCE(AVG(r.rating), 0) AS avg_rating, h.viewed_at
          FROM browsing_history h
          INNER JOIN products p ON p.id = h.product_id
          LEFT JOIN reviews r ON r.product_id = p.id AND COALESCE(r.is_test, 0) = 0
          WHERE h.user_id = ?
          GROUP BY p.id
          ORDER BY h.viewed_at DESC
          LIMIT 24
        `)
          .bind(user.id)
          .all<ProductRow & { viewed_at: string }>(),
        env.DB.prepare(
          "SELECT id, order_number, points_delta, reason, created_at FROM point_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 60"
        )
          .bind(user.id)
          .all<{ id: number; order_number: string | null; points_delta: number; reason: string; created_at: string }>(),
        getSavedCheckoutForUser(env, user.id, { reveal: reauthVerified }),
        env.DB.prepare("SELECT 1 AS ok FROM newsletter_subscribers WHERE LOWER(email) = ?")
          .bind(user.email.toLowerCase())
          .first<{ ok: number }>(),
        env.DB.prepare("SELECT email_notifications, browsing_history_enabled FROM users WHERE id = ?")
          .bind(user.id)
          .first<{ email_notifications?: number; browsing_history_enabled?: number }>()
          .catch(() => null),
        env.DB.prepare("SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, updated_at DESC")
          .bind(user.id)
          .all<{
            id: string;
            label: string;
            customer_name: string;
            customer_kana: string;
            customer_phone: string;
            postal_code: string;
            prefecture: string;
            address_line1: string;
            address_line2: string;
            is_default: number;
            updated_at: string;
          }>()
          .catch(() => ({ results: [] })),
      ]);

      const firstCouponEligible = await isFirstOrderCouponEligible(env, user);
      const orderRows = ordersRes.results || [];
      const enrichedOrders = await enrichOrders(env.DB, orderRows);

      return jsonResponse({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          picture: user.picture,
          points: syncedPoints,
          firstCouponUsed: user.first_coupon_used === 1 || !firstCouponEligible,
          firstCouponEligible,
          newsletterSubscribed: Boolean(subRow?.ok),
          preferences: {
            emailNotifications: (prefRow?.email_notifications ?? 1) === 1,
            browsingHistoryEnabled: (prefRow?.browsing_history_enabled ?? 1) === 1,
          },
        },
        session: {
          expiresAt: ctx.sessionExpiresAt,
          reauthVerified,
          reauthExpiresAt: getReauthExpiresAtIso(ctx.reauthVerifiedAt),
        },
        orders: enrichedOrders,
        wishlist: (wishlistRes.results || []).map((row) => ({
          ...formatProduct(row),
          wishlistedAt: row.wishlisted_at,
        })),
        browsingHistory: (historyRes.results || []).map((row) => ({
          ...formatProduct(row),
          viewedAt: row.viewed_at,
        })),
        pointTransactions: (pointTxRes.results || []).map((tx) => ({
          id: tx.id,
          orderNumber: tx.order_number,
          pointsDelta: tx.points_delta,
          reason: tx.reason,
          createdAt: tx.created_at,
        })),
        savedCheckout,
        addresses: (addrRes.results || []).map((a) => ({
          id: a.id,
          label: a.label,
          customerName: reauthVerified ? a.customer_name : maskPiiName(a.customer_name),
          customerKana: reauthVerified ? a.customer_kana : a.customer_kana ? "***" : "",
          customerPhone: reauthVerified ? a.customer_phone : maskPiiPhone(a.customer_phone),
          postalCode: reauthVerified ? a.postal_code : maskPiiPostal(a.postal_code),
          prefecture: a.prefecture,
          addressLine1: reauthVerified ? a.address_line1 : `${a.address_line1.slice(0, 3)}***`,
          addressLine2: reauthVerified ? a.address_line2 : a.address_line2 ? "***" : "",
          isDefault: a.is_default === 1,
          updatedAt: a.updated_at,
          locked: !reauthVerified,
        })),
      });
    }

    if (method === "PUT" && path === "/api/account/preferences") {
      const user = await getSessionUser(request, env);
      if (!user) return jsonResponse({ error: "ログインが必要です。" }, 401);
      const b = (await request.json()) as { emailNotifications?: boolean; browsingHistoryEnabled?: boolean };
      const emailNotif = b.emailNotifications === false ? 0 : 1;
      const histEnabled = b.browsingHistoryEnabled === false ? 0 : 1;
      await env.DB.prepare(
        "UPDATE users SET email_notifications = ?, browsing_history_enabled = ? WHERE id = ?"
      )
        .bind(emailNotif, histEnabled, user.id)
        .run();
      return jsonResponse({
        preferences: {
          emailNotifications: emailNotif === 1,
          browsingHistoryEnabled: histEnabled === 1,
        },
        message: "通知・履歴設定を更新しました。",
      });
    }

    if (method === "POST" && path === "/api/account/addresses") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      if (!isReauthFresh(ctx)) return reauthRequiredResponse();
      const user = ctx.user;
      const b = (await request.json()) as {
        label?: string;
        customerName?: string;
        customerKana?: string;
        customerPhone?: string;
        postalCode?: string;
        prefecture?: string;
        addressLine1?: string;
        addressLine2?: string;
        isDefault?: boolean;
      };
      if (!b.customerName?.trim() || !b.postalCode?.trim() || !b.prefecture?.trim() || !b.addressLine1?.trim()) {
        return jsonResponse({ error: "お届け先氏名・郵便番号・都道府県・市区町村番地は必須です。" }, 400);
      }
      if (!isValidPostalCode(b.postalCode)) {
        return jsonResponse({ error: "郵便番号は7桁（例：150-0002）で入力してください。" }, 400);
      }
      if (!VALID_PREFECTURES.has(b.prefecture.trim())) {
        return jsonResponse({ error: "都道府県を正しく選択してください。" }, 400);
      }
      if (b.customerPhone && !isValidJapanesePhone(b.customerPhone)) {
        return jsonResponse({ error: "電話番号の形式が正しくありません。" }, 400);
      }
      const nowJst = getJstDateParts().isoTimestamp;
      const addrId = `addr_${randomBase64Url(8)}`;
      if (b.isDefault) {
        await env.DB.prepare("UPDATE user_addresses SET is_default = 0 WHERE user_id = ?").bind(user.id).run();
      }
      await env.DB.prepare(
        `INSERT INTO user_addresses (id, user_id, label, customer_name, customer_kana, customer_phone, postal_code, prefecture, address_line1, address_line2, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          addrId,
          user.id,
          (b.label || "自宅").trim().slice(0, 30),
          b.customerName.trim().slice(0, 60),
          (b.customerKana || "").trim().slice(0, 60),
          (b.customerPhone || "").trim().slice(0, 20),
          normalizePostalCode(b.postalCode),
          b.prefecture.trim(),
          b.addressLine1.trim().slice(0, 140),
          (b.addressLine2 || "").trim().slice(0, 140),
          b.isDefault ? 1 : 0,
          nowJst,
          nowJst
        )
        .run();
      return jsonResponse({ ok: true, id: addrId, message: "お届け先住所を追加しました。" }, 201);
    }

    const addrDelMatch = path.match(/^\/api\/account\/addresses\/([a-zA-Z0-9_-]+)$/);
    if (method === "DELETE" && addrDelMatch) {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      if (!isReauthFresh(ctx)) return reauthRequiredResponse();
      await env.DB.prepare("DELETE FROM user_addresses WHERE id = ? AND user_id = ?")
        .bind(addrDelMatch[1], ctx.user.id)
        .run();
      return jsonResponse({ deleted: true });
    }

    if (method === "GET" && path === "/api/account/export") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      if (!isReauthFresh(ctx)) return reauthRequiredResponse();
      const user = ctx.user;
      const [ordersRes, wlRes, histRes, ptRes, savedCheckout, addrRes] = await Promise.all([
        env.DB.prepare("SELECT * FROM orders WHERE COALESCE(is_test, 0) = 0 AND (user_id = ? OR LOWER(customer_email) = ?) ORDER BY created_at DESC")
          .bind(user.id, user.email.toLowerCase())
          .all<OrderRow>(),
        env.DB.prepare("SELECT product_id, created_at FROM wishlist WHERE user_id = ?").bind(user.id).all(),
        env.DB.prepare("SELECT product_id, viewed_at FROM browsing_history WHERE user_id = ?").bind(user.id).all(),
        env.DB.prepare("SELECT order_number, points_delta, reason, created_at FROM point_transactions WHERE user_id = ?").bind(user.id).all(),
        getSavedCheckoutForUser(env, user.id, { reveal: true }),
        env.DB.prepare("SELECT id, label, customer_name, postal_code, prefecture, address_line1, address_line2, updated_at FROM user_addresses WHERE user_id = ?").bind(user.id).all(),
      ]);
      await writeAuditLog(env.DB, {
        actor: user.id,
        actorType: "customer",
        action: "account.data_exported",
        resourceType: "user",
        resourceId: user.id,
        ipAddress: ip,
      });
      return jsonResponse({
        exportedAt: getJstDateParts().isoTimestamp,
        retentionNotice: "商法・電子帳簿保存法に基づき注文会計記録は7年間保存されます。決済カード番号・CVVは当社サーバーに一切保存しておりません。",
        account: { id: user.id, email: user.email, name: user.name, points: user.points, createdAt: user.created_at },
        savedCheckout,
        addresses: addrRes.results || [],
        wishlist: wlRes.results || [],
        browsingHistory: histRes.results || [],
        pointTransactions: ptRes.results || [],
        orders: (ordersRes.results || []).map(formatOrder),
      });
    }

    if (method === "DELETE" && path === "/api/account") {
      const ctx = await getSessionContext(request, env);
      if (!ctx) return jsonResponse({ error: "ログインが必要です。" }, 401);
      if (!isReauthFresh(ctx)) return reauthRequiredResponse();
      const user = ctx.user;
      const body = (await request.json().catch(() => ({}))) as { confirm?: boolean };
      if (body.confirm !== true) {
        return jsonResponse({ error: "退会・Google連携解除の実行には確認フラグ（confirm: true）が必要です。" }, 400);
      }
      const nowJst = getJstDateParts().isoTimestamp;
      await Promise.all([
        env.DB.prepare("DELETE FROM user_saved_checkout WHERE user_id = ?").bind(user.id).run(),
        env.DB.prepare("DELETE FROM payment_tokens WHERE user_id = ?").bind(user.id).run().catch(() => {}),
        env.DB.prepare("DELETE FROM user_addresses WHERE user_id = ?").bind(user.id).run().catch(() => {}),
        env.DB.prepare("DELETE FROM wishlist WHERE user_id = ?").bind(user.id).run(),
        env.DB.prepare("DELETE FROM browsing_history WHERE user_id = ?").bind(user.id).run(),
        env.DB.prepare("DELETE FROM mcp_api_tokens WHERE user_id = ?").bind(user.id).run(),
        env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id).run(),
        env.DB.prepare("DELETE FROM newsletter_subscribers WHERE LOWER(email) = ?").bind(user.email.toLowerCase()).run(),
        env.DB.prepare("UPDATE users SET deleted_at = ?, name = '退会済みユーザー', picture = NULL, points = 0 WHERE id = ?")
          .bind(nowJst, user.id)
          .run(),
      ]);
      await writeAuditLog(env.DB, {
        actor: user.id,
        actorType: "customer",
        action: "account.deleted",
        resourceType: "user",
        resourceId: user.id,
        ipAddress: ip,
      });
      await dispatchSystemSecurityEmail(
        env,
        {
          userId: null,
          emailType: "security_account_deleted",
          toAddress: user.email,
          subject: "【Mono FIELD】退会およびGoogleアカウント連携解除完了のお知らせ",
          textBody: [
            "Mono FIELDの会員退会およびGoogleアカウント連携解除手続きを完了いたしました。",
            `・完了日時：${nowJst}`,
            "・削除済みデータ：保存済み住所・決済トークン・欲しいものリスト・閲覧履歴・MCPトークン・全ログインセッション・メルマガ登録",
            "・法定保存データ：商法・電子帳簿保存法に基づく過去の注文・領収書記録（7年間保存後自動削除）",
            "",
            "これまでMono FIELDをご利用いただき誠にありがとうございました。",
          ].join("\n"),
        },
        nowJst
      );
      return jsonResponse(
        { deleted: true, message: "退会およびGoogleアカウント連携の解除を完了しました（法令保存対象の注文会計記録を除く全データを削除済み）。" },
        200,
        {
          "Set-Cookie": buildCookie(SESSION_COOKIE_NAME, "", url, 0),
          "Clear-Site-Data": '"cookies"',
        }
      );
    }

    if (method === "POST" && path === "/api/account/wishlist/toggle") {
      const user = await getSessionUser(request, env);
      if (!user) {
        return jsonResponse({ error: "欲しいものリストをGoogleアカウントへ保存するにはログインが必要です。" }, 401);
      }
      const body = (await request.json()) as { productId?: string };
      const rawId = (body.productId || "").trim();
      if (!rawId) return jsonResponse({ error: "商品IDが指定されていません。" }, 400);

      const resolvedProd = await env.DB.prepare("SELECT id FROM products WHERE id = ? OR slug = ?")
        .bind(rawId, rawId)
        .first<{ id: string }>();
      const productId = resolvedProd?.id || rawId;

      const existing = await env.DB.prepare(
        "SELECT 1 as ok FROM wishlist WHERE user_id = ? AND product_id = ?"
      )
        .bind(user.id, productId)
        .first<{ ok: number }>();

      let wishlisted = false;
      if (existing) {
        await env.DB.prepare("DELETE FROM wishlist WHERE user_id = ? AND product_id = ?")
          .bind(user.id, productId)
          .run();
        wishlisted = false;
      } else {
        await env.DB.prepare(
          "INSERT OR REPLACE INTO wishlist (user_id, product_id, created_at) VALUES (?, ?, ?)"
        )
          .bind(user.id, productId, getJstDateParts().isoTimestamp)
          .run();
        wishlisted = true;
      }

      const wl = await env.DB.prepare("SELECT product_id FROM wishlist WHERE user_id = ?")
        .bind(user.id)
        .all<{ product_id: string }>();

      return jsonResponse({
        productId,
        wishlisted,
        wishlistIds: (wl.results || []).map((r) => r.product_id),
      });
    }

    if (method === "POST" && path === "/api/account/history") {
      const user = await getSessionUser(request, env);
      if (!user) {
        return jsonResponse({ recorded: false }, 200);
      }
      const pref = await env.DB.prepare("SELECT browsing_history_enabled FROM users WHERE id = ?")
        .bind(user.id)
        .first<{ browsing_history_enabled?: number }>()
        .catch(() => null);
      if (pref && pref.browsing_history_enabled === 0) {
        return jsonResponse({ recorded: false, reason: "disabled" }, 200);
      }
      const body = (await request.json()) as { productId?: string };
      const rawId = (body.productId || "").trim();
      if (!rawId) return jsonResponse({ error: "商品IDが指定されていません。" }, 400);

      const resolvedProd = await env.DB.prepare("SELECT id FROM products WHERE id = ? OR slug = ?")
        .bind(rawId, rawId)
        .first<{ id: string }>();
      if (!resolvedProd) return jsonResponse({ recorded: false }, 200);

      await env.DB.prepare(`
        INSERT INTO browsing_history (user_id, product_id, viewed_at)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id, product_id) DO UPDATE SET viewed_at = excluded.viewed_at
      `)
        .bind(user.id, resolvedProd.id, getJstDateParts().isoTimestamp)
        .run();

      return jsonResponse({ recorded: true });
    }

    const histDelSingleMatch = path.match(/^\/api\/account\/history\/([a-z0-9-]+)$/i);
    if (method === "DELETE" && histDelSingleMatch) {
      const user = await getSessionUser(request, env);
      if (!user) return jsonResponse({ error: "ログインが必要です。" }, 401);
      await env.DB.prepare("DELETE FROM browsing_history WHERE user_id = ? AND product_id = ?")
        .bind(user.id, histDelSingleMatch[1])
        .run();
      return jsonResponse({ deleted: true, productId: histDelSingleMatch[1] });
    }

    if (method === "DELETE" && path === "/api/account/history") {
      const user = await getSessionUser(request, env);
      if (!user) return jsonResponse({ error: "ログインが必要です。" }, 401);
      await env.DB.prepare("DELETE FROM browsing_history WHERE user_id = ?").bind(user.id).run();
      return jsonResponse({ cleared: true });
    }

    // =========================================================================
    // 2. HEALTH CHECK, CATALOG & LIVE SALES RANKINGS
    // =========================================================================
    if (method === "GET" && path === "/api/health") {
      const row = await env.DB.prepare("SELECT COUNT(*) as productCount FROM products").first<{ productCount: number }>();
      const rev = await env.DB.prepare("SELECT COUNT(*) as reviewCount FROM reviews WHERE COALESCE(is_test, 0) = 0").first<{ reviewCount: number }>();
      return jsonResponse({
        status: "ok",
        service: "mono-field",
        products: row?.productCount ?? 0,
        reviews: rev?.reviewCount ?? 0,
        freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
        pointsYenPerPoint: POINTS_YEN_PER_POINT,
        firebaseAuthEnabled: true,
        savedCheckoutEnabled: true,
        commercialOpsEnabled: true,
        timestamp: getJstDateParts().isoTimestamp,
      });
    }

    if (method === "GET" && path === "/api/products") {
      const result = await env.DB.prepare(`
        SELECT
          p.*,
          COUNT(r.id) AS review_count,
          COALESCE(AVG(r.rating), 0) AS avg_rating
        FROM products p
        LEFT JOIN reviews r ON r.product_id = p.id AND COALESCE(r.is_test, 0) = 0
        GROUP BY p.id
        ORDER BY p.sort_order ASC
      `).all<ProductRow>();

      return jsonResponse({
        products: (result.results || []).map(formatProduct),
      });
    }

    if (method === "GET" && path === "/api/rankings") {
      const result = await env.DB.prepare(`
        SELECT
          p.*,
          COUNT(r.id) AS review_count,
          COALESCE(AVG(r.rating), 0) AS avg_rating
        FROM products p
        LEFT JOIN reviews r ON r.product_id = p.id AND COALESCE(r.is_test, 0) = 0
        GROUP BY p.id
        ORDER BY p.sales_count DESC, avg_rating DESC, p.sort_order ASC
      `).all<ProductRow>();

      const formatted = (result.results || []).map(formatProduct);
      const byCategory: Record<string, ReturnType<typeof formatProduct>[]> = {};
      for (const item of formatted) {
        if (!byCategory[item.category]) byCategory[item.category] = [];
        byCategory[item.category].push(item);
      }

      return jsonResponse({
        overall: formatted,
        byCategory,
        updatedAt: getJstDateParts().isoTimestamp,
      });
    }

    const productMatch = path.match(/^\/api\/products\/([a-z0-9-]+)$/i);
    if (method === "GET" && productMatch) {
      const idOrSlug = productMatch[1].toLowerCase();
      const productRow = await env.DB.prepare(`
        SELECT
          p.*,
          COUNT(r.id) AS review_count,
          COALESCE(AVG(r.rating), 0) AS avg_rating
        FROM products p
        LEFT JOIN reviews r ON r.product_id = p.id AND COALESCE(r.is_test, 0) = 0
        WHERE LOWER(p.id) = ? OR LOWER(p.slug) = ?
        GROUP BY p.id
      `)
        .bind(idOrSlug, idOrSlug)
        .first<ProductRow>();

      if (!productRow) {
        return jsonResponse({ error: "指定された商品が見つかりませんでした。" }, 404);
      }

      const reviewsRes = await env.DB.prepare(`
        SELECT id, product_id, author_name, author_meta, variant_purchased, rating, title, body, verified_purchase, helpful_count, created_at
        FROM reviews
        WHERE product_id = ? AND COALESCE(is_test, 0) = 0
        ORDER BY created_at DESC, id DESC
      `)
        .bind(productRow.id)
        .all<ReviewRow>();

      const reviews = reviewsRes.results || [];
      const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      for (const r of reviews) {
        if (distribution[r.rating] !== undefined) distribution[r.rating] += 1;
      }

      return jsonResponse({
        product: formatProduct(productRow),
        distribution,
        reviews: reviews.map((r) => ({
          id: r.id,
          productId: r.product_id,
          authorName: r.author_name,
          authorMeta: r.author_meta,
          variantPurchased: r.variant_purchased,
          rating: r.rating,
          title: r.title,
          body: r.body,
          verifiedPurchase: r.verified_purchase === 1,
          helpfulCount: r.helpful_count,
          createdAt: r.created_at,
        })),
      });
    }

    const postReviewMatch = path.match(/^\/api\/products\/([a-z0-9-]+)\/reviews$/i);
    if (method === "POST" && postReviewMatch) {
      const idOrSlug = postReviewMatch[1].toLowerCase();
      const exists = await env.DB.prepare(
        "SELECT id, variants_json FROM products WHERE LOWER(id) = ? OR LOWER(slug) = ? OR LOWER(sku) = ?"
      )
        .bind(idOrSlug, idOrSlug, idOrSlug)
        .first<{ id: string; variants_json: string }>();
      if (!exists) return jsonResponse({ error: "対象の商品が見つかりません。" }, 404);

      const body = (await request.json()) as {
        authorName?: unknown;
        authorMeta?: unknown;
        variantPurchased?: unknown;
        rating?: unknown;
        title?: unknown;
        body?: unknown;
        orderEmail?: unknown;
      };

      const authorName = typeof body.authorName === "string" ? body.authorName.trim() : "";
      const authorMeta = typeof body.authorMeta === "string" ? body.authorMeta.trim() : "";
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const reviewBody = typeof body.body === "string" ? body.body.trim() : "";

      // Reject string/boolean/float rating strictly
      if (typeof body.rating !== "number" || !Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
        return jsonResponse({ error: "評価は1〜5の整数値で指定してください。" }, 400);
      }
      const rating = body.rating;

      if (!authorName || !title || !reviewBody) {
        return jsonResponse({ error: "ニックネーム・評価（1〜5）・タイトル・本文をすべて入力してください。" }, 400);
      }
      if (authorName.length > 32) {
        return jsonResponse({ error: "ニックネームは32文字以内で入力してください。" }, 400);
      }
      if (isOfficialImpersonation(authorName, authorMeta)) {
        return jsonResponse({ error: "運営・公式・購入確認済みを装うニックネームや属性は使用できません。" }, 400);
      }
      if (title.length > 80) {
        return jsonResponse({ error: "レビュータイトルは80文字以内で入力してください。" }, 400);
      }
      if (reviewBody.length < 5 || reviewBody.length > 1000) {
        return jsonResponse({ error: "レビュー本文は5文字以上1,000文字以内で入力してください。" }, 400);
      }
      const piiViolation = detectReviewProhibitedContent(`${title} ${reviewBody}`);
      if (piiViolation) {
        return jsonResponse({ error: piiViolation }, 400);
      }

      const rl = await checkRateLimit(env.DB, `review:${ip}`, 15, 600);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "短時間に多くのレビュー投稿が検出されました。しばらく時間をおいてお試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const user = await getSessionUser(request, env);
      const actorKey = user ? `u:${user.id}` : `ip:${await sha256Hex(ip)}`;
      const contentFp = await sha256Hex(`rev:${exists.id}:${title.toLowerCase()}:${reviewBody.toLowerCase()}`);
      const dedup = await checkDuplicateAndCooldown(env.DB, "review", actorKey, contentFp, 10, 600);
      if (!dedup.ok) {
        return jsonResponse({ error: dedup.reason || "重複または連続投稿が制限されました。" }, 429);
      }

      const isTest = isAuthorizedTestRequest(request, env) ? 1 : 0;

      // Check ACTUAL production purchase history before marking verified_purchase = 1
      let verifiedPurchase = 0;
      let matchedOrderVariant = "";
      const buyerEmail = (
        user?.email || (typeof body.orderEmail === "string" ? body.orderEmail.trim().toLowerCase() : "")
      ).toLowerCase();
      if (user || (buyerEmail && isValidEmail(buyerEmail))) {
        const bought = await env.DB.prepare(
          `SELECT items_json FROM orders
           WHERE COALESCE(is_test, 0) = 0
             AND status IN ('paid', 'preparing', 'shipped', 'delivered')
             AND (user_id = ? OR LOWER(customer_email) = ?)
           ORDER BY created_at DESC LIMIT 30`
        )
          .bind(user?.id || "__none__", buyerEmail || "__none__")
          .all<{ items_json: string }>();
        for (const row of bought.results || []) {
          try {
            const items = JSON.parse(row.items_json) as Array<{ productId?: string; variantLabel?: string }>;
            const found = items.find((i) => i.productId === exists.id);
            if (found) {
              verifiedPurchase = 1;
              matchedOrderVariant = found.variantLabel || "";
              break;
            }
          } catch {
            // ignore malformed
          }
        }
      }

      const reqVar = typeof body.variantPurchased === "string" ? body.variantPurchased.trim() : "";
      const variants = JSON.parse(exists.variants_json || "[]") as Array<{ code: string; label: string }>;
      let variantPurchased = "";
      if (reqVar) {
        const matched = variants.find(
          (v) => v.label.toLowerCase() === reqVar.toLowerCase() || v.code.toLowerCase() === reqVar.toLowerCase()
        );
        variantPurchased = (matched ? matched.label : reqVar).slice(0, 60);
      } else if (verifiedPurchase === 1 && matchedOrderVariant) {
        variantPurchased = matchedOrderVariant.slice(0, 60);
      }

      const nowJst = getJstDateParts().isoTimestamp;
      const insertRes = await env.DB.prepare(`
        INSERT INTO reviews (product_id, author_name, author_meta, variant_purchased, rating, title, body, verified_purchase, helpful_count, created_at, user_id, is_test)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      `)
        .bind(
          exists.id,
          authorName,
          authorMeta.slice(0, 32),
          variantPurchased,
          rating,
          title,
          reviewBody,
          verifiedPurchase,
          nowJst,
          user?.id || null,
          isTest
        )
        .run();

      const insertedId = insertRes.meta?.last_row_id ?? 0;
      return jsonResponse(
        {
          review: {
            id: insertedId,
            productId: exists.id,
            authorName,
            authorMeta: authorMeta.slice(0, 32),
            variantPurchased,
            rating,
            title,
            body: reviewBody,
            verifiedPurchase: verifiedPurchase === 1,
            helpfulCount: 0,
            createdAt: nowJst,
            isOwn: Boolean(user),
          },
        },
        201
      );
    }

    const reviewManageMatch = path.match(/^\/api\/reviews\/(\d+)$/);
    if ((method === "PUT" || method === "DELETE") && reviewManageMatch) {
      const user = await getSessionUser(request, env);
      if (!user) return jsonResponse({ error: "レビューの編集・削除にはログインが必要です。" }, 401);
      const reviewId = Number(reviewManageMatch[1]);
      const rev = await env.DB.prepare("SELECT id, user_id FROM reviews WHERE id = ?")
        .bind(reviewId)
        .first<{ id: number; user_id: string | null }>();
      if (!rev) return jsonResponse({ error: "レビューが見つかりません。" }, 404);
      if (rev.user_id !== user.id) return jsonResponse({ error: "ご自身が投稿したレビューのみ編集・削除できます。" }, 403);

      if (method === "DELETE") {
        await env.DB.prepare("DELETE FROM reviews WHERE id = ?").bind(reviewId).run();
        return jsonResponse({ deleted: true, id: reviewId });
      }
      const b = (await request.json()) as { title?: unknown; body?: unknown; rating?: unknown };
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const bodyText = typeof b.body === "string" ? b.body.trim() : "";
      if (!title || title.length > 80 || bodyText.length < 5 || bodyText.length > 1000) {
        return jsonResponse({ error: "タイトル（80文字以内）と本文（5〜1,000文字）を正しく入力してください。" }, 400);
      }
      if (typeof b.rating !== "number" || !Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5) {
        return jsonResponse({ error: "評価は1〜5の整数で指定してください。" }, 400);
      }
      const piiErr = detectReviewProhibitedContent(`${title} ${bodyText}`);
      if (piiErr) return jsonResponse({ error: piiErr }, 400);
      await env.DB.prepare("UPDATE reviews SET title = ?, body = ?, rating = ?, updated_at = ? WHERE id = ?")
        .bind(title, bodyText, b.rating, getJstDateParts().isoTimestamp, reviewId)
        .run();
      return jsonResponse({ updated: true, id: reviewId, title, body: bodyText, rating: b.rating });
    }

    const helpfulMatch = path.match(/^\/api\/reviews\/(\d+)\/helpful$/);
    if (method === "POST" && helpfulMatch) {
      const reviewId = Number(helpfulMatch[1]);
      const exists = await env.DB.prepare("SELECT helpful_count FROM reviews WHERE id = ?")
        .bind(reviewId)
        .first<{ helpful_count: number }>();
      if (!exists) return jsonResponse({ error: "レビューが見つかりません。" }, 404);

      const user = await getSessionUser(request, env);
      const body = (await request.json().catch(() => ({}))) as { voterId?: string; action?: "vote" | "undo" | "toggle" };
      const voterKey = user
        ? `u:${user.id}`
        : `ip:${await sha256Hex(`${ip}:${body.voterId || request.headers.get("X-Mcp-Session-Id") || ""}`)}`;

      if (body.action === "undo" || body.action === "toggle") {
        const del = await env.DB.prepare(
          "DELETE FROM content_votes WHERE target_type = 'review_helpful' AND target_id = ? AND voter_key = ?"
        )
          .bind(reviewId, voterKey)
          .run();
        if (del.meta && Number(del.meta.changes || 0) > 0) {
          await env.DB.prepare("UPDATE reviews SET helpful_count = MAX(0, helpful_count - 1) WHERE id = ?")
            .bind(reviewId)
            .run();
          const updated = await env.DB.prepare("SELECT helpful_count FROM reviews WHERE id = ?")
            .bind(reviewId)
            .first<{ helpful_count: number }>();
          return jsonResponse({ id: reviewId, voted: false, helpfulCount: updated?.helpful_count ?? Math.max(0, exists.helpful_count - 1) });
        }
        if (body.action === "undo") {
          return jsonResponse({ id: reviewId, voted: false, helpfulCount: exists.helpful_count });
        }
      }

      const voteInsert = await env.DB.prepare(
        "INSERT OR IGNORE INTO content_votes (target_type, target_id, voter_key, created_at) VALUES ('review_helpful', ?, ?, ?)"
      )
        .bind(reviewId, voterKey, getJstDateParts().isoTimestamp)
        .run();

      if (!voteInsert.meta || Number(voteInsert.meta.changes || 0) === 0) {
        return jsonResponse(
          { error: "このレビューにはすでに「役に立った」を投票済みです。", id: reviewId, voted: true, helpfulCount: exists.helpful_count },
          409
        );
      }

      await env.DB.prepare("UPDATE reviews SET helpful_count = helpful_count + 1 WHERE id = ?")
        .bind(reviewId)
        .run();
      const updated = await env.DB.prepare("SELECT helpful_count FROM reviews WHERE id = ?")
        .bind(reviewId)
        .first<{ helpful_count: number }>();
      return jsonResponse({ id: reviewId, voted: true, helpfulCount: updated?.helpful_count ?? exists.helpful_count + 1 });
    }

    // =========================================================================
    // 3. COUPONS & LIVE FIRST-ORDER ELIGIBILITY (Rate-limited anti-brute-force)
    // =========================================================================
    if (method === "GET" && path === "/api/coupons/eligibility") {
      const user = await getSessionUser(request, env);
      const email = (url.searchParams.get("email") || "").trim().toLowerCase();
      const firstCouponEligible = await isFirstOrderCouponEligible(env, user, email);
      return jsonResponse({ firstCouponEligible });
    }

    if (method === "POST" && path === "/api/coupons/validate") {
      const rl = await checkRateLimit(env.DB, `coupon:${ip}`, 30, 60);
      if (!rl.allowed) {
        return jsonResponse(
          { valid: false, code: null, label: "", discount: 0, message: "クーポン照会の試行回数が上限に達しました。しばらく時間をおいて再度お試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const user = await getSessionUser(request, env);
      const body = (await request.json()) as { code?: unknown; subtotal?: unknown; email?: string };
      const rawCode = typeof body.code === "string" ? body.code.trim() : "";
      if (!rawCode) {
        return jsonResponse(
          { valid: false, code: null, label: "", discount: 0, message: "クーポンコードを入力してください。" },
          400
        );
      }
      if (typeof body.subtotal !== "number" || !Number.isFinite(body.subtotal) || !Number.isInteger(body.subtotal) || body.subtotal < 1) {
        return jsonResponse(
          { valid: false, code: rawCode.toUpperCase(), label: "", discount: 0, message: "商品小計は1円以上の整数で指定してください。" },
          400
        );
      }
      const result = await evaluateCoupon(env, rawCode, body.subtotal, user, body.email);
      return jsonResponse(result, result.valid ? 200 : 400);
    }

    // =========================================================================
    // 4. COMMERCIAL ORDERS: IDEMPOTENCY, ATOMIC WMS STOCK, PAYMENT LEDGER & EMAILS
    // =========================================================================
    if (method === "POST" && path === "/api/orders") {
      const ctx = await getSessionContext(request, env);
      const user = ctx?.user || null;
      const isTest = isAuthorizedTestRequest(request, env) ? 1 : 0;
      const payload = (await request.json()) as CreateOrderInput;

      // Deterministic payload hash for strict Idempotency-Key replay vs mismatch (409 Conflict)
      const idempotencyKey = (
        payload.idempotencyKey ||
        request.headers.get("Idempotency-Key") ||
        ""
      )
        .trim()
        .slice(0, 120);
      const idempotencyHash = idempotencyKey
        ? await sha256Hex(
            JSON.stringify({
              items: Array.isArray(payload.items)
                ? payload.items.map((i) => ({
                    productId: String(i?.productId || "").toLowerCase(),
                    variantCode: String(i?.variantCode || "").toLowerCase(),
                    quantity: Number(i?.quantity || 0),
                  }))
                : [],
              email: String(payload.customer?.email || "").trim().toLowerCase(),
              method: String(payload.payment?.method || ""),
              couponCode: String(payload.couponCode || "").trim().toUpperCase(),
              pointsToUse: Number(payload.pointsToUse || 0),
              giftWrapping: Boolean(payload.delivery?.giftWrapping),
            })
          )
        : "";
      if (idempotencyKey) {
        const existingOrder = await env.DB.prepare("SELECT * FROM orders WHERE idempotency_key = ?")
          .bind(idempotencyKey)
          .first<OrderRow>();
        if (existingOrder) {
          if (existingOrder.idempotency_hash && existingOrder.idempotency_hash !== idempotencyHash) {
            return jsonResponse(
              {
                error: "同一の冪等キー（Idempotency-Key）に対して異なる注文内容が送信されました。新しい注文として再度手続きを行ってください。",
                code: "IDEMPOTENCY_CONFLICT",
              },
              409
            );
          }
          const [enriched] = await enrichOrders(env.DB, [existingOrder]);
          return jsonResponse({ order: enriched, idempotentReplay: true }, 200);
        }
      }

      if (!Array.isArray(payload.items) || payload.items.length === 0) {
        return jsonResponse({ error: "カートに商品が入っていません。", field: "items" }, 400);
      }

      const c = payload.customer;
      const missingFields: string[] = [];
      if (!c?.name?.trim()) missingFields.push("お名前");
      if (!c?.email?.trim()) missingFields.push("メールアドレス");
      if (!c?.phone?.trim()) missingFields.push("電話番号");
      if (!c?.postalCode?.trim()) missingFields.push("郵便番号");
      if (!c?.prefecture?.trim()) missingFields.push("都道府県");
      if (!c?.addressLine1?.trim()) missingFields.push("市区町村・番地");
      if (missingFields.length > 0) {
        return jsonResponse(
          { error: `お届け先情報の必須項目（${missingFields.join("・")}）をご入力ください。`, fields: missingFields },
          400
        );
      }
      if (!isValidCustomerName(c.name)) {
        return jsonResponse({ error: "お名前に絵文字や制御文字は使用できません。正しくご入力ください。", field: "customer.name" }, 400);
      }
      if (c.kana && !isValidCustomerKana(c.kana)) {
        return jsonResponse({ error: "フリガナは全角カタカナ（またはひらがな）で入力してください（英字・絵文字不可）。", field: "customer.kana" }, 400);
      }
      if (!isValidEmail(c.email)) {
        return jsonResponse({ error: "メールアドレスの形式が正しくありません（半角英数字・空白不可）。", field: "customer.email" }, 400);
      }
      if (!isValidJapanesePhone(c.phone)) {
        return jsonResponse({ error: "電話番号は日本の国内形式（0から始まる10〜11桁の半角数字・ハイフン可、+81不可）で入力してください。", field: "customer.phone" }, 400);
      }
      if (!isValidPostalCode(c.postalCode)) {
        return jsonResponse({ error: "郵便番号は7桁の半角数字（例：150-0002）で正しく入力してください。", field: "customer.postalCode" }, 400);
      }
      const normalizedPostal = normalizePostalCode(c.postalCode);
      if (!VALID_PREFECTURES.has(c.prefecture.trim())) {
        return jsonResponse({ error: `都道府県名が正しくありません（${c.prefecture}）。47都道府県から選択してください。`, field: "customer.prefecture" }, 400);
      }

      // Strict delivery time & delivery date validation (accounts for 12/29-01/03 closure & Okinawa/island lead time)
      const deliveryTime = (payload.delivery?.time || "指定なし（最短お届け）").trim();
      if (!VALID_DELIVERY_TIMES.has(deliveryTime)) {
        return jsonResponse({ error: "指定された配送時間帯は無効です。", field: "delivery.time" }, 400);
      }
      const deliveryDateRaw = (payload.delivery?.date || "").trim();
      if (deliveryDateRaw) {
        const dateCheck = validateDeliveryDate(deliveryDateRaw, c.prefecture.trim(), normalizedPostal);
        if (!dateCheck.ok) {
          return jsonResponse({ error: dateCheck.reason || "配送希望日が無効です。", field: "delivery.date" }, 400);
        }
      }

      const resolvedItems: Array<{
        productId: string;
        sku: string;
        name: string;
        variantCode: string;
        variantLabel: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
        imageUrl: string;
        stockBefore: number;
      }> = [];

      const aggregatedQtyByProduct = new Map<string, number>();
      let subtotal = 0;

      for (const item of payload.items) {
        if (
          !item.productId ||
          typeof item.quantity !== "number" ||
          !Number.isInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > MAX_ITEM_QUANTITY
        ) {
          return jsonResponse(
            { error: `購入数量は1商品につき1〜${MAX_ITEM_QUANTITY}個の整数で指定してください。`, field: "items.quantity" },
            400
          );
        }
        const qty = item.quantity;
        const pRow = await env.DB.prepare(
          "SELECT id, sku, name, price, stock, image_url, variants_json FROM products WHERE LOWER(id) = ? OR LOWER(slug) = ? OR LOWER(sku) = ?"
        )
          .bind(item.productId.toLowerCase(), item.productId.toLowerCase(), item.productId.toLowerCase())
          .first<{
            id: string;
            sku: string;
            name: string;
            price: number;
            stock: number;
            image_url: string;
            variants_json: string;
          }>();
        if (!pRow) {
          return jsonResponse({ error: `存在しない商品が含まれています（${item.productId}）。`, field: "items.productId" }, 400);
        }

        // Enforce combined per-product quantity cap <= 5 even when split across multiple cart/order lines!
        const nextTotalQty = (aggregatedQtyByProduct.get(pRow.id) || 0) + qty;
        if (nextTotalQty > MAX_ITEM_QUANTITY) {
          return jsonResponse(
            { error: `「${pRow.name}」の合計購入数量が上限（1注文あたり最大${MAX_ITEM_QUANTITY}個）を超えています。`, field: "items.quantity" },
            400
          );
        }
        aggregatedQtyByProduct.set(pRow.id, nextTotalQty);

        // Validate variantCode against the product's actual variants_json!
        const variants = JSON.parse(pRow.variants_json || "[]") as Array<{
          code: string;
          label: string;
          price?: number;
          stock?: number;
          image?: string;
        }>;
        let matchedVariant = variants[0] || { code: pRow.sku, label: "標準仕様", price: pRow.price };
        const reqVariantCode = (item.variantCode || "").trim();
        if (reqVariantCode) {
          const foundVar = variants.find((v) => v.code.toLowerCase() === reqVariantCode.toLowerCase());
          if (!foundVar) {
            return jsonResponse(
              {
                error: `「${pRow.name}」に存在しないバリエーションコード（${reqVariantCode}）が指定されました。選択可能なコード：${variants.map((v) => v.code).join(", ")}`,
                field: "items.variantCode",
              },
              400
            );
          }
          matchedVariant = foundVar;
        }

        const effectiveStock = typeof matchedVariant.stock === "number" ? Math.min(pRow.stock, matchedVariant.stock) : pRow.stock;
        if (effectiveStock < nextTotalQty) {
          return jsonResponse(
            {
              error:
                effectiveStock === 0
                  ? `「${pRow.name}（${matchedVariant.label}）」は現在在庫切れ（SOLD OUT）です。`
                  : `「${pRow.name}（${matchedVariant.label}）」の在庫が不足しています（現在庫：${effectiveStock}点）。数量を見直してください。`,
            },
            409
          );
        }

        const unitPrice = typeof matchedVariant.price === "number" && matchedVariant.price > 0 ? matchedVariant.price : pRow.price;
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        resolvedItems.push({
          productId: pRow.id,
          sku: pRow.sku,
          name: pRow.name,
          variantCode: matchedVariant.code,
          variantLabel: matchedVariant.label,
          unitPrice,
          quantity: qty,
          lineTotal,
          imageUrl: matchedVariant.image || pRow.image_url,
          stockBefore: pRow.stock,
        });
      }

      // Coupon validation (only when couponCode is provided)
      let couponCodeApplied: string | null = null;
      let discount = 0;
      if (payload.couponCode && payload.couponCode.trim()) {
        const couponCheck = await evaluateCoupon(env, payload.couponCode, subtotal, user, c.email);
        if (!couponCheck.valid) {
          return jsonResponse({ error: couponCheck.message, field: "couponCode" }, 400);
        }
        couponCodeApplied = couponCheck.code;
        discount = couponCheck.discount;
      }

      // Points redemption validation (1pt = ¥1, minimum 100pt, requires logged-in user)
      let pointsUsed = 0;
      if (payload.pointsToUse !== undefined && payload.pointsToUse !== 0) {
        if (!user) {
          return jsonResponse({ error: "ポイントの利用にはGoogleアカウントでのログインが必要です。", field: "pointsToUse" }, 401);
        }
        if (typeof payload.pointsToUse !== "number" || !Number.isInteger(payload.pointsToUse) || payload.pointsToUse < 0) {
          return jsonResponse({ error: "利用ポイントは0または100以上の整数で指定してください。", field: "pointsToUse" }, 400);
        }
        if (payload.pointsToUse > 0 && payload.pointsToUse < 100) {
          return jsonResponse({ error: "ポイントは100pt以上（1pt単位）からご利用いただけます。", field: "pointsToUse" }, 400);
        }
        const currentPoints = await reconcileUserPoints(env, user);
        const maxUsable = Math.min(currentPoints, Math.max(0, subtotal - discount));
        if (payload.pointsToUse > maxUsable) {
          return jsonResponse(
            { error: `利用可能ポイント上限（${maxUsable.toLocaleString("ja-JP")}pt）を超えています。`, field: "pointsToUse" },
            400
          );
        }
        pointsUsed = payload.pointsToUse;
      }

      // Shipping calculated strictly on discounted product subtotal AND checks Okinawa + remote-island postal prefixes!
      const discountedProductSubtotal = Math.max(0, subtotal - discount - pointsUsed);
      const shippingCalc = calculateShippingFee(discountedProductSubtotal, c.prefecture.trim(), normalizedPostal);
      const shippingFee = shippingCalc.fee;
      const giftFee = payload.delivery?.giftWrapping ? GIFT_WRAPPING_FEE : 0;
      const giftStyle = payload.delivery?.giftWrapping
        ? (payload.delivery?.giftStyle || "gift_box").trim().slice(0, 40)
        : "standard";
      const giftMessage = payload.delivery?.giftWrapping
        ? (payload.delivery?.giftMessage || "").trim().slice(0, 200)
        : "";

      const methodType = payload.payment?.method;
      let paymentFee = 0;
      let status = "paid";
      let statusLabel = "注文受付済（決済完了・出荷手配待ち）";
      let paymentStatus = "captured";
      let paymentDueAt: string | null = null;
      let paymentMethodLabel = "";
      let paymentDetail: Record<string, unknown> = {};
      let txnType: "capture" | "pending" = "capture";
      let txnGateway: string = methodType || "unknown";
      let txnMaskedAccount = "";
      let txnAuthCode: string | null = null;

      let resolvedPaymentToken = "";
      let resolvedCardBrand = "";
      let resolvedCardLast4 = "";
      let resolvedTokenType: "single_use" | "vault" | "" = "";
      let resolvedExpMonth = 0;
      let resolvedExpYear = 0;
      let resolvedFingerprint = "";
      let normalizedCardName = "";
      let normalizedCardExp = "";
      let normalizedCardInstallments = "";
      let normalizedPaypayPhone = "";
      let normalizedKonbiniStore = "";

      const todayJst = getJstDateParts(0);
      const dueJst = getBusinessSafeDueDateJst(7);
      const schedule = getShippingScheduleJst(c.prefecture.trim(), normalizedPostal);
      // High-entropy order number (>40 bits entropy + check character)
      const orderNumber = generateHighEntropyCode("MF");
      const orderShortRef = orderNumber.slice(-6);

      if (methodType === "credit_card") {
        const installments = (payload.payment.installments || "一括払い").trim();
        if (!VALID_INSTALLMENTS.has(installments)) {
          return jsonResponse(
            { error: `お支払い回数が無効です（選択可能：${Array.from(VALID_INSTALLMENTS).join("・")}）。`, field: "payment.installments" },
            400
          );
        }
        const tentativeCardTotal = Math.max(0, discountedProductSubtotal + shippingFee + giftFee);
        if (installments !== "一括払い" && installments !== "2回払い" && tentativeCardTotal < 3000) {
          return jsonResponse(
            { error: "3回以上の分割払い・リボ払いはお支払い合計 税込3,000円以上のご注文からご利用いただけます。", field: "payment.installments" },
            400
          );
        }

        const reqToken = (payload.payment.paymentToken || "").trim();
        let brand = "";
        let last4 = "";

        if (reqToken) {
          const tokRow = await env.DB.prepare(
            `SELECT token, token_type, user_id, brand, last4, exp_month, exp_year, holder_name, fingerprint_hash, used_order_number, expires_at
             FROM payment_tokens WHERE token = ?`
          )
            .bind(reqToken)
            .first<{
              token: string;
              token_type: "single_use" | "vault";
              user_id: string | null;
              brand: string;
              last4: string;
              exp_month: number;
              exp_year: number;
              holder_name: string;
              fingerprint_hash: string;
              used_order_number: string | null;
              expires_at: number;
            }>();
          if (!tokRow || tokRow.expires_at <= Date.now()) {
            return jsonResponse(
              { error: "決済トークンが無効または有効期限切れです。カード情報を再度ご入力ください。", field: "payment.paymentToken" },
              400
            );
          }
          if (tokRow.token_type === "single_use" && tokRow.used_order_number) {
            return jsonResponse(
              { error: "この決済トークンはすでに使用済みです。二重決済防止のため再度カード決済を実行してください。", field: "payment.paymentToken" },
              409
            );
          }
          if (tokRow.token_type === "vault") {
            if (!user || tokRow.user_id !== user.id) {
              return jsonResponse({ error: "登録済みカードトークンの認証に失敗しました。", field: "payment.paymentToken" }, 403);
            }
            // Vaulted cards ALWAYS require fresh CSC/CVV re-verification (never stored!)
            const expectedCscLen = tokRow.brand === "American Express" ? 4 : 3;
            const cscRe = expectedCscLen === 4 ? /^\d{4}$/ : /^\d{3}$/;
            if (!cscRe.test((payload.payment.cardCsc || "").trim())) {
              return jsonResponse(
                {
                  error:
                    expectedCscLen === 4
                      ? "登録済みAMEXカードのご利用には4桁のセキュリティコード（CID）の再入力が必要です。"
                      : "登録済みカードのご利用には3桁のセキュリティコード（CVV/CVC）の再入力が必要です。",
                  field: "payment.cardCsc",
                },
                400
              );
            }
          }
          // Check card expiry against current JST month
          const nowParts = getJstDateParts(0);
          const nowYear = Number(nowParts.isoDate.slice(0, 4));
          const nowMonth = Number(nowParts.isoDate.slice(5, 7));
          if (tokRow.exp_year < nowYear || (tokRow.exp_year === nowYear && tokRow.exp_month < nowMonth)) {
            return jsonResponse({ error: "登録済みカードの有効期限が切れています。新しいカードをご利用ください。", field: "payment.cardExp" }, 400);
          }

          resolvedPaymentToken = tokRow.token;
          resolvedTokenType = tokRow.token_type;
          resolvedCardBrand = tokRow.brand;
          resolvedCardLast4 = tokRow.last4;
          resolvedExpMonth = tokRow.exp_month;
          resolvedExpYear = tokRow.exp_year;
          resolvedFingerprint = tokRow.fingerprint_hash;
          normalizedCardName = tokRow.holder_name;
          normalizedCardExp = `${String(tokRow.exp_month).padStart(2, "0")}/${String(tokRow.exp_year).slice(-2)}`;
          brand = tokRow.brand;
          last4 = tokRow.last4;
        } else {
          // Backwards-compatible fallback: tokenize raw card fields in-memory without ever persisting PAN or CVV
          const tok = await tokenizeCardInMemory(env, {
            cardNumber: String(payload.payment.cardNumber || ""),
            cardName: String(payload.payment.cardName || ""),
            cardExp: String(payload.payment.cardExp || ""),
            cardCsc: String(payload.payment.cardCsc || ""),
            vault: false,
            userId: user?.id || null,
          });
          if (!tok.ok) {
            return jsonResponse({ error: tok.error, field: tok.field }, 400);
          }
          resolvedPaymentToken = tok.token;
          resolvedTokenType = "single_use";
          resolvedCardBrand = tok.brand;
          resolvedCardLast4 = tok.last4;
          resolvedExpMonth = tok.expMonth;
          resolvedExpYear = tok.expYear;
          normalizedCardName = tok.holderName;
          normalizedCardExp = tok.expiry;
          brand = tok.brand;
          last4 = tok.last4;
        }

        normalizedCardInstallments = installments;
        let authCode = `AUTH-${randomAlnum(6)}`;
        let gatewayProvider = "monofield_tokenized_gateway";

        // Deterministic payment decline test hook (authorized test mode ONLY) or live Stripe rejection
        const testDeclineRequested = isTest === 1 && (payload.payment.cardCsc || "").trim() === "000";
        if (testDeclineRequested) {
          const failTxnId = `TXN-FAIL-${todayJst.compact}-${randomDigits(6)}`;
          await env.DB.prepare(`
            INSERT INTO payment_transactions (transaction_id, order_number, txn_type, gateway, amount, currency, status, masked_account, auth_code, note, created_at, is_test)
            VALUES (?, ?, 'authorize', ?, ?, 'JPY', 'failed', ?, NULL, ?, ?, ?)
          `)
            .bind(failTxnId, orderNumber, gatewayProvider, tentativeCardTotal, `${brand} •••• ${last4}`, "カード発行会社によるオーソリ拒否", todayJst.isoTimestamp, isTest)
            .run();
          await writeAuditLog(env.DB, {
            actor: user?.id || ip,
            actorType: "customer",
            action: "payment.failed",
            resourceType: "payment_transaction",
            resourceId: failTxnId,
            ipAddress: ip,
            detail: { reason: "card_declined", isTest: true },
          });
          return jsonResponse(
            {
              error: "クレジットカードの承認が拒否されました。カード情報をご確認のうえ、別のカードまたはお支払い方法をお試しください（在庫・ポイント・クーポンは消費されていません）。",
              code: "PAYMENT_DECLINED",
              paymentStatus: "failed",
              retryable: true,
            },
            402
          );
        }

        if (env.STRIPE_SECRET_KEY && payload.payment.stripePaymentMethodId) {
          const form = new URLSearchParams({
            amount: String(tentativeCardTotal),
            currency: "jpy",
            confirm: "true",
            payment_method: payload.payment.stripePaymentMethodId,
            "automatic_payment_methods[enabled]": "true",
            "automatic_payment_methods[allow_redirects]": "never",
            description: `Mono FIELD Order ${orderNumber}`,
          });
          const stripeRes = await fetch("https://api.stripe.com/v1/payment_intents", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
              "Content-Type": "application/x-www-form-urlencoded",
              "Idempotency-Key": idempotencyKey || orderNumber,
            },
            body: form.toString(),
          });
          const stripeData = (await stripeRes.json()) as {
            id?: string;
            status?: string;
            error?: { message?: string };
          };
          if (!stripeRes.ok || stripeData.status !== "succeeded") {
            const failTxnId = `TXN-FAIL-${todayJst.compact}-${randomDigits(6)}`;
            await env.DB.prepare(`
              INSERT INTO payment_transactions (transaction_id, order_number, txn_type, gateway, amount, currency, status, masked_account, auth_code, note, created_at, is_test)
              VALUES (?, ?, 'authorize', 'stripe_live', ?, 'JPY', 'failed', ?, NULL, ?, ?, ?)
            `)
              .bind(failTxnId, orderNumber, tentativeCardTotal, `${brand} •••• ${last4}`, stripeData.error?.message || "Stripeオーソリ拒否", todayJst.isoTimestamp, isTest)
              .run();
            return jsonResponse(
              {
                error: stripeData.error?.message || "クレジットカード決済の承認に失敗しました（在庫・ポイント・クーポンは消費されていません）。",
                code: "PAYMENT_DECLINED",
                paymentStatus: "failed",
                retryable: true,
              },
              402
            );
          }
          authCode = stripeData.id || authCode;
          gatewayProvider = "stripe_live";
        }

        paymentMethodLabel = `クレジットカード（${brand}）`;
        status = "paid";
        statusLabel = "注文受付済（決済完了・出荷手配待ち）";
        paymentStatus = "captured";
        txnType = "capture";
        txnGateway = gatewayProvider;
        txnMaskedAccount = `${brand} •••• ${last4}`;
        txnAuthCode = authCode;
        paymentDetail = {
          brand,
          maskedNumber: `•••• •••• •••• ${last4}`,
          last4,
          expiry: normalizedCardExp,
          installments: normalizedCardInstallments,
          paymentTokenPrefix: `${resolvedPaymentToken.slice(0, 10)}***`,
          authCode,
          gateway: gatewayProvider,
          paidAt: todayJst.isoTimestamp,
        };
      } else if (methodType === "paypay") {
        normalizedPaypayPhone = (payload.payment.paypayPhone || "").trim();
        if (!normalizedPaypayPhone || !isValidJapaneseMobilePhone(normalizedPaypayPhone)) {
          return jsonResponse(
            { error: "PayPay決済にはご登録の日本国内携帯電話番号（070/080/090から始まる11桁）の入力が必須です。", field: "payment.paypayPhone" },
            400
          );
        }
        const ppTxn = `PP-${todayJst.compact}-${randomDigits(6)}`;
        paymentMethodLabel = "PayPay（オンライン決済）";
        status = "paid";
        statusLabel = "注文受付済（決済完了・出荷手配待ち）";
        paymentStatus = "captured";
        txnType = "capture";
        txnGateway = "paypay";
        txnMaskedAccount = `PayPay 末尾${normalizedPaypayPhone.replace(/\D/g, "").slice(-4)}`;
        txnAuthCode = ppTxn;
        paymentDetail = {
          provider: "PayPay",
          transactionId: ppTxn,
          accountHint: `登録携帯末尾 ${normalizedPaypayPhone.replace(/\D/g, "").slice(-4)}`,
          paymentWindowMinutes: 15,
          paidAt: todayJst.isoTimestamp,
        };
      } else if (methodType === "bank_transfer") {
        paymentMethodLabel = "銀行振込（前払い）";
        status = "awaiting_bank_transfer";
        statusLabel = "注文受付済（銀行振込 ご入金待ち）";
        paymentStatus = "pending";
        paymentDueAt = `${dueJst.isoDate}T15:00:00+09:00`;
        txnType = "pending";
        txnGateway = "bank_transfer";
        txnMaskedAccount = `${BANK_TRANSFER_INFO.bankName} ${BANK_TRANSFER_INFO.branchName}（店番${BANK_TRANSFER_INFO.branchCode}）`;
        paymentDetail = {
          ...BANK_TRANSFER_INFO,
          transferReference: `${orderShortRef} ${(c.kana || "").trim() || c.name.trim()}`,
          dueDate: dueJst.isoDate,
          dueTime: "15:00",
        };
      } else if (methodType === "konbini") {
        const store = (payload.payment.konbiniStore || "").trim();
        if (!VALID_KONBINI_STORES.has(store)) {
          return jsonResponse({ error: "お支払い先のコンビニエンスストアを正しく選択してください。", field: "payment.konbiniStore" }, 400);
        }
        const tentativeKonbiniTotal = Math.max(0, discountedProductSubtotal + shippingFee + giftFee + KONBINI_FEE);
        if (tentativeKonbiniTotal > 300000) {
          return jsonResponse(
            { error: "コンビニ支払いはお支払い合計 税込300,000円以下でご利用いただけます。別のお支払い方法をご選択ください。", field: "payment.method" },
            400
          );
        }
        normalizedKonbiniStore = store;
        paymentFee = KONBINI_FEE;
        paymentMethodLabel = `コンビニ支払い（${store}）`;
        status = "awaiting_konbini";
        statusLabel = `注文受付済（${store} お支払い待ち）`;
        paymentStatus = "pending";
        paymentDueAt = `${dueJst.isoDate}T23:59:59+09:00`;
        txnType = "pending";
        txnGateway = "konbini";
        txnMaskedAccount = store;
        const payCode = `${randomDigits(4)}-${randomDigits(4)}-${randomDigits(4)}`;
        txnAuthCode = payCode;
        paymentDetail = {
          storeName: store,
          paymentCode: payCode,
          confirmationNumber: randomDigits(6),
          dueDate: dueJst.isoDate,
          dueTime: "23:59",
          fee: KONBINI_FEE,
          maxAmount: 300000,
        };
      } else {
        return jsonResponse({ error: "お支払い方法を正しく選択してください。", field: "payment.method" }, 400);
      }

      // Apply rate limit AFTER input validation so invalid input tests never burn the order quota!
      const rl = await checkRateLimit(env.DB, `order:${ip}`, 25, 60);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "ご注文の連続送信が制限されました。1分ほど時間をおいて再度お試しください。", retryAfterSec: rl.retryAfterSec },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const total = Math.max(0, discountedProductSubtotal + shippingFee + giftFee + paymentFee);
      const taxIncluded = Math.floor((total * 10) / 110);
      const pointsEarned = calculatePoints(discountedProductSubtotal);

      // ATOMIC CONDITIONAL STOCK & VARIANT ALLOCATION (with full rollback helper)
      const deducted: Array<{
        productId: string;
        sku: string;
        name: string;
        quantity: number;
        beforeStock: number;
        prevVariantsJson: string | null;
      }> = [];

      const rollbackInventory = async () => {
        for (const prevItem of deducted) {
          const salesDelta = isTest === 1 ? 0 : prevItem.quantity;
          if (prevItem.prevVariantsJson !== null) {
            await env.DB.prepare(
              "UPDATE products SET stock = stock + ?, sales_count = MAX(0, sales_count - ?), variants_json = ? WHERE id = ?"
            )
              .bind(prevItem.quantity, salesDelta, prevItem.prevVariantsJson, prevItem.productId)
              .run()
              .catch(() => {});
          } else {
            await env.DB.prepare(
              "UPDATE products SET stock = stock + ?, sales_count = MAX(0, sales_count - ?) WHERE id = ?"
            )
              .bind(prevItem.quantity, salesDelta, prevItem.productId)
              .run()
              .catch(() => {});
          }
        }
      };

      for (const [prodId, totalQty] of aggregatedQtyByProduct.entries()) {
        const sample = resolvedItems.find((r) => r.productId === prodId)!;
        const prodCurrent = await env.DB.prepare("SELECT stock, variants_json FROM products WHERE id = ?")
          .bind(prodId)
          .first<{ stock: number; variants_json: string }>();
        const prevVariantsJson = prodCurrent?.variants_json || "[]";
        let nextVariantsJson = prevVariantsJson;
        let variantStockInsufficient = false;

        try {
          const parsedVars = JSON.parse(prevVariantsJson) as Array<{ code: string; stock?: number; [k: string]: unknown }>;
          const linesForProd = resolvedItems.filter((ri) => ri.productId === prodId);
          for (const line of linesForProd) {
            const vObj = parsedVars.find((v) => v.code.toLowerCase() === line.variantCode.toLowerCase());
            if (vObj && typeof vObj.stock === "number") {
              if (vObj.stock < line.quantity) {
                variantStockInsufficient = true;
                break;
              }
              vObj.stock -= line.quantity;
            }
          }
          if (!variantStockInsufficient) {
            nextVariantsJson = JSON.stringify(parsedVars);
          }
        } catch {
          // keep original json
        }

        if (variantStockInsufficient) {
          await rollbackInventory();
          return jsonResponse(
            { error: `「${sample.name}」の選択バリエーション在庫が不足しています。在庫数をご確認のうえ再度お試しください。` },
            409
          );
        }

        const salesInc = isTest === 1 ? 0 : totalQty;
        const upd = await env.DB.prepare(
          "UPDATE products SET stock = stock - ?, sales_count = sales_count + ?, variants_json = ? WHERE id = ? AND stock >= ?"
        )
          .bind(totalQty, salesInc, nextVariantsJson, prodId, totalQty)
          .run();
        if (!upd.meta || Number(upd.meta.changes || 0) === 0) {
          await rollbackInventory();
          return jsonResponse(
            { error: `「${sample.name}」の在庫確保に失敗しました（他のお客様のご注文と重なった可能性があります）。在庫数をご確認のうえ再度お試しください。` },
            409
          );
        }
        deducted.push({
          productId: prodId,
          sku: sample.sku,
          name: sample.name,
          quantity: totalQty,
          beforeStock: prodCurrent?.stock ?? sample.stockBefore,
          prevVariantsJson,
        });
      }

      // ATOMIC POINTS DEDUCTION BEFORE ORDER COMMIT (Prevents concurrent double-spend!)
      let pointsDeducted = false;
      if (user && pointsUsed > 0) {
        const ptUpd = await env.DB.prepare("UPDATE users SET points = points - ? WHERE id = ? AND points >= ?")
          .bind(pointsUsed, user.id, pointsUsed)
          .run();
        if (!ptUpd.meta || Number(ptUpd.meta.changes || 0) === 0) {
          await rollbackInventory();
          return jsonResponse(
            { error: "保有ポイント残高が不足しています（別のご注文と同時に利用された可能性があります）。残高をご確認ください。", field: "pointsToUse" },
            409
          );
        }
        pointsDeducted = true;
      }

      const itemsToStore = resolvedItems.map(({ stockBefore: _sb, ...rest }) => rest);

      try {
        await env.DB.prepare(`
          INSERT INTO orders (
            order_number, idempotency_key, idempotency_hash, is_test, status, status_label, payment_status, payment_due_at,
            customer_name, customer_kana, customer_email, customer_phone,
            postal_code, prefecture, address_line1, address_line2,
            delivery_date, delivery_time, gift_wrapping, gift_style, gift_message,
            payment_method, payment_method_label, payment_detail_json,
            coupon_code, subtotal, discount, points_used, shipping_fee, gift_fee, payment_fee, tax_included, total,
            items_json, created_at, updated_at, user_id, points_earned,
            estimated_ship_date, estimated_delivery_range, cancel_deadline
          ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?
          )
        `)
          .bind(
            orderNumber,
            idempotencyKey || null,
            idempotencyHash,
            isTest,
            status,
            statusLabel,
            paymentStatus,
            paymentDueAt,
            c.name.trim(),
            (c.kana || "").trim(),
            c.email.trim().toLowerCase(),
            c.phone.trim(),
            normalizedPostal,
            c.prefecture.trim(),
            c.addressLine1.trim(),
            (c.addressLine2 || "").trim() || null,
            deliveryDateRaw || null,
            deliveryTime,
            payload.delivery?.giftWrapping ? 1 : 0,
            giftStyle,
            giftMessage,
            methodType,
            paymentMethodLabel,
            JSON.stringify(paymentDetail),
            couponCodeApplied,
            subtotal,
            discount,
            pointsUsed,
            shippingFee,
            giftFee,
            paymentFee,
            taxIncluded,
            total,
            JSON.stringify(itemsToStore),
            todayJst.isoTimestamp,
            todayJst.isoTimestamp,
            user?.id || null,
            pointsEarned,
            schedule.shipIso,
            schedule.deliveryRangeLabel,
            schedule.cancelDeadlineIso
          )
          .run();
      } catch (insertErr) {
        // Clean atomic rollback of inventory & points on concurrent UNIQUE(idempotency_key) race or DB failure!
        await rollbackInventory();
        if (pointsDeducted && user && pointsUsed > 0) {
          await env.DB.prepare("UPDATE users SET points = points + ? WHERE id = ?")
            .bind(pointsUsed, user.id)
            .run()
            .catch(() => {});
        }
        if (idempotencyKey) {
          const racedOrder = await env.DB.prepare("SELECT * FROM orders WHERE idempotency_key = ?")
            .bind(idempotencyKey)
            .first<OrderRow>();
          if (racedOrder) {
            if (racedOrder.idempotency_hash && racedOrder.idempotency_hash !== idempotencyHash) {
              return jsonResponse({ error: "同一の冪等キーで異なる注文内容が競合しました。", code: "IDEMPOTENCY_CONFLICT" }, 409);
            }
            const [enriched] = await enrichOrders(env.DB, [racedOrder]);
            return jsonResponse({ order: enriched, idempotentReplay: true }, 200);
          }
        }
        throw insertErr;
      }

      // Mark single-use payment token as consumed so it can never be double-charged
      if (resolvedPaymentToken && resolvedTokenType === "single_use") {
        await env.DB.prepare("UPDATE payment_tokens SET used_order_number = ? WHERE token = ?")
          .bind(orderNumber, resolvedPaymentToken)
          .run()
          .catch(() => {});
      }

      for (const d of deducted) {
        await env.DB.prepare(`
          INSERT INTO inventory_movements (product_id, sku, product_name, movement_type, delta, before_stock, after_stock, reference_id, actor, note, created_at)
          VALUES (?, ?, ?, 'sale', ?, ?, ?, ?, ?, ?, ?)
        `)
          .bind(
            d.productId,
            d.sku,
            d.name,
            -d.quantity,
            d.beforeStock,
            Math.max(0, d.beforeStock - d.quantity),
            orderNumber,
            user?.id || "guest_order",
            isTest === 1 ? "テスト受注引当" : "オンラインストア受注引当",
            todayJst.isoTimestamp
          )
          .run();
      }

      // Permanently record FIRST150 redemption by canonical email (production orders only)
      if (couponCodeApplied === "FIRST150" && isTest === 0) {
        const canonEmail = canonicalizeEmail(c.email);
        await env.DB.prepare(
          "INSERT OR IGNORE INTO coupon_redemptions (coupon_code, canonical_email, order_number, status, created_at) VALUES ('FIRST150', ?, ?, 'redeemed', ?)"
        )
          .bind(canonEmail, orderNumber, todayJst.isoTimestamp)
          .run()
          .catch(() => {});
        if (user) {
          const userCanon = canonicalizeEmail(user.email);
          if (userCanon !== canonEmail) {
            await env.DB.prepare(
              "INSERT OR IGNORE INTO coupon_redemptions (coupon_code, canonical_email, order_number, status, created_at) VALUES ('FIRST150', ?, ?, 'redeemed', ?)"
            )
              .bind(userCanon, orderNumber, todayJst.isoTimestamp)
              .run()
              .catch(() => {});
          }
        }
      }

      const txnId = `TXN-${todayJst.compact}-${randomDigits(6)}`;
      await env.DB.prepare(`
        INSERT INTO payment_transactions (transaction_id, order_number, txn_type, gateway, amount, currency, status, masked_account, auth_code, note, created_at, is_test)
        VALUES (?, ?, ?, ?, ?, 'JPY', ?, ?, ?, ?, ?, ?)
      `)
        .bind(
          txnId,
          orderNumber,
          txnType,
          txnGateway,
          total,
          txnType === "capture" ? "succeeded" : "pending",
          txnMaskedAccount,
          txnAuthCode,
          txnType === "capture" ? "ご注文時決済確定" : `前払い入金待ち（期限：${dueJst.isoDate}）`,
          todayJst.isoTimestamp,
          isTest
        )
        .run();

      if (user) {
        if (pointsDeducted && pointsUsed > 0) {
          await env.DB.prepare(
            "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
          )
            .bind(user.id, orderNumber, -pointsUsed, "ご注文お支払いへのポイント利用（1pt=1円）", todayJst.isoTimestamp)
            .run();
        }
        // Only credit earned points to spendable balance when payment is captured (unpaid bank/konbini stay pending!)
        if (isTest === 0 && paymentStatus === "captured" && pointsEarned > 0) {
          await env.DB.prepare("UPDATE users SET points = points + ?, first_coupon_used = 1 WHERE id = ?")
            .bind(pointsEarned, user.id)
            .run();
          await env.DB.prepare(
            "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
          )
            .bind(
              user.id,
              orderNumber,
              pointsEarned,
              "ご注文購入ポイント確定付与（割引後商品代金50円につき1pt）",
              todayJst.isoTimestamp
            )
            .run();
        } else if (isTest === 0) {
          await env.DB.prepare("UPDATE users SET first_coupon_used = 1 WHERE id = ?").bind(user.id).run();
        }

        // STRICT OPT-IN: persist ONLY tokenized card reference (`pm_mf_...`) + brand + last4 + exp; NEVER PAN or CVV!
        if (payload.saveProfile === true && isTest === 0) {
          const prevSaved = await env.DB.prepare("SELECT * FROM user_saved_checkout WHERE user_id = ?")
            .bind(user.id)
            .first<SavedCheckoutRow>();

          let vaultToken = prevSaved?.payment_token || "";
          let vaultBrand = prevSaved?.card_brand || "";
          let vaultLast4 = prevSaved?.card_last4 || "";

          if (methodType === "credit_card" && resolvedCardLast4) {
            if (resolvedTokenType === "vault" && resolvedPaymentToken) {
              vaultToken = resolvedPaymentToken;
              vaultBrand = resolvedCardBrand;
              vaultLast4 = resolvedCardLast4;
            } else if (resolvedExpMonth > 0 && resolvedExpYear > 0) {
              // Issue a fresh reusable vault token without ever storing PAN or CVV
              vaultToken = `pm_mf_${randomBase64Url(24)}`;
              vaultBrand = resolvedCardBrand;
              vaultLast4 = resolvedCardLast4;
              await env.DB.prepare(`
                INSERT INTO payment_tokens (
                  token, token_type, user_id, brand, last4, exp_month, exp_year,
                  holder_name, fingerprint_hash, used_order_number, expires_at, created_at
                ) VALUES (?, 'vault', ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
              `)
                .bind(
                  vaultToken,
                  user.id,
                  vaultBrand,
                  vaultLast4,
                  resolvedExpMonth,
                  resolvedExpYear,
                  normalizedCardName,
                  resolvedFingerprint || (await sha256Hex(`vault:${user.id}:${vaultLast4}:${normalizedCardExp}`)),
                  Date.now() + 1000 * 60 * 60 * 24 * 365,
                  todayJst.isoTimestamp
                )
                .run();
            }
          }

          await env.DB.prepare(`
            INSERT INTO user_saved_checkout (
              user_id, customer_name, customer_kana, customer_email, customer_phone,
              postal_code, prefecture, address_line1, address_line2, delivery_time,
              payment_method, payment_token, card_brand, card_last4, card_number, card_name, card_exp, card_csc, card_installments,
              paypay_phone, konbini_store, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, '', ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              customer_name = excluded.customer_name,
              customer_kana = excluded.customer_kana,
              customer_email = excluded.customer_email,
              customer_phone = excluded.customer_phone,
              postal_code = excluded.postal_code,
              prefecture = excluded.prefecture,
              address_line1 = excluded.address_line1,
              address_line2 = excluded.address_line2,
              delivery_time = excluded.delivery_time,
              payment_method = excluded.payment_method,
              payment_token = excluded.payment_token,
              card_brand = excluded.card_brand,
              card_last4 = excluded.card_last4,
              card_number = '',
              card_name = excluded.card_name,
              card_exp = excluded.card_exp,
              card_csc = '',
              card_installments = excluded.card_installments,
              paypay_phone = excluded.paypay_phone,
              konbini_store = excluded.konbini_store,
              updated_at = excluded.updated_at
          `)
            .bind(
              user.id,
              c.name.trim(),
              (c.kana || "").trim(),
              c.email.trim().toLowerCase(),
              c.phone.trim(),
              normalizedPostal,
              c.prefecture.trim(),
              c.addressLine1.trim(),
              (c.addressLine2 || "").trim(),
              deliveryTime,
              methodType,
              vaultToken,
              vaultBrand,
              vaultLast4,
              normalizedCardName || prevSaved?.card_name || "",
              normalizedCardExp || prevSaved?.card_exp || "",
              normalizedCardInstallments || prevSaved?.card_installments || "一括払い",
              normalizedPaypayPhone || prevSaved?.paypay_phone || "",
              normalizedKonbiniStore || prevSaved?.konbini_store || "",
              todayJst.isoTimestamp
            )
            .run();
        }
      }

      await writeAuditLog(env.DB, {
        actor: user?.id || c.email.trim().toLowerCase(),
        actorType: "customer",
        action: "order.created",
        resourceType: "order",
        resourceId: orderNumber,
        ipAddress: ip,
        detail: {
          total,
          pointsUsed,
          shippingFee,
          isRemoteIsland: shippingCalc.isRemoteIsland,
          paymentMethod: methodType,
          itemCount: resolvedItems.length,
          txnId,
          isTest: isTest === 1,
        },
      });

      const saved = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<OrderRow>();

      const formattedOrder = saved ? formatOrder(saved) : null;
      let dispatchedEmails: StoredOrderEmail[] = [];
      if (formattedOrder) {
        dispatchedEmails = await dispatchOrderOfficialEmails(
          env,
          {
            orderNumber: formattedOrder.orderNumber,
            createdAt: formattedOrder.createdAt,
            statusLabel: formattedOrder.statusLabel,
            customer: formattedOrder.customer,
            delivery: formattedOrder.delivery,
            paymentMethod: formattedOrder.paymentMethod,
            paymentMethodLabel: formattedOrder.paymentMethodLabel,
            paymentDetail: formattedOrder.paymentDetail as Record<string, string | number>,
            couponCode: formattedOrder.couponCode,
            subtotal: formattedOrder.subtotal,
            discount: formattedOrder.discount,
            pointsUsed: formattedOrder.pointsUsed,
            shippingFee: formattedOrder.shippingFee,
            giftFee: formattedOrder.giftFee,
            paymentFee: formattedOrder.paymentFee,
            taxIncluded: formattedOrder.taxIncluded,
            total: formattedOrder.total,
            pointsEarned: formattedOrder.pointsEarned,
            items: formattedOrder.items,
          },
          todayJst.isoTimestamp
        );
        if (isTest === 1) {
          await env.DB.prepare("UPDATE order_emails SET is_test = 1 WHERE order_number = ?")
            .bind(orderNumber)
            .run()
            .catch(() => {});
        }
      }

      const enriched = saved ? (await enrichOrders(env.DB, [saved]))[0] : null;
      return jsonResponse(
        { order: enriched || (formattedOrder ? { ...formattedOrder, emails: dispatchedEmails } : null), isTest: isTest === 1 },
        201
      );
    }

    // =========================================================================
    // 5. ORDER LOOKUP, CUSTOMER SELF-CANCEL & RMA RETURN/WARRANTY PORTAL
    // =========================================================================
    if (method === "GET" && path === "/api/orders/lookup") {
      const rl = await checkRateLimit(env.DB, `order_lookup:${ip}`, 25, 60);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "注文照会の試行回数が上限に達しました。1分ほど時間をおいて再度お試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const user = await getSessionUser(request, env);
      const orderNumber = (url.searchParams.get("orderNumber") || "").trim().toUpperCase();
      const rmaNumber = (url.searchParams.get("rmaNumber") || "").trim().toUpperCase();
      const idempotencyKey = (url.searchParams.get("idempotencyKey") || "").trim().slice(0, 120);
      const email = (url.searchParams.get("email") || "").trim().toLowerCase();
      const limitParam = Math.max(1, Math.min(20, Number(url.searchParams.get("limit") || 10)));
      const offsetParam = Math.max(0, Number(url.searchParams.get("offset") || 0));

      // Deterministic post-disconnect commit lookup by idempotencyKey (requires auth or matching email)
      if (idempotencyKey) {
        if (!user && !email) {
          return jsonResponse({ error: "冪等キーによる注文確定確認にはログインまたはご注文時メールアドレスの指定が必要です。" }, 400);
        }
        const ordRow = await env.DB.prepare("SELECT * FROM orders WHERE idempotency_key = ?")
          .bind(idempotencyKey)
          .first<OrderRow>();
        if (!ordRow) {
          return jsonResponse({ orders: [], total: 0, committed: false, idempotencyKey }, 200);
        }
        const isAuthedOwner =
          Boolean(user) &&
          (ordRow.user_id === user!.id || ordRow.customer_email.toLowerCase() === user!.email.toLowerCase());
        const emailOk = Boolean(email) && ordRow.customer_email.toLowerCase() === email;
        if (!isAuthedOwner && !emailOk) {
          return jsonResponse({ error: "照合情報が一致しませんでした。" }, 404);
        }
        const enriched = await enrichOrders(env.DB, [ordRow]);
        return jsonResponse({ orders: enriched, total: 1, committed: true, idempotencyKey, offset: 0, limit: 1 });
      }

      // RMA lookup by rmaNumber (+ auth or matching email)
      if (rmaNumber) {
        if (!isValidRmaNumberFormat(rmaNumber)) {
          return jsonResponse({ error: "返品受付番号（RMA）の形式が正しくありません。" }, 400);
        }
        if (!user && !email) {
          return jsonResponse({ error: "個人情報保護のため、返品受付番号とご注文時のメールアドレスの両方を入力してください。" }, 400);
        }
        const rmaRow = await env.DB.prepare("SELECT order_number, customer_email FROM return_requests WHERE rma_number = ?")
          .bind(rmaNumber)
          .first<{ order_number: string; customer_email: string }>();
        if (!rmaRow) return jsonResponse({ error: "該当する返品・交換申請が見つかりませんでした。" }, 404);
        const isAuthed = Boolean(user && rmaRow.customer_email.toLowerCase() === user.email.toLowerCase());
        const emailOk = Boolean(email && rmaRow.customer_email.toLowerCase() === email);
        if (!isAuthed && !emailOk) {
          return jsonResponse({ error: "返品受付番号とメールアドレスが一致しませんでした。" }, 404);
        }
        const ordRow = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
          .bind(rmaRow.order_number)
          .first<OrderRow>();
        if (!ordRow) return jsonResponse({ error: "関連するご注文が見つかりませんでした。" }, 404);
        const enriched = await enrichOrders(env.DB, [ordRow]);
        return jsonResponse({ orders: enriched, total: 1, offset: 0, limit: 1 });
      }

      // Authenticated user can look up their own production orders (with pagination)
      if (user && !orderNumber) {
        const userEmail = user.email.toLowerCase();
        if (email && email !== userEmail) {
          return jsonResponse({ error: "他のアカウントのメールアドレスでの照会は許可されていません。" }, 403);
        }
        const totalRow = await env.DB.prepare(
          "SELECT COUNT(*) AS cnt FROM orders WHERE COALESCE(is_test, 0) = 0 AND (user_id = ? OR LOWER(customer_email) = ?)"
        )
          .bind(user.id, userEmail)
          .first<{ cnt: number }>();
        const rows = await env.DB.prepare(
          "SELECT * FROM orders WHERE COALESCE(is_test, 0) = 0 AND (user_id = ? OR LOWER(customer_email) = ?) ORDER BY created_at DESC LIMIT ? OFFSET ?"
        )
          .bind(user.id, userEmail, limitParam, offsetParam)
          .all<OrderRow>();
        const enriched = await enrichOrders(env.DB, rows.results || []);
        return jsonResponse({
          orders: enriched,
          total: Number(totalRow?.cnt ?? enriched.length),
          offset: offsetParam,
          limit: limitParam,
        });
      }

      // Unauthenticated lookup REQUIRES BOTH orderNumber AND email (2-factor PII protection)
      if (!orderNumber || (!user && !email)) {
        return jsonResponse(
          { error: "個人情報保護のため、ご注文番号とご注文時のメールアドレスの両方を入力してください。" },
          400
        );
      }
      if (!isValidOrderNumberFormat(orderNumber)) {
        return jsonResponse({ error: "ご注文番号の形式が正しくありません（例：MF-20261226-XXXXXXXX）。" }, 400);
      }
      if (email && !isValidEmail(email)) {
        return jsonResponse({ error: "メールアドレスの形式が正しくありません。" }, 400);
      }

      const row = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<OrderRow>();
      if (!row) {
        return jsonResponse({ error: "ご注文番号またはメールアドレスが一致しませんでした。" }, 404);
      }

      const isAuthedOwner =
        Boolean(user) &&
        (row.user_id === user!.id || row.customer_email.toLowerCase() === user!.email.toLowerCase());
      const matchesEmail = Boolean(email) && row.customer_email.toLowerCase() === email;

      if (!isAuthedOwner && !matchesEmail) {
        return jsonResponse({ error: "ご注文番号またはメールアドレスが一致しませんでした。" }, 404);
      }

      const enriched = await enrichOrders(env.DB, [row]);
      return jsonResponse({ orders: enriched, total: 1, offset: 0, limit: 1 });
    }

    const orderCancelMatch = path.match(/^\/api\/orders\/([A-Z0-9-]+)\/cancel$/i);
    if (method === "POST" && orderCancelMatch) {
      const orderNumber = orderCancelMatch[1].toUpperCase();
      if (!isValidOrderNumberFormat(orderNumber)) {
        return jsonResponse({ error: "ご注文番号の形式が正しくありません。" }, 400);
      }
      const order = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<OrderRow>();
      if (!order) return jsonResponse({ error: "該当するご注文が見つかりません。" }, 404);

      const user = await getSessionUser(request, env);
      const body = (await request.json().catch(() => ({}))) as { email?: string; reason?: unknown };
      const reqEmail = (typeof body.email === "string" ? body.email : "").trim().toLowerCase();
      const isOwner =
        (user && (order.user_id === user.id || order.customer_email.toLowerCase() === user.email.toLowerCase())) ||
        (reqEmail && order.customer_email.toLowerCase() === reqEmail);

      if (!isOwner) {
        return jsonResponse({ error: "ご本人確認のため、ご注文時のメールアドレスを入力またはログインしてください。" }, 403);
      }

      if (body.reason !== undefined && typeof body.reason !== "string") {
        return jsonResponse({ error: "キャンセル理由は文字列で入力してください。" }, 400);
      }
      const rawReason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (body.reason !== undefined && rawReason.length === 0) {
        return jsonResponse({ error: "キャンセル理由をご入力・ご選択ください。" }, 400);
      }
      if (rawReason.length > 500) {
        return jsonResponse({ error: "キャンセル理由は500文字以内でご入力ください。" }, 400);
      }
      const reason = rawReason || "お客様ご自身による発送前キャンセル";

      const cancellableStatuses = ["awaiting_payment", "awaiting_bank_transfer", "awaiting_konbini", "paid"];
      if (!cancellableStatuses.includes(order.status)) {
        return jsonResponse(
          {
            error:
              order.status === "cancelled"
                ? "このご注文はすでにキャンセル済みです。"
                : "すでに検品・梱包または出荷工程へ進んでいるためオンラインキャンセルはできません。商品到着後の返品・交換申請（RMA）をご利用ください。",
          },
          400
        );
      }

      // Enforce 14:00 business-day cancel deadline for paid orders
      if (order.status === "paid" && order.cancel_deadline) {
        const deadlineMs = Date.parse(order.cancel_deadline);
        if (Number.isFinite(deadlineMs) && Date.now() > deadlineMs) {
          return jsonResponse(
            {
              error: `発送前キャンセル締切時刻（${order.cancel_deadline.slice(0, 16).replace("T", " ")} JST）を過ぎたためオンラインキャンセルできません。商品到着後の返品・交換申請（RMA）またはサポート窓口をご利用ください。`,
              code: "CANCEL_DEADLINE_PASSED",
            },
            400
          );
        }
      }

      const cancelResult = await executeOrderCancellation(
        env,
        order,
        reason,
        user?.id || order.customer_email,
        "customer",
        ip
      );

      const updated = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<OrderRow>();
      const [enriched] = updated ? await enrichOrders(env.DB, [updated]) : [];
      return jsonResponse({
        ok: true,
        order: enriched,
        refundedAmount: cancelResult.refundedAmount,
        message:
          cancelResult.refundedAmount > 0
            ? "ご注文をキャンセルし、在庫戻入・返金手続きおよび公式メール送信を完了しました。"
            : "ご入金前のご注文をキャンセルし、在庫戻入およびキャンセル完了メール送信を行いました（ご請求はありません）。",
      });
    }

    const orderReturnMatch = path.match(/^\/api\/orders\/([A-Z0-9-]+)\/returns$/i);
    if (method === "POST" && orderReturnMatch) {
      const orderNumber = orderReturnMatch[1].toUpperCase();
      if (!isValidOrderNumberFormat(orderNumber)) {
        return jsonResponse({ error: "ご注文番号の形式が正しくありません。" }, 400);
      }
      const order = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<OrderRow>();
      if (!order) return jsonResponse({ error: "該当するご注文が見つかりません。" }, 404);

      const user = await getSessionUser(request, env);
      const body = (await request.json()) as {
        email?: string;
        requestType?: string;
        reasonCategory?: string;
        reasonDetail?: unknown;
        items?: Array<{ productId?: string; quantity?: number }>;
      };
      const reqEmail = (typeof body.email === "string" ? body.email : "").trim().toLowerCase();
      const isOwner =
        (user && (order.user_id === user.id || order.customer_email.toLowerCase() === user.email.toLowerCase())) ||
        (reqEmail && order.customer_email.toLowerCase() === reqEmail);

      if (!isOwner) {
        return jsonResponse({ error: "ご本人確認のため、ご注文時のメールアドレスを入力またはログインしてください。" }, 403);
      }
      if (order.status === "cancelled" || order.status === "refunded" || order.status.startsWith("awaiting_")) {
        return jsonResponse({ error: "キャンセル済み・返金済み、またはご入金前のご注文は返品・保証申請の対象外です。" }, 400);
      }
      // Must be shipped or delivered before RMA return/exchange/warranty can be filed!
      if (!["shipped", "delivered"].includes(order.status)) {
        return jsonResponse(
          {
            error:
              order.status === "return_requested"
                ? "このご注文にはすでに返品・交換・保証申請（RMA）が受付済みです。"
                : "出荷完了・お届け前のご注文は返品申請できません。発送前キャンセル手続きをご利用ください。",
          },
          400
        );
      }

      // requestType is REQUIRED — never silently default to defect_exchange!
      const requestType = typeof body.requestType === "string" ? body.requestType.trim() : "";
      if (!requestType || !RMA_TYPE_LABELS[requestType]) {
        return jsonResponse(
          {
            error:
              "申請区分（requestType）を明示指定してください（defect_exchange / defect_refund / customer_return / warranty_1yr）。",
          },
          400
        );
      }

      // Enforce statutory & published return/warranty deadlines based on delivery/shipment date
      const baseAnchorIso = order.delivered_at || order.shipped_at || order.created_at;
      const baseAnchorMs = Date.parse(baseAnchorIso);
      const elapsedDays = Number.isFinite(baseAnchorMs) ? Math.floor((Date.now() - baseAnchorMs) / 86400_000) : 0;
      const maxWindowDays =
        requestType === "defect_exchange" || requestType === "defect_refund"
          ? 14
          : requestType === "customer_return"
            ? 30
            : 365;
      if (elapsedDays > maxWindowDays) {
        const policyLabel =
          maxWindowDays === 14
            ? "初期不良交換・返金（到着後14日以内）"
            : maxWindowDays === 30
              ? "お客様都合の返品・交換（到着後30日以内）"
              : "1年間国内店舗保証（お買い上げ後365日以内）";
        return jsonResponse(
          {
            error: `このご注文は基準日から${elapsedDays}日が経過しており、${policyLabel}の受付期限を超過しています。自然故障の場合は1年間保証またはサポート窓口へご相談ください。`,
            code: "RMA_WINDOW_EXPIRED",
          },
          400
        );
      }

      const rawReasonDetail = typeof body.reasonDetail === "string" ? body.reasonDetail.trim() : "";
      if (rawReasonDetail.length < 5) {
        return jsonResponse({ error: "状況・理由の詳細を5文字以上でご入力ください。" }, 400);
      }
      if (rawReasonDetail.length > 1000) {
        return jsonResponse({ error: "状況・理由の詳細は1,000文字以内でご入力ください。" }, 400);
      }

      const orderedItems = JSON.parse(order.items_json || "[]") as Array<{
        productId: string;
        sku: string;
        name: string;
        variantCode: string;
        variantLabel: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }>;

      // Sum previously requested (non-rejected) RMA quantities per product to prevent over-returning across multiple RMAs
      const priorRmas = await env.DB.prepare(
        "SELECT rma_number, status, requested_items_json FROM return_requests WHERE order_number = ? AND status != 'rejected'"
      )
        .bind(orderNumber)
        .all<{ rma_number: string; status: string; requested_items_json: string }>();

      const activeOpenRma = (priorRmas.results || []).find((r) => ["requested", "approved", "received"].includes(r.status));
      if (activeOpenRma) {
        return jsonResponse(
          { error: `このご注文には現在審査・処理中の返品受付番号（${activeOpenRma.rma_number}）が存在します。完了後に再申請いただくかサポートへご連絡ください。` },
          409
        );
      }

      const alreadyReturnedQty = new Map<string, number>();
      for (const pr of priorRmas.results || []) {
        try {
          const pItems = JSON.parse(pr.requested_items_json || "[]") as Array<{ productId: string; quantity: number }>;
          for (const pi of pItems) {
            alreadyReturnedQty.set(pi.productId, (alreadyReturnedQty.get(pi.productId) || 0) + Number(pi.quantity || 0));
          }
        } catch {
          // ignore malformed
        }
      }

      // Validate requested items (if provided) or evaluate remaining returnable order items
      let targetItems: typeof orderedItems = [];
      if (body.items !== undefined) {
        if (!Array.isArray(body.items) || body.items.length === 0) {
          return jsonResponse({ error: "返品対象商品（items）は1件以上指定してください。" }, 400);
        }
        const seenProdIds = new Set<string>();
        for (const reqIt of body.items) {
          const found = orderedItems.find(
            (oi) => oi.productId === reqIt.productId || oi.sku === reqIt.productId
          );
          if (!found) {
            return jsonResponse(
              { error: `注文に含まれていない商品（${reqIt.productId || ""}）は申請できません。` },
              400
            );
          }
          if (seenProdIds.has(found.productId)) {
            return jsonResponse({ error: `同じ商品（${found.name}）が重複指定されています。数量をまとめて指定してください。` }, 400);
          }
          seenProdIds.add(found.productId);
          const remainingReturnable = Math.max(0, found.quantity - (alreadyReturnedQty.get(found.productId) || 0));
          const rq = reqIt.quantity ?? remainingReturnable;
          if (typeof rq !== "number" || !Number.isInteger(rq) || rq < 1 || rq > remainingReturnable) {
            return jsonResponse(
              {
                error:
                  remainingReturnable === 0
                    ? `「${found.name}」はすでに全数返品・対応済みです。`
                    : `「${found.name}」の返品数量は返品可能残数（1〜${remainingReturnable}点）以内で指定してください。`,
              },
              400
            );
          }
          targetItems.push({ ...found, quantity: rq, lineTotal: found.unitPrice * rq });
        }
      } else {
        for (const oi of orderedItems) {
          const rem = Math.max(0, oi.quantity - (alreadyReturnedQty.get(oi.productId) || 0));
          if (rem > 0) targetItems.push({ ...oi, quantity: rem, lineTotal: oi.unitPrice * rem });
        }
        if (targetItems.length === 0) {
          return jsonResponse({ error: "このご注文の全商品はすでに返品・返金手続き済みです。" }, 409);
        }
      }

      // Check product eligibility (consumables/hygiene excluded from 1-year electronics warranty; hygiene consumables noted)
      for (const ti of targetItems) {
        const prodRow = await env.DB.prepare("SELECT category FROM products WHERE id = ?")
          .bind(ti.productId)
          .first<{ category: string }>();
        const isConsumable = isConsumableOrHygieneProduct(ti.productId, prodRow?.category || "");
        if (requestType === "warranty_1yr" && isConsumable) {
          return jsonResponse(
            {
              error: `「${ti.name}」は消耗品・日用雑貨のため1年間電気製品店舗保証の対象外です（到着後14日以内の初期不良は初期不良交換・返金をご利用ください）。`,
            },
            400
          );
        }
        if (requestType === "customer_return" && isConsumable && /開封|使用済/.test(rawReasonDetail)) {
          return jsonResponse(
            { error: `「${ti.name}」は衛生消耗品のため、開封・使用済みのお客様都合返品はお受けできません。` },
            400
          );
        }
      }

      const todayJst = getJstDateParts(0);
      const rmaNumber = generateHighEntropyCode("RMA");
      const shippingCostBearer = requestType === "customer_return" ? "customer" : "company";

      // Accurate prorating: deduct proportional coupon discount AND points_used; cap at remaining refundable total!
      const selectedItemSubtotal = targetItems.reduce((s, i) => s + i.lineTotal, 0);
      const orderPointsUsed = Number(order.points_used || 0);
      const totalOrderDeduction = order.discount + orderPointsUsed;
      const proportionalDeduction =
        order.subtotal > 0 ? Math.round((totalOrderDeduction * selectedItemSubtotal) / order.subtotal) : 0;
      const remainingRefundable = Math.max(0, order.total - Number(order.refunded_amount || 0));
      const isFullOrderSelected = selectedItemSubtotal >= order.subtotal;

      const estimatedRefundAmount =
        requestType === "defect_refund"
          ? isFullOrderSelected
            ? remainingRefundable
            : Math.min(remainingRefundable, Math.max(0, selectedItemSubtotal - proportionalDeduction))
          : requestType === "customer_return"
            ? Math.min(remainingRefundable, Math.max(0, selectedItemSubtotal - proportionalDeduction))
            : 0;

      const returnDeadline = getBusinessSafeDueDateJst(14).isoDate;

      await env.DB.prepare(`
        INSERT INTO return_requests (
          rma_number, order_number, customer_email, customer_name, request_type,
          reason_category, reason_detail, requested_items_json, refund_amount,
          status, status_label, shipping_cost_bearer, operator_note, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', '申請受付済（返送品検品待ち）', ?, ?, ?, ?)
      `)
        .bind(
          rmaNumber,
          orderNumber,
          order.customer_email,
          order.customer_name,
          requestType,
          (body.reasonCategory || RMA_TYPE_LABELS[requestType]).slice(0, 80),
          rawReasonDetail,
          JSON.stringify(targetItems),
          estimatedRefundAmount,
          shippingCostBearer,
          `返送先：〒272-0127 千葉県市川市塩浜2-18-3 ロジポート市川 3F 株式会社Mono FIELD 返品・検品受付係（返送期限：${returnDeadline}／返送検品完了後に返金確定）`,
          todayJst.isoTimestamp,
          todayJst.isoTimestamp
        )
        .run();

      await env.DB.prepare(`
        UPDATE orders SET status_label = ?, updated_at = ?
        WHERE order_number = ?
      `)
        .bind(
          `${order.status === "delivered" ? "配達完了" : "出荷済"}（RMA申請中：${rmaNumber}）`,
          todayJst.isoTimestamp,
          orderNumber
        )
        .run();

      await dispatchRmaStatusEmail(
        env,
        {
          rmaNumber,
          orderNumber,
          customerName: order.customer_name,
          customerEmail: order.customer_email,
          requestTypeLabel: RMA_TYPE_LABELS[requestType],
          statusLabel: "申請受付済（返送品検品待ち）",
          shippingCostBearer,
          refundAmount: estimatedRefundAmount,
        },
        todayJst.isoTimestamp
      );

      await writeAuditLog(env.DB, {
        actor: user?.email || order.customer_email,
        actorType: "customer",
        action: "rma.requested",
        resourceType: "return_request",
        resourceId: rmaNumber,
        ipAddress: ip,
        detail: { orderNumber, requestType, shippingCostBearer, estimatedRefundAmount },
      });

      const updated = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<OrderRow>();
      const [enriched] = updated ? await enrichOrders(env.DB, [updated]) : [];

      return jsonResponse(
        {
          ok: true,
          rmaNumber,
          returnDeadline,
          returnAddress: "〒272-0127 千葉県市川市塩浜2-18-3 ロジポート市川 3F 株式会社Mono FIELD 返品・検品受付係",
          shippingCostBearer,
          estimatedRefundAmount,
          refundStatus: "pending_return_inspection",
          order: enriched,
          message: `返品・交換・保証申請（受付番号：${rmaNumber}）を受け付けました。返送期限（${returnDeadline}）までに指定窓口へお送りください（返送検品後に返金確定）。`,
        },
        201
      );
    }

    const orderEmailsMatch = path.match(/^\/api\/orders\/([A-Z0-9-]+)\/emails$/i);
    if (method === "GET" && orderEmailsMatch) {
      const orderNo = orderEmailsMatch[1].toUpperCase();
      const order = await env.DB.prepare("SELECT user_id, customer_email FROM orders WHERE order_number = ?")
        .bind(orderNo)
        .first<{ user_id: string | null; customer_email: string }>();
      if (!order) return jsonResponse({ error: "該当するご注文が見つかりません。" }, 404);
      const user = await getSessionUser(request, env);
      const emailParam = (url.searchParams.get("email") || "").trim().toLowerCase();
      const authorized =
        (user && (order.user_id === user.id || order.customer_email.toLowerCase() === user.email.toLowerCase())) ||
        (emailParam && order.customer_email.toLowerCase() === emailParam);
      if (!authorized) {
        return jsonResponse({ error: "メール履歴の閲覧にはご注文時メールアドレスの照合またはログインが必要です。" }, 403);
      }
      const emailMap = await getEmailsForOrders(env.DB, [orderNo]);
      return jsonResponse({ orderNumber: orderNo, emails: emailMap.get(orderNo) || [] });
    }

    // =========================================================================
    // 6. INQUIRIES (Strict category enum, email, order existence, non-emoji body)
    // =========================================================================
    if (method === "POST" && path === "/api/inquiries") {
      const body = (await request.json()) as {
        category?: unknown;
        orderNumber?: unknown;
        name?: unknown;
        email?: unknown;
        phone?: unknown;
        message?: unknown;
      };

      const category = typeof body.category === "string" ? body.category.trim() : "";
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const phone = typeof body.phone === "string" ? body.phone.trim() : "";
      const orderNumber = typeof body.orderNumber === "string" ? body.orderNumber.trim().toUpperCase() : "";
      const message = typeof body.message === "string" ? body.message.trim() : "";

      if (!category || !name || !email || !message) {
        return jsonResponse({ error: "お問い合わせ種別・お名前・メールアドレス・本文はすべて必須です。" }, 400);
      }
      if (!VALID_INQUIRY_CATEGORIES.has(category)) {
        return jsonResponse(
          {
            error: `無効なお問い合わせ種別です。選択可能：${Array.from(VALID_INQUIRY_CATEGORIES).join(" / ")}`,
            allowedValues: Array.from(VALID_INQUIRY_CATEGORIES),
          },
          400
        );
      }
      if (!isValidCustomerName(name)) {
        return jsonResponse({ error: "お名前を正しく入力してください（絵文字不可・60文字以内）。" }, 400);
      }
      if (!isValidEmail(email)) {
        return jsonResponse({ error: "有効なメールアドレスの形式で入力してください。" }, 400);
      }
      if (phone && !isValidJapanesePhone(phone)) {
        return jsonResponse({ error: "電話番号は日本の国内形式（0から始まる10〜11桁）で入力してください。" }, 400);
      }
      if (orderNumber) {
        if (!isValidOrderNumberFormat(orderNumber)) {
          return jsonResponse({ error: "ご注文番号の形式が正しくありません。" }, 400);
        }
        const ordExists = await env.DB.prepare("SELECT 1 AS ok FROM orders WHERE order_number = ?")
          .bind(orderNumber)
          .first<{ ok: number }>();
        if (!ordExists) {
          return jsonResponse({ error: `指定されたご注文番号（${orderNumber}）が見つかりませんでした。番号をご確認のうえ入力してください。` }, 400);
        }
      }
      if (message.length < 5 || message.length > 2000) {
        return jsonResponse({ error: "お問い合わせ本文は5文字以上2,000文字以内で入力してください。" }, 400);
      }
      if (!/[\p{L}\p{N}]/u.test(message)) {
        return jsonResponse({ error: "お問い合わせ本文には記号・絵文字以外の具体的な内容をご入力ください。" }, 400);
      }
      if (/(?:\d[-\s]?){14,16}/.test(message.normalize("NFKC"))) {
        return jsonResponse(
          { error: "セキュリティ保護のため、お問い合わせ本文にクレジットカード番号・口座番号等の長い数列は記載しないでください。" },
          400
        );
      }

      const rl = await checkRateLimit(env.DB, `inquiry:${ip}`, 12, 600);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "短時間に多数のお問い合わせ送信が検出されました。時間をおいてお試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const actorKey = `ip:${await sha256Hex(ip)}`;
      const fp = await sha256Hex(`inq:${email}:${category}:${message.toLowerCase()}`);
      const dedup = await checkDuplicateAndCooldown(env.DB, "inquiry", actorKey, fp, 10, 600);
      if (!dedup.ok) {
        return jsonResponse({ error: dedup.reason || "重複または連続送信が制限されました。" }, 429);
      }

      const isTest = isAuthorizedTestRequest(request, env) ? 1 : 0;
      const todayJst = getJstDateParts(0);
      const ticketNumber = generateHighEntropyCode("INQ");
      // Calculate exact next business day reply estimate (accounting for Saturdays & 12/29-01/03 closure)
      let replyOff = 1;
      while (!isBusinessDayJst(replyOff) && replyOff < 15) replyOff += 1;
      const replyDate = getJstDateParts(replyOff).isoDate;

      await env.DB.prepare(`
        INSERT INTO inquiries (ticket_number, category, order_number, name, email, phone, message, status, created_at, is_test)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'received', ?, ?)
      `)
        .bind(
          ticketNumber,
          category.slice(0, 60),
          orderNumber || null,
          name,
          email,
          phone || null,
          message,
          todayJst.isoTimestamp,
          isTest
        )
        .run();

      return jsonResponse(
        {
          ticketNumber,
          category,
          orderNumber: orderNumber || null,
          replyEstimateDate: replyDate,
          autoReplySent: true,
          attachmentGuide: "写真や領収書等の画像添付が必要な場合は、受付番号を件名に含めて support@monofield.jp 宛にお送りください。",
          createdAt: todayJst.isoTimestamp,
          message: `お問い合わせ（受付番号：${ticketNumber}）を受け付けました。翌営業日（${replyDate}）までに担当オペレーターよりご返信いたします。`,
        },
        201
      );
    }

    // =========================================================================
    // 7. NEWSLETTER (Strict RFC + Disposable Block + Unsubscribe)
    // =========================================================================
    if (method === "POST" && path === "/api/newsletter") {
      const body = (await request.json()) as { email?: unknown };
      const rawEmail = typeof body.email === "string" ? body.email : "";
      if (!isValidEmail(rawEmail, { rejectDisposable: true })) {
        return jsonResponse(
          { error: "有効な半角メールアドレス（空白・使い捨てメール不可）を入力してください。" },
          400
        );
      }
      const email = rawEmail.toLowerCase();

      const existing = await env.DB.prepare("SELECT email FROM newsletter_subscribers WHERE LOWER(email) = ?")
        .bind(email)
        .first<{ email: string }>();
      if (existing) {
        return jsonResponse({
          subscribed: true,
          alreadySubscribed: true,
          message: "このメールアドレスはすでにニュースレターにご登録済みです（特典クーポンは初回登録時に発行済みです）。",
        });
      }

      const todayJst = getJstDateParts(0);
      await env.DB.prepare("INSERT INTO newsletter_subscribers (email, created_at) VALUES (?, ?)")
        .bind(email, todayJst.isoTimestamp)
        .run();

      return jsonResponse(
        {
          subscribed: true,
          alreadySubscribed: false,
          couponCode: "MEMBER3",
          unsubscribeGuide: "配信停止はマイページまたは /api/newsletter/unsubscribe からいつでも行えます。",
          message: "ご登録ありがとうございます。ニュースレター会員特典の3%OFFクーポン（端数切捨・上限¥3,000）が有効になりました。",
        },
        201
      );
    }

    if (method === "POST" && path === "/api/newsletter/unsubscribe") {
      const user = await getSessionUser(request, env);
      const body = (await request.json().catch(() => ({}))) as { email?: unknown };
      const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : user?.email.toLowerCase() || "";
      if (!rawEmail || !isValidEmail(rawEmail)) {
        return jsonResponse({ error: "配信停止する有効なメールアドレスを入力してください。" }, 400);
      }
      const res = await env.DB.prepare("DELETE FROM newsletter_subscribers WHERE LOWER(email) = ?")
        .bind(rawEmail)
        .run();
      const removed = Number(res.meta?.changes || 0) > 0;
      return jsonResponse({
        unsubscribed: true,
        wasSubscribed: removed,
        message: removed
          ? "ニュースレターの配信停止手続きを完了しました。"
          : "指定されたメールアドレスのニュースレター登録は見つかりませんでした。",
      });
    }

    // =========================================================================
    // 8. COMPLIANCE: PRODUCT SAFETY NOTICES & INCIDENT REPORTS
    // =========================================================================
    if (method === "GET" && path === "/api/compliance/safety") {
      const category = (url.searchParams.get("category") || "").trim();
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit") || 50)));
      const [noticesRes, recallRow, reportRow] = await Promise.all([
        env.DB.prepare("SELECT * FROM safety_notices ORDER BY published_at DESC, id DESC").all<{
          id: string;
          category: string;
          severity: "info" | "advisory" | "recall";
          title: string;
          target_products: string;
          summary: string;
          details: string;
          published_at: string;
          status: string;
        }>(),
        env.DB.prepare("SELECT COUNT(*) as cnt FROM safety_notices WHERE severity = 'recall'").first<{ cnt: number }>(),
        env.DB.prepare("SELECT COUNT(*) as cnt FROM safety_reports").first<{ cnt: number }>(),
      ]);

      let notices = (noticesRes.results || []).map((r) => ({
        id: r.id,
        category: r.category,
        severity: r.severity,
        title: r.title,
        targetProducts: r.target_products,
        summary: r.summary,
        details: r.details,
        publishedAt: r.published_at,
        status: r.status,
      }));
      if (category && category !== "すべて") {
        notices = notices.filter((n) => n.category.includes(category));
      }
      if (q) {
        notices = notices.filter((n) =>
          `${n.id} ${n.category} ${n.title} ${n.targetProducts} ${n.summary} ${n.publishedAt} ${n.status}`
            .toLowerCase()
            .includes(q)
        );
      }
      return jsonResponse({
        notices: notices.slice(0, limit),
        total: notices.length,
        recallCount: recallRow?.cnt ?? 0,
        reportCount: reportRow?.cnt ?? 0,
      });
    }

    const safetyDetailMatch = path.match(/^\/api\/compliance\/safety\/(SAF-[0-9-]+)$/i);
    if (method === "GET" && safetyDetailMatch) {
      const noticeId = safetyDetailMatch[1].toUpperCase();
      const r = await env.DB.prepare("SELECT * FROM safety_notices WHERE UPPER(id) = ?")
        .bind(noticeId)
        .first<{
          id: string;
          category: string;
          severity: "info" | "advisory" | "recall";
          title: string;
          target_products: string;
          summary: string;
          details: string;
          published_at: string;
          status: string;
        }>();
      if (!r) return jsonResponse({ error: "指定された安全情報が見つかりません。" }, 404);
      return jsonResponse({
        notice: {
          id: r.id,
          category: r.category,
          severity: r.severity,
          title: r.title,
          targetProducts: r.target_products,
          summary: r.summary,
          details: r.details,
          publishedAt: r.published_at,
          status: r.status,
        },
      });
    }

    if (method === "POST" && path === "/api/compliance/safety/report") {
      const b = (await request.json()) as {
        productName?: unknown;
        orderNumber?: unknown;
        symptomType?: unknown;
        reporterName?: unknown;
        reporterEmail?: unknown;
        reporterPhone?: unknown;
        details?: unknown;
      };
      const productName = typeof b.productName === "string" ? b.productName.trim() : "";
      const orderNumber = typeof b.orderNumber === "string" ? b.orderNumber.trim().toUpperCase() : "";
      const symptomType = typeof b.symptomType === "string" ? b.symptomType.trim() : "";
      const reporterName = typeof b.reporterName === "string" ? b.reporterName.trim() : "";
      const reporterEmail = typeof b.reporterEmail === "string" ? b.reporterEmail.trim().toLowerCase() : "";
      const reporterPhone = typeof b.reporterPhone === "string" ? b.reporterPhone.trim() : "";
      const details = typeof b.details === "string" ? b.details.trim() : "";

      if (!productName || !symptomType || !reporterName || !reporterEmail || !details) {
        return jsonResponse({ error: "必須項目（製品名・事象区分・お名前・メールアドレス・状況）をすべてご入力ください。" }, 400);
      }
      if (!VALID_SAFETY_SYMPTOMS.has(symptomType)) {
        return jsonResponse(
          {
            error: `無効な事象区分です。選択可能：${Array.from(VALID_SAFETY_SYMPTOMS).join(" / ")}`,
            allowedValues: Array.from(VALID_SAFETY_SYMPTOMS),
          },
          400
        );
      }
      // Verify product exists in catalog (unless explicitly reporting general/unspecified)
      if (productName !== "該当製品なし・全般") {
        const prodMatchRow = await env.DB.prepare(
          "SELECT id FROM products WHERE LOWER(id) = ? OR LOWER(sku) = ? OR LOWER(name) LIKE ? LIMIT 1"
        )
          .bind(productName.toLowerCase(), productName.toLowerCase(), `%${productName.toLowerCase().slice(0, 24)}%`)
          .first<{ id: string }>();
        if (!prodMatchRow) {
          return jsonResponse(
            { error: `指定された製品（${productName}）が取扱商品一覧と一致しません。正式商品名・型番を入力するか「該当製品なし・全般」をご指定ください。` },
            400
          );
        }
      }
      if (!isValidCustomerName(reporterName)) {
        return jsonResponse({ error: "お名前を正しく入力してください。" }, 400);
      }
      if (!isValidEmail(reporterEmail)) {
        return jsonResponse({ error: "有効なメールアドレスを入力してください。" }, 400);
      }
      if (reporterPhone && !isValidJapanesePhone(reporterPhone)) {
        return jsonResponse({ error: "電話番号は日本の国内形式（0から始まる10〜11桁）で入力してください。" }, 400);
      }
      if (orderNumber) {
        if (!isValidOrderNumberFormat(orderNumber)) {
          return jsonResponse({ error: "ご注文番号の形式が正しくありません。" }, 400);
        }
        const ordExists = await env.DB.prepare("SELECT 1 AS ok FROM orders WHERE order_number = ?")
          .bind(orderNumber)
          .first<{ ok: number }>();
        if (!ordExists) {
          return jsonResponse({ error: `指定されたご注文番号（${orderNumber}）は存在しません。` }, 400);
        }
      }
      if (details.length < 5 || details.length > 2000 || !/[\p{L}\p{N}]/u.test(details)) {
        return jsonResponse({ error: "状況の詳細は5文字以上2,000文字以内で具体的にご入力ください。" }, 400);
      }

      const rl = await checkRateLimit(env.DB, `safety_report:${ip}`, 10, 600);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "短時間に多数の報告が検出されました。時間をおいてお試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const actorKey = `ip:${await sha256Hex(ip)}`;
      const fp = await sha256Hex(`saf:${reporterEmail}:${productName.toLowerCase()}:${details.toLowerCase()}`);
      const dedup = await checkDuplicateAndCooldown(env.DB, "safety_report", actorKey, fp, 10, 600);
      if (!dedup.ok) {
        return jsonResponse({ error: dedup.reason || "重複または連続報告が制限されました。" }, 429);
      }

      const isTest = isAuthorizedTestRequest(request, env) ? 1 : 0;
      const todayJst = getJstDateParts(0);
      const reportNumber = generateHighEntropyCode("SFR");
      await env.DB.prepare(`
        INSERT INTO safety_reports (report_number, product_name, order_number, symptom_type, reporter_name, reporter_email, reporter_phone, details, status, created_at, is_test)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?)
      `)
        .bind(
          reportNumber,
          productName.slice(0, 120),
          orderNumber || null,
          symptomType.slice(0, 60),
          reporterName.slice(0, 60),
          reporterEmail,
          reporterPhone || null,
          details,
          todayJst.isoTimestamp,
          isTest
        )
        .run();

      return jsonResponse(
        {
          reportNumber,
          createdAt: todayJst.isoTimestamp,
          emergencyContact: "発煙・発火等の緊急事象は24時間監視メール（safety@monofield.jp）へも同時通知されます。",
          message: "製品安全報告を受理しました。品質管理・法令確認室にて最優先で確認のうえご連絡いたします。",
        },
        201
      );
    }

    // =========================================================================
    // 9. COMPLIANCE: EXTERNAL NOTICE BOARD (社外掲示板)
    // =========================================================================
    if (method === "GET" && path === "/api/compliance/board") {
      const category = (url.searchParams.get("category") || "").trim();
      const statusFilter = (url.searchParams.get("status") || "").trim();
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const sort = (url.searchParams.get("sort") || "newest").trim();
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit") || 20)));
      const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));

      const orderClause =
        sort === "upvotes"
          ? "p.is_pinned DESC, p.upvotes DESC, p.created_at DESC, p.id DESC"
          : "p.is_pinned DESC, COALESCE(p.updated_at, p.created_at) DESC, p.created_at DESC, p.id DESC";

      const [rows, repliesAll] = await Promise.all([
        env.DB.prepare(`
          SELECT p.*, COUNT(r.id) AS reply_count, MAX(r.created_at) AS last_reply_at,
                 MAX(CASE WHEN r.is_official = 1 THEN 1 ELSE 0 END) AS has_official_reply
          FROM external_board_posts p
          LEFT JOIN external_board_replies r ON r.post_id = p.id
          WHERE COALESCE(p.is_test, 0) = 0
          GROUP BY p.id
          ORDER BY ${orderClause}
          LIMIT 200
        `).all<{
          id: number;
          category: string;
          title: string;
          body: string;
          author_name: string;
          author_role: string;
          is_official: number;
          is_pinned: number;
          status: "open" | "answered" | "resolved" | "notice";
          upvotes: number;
          report_count: number;
          reply_count: number;
          created_at: string;
          updated_at?: string | null;
          last_reply_at?: string | null;
          has_official_reply?: number;
        }>(),
        env.DB.prepare("SELECT post_id, author_name, body FROM external_board_replies").all<{
          post_id: number;
          author_name: string;
          body: string;
        }>(),
      ]);

      const replyTextMap = new Map<number, string>();
      for (const rep of repliesAll.results || []) {
        replyTextMap.set(rep.post_id, `${replyTextMap.get(rep.post_id) || ""} ${rep.author_name} ${rep.body}`);
      }

      let posts = (rows.results || []).map((r) => {
        const replyCount = Number(r.reply_count || 0);
        const hasOfficialReply = Number(r.has_official_reply || 0) === 1;
        let effectiveStatus = r.status;
        if (r.is_official === 1) {
          effectiveStatus = "notice";
        } else if (hasOfficialReply && effectiveStatus === "open") {
          effectiveStatus = "answered";
        }
        return {
          id: r.id,
          category: r.category,
          title: r.title,
          body: r.body,
          authorName: r.author_name,
          authorRole: r.author_role,
          isOfficial: r.is_official === 1,
          isPinned: r.is_pinned === 1,
          isLocked: r.is_official === 1 && effectiveStatus === "notice",
          status: effectiveStatus,
          upvotes: r.upvotes,
          reportCount: r.report_count,
          replyCount,
          createdAt: r.created_at,
          updatedAt: r.last_reply_at || r.updated_at || r.created_at,
        };
      });

      const categoryCounts: Record<string, number> = {};
      for (const p of posts) {
        categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
      }

      if (category && category !== "すべて") {
        posts = posts.filter((p) => p.category.includes(category));
      }
      if (statusFilter && statusFilter !== "all") {
        posts = posts.filter((p) => p.status === statusFilter);
      }
      if (q) {
        posts = posts.filter((p) => {
          const repText = replyTextMap.get(p.id) || "";
          return `${p.title} ${p.body} ${p.authorName} ${p.category} ${p.status} ${p.createdAt} ${repText}`
            .toLowerCase()
            .includes(q);
        });
      }

      const total = posts.length;
      return jsonResponse({
        posts: posts.slice(offset, offset + limit),
        total,
        offset,
        limit,
        categoryCounts,
      });
    }

    if (method === "POST" && path === "/api/compliance/board") {
      const b = (await request.json()) as {
        category?: unknown;
        title?: unknown;
        body?: unknown;
        authorName?: unknown;
        authorRole?: unknown;
        deleteKey?: unknown;
      };
      const category = typeof b.category === "string" ? b.category.trim() : "";
      const title = typeof b.title === "string" ? b.title.trim() : "";
      const bodyText = typeof b.body === "string" ? b.body.trim() : "";
      const authorName = typeof b.authorName === "string" ? b.authorName.trim() : "";
      const authorRole = typeof b.authorRole === "string" ? b.authorRole.trim() : "お客様";
      const deleteKey = typeof b.deleteKey === "string" ? b.deleteKey.trim() : "";

      if (!category || !VALID_BOARD_CATEGORIES.has(category)) {
        return jsonResponse(
          {
            error: `無効な投稿カテゴリです。選択可能：${Array.from(VALID_BOARD_CATEGORIES).join(" / ")}`,
            allowedValues: Array.from(VALID_BOARD_CATEGORIES),
          },
          400
        );
      }
      if (!title || !bodyText || !authorName) {
        return jsonResponse({ error: "表示名・件名・本文はすべて必須です。" }, 400);
      }
      if (isOfficialImpersonation(authorName, authorRole)) {
        return jsonResponse({ error: "運営・公式を装う表示名または立場は使用できません。" }, 400);
      }
      if (authorName.length > 40) {
        return jsonResponse({ error: "表示名は40文字以内で入力してください。" }, 400);
      }
      if (title.length > 100) {
        return jsonResponse({ error: "件名は100文字以内で入力してください。" }, 400);
      }
      if (bodyText.length < 5 || bodyText.length > 2000) {
        return jsonResponse({ error: "本文は5文字以上2,000文字以内で入力してください。" }, 400);
      }
      const boardPiiErr = detectPublicPiiLeakage(`${title} ${bodyText}`, {
        blockExternalUrls: true,
        contextLabel: "社外掲示板の投稿",
      });
      if (boardPiiErr) {
        return jsonResponse({ error: boardPiiErr }, 400);
      }

      const rl = await checkRateLimit(env.DB, `board_post:${ip}`, 10, 600);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "短時間に多数の掲示板投稿が検出されました。時間をおいてお試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const user = await getSessionUser(request, env);
      const authorKey = user ? `u:${user.id}` : `ip:${await sha256Hex(ip)}`;
      const contentFp = await sha256Hex(`bd:${title.toLowerCase()}:${bodyText.toLowerCase()}`);
      const dedup = await checkDuplicateAndCooldown(env.DB, "board_post", authorKey, contentFp, 10, 600);
      if (!dedup.ok) {
        return jsonResponse({ error: dedup.reason || "重複または連続投稿が制限されました。" }, 429);
      }

      const isTest = isAuthorizedTestRequest(request, env) ? 1 : 0;
      const nowJst = getJstDateParts(0).isoTimestamp;
      const deleteKeyHash = deleteKey ? await sha256Hex(`bdk:${deleteKey}`) : null;
      const res = await env.DB.prepare(`
        INSERT INTO external_board_posts (category, title, body, author_name, author_role, author_key, is_official, is_pinned, status, upvotes, report_count, created_at, updated_at, delete_key_hash, is_test)
        VALUES (?, ?, ?, ?, ?, ?, 0, 0, 'open', 0, 0, ?, ?, ?, ?)
      `)
        .bind(category.slice(0, 40), title, bodyText, authorName, authorRole.slice(0, 30), authorKey, nowJst, nowJst, deleteKeyHash, isTest)
        .run();

      const id = Number(res.meta.last_row_id || 0);
      return jsonResponse(
        {
          post: {
            id,
            category: category.slice(0, 40),
            title,
            body: bodyText,
            authorName,
            authorRole: authorRole.slice(0, 30),
            isOfficial: false,
            isPinned: false,
            isLocked: false,
            status: "open",
            upvotes: 0,
            reportCount: 0,
            replyCount: 0,
            createdAt: nowJst,
            updatedAt: nowJst,
          },
        },
        201
      );
    }

    const boardThreadMatch = path.match(/^\/api\/compliance\/board\/(\d+)$/);
    if (method === "GET" && boardThreadMatch) {
      const postId = Number(boardThreadMatch[1]);
      const pRow = await env.DB.prepare("SELECT * FROM external_board_posts WHERE id = ?")
        .bind(postId)
        .first<{
          id: number;
          category: string;
          title: string;
          body: string;
          author_name: string;
          author_role: string;
          is_official: number;
          is_pinned: number;
          status: "open" | "answered" | "resolved" | "notice";
          upvotes: number;
          report_count: number;
          created_at: string;
          updated_at?: string | null;
        }>();
      if (!pRow) return jsonResponse({ error: "指定されたスレッドが見つかりません。" }, 404);
      const repliesRes = await env.DB.prepare(
        "SELECT * FROM external_board_replies WHERE post_id = ? ORDER BY is_official DESC, created_at ASC, id ASC"
      )
        .bind(postId)
        .all<{
          id: number;
          post_id: number;
          author_name: string;
          author_role: string;
          is_official: number;
          body: string;
          created_at: string;
        }>();
      const replies = (repliesRes.results || []).map((r) => ({
        id: r.id,
        postId: r.post_id,
        authorName: r.author_name,
        authorRole: r.author_role,
        isOfficial: r.is_official === 1,
        body: r.body,
        createdAt: r.created_at,
      }));
      const hasOfficialReply = replies.some((r) => r.isOfficial);
      let effectiveStatus = pRow.status;
      if (pRow.is_official === 1) effectiveStatus = "notice";
      else if (hasOfficialReply && effectiveStatus === "open") effectiveStatus = "answered";
      return jsonResponse({
        post: {
          id: pRow.id,
          category: pRow.category,
          title: pRow.title,
          body: pRow.body,
          authorName: pRow.author_name,
          authorRole: pRow.author_role,
          isOfficial: pRow.is_official === 1,
          isPinned: pRow.is_pinned === 1,
          isLocked: pRow.is_official === 1 && effectiveStatus === "notice",
          status: effectiveStatus,
          upvotes: pRow.upvotes,
          reportCount: pRow.report_count,
          replyCount: replies.length,
          createdAt: pRow.created_at,
          updatedAt: replies[replies.length - 1]?.createdAt || pRow.updated_at || pRow.created_at,
        },
        replies,
      });
    }

    if (method === "DELETE" && boardThreadMatch) {
      const postId = Number(boardThreadMatch[1]);
      const pRow = await env.DB.prepare(
        "SELECT id, is_official, author_key, delete_key_hash FROM external_board_posts WHERE id = ?"
      )
        .bind(postId)
        .first<{ id: number; is_official: number; author_key: string | null; delete_key_hash: string | null }>();
      if (!pRow) return jsonResponse({ error: "投稿が見つかりません。" }, 404);
      if (pRow.is_official === 1) return jsonResponse({ error: "公式お知らせ投稿は削除できません。" }, 403);
      const user = await getSessionUser(request, env);
      const body = (await request.json().catch(() => ({}))) as { deleteKey?: string };
      const reqKey = user ? `u:${user.id}` : `ip:${await sha256Hex(ip)}`;
      const keyHash = body.deleteKey ? await sha256Hex(`bdk:${body.deleteKey.trim()}`) : "";
      const isAuthor =
        (pRow.author_key && pRow.author_key === reqKey) ||
        (pRow.delete_key_hash && keyHash && pRow.delete_key_hash === keyHash);
      if (!isAuthor) {
        return jsonResponse({ error: "ご自身の投稿（または削除キー一致時）のみ削除できます。" }, 403);
      }
      await env.DB.prepare("DELETE FROM external_board_replies WHERE post_id = ?").bind(postId).run();
      await env.DB.prepare("DELETE FROM external_board_posts WHERE id = ?").bind(postId).run();
      return jsonResponse({ deleted: true, id: postId });
    }

    const boardReplyMatch = path.match(/^\/api\/compliance\/board\/(\d+)\/replies$/);
    if (method === "POST" && boardReplyMatch) {
      const postId = Number(boardReplyMatch[1]);
      const parent = await env.DB.prepare("SELECT id, is_official, status FROM external_board_posts WHERE id = ?")
        .bind(postId)
        .first<{ id: number; is_official: number; status: string }>();
      if (!parent) return jsonResponse({ error: "スレッドが見つかりません。" }, 404);
      if (parent.is_official === 1 || parent.status === "notice") {
        return jsonResponse({ error: "公式お知らせスレッドは告知専用のため、返信は受け付けていません。" }, 403);
      }

      const b = (await request.json()) as { authorName?: unknown; authorRole?: unknown; body?: unknown };
      const authorName = typeof b.authorName === "string" ? b.authorName.trim() : "";
      const authorRole = typeof b.authorRole === "string" ? b.authorRole.trim() : "お客様";
      const bodyText = typeof b.body === "string" ? b.body.trim() : "";
      if (!authorName || !bodyText) {
        return jsonResponse({ error: "表示名と返信本文は必須です。" }, 400);
      }
      if (isOfficialImpersonation(authorName, authorRole)) {
        return jsonResponse({ error: "運営・公式を装う表示名または立場は使用できません。" }, 400);
      }
      if (authorName.length > 40) {
        return jsonResponse({ error: "表示名は40文字以内で入力してください。" }, 400);
      }
      if (bodyText.length < 2 || bodyText.length > 1500) {
        return jsonResponse({ error: "返信本文は2文字以上1,500文字以内で入力してください。" }, 400);
      }
      const replyPiiErr = detectPublicPiiLeakage(bodyText, {
        blockExternalUrls: true,
        contextLabel: "社外掲示板の返信",
      });
      if (replyPiiErr) {
        return jsonResponse({ error: replyPiiErr }, 400);
      }
      const rl = await checkRateLimit(env.DB, `board_reply:${ip}`, 15, 600);
      if (!rl.allowed) {
        return jsonResponse(
          { error: "短時間に多数の返信が検出されました。時間をおいてお試しください。" },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const user = await getSessionUser(request, env);
      const actorKey = user ? `u:${user.id}` : `ip:${await sha256Hex(ip)}`;
      const fp = await sha256Hex(`bdr:${postId}:${bodyText.toLowerCase()}`);
      const dedup = await checkDuplicateAndCooldown(env.DB, "board_reply", actorKey, fp, 10, 600);
      if (!dedup.ok) {
        return jsonResponse({ error: dedup.reason || "重複または連続返信が制限されました。" }, 429);
      }

      const nowJst = getJstDateParts(0).isoTimestamp;
      const res = await env.DB.prepare(`
        INSERT INTO external_board_replies (post_id, author_name, author_role, is_official, body, created_at)
        VALUES (?, ?, ?, 0, ?, ?)
      `)
        .bind(postId, authorName, authorRole.slice(0, 30), bodyText, nowJst)
        .run();
      await env.DB.prepare("UPDATE external_board_posts SET updated_at = ? WHERE id = ?")
        .bind(nowJst, postId)
        .run();
      return jsonResponse(
        {
          reply: {
            id: Number(res.meta.last_row_id || 0),
            postId,
            authorName,
            authorRole: authorRole.slice(0, 30),
            isOfficial: false,
            body: bodyText,
            createdAt: nowJst,
          },
        },
        201
      );
    }

    const boardUpvoteMatch = path.match(/^\/api\/compliance\/board\/(\d+)\/upvote$/);
    if (method === "POST" && boardUpvoteMatch) {
      const postId = Number(boardUpvoteMatch[1]);
      const existing = await env.DB.prepare("SELECT upvotes FROM external_board_posts WHERE id = ?")
        .bind(postId)
        .first<{ upvotes: number }>();
      if (!existing) return jsonResponse({ error: "投稿が見つかりません。" }, 404);

      const user = await getSessionUser(request, env);
      const body = (await request.json().catch(() => ({}))) as { voterId?: string; action?: "vote" | "undo" | "toggle" };
      const voterKey = user
        ? `u:${user.id}`
        : `ip:${await sha256Hex(`${ip}:${body.voterId || request.headers.get("X-Mcp-Session-Id") || ""}`)}`;

      if (body.action === "undo" || body.action === "toggle") {
        const del = await env.DB.prepare(
          "DELETE FROM content_votes WHERE target_type = 'board_upvote' AND target_id = ? AND voter_key = ?"
        )
          .bind(postId, voterKey)
          .run();
        if (del.meta && Number(del.meta.changes || 0) > 0) {
          await env.DB.prepare("UPDATE external_board_posts SET upvotes = MAX(0, upvotes - 1) WHERE id = ?")
            .bind(postId)
            .run();
          const row = await env.DB.prepare("SELECT upvotes FROM external_board_posts WHERE id = ?")
            .bind(postId)
            .first<{ upvotes: number }>();
          return jsonResponse({ id: postId, voted: false, upvotes: row?.upvotes ?? Math.max(0, existing.upvotes - 1) });
        }
        if (body.action === "undo") {
          return jsonResponse({ id: postId, voted: false, upvotes: existing.upvotes });
        }
      }

      const voteInsert = await env.DB.prepare(
        "INSERT OR IGNORE INTO content_votes (target_type, target_id, voter_key, created_at) VALUES ('board_upvote', ?, ?, ?)"
      )
        .bind(postId, voterKey, getJstDateParts().isoTimestamp)
        .run();

      if (!voteInsert.meta || Number(voteInsert.meta.changes || 0) === 0) {
        return jsonResponse(
          { error: "この投稿にはすでに賛同済みです。", id: postId, voted: true, upvotes: existing.upvotes },
          409
        );
      }

      await env.DB.prepare("UPDATE external_board_posts SET upvotes = upvotes + 1 WHERE id = ?")
        .bind(postId)
        .run();
      const row = await env.DB.prepare("SELECT upvotes FROM external_board_posts WHERE id = ?")
        .bind(postId)
        .first<{ upvotes: number }>();
      return jsonResponse({ id: postId, voted: true, upvotes: row?.upvotes ?? existing.upvotes + 1 });
    }

    const boardReportMatch = path.match(/^\/api\/compliance\/board\/(\d+)\/report$/);
    if (method === "POST" && boardReportMatch) {
      const postId = Number(boardReportMatch[1]);
      const postRow = await env.DB.prepare(
        "SELECT id, author_key, is_official, status FROM external_board_posts WHERE id = ?"
      )
        .bind(postId)
        .first<{ id: number; author_key: string | null; is_official: number; status: string }>();
      if (!postRow) return jsonResponse({ error: "投稿が見つかりません。" }, 404);
      if (postRow.is_official === 1 || postRow.status === "notice") {
        return jsonResponse({ error: "公式お知らせ投稿は通報対象外です。内容へのご意見はお問い合わせ窓口へご連絡ください。" }, 400);
      }

      const body = (await request.json().catch(() => ({}))) as { reason?: string };
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 120) : "不適切な内容";

      const user = await getSessionUser(request, env);
      const requesterKey = user ? `u:${user.id}` : `ip:${await sha256Hex(ip)}`;
      if (postRow.author_key && postRow.author_key === requesterKey) {
        return jsonResponse({ error: "ご自身の投稿は通報できません。" }, 400);
      }

      const repInsert = await env.DB.prepare(
        "INSERT OR IGNORE INTO content_votes (target_type, target_id, voter_key, created_at) VALUES ('board_report', ?, ?, ?)"
      )
        .bind(postId, requesterKey, getJstDateParts().isoTimestamp)
        .run();
      if (!repInsert.meta || Number(repInsert.meta.changes || 0) === 0) {
        return jsonResponse({ error: "この投稿はすでに通報済みです。" }, 409);
      }

      await env.DB.prepare("UPDATE external_board_posts SET report_count = report_count + 1 WHERE id = ?")
        .bind(postId)
        .run();
      await writeAuditLog(env.DB, {
        actor: user?.email || ip,
        actorType: "customer",
        action: "board.reported",
        resourceType: "board_post",
        resourceId: String(postId),
        ipAddress: ip,
        detail: { reason },
      });
      return jsonResponse({
        id: postId,
        reported: true,
        reason,
        message: "通報を受け付けました。品質管理・コンプライアンス事務局にて内容を確認いたします。",
      });
    }

    // =========================================================================
    // 10. MCP ALIAS (/api/mcp)
    // =========================================================================
    if (path === "/api/mcp") {
      return handleMcpRequest(request, env);
    }

    return jsonResponse({ error: "Not Found" }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: "api_unhandled_error", path, method, error: message }));
    return jsonResponse(
      { error: "サーバー処理中にエラーが発生しました。時間をおいて再度お試しください。" },
      500
    );
  }
}
