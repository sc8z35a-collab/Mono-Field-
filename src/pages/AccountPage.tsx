import { FormEvent, useEffect, useState } from "react";
import {
  clearBrowsingHistoryApi,
  deleteSavedCheckoutApi,
  fetchAccountOverview,
  saveCheckoutProfileApi,
} from "../lib/api";
import {
  DELIVERY_TIME_SLOTS,
  JAPAN_PREFECTURES,
  KONBINI_STORES,
  detectClientCardBrand,
  formatCardExpiryDisplay,
  formatCardNumberDisplay,
  formatJapaneseDateTime,
  formatYen,
} from "../lib/format";
import type {
  AccountOverview,
  AuthUser,
  PaymentMethod,
  Product,
  ProductVariant,
  SavedCheckoutProfile,
} from "../types";
import { ReceiptView } from "../components/ReceiptView";
import { Stars } from "../components/Stars";

interface AccountPageProps {
  user: AuthUser | null;
  authBusy: boolean;
  authError: string;
  needsStandaloneAuth: boolean;
  onNavigate: (path: string) => void;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onRefreshAuth?: () => void;
  onSavedCheckoutChanged: (profile: SavedCheckoutProfile | null) => void;
  onToggleWishlist: (productId: string) => Promise<void>;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
}

type AccountTab = "wishlist" | "history" | "orders" | "saved" | "points";

export function AccountPage({
  user,
  authBusy,
  authError,
  needsStandaloneAuth,
  onNavigate,
  onGoogleLogin,
  onLogout,
  onRefreshAuth,
  onSavedCheckoutChanged,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
}: AccountPageProps) {
  const [overview, setOverview] = useState<AccountOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<AccountTab>("wishlist");

  // Saved checkout profile editor state
  const [customerName, setCustomerName] = useState("");
  const [customerKana, setCustomerKana] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [prefecture, setPrefecture] = useState("東京都");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [deliveryTime, setDeliveryTime] = useState<string>(DELIVERY_TIME_SLOTS[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credit_card");
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardExp, setCardExp] = useState("");
  const [cardCsc, setCardCsc] = useState("");
  const [cardInstallments, setCardInstallments] = useState("一括払い");
  const [paypayPhone, setPaypayPhone] = useState("");
  const [konbiniStore, setKonbiniStore] = useState<string>(KONBINI_STORES[0]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  const populateForm = (p: SavedCheckoutProfile | null, fallbackUser: AuthUser) => {
    setCustomerName(p?.customerName || fallbackUser.name || "");
    setCustomerKana(p?.customerKana || "");
    setCustomerEmail(p?.customerEmail || fallbackUser.email || "");
    setCustomerPhone(p?.customerPhone || "");
    setPostalCode(p?.postalCode || "");
    setPrefecture(p?.prefecture || "東京都");
    setAddressLine1(p?.addressLine1 || "");
    setAddressLine2(p?.addressLine2 || "");
    setDeliveryTime(p?.deliveryTime || DELIVERY_TIME_SLOTS[0]);
    setPaymentMethod(p?.paymentMethod || "credit_card");
    setCardNumber(p?.cardNumber ? formatCardNumberDisplay(p.cardNumber) : "");
    setCardName(p?.cardName || "");
    setCardExp(p?.cardExp || "");
    setCardCsc(p?.cardCsc || "");
    setCardInstallments(p?.cardInstallments || "一括払い");
    setPaypayPhone(p?.paypayPhone || "");
    setKonbiniStore(p?.konbiniStore || KONBINI_STORES[0]);
  };

  const loadOverview = async () => {
    if (!user) {
      setOverview(null);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchAccountOverview();
      setOverview(data);
      populateForm(data.savedCheckout, user);
      onSavedCheckoutChanged(data.savedCheckout);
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

  const handleSaveCheckoutProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const res = await saveCheckoutProfileApi({
        customerName,
        customerKana,
        customerEmail,
        customerPhone,
        postalCode,
        prefecture,
        addressLine1,
        addressLine2,
        deliveryTime,
        paymentMethod,
        cardNumber,
        cardName,
        cardExp,
        cardCsc,
        cardInstallments,
        paypayPhone,
        konbiniStore,
      });
      setSaveMessage(res.message);
      onSavedCheckoutChanged(res.savedCheckout);
      setOverview((prev) => (prev ? { ...prev, savedCheckout: res.savedCheckout } : prev));
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "保存に失敗しました。");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteSavedProfile = async () => {
    setSaveMessage("");
    setSaveError("");
    try {
      await deleteSavedCheckoutApi();
      onSavedCheckoutChanged(null);
      if (user) populateForm(null, user);
      setOverview((prev) => (prev ? { ...prev, savedCheckout: null } : prev));
      setSaveMessage("保存されていたお届け先・お支払い情報をサーバーから削除しました。");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "削除に失敗しました。");
    }
  };

  const standaloneUrl =
    typeof window !== "undefined" ? window.location.href : "https://mono-field.pages.dev/account";
  const savedCardDigits = cardNumber.replace(/\D/g, "");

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

      {authError && !user && (
        <div className="alert-box error" style={{ marginBottom: "1.5rem" }} role="alert">
          <div>{authError}</div>
          {needsStandaloneAuth && (
            <div style={{ marginTop: "0.75rem" }}>
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                新しいブラウザタブで開いてログインする
              </a>
            </div>
          )}
        </div>
      )}

      {!user ? (
        <div className="checkout-card" style={{ maxWidth: "640px", margin: "1.5rem auto", padding: "2.25rem" }}>
          <div className="eyebrow">GOOGLE ACCOUNT LINK</div>
          <h1 className="section-title" style={{ marginTop: "0.3rem", marginBottom: "0.75rem" }}>
            Googleアカウントでログイン
          </h1>
          <p style={{ margin: "0 0 1.25rem", fontSize: "14px", color: "var(--ink-secondary)", lineHeight: 1.85 }}>
            Mono FIELDでは、ログインなし（ゲスト購入）でもすべてのお買い物をご利用いただけます。お持ちのGoogleアカウントでログインいただくと、以下のデータがサーバーへ自動連携・保存されます。
          </p>

          <ul style={{ margin: "0 0 1.5rem", paddingLeft: "1.25rem", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.9 }}>
            <li><strong>お届け先・決済情報の全自動保存</strong>：一度入力した住所やクレジットカード・決済情報を自動記憶し、次回から再入力不要で決済可能</li>
            <li><strong>欲しいものリスト（♥）</strong>：気になる商品を保存し、端末を変えても比較・購入可能</li>
            <li><strong>閲覧履歴</strong>：最近チェックした商品を日時順に表示</li>
            <li><strong>購入履歴・適格領収書</strong>：過去のご注文内容・インボイス領収書を一元管理</li>
            <li><strong>Mono FIELDポイント</strong>：お買い物50円（税込）につき1ポイントを自動加算・管理</li>
          </ul>

          <button
            type="button"
            id="account-google-signin-btn"
            className="btn btn-primary btn-block"
            disabled={authBusy}
            onClick={onGoogleLogin}
            style={{ gap: "0.65rem" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#fff" d="M21.35 11.1H12v2.92h5.35c-.23 1.24-.93 2.29-1.98 3v2.49h3.2c1.88-1.73 2.96-4.28 2.96-7.32 0-.69-.06-1.35-.18-2.09z" />
              <path fill="#fff" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.2-2.49c-.89.6-2.03.95-3.42.95-2.63 0-4.86-1.78-5.65-4.17H3.04v2.57A10 10 0 0 0 12 22z" />
              <path fill="#fff" d="M6.35 13.86A5.99 5.99 0 0 1 6.03 12c0-.65.11-1.28.32-1.86V7.57H3.04A10 10 0 0 0 2 12c0 1.61.39 3.14 1.04 4.43l3.31-2.57z" />
              <path fill="#fff" d="M12 5.97c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.97 14.7 2 12 2a10 10 0 0 0-8.96 5.57l3.31 2.57C7.14 7.75 9.37 5.97 12 5.97z" />
            </svg>
            {authBusy ? "Google認証画面を開いています..." : "Googleアカウントでログインする"}
          </button>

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
              aria-selected={tab === "saved"}
              className="filter-pill"
              aria-pressed={tab === "saved"}
              onClick={() => setTab("saved")}
            >
              保存済み住所・決済情報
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
              {tab === "wishlist" && (
                <div>
                  {overview && overview.wishlist.length > 0 ? (
                    <div className="product-grid">
                      {overview.wishlist.map((p) => {
                        const defVar = p.variants[0];
                        const pPath = `/products/${p.slug || p.id}`;
                        return (
                          <article key={p.id} className="product-card">
                            <div className="product-card-media" onClick={() => onNavigate(pPath)}>
                              <img src={p.imageUrl} alt={p.name} />
                              <span className="product-card-sku">{p.brand || p.sku}</span>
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
                                <button type="button" onClick={() => onNavigate(pPath)}>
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
                                  disabled={p.stock <= 0}
                                  onClick={() => onAddToCart(p, defVar, 1, true)}
                                >
                                  {p.stock <= 0 ? "在庫切れ" : "カートに追加"}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  disabled={p.stock <= 0}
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
                      欲しいものリストに登録された商品はまだありません。商品カードのハートボタン（♡）を押すとGoogleアカウントに保存されます。
                    </div>
                  )}
                </div>
              )}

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
                          const pPath = `/products/${p.slug || p.id}`;
                          return (
                            <article key={p.id} className="product-card">
                              <div className="product-card-media" onClick={() => onNavigate(pPath)}>
                                <img src={p.imageUrl} alt={p.name} />
                                <span className="product-card-sku">{p.brand || p.sku}</span>
                              </div>
                              <div className="product-card-body">
                                <div className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                                  閲覧日時：{formatJapaneseDateTime(p.viewedAt)}
                                </div>
                                <h3 className="product-card-title">
                                  <button type="button" onClick={() => onNavigate(pPath)}>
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
                                    onClick={() => onNavigate(pPath)}
                                  >
                                    詳細を見る
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    disabled={p.stock <= 0}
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
                      まだ閲覧履歴がありません。商品ページを開くと自動的にGoogleアカウントへ記録されます。
                    </div>
                  )}
                </div>
              )}

              {tab === "orders" && (
                <div>
                  {overview && overview.orders.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
                      {overview.orders.map((order) => (
                        <ReceiptView
                          key={order.orderNumber}
                          order={order}
                          showPrintButton
                          onNavigate={onNavigate}
                          onOrderUpdated={(updated) => {
                            setOverview((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    orders: prev.orders.map((o) =>
                                      o.orderNumber === updated.orderNumber ? updated : o
                                    ),
                                  }
                                : prev
                            );
                            onRefreshAuth?.();
                          }}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="checkout-card" style={{ color: "var(--ink-muted)" }}>
                      このGoogleアカウントに紐づく購入履歴はまだありません。
                    </div>
                  )}
                </div>
              )}

              {tab === "saved" && (
                <div className="checkout-card" style={{ maxWidth: "820px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
                    <div>
                      <div className="eyebrow">AUTO-FILL CHECKOUT PROFILE</div>
                      <h2 style={{ margin: "0.2rem 0 0", fontSize: "18px", borderBottom: "none", paddingBottom: 0 }}>
                        保存済みお届け先・お支払い情報（サーバー自動保存）
                      </h2>
                      <p style={{ margin: "0.35rem 0 0", fontSize: "13px", color: "var(--ink-muted)" }}>
                        ご注文時に入力した情報はこちらに自動保存され、次回購入時に全項目が自動入力されます。事前の登録・変更・削除もいつでも行えます。
                      </p>
                    </div>
                    {overview?.savedCheckout?.updatedAt && (
                      <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                        最終更新：{formatJapaneseDateTime(overview.savedCheckout.updatedAt)}
                      </span>
                    )}
                  </div>

                  {saveMessage && (
                    <div className="alert-box success" style={{ marginBottom: "1rem" }} role="status">
                      {saveMessage}
                    </div>
                  )}
                  {saveError && (
                    <div className="alert-box error" style={{ marginBottom: "1rem" }} role="alert">
                      {saveError}
                    </div>
                  )}

                  <form onSubmit={handleSaveCheckoutProfile}>
                    <h3 style={{ fontSize: "14px", margin: "1rem 0 0.75rem" }}>お届け先情報</h3>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="sv-name">お名前</label>
                        <input id="sv-name" type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="山田 太郎" />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-kana">フリガナ</label>
                        <input id="sv-kana" type="text" value={customerKana} onChange={(e) => setCustomerKana(e.target.value)} placeholder="ヤマダ タロウ" />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-email">連絡用メールアドレス</label>
                        <input id="sv-email" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-phone">電話番号</label>
                        <input id="sv-phone" type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="090-1234-5678" />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-postal">郵便番号</label>
                        <input id="sv-postal" type="text" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="150-0002" />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-pref">都道府県</label>
                        <select id="sv-pref" value={prefecture} onChange={(e) => setPrefecture(e.target.value)}>
                          {JAPAN_PREFECTURES.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field field-full">
                        <label htmlFor="sv-addr1">市区町村・番地</label>
                        <input id="sv-addr1" type="text" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder="渋谷区神宮前3-12-5" />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-addr2">建物名・部屋番号</label>
                        <input id="sv-addr2" type="text" value={addressLine2} onChange={(e) => setAddressLine2(e.target.value)} placeholder="パークサイド神宮前 302" />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-time">よく使う配送時間帯</label>
                        <select id="sv-time" value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)}>
                          {DELIVERY_TIME_SLOTS.map((slot) => (
                            <option key={slot} value={slot}>{slot}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <h3 style={{ fontSize: "14px", margin: "1.5rem 0 0.75rem" }}>お支払い情報（次回自動適用）</h3>
                    <div className="form-grid">
                      <div className="field field-full">
                        <label htmlFor="sv-method">優先お支払い方法</label>
                        <select
                          id="sv-method"
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        >
                          <option value="credit_card">クレジットカード決済</option>
                          <option value="paypay">PayPay（オンライン決済）</option>
                          <option value="bank_transfer">銀行振込（前払い）</option>
                          <option value="konbini">コンビニ支払い（前払い）</option>
                        </select>
                      </div>

                      <div className="field field-full">
                        <label htmlFor="sv-cc-num">
                          クレジットカード番号
                          {savedCardDigits.length >= 14 && (
                            <span className="points-chip" style={{ marginLeft: "0.5rem" }}>
                              {detectClientCardBrand(cardNumber)} 末尾 {savedCardDigits.slice(-4)} 保存中
                            </span>
                          )}
                        </label>
                        <input
                          id="sv-cc-num"
                          type="text"
                          inputMode="numeric"
                          maxLength={19}
                          placeholder="4000 1234 5678 9012"
                          value={cardNumber}
                          onChange={(e) => setCardNumber(formatCardNumberDisplay(e.target.value))}
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="sv-cc-name">カード名義人</label>
                        <input id="sv-cc-name" type="text" placeholder="TARO YAMADA" value={cardName} onChange={(e) => setCardName(e.target.value)} />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-cc-inst">お支払い回数</label>
                        <select id="sv-cc-inst" value={cardInstallments} onChange={(e) => setCardInstallments(e.target.value)}>
                          <option value="一括払い">一括払い</option>
                          <option value="2回払い">2回払い</option>
                          <option value="3回払い">3回払い</option>
                          <option value="6回払い">6回払い</option>
                          <option value="12回払い">12回払い</option>
                          <option value="リボ払い">リボ払い</option>
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="sv-cc-exp">有効期限（MM/YY）</label>
                        <input
                          id="sv-cc-exp"
                          type="text"
                          inputMode="numeric"
                          maxLength={5}
                          placeholder="08/29"
                          value={cardExp}
                          onChange={(e) => setCardExp(formatCardExpiryDisplay(e.target.value))}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-cc-csc">セキュリティコード（3桁）</label>
                        <input
                          id="sv-cc-csc"
                          type="text"
                          inputMode="numeric"
                          maxLength={3}
                          placeholder="123"
                          value={cardCsc}
                          onChange={(e) => setCardCsc(e.target.value.replace(/\D/g, "").slice(0, 3))}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-paypay">PayPay登録電話番号（任意）</label>
                        <input id="sv-paypay" type="tel" value={paypayPhone} onChange={(e) => setPaypayPhone(e.target.value)} placeholder="090-1234-5678" />
                      </div>
                      <div className="field">
                        <label htmlFor="sv-konbini">よく使うコンビニ店舗</label>
                        <select id="sv-konbini" value={konbiniStore} onChange={(e) => setKonbiniStore(e.target.value)}>
                          {KONBINI_STORES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div style={{ marginTop: "1.4rem", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={handleDeleteSavedProfile}>
                        保存情報をサーバーから削除
                      </button>
                      <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                        {savingProfile ? "保存しています..." : "お届け先・決済情報を保存する"}
                      </button>
                    </div>
                  </form>
                </div>
              )}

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
