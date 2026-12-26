// Mono FIELD — Shared Edge API Handler (Cloudflare Pages Functions & Cloudflare Workers)
// Verifies real Google Sign-In via Firebase Auth RS256 JWKS -> Cloudflare D1 Session Cookie
// Supports server-side auto-saved checkout info for logged-in Google users & live sales rankings

import {
  dispatchOrderOfficialEmails,
  getEmailsForOrders,
  type MailEnv,
  type StoredOrderEmail,
} from "./email";
import { handleMcpRequest } from "./mcp";

export interface ApiEnv extends MailEnv {
  DB: D1Database;
  FIREBASE_PROJECT_ID?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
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
  status: string;
  status_label: string;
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
  shipping_fee: number;
  gift_fee: number;
  payment_fee: number;
  tax_included: number;
  total: number;
  items_json: string;
  created_at: string;
  user_id?: string | null;
  points_earned?: number;
}

interface CartItemInput {
  productId: string;
  variantCode: string;
  variantLabel: string;
  quantity: number;
}

interface CreateOrderInput {
  items: CartItemInput[];
  customer: {
    name: string;
    kana: string;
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
  };
  couponCode?: string;
  payment: {
    method: "credit_card" | "paypay" | "bank_transfer" | "konbini";
    cardNumber?: string;
    cardName?: string;
    cardExp?: string;
    cardCsc?: string;
    installments?: string;
    paypayPhone?: string;
    konbiniStore?: string;
  };
  accountEmail?: string;
}

const BANK_TRANSFER_INFO = {
  bankName: "三菱UFJ銀行",
  bankCode: "0005",
  branchName: "渋谷明治通支店",
  branchCode: "168",
  accountType: "普通",
  accountNumber: "4829103",
  accountHolder: "カ）モノフィールド",
  accountHolderFull: "株式会社Mono FIELD",
};

const VALID_KONBINI_STORES = [
  "セブン-イレブン",
  "ローソン",
  "ファミリーマート",
  "ミニストップ",
  "セイコーマート",
] as const;

const FREE_SHIPPING_THRESHOLD = 3000;
const STANDARD_SHIPPING_FEE = 660;
const OKINAWA_SHIPPING_FEE = 1320;
const GIFT_WRAPPING_FEE = 550;
const KONBINI_FEE = 220;
const MAX_ITEM_QUANTITY = 5;
const POINTS_YEN_PER_POINT = 50;
const SESSION_COOKIE_NAME = "mf_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export function baseHeaders(extra?: Record<string, string>): Headers {
  const h = new Headers({
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) h.set(k, v);
  }
  return h;
}

export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const h = baseHeaders({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  return new Response(JSON.stringify(data), { status, headers: h });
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

async function getSessionUser(request: Request, env: ApiEnv): Promise<UserRow | null> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const nowMs = Date.now();
  const row = await env.DB.prepare(`
    SELECT u.*
    FROM sessions s
    INNER JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `)
    .bind(tokenHash, nowMs)
    .first<UserRow>();
  return row || null;
}

function formatSavedCheckout(row: SavedCheckoutRow | null) {
  if (!row) return null;
  return {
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
    cardNumber: row.card_number || "",
    cardName: row.card_name || "",
    cardExp: row.card_exp || "",
    cardCsc: row.card_csc || "",
    cardInstallments: row.card_installments || "一括払い",
    paypayPhone: row.paypay_phone || "",
    konbiniStore: row.konbini_store || "セブン-イレブン",
    updatedAt: row.updated_at || "",
  };
}

async function getSavedCheckoutForUser(env: ApiEnv, userId: string) {
  const row = await env.DB.prepare("SELECT * FROM user_saved_checkout WHERE user_id = ?")
    .bind(userId)
    .first<SavedCheckoutRow>();
  return formatSavedCheckout(row || null);
}

async function isFirstOrderCouponEligible(
  env: ApiEnv,
  user: UserRow | null,
  email?: string
): Promise<boolean> {
  if (user) {
    if (user.first_coupon_used === 1) return false;
    const prior = await env.DB.prepare(
      "SELECT COUNT(*) as cnt FROM orders WHERE user_id = ? OR LOWER(customer_email) = ?"
    )
      .bind(user.id, user.email.toLowerCase())
      .first<{ cnt: number }>();
    return (prior?.cnt ?? 0) === 0;
  }
  const normalizedEmail = (email || "").trim().toLowerCase();
  if (normalizedEmail) {
    const prior = await env.DB.prepare(
      "SELECT COUNT(*) as cnt FROM orders WHERE LOWER(customer_email) = ?"
    )
      .bind(normalizedEmail)
      .first<{ cnt: number }>();
    return (prior?.cnt ?? 0) === 0;
  }
  return true;
}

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
}> {
  const code = (rawCode || "").trim().toUpperCase();
  if (!code) {
    return { valid: true, code: null, label: "", discount: 0, message: "" };
  }
  if (code === "FIRST150") {
    const eligible = await isFirstOrderCouponEligible(env, user, email);
    if (!eligible) {
      return {
        valid: false,
        code,
        label: "初回ご注文限定 150円OFF",
        discount: 0,
        message: "初回ご注文限定クーポン（FIRST150）は1回限りのご利用となります。",
      };
    }
    const discount = Math.min(150, subtotal);
    return {
      valid: true,
      code,
      label: "初回ご注文限定 150円OFF（1回限り）",
      discount,
      message: "初回ご注文限定 150円OFFクーポンを適用しました。",
    };
  }
  if (code === "MF1000") {
    if (subtotal < 6000) {
      return {
        valid: false,
        code,
        label: "1,000円OFFクーポン",
        discount: 0,
        message: "クーポン「MF1000」は商品小計 6,000円（税込）以上のご注文でご利用いただけます。",
      };
    }
    return {
      valid: true,
      code,
      label: "オンライン限定 1,000円OFF（税込6,000円以上対象）",
      discount: 1000,
      message: "1,000円割引クーポンを適用しました。",
    };
  }
  if (code === "MEMBER3") {
    const discount = Math.floor(subtotal * 0.03);
    return {
      valid: true,
      code,
      label: "ニュースレター会員特典 3%OFF",
      discount,
      message: `3%割引クーポン（-¥${discount.toLocaleString("ja-JP")}）を適用しました。`,
    };
  }
  return {
    valid: false,
    code,
    label: "",
    discount: 0,
    message: "入力されたクーポンコードは無効か、有効期限が切れています。",
  };
}

function formatProduct(row: ProductRow) {
  let images: Array<{ url: string; label: string }> = [{ url: row.image_url, label: "メイン" }];
  if (row.images_json) {
    try {
      const parsed = JSON.parse(row.images_json) as Array<{ url: string; label: string }>;
      if (Array.isArray(parsed) && parsed.length > 0) images = parsed;
    } catch {
      // keep fallback single image
    }
  }
  return {
    id: row.id,
    sku: row.sku,
    brand: row.brand || "",
    name: row.name,
    englishName: row.english_name,
    category: row.category,
    price: row.price,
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
  return {
    orderNumber: row.order_number,
    status: row.status,
    statusLabel: row.status_label,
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
    },
    paymentMethod: row.payment_method,
    paymentMethodLabel: row.payment_method_label,
    paymentDetail: JSON.parse(row.payment_detail_json),
    couponCode: row.coupon_code,
    subtotal: row.subtotal,
    discount: row.discount,
    shippingFee: row.shipping_fee,
    giftFee: row.gift_fee,
    paymentFee: row.payment_fee,
    taxIncluded: row.tax_included,
    total: row.total,
    pointsEarned: Number(row.points_earned ?? calculatePoints(row.subtotal - row.discount)),
    items: JSON.parse(row.items_json),
    createdAt: row.created_at,
  };
}

export async function handleApiRequest(request: Request, env: ApiEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const firebaseProjectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;

  try {
    // =========================================================================
    // 0. REAL GOOGLE ACCOUNT SIGN-IN (Firebase Auth ID Token -> D1 Session)
    // =========================================================================
    if (method === "GET" && path === "/api/auth/me") {
      const user = await getSessionUser(request, env);
      if (!user) {
        return jsonResponse({
          authenticated: false,
          user: null,
          wishlistIds: [],
          firstCouponEligible: true,
          googleConfigured: true,
          savedCheckout: null,
        });
      }
      const [wl, eligible, savedCheckout] = await Promise.all([
        env.DB.prepare("SELECT product_id FROM wishlist WHERE user_id = ?")
          .bind(user.id)
          .all<{ product_id: string }>(),
        isFirstOrderCouponEligible(env, user),
        getSavedCheckoutForUser(env, user.id),
      ]);

      return jsonResponse({
        authenticated: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          picture: user.picture,
          points: user.points,
          firstCouponUsed: user.first_coupon_used === 1,
        },
        wishlistIds: (wl.results || []).map((r) => r.product_id),
        firstCouponEligible: eligible,
        googleConfigured: true,
        savedCheckout,
      });
    }

    if (method === "POST" && path === "/api/auth/firebase") {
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

      const existingByEmail = await env.DB.prepare("SELECT id FROM users WHERE LOWER(email) = ?")
        .bind(normalizedEmail)
        .first<{ id: string }>();
      const userId = existingByEmail?.id || claims.sub;

      await env.DB.prepare(`
        INSERT INTO users (id, email, name, picture, points, first_coupon_used, created_at, last_login_at)
        VALUES (?, ?, ?, ?, 0, 0, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          email = excluded.email,
          name = excluded.name,
          picture = excluded.picture,
          last_login_at = excluded.last_login_at
      `)
        .bind(userId, normalizedEmail, displayName, claims.picture || null, nowJst, nowJst)
        .run();

      await env.DB.prepare(
        "UPDATE orders SET user_id = ? WHERE user_id IS NULL AND LOWER(customer_email) = ?"
      )
        .bind(userId, normalizedEmail)
        .run();

      const rawSessionToken = randomBase64Url(32);
      const tokenHash = await sha256Hex(rawSessionToken);
      const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;

      await env.DB.prepare(
        "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
      )
        .bind(tokenHash, userId, expiresAt, nowJst)
        .run();

      const [savedUser, wl, savedCheckout] = await Promise.all([
        env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first<UserRow>(),
        env.DB.prepare("SELECT product_id FROM wishlist WHERE user_id = ?")
          .bind(userId)
          .all<{ product_id: string }>(),
        getSavedCheckoutForUser(env, userId),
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
                points: savedUser.points,
                firstCouponUsed: savedUser.first_coupon_used === 1,
              }
            : null,
          wishlistIds: (wl.results || []).map((r) => r.product_id),
          firstCouponEligible: eligible,
          googleConfigured: true,
          savedCheckout,
        },
        200,
        {
          "Set-Cookie": buildCookie(SESSION_COOKIE_NAME, rawSessionToken, url, SESSION_MAX_AGE_SECONDS),
        }
      );
    }

    if (method === "POST" && path === "/api/auth/logout") {
      const cookies = parseCookies(request);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (rawToken) {
        const tokenHash = await sha256Hex(rawToken);
        await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
      }
      return jsonResponse(
        { loggedOut: true },
        200,
        { "Set-Cookie": buildCookie(SESSION_COOKIE_NAME, "", url, 0) }
      );
    }

    // =========================================================================
    // 1. ACCOUNT OVERVIEW, SAVED CHECKOUT INFO, WISHLIST, HISTORY & POINTS
    // =========================================================================
    if (method === "GET" && path === "/api/account/saved-checkout") {
      const user = await getSessionUser(request, env);
      if (!user) return jsonResponse({ savedCheckout: null }, 200);
      const savedCheckout = await getSavedCheckoutForUser(env, user.id);
      return jsonResponse({ savedCheckout });
    }

    if (method === "PUT" && path === "/api/account/saved-checkout") {
      const user = await getSessionUser(request, env);
      if (!user) {
        return jsonResponse({ error: "保存設定を更新するにはGoogleアカウントでログインしてください。" }, 401);
      }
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

      const cleanCardDigits =
        b.cardNumber !== undefined
          ? (b.cardNumber || "").replace(/\D/g, "").slice(0, 16)
          : prev?.card_number || "";
      const cleanCsc =
        b.cardCsc !== undefined
          ? (b.cardCsc || "").replace(/\D/g, "").slice(0, 3)
          : prev?.card_csc || "";
      const nowJst = getJstDateParts().isoTimestamp;

      await env.DB.prepare(`
        INSERT INTO user_saved_checkout (
          user_id, customer_name, customer_kana, customer_email, customer_phone,
          postal_code, prefecture, address_line1, address_line2, delivery_time,
          payment_method, card_number, card_name, card_exp, card_csc, card_installments,
          paypay_phone, konbini_store, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
          card_number = excluded.card_number,
          card_name = excluded.card_name,
          card_exp = excluded.card_exp,
          card_csc = excluded.card_csc,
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
          cleanCardDigits,
          (b.cardName !== undefined ? b.cardName : prev?.card_name || "").trim().slice(0, 80),
          (b.cardExp !== undefined ? b.cardExp : prev?.card_exp || "").trim().slice(0, 10),
          cleanCsc,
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

      const savedCheckout = await getSavedCheckoutForUser(env, user.id);
      return jsonResponse({ savedCheckout, message: "お届け先・お支払い情報をサーバーへ保存しました。" });
    }

    if (method === "DELETE" && path === "/api/account/saved-checkout") {
      const user = await getSessionUser(request, env);
      if (!user) return jsonResponse({ error: "ログインが必要です。" }, 401);
      await env.DB.prepare("DELETE FROM user_saved_checkout WHERE user_id = ?").bind(user.id).run();
      return jsonResponse({ deleted: true, savedCheckout: null });
    }

    if (method === "GET" && path === "/api/account/overview") {
      const user = await getSessionUser(request, env);
      if (!user) {
        return jsonResponse({ error: "Googleアカウントでのログインが必要です。" }, 401);
      }

      const [ordersRes, wishlistRes, historyRes, pointTxRes, savedCheckout] = await Promise.all([
        env.DB.prepare(
          "SELECT * FROM orders WHERE user_id = ? OR LOWER(customer_email) = ? ORDER BY created_at DESC LIMIT 50"
        )
          .bind(user.id, user.email.toLowerCase())
          .all<OrderRow>(),
        env.DB.prepare(`
          SELECT p.*, COUNT(r.id) AS review_count, COALESCE(AVG(r.rating), 0) AS avg_rating, w.created_at AS wishlisted_at
          FROM wishlist w
          INNER JOIN products p ON p.id = w.product_id
          LEFT JOIN reviews r ON r.product_id = p.id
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
          LEFT JOIN reviews r ON r.product_id = p.id
          WHERE h.user_id = ?
          GROUP BY p.id
          ORDER BY h.viewed_at DESC
          LIMIT 24
        `)
          .bind(user.id)
          .all<ProductRow & { viewed_at: string }>(),
        env.DB.prepare(
          "SELECT id, order_number, points_delta, reason, created_at FROM point_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 30"
        )
          .bind(user.id)
          .all<{ id: number; order_number: string | null; points_delta: number; reason: string; created_at: string }>(),
        getSavedCheckoutForUser(env, user.id),
      ]);

      const firstCouponEligible = await isFirstOrderCouponEligible(env, user);
      const orderRows = ordersRes.results || [];
      const emailMap = await getEmailsForOrders(
        env.DB,
        orderRows.map((o) => o.order_number)
      );

      return jsonResponse({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          picture: user.picture,
          points: user.points,
          firstCouponEligible,
        },
        orders: orderRows.map((row) => ({
          ...formatOrder(row),
          emails: emailMap.get(row.order_number) || [],
        })),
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
      });
    }

    if (method === "POST" && path === "/api/account/wishlist/toggle") {
      const user = await getSessionUser(request, env);
      if (!user) {
        return jsonResponse({ error: "欲しいものリストをGoogleアカウントへ保存するにはログインが必要です。" }, 401);
      }
      const body = (await request.json()) as { productId?: string };
      const productId = (body.productId || "").trim();
      if (!productId) return jsonResponse({ error: "商品IDが指定されていません。" }, 400);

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
      const body = (await request.json()) as { productId?: string };
      const productId = (body.productId || "").trim();
      if (!productId) return jsonResponse({ error: "商品IDが指定されていません。" }, 400);

      await env.DB.prepare(`
        INSERT INTO browsing_history (user_id, product_id, viewed_at)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id, product_id) DO UPDATE SET viewed_at = excluded.viewed_at
      `)
        .bind(user.id, productId, getJstDateParts().isoTimestamp)
        .run();

      return jsonResponse({ recorded: true });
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
      const rev = await env.DB.prepare("SELECT COUNT(*) as reviewCount FROM reviews").first<{ reviewCount: number }>();
      return jsonResponse({
        status: "ok",
        service: "mono-field",
        products: row?.productCount ?? 0,
        reviews: rev?.reviewCount ?? 0,
        freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
        pointsYenPerPoint: POINTS_YEN_PER_POINT,
        firebaseAuthEnabled: true,
        savedCheckoutEnabled: true,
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
        LEFT JOIN reviews r ON r.product_id = p.id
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
        LEFT JOIN reviews r ON r.product_id = p.id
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

    const productMatch = path.match(/^\/api\/products\/([a-z0-9-]+)$/);
    if (method === "GET" && productMatch) {
      const productId = productMatch[1];
      const productRow = await env.DB.prepare(`
        SELECT
          p.*,
          COUNT(r.id) AS review_count,
          COALESCE(AVG(r.rating), 0) AS avg_rating
        FROM products p
        LEFT JOIN reviews r ON r.product_id = p.id
        WHERE p.id = ?
        GROUP BY p.id
      `)
        .bind(productId)
        .first<ProductRow>();

      if (!productRow) {
        return jsonResponse({ error: "指定された商品が見つかりませんでした。" }, 404);
      }

      const reviewsRes = await env.DB.prepare(`
        SELECT id, product_id, author_name, author_meta, variant_purchased, rating, title, body, verified_purchase, helpful_count, created_at
        FROM reviews
        WHERE product_id = ?
        ORDER BY created_at DESC, id DESC
      `)
        .bind(productId)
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

    const postReviewMatch = path.match(/^\/api\/products\/([a-z0-9-]+)\/reviews$/);
    if (method === "POST" && postReviewMatch) {
      const productId = postReviewMatch[1];
      const exists = await env.DB.prepare("SELECT id, variants_json FROM products WHERE id = ?")
        .bind(productId)
        .first<{ id: string; variants_json: string }>();
      if (!exists) return jsonResponse({ error: "対象の商品が見つかりません。" }, 404);

      const body = (await request.json()) as {
        authorName?: string;
        authorMeta?: string;
        variantPurchased?: string;
        rating?: number;
        title?: string;
        body?: string;
      };

      const authorName = (body.authorName || "").trim().slice(0, 32);
      const authorMeta = (body.authorMeta || "東京都・30代").trim().slice(0, 32);
      const rating = Number(body.rating);
      const title = (body.title || "").trim().slice(0, 80);
      const reviewBody = (body.body || "").trim().slice(0, 1200);
      const variants = JSON.parse(exists.variants_json) as Array<{ label: string }>;
      const variantPurchased = (body.variantPurchased || variants[0]?.label || "").trim().slice(0, 60);

      if (!authorName || !title || !reviewBody || !Number.isInteger(rating) || rating < 1 || rating > 5) {
        return jsonResponse({ error: "ニックネーム・評価（1〜5）・タイトル・本文を正しく入力してください。" }, 400);
      }

      const today = getJstDateParts().isoDate;
      const insertRes = await env.DB.prepare(`
        INSERT INTO reviews (product_id, author_name, author_meta, variant_purchased, rating, title, body, verified_purchase, helpful_count, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
      `)
        .bind(productId, authorName, authorMeta, variantPurchased, rating, title, reviewBody, today)
        .run();

      const insertedId = insertRes.meta?.last_row_id ?? 0;
      return jsonResponse(
        {
          review: {
            id: insertedId,
            productId,
            authorName,
            authorMeta,
            variantPurchased,
            rating,
            title,
            body: reviewBody,
            verifiedPurchase: true,
            helpfulCount: 0,
            createdAt: today,
          },
        },
        201
      );
    }

    const helpfulMatch = path.match(/^\/api\/reviews\/(\d+)\/helpful$/);
    if (method === "POST" && helpfulMatch) {
      const reviewId = Number(helpfulMatch[1]);
      await env.DB.prepare("UPDATE reviews SET helpful_count = helpful_count + 1 WHERE id = ?")
        .bind(reviewId)
        .run();
      const updated = await env.DB.prepare("SELECT helpful_count FROM reviews WHERE id = ?")
        .bind(reviewId)
        .first<{ helpful_count: number }>();
      if (!updated) return jsonResponse({ error: "レビューが見つかりません。" }, 404);
      return jsonResponse({ id: reviewId, helpfulCount: updated.helpful_count });
    }

    // =========================================================================
    // 3. COUPONS
    // =========================================================================
    if (method === "POST" && path === "/api/coupons/validate") {
      const user = await getSessionUser(request, env);
      const body = (await request.json()) as { code?: string; subtotal?: number; email?: string };
      const subtotal = Math.max(0, Number(body.subtotal || 0));
      const result = await evaluateCoupon(env, body.code, subtotal, user, body.email);
      return jsonResponse(result, result.valid ? 200 : 400);
    }

    // =========================================================================
    // 4. ORDERS + LIVE SALES INCREMENT + GOOGLE USER AUTO-SAVE CHECKOUT INFO
    // =========================================================================
    if (method === "POST" && path === "/api/orders") {
      let user = await getSessionUser(request, env);
      const payload = (await request.json()) as CreateOrderInput;
      if (!user && payload.accountEmail?.trim()) {
        user =
          (await env.DB.prepare("SELECT * FROM users WHERE LOWER(email) = ?")
            .bind(payload.accountEmail.trim().toLowerCase())
            .first<UserRow>()) || null;
      }

      if (!Array.isArray(payload.items) || payload.items.length === 0) {
        return jsonResponse({ error: "カートに商品が入っていません。" }, 400);
      }

      const c = payload.customer;
      if (
        !c?.name?.trim() ||
        !c?.email?.trim() ||
        !c?.phone?.trim() ||
        !c?.postalCode?.trim() ||
        !c?.prefecture?.trim() ||
        !c?.addressLine1?.trim()
      ) {
        return jsonResponse({ error: "お届け先情報の必須項目をすべてご入力ください。" }, 400);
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
      }> = [];

      let subtotal = 0;
      for (const item of payload.items) {
        const qty = Math.floor(Number(item.quantity));
        if (!item.productId || qty < 1 || qty > MAX_ITEM_QUANTITY) {
          return jsonResponse(
            { error: `購入数量は1商品につき1〜${MAX_ITEM_QUANTITY}個の範囲で指定してください。` },
            400
          );
        }
        const pRow = await env.DB.prepare(
          "SELECT id, sku, name, price, stock, image_url FROM products WHERE id = ?"
        )
          .bind(item.productId)
          .first<{ id: string; sku: string; name: string; price: number; stock: number; image_url: string }>();
        if (!pRow) {
          return jsonResponse({ error: "存在しない商品が含まれています。" }, 400);
        }
        const lineTotal = pRow.price * qty;
        subtotal += lineTotal;
        resolvedItems.push({
          productId: pRow.id,
          sku: pRow.sku,
          name: pRow.name,
          variantCode: item.variantCode || pRow.sku,
          variantLabel: item.variantLabel || "標準仕様",
          unitPrice: pRow.price,
          quantity: qty,
          lineTotal,
          imageUrl: pRow.image_url,
        });
      }

      const couponCheck = await evaluateCoupon(env, payload.couponCode, subtotal, user, c.email);
      if (payload.couponCode && !couponCheck.valid) {
        return jsonResponse({ error: couponCheck.message }, 400);
      }

      const discount = couponCheck.discount;
      const isOkinawa = c.prefecture.includes("沖縄");
      const shippingFee =
        subtotal >= FREE_SHIPPING_THRESHOLD
          ? 0
          : isOkinawa
            ? OKINAWA_SHIPPING_FEE
            : STANDARD_SHIPPING_FEE;
      const giftFee = payload.delivery?.giftWrapping ? GIFT_WRAPPING_FEE : 0;

      const methodType = payload.payment?.method;
      let paymentFee = 0;
      let status = "paid";
      let statusLabel = "決済完了・発送準備中";
      let paymentMethodLabel = "";
      let paymentDetail: Record<string, unknown> = {};

      let normalizedCardDigits = "";
      let normalizedCardName = "";
      let normalizedCardExp = "";
      let normalizedCardCsc = "";
      let normalizedCardInstallments = "";
      let normalizedPaypayPhone = "";
      let normalizedKonbiniStore = "";

      const todayJst = getJstDateParts(0);
      const dueJst = getJstDateParts(7);
      const orderSuffix = randomDigits(4);
      const orderNumber = `MF-${todayJst.compact}-${orderSuffix}`;

      if (methodType === "credit_card") {
        const rawDigits = (payload.payment.cardNumber || "").replace(/[\s-]/g, "");
        const rawExp = (payload.payment.cardExp || "").trim();
        const rawCsc = (payload.payment.cardCsc || "").trim();
        const cardName = (payload.payment.cardName || "").trim();

        if (!/^\d{14,16}$/.test(rawDigits)) {
          return jsonResponse(
            { error: "カード番号は14〜16桁の半角数字で入力してください（通常16桁・AMEXは15桁）。" },
            400
          );
        }
        const expMatch = rawExp.match(/^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/);
        if (!expMatch) {
          return jsonResponse({ error: "有効期限は MM/YY 形式（例：08/29）で正しく入力してください。" }, 400);
        }
        if (!/^\d{3}$/.test(rawCsc)) {
          return jsonResponse({ error: "セキュリティコードは3桁の半角数字で入力してください。" }, 400);
        }
        if (!cardName) {
          return jsonResponse({ error: "カード名義人を入力してください。" }, 400);
        }

        normalizedCardDigits = rawDigits;
        normalizedCardName = cardName;
        normalizedCardExp = `${expMatch[1]}/${expMatch[2]}`;
        normalizedCardCsc = rawCsc;
        normalizedCardInstallments = payload.payment.installments || "一括払い";

        const brand = detectCardBrand(rawDigits);
        const last4 = rawDigits.slice(-4);
        paymentMethodLabel = `クレジットカード（${brand}）`;
        status = "paid";
        statusLabel = "決済完了・発送準備中";
        paymentDetail = {
          brand,
          maskedNumber: `•••• •••• •••• ${last4}`,
          last4,
          expiry: normalizedCardExp,
          installments: normalizedCardInstallments,
          authCode: `AUTH-${randomAlnum(6)}`,
          paidAt: todayJst.isoTimestamp,
        };
      } else if (methodType === "paypay") {
        normalizedPaypayPhone = (payload.payment.paypayPhone || "").trim();
        paymentMethodLabel = "PayPay（オンライン決済）";
        status = "paid";
        statusLabel = "PayPay決済完了・発送準備中";
        paymentDetail = {
          provider: "PayPay",
          transactionId: `PP-${todayJst.compact}-${randomDigits(6)}`,
          accountHint: normalizedPaypayPhone
            ? `登録番号末尾 ${normalizedPaypayPhone.replace(/\D/g, "").slice(-4) || "連携済"}`
            : "PayPay残高 / クレジット決済",
          paidAt: todayJst.isoTimestamp,
        };
      } else if (methodType === "bank_transfer") {
        paymentMethodLabel = "銀行振込（前払い）";
        status = "awaiting_bank_transfer";
        statusLabel = "ご入金待ち（銀行振込）";
        paymentDetail = {
          ...BANK_TRANSFER_INFO,
          transferReference: `${orderSuffix} ${c.kana.trim() || c.name.trim()}`,
          dueDate: dueJst.isoDate,
        };
      } else if (methodType === "konbini") {
        const store = payload.payment.konbiniStore || "";
        if (!VALID_KONBINI_STORES.includes(store as (typeof VALID_KONBINI_STORES)[number])) {
          return jsonResponse({ error: "お支払い先のコンビニエンスストアを選択してください。" }, 400);
        }
        normalizedKonbiniStore = store;
        paymentFee = KONBINI_FEE;
        paymentMethodLabel = `コンビニ支払い（${store}）`;
        status = "awaiting_konbini";
        statusLabel = `お支払い待ち（${store}）`;
        paymentDetail = {
          storeName: store,
          paymentCode: `${randomDigits(4)}-${randomDigits(4)}-${randomDigits(4)}`,
          confirmationNumber: randomDigits(6),
          dueDate: dueJst.isoDate,
          fee: KONBINI_FEE,
        };
      } else {
        return jsonResponse({ error: "お支払い方法を選択してください。" }, 400);
      }

      const total = Math.max(0, subtotal - discount + shippingFee + giftFee + paymentFee);
      const taxIncluded = Math.floor((total * 10) / 110);
      const pointsEarned = calculatePoints(subtotal - discount);

      await env.DB.prepare(`
        INSERT INTO orders (
          order_number, status, status_label,
          customer_name, customer_kana, customer_email, customer_phone,
          postal_code, prefecture, address_line1, address_line2,
          delivery_date, delivery_time, gift_wrapping,
          payment_method, payment_method_label, payment_detail_json,
          coupon_code, subtotal, discount, shipping_fee, gift_fee, payment_fee, tax_included, total,
          items_json, created_at, user_id, points_earned
        ) VALUES (
          ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?
        )
      `)
        .bind(
          orderNumber,
          status,
          statusLabel,
          c.name.trim(),
          (c.kana || "").trim(),
          c.email.trim().toLowerCase(),
          c.phone.trim(),
          c.postalCode.trim(),
          c.prefecture.trim(),
          c.addressLine1.trim(),
          (c.addressLine2 || "").trim() || null,
          payload.delivery?.date || null,
          payload.delivery?.time || "指定なし（最短お届け）",
          payload.delivery?.giftWrapping ? 1 : 0,
          methodType,
          paymentMethodLabel,
          JSON.stringify(paymentDetail),
          couponCheck.code,
          subtotal,
          discount,
          shippingFee,
          giftFee,
          paymentFee,
          taxIncluded,
          total,
          JSON.stringify(resolvedItems),
          todayJst.isoTimestamp,
          user?.id || null,
          pointsEarned
        )
        .run();

      // Update logged-in Google user's points, first coupon, AND auto-save shipping & payment info!
      if (user) {
        const markFirstUsed = couponCheck.code === "FIRST150" ? 1 : user.first_coupon_used;
        await env.DB.prepare("UPDATE users SET points = points + ?, first_coupon_used = ? WHERE id = ?")
          .bind(pointsEarned, markFirstUsed, user.id)
          .run();

        if (pointsEarned > 0) {
          await env.DB.prepare(
            "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
          )
            .bind(
              user.id,
              orderNumber,
              pointsEarned,
              "ご注文購入ポイント付与（50円につき1pt）",
              todayJst.isoTimestamp
            )
            .run();
        }

        // Preserve existing saved card/PayPay/konbini details if user checked out with a different payment method
        const prevSaved = await env.DB.prepare("SELECT * FROM user_saved_checkout WHERE user_id = ?")
          .bind(user.id)
          .first<SavedCheckoutRow>();

        await env.DB.prepare(`
          INSERT INTO user_saved_checkout (
            user_id, customer_name, customer_kana, customer_email, customer_phone,
            postal_code, prefecture, address_line1, address_line2, delivery_time,
            payment_method, card_number, card_name, card_exp, card_csc, card_installments,
            paypay_phone, konbini_store, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
            card_number = excluded.card_number,
            card_name = excluded.card_name,
            card_exp = excluded.card_exp,
            card_csc = excluded.card_csc,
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
            c.postalCode.trim(),
            c.prefecture.trim(),
            c.addressLine1.trim(),
            (c.addressLine2 || "").trim(),
            payload.delivery?.time || "指定なし（最短お届け）",
            methodType,
            normalizedCardDigits || prevSaved?.card_number || "",
            normalizedCardName || prevSaved?.card_name || "",
            normalizedCardExp || prevSaved?.card_exp || "",
            normalizedCardCsc || prevSaved?.card_csc || "",
            normalizedCardInstallments || prevSaved?.card_installments || "一括払い",
            normalizedPaypayPhone || prevSaved?.paypay_phone || "",
            normalizedKonbiniStore || prevSaved?.konbini_store || "セブン-イレブン",
            todayJst.isoTimestamp
          )
          .run();
      }

      // Decrement stock AND increment real-time sales_count for live rankings
      for (const item of resolvedItems) {
        await env.DB.prepare(
          "UPDATE products SET stock = CASE WHEN stock - ? > 1 THEN stock - ? ELSE 1 END, sales_count = sales_count + ? WHERE id = ?"
        )
          .bind(item.quantity, item.quantity, item.quantity, item.productId)
          .run();
      }

      const saved = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<OrderRow>();

      const formattedOrder = saved ? formatOrder(saved) : null;
      let dispatchedEmails: StoredOrderEmail[] = [];
      if (formattedOrder) {
        // Dispatch TWO official Mono FIELD emails strictly to the checkout-registered customer email
        // (NOT the Google login email): (1) Detailed Invoice & Guidelines (2) Returns, Refunds & 1-Yr Warranty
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
      }

      return jsonResponse(
        { order: formattedOrder ? { ...formattedOrder, emails: dispatchedEmails } : null },
        201
      );
    }

    // =========================================================================
    // 5. ORDER LOOKUP & DISPATCHED OFFICIAL EMAILS
    // =========================================================================
    if (method === "GET" && path === "/api/orders/lookup") {
      const orderNumber = (url.searchParams.get("orderNumber") || "").trim().toUpperCase();
      const email = (url.searchParams.get("email") || "").trim().toLowerCase();

      if (!orderNumber && !email) {
        return jsonResponse({ error: "ご注文番号またはメールアドレスを入力してください。" }, 400);
      }

      if (orderNumber) {
        const row = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
          .bind(orderNumber)
          .first<OrderRow>();
        if (!row) return jsonResponse({ error: "該当するご注文が見つかりませんでした。" }, 404);
        if (email && row.customer_email.toLowerCase() !== email) {
          return jsonResponse({ error: "ご注文番号とメールアドレスが一致しませんでした。" }, 404);
        }
        const emailMap = await getEmailsForOrders(env.DB, [row.order_number]);
        return jsonResponse({
          orders: [{ ...formatOrder(row), emails: emailMap.get(row.order_number) || [] }],
        });
      }

      const rows = await env.DB.prepare(
        "SELECT * FROM orders WHERE LOWER(customer_email) = ? ORDER BY created_at DESC LIMIT 20"
      )
        .bind(email)
        .all<OrderRow>();
      if (!rows.results || rows.results.length === 0) {
        return jsonResponse({ error: "このメールアドレスに紐づくご注文履歴が見つかりませんでした。" }, 404);
      }
      const emailMap = await getEmailsForOrders(
        env.DB,
        rows.results.map((r) => r.order_number)
      );
      return jsonResponse({
        orders: rows.results.map((r) => ({ ...formatOrder(r), emails: emailMap.get(r.order_number) || [] })),
      });
    }

    const orderEmailsMatch = path.match(/^\/api\/orders\/([A-Z0-9-]+)\/emails$/i);
    if (method === "GET" && orderEmailsMatch) {
      const orderNo = orderEmailsMatch[1].toUpperCase();
      const emailMap = await getEmailsForOrders(env.DB, [orderNo]);
      return jsonResponse({ orderNumber: orderNo, emails: emailMap.get(orderNo) || [] });
    }

    // =========================================================================
    // 6. INQUIRIES
    // =========================================================================
    if (method === "POST" && path === "/api/inquiries") {
      const body = (await request.json()) as {
        category?: string;
        orderNumber?: string;
        name?: string;
        email?: string;
        phone?: string;
        message?: string;
      };

      const category = (body.category || "").trim();
      const name = (body.name || "").trim();
      const email = (body.email || "").trim().toLowerCase();
      const message = (body.message || "").trim();

      if (!category || !name || !email || !message) {
        return jsonResponse({ error: "お問い合わせ種別・お名前・メールアドレス・本文は必須です。" }, 400);
      }

      const todayJst = getJstDateParts(0);
      const ticketNumber = `INQ-${todayJst.compact}-${randomDigits(4)}`;

      await env.DB.prepare(`
        INSERT INTO inquiries (ticket_number, category, order_number, name, email, phone, message, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'received', ?)
      `)
        .bind(
          ticketNumber,
          category.slice(0, 60),
          (body.orderNumber || "").trim().slice(0, 40) || null,
          name.slice(0, 60),
          email.slice(0, 120),
          (body.phone || "").trim().slice(0, 30) || null,
          message.slice(0, 3000),
          todayJst.isoTimestamp
        )
        .run();

      return jsonResponse(
        {
          ticketNumber,
          createdAt: todayJst.isoTimestamp,
          message: "お問い合わせを受け付けました。原則1営業日以内に担当オペレーターよりご返信いたします。",
        },
        201
      );
    }

    // =========================================================================
    // 7. NEWSLETTER
    // =========================================================================
    if (method === "POST" && path === "/api/newsletter") {
      const body = (await request.json()) as { email?: string };
      const email = (body.email || "").trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: "有効なメールアドレスを入力してください。" }, 400);
      }

      const todayJst = getJstDateParts(0);
      await env.DB.prepare(
        "INSERT OR IGNORE INTO newsletter_subscribers (email, created_at) VALUES (?, ?)"
      )
        .bind(email, todayJst.isoTimestamp)
        .run();

      return jsonResponse({
        subscribed: true,
        couponCode: "MEMBER3",
        message: "ご登録ありがとうございます。オンラインストアで使える3%OFFクーポン「MEMBER3」を発行いたしました。",
      });
    }

    // =========================================================================
    // 8. COMPLIANCE: PRODUCT SAFETY NOTICES & INCIDENT REPORTS
    // =========================================================================
    if (method === "GET" && path === "/api/compliance/safety") {
      const category = (url.searchParams.get("category") || "").trim();
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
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
        notices = notices.filter((n) => n.category === category);
      }
      if (q) {
        notices = notices.filter((n) =>
          `${n.id} ${n.category} ${n.title} ${n.targetProducts} ${n.summary} ${n.details}`
            .toLowerCase()
            .includes(q)
        );
      }
      return jsonResponse({
        notices,
        recallCount: recallRow?.cnt ?? 0,
        reportCount: reportRow?.cnt ?? 0,
      });
    }

    if (method === "POST" && path === "/api/compliance/safety/report") {
      const b = (await request.json()) as {
        productName?: string;
        orderNumber?: string;
        symptomType?: string;
        reporterName?: string;
        reporterEmail?: string;
        reporterPhone?: string;
        details?: string;
      };
      const productName = (b.productName || "").trim();
      const symptomType = (b.symptomType || "").trim();
      const reporterName = (b.reporterName || "").trim();
      const reporterEmail = (b.reporterEmail || "").trim().toLowerCase();
      const details = (b.details || "").trim();
      if (!productName || !symptomType || !reporterName || !reporterEmail || !details) {
        return jsonResponse({ error: "必須項目（製品名・事象区分・お名前・メールアドレス・状況）をご入力ください。" }, 400);
      }
      const todayJst = getJstDateParts(0);
      const reportNumber = `PS-${todayJst.compact}-${randomDigits(4)}`;
      await env.DB.prepare(`
        INSERT INTO safety_reports (report_number, product_name, order_number, symptom_type, reporter_name, reporter_email, reporter_phone, details, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'received', ?)
      `)
        .bind(
          reportNumber,
          productName.slice(0, 120),
          (b.orderNumber || "").trim().slice(0, 40) || null,
          symptomType.slice(0, 60),
          reporterName.slice(0, 60),
          reporterEmail.slice(0, 120),
          (b.reporterPhone || "").trim().slice(0, 30) || null,
          details.slice(0, 3000),
          todayJst.isoTimestamp
        )
        .run();

      return jsonResponse(
        {
          reportNumber,
          createdAt: todayJst.isoTimestamp,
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
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const sort = (url.searchParams.get("sort") || "newest").trim();
      const orderClause =
        sort === "upvotes"
          ? "p.is_pinned DESC, p.upvotes DESC, p.created_at DESC"
          : "p.is_pinned DESC, p.created_at DESC";

      const rows = await env.DB.prepare(`
        SELECT p.*, COUNT(r.id) AS reply_count
        FROM external_board_posts p
        LEFT JOIN external_board_replies r ON r.post_id = p.id
        GROUP BY p.id
        ORDER BY ${orderClause}
        LIMIT 100
      `).all<{
        id: number;
        category: string;
        title: string;
        body: string;
        author_name: string;
        author_role: string;
        is_official: number;
        is_pinned: number;
        status: "open" | "answered" | "resolved";
        upvotes: number;
        report_count: number;
        reply_count: number;
        created_at: string;
      }>();

      let posts = (rows.results || []).map((r) => ({
        id: r.id,
        category: r.category,
        title: r.title,
        body: r.body,
        authorName: r.author_name,
        authorRole: r.author_role,
        isOfficial: r.is_official === 1,
        isPinned: r.is_pinned === 1,
        status: r.status,
        upvotes: r.upvotes,
        reportCount: r.report_count,
        replyCount: Number(r.reply_count || 0),
        createdAt: r.created_at,
      }));
      if (category && category !== "すべて") posts = posts.filter((p) => p.category === category);
      if (q) posts = posts.filter((p) => `${p.title} ${p.body} ${p.authorName} ${p.category}`.toLowerCase().includes(q));
      return jsonResponse({ posts });
    }

    if (method === "POST" && path === "/api/compliance/board") {
      const b = (await request.json()) as {
        category?: string;
        title?: string;
        body?: string;
        authorName?: string;
        authorRole?: string;
      };
      const category = (b.category || "ご利用相談・情報共有").trim().slice(0, 40);
      const title = (b.title || "").trim().slice(0, 100);
      const bodyText = (b.body || "").trim().slice(0, 2000);
      const authorName = (b.authorName || "").trim().slice(0, 40);
      const authorRole = (b.authorRole || "お客様").trim().slice(0, 30);
      if (!title || !bodyText || !authorName) {
        return jsonResponse({ error: "表示名・件名・本文はすべて必須です。" }, 400);
      }
      const nowJst = getJstDateParts(0).isoTimestamp;
      const res = await env.DB.prepare(`
        INSERT INTO external_board_posts (category, title, body, author_name, author_role, is_official, is_pinned, status, upvotes, report_count, created_at)
        VALUES (?, ?, ?, ?, ?, 0, 0, 'open', 0, 0, ?)
      `)
        .bind(category, title, bodyText, authorName, authorRole, nowJst)
        .run();

      const id = Number(res.meta.last_row_id || 0);
      return jsonResponse(
        {
          post: {
            id,
            category,
            title,
            body: bodyText,
            authorName,
            authorRole,
            isOfficial: false,
            isPinned: false,
            status: "open",
            upvotes: 0,
            reportCount: 0,
            replyCount: 0,
            createdAt: nowJst,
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
          status: "open" | "answered" | "resolved";
          upvotes: number;
          report_count: number;
          created_at: string;
        }>();
      if (!pRow) return jsonResponse({ error: "指定されたスレッドが見つかりません。" }, 404);
      const repliesRes = await env.DB.prepare(
        "SELECT * FROM external_board_replies WHERE post_id = ? ORDER BY created_at ASC, id ASC"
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
          status: pRow.status,
          upvotes: pRow.upvotes,
          reportCount: pRow.report_count,
          replyCount: replies.length,
          createdAt: pRow.created_at,
        },
        replies,
      });
    }

    const boardReplyMatch = path.match(/^\/api\/compliance\/board\/(\d+)\/replies$/);
    if (method === "POST" && boardReplyMatch) {
      const postId = Number(boardReplyMatch[1]);
      const exists = await env.DB.prepare("SELECT id FROM external_board_posts WHERE id = ?")
        .bind(postId)
        .first();
      if (!exists) return jsonResponse({ error: "スレッドが見つかりません。" }, 404);
      const b = (await request.json()) as { authorName?: string; authorRole?: string; body?: string };
      const authorName = (b.authorName || "").trim().slice(0, 40);
      const authorRole = (b.authorRole || "お客様").trim().slice(0, 30);
      const bodyText = (b.body || "").trim().slice(0, 1500);
      if (!authorName || !bodyText) {
        return jsonResponse({ error: "表示名と返信本文は必須です。" }, 400);
      }
      const nowJst = getJstDateParts(0).isoTimestamp;
      const res = await env.DB.prepare(`
        INSERT INTO external_board_replies (post_id, author_name, author_role, is_official, body, created_at)
        VALUES (?, ?, ?, 0, ?, ?)
      `)
        .bind(postId, authorName, authorRole, bodyText, nowJst)
        .run();
      return jsonResponse(
        {
          reply: {
            id: Number(res.meta.last_row_id || 0),
            postId,
            authorName,
            authorRole,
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
      await env.DB.prepare("UPDATE external_board_posts SET upvotes = upvotes + 1 WHERE id = ?")
        .bind(postId)
        .run();
      const row = await env.DB.prepare("SELECT upvotes FROM external_board_posts WHERE id = ?")
        .bind(postId)
        .first<{ upvotes: number }>();
      if (!row) return jsonResponse({ error: "投稿が見つかりません。" }, 404);
      return jsonResponse({ id: postId, upvotes: row.upvotes });
    }

    const boardReportMatch = path.match(/^\/api\/compliance\/board\/(\d+)\/report$/);
    if (method === "POST" && boardReportMatch) {
      const postId = Number(boardReportMatch[1]);
      await env.DB.prepare("UPDATE external_board_posts SET report_count = report_count + 1 WHERE id = ?")
        .bind(postId)
        .run();
      return jsonResponse({
        id: postId,
        reported: true,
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
