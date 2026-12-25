import { useEffect, useState } from "react";
import { clearBrowsingHistoryApi, fetchAccountOverview } from "../lib/api";
import { formatJapaneseDateTime, formatYen } from "../lib/format";
import type { AccountOverview, AuthUser, Product, ProductVariant } from "../types";
import { ReceiptView } from "../components/ReceiptView";
import { Stars } from "../components/Stars";

interface AccountPageProps {
  user: AuthUser | null;
  googleConfigured: boolean;
  onNavigate: (path: string) => void;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onToggleWishlist: (productId: string) => Promise<void>;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
}

type AccountTab = "wishlist" | "history" | "orders" | "points";

export function AccountPage({
  user,
  googleConfigured,
  onNavigate,
  onGoogleLogin,
  onLogout,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
}: AccountPageProps) {
  const [overview, setOverview] = useState<AccountOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<AccountTab>("wishlist");
  const [authNotice, setAuthNotice] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const notice = params.get("auth_notice");
    if (notice === "google_unconfigured") {
      setAuthNotice(
        "Googleアカウント認証用の OAuth クライアント設定（GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET）の接続が完了次第、Googleアカウントでのサインインが有効になります。ログインなしでもそのままご購入いただけます。"
      );
    } else if (notice === "cancelled") {
      setAuthNotice("Googleアカウントでのログインがキャンセルされました。");
    } else if (notice === "auth_failed" || notice === "invalid_state") {
      setAuthNotice("Google認証の検証を完了できませんでした。お手数ですが再度お試しください。");
    } else {
      setAuthNotice("");
    }
  }, []);

  const loadOverview = async () => {
    if (!user) {
      setOverview(null);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchAccountOverview();
      setOverview(data);
    } catch {
      // handled silently
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [user]);

  const handleRemoveWishlist = async (productId: string) => {
    await onToggleWishlist(productId);
    loadOverview();
  };

  const handleClearHistory = async () => {
    await clearBrowsingHistoryApi();
    loadOverview();
  };

  return (
    <div className="container" style={{ paddingBottom: "4.5rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>
          オンラインストア
        </button>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
          マイページ（Googleアカウント連携）
        </span>
      </nav>

      {authNotice && (
        <div className="alert-box" style={{ marginBottom: "1.5rem" }} role="status">
          {authNotice}
        </div>
      )}

      {!user ? (
        <div className="checkout-card" style={{ maxWidth: "640px", margin: "1.5rem auto", padding: "2.25rem" }}>
          <div className="eyebrow">GOOGLE ACCOUNT LINK</div>
          <h1 className="section-title" style={{ marginTop: "0.3rem", marginBottom: "0.75rem" }}>
            Googleアカウントでログイン
          </h1>
          <p style={{ margin: "0 0 1.25rem", fontSize: "14px", color: "var(--ink-secondary)", lineHeight: 1.85 }}>
            Mono FIELDでは、ログインなし（ゲスト購入）でもすべてのお買い物をご利用いただけます。お持ちのGoogleアカウントでログインいただくと、以下のデータがアカウントへ自動連携・保存されます。
          </p>

          <ul style={{ margin: "0 0 1.5rem", paddingLeft: "1.25rem", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.9 }}>
            <li><strong>欲しいものリスト（♥）</strong>：気になる製品を保存し、いつでも比較・購入可能</li>
            <li><strong>閲覧履歴</strong>：最近チェックした製品を日時順に表示</li>
            <li><strong>購入履歴・適格領収書</strong>：過去のご注文内容・インボイス領収書を一元管理</li>
            <li><strong>Mono FIELDポイント</strong>：お買い物50円（税込）につき1ポイントを自動加算・管理</li>
          </ul>

          <button
            type="button"
            id="account-google-signin-btn"
            className="btn btn-primary btn-block"
            onClick={onGoogleLogin}
            style={{ gap: "0.65rem" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#fff" d="M21.35 11.1H12v2.92h5.35c-.23 1.24-.93 2.29-1.98 3v2.49h3.2c1.88-1.73 2.96-4.28 2.96-7.32 0-.69-.06-1.35-.18-2.09z" />
              <path fill="#fff" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.2-2.49c-.89.6-2.03.95-3.42.95-2.63 0-4.86-1.78-5.65-4.17H3.04v2.57A10 10 0 0 0 12 22z" />
              <path fill="#fff" d="M6.35 13.86A5.99 5.99 0 0 1 6.03 12c0-.65.11-1.28.32-1.86V7.57H3.04A10 10 0 0 0 2 12c0 1.61.39 3.14 1.04 4.43l3.31-2.57z" />
              <path fill="#fff" d="M12 5.97c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.97 14.7 2 12 2a10 10 0 0 0-8.96 5.57l3.31 2.57C7.14 7.75 9.37 5.97 12 5.97z" />
            </svg>
            Googleアカウントでログインする
          </button>

          {!googleConfigured && (
            <p style={{ margin: "0.9rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
              ※OAuthリダイレクトURI：<span className="mono">{window.location.origin}/api/auth/google/callback</span>
            </p>
          )}

          <div style={{ marginTop: "1.5rem", paddingTop: "1.1rem", borderTop: "1px solid var(--border-hairline)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("/")}>
              ログインせずにストアを見る
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("/orders")}>
              ご注文番号で照会する（ゲスト）
            </button>
          </div>
        </div>
      ) : (
        <div>
          {/* Authenticated Account Profile Hero */}
          <div className="account-hero">
            <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              {user.picture ? (
                <img
                  src={user.picture}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  style={{ width: "56px", height: "56px", borderRadius: "50%", border: "1px solid var(--border-hairline)" }}
                />
              ) : (
                <div className="account-avatar-fallback" style={{ width: "56px", height: "56px", fontSize: "20px" }}>
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <div className="eyebrow">GOOGLE ACCOUNT CONNECTED</div>
                <h1 style={{ margin: "0.15rem 0 0.1rem", fontSize: "20px", fontWeight: 600 }}>{user.name} 様</h1>
                <div className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>{user.email}</div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "1.25rem" }}>
              <div style={{ textAlign: "right" }}>
                <span style={{ fontSize: "11.5px", color: "var(--ink-muted)", display: "block" }}>
                  保有 Mono FIELD ポイント（50円で1pt付与）
                </span>
                <strong className="mono" style={{ fontSize: "26px", color: "var(--accent-moss)" }}>
                  {(overview?.user.points ?? user.points).toLocaleString("ja-JP")} <span style={{ fontSize: "14px" }}>pt</span>
                </strong>
              </div>

              <button type="button" id="account-logout-btn" className="btn btn-secondary btn-sm" onClick={onLogout}>
                ログアウト
              </button>
            </div>
          </div>

          {/* Account Tabs */}
          <div className="account-tabs" role="tablist" aria-label="マイページメニュー">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "wishlist"}
              className="filter-pill"
              aria-pressed={tab === "wishlist"}
              onClick={() => setTab("wishlist")}
            >
              ♥ 欲しいものリスト（{overview?.wishlist.length ?? 0}）
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "history"}
              className="filter-pill"
              aria-pressed={tab === "history"}
              onClick={() => setTab("history")}
            >
              閲覧履歴（{overview?.browsingHistory.length ?? 0}）
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "orders"}
              className="filter-pill"
              aria-pressed={tab === "orders"}
              onClick={() => setTab("orders")}
            >
              購入履歴・領収書（{overview?.orders.length ?? 0}）
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "points"}
              className="filter-pill"
              aria-pressed={tab === "points"}
              onClick={() => setTab("points")}
            >
              ポイント履歴（{overview?.pointTransactions.length ?? 0}）
            </button>
          </div>

          {loading ? (
            <p style={{ padding: "2rem 0", color: "var(--ink-muted)" }}>アカウント連携データを読み込んでいます...</p>
          ) : (
            <>
              {/* Tab 1: Wishlist */}
              {tab === "wishlist" && (
                <div>
                  {overview && overview.wishlist.length > 0 ? (
                    <div className="product-grid">
                      {overview.wishlist.map((p) => {
                        const defVar = p.variants[0];
                        return (
                          <article key={p.id} className="product-card">
                            <div className="product-card-media" onClick={() => onNavigate(`/products/${p.id}`)}>
                              <img src={p.imageUrl} alt={p.name} />
                              <span className="product-card-sku">{p.sku}</span>
                              <button
                                type="button"
                                className="wishlist-heart-btn active"
                                aria-label={`${p.name} を欲しいものリストから外す`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveWishlist(p.id);
                                }}
                              >
                                ♥
                              </button>
                            </div>
                            <div className="product-card-body">
                              <h3 className="product-card-title">
                                <button type="button" onClick={() => onNavigate(`/products/${p.id}`)}>
                                  {p.name}
                                </button>
                              </h3>
                              <div className="rating-inline">
                                <Stars rating={p.avgRating} />
                                <span className="rating-score">{p.avgRating.toFixed(2)}</span>
                                <span className="rating-count">({p.reviewCount}件)</span>
                              </div>
                              <div className="price-main" style={{ marginTop: "0.35rem" }}>
                                {formatYen(p.price)}
                                <span className="price-tax">税込</span>
                              </div>
                              <div className="product-card-actions" style={{ marginTop: "0.65rem" }}>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => onAddToCart(p, defVar, 1, true)}
                                >
                                  カートに追加
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => onBuyNow(p, defVar, 1)}
                                >
                                  今すぐ購入
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="checkout-card" style={{ color: "var(--ink-muted)" }}>
                      欲しいものリストに登録された製品はまだありません。製品カードのハートボタン（♡）を押すとGoogleアカウントに保存されます。
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Browsing History */}
              {tab === "history" && (
                <div>
                  {overview && overview.browsingHistory.length > 0 ? (
                    <>
                      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "1rem" }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={handleClearHistory}>
                          閲覧履歴をすべて削除
                        </button>
                      </div>
                      <div className="product-grid">
                        {overview.browsingHistory.map((p) => {
                          const defVar = p.variants[0];
                          return (
                            <article key={p.id} className="product-card">
                              <div className="product-card-media" onClick={() => onNavigate(`/products/${p.id}`)}>
                                <img src={p.imageUrl} alt={p.name} />
                                <span className="product-card-sku">{p.sku}</span>
                              </div>
                              <div className="product-card-body">
                                <div className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                                  閲覧日時：{formatJapaneseDateTime(p.viewedAt)}
                                </div>
                                <h3 className="product-card-title">
                                  <button type="button" onClick={() => onNavigate(`/products/${p.id}`)}>
                                    {p.name}
                                  </button>
                                </h3>
                                <div className="price-main">
                                  {formatYen(p.price)}
                                  <span className="price-tax">税込</span>
                                </div>
                                <div className="product-card-actions" style={{ marginTop: "0.6rem" }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => onNavigate(`/products/${p.id}`)}
                                  >
                                    詳細を見る
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => onBuyNow(p, defVar, 1)}
                                  >
                                    今すぐ購入
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="checkout-card" style={{ color: "var(--ink-muted)" }}>
                      まだ閲覧履歴がありません。製品ページを開くと自動的にGoogleアカウントへ記録されます。
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Order History */}
              {tab === "orders" && (
                <div>
                  {overview && overview.orders.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
                      {overview.orders.map((order) => (
                        <ReceiptView key={order.orderNumber} order={order} showPrintButton />
                      ))}
                    </div>
                  ) : (
                    <div className="checkout-card" style={{ color: "var(--ink-muted)" }}>
                      このGoogleアカウントに紐づく購入履歴はまだありません。
                    </div>
                  )}
                </div>
              )}

              {/* Tab 4: Point Transactions */}
              {tab === "points" && (
                <div className="table-wrapper" tabIndex={0} role="region" aria-label="ポイント履歴">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>日時</th>
                        <th>内容</th>
                        <th>ご注文番号</th>
                        <th style={{ textAlign: "right" }}>ポイント増減</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview && overview.pointTransactions.length > 0 ? (
                        overview.pointTransactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="mono">{formatJapaneseDateTime(tx.createdAt)}</td>
                            <td>{tx.reason}</td>
                            <td className="mono">{tx.orderNumber || "—"}</td>
                            <td className="mono" style={{ textAlign: "right", fontWeight: 600, color: "var(--accent-moss)" }}>
                              +{tx.pointsDelta.toLocaleString("ja-JP")} pt
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} style={{ color: "var(--ink-muted)" }}>
                            まだポイント付与履歴はありません。商品代金（税込・割引後）50円につき1ポイントが付与されます。
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
