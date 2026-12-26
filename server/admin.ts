// Mono FIELD — Commercial Back-Office Operations API (/api/admin/*)
// Provides OMS (Order & Shipment Management), WMS (Atomic Inventory Ledger), Payment Settlement/Refund Ledger,
// RMA Returns/Warranty Portal, Email Outbox Inspection & Resend, Compliance/Board Moderation, and Security Audit Logs.

import {
  dispatchCancellationEmail,
  dispatchChargebackNoticeEmail,
  dispatchPaymentConfirmedEmail,
  dispatchRefundCompletedEmail,
  dispatchRmaStatusEmail,
  dispatchShipmentEmail,
  resendStoredOrderEmail,
  type LifecycleOrderBrief,
  type MailEnv,
} from "./email";
import {
  applySecurityHeaders,
  checkRateLimit,
  getClientIp,
  getJstNow,
  maskIpPrefix,
  timingSafeEqualStr,
  writeAuditLog,
} from "./security";

export interface AdminEnv extends MailEnv {
  DB: D1Database;
  ADMIN_PASSWORD?: string;
  ADMIN_PASSCODE_SUPER?: string;
  ADMIN_PASSCODE_OPS?: string;
  ADMIN_PASSCODE_COMPLIANCE?: string;
  STRIPE_SECRET_KEY?: string;
}

export type AdminRole = "super_admin" | "operations" | "compliance";

const ADMIN_COOKIE_NAME = "mf_admin_session";
const ADMIN_SESSION_TTL_HOURS = 8;

const ALLOWED_OPERATORS: Record<string, { id: string; name: string; role: AdminRole }> = {
  "admin@monofield.jp": { id: "op-admin", name: "田中 健一（EC事業統括）", role: "super_admin" },
  "operator@monofield.jp": { id: "op-cx", name: "佐藤 美穂（受注・出荷・CS担当）", role: "operations" },
  "safety@monofield.jp": { id: "op-qa", name: "高橋 誠（品質管理・法令確認室）", role: "compliance" },
};

const ROLE_PERMISSIONS: Record<AdminRole, string[]> = {
  super_admin: [
    "dashboard:read",
    "orders:read",
    "orders:write",
    "refunds:write",
    "chargebacks:write",
    "inventory:read",
    "inventory:write",
    "pricing:write",
    "returns:write",
    "emails:read",
    "emails:write",
    "compliance:read",
    "compliance:write",
    "audit:read",
    "backup:read",
    "testdata:purge",
  ],
  operations: [
    "dashboard:read",
    "orders:read",
    "orders:write",
    "refunds:write",
    "inventory:read",
    "inventory:write",
    "returns:write",
    "emails:read",
    "emails:write",
    "compliance:read",
  ],
  compliance: [
    "dashboard:read",
    "compliance:read",
    "compliance:write",
    "audit:read",
  ],
};

function requireAdminRole(session: AdminSessionRow, allowed: AdminRole[]): Response | null {
  if (allowed.includes(session.operator_role as AdminRole)) return null;
  return adminJson(
    {
      error: `この操作を実行する権限がありません（現在のロール：${session.operator_role}／必要ロール：${allowed.join(" または ")}）。`,
      code: "FORBIDDEN_ROLE",
      currentRole: session.operator_role,
      requiredRoles: allowed,
    },
    403
  );
}

function resolveExpectedPasscode(env: AdminEnv, role: AdminRole): string {
  if (role === "super_admin" && env.ADMIN_PASSCODE_SUPER?.trim()) return env.ADMIN_PASSCODE_SUPER.trim();
  if (role === "operations" && env.ADMIN_PASSCODE_OPS?.trim()) return env.ADMIN_PASSCODE_OPS.trim();
  if (role === "compliance" && env.ADMIN_PASSCODE_COMPLIANCE?.trim()) return env.ADMIN_PASSCODE_COMPLIANCE.trim();
  return (env.ADMIN_PASSWORD || "").trim();
}

export const RMA_TYPE_LABELS: Record<string, string> = {
  defect_exchange: "初期不良・破損による新品交換（到着後14日以内・当社送料負担）",
  defect_refund: "初期不良・破損による全額返金（到着後14日以内・当社送料負担）",
  customer_return: "お客様都合による未開封返品（到着後30日以内・お客様送料負担）",
  warranty_1yr: "1年間国内店舗保証（自然故障の無償交換／修理・当社送料負担）",
};

const RMA_STATUS_LABELS: Record<string, string> = {
  requested: "申請受付済（確認中）",
  inspecting: "返送品到着・検品中",
  approved_refund: "検品完了・返金処理済",
  exchanged: "検品完了・交換品発送済",
  rejected: "受付条件対象外（対応完了）",
};

function adminJson(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const h = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(bytes.byteLength),
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  return applySecurityHeaders(new Response(bytes, { status, headers: h }), { noindex: true });
}

function randomDigits(len: number): string {
  const b = new Uint8Array(len);
  crypto.getRandomValues(b);
  return Array.from(b, (v) => String(v % 10)).join("");
}

function randomTokenHex(bytes = 32): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function buildAdminCookie(token: string, request: Request, maxAgeSec: number): string {
  const isHttps = new URL(request.url).protocol === "https:";
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

interface AdminSessionRow {
  token: string;
  operator_id: string;
  operator_name: string;
  operator_role: string;
  ip_address: string | null;
  created_at: string;
  expires_at: string;
}

async function getAdminSession(request: Request, env: AdminEnv): Promise<AdminSessionRow | null> {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[ADMIN_COOKIE_NAME];
  if (!token) return null;
  const row = await env.DB.prepare("SELECT * FROM admin_sessions WHERE token = ?")
    .bind(token)
    .first<AdminSessionRow>();
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
    return null;
  }
  return row;
}

interface StoredOrderRow {
  order_number: string;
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
  payment_fee: number;
  tax_included: number;
  total: number;
  items_json: string;
  created_at: string;
  updated_at?: string | null;
  user_id?: string | null;
  points_earned?: number;
}

function toLifecycleBrief(row: StoredOrderRow): LifecycleOrderBrief {
  let items: Array<{ name: string; variantLabel?: string; quantity: number; lineTotal: number }> = [];
  try {
    items = JSON.parse(row.items_json);
  } catch {
    items = [];
  }
  return {
    orderNumber: row.order_number,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    total: row.total,
    paymentMethodLabel: row.payment_method_label,
    shippingAddress: `〒${row.postal_code} ${row.prefecture}${row.address_line1}${row.address_line2 ? ` ${row.address_line2}` : ""}`,
    itemsSummary: items.map(
      (i) => `${i.name}${i.variantLabel ? `（${i.variantLabel}）` : ""} × ${i.quantity}点`
    ),
  };
}

async function restoreProductAndVariantStock(
  db: D1Database,
  item: { productId: string; variantCode?: string; quantity: number },
  options: { decrementSales: boolean; movementType: string; referenceId: string; actor: string; note: string; timestamp: string }
): Promise<number> {
  const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
  const prod = await db
    .prepare("SELECT id, sku, name, stock, variants_json FROM products WHERE id = ?")
    .bind(item.productId)
    .first<{ id: string; sku: string; name: string; stock: number; variants_json: string }>();
  if (!prod) return 0;

  let nextVariantsJson = prod.variants_json || "[]";
  if (item.variantCode) {
    try {
      const parsed = JSON.parse(nextVariantsJson) as Array<{ code: string; stock?: number; [k: string]: unknown }>;
      const vObj = parsed.find((v) => v.code.toLowerCase() === item.variantCode!.toLowerCase());
      if (vObj && typeof vObj.stock === "number") {
        vObj.stock += qty;
        nextVariantsJson = JSON.stringify(parsed);
      }
    } catch {
      // keep existing json
    }
  }

  const salesDec = options.decrementSales ? qty : 0;
  await db
    .prepare("UPDATE products SET stock = stock + ?, sales_count = MAX(0, sales_count - ?), variants_json = ? WHERE id = ?")
    .bind(qty, salesDec, nextVariantsJson, prod.id)
    .run();

  await db
    .prepare(`
      INSERT INTO inventory_movements (product_id, sku, product_name, movement_type, delta, before_stock, after_stock, reference_id, actor, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(
      prod.id,
      prod.sku,
      prod.name,
      options.movementType,
      qty,
      prod.stock,
      prod.stock + qty,
      options.referenceId,
      options.actor,
      options.note.slice(0, 180),
      options.timestamp
    )
    .run();
  return qty;
}

/**
 * Shared commercial order cancellation executor (used by BOTH Customer Self-Cancel and Admin Console).
 * Restores product & variant stock idempotently with inventory_movements, creates void/refund payment_transaction,
 * reverses awarded user points & restores used points, dispatches official cancellation email, and writes PII-free audit log.
 */
export async function executeOrderCancellation(
  env: AdminEnv,
  order: StoredOrderRow,
  reason: string,
  actor: string,
  actorType: "customer" | "admin" | "mcp",
  ipAddress: string
): Promise<{
  orderNumber: string;
  status: string;
  statusLabel: string;
  refundedAmount: number;
  restoredItemsCount: number;
}> {
  const now = getJstNow();
  const isPaid =
    order.payment_status === "captured" ||
    order.payment_status === "partially_refunded" ||
    order.status === "paid" ||
    order.status === "preparing" ||
    order.status === "shipped" ||
    order.status === "delivered";
  const alreadyRefunded = Number(order.refunded_amount || 0);
  const refundAmount = isPaid ? Math.max(0, order.total - alreadyRefunded) : 0;
  const totalRefunded = alreadyRefunded + refundAmount;
  const nextPaymentStatus = isPaid ? "refunded" : "voided";
  const nextStatusLabel = isPaid
    ? "キャンセル済（在庫戻入・返金処理済）"
    : "キャンセル済（入金前取消・在庫戻入済）";

  // 1. Idempotently restore product + variant stock (never double-restock the same order)
  let items: Array<{ productId: string; sku: string; name: string; variantCode?: string; quantity: number }> = [];
  try {
    items = JSON.parse(order.items_json);
  } catch {
    items = [];
  }
  const priorRestored = await env.DB.prepare(
    "SELECT 1 AS ok FROM inventory_movements WHERE reference_id = ? AND movement_type = 'cancel_restore' LIMIT 1"
  )
    .bind(order.order_number)
    .first<{ ok: number }>();

  let restoredItemsCount = 0;
  if (!priorRestored) {
    for (const item of items) {
      restoredItemsCount += await restoreProductAndVariantStock(env.DB, item, {
        decrementSales: Number(order.is_test || 0) === 0,
        movementType: "cancel_restore",
        referenceId: order.order_number,
        actor,
        note: `注文キャンセルによる在庫戻入（${reason.slice(0, 80)}）`,
        timestamp: now.isoTimestamp,
      });
    }
  }

  // 2. Record void / refund ledger entry in payment_transactions
  const txnId = `TXN-${now.compact}-${randomDigits(6)}`;
  const pd = (() => {
    try {
      return JSON.parse(order.payment_detail_json) as Record<string, string>;
    } catch {
      return {};
    }
  })();
  await env.DB.prepare(`
    INSERT INTO payment_transactions (transaction_id, order_number, txn_type, gateway, amount, currency, status, masked_account, auth_code, note, created_at, is_test)
    VALUES (?, ?, ?, ?, ?, 'JPY', 'succeeded', ?, ?, ?, ?, ?)
  `)
    .bind(
      txnId,
      order.order_number,
      isPaid ? "refund" : "void",
      order.payment_method,
      refundAmount,
      pd.maskedNumber || pd.storeName || pd.bankName || order.payment_method_label,
      pd.authCode || pd.transactionId || null,
      `注文キャンセル（${reason.slice(0, 100)}）`,
      now.isoTimestamp,
      Number(order.is_test || 0)
    )
    .run();

  // 3. Reverse earned points (only if paid/awarded) & restore points_used if any
  const pointsEarned = Number(order.points_earned || 0);
  const pointsUsed = Number(order.points_used || 0);
  if (order.user_id && isPaid && pointsEarned > 0) {
    const alreadyReversed = await env.DB.prepare(
      "SELECT 1 as ok FROM point_transactions WHERE user_id = ? AND order_number = ? AND reason LIKE '%取消%'"
    )
      .bind(order.user_id, order.order_number)
      .first();
    if (!alreadyReversed) {
      await env.DB.prepare(
        "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
      )
        .bind(
          order.user_id,
          order.order_number,
          -pointsEarned,
          "注文キャンセルに伴う付与ポイント取消",
          now.isoTimestamp
        )
        .run();
      await env.DB.prepare("UPDATE users SET points = MAX(0, points - ?) WHERE id = ?")
        .bind(pointsEarned, order.user_id)
        .run();
    }
  }
  if (order.user_id && pointsUsed > 0) {
    const alreadyRestored = await env.DB.prepare(
      "SELECT 1 as ok FROM point_transactions WHERE user_id = ? AND order_number = ? AND reason LIKE '%返還%'"
    )
      .bind(order.user_id, order.order_number)
      .first();
    if (!alreadyRestored) {
      await env.DB.prepare(
        "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
      )
        .bind(
          order.user_id,
          order.order_number,
          pointsUsed,
          "注文キャンセルに伴う利用ポイント返還",
          now.isoTimestamp
        )
        .run();
      await env.DB.prepare("UPDATE users SET points = points + ? WHERE id = ?")
        .bind(pointsUsed, order.user_id)
        .run();
    }
  }

  // 4. Update order status & clear earned points
  await env.DB.prepare(`
    UPDATE orders
    SET status = 'cancelled',
        status_label = ?,
        payment_status = ?,
        cancelled_at = ?,
        cancel_reason = ?,
        refunded_amount = ?,
        points_earned = 0,
        updated_at = ?
    WHERE order_number = ?
  `)
    .bind(
      nextStatusLabel,
      nextPaymentStatus,
      now.isoTimestamp,
      reason.slice(0, 300),
      totalRefunded,
      now.isoTimestamp,
      order.order_number
    )
    .run();

  // 5. Dispatch official cancellation email to checkout customer email
  await dispatchCancellationEmail(env, toLifecycleBrief(order), reason, refundAmount, now.isoTimestamp);

  // 6. Immutable PII-free audit log
  await writeAuditLog(env.DB, {
    actor,
    actorType,
    action: "order.cancelled",
    resourceType: "order",
    resourceId: order.order_number,
    ipAddress,
    detail: { reason, refundAmount, totalRefunded, restoredItemsCount },
  });

  return {
    orderNumber: order.order_number,
    status: "cancelled",
    statusLabel: nextStatusLabel,
    refundedAmount: refundAmount,
    restoredItemsCount,
  };
}

export async function handleAdminRequest(request: Request, env: AdminEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const ip = getClientIp(request);
  const now = getJstNow();

  try {
    // -------------------------------------------------------------------------
    // 1. ADMIN AUTHENTICATION (/api/admin/login, /me, /logout)
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/me") {
      const session = await getAdminSession(request, env);
      if (!session) {
        return adminJson({ authenticated: false, operator: null });
      }
      const role = (session.operator_role as AdminRole) || "operations";
      return adminJson({
        authenticated: true,
        operator: {
          id: session.operator_id,
          name: session.operator_name,
          role,
          permissions: ROLE_PERMISSIONS[role] || [],
          expiresAt: session.expires_at,
        },
      });
    }

    if (method === "POST" && path === "/api/admin/login") {
      const rl = await checkRateLimit(env.DB, `admin_login:${ip}`, 8, 900);
      if (!rl.allowed) {
        await writeAuditLog(env.DB, {
          actor: ip,
          actorType: "system",
          action: "admin.login_rate_limited",
          resourceType: "admin_session",
          ipAddress: ip,
        });
        return adminJson(
          { error: `ログイン試行回数が上限に達しました。${Math.ceil(rl.retryAfterSec / 60)}分後に再度お試しください。` },
          429,
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const body = (await request.json().catch(() => ({}))) as { email?: string; passcode?: string };
      const email = (body.email || "").trim().toLowerCase();
      const passcode = (body.passcode || "").trim();
      const op = ALLOWED_OPERATORS[email];

      // Fail closed if admin password secret is not configured in environment bindings (zero hardcoded fallback!)
      const hasAnyConfiguredSecret = Boolean(
        env.ADMIN_PASSWORD?.trim() ||
          env.ADMIN_PASSCODE_SUPER?.trim() ||
          env.ADMIN_PASSCODE_OPS?.trim() ||
          env.ADMIN_PASSCODE_COMPLIANCE?.trim()
      );
      if (!hasAnyConfiguredSecret) {
        return adminJson(
          {
            error: "管理コンソール認証シークレット（ADMIN_PASSWORD）がサーバー環境変数に未設定のためログインできません。運用環境変数を設定してください。",
            code: "ADMIN_AUTH_UNCONFIGURED",
          },
          503
        );
      }

      const expectedPasscode = op ? resolveExpectedPasscode(env, op.role) : "";
      if (!op || !expectedPasscode || !passcode || !timingSafeEqualStr(passcode, expectedPasscode)) {
        await writeAuditLog(env.DB, {
          actor: op?.id || "unknown_operator",
          actorType: "admin",
          action: "admin.login_failed",
          resourceType: "admin_session",
          ipAddress: ip,
          detail: "Invalid operator credentials",
        });
        return adminJson({ error: "オペレーターIDまたはパスコードが正しくありません。" }, 401);
      }

      const token = randomTokenHex(32);
      const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_HOURS * 3600 * 1000).toISOString();
      await env.DB.prepare(`
        INSERT INTO admin_sessions (token, operator_id, operator_name, operator_role, ip_address, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
        .bind(token, op.id, op.name, op.role, maskIpPrefix(ip), now.isoTimestamp, expiresAt)
        .run();

      await writeAuditLog(env.DB, {
        actor: op.id,
        actorType: "admin",
        action: "admin.login_success",
        resourceType: "admin_session",
        resourceId: op.id,
        ipAddress: ip,
        detail: { role: op.role },
      });

      return adminJson(
        {
          authenticated: true,
          operator: {
            id: op.id,
            name: op.name,
            role: op.role,
            permissions: ROLE_PERMISSIONS[op.role],
            expiresAt,
          },
        },
        200,
        { "Set-Cookie": buildAdminCookie(token, request, ADMIN_SESSION_TTL_HOURS * 3600) }
      );
    }

    if (method === "POST" && path === "/api/admin/logout") {
      const cookies = parseCookies(request.headers.get("Cookie"));
      const token = cookies[ADMIN_COOKIE_NAME];
      if (token) {
        const sess = await env.DB.prepare("SELECT operator_id FROM admin_sessions WHERE token = ?")
          .bind(token)
          .first<{ operator_id: string }>();
        await env.DB.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
        if (sess) {
          await writeAuditLog(env.DB, {
            actor: sess.operator_id,
            actorType: "admin",
            action: "admin.logout",
            resourceType: "admin_session",
            resourceId: sess.operator_id,
            ipAddress: ip,
          });
        }
      }
      return adminJson({ loggedOut: true }, 200, { "Set-Cookie": buildAdminCookie("", request, 0) });
    }

    // Require valid authenticated admin session for all remaining routes
    const session = await getAdminSession(request, env);
    if (!session) {
      return adminJson({ error: "管理画面の操作にはオペレーター認証が必要です。" }, 401);
    }
    const actorLabel = session.operator_name;
    const actorId = session.operator_id;

    // -------------------------------------------------------------------------
    // 2. DASHBOARD KPIs (Production data ONLY: is_test = 0)
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/dashboard") {
      const [
        revenueRow,
        statusCountsRes,
        openRmaRow,
        openSafetyRow,
        openInqRow,
        lowStockRes,
        recentOrdersRes,
        testOrdersRow,
      ] = await Promise.all([
        env.DB.prepare(`
          SELECT
            COUNT(*) AS total_orders,
            COALESCE(SUM(CASE WHEN status NOT IN ('cancelled', 'refunded', 'chargeback_lost', 'payment_failed') THEN MAX(0, total - COALESCE(refunded_amount, 0)) ELSE 0 END), 0) AS net_revenue,
            COALESCE(SUM(CASE WHEN status IN ('awaiting_payment', 'awaiting_bank_transfer', 'awaiting_konbini') THEN 1 ELSE 0 END), 0) AS awaiting_payment,
            COALESCE(SUM(CASE WHEN status IN ('paid', 'preparing') THEN 1 ELSE 0 END), 0) AS unshipped,
            COALESCE(SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END), 0) AS in_transit,
            COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0) AS delivered
          FROM orders
          WHERE COALESCE(is_test, 0) = 0
        `).first<{
          total_orders: number;
          net_revenue: number;
          awaiting_payment: number;
          unshipped: number;
          in_transit: number;
          delivered: number;
        }>(),
        env.DB.prepare("SELECT status, COUNT(*) AS cnt FROM orders WHERE COALESCE(is_test, 0) = 0 GROUP BY status").all<{
          status: string;
          cnt: number;
        }>(),
        env.DB.prepare(
          "SELECT COUNT(*) AS cnt FROM return_requests WHERE COALESCE(is_test, 0) = 0 AND status IN ('requested', 'inspecting')"
        ).first<{ cnt: number }>(),
        env.DB.prepare(
          "SELECT COUNT(*) AS cnt FROM safety_reports WHERE COALESCE(is_test, 0) = 0 AND status != 'resolved'"
        ).first<{ cnt: number }>(),
        env.DB.prepare(
          "SELECT COUNT(*) AS cnt FROM inquiries WHERE COALESCE(is_test, 0) = 0 AND status != 'resolved'"
        ).first<{ cnt: number }>(),
        env.DB.prepare(
          "SELECT id, slug, sku, name, stock, price, sales_count FROM products WHERE stock < 15 ORDER BY stock ASC, sales_count DESC LIMIT 20"
        ).all<{
          id: string;
          slug: string;
          sku: string;
          name: string;
          stock: number;
          price: number;
          sales_count: number;
        }>(),
        env.DB.prepare(
          "SELECT order_number, status, status_label, payment_status, customer_name, customer_email, total, payment_method_label, tracking_number, created_at FROM orders WHERE COALESCE(is_test, 0) = 0 ORDER BY created_at DESC LIMIT 12"
        ).all(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
      ]);

      return adminJson({
        kpis: {
          totalOrders: revenueRow?.total_orders ?? 0,
          netRevenue: revenueRow?.net_revenue ?? 0,
          awaitingPayment: revenueRow?.awaiting_payment ?? 0,
          unshipped: revenueRow?.unshipped ?? 0,
          inTransit: revenueRow?.in_transit ?? 0,
          delivered: revenueRow?.delivered ?? 0,
          openRmas: openRmaRow?.cnt ?? 0,
          openSafetyReports: openSafetyRow?.cnt ?? 0,
          openInquiries: openInqRow?.cnt ?? 0,
          lowStockCount: (lowStockRes.results || []).length,
          isolatedTestOrders: testOrdersRow?.cnt ?? 0,
        },
        statusBreakdown: statusCountsRes.results || [],
        lowStockProducts: lowStockRes.results || [],
        recentOrders: recentOrdersRes.results || [],
      });
    }

    // -------------------------------------------------------------------------
    // 3. OMS: ORDERS, CAPTURE, FULFILLMENT, REFUND, CHARGEBACK & CANCELLATION
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/orders") {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;

      const statusFilter = (url.searchParams.get("status") || "").trim();
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const includeTest = url.searchParams.get("includeTest") === "1" && session.operator_role === "super_admin";

      const ordersRes = await env.DB.prepare(
        includeTest
          ? "SELECT * FROM orders ORDER BY created_at DESC LIMIT 120"
          : "SELECT * FROM orders WHERE COALESCE(is_test, 0) = 0 ORDER BY created_at DESC LIMIT 120"
      ).all<StoredOrderRow>();
      let rows = ordersRes.results || [];
      if (statusFilter && statusFilter !== "all") {
        if (statusFilter === "awaiting_payment") {
          rows = rows.filter((r) => r.status.startsWith("awaiting_"));
        } else {
          rows = rows.filter((r) => r.status === statusFilter);
        }
      }
      if (q) {
        rows = rows.filter((r) =>
          `${r.order_number} ${r.customer_name} ${r.customer_email} ${r.tracking_number || ""} ${r.status_label}`
            .toLowerCase()
            .includes(q)
        );
      }

      const orderNums = rows.map((r) => r.order_number);
      const txMap = new Map<string, unknown[]>();
      const rmaMap = new Map<string, unknown[]>();
      const mailCountMap = new Map<string, number>();

      if (orderNums.length > 0) {
        const ph = orderNums.map(() => "?").join(",");
        const [txRes, rmaRes, mailRes] = await Promise.all([
          env.DB.prepare(
            `SELECT * FROM payment_transactions WHERE order_number IN (${ph}) ORDER BY id DESC`
          )
            .bind(...orderNums)
            .all<Record<string, unknown>>(),
          env.DB.prepare(
            `SELECT * FROM return_requests WHERE order_number IN (${ph}) ORDER BY id DESC`
          )
            .bind(...orderNums)
            .all<Record<string, unknown>>(),
          env.DB.prepare(
            `SELECT order_number, COUNT(*) AS cnt FROM order_emails WHERE order_number IN (${ph}) GROUP BY order_number`
          )
            .bind(...orderNums)
            .all<{ order_number: string; cnt: number }>(),
        ]);

        for (const tx of txRes.results || []) {
          const k = String(tx.order_number);
          const list = txMap.get(k) || [];
          list.push(tx);
          txMap.set(k, list);
        }
        for (const rma of rmaRes.results || []) {
          const k = String(rma.order_number);
          const list = rmaMap.get(k) || [];
          list.push(rma);
          rmaMap.set(k, list);
        }
        for (const m of mailRes.results || []) {
          mailCountMap.set(m.order_number, m.cnt);
        }
      }

      return adminJson({
        orders: rows.map((r) => ({
          orderNumber: r.order_number,
          isTest: Number(r.is_test || 0) === 1,
          status: r.status,
          statusLabel: r.status_label,
          paymentStatus: r.payment_status || "captured",
          paymentDueAt: r.payment_due_at || null,
          trackingNumber: r.tracking_number || null,
          carrier: r.carrier || "ヤマト運輸 宅急便",
          shippedAt: r.shipped_at || null,
          deliveredAt: r.delivered_at || null,
          cancelledAt: r.cancelled_at || null,
          cancelReason: r.cancel_reason || null,
          refundedAmount: Number(r.refunded_amount || 0),
          customerName: r.customer_name,
          customerEmail: r.customer_email,
          customerPhone: r.customer_phone,
          shippingAddress: `〒${r.postal_code} ${r.prefecture}${r.address_line1}${r.address_line2 ? ` ${r.address_line2}` : ""}`,
          paymentMethod: r.payment_method,
          paymentMethodLabel: r.payment_method_label,
          total: r.total,
          subtotal: r.subtotal,
          discount: r.discount,
          shippingFee: r.shipping_fee,
          pointsEarned: Number(r.points_earned || 0),
          items: JSON.parse(r.items_json),
          transactions: txMap.get(r.order_number) || [],
          returnRequests: rmaMap.get(r.order_number) || [],
          emailCount: mailCountMap.get(r.order_number) || 0,
          createdAt: r.created_at,
          updatedAt: r.updated_at || r.created_at,
        })),
      });
    }

    const orderActionMatch = path.match(/^\/api\/admin\/orders\/([A-Z0-9-]+)\/action$/i);
    if (method === "POST" && orderActionMatch) {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;

      const orderNumber = orderActionMatch[1].toUpperCase();
      const order = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<StoredOrderRow>();
      if (!order) return adminJson({ error: "対象のご注文が見つかりません。" }, 404);

      const body = (await request.json()) as {
        action?: "confirm_payment" | "start_preparing" | "ship" | "deliver" | "cancel";
        trackingNumber?: string;
        carrier?: string;
        reason?: string;
      };

      if (body.action === "confirm_payment") {
        if (!order.status.startsWith("awaiting_")) {
          return adminJson({ error: "入金待ちステータス以外の注文は入金確認できません。" }, 400);
        }
        // Atomic state transition prevents double-capture race
        const capUpd = await env.DB.prepare(`
          UPDATE orders SET status = 'paid', status_label = '入金確認済（出荷手配待ち）', payment_status = 'captured', updated_at = ?
          WHERE order_number = ? AND status LIKE 'awaiting_%'
        `)
          .bind(now.isoTimestamp, orderNumber)
          .run();
        if (!capUpd.meta || Number(capUpd.meta.changes || 0) === 0) {
          return adminJson({ error: "この注文はすでに入金確認済みです。" }, 409);
        }

        const txnId = `TXN-${now.compact}-${randomDigits(6)}`;
        await env.DB.prepare(`
          INSERT INTO payment_transactions (transaction_id, order_number, txn_type, gateway, amount, currency, status, masked_account, note, created_at, is_test)
          VALUES (?, ?, 'capture', ?, ?, 'JPY', 'succeeded', ?, ?, ?, ?)
        `)
          .bind(
            txnId,
            orderNumber,
            order.payment_method,
            order.total,
            order.payment_method_label,
            `運営コンソールにて入金確認（${actorId}）`,
            now.isoTimestamp,
            Number(order.is_test || 0)
          )
          .run();

        // Idempotently credit pending points_earned to user balance upon payment capture (production orders only)
        const pendingPts = Number(order.points_earned || 0);
        if (order.user_id && pendingPts > 0 && Number(order.is_test || 0) === 0) {
          const alreadyCredited = await env.DB.prepare(
            "SELECT 1 AS ok FROM point_transactions WHERE user_id = ? AND order_number = ? AND points_delta > 0 AND reason LIKE '%購入ポイント%'"
          )
            .bind(order.user_id, orderNumber)
            .first();
          if (!alreadyCredited) {
            await env.DB.prepare(
              "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
            )
              .bind(order.user_id, orderNumber, pendingPts, "ご入金確認に伴う購入ポイント確定付与", now.isoTimestamp)
              .run();
            await env.DB.prepare("UPDATE users SET points = points + ? WHERE id = ?")
              .bind(pendingPts, order.user_id)
              .run();
          }
        }

        await dispatchPaymentConfirmedEmail(env, toLifecycleBrief(order), now.isoTimestamp);
        await writeAuditLog(env.DB, {
          actor: actorId,
          actorType: "admin",
          action: "order.confirm_payment",
          resourceType: "order",
          resourceId: orderNumber,
          ipAddress: ip,
          detail: { amount: order.total, txnId, pointsCredited: pendingPts },
        });
        return adminJson({ ok: true, orderNumber, status: "paid", statusLabel: "入金確認済（出荷手配待ち）" });
      }

      if (body.action === "start_preparing") {
        if (order.status !== "paid") {
          return adminJson({ error: "決済確認済の注文のみ検品・梱包を開始できます。" }, 400);
        }
        await env.DB.prepare(`
          UPDATE orders SET status = 'preparing', status_label = '出荷作業中（検品・梱包中）', updated_at = ?
          WHERE order_number = ?
        `)
          .bind(now.isoTimestamp, orderNumber)
          .run();
        await writeAuditLog(env.DB, {
          actor: actorId,
          actorType: "admin",
          action: "order.start_preparing",
          resourceType: "order",
          resourceId: orderNumber,
          ipAddress: ip,
        });
        return adminJson({ ok: true, orderNumber, status: "preparing", statusLabel: "出荷作業中（検品・梱包中）" });
      }

      if (body.action === "ship") {
        if (order.status !== "paid" && order.status !== "preparing") {
          return adminJson({ error: "決済済または出荷作業中の注文のみ発送完了にできます。" }, 400);
        }
        const tracking =
          (body.trackingNumber || "").trim() ||
          `4812-${randomDigits(4)}-${randomDigits(4)}`;
        const carrier = (body.carrier || "").trim() || "ヤマト運輸 宅急便";

        await env.DB.prepare(`
          UPDATE orders
          SET status = 'shipped',
              status_label = '発送完了（配送中）',
              tracking_number = ?,
              carrier = ?,
              shipped_at = ?,
              updated_at = ?
          WHERE order_number = ?
        `)
          .bind(tracking, carrier, now.isoTimestamp, now.isoTimestamp, orderNumber)
          .run();

        await dispatchShipmentEmail(env, toLifecycleBrief(order), tracking, carrier, now.isoTimestamp);
        await writeAuditLog(env.DB, {
          actor: actorId,
          actorType: "admin",
          action: "order.ship",
          resourceType: "order",
          resourceId: orderNumber,
          ipAddress: ip,
          detail: { trackingNumber: tracking, carrier },
        });
        return adminJson({
          ok: true,
          orderNumber,
          status: "shipped",
          statusLabel: "発送完了（配送中）",
          trackingNumber: tracking,
          carrier,
        });
      }

      if (body.action === "deliver") {
        if (order.status !== "shipped") {
          return adminJson({ error: "発送完了済みの注文のみ配達完了にできます。" }, 400);
        }
        await env.DB.prepare(`
          UPDATE orders
          SET status = 'delivered', status_label = '配達完了', delivered_at = ?, updated_at = ?
          WHERE order_number = ?
        `)
          .bind(now.isoTimestamp, now.isoTimestamp, orderNumber)
          .run();
        await writeAuditLog(env.DB, {
          actor: actorId,
          actorType: "admin",
          action: "order.deliver",
          resourceType: "order",
          resourceId: orderNumber,
          ipAddress: ip,
        });
        return adminJson({ ok: true, orderNumber, status: "delivered", statusLabel: "配達完了" });
      }

      if (body.action === "cancel") {
        if (order.status === "cancelled" || order.status === "refunded" || order.status === "chargeback_lost") {
          return adminJson({ error: "すでにキャンセル・返金・チャージバック確定済みの注文です。" }, 400);
        }
        const reason = (body.reason || "運営オペレーターによるキャンセル・返金処理").trim();
        const result = await executeOrderCancellation(env, order, reason, actorId, "admin", ip);
        return adminJson({ ok: true, ...result });
      }

      return adminJson({ error: "無効な操作種別です。" }, 400);
    }

    // Partial & Full Refund Execution Endpoint
    const orderRefundMatch = path.match(/^\/api\/admin\/orders\/([A-Z0-9-]+)\/refund$/i);
    if (method === "POST" && orderRefundMatch) {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;

      const orderNumber = orderRefundMatch[1].toUpperCase();
      const order = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<StoredOrderRow>();
      if (!order) return adminJson({ error: "対象のご注文が見つかりません。" }, 404);
      if (!["captured", "partially_refunded"].includes(order.payment_status || "")) {
        return adminJson({ error: "決済完了済みの注文のみ返金処理を実行できます。" }, 400);
      }

      const body = (await request.json().catch(() => ({}))) as {
        amount?: number;
        reason?: string;
        restock?: boolean;
      };
      const alreadyRefunded = Number(order.refunded_amount || 0);
      const remainingRefundable = Math.max(0, order.total - alreadyRefunded);
      const reqAmount = body.amount !== undefined ? Math.floor(Number(body.amount)) : remainingRefundable;
      if (!Number.isFinite(reqAmount) || reqAmount < 1 || reqAmount > remainingRefundable) {
        return adminJson(
          { error: `返金額は残り返金可能額（¥1〜¥${remainingRefundable.toLocaleString("ja-JP")}）の範囲で指定してください。` },
          400
        );
      }

      const reason = (body.reason || "返品・調整による返金処理").trim().slice(0, 200);
      const nextTotalRefunded = alreadyRefunded + reqAmount;
      const isFullRefund = nextTotalRefunded >= order.total;
      const nextPaymentStatus = isFullRefund ? "refunded" : "partially_refunded";
      const nextStatus = isFullRefund ? "refunded" : order.status;
      const nextStatusLabel = isFullRefund ? "返金完了（全額返金済）" : `${order.status_label.split("（一部返金")[0]}（一部返金済：¥${nextTotalRefunded.toLocaleString("ja-JP")}）`;

      const txnId = `TXN-REF-${now.compact}-${randomDigits(6)}`;
      await env.DB.prepare(`
        INSERT INTO payment_transactions (transaction_id, order_number, txn_type, gateway, amount, currency, status, masked_account, note, created_at, is_test)
        VALUES (?, ?, ?, ?, ?, 'JPY', 'succeeded', ?, ?, ?, ?)
      `)
        .bind(
          txnId,
          orderNumber,
          isFullRefund ? "refund" : "partial_refund",
          order.payment_method,
          reqAmount,
          order.payment_method_label,
          reason,
          now.isoTimestamp,
          Number(order.is_test || 0)
        )
        .run();

      await env.DB.prepare(`
        UPDATE orders
        SET status = ?, status_label = ?, payment_status = ?, refunded_amount = ?, updated_at = ?
        WHERE order_number = ?
      `)
        .bind(nextStatus, nextStatusLabel, nextPaymentStatus, nextTotalRefunded, now.isoTimestamp, orderNumber)
        .run();

      // Proportional point clawback consistent with refunded ratio
      let pointsClawback = 0;
      const earnedPts = Number(order.points_earned || 0);
      if (order.user_id && earnedPts > 0 && order.total > 0 && Number(order.is_test || 0) === 0) {
        pointsClawback = isFullRefund ? earnedPts : Math.min(earnedPts, Math.ceil((earnedPts * reqAmount) / order.total));
        if (pointsClawback > 0) {
          await env.DB.prepare(
            "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
          )
            .bind(order.user_id, orderNumber, -pointsClawback, `${isFullRefund ? "全額" : "一部"}返金に伴うポイント調整`, now.isoTimestamp)
            .run();
          await env.DB.prepare("UPDATE users SET points = MAX(0, points - ?) WHERE id = ?")
            .bind(pointsClawback, order.user_id)
            .run();
        }
      }

      if (body.restock === true && isFullRefund) {
        const items = JSON.parse(order.items_json || "[]") as Array<{ productId: string; variantCode?: string; quantity: number }>;
        for (const item of items) {
          await restoreProductAndVariantStock(env.DB, item, {
            decrementSales: false,
            movementType: "refund_restock",
            referenceId: orderNumber,
            actor: actorId,
            note: `返金に伴う良品再入庫（${reason}）`,
            timestamp: now.isoTimestamp,
          });
        }
      }

      await dispatchRefundCompletedEmail(
        env,
        {
          orderNumber,
          customerName: order.customer_name,
          customerEmail: order.customer_email,
          refundAmount: reqAmount,
          totalRefunded: nextTotalRefunded,
          orderTotal: order.total,
          paymentMethodLabel: order.payment_method_label,
          transactionId: txnId,
          pointsClawback,
          reason,
          isPartial: !isFullRefund,
        },
        now.isoTimestamp
      );

      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: isFullRefund ? "order.refund_full" : "order.refund_partial",
        resourceType: "order",
        resourceId: orderNumber,
        ipAddress: ip,
        detail: { refundAmount: reqAmount, totalRefunded: nextTotalRefunded, txnId, pointsClawback },
      });

      return adminJson({
        ok: true,
        orderNumber,
        transactionId: txnId,
        refundAmount: reqAmount,
        totalRefunded: nextTotalRefunded,
        paymentStatus: nextPaymentStatus,
        status: nextStatus,
        statusLabel: nextStatusLabel,
        pointsClawback,
      });
    }

    // Chargeback Dispute State Machine (super_admin ONLY)
    const orderChargebackMatch = path.match(/^\/api\/admin\/orders\/([A-Z0-9-]+)\/chargeback$/i);
    if (method === "POST" && orderChargebackMatch) {
      const denied = requireAdminRole(session, ["super_admin"]);
      if (denied) return denied;

      const orderNumber = orderChargebackMatch[1].toUpperCase();
      const order = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(orderNumber)
        .first<StoredOrderRow>();
      if (!order) return adminJson({ error: "対象のご注文が見つかりません。" }, 404);

      const body = (await request.json().catch(() => ({}))) as { stage?: "disputed" | "lost" | "won"; note?: string };
      const stage = body.stage;
      if (stage !== "disputed" && stage !== "lost" && stage !== "won") {
        return adminJson({ error: "stage は disputed / lost / won のいずれかを指定してください。" }, 400);
      }
      const note = (body.note || "カード会社チャージバック通知処理").trim().slice(0, 240);
      const txnId = `TXN-CB-${now.compact}-${randomDigits(6)}`;

      let nextStatus = order.status;
      let nextStatusLabel = order.status_label;
      let nextPaymentStatus = order.payment_status || "captured";
      let nextRefunded = Number(order.refunded_amount || 0);

      if (stage === "disputed") {
        nextStatus = "chargeback_disputed";
        nextStatusLabel = "チャージバック異議申立中（決済保留）";
        nextPaymentStatus = "disputed";
      } else if (stage === "lost") {
        nextStatus = "chargeback_lost";
        nextStatusLabel = "チャージバック確定（決済取消・返金確定）";
        nextPaymentStatus = "chargeback_lost";
        nextRefunded = order.total;
        if (order.user_id && Number(order.points_earned || 0) > 0) {
          const alreadyRev = await env.DB.prepare(
            "SELECT 1 AS ok FROM point_transactions WHERE user_id = ? AND order_number = ? AND reason LIKE '%チャージバック%'"
          )
            .bind(order.user_id, orderNumber)
            .first();
          if (!alreadyRev) {
            const pts = Number(order.points_earned || 0);
            await env.DB.prepare(
              "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
            )
              .bind(order.user_id, orderNumber, -pts, "チャージバック確定に伴うポイント取消", now.isoTimestamp)
              .run();
            await env.DB.prepare("UPDATE users SET points = MAX(0, points - ?) WHERE id = ?")
              .bind(pts, order.user_id)
              .run();
          }
        }
      } else {
        nextStatus = order.delivered_at ? "delivered" : order.shipped_at ? "shipped" : "paid";
        nextStatusLabel =
          nextStatus === "delivered"
            ? "配達完了（チャージバック解消済）"
            : nextStatus === "shipped"
              ? "発送完了（チャージバック解消済）"
              : "決済完了（チャージバック解消済）";
        nextPaymentStatus = "captured";
      }

      await env.DB.prepare(`
        INSERT INTO payment_transactions (transaction_id, order_number, txn_type, gateway, amount, currency, status, masked_account, note, created_at, is_test)
        VALUES (?, ?, ?, ?, ?, 'JPY', ?, ?, ?, ?, ?)
      `)
        .bind(
          txnId,
          orderNumber,
          `chargeback_${stage}`,
          order.payment_method,
          order.total,
          stage === "won" ? "resolved" : stage,
          order.payment_method_label,
          note,
          now.isoTimestamp,
          Number(order.is_test || 0)
        )
        .run();

      await env.DB.prepare(`
        UPDATE orders
        SET status = ?, status_label = ?, payment_status = ?, refunded_amount = ?, updated_at = ?
        WHERE order_number = ?
      `)
        .bind(nextStatus, nextStatusLabel, nextPaymentStatus, nextRefunded, now.isoTimestamp, orderNumber)
        .run();

      await dispatchChargebackNoticeEmail(
        env,
        {
          orderNumber,
          customerName: order.customer_name,
          customerEmail: order.customer_email,
          stage,
          amount: order.total,
          note,
        },
        now.isoTimestamp
      );

      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: `order.chargeback_${stage}`,
        resourceType: "order",
        resourceId: orderNumber,
        ipAddress: ip,
        detail: { stage, txnId, amount: order.total },
      });

      return adminJson({
        ok: true,
        orderNumber,
        stage,
        status: nextStatus,
        statusLabel: nextStatusLabel,
        paymentStatus: nextPaymentStatus,
        transactionId: txnId,
      });
    }

    // -------------------------------------------------------------------------
    // 4. WMS: INVENTORY, RESTOCK, PRICE UPDATES & MOVEMENT LEDGER
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/inventory") {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;
      const [prodsRes, movRes] = await Promise.all([
        env.DB.prepare(
          "SELECT id, slug, sku, brand, name, category, price, stock, sales_count, release_date FROM products ORDER BY stock ASC, sort_order ASC"
        ).all(),
        env.DB.prepare(
          "SELECT * FROM inventory_movements ORDER BY id DESC LIMIT 100"
        ).all(),
      ]);
      return adminJson({
        products: prodsRes.results || [],
        movements: movRes.results || [],
      });
    }

    const invAdjustMatch = path.match(/^\/api\/admin\/inventory\/([a-z0-9-]+)\/adjust$/i);
    if (method === "POST" && invAdjustMatch) {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;

      const productId = invAdjustMatch[1];
      const prod = await env.DB.prepare(
        "SELECT id, sku, name, stock, price FROM products WHERE id = ? OR slug = ?"
      )
        .bind(productId, productId)
        .first<{ id: string; sku: string; name: string; stock: number; price: number }>();
      if (!prod) return adminJson({ error: "対象の商品が見つかりません。" }, 404);

      const body = (await request.json()) as {
        delta?: number;
        newStock?: number;
        newPrice?: number;
        movementType?: "restock" | "adjustment";
        note?: string;
      };

      // Price modification restricted exclusively to super_admin!
      if (body.newPrice !== undefined && Math.floor(Number(body.newPrice)) !== prod.price) {
        const priceDenied = requireAdminRole(session, ["super_admin"]);
        if (priceDenied) return priceDenied;
      }

      const nextStock =
        body.newStock !== undefined
          ? Math.max(0, Math.floor(Number(body.newStock)))
          : Math.max(0, prod.stock + Math.floor(Number(body.delta || 0)));
      const delta = nextStock - prod.stock;
      const nextPrice =
        body.newPrice !== undefined && Number(body.newPrice) >= 100
          ? Math.floor(Number(body.newPrice))
          : prod.price;

      await env.DB.prepare("UPDATE products SET stock = ?, price = ? WHERE id = ?")
        .bind(nextStock, nextPrice, prod.id)
        .run();

      if (delta !== 0) {
        const mType = body.movementType || (delta > 0 ? "restock" : "adjustment");
        await env.DB.prepare(`
          INSERT INTO inventory_movements (product_id, sku, product_name, movement_type, delta, before_stock, after_stock, reference_id, actor, note, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
        `)
          .bind(
            prod.id,
            prod.sku,
            prod.name,
            mType,
            delta,
            prod.stock,
            nextStock,
            actorId,
            (body.note || (delta > 0 ? "定期入庫処理" : "棚卸在庫調整")).slice(0, 200),
            now.isoTimestamp
          )
          .run();
      }

      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "inventory.adjust",
        resourceType: "product",
        resourceId: prod.id,
        ipAddress: ip,
        detail: { sku: prod.sku, beforeStock: prod.stock, afterStock: nextStock, beforePrice: prod.price, afterPrice: nextPrice, note: body.note },
      });

      return adminJson({
        ok: true,
        productId: prod.id,
        beforeStock: prod.stock,
        afterStock: nextStock,
        price: nextPrice,
      });
    }

    // -------------------------------------------------------------------------
    // 5. RMA: RETURNS, EXCHANGES & 1-YEAR WARRANTY WORKFLOW
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/returns") {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;
      const rows = await env.DB.prepare(
        "SELECT * FROM return_requests WHERE COALESCE(is_test, 0) = 0 ORDER BY id DESC LIMIT 100"
      ).all();
      return adminJson({ returns: rows.results || [] });
    }

    const rmaUpdateMatch = path.match(/^\/api\/admin\/returns\/([A-Z0-9-]+)\/update$/i);
    if (method === "POST" && rmaUpdateMatch) {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;

      const rmaNumber = rmaUpdateMatch[1].toUpperCase();
      const rma = await env.DB.prepare("SELECT * FROM return_requests WHERE rma_number = ?")
        .bind(rmaNumber)
        .first<{
          rma_number: string;
          order_number: string;
          customer_email: string;
          customer_name: string;
          request_type: string;
          requested_items_json?: string;
          refund_amount: number;
          status: string;
          shipping_cost_bearer: string;
          restocked: number;
        }>();
      if (!rma) return adminJson({ error: "対象のRMA受付番号が見つかりません。" }, 404);

      const body = (await request.json()) as {
        status?: "inspecting" | "approved_refund" | "exchanged" | "rejected";
        operatorNote?: string;
        restock?: boolean;
      };
      const nextStatus = body.status;
      if (!nextStatus || !RMA_STATUS_LABELS[nextStatus]) {
        return adminJson({ error: "有効なRMAステータスを指定してください。" }, 400);
      }
      if (rma.status === "approved_refund" && nextStatus === "approved_refund") {
        return adminJson({ error: "このRMAはすでに返金処理完了済みです（二重返金防止）。" }, 409);
      }
      const nextStatusLabel = RMA_STATUS_LABELS[nextStatus];
      const operatorNote = (body.operatorNote || "").trim().slice(0, 500) || null;
      const order = await env.DB.prepare("SELECT * FROM orders WHERE order_number = ?")
        .bind(rma.order_number)
        .first<StoredOrderRow>();

      let didRestock = rma.restocked === 1;
      if (body.restock && !didRestock && order) {
        let items: Array<{ productId: string; variantCode?: string; quantity: number }> = [];
        try {
          items = JSON.parse(rma.requested_items_json || order.items_json);
        } catch {
          items = [];
        }
        for (const item of items) {
          await restoreProductAndVariantStock(env.DB, item, {
            decrementSales: false,
            movementType: "return_restock",
            referenceId: rmaNumber,
            actor: actorId,
            note: "検品済返品商品の良品再入庫",
            timestamp: now.isoTimestamp,
          });
        }
        didRestock = true;
      }

      if (nextStatus === "approved_refund" && order) {
        const alreadyRefunded = Number(order.refunded_amount || 0);
        const remainingRefundable = Math.max(0, order.total - alreadyRefunded);
        const refundAmt = Math.min(remainingRefundable, rma.refund_amount > 0 ? rma.refund_amount : remainingRefundable);
        const nextTotalRefunded = alreadyRefunded + refundAmt;
        const isFullRefund = nextTotalRefunded >= order.total;
        const txnId = `TXN-${now.compact}-${randomDigits(6)}`;
        await env.DB.prepare(`
          INSERT INTO payment_transactions (transaction_id, order_number, txn_type, gateway, amount, currency, status, masked_account, note, created_at, is_test)
          VALUES (?, ?, ?, ?, ?, 'JPY', 'succeeded', ?, ?, ?, ?)
        `)
          .bind(
            txnId,
            order.order_number,
            isFullRefund ? "refund" : "partial_refund",
            order.payment_method,
            refundAmt,
            order.payment_method_label,
            `RMA返金処理完了（${rmaNumber}）`,
            now.isoTimestamp,
            Number(order.is_test || 0)
          )
          .run();

        await env.DB.prepare(`
          UPDATE orders SET status = ?, status_label = ?, payment_status = ?, refunded_amount = ?, updated_at = ?
          WHERE order_number = ?
        `)
          .bind(
            isFullRefund ? "refunded" : order.status,
            isFullRefund ? "返品・返金完了" : `配達完了（RMA一部返金済：¥${nextTotalRefunded.toLocaleString("ja-JP")}）`,
            isFullRefund ? "refunded" : "partially_refunded",
            nextTotalRefunded,
            now.isoTimestamp,
            order.order_number
          )
          .run();

        let pointsClawback = 0;
        const earnedPts = Number(order.points_earned || 0);
        if (order.user_id && earnedPts > 0 && order.total > 0 && Number(order.is_test || 0) === 0) {
          pointsClawback = isFullRefund ? earnedPts : Math.min(earnedPts, Math.ceil((earnedPts * refundAmt) / order.total));
          if (pointsClawback > 0) {
            await env.DB.prepare(
              "INSERT INTO point_transactions (user_id, order_number, points_delta, reason, created_at) VALUES (?, ?, ?, ?, ?)"
            )
              .bind(order.user_id, order.order_number, -pointsClawback, `返品返金（${rmaNumber}）に伴うポイント取消`, now.isoTimestamp)
              .run();
            await env.DB.prepare("UPDATE users SET points = MAX(0, points - ?) WHERE id = ?")
              .bind(pointsClawback, order.user_id)
              .run();
          }
        }

        await dispatchRefundCompletedEmail(
          env,
          {
            orderNumber: order.order_number,
            customerName: order.customer_name,
            customerEmail: order.customer_email,
            refundAmount: refundAmt,
            totalRefunded: nextTotalRefunded,
            orderTotal: order.total,
            paymentMethodLabel: order.payment_method_label,
            transactionId: txnId,
            pointsClawback,
            reason: `返品受付 ${rmaNumber} 検品完了による返金`,
            isPartial: !isFullRefund,
          },
          now.isoTimestamp
        );
      } else if (nextStatus === "exchanged" && order) {
        await env.DB.prepare(
          "UPDATE orders SET status = 'delivered', status_label = '交換品発送完了（対応済）', updated_at = ? WHERE order_number = ?"
        )
          .bind(now.isoTimestamp, order.order_number)
          .run();
      }

      await env.DB.prepare(`
        UPDATE return_requests SET status = ?, status_label = ?, operator_note = ?, restocked = ?, updated_at = ?
        WHERE rma_number = ?
      `)
        .bind(nextStatus, nextStatusLabel, operatorNote, didRestock ? 1 : 0, now.isoTimestamp, rmaNumber)
        .run();

      await dispatchRmaStatusEmail(
        env,
        {
          rmaNumber,
          orderNumber: rma.order_number,
          customerName: rma.customer_name,
          customerEmail: rma.customer_email,
          requestTypeLabel: RMA_TYPE_LABELS[rma.request_type] || rma.request_type,
          statusLabel: nextStatusLabel,
          shippingCostBearer: rma.shipping_cost_bearer,
          refundAmount: rma.refund_amount,
          operatorNote,
        },
        now.isoTimestamp
      );

      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "rma.update",
        resourceType: "return_request",
        resourceId: rmaNumber,
        ipAddress: ip,
        detail: { nextStatus, restocked: didRestock, operatorNote },
      });

      return adminJson({ ok: true, rmaNumber, status: nextStatus, statusLabel: nextStatusLabel });
    }

    // -------------------------------------------------------------------------
    // 6. OFFICIAL EMAILS LOG & RESEND
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/emails") {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;
      const rows = await env.DB.prepare(
        "SELECT id, order_number, email_type, from_address, to_address, subject, text_body, delivery_status, delivery_provider, provider_message_id, created_at FROM order_emails WHERE COALESCE(is_test, 0) = 0 ORDER BY id DESC LIMIT 100"
      ).all();
      return adminJson({ emails: rows.results || [] });
    }

    const emailResendMatch = path.match(/^\/api\/admin\/emails\/(\d+)\/resend$/);
    if (method === "POST" && emailResendMatch) {
      const denied = requireAdminRole(session, ["super_admin", "operations"]);
      if (denied) return denied;
      const id = Number(emailResendMatch[1]);
      const resent = await resendStoredOrderEmail(env, id, now.isoTimestamp);
      if (!resent) return adminJson({ error: "対象のメールレコードが見つかりません。" }, 404);
      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "email.resend",
        resourceType: "order_email",
        resourceId: String(id),
        ipAddress: ip,
        detail: { newEmailId: resent.id, orderNumber: resent.orderNumber, provider: resent.deliveryProvider },
      });
      return adminJson({ ok: true, email: resent });
    }

    // -------------------------------------------------------------------------
    // 7. COMPLIANCE: BOARD OFFICIAL REPLIES, SAFETY NOTICES, INQUIRIES & REPORTS
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/compliance") {
      const denied = requireAdminRole(session, ["super_admin", "operations", "compliance"]);
      if (denied) return denied;
      const [inquiriesRes, safetyReportsRes, safetyNoticesRes, boardPostsRes, privacyReqRes] = await Promise.all([
        env.DB.prepare("SELECT * FROM inquiries WHERE COALESCE(is_test, 0) = 0 ORDER BY created_at DESC LIMIT 80").all(),
        env.DB.prepare("SELECT * FROM safety_reports WHERE COALESCE(is_test, 0) = 0 ORDER BY created_at DESC LIMIT 80").all(),
        env.DB.prepare("SELECT * FROM safety_notices ORDER BY published_at DESC, id DESC LIMIT 40").all(),
        env.DB.prepare(`
          SELECT p.*, COUNT(r.id) AS reply_count
          FROM external_board_posts p
          LEFT JOIN external_board_replies r ON r.post_id = p.id
          WHERE COALESCE(p.is_test, 0) = 0
          GROUP BY p.id
          ORDER BY p.is_pinned DESC, p.created_at DESC
          LIMIT 60
        `).all(),
        env.DB.prepare("SELECT request_number, request_type, status, created_at, updated_at FROM privacy_requests ORDER BY created_at DESC LIMIT 40")
          .all()
          .catch(() => ({ results: [] })),
      ]);
      return adminJson({
        inquiries: inquiriesRes.results || [],
        safetyReports: safetyReportsRes.results || [],
        safetyNotices: safetyNoticesRes.results || [],
        boardPosts: boardPostsRes.results || [],
        privacyRequests: privacyReqRes.results || [],
      });
    }

    const boardOfficialReplyMatch = path.match(/^\/api\/admin\/board\/(\d+)\/official-reply$/);
    if (method === "POST" && boardOfficialReplyMatch) {
      const denied = requireAdminRole(session, ["super_admin", "compliance"]);
      if (denied) return denied;
      const postId = Number(boardOfficialReplyMatch[1]);
      const body = (await request.json()) as { body?: string; status?: "answered" | "resolved" };
      const text = (body.body || "").trim().slice(0, 2000);
      if (!text) return adminJson({ error: "公式回答本文を入力してください。" }, 400);

      const postStatus = body.status === "resolved" ? "resolved" : "answered";
      const res = await env.DB.prepare(`
        INSERT INTO external_board_replies (post_id, author_name, author_role, is_official, body, created_at)
        VALUES (?, ?, 'Mono FIELD 公式担当', 1, ?, ?)
      `)
        .bind(postId, actorLabel, text, now.isoTimestamp)
        .run();

      await env.DB.prepare("UPDATE external_board_posts SET status = ?, updated_at = ? WHERE id = ?")
        .bind(postStatus, now.isoTimestamp, postId)
        .run();

      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "board.official_reply",
        resourceType: "board_post",
        resourceId: String(postId),
        ipAddress: ip,
        detail: { status: postStatus },
      });

      return adminJson({ ok: true, replyId: Number(res.meta.last_row_id || 0), status: postStatus }, 201);
    }

    const boardModMatch = path.match(/^\/api\/admin\/board\/(\d+)\/moderate$/);
    if (method === "POST" && boardModMatch) {
      const denied = requireAdminRole(session, ["super_admin", "compliance"]);
      if (denied) return denied;
      const postId = Number(boardModMatch[1]);
      const body = (await request.json()) as { isPinned?: boolean; status?: "open" | "answered" | "resolved" };
      if (body.isPinned !== undefined) {
        await env.DB.prepare("UPDATE external_board_posts SET is_pinned = ? WHERE id = ?")
          .bind(body.isPinned ? 1 : 0, postId)
          .run();
      }
      if (body.status) {
        await env.DB.prepare("UPDATE external_board_posts SET status = ? WHERE id = ?")
          .bind(body.status, postId)
          .run();
      }
      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "board.moderate",
        resourceType: "board_post",
        resourceId: String(postId),
        ipAddress: ip,
        detail: body as Record<string, unknown>,
      });
      return adminJson({ ok: true, postId });
    }

    if (method === "POST" && path === "/api/admin/safety/notice") {
      const denied = requireAdminRole(session, ["super_admin", "compliance"]);
      if (denied) return denied;
      const body = (await request.json()) as {
        category?: string;
        severity?: "info" | "advisory" | "recall";
        title?: string;
        targetProducts?: string;
        summary?: string;
        details?: string;
      };
      if (!body.title?.trim() || !body.summary?.trim() || !body.details?.trim()) {
        return adminJson({ error: "件名・要約・詳細本文は必須です。" }, 400);
      }
      const noticeId = `SAF-${now.isoDate.slice(0, 4)}-${randomDigits(3)}`;
      await env.DB.prepare(`
        INSERT INTO safety_notices (id, category, severity, title, target_products, summary, details, published_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published')
      `)
        .bind(
          noticeId,
          (body.category || "製品安全確認").trim().slice(0, 50),
          body.severity || "info",
          body.title.trim().slice(0, 140),
          (body.targetProducts || "対象製品全般").trim().slice(0, 160),
          body.summary.trim().slice(0, 300),
          body.details.trim().slice(0, 3000),
          now.isoDate
        )
        .run();

      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "safety.publish_notice",
        resourceType: "safety_notice",
        resourceId: noticeId,
        ipAddress: ip,
        detail: { severity: body.severity || "info", title: body.title.trim() },
      });
      return adminJson({ ok: true, id: noticeId }, 201);
    }

    const inqStatusMatch = path.match(/^\/api\/admin\/inquiries\/([A-Z0-9-]+)\/status$/i);
    if (method === "POST" && inqStatusMatch) {
      const denied = requireAdminRole(session, ["super_admin", "operations", "compliance"]);
      if (denied) return denied;
      const ticketNumber = inqStatusMatch[1].toUpperCase();
      const body = (await request.json()) as { status?: "received" | "in_progress" | "resolved" };
      const st = body.status || "resolved";
      await env.DB.prepare("UPDATE inquiries SET status = ? WHERE ticket_number = ?")
        .bind(st, ticketNumber)
        .run();
      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "inquiry.status_update",
        resourceType: "inquiry",
        resourceId: ticketNumber,
        ipAddress: ip,
        detail: { status: st },
      });
      return adminJson({ ok: true, ticketNumber, status: st });
    }

    const srStatusMatch = path.match(/^\/api\/admin\/safety\/report\/([A-Z0-9-]+)\/status$/i);
    if (method === "POST" && srStatusMatch) {
      const denied = requireAdminRole(session, ["super_admin", "compliance"]);
      if (denied) return denied;
      const reportNumber = srStatusMatch[1].toUpperCase();
      const body = (await request.json()) as { status?: "received" | "investigating" | "resolved" };
      const st = body.status || "resolved";
      await env.DB.prepare("UPDATE safety_reports SET status = ? WHERE report_number = ?")
        .bind(st, reportNumber)
        .run();
      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "safety_report.status_update",
        resourceType: "safety_report",
        resourceId: reportNumber,
        ipAddress: ip,
        detail: { status: st },
      });
      return adminJson({ ok: true, reportNumber, status: st });
    }

    // -------------------------------------------------------------------------
    // 8. SECURITY AUDIT LOGS (super_admin & compliance ONLY)
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/audit-logs") {
      const denied = requireAdminRole(session, ["super_admin", "compliance"]);
      if (denied) return denied;
      const rows = await env.DB.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150").all();
      return adminJson({ logs: rows.results || [] });
    }

    // -------------------------------------------------------------------------
    // 9. BACKUP SNAPSHOT VERIFICATION & TEST-DATA ISOLATION (super_admin ONLY)
    // -------------------------------------------------------------------------
    if (method === "GET" && path === "/api/admin/backup/snapshot") {
      const denied = requireAdminRole(session, ["super_admin"]);
      if (denied) return denied;

      const tables = [
        "products",
        "reviews",
        "orders",
        "payment_transactions",
        "return_requests",
        "inventory_movements",
        "safety_notices",
        "external_board_posts",
        "audit_logs",
      ] as const;

      const counts: Record<string, number> = {};
      for (const tbl of tables) {
        const r = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM ${tbl}`).first<{ cnt: number }>();
        counts[tbl] = Number(r?.cnt || 0);
      }

      const catalogDigestRows = await env.DB.prepare("SELECT id, sku, price, stock FROM products ORDER BY id ASC").all();
      const rawDigestInput = JSON.stringify({ counts, catalog: catalogDigestRows.results || [] });
      const hashBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawDigestInput));
      const sha256 = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "backup.snapshot_verified",
        resourceType: "database",
        resourceId: "mono-field-db",
        ipAddress: ip,
        detail: { sha256: sha256.slice(0, 16), totalTables: tables.length },
      });

      return adminJson({
        ok: true,
        database: "mono-field-db",
        snapshotAt: now.isoTimestamp,
        counts,
        integritySha256: sha256,
        runbook: "docs/BACKUP_AND_RECOVERY.md",
        cliCommand: "node scripts/d1-backup-restore.mjs backup && node scripts/d1-backup-restore.mjs verify-restore",
      });
    }

    if (method === "GET" && path === "/api/admin/test-data") {
      const denied = requireAdminRole(session, ["super_admin"]);
      if (denied) return denied;
      const [ord, tx, mail, rma, rev, inq, sr, bp] = await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM payment_transactions WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM order_emails WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM return_requests WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM reviews WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM inquiries WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM safety_reports WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM external_board_posts WHERE COALESCE(is_test, 0) = 1").first<{ cnt: number }>(),
      ]);
      return adminJson({
        testCounts: {
          orders: ord?.cnt ?? 0,
          paymentTransactions: tx?.cnt ?? 0,
          orderEmails: mail?.cnt ?? 0,
          returnRequests: rma?.cnt ?? 0,
          reviews: rev?.cnt ?? 0,
          inquiries: inq?.cnt ?? 0,
          safetyReports: sr?.cnt ?? 0,
          boardPosts: bp?.cnt ?? 0,
        },
      });
    }

    if (method === "DELETE" && path === "/api/admin/test-data") {
      const denied = requireAdminRole(session, ["super_admin"]);
      if (denied) return denied;
      await env.DB.prepare(
        "DELETE FROM external_board_replies WHERE post_id IN (SELECT id FROM external_board_posts WHERE COALESCE(is_test, 0) = 1)"
      ).run();
      const results = await Promise.all([
        env.DB.prepare("DELETE FROM order_emails WHERE COALESCE(is_test, 0) = 1").run(),
        env.DB.prepare("DELETE FROM return_requests WHERE COALESCE(is_test, 0) = 1").run(),
        env.DB.prepare("DELETE FROM payment_transactions WHERE COALESCE(is_test, 0) = 1").run(),
        env.DB.prepare("DELETE FROM orders WHERE COALESCE(is_test, 0) = 1").run(),
        env.DB.prepare("DELETE FROM reviews WHERE COALESCE(is_test, 0) = 1").run(),
        env.DB.prepare("DELETE FROM inquiries WHERE COALESCE(is_test, 0) = 1").run(),
        env.DB.prepare("DELETE FROM safety_reports WHERE COALESCE(is_test, 0) = 1").run(),
        env.DB.prepare("DELETE FROM external_board_posts WHERE COALESCE(is_test, 0) = 1").run(),
      ]);
      const deletedTotal = results.reduce((sum, r) => sum + Number(r.meta?.changes || 0), 0);
      await writeAuditLog(env.DB, {
        actor: actorId,
        actorType: "admin",
        action: "testdata.purged",
        resourceType: "database",
        resourceId: "is_test=1",
        ipAddress: ip,
        detail: { deletedTotal },
      });
      return adminJson({ ok: true, deletedTotal, message: `分離されたテストデータ合計 ${deletedTotal} 件を完全に削除しました。` });
    }

    return adminJson({ error: "Not Found" }, 404);
  } catch (err) {
    console.error("Admin API error:", err);
    return adminJson({ error: "管理コンソールAPI処理中にエラーが発生しました。" }, 500);
  }
}
