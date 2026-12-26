import { FormEvent, useCallback, useEffect, useState } from "react";
import { formatJapaneseDateTime, formatYen } from "../lib/format";

interface AdminPageProps {
  onNavigate: (path: string) => void;
  onInventoryOrOrderChanged?: () => void;
}

type AdminTab = "dashboard" | "orders" | "inventory" | "returns" | "emails" | "compliance" | "audit";

interface OperatorInfo {
  id: string;
  name: string;
  role: "super_admin" | "operations" | "compliance" | string;
  permissions?: string[];
  expiresAt?: string;
}

interface BackupSnapshotSummary {
  generatedAt: string;
  totalRows: number;
  checksumSha256: string;
  tables: Array<{ table: string; rows: number }>;
}

interface TestDataSummary {
  counts: {
    orders: number;
    reviews: number;
    inquiries: number;
    safetyReports: number;
    boardPosts: number;
    paymentTransactions: number;
    returnRequests: number;
    orderEmails: number;
  };
  total: number;
}

interface DashboardData {
  kpis: {
    totalOrders: number;
    netRevenue: number;
    awaitingPayment: number;
    unshipped: number;
    inTransit: number;
    delivered: number;
    openRmas: number;
    openSafetyReports: number;
    openInquiries: number;
    lowStockCount: number;
  };
  lowStockProducts: Array<{ id: string; slug: string; sku: string; name: string; stock: number; price: number; sales_count: number }>;
  recentOrders: Array<{
    order_number: string;
    status: string;
    status_label: string;
    customer_name: string;
    customer_email: string;
    total: number;
    payment_method_label: string;
    tracking_number: string | null;
    created_at: string;
  }>;
}

interface AdminOrderItem {
  orderNumber: string;
  status: string;
  statusLabel: string;
  paymentStatus: string;
  trackingNumber: string | null;
  carrier: string;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  refundedAmount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  paymentMethodLabel: string;
  total: number;
  items: Array<{ name: string; sku: string; quantity: number; lineTotal: number }>;
  transactions: Array<{ transaction_id: string; txn_type: string; amount: number; status: string; created_at: string }>;
  emailCount: number;
  createdAt: string;
}

interface AdminInventoryProduct {
  id: string;
  slug: string;
  sku: string;
  brand: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  sales_count: number;
}

interface AdminInventoryMovement {
  id: number;
  product_id: string;
  sku: string;
  product_name: string;
  movement_type: string;
  delta: number;
  before_stock: number;
  after_stock: number;
  reference_id: string | null;
  actor: string;
  note: string | null;
  created_at: string;
}

interface AdminReturnRow {
  id: number;
  rma_number: string;
  order_number: string;
  customer_email: string;
  customer_name: string;
  request_type: string;
  reason_category: string;
  reason_detail: string;
  refund_amount: number;
  status: string;
  status_label: string;
  shipping_cost_bearer: string;
  operator_note: string | null;
  restocked: number;
  created_at: string;
  updated_at: string;
}

interface AdminEmailRow {
  id: number;
  order_number: string;
  email_type: string;
  from_address: string;
  to_address: string;
  subject: string;
  text_body: string;
  delivery_status: string;
  delivery_provider: string;
  created_at: string;
}

interface AdminComplianceData {
  inquiries: Array<{
    ticket_number: string;
    category: string;
    order_number: string | null;
    name: string;
    email: string;
    message: string;
    status: string;
    created_at: string;
  }>;
  safetyReports: Array<{
    report_number: string;
    product_name: string;
    order_number: string | null;
    symptom_type: string;
    reporter_name: string;
    reporter_email: string;
    details: string;
    status: string;
    created_at: string;
  }>;
  safetyNotices: Array<{
    id: string;
    category: string;
    severity: string;
    title: string;
    published_at: string;
    status: string;
  }>;
  boardPosts: Array<{
    id: number;
    category: string;
    title: string;
    body: string;
    author_name: string;
    is_pinned: number;
    status: string;
    reply_count: number;
    report_count: number;
    created_at: string;
  }>;
}

interface AuditLogRow {
  id: number;
  actor: string;
  actor_type: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  ip_address: string | null;
  detail: string | null;
  created_at: string;
}

async function adminFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export function AdminPage({ onNavigate, onInventoryOrOrderChanged }: AdminPageProps) {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [operator, setOperator] = useState<OperatorInfo | null>(null);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPasscode, setLoginPasscode] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>("dashboard");
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Tab states
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [orders, setOrders] = useState<AdminOrderItem[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [refundAmountDrafts, setRefundAmountDrafts] = useState<Record<string, string>>({});
  const [refundReasonDrafts, setRefundReasonDrafts] = useState<Record<string, string>>({});

  const [invProducts, setInvProducts] = useState<AdminInventoryProduct[]>([]);
  const [invMovements, setInvMovements] = useState<AdminInventoryMovement[]>([]);
  const [invSearch, setInvSearch] = useState("");
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const [returnsList, setReturnsList] = useState<AdminReturnRow[]>([]);
  const [rmaNotes, setRmaNotes] = useState<Record<string, string>>({});

  const [emailsList, setEmailsList] = useState<AdminEmailRow[]>([]);
  const [compliance, setCompliance] = useState<AdminComplianceData | null>(null);
  const [boardReplies, setBoardReplies] = useState<Record<number, string>>({});
  const [newNoticeTitle, setNewNoticeTitle] = useState("");
  const [newNoticeCategory, setNewNoticeCategory] = useState("PSE・電気用品安全");
  const [newNoticeSeverity, setNewNoticeSeverity] = useState<"info" | "advisory" | "recall">("info");
  const [newNoticeTarget, setNewNoticeTarget] = useState("");
  const [newNoticeSummary, setNewNoticeSummary] = useState("");
  const [newNoticeDetails, setNewNoticeDetails] = useState("");

  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [backupSnapshot, setBackupSnapshot] = useState<BackupSnapshotSummary | null>(null);
  const [testDataSummary, setTestDataSummary] = useState<TestDataSummary | null>(null);

  const isSuperAdmin = operator?.role === "super_admin";
  const canOps = operator?.role === "super_admin" || operator?.role === "operations";
  const canCompliance = operator?.role === "super_admin" || operator?.role === "compliance";

  const loadTab = useCallback(
    async (target: AdminTab) => {
      try {
        if (target === "dashboard") {
          setDashboard(await adminFetch<DashboardData>("/api/admin/dashboard"));
        } else if (target === "orders") {
          const qs = new URLSearchParams();
          if (orderStatusFilter !== "all") qs.set("status", orderStatusFilter);
          if (orderSearch.trim()) qs.set("q", orderSearch.trim());
          const d = await adminFetch<{ orders: AdminOrderItem[] }>(`/api/admin/orders?${qs.toString()}`);
          setOrders(d.orders);
        } else if (target === "inventory") {
          const d = await adminFetch<{ products: AdminInventoryProduct[]; movements: AdminInventoryMovement[] }>(
            "/api/admin/inventory"
          );
          setInvProducts(d.products);
          setInvMovements(d.movements);
        } else if (target === "returns") {
          const d = await adminFetch<{ returns: AdminReturnRow[] }>("/api/admin/returns");
          setReturnsList(d.returns);
        } else if (target === "emails") {
          const d = await adminFetch<{ emails: AdminEmailRow[] }>("/api/admin/emails");
          setEmailsList(d.emails);
        } else if (target === "compliance") {
          setCompliance(await adminFetch<AdminComplianceData>("/api/admin/compliance"));
        } else if (target === "audit") {
          const [logsData, testRes] = await Promise.all([
            adminFetch<{ logs: AuditLogRow[] }>("/api/admin/audit-logs"),
            adminFetch<TestDataSummary>("/api/admin/test-data").catch(() => null),
          ]);
          setAuditLogs(logsData.logs);
          if (testRes) setTestDataSummary(testRes);
        }
      } catch (err) {
        setBanner({ type: "error", text: err instanceof Error ? err.message : "データの読み込みに失敗しました。" });
      }
    },
    [orderStatusFilter, orderSearch]
  );

  useEffect(() => {
    adminFetch<{ authenticated: boolean; operator: OperatorInfo | null }>("/api/admin/me")
      .then((res) => {
        if (res.authenticated && res.operator) {
          setOperator(res.operator);
        }
      })
      .catch(() => {})
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (operator) {
      loadTab(tab);
    }
  }, [operator, tab, loadTab]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError("");
    try {
      const res = await adminFetch<{ authenticated: boolean; operator: OperatorInfo }>("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ email: loginEmail.trim(), passcode: loginPasscode }),
      });
      setOperator(res.operator);
      setLoginPasscode("");
      setTab(res.operator.role === "compliance" ? "compliance" : "dashboard");
      setBanner({ type: "success", text: `${res.operator.name}（権限：${res.operator.role}）としてサインインしました。` });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "サインインに失敗しました。");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await adminFetch("/api/admin/logout", { method: "POST" }).catch(() => {});
    setOperator(null);
    setBanner(null);
    setBackupSnapshot(null);
    setTestDataSummary(null);
  };

  const runOrderAction = async (
    orderNumber: string,
    action: "confirm_payment" | "start_preparing" | "ship" | "deliver" | "cancel"
  ) => {
    setBusyKey(`${orderNumber}:${action}`);
    setBanner(null);
    try {
      const res = await adminFetch<{ statusLabel?: string; trackingNumber?: string }>(
        `/api/admin/orders/${encodeURIComponent(orderNumber)}/action`,
        {
          method: "POST",
          body: JSON.stringify({
            action,
            trackingNumber: trackingDrafts[orderNumber] || undefined,
            reason: action === "cancel" ? "管理コンソールからのキャンセル・返金処理" : undefined,
          }),
        }
      );
      setBanner({
        type: "success",
        text: `${orderNumber} を「${res.statusLabel || action}」へ更新しました${res.trackingNumber ? `（伝票番号：${res.trackingNumber}）` : ""}。`,
      });
      await loadTab("orders");
      onInventoryOrOrderChanged?.();
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "注文更新に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handleManualRefund = async (o: AdminOrderItem) => {
    const remaining = Math.max(0, o.total - (o.refundedAmount || 0));
    const amt = Number(refundAmountDrafts[o.orderNumber] || remaining);
    if (!Number.isInteger(amt) || amt <= 0 || amt > remaining) {
      setBanner({ type: "error", text: `返金額は 1〜${remaining.toLocaleString("ja-JP")} 円の整数で指定してください。` });
      return;
    }
    if (!window.confirm(`${o.orderNumber} に対して ${formatYen(amt)} の返金を実行しますか？`)) return;
    setBusyKey(`${o.orderNumber}:refund`);
    setBanner(null);
    try {
      const res = await adminFetch<{ message?: string }>(`/api/admin/orders/${encodeURIComponent(o.orderNumber)}/refund`, {
        method: "POST",
        body: JSON.stringify({
          amount: amt,
          reason: refundReasonDrafts[o.orderNumber]?.trim() || "管理コンソールからの返金処理",
        }),
      });
      setBanner({ type: "success", text: res.message || `${o.orderNumber} の返金処理を実行しました。` });
      await loadTab("orders");
      onInventoryOrOrderChanged?.();
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "返金処理に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handleChargebackAction = async (orderNumber: string, stage: "disputed" | "lost" | "won") => {
    const labels = { disputed: "チャージバック係争開始", lost: "チャージバック敗訴確定", won: "チャージバック反証勝訴" };
    if (!window.confirm(`${orderNumber} に対して「${labels[stage]}」を反映しますか？`)) return;
    setBusyKey(`${orderNumber}:cb:${stage}`);
    setBanner(null);
    try {
      const res = await adminFetch<{ message?: string }>(`/api/admin/orders/${encodeURIComponent(orderNumber)}/chargeback`, {
        method: "POST",
        body: JSON.stringify({ stage, reason: labels[stage] }),
      });
      setBanner({ type: "success", text: res.message || `${orderNumber} のチャージバック状態を更新しました。` });
      await loadTab("orders");
      onInventoryOrOrderChanged?.();
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "チャージバック更新に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyBackupSnapshot = async () => {
    setBusyKey("backup:snapshot");
    setBanner(null);
    try {
      const snap = await adminFetch<BackupSnapshotSummary>("/api/admin/backup/snapshot");
      setBackupSnapshot(snap);
      setBanner({
        type: "success",
        text: `D1バックアップ整合性スナップショットを検証しました（全${snap.tables.length}テーブル / ${snap.totalRows}件 / SHA-256: ${snap.checksumSha256.slice(0, 16)}...）。`,
      });
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "バックアップ検証に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePurgeTestData = async () => {
    if (!window.confirm("テスト区分（is_test = 1）の注文・レビュー・掲示板・問い合わせデータを本番DBから完全に削除しますか？")) return;
    setBusyKey("testdata:purge");
    setBanner(null);
    try {
      const res = await adminFetch<{ message?: string }>("/api/admin/test-data", { method: "DELETE" });
      setBanner({ type: "success", text: res.message || "テストデータを完全に削除しました。" });
      await loadTab("audit");
      onInventoryOrOrderChanged?.();
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "テストデータ削除に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAdjustInventory = async (p: AdminInventoryProduct, delta?: number) => {
    setBusyKey(`inv:${p.id}`);
    setBanner(null);
    try {
      const customStock = stockDrafts[p.id];
      const customPrice = priceDrafts[p.id];
      const body: Record<string, unknown> = {
        movementType: delta && delta > 0 ? "restock" : "adjustment",
        note: delta ? `管理コンソール入出庫 (${delta > 0 ? `+${delta}` : delta}点)` : "管理コンソール棚卸・価格更新",
      };
      if (delta !== undefined) body.delta = delta;
      else if (customStock !== undefined && customStock !== "") body.newStock = Number(customStock);
      if (isSuperAdmin && customPrice !== undefined && customPrice !== "") body.newPrice = Number(customPrice);

      await adminFetch(`/api/admin/inventory/${encodeURIComponent(p.id)}/adjust`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setBanner({ type: "success", text: `「${p.name}」（${p.sku}）の在庫・価格を更新し入出庫台帳へ記録しました。` });
      await loadTab("inventory");
      onInventoryOrOrderChanged?.();
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "在庫調整に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateRma = async (
    rmaNumber: string,
    status: "inspecting" | "approved_refund" | "exchanged" | "rejected",
    restock = false
  ) => {
    setBusyKey(`rma:${rmaNumber}:${status}`);
    setBanner(null);
    try {
      await adminFetch(`/api/admin/returns/${encodeURIComponent(rmaNumber)}/update`, {
        method: "POST",
        body: JSON.stringify({
          status,
          operatorNote: rmaNotes[rmaNumber] || "",
          restock,
        }),
      });
      setBanner({
        type: "success",
        text: `${rmaNumber} のステータスを更新し、お客様へ公式進捗・返金メールを送信しました。`,
      });
      await loadTab("returns");
      onInventoryOrOrderChanged?.();
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "RMA更新に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handleResendEmail = async (emailId: number) => {
    setBusyKey(`email:${emailId}`);
    setBanner(null);
    try {
      await adminFetch(`/api/admin/emails/${emailId}/resend`, { method: "POST" });
      setBanner({ type: "success", text: `メール #${emailId} の再送信を実行し配信ログへ記録しました。` });
      await loadTab("emails");
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "メール再送に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBoardOfficialReply = async (postId: number, status: "answered" | "resolved") => {
    const text = (boardReplies[postId] || "").trim();
    if (!text) return;
    setBusyKey(`board:${postId}`);
    try {
      await adminFetch(`/api/admin/board/${postId}/official-reply`, {
        method: "POST",
        body: JSON.stringify({ body: text, status }),
      });
      setBoardReplies((prev) => ({ ...prev, [postId]: "" }));
      setBanner({ type: "success", text: `社外掲示板スレッド #${postId} に「Mono FIELD 公式」として回答を投稿しました。` });
      await loadTab("compliance");
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "公式回答の投稿に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePublishNotice = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey("safety:publish");
    try {
      const res = await adminFetch<{ id: string }>("/api/admin/safety/notice", {
        method: "POST",
        body: JSON.stringify({
          category: newNoticeCategory,
          severity: newNoticeSeverity,
          title: newNoticeTitle,
          targetProducts: newNoticeTarget,
          summary: newNoticeSummary,
          details: newNoticeDetails,
        }),
      });
      setNewNoticeTitle("");
      setNewNoticeTarget("");
      setNewNoticeSummary("");
      setNewNoticeDetails("");
      setBanner({ type: "success", text: `製品安全お知らせ（${res.id}）を公開しました。` });
      await loadTab("compliance");
    } catch (err) {
      setBanner({ type: "error", text: err instanceof Error ? err.message : "お知らせ公開に失敗しました。" });
    } finally {
      setBusyKey(null);
    }
  };

  if (checkingAuth) {
    return (
      <div className="container" style={{ padding: "4rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
        運営管理コンソールの認証状態を確認しています...
      </div>
    );
  }

  if (!operator) {
    return (
      <div className="container" style={{ padding: "3rem 1.25rem 5rem", maxWidth: "500px" }}>
        <div className="checkout-card">
          <div className="eyebrow">MONO FIELD BACK-OFFICE OPERATIONS</div>
          <h1 style={{ margin: "0.3rem 0 0.5rem", fontSize: "20px", fontWeight: 700 }}>
            株式会社Mono FIELD 運営管理コンソール
          </h1>
          <p style={{ margin: "0 0 1.25rem", fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.7 }}>
            権限分離（統括管理／受注出荷・在庫／法務コンプライアンス）に対応した関係者専用コンソールです。社内発行のオペレーターIDと管理パスコードを入力してください。
          </p>

          <form onSubmit={handleLogin}>
            <div className="field" style={{ marginBottom: "0.9rem" }}>
              <label htmlFor="admin-email">オペレーターID（社内メールアドレス）</label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                placeholder="operator@monofield.jp"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginBottom: "1rem" }}>
              <label htmlFor="admin-passcode">管理パスコード</label>
              <input
                id="admin-passcode"
                type="password"
                required
                autoComplete="current-password"
                value={loginPasscode}
                onChange={(e) => setLoginPasscode(e.target.value)}
              />
            </div>

            {loginError && (
              <div className="alert-box error" role="alert" style={{ marginBottom: "0.9rem" }}>
                {loginError}
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={loggingIn}>
              {loggingIn ? "認証中..." : "管理コンソールへサインイン"}
            </button>
          </form>

          <div style={{ marginTop: "1rem", textAlign: "center" }}>
            <button type="button" className="link-btn" style={{ fontSize: "12px" }} onClick={() => onNavigate("/")}>
              ← 公式オンラインストアへ戻る
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredInv = invProducts.filter((p) => {
    const q = invSearch.trim().toLowerCase();
    if (!q) return true;
    return `${p.sku} ${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q);
  });

  const allowedTabs: Array<[AdminTab, string]> = [
    ["dashboard", "1. ダッシュボード"],
    ...(canOps ? ([["orders", "2. 注文・出荷・返金 (OMS)"]] as Array<[AdminTab, string]>) : []),
    ...(canOps ? ([["inventory", "3. 在庫・入出庫台帳 (WMS)"]] as Array<[AdminTab, string]>) : []),
    ...(canOps ? ([["returns", "4. 返品・保証 (RMA)"]] as Array<[AdminTab, string]>) : []),
    ...(canOps ? ([["emails", "5. 公式メール配信ログ"]] as Array<[AdminTab, string]>) : []),
    ...(canCompliance ? ([["compliance", "6. 掲示板・安全・問合"]] as Array<[AdminTab, string]>) : []),
    ...(isSuperAdmin ? ([["audit", "7. 監査ログ・DR・テスト分離"]] as Array<[AdminTab, string]>) : []),
  ];

  return (
    <div className="container admin-layout" style={{ paddingTop: "1.5rem", paddingBottom: "4.5rem" }}>
      <div className="admin-header-bar">
        <div>
          <div className="eyebrow">MONO FIELD OPERATIONS CONSOLE (RBAC / OMS / WMS / RMA / DR / AUDIT)</div>
          <h1 style={{ margin: "0.2rem 0 0", fontSize: "20px", fontWeight: 700 }}>
            運営管理コンソール
          </h1>
          <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "0.2rem", display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <span>ログイン中：<strong>{operator.name}</strong></span>
            <span className="ec-badge ok mono">ROLE: {operator.role}</span>
            {operator.permissions && (
              <span className="mono" style={{ fontSize: "11px" }}>
                権限：{operator.permissions.join(", ")}
              </span>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadTab(tab)}>
            最新データへ更新
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("/")}>
            ストアを見る
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
            サインアウト
          </button>
        </div>
      </div>

      <nav className="admin-tabs" aria-label="管理機能タブ">
        {allowedTabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`admin-tab-btn ${tab === key ? "active" : ""}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      {banner && (
        <div className={`alert-box ${banner.type}`} role="status" style={{ marginBottom: "1rem" }}>
          {banner.text}
        </div>
      )}

      {/* TAB 1: DASHBOARD */}
      {tab === "dashboard" && dashboard && (
        <div>
          <div className="admin-kpi-grid">
            <div className="admin-kpi-card">
              <span>有効売上累計（本番・税込）</span>
              <strong className="mono">{formatYen(dashboard.kpis.netRevenue)}</strong>
              <small>本番受注 {dashboard.kpis.totalOrders} 件（テストデータ分離済）</small>
            </div>
            <div className="admin-kpi-card">
              <span>未出荷（出荷手配待ち・梱包中）</span>
              <strong className="mono" style={{ color: dashboard.kpis.unshipped > 0 ? "#b12704" : "inherit" }}>
                {dashboard.kpis.unshipped} 件
              </strong>
              <small>入金待ち {dashboard.kpis.awaitingPayment} 件</small>
            </div>
            <div className="admin-kpi-card">
              <span>配送中 / 配達完了</span>
              <strong className="mono">{dashboard.kpis.inTransit} / {dashboard.kpis.delivered} 件</strong>
              <small>ヤマト運輸 宅急便</small>
            </div>
            <div className="admin-kpi-card">
              <span>未処理RMA / 問合 / 安全報告</span>
              <strong className="mono">
                {dashboard.kpis.openRmas} / {dashboard.kpis.openInquiries} / {dashboard.kpis.openSafetyReports}
              </strong>
              <small>要在庫補充（残15未満）{dashboard.kpis.lowStockCount} 商品</small>
            </div>
          </div>

          <div className="admin-two-col">
            <div className="ec-panel">
              <h2 style={{ margin: "0 0 0.75rem", fontSize: "15px" }}>在庫アラート（残り15点未満）</h2>
              <div className="table-wrapper">
                <table className="data-table" style={{ fontSize: "12.5px" }}>
                  <thead><tr><th>型番</th><th>商品名</th><th>現在庫</th><th>販売数</th></tr></thead>
                  <tbody>
                    {dashboard.lowStockProducts.map((p) => (
                      <tr key={p.id}>
                        <td className="mono">{p.sku}</td>
                        <td>{p.name}</td>
                        <td className="mono" style={{ color: p.stock <= 5 ? "#b12704" : "#8a5300", fontWeight: 700 }}>{p.stock}点</td>
                        <td className="mono">{p.sales_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="ec-panel">
              <h2 style={{ margin: "0 0 0.75rem", fontSize: "15px" }}>最近の受注（本番）</h2>
              <div className="table-wrapper">
                <table className="data-table" style={{ fontSize: "12.5px" }}>
                  <thead><tr><th>注文番号</th><th>お客様</th><th>合計</th><th>状態</th></tr></thead>
                  <tbody>
                    {dashboard.recentOrders.map((o) => (
                      <tr key={o.order_number}>
                        <td className="mono">{o.order_number}</td>
                        <td>{o.customer_name}</td>
                        <td className="mono">{formatYen(o.total)}</td>
                        <td>{o.status_label}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: OMS ORDERS, SHIPPING, REFUNDS & CHARGEBACKS */}
      {tab === "orders" && canOps && (
        <div className="ec-panel">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", marginBottom: "1rem", alignItems: "center" }}>
            <select
              className="toolbar-select"
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
            >
              <option value="all">すべてのステータス</option>
              <option value="awaiting_payment">入金待ち（銀行/コンビニ）</option>
              <option value="paid">決済確認済（出荷手配待ち）</option>
              <option value="preparing">出荷作業中（検品・梱包中）</option>
              <option value="shipped">発送完了（配送中）</option>
              <option value="delivered">配達完了</option>
              <option value="return_requested">返品・保証申請中</option>
              <option value="chargeback_disputed">チャージバック係争中</option>
              <option value="chargeback_lost">チャージバック確定</option>
              <option value="cancelled">キャンセル済</option>
              <option value="refunded">返金完了</option>
            </select>
            <input
              type="search"
              className="toolbar-input"
              placeholder="注文番号・氏名・メール・伝票番号で検索"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
            />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadTab("orders")}>
              検索
            </button>
          </div>

          {orders.length === 0 ? (
            <p style={{ color: "var(--ink-muted)" }}>該当する注文はありません。</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              {orders.map((o) => {
                const refundableRemaining = Math.max(0, o.total - (o.refundedAmount || 0));
                return (
                  <div key={o.orderNumber} className="admin-order-card">
                    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem" }}>
                      <div>
                        <strong className="mono" style={{ fontSize: "14.5px" }}>{o.orderNumber}</strong>
                        <span className="ec-badge" style={{ marginLeft: "0.5rem" }}>{o.statusLabel}</span>
                        <span className="ec-badge mono" style={{ marginLeft: "0.35rem" }}>決済: {o.paymentStatus}</span>
                        <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "0.2rem" }}>
                          {formatJapaneseDateTime(o.createdAt)} ／ {o.customerName} 様（{o.customerEmail}）／ {o.paymentMethodLabel}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--ink-secondary)" }}>
                          お届け先：{o.shippingAddress}
                          {o.trackingNumber && <> ／ 伝票番号：<strong className="mono">{o.trackingNumber}</strong></>}
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <strong className="mono" style={{ fontSize: "16px" }}>{formatYen(o.total)}</strong>
                        {o.refundedAmount > 0 && (
                          <div className="mono" style={{ fontSize: "11.5px", color: "#b12704" }}>
                            返金済：{formatYen(o.refundedAmount)}
                          </div>
                        )}
                        <div style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                          送信メール {o.emailCount}通 ／ 決済ログ {o.transactions.length}件
                        </div>
                      </div>
                    </div>

                    <div style={{ fontSize: "12px", marginTop: "0.45rem", color: "var(--ink-secondary)" }}>
                      商品：{o.items.map((i) => `${i.name} ×${i.quantity}`).join("、")}
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginTop: "0.75rem", alignItems: "center" }}>
                      {o.status.startsWith("awaiting_") && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyKey === `${o.orderNumber}:confirm_payment`}
                          onClick={() => runOrderAction(o.orderNumber, "confirm_payment")}
                        >
                          入金確認＆通知メール送信
                        </button>
                      )}
                      {o.status === "paid" && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busyKey === `${o.orderNumber}:start_preparing`}
                          onClick={() => runOrderAction(o.orderNumber, "start_preparing")}
                        >
                          検品・梱包開始
                        </button>
                      )}
                      {(o.status === "paid" || o.status === "preparing") && (
                        <>
                          <input
                            type="text"
                            className="toolbar-input mono"
                            style={{ width: "175px", padding: "0.3rem 0.5rem", fontSize: "12px" }}
                            placeholder="伝票番号(空欄で自動採番)"
                            value={trackingDrafts[o.orderNumber] || ""}
                            onChange={(e) => setTrackingDrafts((prev) => ({ ...prev, [o.orderNumber]: e.target.value }))}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyKey === `${o.orderNumber}:ship`}
                            onClick={() => runOrderAction(o.orderNumber, "ship")}
                          >
                            発送完了＆追跡メール送信
                          </button>
                        </>
                      )}
                      {o.status === "shipped" && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busyKey === `${o.orderNumber}:deliver`}
                          onClick={() => runOrderAction(o.orderNumber, "deliver")}
                        >
                          配達完了にする
                        </button>
                      )}
                      {o.status !== "cancelled" && o.status !== "refunded" && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: "#b12704" }}
                          disabled={busyKey === `${o.orderNumber}:cancel`}
                          onClick={() => runOrderAction(o.orderNumber, "cancel")}
                        >
                          キャンセル・在庫戻入・返金
                        </button>
                      )}
                    </div>

                    {/* Partial/Full Refund & Chargeback Controls */}
                    {refundableRemaining > 0 && o.paymentStatus !== "pending" && o.status !== "cancelled" && (
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "0.45rem",
                          marginTop: "0.6rem",
                          paddingTop: "0.6rem",
                          borderTop: "1px dashed var(--border-hairline)",
                          alignItems: "center",
                        }}
                      >
                        <input
                          type="number"
                          min={1}
                          max={refundableRemaining}
                          className="toolbar-input mono"
                          style={{ width: "110px", padding: "0.25rem 0.45rem", fontSize: "12px" }}
                          placeholder={`上限 ¥${refundableRemaining}`}
                          value={refundAmountDrafts[o.orderNumber] ?? String(refundableRemaining)}
                          onChange={(e) => setRefundAmountDrafts((p) => ({ ...p, [o.orderNumber]: e.target.value }))}
                        />
                        <input
                          type="text"
                          className="toolbar-input"
                          style={{ width: "210px", padding: "0.25rem 0.45rem", fontSize: "12px" }}
                          placeholder="返金理由（メール通知へ記載）"
                          value={refundReasonDrafts[o.orderNumber] || ""}
                          onChange={(e) => setRefundReasonDrafts((p) => ({ ...p, [o.orderNumber]: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busyKey === `${o.orderNumber}:refund`}
                          onClick={() => handleManualRefund(o)}
                        >
                          一部/全額返金＆通知送信
                        </button>
                        {isSuperAdmin && (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: "#b12704" }}
                              disabled={Boolean(busyKey)}
                              onClick={() => handleChargebackAction(o.orderNumber, "disputed")}
                            >
                              CB係争登録
                            </button>
                            {o.status === "chargeback_disputed" && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ color: "#b12704" }}
                                  disabled={Boolean(busyKey)}
                                  onClick={() => handleChargebackAction(o.orderNumber, "lost")}
                                >
                                  CB敗訴確定
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={Boolean(busyKey)}
                                  onClick={() => handleChargebackAction(o.orderNumber, "won")}
                                >
                                  CB勝訴復帰
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: WMS INVENTORY & LEDGER */}
      {tab === "inventory" && canOps && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="ec-panel">
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.6rem", marginBottom: "0.85rem" }}>
              <h2 style={{ margin: 0, fontSize: "16px" }}>商品別リアルタイム在庫・価格管理（WMS）</h2>
              <input
                type="search"
                className="toolbar-input"
                placeholder="型番・商品名・ブランド検索"
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
              />
            </div>
            <div className="table-wrapper">
              <table className="data-table" style={{ fontSize: "12.5px" }}>
                <thead>
                  <tr>
                    <th>型番 / ブランド</th>
                    <th>商品名</th>
                    <th>税込価格{!isSuperAdmin ? "（閲覧のみ）" : ""}</th>
                    <th>現在庫</th>
                    <th>販売累計</th>
                    <th>クイック入庫 / 棚卸調整</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInv.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.sku}<br /><span style={{ color: "var(--ink-muted)" }}>{p.brand}</span></td>
                      <td>{p.name}</td>
                      <td>
                        <input
                          type="number"
                          className="mono"
                          disabled={!isSuperAdmin}
                          style={{ width: "84px", padding: "0.25rem 0.4rem", border: "1px solid var(--border-strong)" }}
                          value={priceDrafts[p.id] ?? String(p.price)}
                          onChange={(e) => setPriceDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          className="mono"
                          style={{
                            width: "68px",
                            padding: "0.25rem 0.4rem",
                            border: "1px solid var(--border-strong)",
                            color: p.stock === 0 ? "#b12704" : "inherit",
                            fontWeight: p.stock < 15 ? 700 : 400,
                          }}
                          value={stockDrafts[p.id] ?? String(p.stock)}
                          onChange={(e) => setStockDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        />
                      </td>
                      <td className="mono">{p.sales_count}</td>
                      <td>
                        <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                          <button type="button" className="btn btn-secondary btn-sm" disabled={busyKey === `inv:${p.id}`} onClick={() => handleAdjustInventory(p, 20)}>
                            +20入庫
                          </button>
                          <button type="button" className="btn btn-primary btn-sm" disabled={busyKey === `inv:${p.id}`} onClick={() => handleAdjustInventory(p)}>
                            保存
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="ec-panel">
            <h2 style={{ margin: "0 0 0.75rem", fontSize: "15px" }}>在庫入出庫履歴（inventory_movements 台帳）</h2>
            <div className="table-wrapper">
              <table className="data-table" style={{ fontSize: "12px" }}>
                <thead>
                  <tr><th>日時</th><th>種別</th><th>型番 / 商品</th><th>増減</th><th>推移</th><th>参照番号</th><th>実行者</th><th>摘要</th></tr>
                </thead>
                <tbody>
                  {invMovements.map((m) => (
                    <tr key={m.id}>
                      <td className="mono">{formatJapaneseDateTime(m.created_at)}</td>
                      <td className="mono">{m.movement_type}</td>
                      <td>{m.sku} {m.product_name}</td>
                      <td className="mono" style={{ color: m.delta < 0 ? "#b12704" : "var(--accent-moss)", fontWeight: 700 }}>
                        {m.delta > 0 ? `+${m.delta}` : m.delta}
                      </td>
                      <td className="mono">{m.before_stock} → {m.after_stock}</td>
                      <td className="mono">{m.reference_id || "-"}</td>
                      <td>{m.actor}</td>
                      <td>{m.note || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: RMA RETURNS / WARRANTY */}
      {tab === "returns" && canOps && (
        <div className="ec-panel">
          <h2 style={{ margin: "0 0 0.9rem", fontSize: "16px" }}>返品・交換・1年間国内店舗保証 管理（RMA）</h2>
          {returnsList.length === 0 ? (
            <p style={{ color: "var(--ink-muted)" }}>現在、受付済みのRMA申請はありません。</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              {returnsList.map((r) => (
                <div key={r.rma_number} className="admin-order-card">
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                    <div>
                      <strong className="mono">{r.rma_number}</strong>（注文：<span className="mono">{r.order_number}</span>）
                      <span className="ec-badge ok" style={{ marginLeft: "0.5rem" }}>{r.status_label}</span>
                      <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "0.2rem" }}>
                        {r.customer_name} 様（{r.customer_email}）／ 区分：{r.reason_category} ／ 送料：{r.shipping_cost_bearer === "company" ? "当社負担" : "お客様負担"}
                      </div>
                    </div>
                    <div className="mono" style={{ fontSize: "13px" }}>
                      {r.refund_amount > 0 ? `返金対象 ${formatYen(r.refund_amount)}` : "交換・保証対応"}
                    </div>
                  </div>
                  <p style={{ margin: "0.5rem 0", fontSize: "12.5px" }}>{r.reason_detail}</p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", alignItems: "center" }}>
                    <input
                      type="text"
                      className="toolbar-input"
                      style={{ flex: 1, minWidth: "220px" }}
                      placeholder="お客様への連絡メモ（公式通知メールに記載されます）"
                      value={rmaNotes[r.rma_number] ?? (r.operator_note || "")}
                      onChange={(e) => setRmaNotes((prev) => ({ ...prev, [r.rma_number]: e.target.value }))}
                    />
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleUpdateRma(r.rma_number, "inspecting")}>
                      検品中にする
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleUpdateRma(r.rma_number, "approved_refund", true)}>
                      返金完了＋良品再入庫
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleUpdateRma(r.rma_number, "exchanged")}>
                      交換品発送済
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleUpdateRma(r.rma_number, "rejected")}>
                      対象外クローズ
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: EMAIL OUTBOX LOG & RESEND */}
      {tab === "emails" && canOps && (
        <div className="ec-panel">
          <h2 style={{ margin: "0 0 0.85rem", fontSize: "16px" }}>公式トランザクションメール配信ログ・再送管理</h2>
          <div className="table-wrapper">
            <table className="data-table" style={{ fontSize: "12px" }}>
              <thead>
                <tr><th>ID</th><th>送信日時</th><th>注文番号</th><th>宛先</th><th>件名</th><th>経路/状態</th><th>操作</th></tr>
              </thead>
              <tbody>
                {emailsList.map((e) => (
                  <tr key={e.id}>
                    <td className="mono">#{e.id}</td>
                    <td className="mono">{formatJapaneseDateTime(e.created_at)}</td>
                    <td className="mono">{e.order_number}</td>
                    <td className="mono">{e.to_address}</td>
                    <td>
                      <details>
                        <summary style={{ cursor: "pointer" }}>{e.subject}</summary>
                        <pre className="email-preview-pre" style={{ marginTop: "0.4rem" }}>{e.text_body}</pre>
                      </details>
                    </td>
                    <td className="mono">{e.delivery_provider} / {e.delivery_status}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busyKey === `email:${e.id}`}
                        onClick={() => handleResendEmail(e.id)}
                      >
                        再送
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: COMPLIANCE, OFFICIAL BOARD REPLIES & INQUIRIES */}
      {tab === "compliance" && canCompliance && compliance && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="ec-panel">
            <h2 style={{ margin: "0 0 0.85rem", fontSize: "16px" }}>社外掲示板 公式回答・モデレーション</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {compliance.boardPosts.slice(0, 12).map((b) => (
                <div key={b.id} className="admin-order-card">
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                    <strong>#{b.id} [{b.category}] {b.title}</strong>
                    <span className="mono" style={{ fontSize: "12px" }}>
                      状態:{b.status} / 返信:{b.reply_count} / 通報:{b.report_count}
                    </span>
                  </div>
                  <p style={{ margin: "0.35rem 0 0.6rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>{b.body}</p>
                  <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                    <input
                      type="text"
                      className="toolbar-input"
                      style={{ flex: 1, minWidth: "240px" }}
                      placeholder="Mono FIELD 公式担当としての回答本文を入力..."
                      value={boardReplies[b.id] || ""}
                      onChange={(e) => setBoardReplies((prev) => ({ ...prev, [b.id]: e.target.value }))}
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleBoardOfficialReply(b.id, "answered")}>
                      公式回答を投稿
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleBoardOfficialReply(b.id, "resolved")}>
                      回答＋解決済
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ec-panel">
            <h2 style={{ margin: "0 0 0.85rem", fontSize: "16px" }}>新規 製品安全お知らせ・リコール情報の発行</h2>
            <form onSubmit={handlePublishNotice} className="form-grid" style={{ gap: "0.75rem" }}>
              <div className="field">
                <label>カテゴリ</label>
                <input value={newNoticeCategory} onChange={(e) => setNewNoticeCategory(e.target.value)} required />
              </div>
              <div className="field">
                <label>重要度区分</label>
                <select value={newNoticeSeverity} onChange={(e) => setNewNoticeSeverity(e.target.value as "info" | "advisory" | "recall")}>
                  <option value="info">定期点検・法令確認報告 (info)</option>
                  <option value="advisory">安全使用上のご案内 (advisory)</option>
                  <option value="recall">リコール・自主回収 (recall)</option>
                </select>
              </div>
              <div className="field field-full">
                <label>件名</label>
                <input required value={newNoticeTitle} onChange={(e) => setNewNoticeTitle(e.target.value)} />
              </div>
              <div className="field field-full">
                <label>対象製品・型番</label>
                <input value={newNoticeTarget} onChange={(e) => setNewNoticeTarget(e.target.value)} placeholder="例：PHECE / MIDOT 電源機器ロット全般" />
              </div>
              <div className="field field-full">
                <label>要約</label>
                <input required value={newNoticeSummary} onChange={(e) => setNewNoticeSummary(e.target.value)} />
              </div>
              <div className="field field-full">
                <label>詳細本文</label>
                <textarea required rows={3} value={newNoticeDetails} onChange={(e) => setNewNoticeDetails(e.target.value)} />
              </div>
              <div className="field field-full">
                <button type="submit" className="btn btn-primary btn-sm" disabled={busyKey === "safety:publish"}>
                  製品安全お知らせを公開する
                </button>
              </div>
            </form>
          </div>

          <div className="admin-two-col">
            <div className="ec-panel">
              <h2 style={{ margin: "0 0 0.7rem", fontSize: "15px" }}>お問い合わせ受付一覧（{compliance.inquiries.length}件）</h2>
              {compliance.inquiries.map((q) => (
                <div key={q.ticket_number} className="admin-order-card" style={{ marginBottom: "0.55rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px" }}>
                    <strong className="mono">{q.ticket_number}</strong>
                    <span className="ec-badge">{q.status}</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{q.category} ／ {q.name} ({q.email}) {q.order_number ? `／ 注文 ${q.order_number}` : ""}</div>
                  <div style={{ fontSize: "12.5px", margin: "0.3rem 0" }}>{q.message}</div>
                  {q.status !== "resolved" && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        await adminFetch(`/api/admin/inquiries/${encodeURIComponent(q.ticket_number)}/status`, {
                          method: "POST",
                          body: JSON.stringify({ status: "resolved" }),
                        });
                        await loadTab("compliance");
                      }}
                    >
                      対応完了にする
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="ec-panel">
              <h2 style={{ margin: "0 0 0.7rem", fontSize: "15px" }}>製品安全インシデント報告（{compliance.safetyReports.length}件）</h2>
              {compliance.safetyReports.map((sr) => (
                <div key={sr.report_number} className="admin-order-card" style={{ marginBottom: "0.55rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px" }}>
                    <strong className="mono">{sr.report_number}</strong>
                    <span className="ec-badge">{sr.status}</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{sr.product_name}（{sr.symptom_type}）／ {sr.reporter_name}</div>
                  <div style={{ fontSize: "12.5px", margin: "0.3rem 0" }}>{sr.details}</div>
                  {sr.status !== "resolved" && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        await adminFetch(`/api/admin/safety/report/${encodeURIComponent(sr.report_number)}/status`, {
                          method: "POST",
                          body: JSON.stringify({ status: "resolved" }),
                        });
                        await loadTab("compliance");
                      }}
                    >
                      調査完了にする
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: IMMUTABLE SECURITY AUDIT LOGS, DR BACKUP & TEST DATA ISOLATION */}
      {tab === "audit" && isSuperAdmin && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="admin-two-col">
            <div className="ec-panel">
              <h2 style={{ margin: "0 0 0.55rem", fontSize: "15px" }}>D1 バックアップ整合性検証（DR）</h2>
              <p style={{ margin: "0 0 0.75rem", fontSize: "12.5px", color: "var(--ink-secondary)", lineHeight: 1.65 }}>
                本番D1データベースの主要テーブル件数およびSHA-256ダイジェストを算出し、Cloudflare D1 Time Travel／論理バックアップとの整合性を検証します。
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busyKey === "backup:verify"}
                onClick={handleVerifyBackupSnapshot}
              >
                {busyKey === "backup:verify" ? "スナップショット検証中..." : "整合性スナップショットを即時検証"}
              </button>
              {backupSnapshot && (
                <div className="info-box" style={{ marginTop: "0.85rem", fontSize: "12px" }}>
                  <div><strong>検証日時：</strong><span className="mono">{formatJapaneseDateTime(backupSnapshot.generatedAt)}</span></div>
                  <div><strong>合計レコード数：</strong><span className="mono">{backupSnapshot.totalRows.toLocaleString("ja-JP")} 件</span></div>
                  <div style={{ wordBreak: "break-all" }}>
                    <strong>SHA-256：</strong><span className="mono">{backupSnapshot.checksumSha256}</span>
                  </div>
                  <div style={{ marginTop: "0.45rem", display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                    {backupSnapshot.tables.map((t) => (
                      <span key={t.table} className="ec-badge mono" style={{ fontSize: "11px" }}>
                        {t.table}: {t.rows}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="ec-panel">
              <h2 style={{ margin: "0 0 0.55rem", fontSize: "15px" }}>テストデータ分離・一括パージ（is_test = 1）</h2>
              <p style={{ margin: "0 0 0.75rem", fontSize: "12.5px", color: "var(--ink-secondary)", lineHeight: 1.65 }}>
                認可ヘッダー付きテスト注文・テスト投稿は本番データから完全分離されています（KPI・ランキング・公開画面に混入しません）。不要になったテストデータを一括パージできます。
              </p>
              {testDataSummary ? (
                <div className="info-box" style={{ marginBottom: "0.8rem", fontSize: "12px" }}>
                  <div style={{ marginBottom: "0.35rem" }}>
                    <strong>分離中テストレコード合計：</strong>
                    <span className="mono" style={{ fontWeight: 700 }}>{testDataSummary.total} 件</span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                    <span className="ec-badge mono">orders: {testDataSummary.counts.orders}</span>
                    <span className="ec-badge mono">reviews: {testDataSummary.counts.reviews}</span>
                    <span className="ec-badge mono">inquiries: {testDataSummary.counts.inquiries}</span>
                    <span className="ec-badge mono">safetyReports: {testDataSummary.counts.safetyReports}</span>
                    <span className="ec-badge mono">boardPosts: {testDataSummary.counts.boardPosts}</span>
                    <span className="ec-badge mono">payments: {testDataSummary.counts.paymentTransactions}</span>
                    <span className="ec-badge mono">returns: {testDataSummary.counts.returnRequests}</span>
                    <span className="ec-badge mono">emails: {testDataSummary.counts.orderEmails}</span>
                  </div>
                </div>
              ) : (
                <p style={{ fontSize: "12px", color: "var(--ink-muted)" }}>テストデータ件数を読み込み中...</p>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ color: "#b12704", borderColor: "#f3c5c5" }}
                disabled={busyKey === "testdata:purge" || !testDataSummary || testDataSummary.total === 0}
                onClick={handlePurgeTestData}
              >
                {busyKey === "testdata:purge" ? "パージ実行中..." : "テストデータを完全削除する"}
              </button>
            </div>
          </div>

          <div className="ec-panel">
            <h2 style={{ margin: "0 0 0.45rem", fontSize: "16px" }}>セキュリティ・業務操作 監査ログ（audit_logs）</h2>
            <p style={{ margin: "0 0 0.8rem", fontSize: "12px", color: "var(--ink-muted)" }}>
              監査ログは個人情報・メールアドレス・電話番号・カード情報・トークンを自動的にサニタイズしたうえで改ざん耐性のある追記形式で記録されます。
            </p>
            <div className="table-wrapper">
              <table className="data-table" style={{ fontSize: "12px" }}>
                <thead>
                  <tr><th>日時</th><th>実行者</th><th>区分</th><th>アクション</th><th>対象</th><th>IP（マスク済）</th><th>詳細（PII除去済）</th></tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="mono">{formatJapaneseDateTime(log.created_at)}</td>
                      <td>{log.actor}</td>
                      <td className="mono">{log.actor_type}</td>
                      <td className="mono">{log.action}</td>
                      <td className="mono">{log.resource_type}{log.resource_id ? `:${log.resource_id}` : ""}</td>
                      <td className="mono">{log.ip_address || "-"}</td>
                      <td style={{ maxWidth: "280px", wordBreak: "break-word" }}>{log.detail || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
