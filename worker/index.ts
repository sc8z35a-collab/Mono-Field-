// Mono FIELD — Cloudflare Worker API & Edge Handler
// Uses generated `Env` from worker-configuration.d.ts (DB: D1Database)
// Optional Worker Secrets (never stored in wrangler.jsonc): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET

type WorkerEnv = Env & {
  ASSETS?: Fetcher;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
};

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  english_name: string;
  category: string;
  price: number;
  release_date: string;
  stock: number;
  image_url: string;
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
const OAUTH_STATE_COOKIE_NAME = "mf_oauth_state";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function baseHeaders(extra?: Record<string, string>): Headers {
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

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function pkceChallengeS256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const bytes = new Uint8Array(digest);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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

function buildCookie(
  name: string,
  value: string,
  requestUrl: URL,
  maxAge: number
): string {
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

async function getSessionUser(request: Request, env: WorkerEnv): Promise<UserRow | null> {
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

async function isFirstOrderCouponEligible(
  env: WorkerEnv,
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
  env: WorkerEnv,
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
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    englishName: row.english_name,
    category: row.category,
    price: row.price,
    releaseDate: row.release_date,
    stock: row.stock,
    imageUrl: row.image_url,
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

function safeReturnTo(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/account";
  return raw;
}

async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  console.log(JSON.stringify({ event: "api_request", method, path }));

  // =========================================================================
  // 0. GOOGLE OAUTH 2.0 AUTHENTICATION (Real Google Sign-In & Logout)
  // =========================================================================
  if (method === "GET" && path === "/api/auth/me") {
    const user = await getSessionUser(request, env);
    const googleConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
    if (!user) {
      return jsonResponse({
        authenticated: false,
        user: null,
        wishlistIds: [],
        firstCouponEligible: true,
        googleConfigured,
      });
    }
    const wl = await env.DB.prepare("SELECT product_id FROM wishlist WHERE user_id = ?")
      .bind(user.id)
      .all<{ product_id: string }>();
    const eligible = await isFirstOrderCouponEligible(env, user);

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
      googleConfigured,
    });
  }

  if (method === "GET" && path === "/api/auth/google/login") {
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      const fallbackUrl = new URL("/account", url.origin);
      fallbackUrl.searchParams.set("auth_notice", "google_unconfigured");
      return Response.redirect(fallbackUrl.toString(), 302);
    }

    const state = randomBase64Url(24);
    const codeVerifier = randomBase64Url(48);
    const codeChallenge = await pkceChallengeS256(codeVerifier);
    const redirectUri = `${url.origin}/api/auth/google/callback`;

    const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    googleAuthUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
    googleAuthUrl.searchParams.set("response_type", "code");
    googleAuthUrl.searchParams.set("scope", "openid email profile");
    googleAuthUrl.searchParams.set("state", state);
    googleAuthUrl.searchParams.set("code_challenge", codeChallenge);
    googleAuthUrl.searchParams.set("code_challenge_method", "S256");
    googleAuthUrl.searchParams.set("prompt", "select_account");

    const statePayload = JSON.stringify({ state, codeVerifier, returnTo });
    const headers = baseHeaders({
      Location: googleAuthUrl.toString(),
      "Set-Cookie": buildCookie(OAUTH_STATE_COOKIE_NAME, statePayload, url, 600),
    });
    return new Response(null, { status: 302, headers });
  }

  if (method === "GET" && path === "/api/auth/google/callback") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return Response.redirect(`${url.origin}/account?auth_notice=google_unconfigured`, 302);
    }

    const code = url.searchParams.get("code");
    const returnedState = url.searchParams.get("state");
    const oauthError = url.searchParams.get("error");
    const cookies = parseCookies(request);
    const clearStateCookie = buildCookie(OAUTH_STATE_COOKIE_NAME, "", url, 0);

    if (oauthError || !code || !returnedState || !cookies[OAUTH_STATE_COOKIE_NAME]) {
      const h = baseHeaders({
        Location: `${url.origin}/account?auth_notice=cancelled`,
        "Set-Cookie": clearStateCookie,
      });
      return new Response(null, { status: 302, headers: h });
    }

    let parsedState: { state: string; codeVerifier: string; returnTo: string };
    try {
      parsedState = JSON.parse(cookies[OAUTH_STATE_COOKIE_NAME]);
    } catch {
      const h = baseHeaders({
        Location: `${url.origin}/account?auth_notice=invalid_state`,
        "Set-Cookie": clearStateCookie,
      });
      return new Response(null, { status: 302, headers: h });
    }

    if (parsedState.state !== returnedState) {
      const h = baseHeaders({
        Location: `${url.origin}/account?auth_notice=invalid_state`,
        "Set-Cookie": clearStateCookie,
      });
      return new Response(null, { status: 302, headers: h });
    }

    const redirectUri = `${url.origin}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: parsedState.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      console.error(JSON.stringify({ event: "google_token_exchange_failed", status: tokenRes.status }));
      const h = baseHeaders({
        Location: `${url.origin}/account?auth_notice=auth_failed`,
        "Set-Cookie": clearStateCookie,
      });
      return new Response(null, { status: 302, headers: h });
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      const h = baseHeaders({
        Location: `${url.origin}/account?auth_notice=auth_failed`,
        "Set-Cookie": clearStateCookie,
      });
      return new Response(null, { status: 302, headers: h });
    }

    const userInfoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!userInfoRes.ok) {
      const h = baseHeaders({
        Location: `${url.origin}/account?auth_notice=auth_failed`,
        "Set-Cookie": clearStateCookie,
      });
      return new Response(null, { status: 302, headers: h });
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };
    if (!profile.sub || !profile.email) {
      const h = baseHeaders({
        Location: `${url.origin}/account?auth_notice=auth_failed`,
        "Set-Cookie": clearStateCookie,
      });
      return new Response(null, { status: 302, headers: h });
    }

    const nowJst = getJstDateParts().isoTimestamp;
    const normalizedEmail = profile.email.toLowerCase();
    const displayName = profile.name || normalizedEmail.split("@")[0];

    await env.DB.prepare(`
      INSERT INTO users (id, email, name, picture, points, first_coupon_used, created_at, last_login_at)
      VALUES (?, ?, ?, ?, 0, 0, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        email = excluded.email,
        name = excluded.name,
        picture = excluded.picture,
        last_login_at = excluded.last_login_at
    `)
      .bind(profile.sub, normalizedEmail, displayName, profile.picture || null, nowJst, nowJst)
      .run();

    // Link any previous guest orders matching this verified Google email
    await env.DB.prepare(
      "UPDATE orders SET user_id = ? WHERE user_id IS NULL AND LOWER(customer_email) = ?"
    )
      .bind(profile.sub, normalizedEmail)
      .run();

    // Create cryptographically secure session
    const rawSessionToken = randomBase64Url(32);
    const tokenHash = await sha256Hex(rawSessionToken);
    const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;

    await env.DB.prepare(
      "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
    )
      .bind(tokenHash, profile.sub, expiresAt, nowJst)
      .run();

    const dest = safeReturnTo(parsedState.returnTo);
    const headers = baseHeaders({ Location: `${url.origin}${dest}` });
    headers.append("Set-Cookie", clearStateCookie);
    headers.append("Set-Cookie", buildCookie(SESSION_COOKIE_NAME, rawSessionToken, url, SESSION_MAX_AGE_SECONDS));
    return new Response(null, { status: 302, headers });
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
  // 1. ACCOUNT OVERVIEW, WISHLIST (HEART), BROWSING HISTORY & POINTS
  // =========================================================================
  if (method === "GET" && path === "/api/account/overview") {
    const user = await getSessionUser(request, env);
    if (!user) {
      return jsonResponse({ error: "Googleアカウントでのログインが必要です。" }, 401);
    }

    const [ordersRes, wishlistRes, historyRes, pointTxRes] = await Promise.all([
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
        LIMIT 20
      `)
        .bind(user.id)
        .all<ProductRow & { viewed_at: string }>(),
      env.DB.prepare(
        "SELECT id, order_number, points_delta, reason, created_at FROM point_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 30"
      )
        .bind(user.id)
        .all<{ id: number; order_number: string | null; points_delta: number; reason: string; created_at: string }>(),
    ]);

    const firstCouponEligible = await isFirstOrderCouponEligible(env, user);

    return jsonResponse({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        picture: user.picture,
        points: user.points,
        firstCouponEligible,
      },
      orders: (ordersRes.results || []).map(formatOrder),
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
    });
  }

  if (method === "POST" && path === "/api/account/wishlist/toggle") {
    const user = await getSessionUser(request, env);
    if (!user) {
      return jsonResponse({ error: "欲しいものリストをGoogleアカウントへ保存するにはログインが必要です。" }, 401);
    }
    const body = (await request.json()) as { productId?: string };
    const productId = (body.productId || "").trim();
    if (!productId) return jsonResponse({ error: "製品IDが指定されていません。" }, 400);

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
    if (!productId) return jsonResponse({ error: "製品IDが指定されていません。" }, 400);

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
  // 2. HEALTH CHECK & CATALOG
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
      googleOAuthConfigured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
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
      return jsonResponse({ error: "指定された製品が見つかりませんでした。" }, 404);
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
    if (!exists) return jsonResponse({ error: "対象の製品が見つかりません。" }, 404);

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
  // 3. COUPONS (FIRST150 one-time auto-selectable, MF1000 >=6000, MEMBER3 3%)
  // =========================================================================
  if (method === "POST" && path === "/api/coupons/validate") {
    const user = await getSessionUser(request, env);
    const body = (await request.json()) as { code?: string; subtotal?: number; email?: string };
    const subtotal = Math.max(0, Number(body.subtotal || 0));
    const result = await evaluateCoupon(env, body.code, subtotal, user, body.email);
    return jsonResponse(result, result.valid ? 200 : 400);
  }

  // =========================================================================
  // 4. ORDERS (Guest OR Google-logged-in, 4 payment methods, qty 1-5, 50円=1pt)
  // =========================================================================
  if (method === "POST" && path === "/api/orders") {
    const user = await getSessionUser(request, env);
    const payload = (await request.json()) as CreateOrderInput;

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
          { error: `購入数量は1製品につき1〜${MAX_ITEM_QUANTITY}個の範囲で指定してください。` },
          400
        );
      }
      const pRow = await env.DB.prepare(
        "SELECT id, sku, name, price, stock, image_url FROM products WHERE id = ?"
      )
        .bind(item.productId)
        .first<{ id: string; sku: string; name: string; price: number; stock: number; image_url: string }>();
      if (!pRow) {
        return jsonResponse({ error: "存在しない製品が含まれています。" }, 400);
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

      const brand = detectCardBrand(rawDigits);
      const last4 = rawDigits.slice(-4);
      paymentMethodLabel = `クレジットカード（${brand}）`;
      status = "paid";
      statusLabel = "決済完了・発送準備中";
      paymentDetail = {
        brand,
        maskedNumber: `•••• •••• •••• ${last4}`,
        last4,
        expiry: `${expMatch[1]}/${expMatch[2]}`,
        installments: payload.payment.installments || "一括払い",
        authCode: `AUTH-${randomAlnum(6)}`,
        paidAt: todayJst.isoTimestamp,
      };
    } else if (methodType === "paypay") {
      paymentMethodLabel = "PayPay（オンライン決済）";
      status = "paid";
      statusLabel = "PayPay決済完了・発送準備中";
      paymentDetail = {
        provider: "PayPay",
        transactionId: `PP-${todayJst.compact}-${randomDigits(6)}`,
        accountHint: payload.payment.paypayPhone
          ? `登録番号末尾 ${payload.payment.paypayPhone.replace(/\D/g, "").slice(-4) || "連携済"}`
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

    // Update logged-in Google user's points & first-order coupon status
    if (user) {
      const markFirstUsed = couponCheck.code === "FIRST150" ? 1 : user.first_coupon_used;
      await env.DB.prepare(
        "UPDATE users SET points = points + ?, first_coupon_used = ? WHERE id = ?"
      )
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
            `ご注文購入ポイント付与（50円につき1pt）`,
            todayJst.isoTimestamp
          )
          .run();
      }
    }

    for (const item of resolvedItems) {
      await env.DB.prepare(
        "UPDATE products SET stock = CASE WHEN stock - ? > 1 THEN stock - ? ELSE 1 END WHERE id = ?"
      )
        .bind(item.quantity, item.quantity, item.productId)
        .run();
    }

    console.log(
      JSON.stringify({
        event: "order_created",
        orderNumber,
        paymentMethod: methodType,
        total,
        pointsEarned,
        authenticated: Boolean(user),
      })
    );

    const saved = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
      .bind(orderNumber)
      .first<OrderRow>();

    return jsonResponse({ order: saved ? formatOrder(saved) : null }, 201);
  }

  // 5. Order Lookup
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
      return jsonResponse({ orders: [formatOrder(row)] });
    }

    const rows = await env.DB.prepare(
      "SELECT * FROM orders WHERE LOWER(customer_email) = ? ORDER BY created_at DESC LIMIT 20"
    )
      .bind(email)
      .all<OrderRow>();
    if (!rows.results || rows.results.length === 0) {
      return jsonResponse({ error: "このメールアドレスに紐づくご注文履歴が見つかりませんでした。" }, 404);
    }
    return jsonResponse({ orders: rows.results.map(formatOrder) });
  }

  // 6. Inquiries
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

  // 7. Newsletter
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

  return jsonResponse({ error: "Not Found" }, 404);
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const workerEnv = env as WorkerEnv;
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) {
        return await handleApiRequest(request, workerEnv);
      }
      if (workerEnv.ASSETS) {
        const assetResponse = await workerEnv.ASSETS.fetch(request);
        const headers = new Headers(assetResponse.headers);
        headers.set("X-Robots-Tag", "noindex, nofollow");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
      return new Response("Not Found", { status: 404 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        JSON.stringify({
          event: "worker_unhandled_error",
          path: url.pathname,
          method: request.method,
          error: message,
        })
      );
      return jsonResponse(
        { error: "サーバー処理中にエラーが発生しました。時間をおいて再度お試しください。" },
        500
      );
    }
  },
} satisfies ExportedHandler<Env>;
