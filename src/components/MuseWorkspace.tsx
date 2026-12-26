import { FormEvent, useEffect, useMemo, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import {
  cancelOrderApi,
  createBoardPost,
  createOrder,
  fetchBoardPosts,
  fetchProductDetail,
  fetchSafetyNotices,
  lookupOrders,
  saveCheckoutProfileApi,
  submitInquiry,
  validateCoupon,
} from "../lib/api";
import {
  DELIVERY_TIME_SLOTS,
  JAPAN_PREFECTURES,
  KONBINI_STORES,
  formatJapaneseDate,
  formatYen,
  getJstShippingForecast,
  getProductPath,
} from "../lib/format";
import type {
  AuthUser,
  BoardPost,
  CartItem,
  CouponResult,
  OrderRecord,
  PaymentMethod,
  Product,
  ProductVariant,
  Review,
  SafetyNotice,
  SavedCheckoutProfile,
} from "../types";

interface MuseWorkspaceProps {
  currentPath: string;
  products: Product[];
  cart: CartItem[];
  user: AuthUser | null;
  savedCheckout: SavedCheckoutProfile | null;
  firstCouponEligible: boolean;
  onExitMuseMode: () => void;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onUpdateCartQty: (variantCode: string, delta: number) => void;
  onRemoveCartItem: (variantCode: string) => void;
  onOrderComplete: (order: OrderRecord) => void;
  onSavedCheckoutChanged: (profile: SavedCheckoutProfile | null) => void;
  onNavigate: (path: string) => void;
}

type MuseTab =
  | "catalog"
  | "detail"
  | "checkout"
  | "ranking"
  | "orders"
  | "compliance"
  | "company"
  | "support"
  | "legal"
  | "mcp";

const PAGE_SIZE = 10;

function pathToMuseTab(path: string): { tab: MuseTab; productSlug?: string } {
  if (path.startsWith("/products/")) {
    return { tab: "detail", productSlug: decodeURIComponent(path.replace("/products/", "")) };
  }
  if (path === "/ranking") return { tab: "ranking" };
  if (path === "/orders") return { tab: "orders" };
  if (path === "/compliance/safety" || path === "/compliance/board") return { tab: "compliance" };
  if (path === "/company") return { tab: "company" };
  if (path === "/support") return { tab: "support" };
  if (path.startsWith("/legal/")) return { tab: "legal" };
  if (path === "/muse") return { tab: "mcp" };
  return { tab: "catalog" };
}

export function MuseWorkspace({
  currentPath,
  products,
  cart,
  user,
  savedCheckout,
  firstCouponEligible,
  onExitMuseMode,
  onGoogleLogin,
  onLogout,
  onAddToCart,
  onUpdateCartQty,
  onRemoveCartItem,
  onOrderComplete,
  onSavedCheckoutChanged,
  onNavigate,
}: MuseWorkspaceProps) {
  const initialRoute = pathToMuseTab(currentPath);
  const [tab, setTab] = useState<MuseTab>(initialRoute.tab);
  const [detailSlug, setDetailSlug] = useState<string>(initialRoute.productSlug || "");
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailReviews, setDetailReviews] = useState<Review[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [showImages, setShowImages] = useState(false); // OFF by default for ultra-low token/bandwidth
  const [category, setCategory] = useState("すべて");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("ranking");
  const [page, setPage] = useState(1);

  // Flat 1-Screen Checkout State
  const [name, setName] = useState("");
  const [kana, setKana] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [prefecture, setPrefecture] = useState("東京都");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [deliveryTime, setDeliveryTime] = useState<string>(DELIVERY_TIME_SLOTS[0]);
  const [giftWrapping, setGiftWrapping] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credit_card");
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardExp, setCardExp] = useState("");
  const [cardCsc, setCardCsc] = useState("");
  const [installments, setInstallments] = useState("一括払い");
  const [paypayPhone, setPaypayPhone] = useState("");
  const [konbiniStore, setKonbiniStore] = useState<string>(KONBINI_STORES[0]);
  const [couponCode, setCouponCode] = useState("");
  const [couponResult, setCouponResult] = useState<CouponResult | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderErr, setOrderErr] = useState("");
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);

  // Orders lookup & cancel
  const [lookupOrderNo, setLookupOrderNo] = useState("");
  const [lookupEmail, setLookupEmail] = useState("");
  const [lookupResults, setLookupResults] = useState<OrderRecord[]>([]);
  const [lookupErr, setLookupErr] = useState("");

  // Compliance compact view
  const [safetyList, setSafetyList] = useState<SafetyNotice[]>([]);
  const [boardList, setBoardList] = useState<BoardPost[]>([]);
  const [boardTitle, setBoardTitle] = useState("");
  const [boardBody, setBoardBody] = useState("");
  const [boardAuthor, setBoardAuthor] = useState("");
  const [boardMsg, setBoardMsg] = useState("");

  // Compact Support inquiry
  const [inqMsg, setInqMsg] = useState("");
  const [inqOrderNo, setInqOrderNo] = useState("");
  const [inqReceipt, setInqReceipt] = useState("");

  const shippingForecast = useMemo(() => getJstShippingForecast(prefecture), [prefecture]);

  // Synchronize URL path -> active Muse Mode view so /company?muse=1 etc. ALWAYS match!
  useEffect(() => {
    const mapped = pathToMuseTab(currentPath);
    setTab(mapped.tab);
    if (mapped.productSlug) {
      setDetailSlug(mapped.productSlug);
    }
  }, [currentPath]);

  // Load inline product detail when viewing /products/:slug in Muse Mode
  useEffect(() => {
    if (tab !== "detail" || !detailSlug) return;
    setDetailLoading(true);
    fetchProductDetail(detailSlug)
      .then((res) => {
        setDetailProduct(res.product);
        setDetailReviews(res.reviews);
      })
      .catch(() => {
        setDetailProduct(null);
        setDetailReviews([]);
      })
      .finally(() => setDetailLoading(false));
  }, [tab, detailSlug]);

  // Auto-fill personal & payment info from Google-linked server profile
  useEffect(() => {
    if (savedCheckout) {
      setName(savedCheckout.customerName || user?.name || "");
      setKana(savedCheckout.customerKana || "");
      setEmail(savedCheckout.customerEmail || user?.email || "");
      setPhone(savedCheckout.customerPhone || "");
      setPostalCode(savedCheckout.postalCode || "");
      setPrefecture(savedCheckout.prefecture || "東京都");
      setAddressLine1(savedCheckout.addressLine1 || "");
      setAddressLine2(savedCheckout.addressLine2 || "");
      setDeliveryTime(savedCheckout.deliveryTime || DELIVERY_TIME_SLOTS[0]);
      setPaymentMethod(savedCheckout.paymentMethod || "credit_card");
      setCardNumber(savedCheckout.cardNumber || "");
      setCardName(savedCheckout.cardName || "");
      setCardExp(savedCheckout.cardExp || "");
      setCardCsc(savedCheckout.cardCsc || "");
      setInstallments(savedCheckout.cardInstallments || "一括払い");
      setPaypayPhone(savedCheckout.paypayPhone || "");
      setKonbiniStore(savedCheckout.konbiniStore || KONBINI_STORES[0]);
      setBoardAuthor(savedCheckout.customerName || user?.name || "");
    } else if (user) {
      setName((prev) => prev || user.name || "");
      setEmail((prev) => prev || user.email || "");
      setBoardAuthor((prev) => prev || user.name || "");
    }
  }, [savedCheckout, user]);

  useEffect(() => {
    if (tab === "compliance" && safetyList.length === 0) {
      fetchSafetyNotices().then((r) => setSafetyList(r.notices)).catch(() => {});
      fetchBoardPosts().then(setBoardList).catch(() => {});
    }
  }, [tab]);

  const navigateMuse = (nextPath: string, nextTab: MuseTab, productSlug?: string) => {
    setTab(nextTab);
    if (productSlug) setDetailSlug(productSlug);
    const sep = nextPath.includes("?") ? "&" : "?";
    onNavigate(`${nextPath}${sep}muse=1`);
  };

  const categories = useMemo(() => {
    const set = new Set<string>(["すべて"]);
    for (const p of products) set.add(p.category);
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (category !== "すべて" && p.category !== category) return false;
      if (!q) return true;
      return `${p.slug} ${p.sku} ${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q);
    });
    list = [...list];
    if (sortBy === "ranking") list.sort((a, b) => b.salesCount - a.salesCount);
    else if (sortBy === "price_asc") list.sort((a, b) => a.price - b.price);
    else if (sortBy === "price_desc") list.sort((a, b) => b.price - a.price);
    else if (sortBy === "rating") list.sort((a, b) => b.avgRating - a.avgRating);
    return list;
  }, [products, category, query, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const subtotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const discount = couponResult?.valid ? couponResult.discount : 0;
  const shippingFee = subtotal === 0 ? 0 : subtotal >= 3000 ? 0 : prefecture.includes("沖縄") ? 1320 : 660;
  const giftFee = giftWrapping ? 550 : 0;
  const paymentFee = paymentMethod === "konbini" ? 220 : 0;
  const total = Math.max(0, subtotal - discount + shippingFee + giftFee + paymentFee);
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);

  const handleApplyCoupon = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    setCouponCode(trimmed);
    if (!trimmed) {
      setCouponResult(null);
      return;
    }
    const res = await validateCoupon(trimmed, subtotal, email);
    setCouponResult(res);
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setOrderErr("カートに商品が入っていません。");
      return;
    }
    setSubmittingOrder(true);
    setOrderErr("");
    try {
      const order = await createOrder({
        idempotencyKey: `muse-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        items: cart.map((i) => ({
          productId: i.productId,
          variantCode: i.variantCode,
          variantLabel: i.variantLabel,
          quantity: i.quantity,
        })),
        customer: { name, kana, email, phone, postalCode, prefecture, addressLine1, addressLine2 },
        delivery: { date: "", time: deliveryTime, giftWrapping },
        couponCode: couponResult?.valid && couponResult.code ? couponResult.code : undefined,
        payment: {
          method: paymentMethod,
          cardNumber: paymentMethod === "credit_card" ? cardNumber : undefined,
          cardName: paymentMethod === "credit_card" ? cardName : undefined,
          cardExp: paymentMethod === "credit_card" ? cardExp : undefined,
          cardCsc: paymentMethod === "credit_card" ? cardCsc : undefined,
          installments: paymentMethod === "credit_card" ? installments : undefined,
          paypayPhone: paymentMethod === "paypay" ? paypayPhone : undefined,
          konbiniStore: paymentMethod === "konbini" ? konbiniStore : undefined,
        },
      });
      setCompletedOrder(order);
      onOrderComplete(order);
    } catch (err) {
      setOrderErr(err instanceof Error ? err.message : "注文に失敗しました。");
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSaveProfileOnly = async () => {
    if (!user) return;
    const res = await saveCheckoutProfileApi({
      customerName: name,
      customerKana: kana,
      customerEmail: email,
      customerPhone: phone,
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
      cardInstallments: installments,
      paypayPhone,
      konbiniStore,
    });
    onSavedCheckoutChanged(res.savedCheckout);
  };

  return (
    <div className="muse-shell" data-muse-workspace="active" data-current-path={currentPath}>
      <header className="muse-topbar">
        <div className="muse-topbar-row">
          <strong>Mono FIELD [MUSE MODE — 超軽量・低トークン操作UI]</strong>
          <span className="mono">
            URL: {currentPath}?muse=1 | MCP: /mcp | {shippingForecast.shipHeadline}
          </span>
        </div>
        <nav className="muse-nav-row" aria-label="Museモード操作メニュー">
          <button type="button" aria-pressed={tab === "catalog" || tab === "detail"} onClick={() => navigateMuse("/", "catalog")}>
            商品一覧 ({products.length})
          </button>
          <button type="button" aria-pressed={tab === "ranking"} onClick={() => navigateMuse("/ranking", "ranking")}>
            売上ランキング
          </button>
          <button type="button" aria-pressed={tab === "checkout"} onClick={() => setTab("checkout")}>
            カート＆1画面決済 ({cartCount}点 / {formatYen(subtotal)})
          </button>
          <button type="button" aria-pressed={tab === "orders"} onClick={() => navigateMuse("/orders", "orders")}>
            注文照会・キャンセル・メール
          </button>
          <button type="button" aria-pressed={tab === "compliance"} onClick={() => navigateMuse("/compliance/safety", "compliance")}>
            製品安全・社外掲示板
          </button>
          <button type="button" aria-pressed={tab === "company"} onClick={() => navigateMuse("/company", "company")}>
            会社概要
          </button>
          <button type="button" aria-pressed={tab === "support"} onClick={() => navigateMuse("/support", "support")}>
            サポート
          </button>
          <button type="button" aria-pressed={tab === "legal"} onClick={() => navigateMuse("/legal/tokushoho", "legal")}>
            特商法・規約
          </button>
          <button type="button" aria-pressed={tab === "mcp"} onClick={() => navigateMuse("/muse", "mcp")}>
            MCP情報
          </button>
          <button type="button" onClick={() => setShowImages((v) => !v)}>
            画像: {showImages ? "表示中" : "非表示"}
          </button>
          {user ? (
            <button type="button" onClick={onLogout}>
              ログアウト ({user.name} / {user.points}pt)
            </button>
          ) : (
            <button type="button" onClick={onGoogleLogin}>
              Googleログイン
            </button>
          )}
          <button type="button" onClick={onExitMuseMode}>
            通常通販UIへ戻す
          </button>
        </nav>
      </header>

      <main className="muse-main">
        {tab === "catalog" && (
          <section aria-label="商品検索・一覧">
            <div className="muse-controls">
              <label>
                カテゴリ:
                <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>
                検索:
                <input
                  type="search"
                  placeholder="商品名・SKU"
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                />
              </label>
              <label>
                並び順:
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                  <option value="ranking">売上順</option>
                  <option value="rating">評価順</option>
                  <option value="price_asc">安い順</option>
                  <option value="price_desc">高い順</option>
                </select>
              </label>
              <span className="mono">
                {filtered.length === 0
                  ? "該当する商品：0件"
                  : `${filtered.length}件中 ${(safePage - 1) * PAGE_SIZE + 1}-${Math.min(safePage * PAGE_SIZE, filtered.length)}件`}
              </span>
              {(query || category !== "すべて") && (
                <button type="button" onClick={() => { setQuery(""); setCategory("すべて"); setPage(1); }}>
                  リセット
                </button>
              )}
            </div>

            {filtered.length === 0 ? (
              <div className="muse-box">該当する商品がありません。検索条件をリセットしてください。</div>
            ) : (
              <>
                <table className="muse-table">
                  <thead>
                    <tr>
                      {showImages && <th>画像</th>}
                      <th>型番</th>
                      <th>商品名・カテゴリ</th>
                      <th>税込価格</th>
                      <th>評価(件)</th>
                      <th>在庫</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map((p) => {
                      const soldOut = p.stock <= 0;
                      return (
                        <tr key={p.id}>
                          {showImages && (
                            <td>
                              <img src={p.imageUrl} alt={p.name} width={44} height={44} loading="lazy" decoding="async" />
                            </td>
                          )}
                          <td className="mono">{p.sku}</td>
                          <td>
                            <button
                              type="button"
                              className="muse-link"
                              onClick={() => navigateMuse(getProductPath(p), "detail", p.slug || p.id)}
                            >
                              {p.name}
                            </button>
                            <div>{p.brand} / {p.category}</div>
                          </td>
                          <td className="mono"><strong>{formatYen(p.price)}</strong><br />+{Math.floor(p.price / 50)}pt</td>
                          <td className="mono">★{p.avgRating.toFixed(2)} ({p.reviewCount})</td>
                          <td className="mono">{soldOut ? "在庫切れ" : p.stock < 100 ? `残${p.stock}` : "在庫あり"}</td>
                          <td>
                            <button type="button" onClick={() => navigateMuse(getProductPath(p), "detail", p.slug || p.id)}>
                              詳細
                            </button>{" "}
                            <button type="button" disabled={soldOut} onClick={() => onAddToCart(p, p.variants[0], 1, false)}>
                              カート+1
                            </button>{" "}
                            <button
                              type="button"
                              disabled={soldOut}
                              onClick={() => {
                                onAddToCart(p, p.variants[0], 1, false);
                                setTab("checkout");
                              }}
                            >
                              即購入
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="muse-pager">
                  <button type="button" disabled={safePage <= 1} onClick={() => setPage((x) => Math.max(1, x - 1))}>前へ</button>
                  <span className="mono">Page {safePage} / {totalPages}</span>
                  <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((x) => Math.min(totalPages, x + 1))}>次へ</button>
                </div>
              </>
            )}
          </section>
        )}

        {tab === "detail" && (
          <section aria-label="商品詳細（Muse軽量表示）">
            <div style={{ marginBottom: "0.75rem" }}>
              <button type="button" onClick={() => navigateMuse("/", "catalog")}>← 商品一覧へ戻る</button>
            </div>
            {detailLoading ? (
              <p>商品詳細を読み込み中...</p>
            ) : !detailProduct ? (
              <div className="muse-err">指定された商品が見つかりませんでした。</div>
            ) : (
              <div className="muse-box">
                <h2 style={{ marginTop: 0 }}>{detailProduct.name}</h2>
                <p className="mono">
                  ブランド: {detailProduct.brand} | 型番: {detailProduct.sku} | カテゴリ: {detailProduct.category} | 価格: <strong>{formatYen(detailProduct.price)}</strong> (+{Math.floor(detailProduct.price / 50)}pt) | 在庫: {detailProduct.stock <= 0 ? "在庫切れ" : detailProduct.stock < 100 ? `残${detailProduct.stock}` : "在庫あり"}
                </p>
                <p>{shippingForecast.shipHeadline} ／ {shippingForecast.arrivalRangeLabel}</p>
                <p>{detailProduct.description}</p>
                <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
                  <button
                    type="button"
                    disabled={detailProduct.stock <= 0}
                    onClick={() => onAddToCart(detailProduct, detailProduct.variants[0], 1, false)}
                  >
                    カートに追加 (+1)
                  </button>
                  <button
                    type="button"
                    disabled={detailProduct.stock <= 0}
                    onClick={() => {
                      onAddToCart(detailProduct, detailProduct.variants[0], 1, false);
                      setTab("checkout");
                    }}
                  >
                    今すぐ購入（1画面決済へ）
                  </button>
                </div>

                <h3>製品仕様</h3>
                <table className="muse-table" style={{ marginBottom: "1rem" }}>
                  <tbody>
                    {detailProduct.specs.map((s) => (
                      <tr key={s.label}>
                        <th>{s.label}</th>
                        <td>{s.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <h3>購入者レビュー（全{detailReviews.length}件・平均 ★{detailProduct.avgRating.toFixed(2)}）</h3>
                <table className="muse-table">
                  <thead>
                    <tr><th>日付</th><th>評価</th><th>投稿者</th><th>件名・本文</th></tr>
                  </thead>
                  <tbody>
                    {detailReviews.slice(0, 15).map((r) => (
                      <tr key={r.id}>
                        <td className="mono">{formatJapaneseDate(r.createdAt)}</td>
                        <td className="mono">★{r.rating}</td>
                        <td>{r.authorName}</td>
                        <td><strong>{r.title}</strong> — {r.body}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {tab === "ranking" && (
          <section aria-label="売上ランキングTOP15">
            <h2>ライブ売上ランキング TOP 15</h2>
            <table className="muse-table">
              <thead>
                <tr><th>順位</th><th>商品名</th><th>カテゴリ</th><th>税込価格</th><th>評価</th><th>操作</th></tr>
              </thead>
              <tbody>
                {[...products]
                  .sort((a, b) => b.salesCount - a.salesCount)
                  .slice(0, 15)
                  .map((p, i) => (
                    <tr key={p.id}>
                      <td className="mono"><strong>{i + 1}位</strong></td>
                      <td>
                        <button type="button" className="muse-link" onClick={() => navigateMuse(getProductPath(p), "detail", p.slug || p.id)}>
                          {p.name} ({p.sku})
                        </button>
                      </td>
                      <td>{p.category}</td>
                      <td className="mono">{formatYen(p.price)}</td>
                      <td className="mono">★{p.avgRating.toFixed(2)} ({p.reviewCount})</td>
                      <td>
                        <button type="button" disabled={p.stock <= 0} onClick={() => { onAddToCart(p, p.variants[0], 1, false); setTab("checkout"); }}>
                          購入へ
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === "checkout" && (
          <section aria-label="1画面フラット決済">
            <h2>カート内容 &amp; 1画面完結チェックアウト（モーダルなし・自動入力対応）</h2>
            {completedOrder ? (
              <div className="muse-box">
                <h3>注文完了：{completedOrder.orderNumber}</h3>
                <p>合計：{formatYen(completedOrder.total)} ／ 獲得ポイント：+{completedOrder.pointsEarned}pt ／ 状態：{completedOrder.statusLabel}</p>
                <p>購入時登録メールアドレス（<strong>{completedOrder.customer.email}</strong>）宛に公式メールを発行しました：</p>
                <ul>
                  {(completedOrder.emails || []).map((em) => (
                    <li key={em.id}>
                      <strong>{em.subject}</strong>（宛先：{em.toAddress}）
                      <details>
                        <summary>メール本文を表示</summary>
                        <pre className="muse-pre">{em.textBody}</pre>
                      </details>
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => { setCompletedOrder(null); navigateMuse("/", "catalog"); }}>商品一覧へ戻る</button>
              </div>
            ) : (
              <>
                {cart.length === 0 ? (
                  <p>カートは空です。<button type="button" onClick={() => navigateMuse("/", "catalog")}>商品を選ぶ</button></p>
                ) : (
                  <table className="muse-table" style={{ marginBottom: "1rem" }}>
                    <thead><tr><th>商品</th><th>単価</th><th>数量(1-5)</th><th>小計</th><th>削除</th></tr></thead>
                    <tbody>
                      {cart.map((it) => (
                        <tr key={it.variantCode}>
                          <td>{it.name} ({it.variantLabel})</td>
                          <td className="mono">{formatYen(it.price)}</td>
                          <td>
                            <button type="button" onClick={() => onUpdateCartQty(it.variantCode, -1)}>-</button>{" "}
                            <span className="mono">{it.quantity}</span>{" "}
                            <button type="button" disabled={it.quantity >= 5} onClick={() => onUpdateCartQty(it.variantCode, 1)}>+</button>
                          </td>
                          <td className="mono">{formatYen(it.price * it.quantity)}</td>
                          <td><button type="button" onClick={() => onRemoveCartItem(it.variantCode)}>削除</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                <div className="muse-box" style={{ marginBottom: "1rem" }}>
                  <strong>クーポン適用：</strong>
                  {firstCouponEligible && <button type="button" onClick={() => handleApplyCoupon("FIRST150")}>初回150円OFF(FIRST150)</button>}{" "}
                  <button type="button" onClick={() => handleApplyCoupon("MF1000")}>6,000円以上で1,000円OFF(MF1000)</button>{" "}
                  <input type="text" placeholder="コード入力" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} />
                  <button type="button" onClick={() => handleApplyCoupon(couponCode)}>適用</button>
                  {couponResult && <div>{couponResult.message}</div>}
                  <div className="mono" style={{ marginTop: "0.4rem" }}>
                    小計:{formatYen(subtotal)} / 割引:-{formatYen(discount)} / 送料:{formatYen(shippingFee)} / 手数料:{formatYen(paymentFee + giftFee)} / <strong>合計:{formatYen(total)}</strong>
                  </div>
                </div>

                <form onSubmit={handlePlaceOrder} className="muse-form">
                  <fieldset>
                    <legend>1. お届け先・連絡先（購入時登録メールへ公式メール2通を送信）</legend>
                    <label>氏名(必須) <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
                    <label>フリガナ <input value={kana} onChange={(e) => setKana(e.target.value)} /></label>
                    <label>購入時登録メール(必須・明細書/返品案内送信先) <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
                    <label>電話番号(必須) <input type="tel" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
                    <label>郵便番号(必須) <input required autoComplete="postal-code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} /></label>
                    <label>都道府県
                      <select autoComplete="address-level1" value={prefecture} onChange={(e) => setPrefecture(e.target.value)}>
                        {JAPAN_PREFECTURES.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </label>
                    <label>市区町村・番地(必須) <input required autoComplete="street-address" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} /></label>
                    <label>建物名・部屋番号 <input value={addressLine2} onChange={(e) => setAddressLine2(e.target.value)} /></label>
                    <label>配達時間帯
                      <select value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)}>
                        {DELIVERY_TIME_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                    <label><input type="checkbox" checked={giftWrapping} onChange={(e) => setGiftWrapping(e.target.checked)} /> ギフト梱包 (+¥550)</label>
                  </fieldset>

                  <fieldset>
                    <legend>2. お支払い方法</legend>
                    <label>方法
                      <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                        <option value="credit_card">クレジットカード</option>
                        <option value="paypay">PayPay</option>
                        <option value="bank_transfer">銀行振込（三菱UFJ銀行・7日以内）</option>
                        <option value="konbini">コンビニ支払い（+¥220・7日以内）</option>
                      </select>
                    </label>
                    {paymentMethod === "credit_card" && (
                      <>
                        <label>カード番号(14-16桁) <input autoComplete="cc-number" value={cardNumber} onChange={(e) => setCardNumber(e.target.value)} required /></label>
                        <label>カード名義 <input autoComplete="cc-name" value={cardName} onChange={(e) => setCardName(e.target.value)} required /></label>
                        <label>有効期限(MM/YY) <input autoComplete="cc-exp" placeholder="12/28" value={cardExp} onChange={(e) => setCardExp(e.target.value)} required /></label>
                        <label>セキュリティコード(3桁) <input autoComplete="cc-csc" maxLength={3} value={cardCsc} onChange={(e) => setCardCsc(e.target.value)} required /></label>
                        <label>支払区分
                          <select value={installments} onChange={(e) => setInstallments(e.target.value)}>
                            <option value="一括払い">一括払い</option>
                            <option value="3回払い">3回払い</option>
                            <option value="6回払い">6回払い</option>
                            <option value="リボ払い">リボ払い</option>
                          </select>
                        </label>
                      </>
                    )}
                    {paymentMethod === "paypay" && (
                      <label>PayPay登録電話番号 <input value={paypayPhone} onChange={(e) => setPaypayPhone(e.target.value)} /></label>
                    )}
                    {paymentMethod === "konbini" && (
                      <label>コンビニ店舗
                        <select value={konbiniStore} onChange={(e) => setKonbiniStore(e.target.value)}>
                          {KONBINI_STORES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </label>
                    )}
                  </fieldset>

                  {orderErr && <div className="muse-err">{orderErr}</div>}
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <button type="submit" disabled={submittingOrder || cart.length === 0}>
                      {submittingOrder ? "処理中..." : `注文を確定する（${formatYen(total)}）`}
                    </button>
                    {user && (
                      <button type="button" onClick={handleSaveProfileOnly}>
                        入力中の個人情報・決済情報をGoogleアカウントへ保存
                      </button>
                    )}
                  </div>
                </form>
              </>
            )}
          </section>
        )}

        {tab === "orders" && (
          <section aria-label="注文照会・追跡・キャンセル・送信済み公式メール">
            <h2>注文照会・追跡・出荷前キャンセル・送信済み公式メール</h2>
            <form
              className="muse-controls"
              onSubmit={async (e) => {
                e.preventDefault();
                setLookupErr("");
                try {
                  const res = await lookupOrders({
                    orderNumber: lookupOrderNo.trim() || undefined,
                    email: lookupEmail.trim() || undefined,
                  });
                  setLookupResults(res);
                } catch (err) {
                  setLookupResults([]);
                  setLookupErr(err instanceof Error ? err.message : "照会失敗");
                }
              }}
            >
              <input placeholder="注文番号 MF-..." value={lookupOrderNo} onChange={(e) => setLookupOrderNo(e.target.value)} />
              <input type="email" placeholder="購入時メールアドレス" value={lookupEmail} onChange={(e) => setLookupEmail(e.target.value)} />
              <button type="submit">照会</button>
            </form>
            {lookupErr && <div className="muse-err">{lookupErr}</div>}
            {lookupResults.map((o) => {
              const canCancel = ["awaiting_payment", "awaiting_bank_transfer", "awaiting_konbini", "paid"].includes(o.status);
              return (
                <div key={o.orderNumber} className="muse-box" style={{ marginBottom: "0.75rem" }}>
                  <div>
                    <strong>{o.orderNumber}</strong> | {o.statusLabel} | {formatYen(o.total)} | 宛先: {o.customer.email}
                    {o.trackingNumber && <> | 追跡番号: <strong>{o.trackingNumber}</strong></>}
                  </div>
                  {canCancel && (
                    <div style={{ marginTop: "0.4rem" }}>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const r = await cancelOrderApi(o.orderNumber, { email: o.customer.email, reason: "Museモードからの出荷前キャンセル" });
                            setLookupResults((prev) => prev.map((x) => (x.orderNumber === o.orderNumber ? r.order : x)));
                          } catch (err) {
                            setLookupErr(err instanceof Error ? err.message : "キャンセル失敗");
                          }
                        }}
                      >
                        出荷前キャンセルを実行
                      </button>
                    </div>
                  )}
                  <ul>
                    {(o.emails || []).map((em) => (
                      <li key={em.id}>
                        {em.subject}
                        <details><summary>本文</summary><pre className="muse-pre">{em.textBody}</pre></details>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        )}

        {tab === "compliance" && (
          <section aria-label="製品安全・社外掲示板">
            <h2>製品安全への取り組み（リコール：0件）</h2>
            <table className="muse-table" style={{ marginBottom: "1rem" }}>
              <thead><tr><th>ID</th><th>公開日</th><th>区分</th><th>タイトル</th><th>状態</th></tr></thead>
              <tbody>
                {safetyList.map((n) => (
                  <tr key={n.id}>
                    <td className="mono">{n.id}</td>
                    <td className="mono">{n.publishedAt}</td>
                    <td>{n.category}</td>
                    <td>{n.title}</td>
                    <td>{n.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h2>社外掲示板（公開スレッド）</h2>
            <table className="muse-table" style={{ marginBottom: "1rem" }}>
              <thead><tr><th>ID</th><th>カテゴリ</th><th>件名</th><th>投稿者</th><th>賛同/返信</th></tr></thead>
              <tbody>
                {boardList.map((b) => (
                  <tr key={b.id}>
                    <td className="mono">#{b.id}</td>
                    <td>{b.category}</td>
                    <td>{b.title}</td>
                    <td>{b.authorName}</td>
                    <td className="mono">{b.upvotes} / {b.replyCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <form
              className="muse-form"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await createBoardPost({
                    category: "サービス改善要望",
                    title: boardTitle,
                    body: boardBody,
                    authorName: boardAuthor || "お客様",
                  });
                  setBoardTitle("");
                  setBoardBody("");
                  setBoardMsg("社外掲示板へ投稿しました。");
                  fetchBoardPosts().then(setBoardList).catch(() => {});
                } catch (err) {
                  setBoardMsg(String(err));
                }
              }}
            >
              <fieldset>
                <legend>社外掲示板へクイック投稿</legend>
                <label>表示名 <input required value={boardAuthor} onChange={(e) => setBoardAuthor(e.target.value)} /></label>
                <label>件名 <input required value={boardTitle} onChange={(e) => setBoardTitle(e.target.value)} /></label>
                <label>本文 <textarea required value={boardBody} onChange={(e) => setBoardBody(e.target.value)} /></label>
                <button type="submit">投稿する</button>
                {boardMsg && <div>{boardMsg}</div>}
              </fieldset>
            </form>
          </section>
        )}

        {tab === "company" && (
          <section aria-label="会社概要（Muse軽量表示）">
            <h2>会社概要・運営体制（{COMPANY.legalName}）</h2>
            <table className="muse-table">
              <tbody>
                <tr><th>商号</th><td>{COMPANY.legalName}（{COMPANY.englishName}）</td></tr>
                <tr><th>代表者</th><td>{COMPANY.ceo}</td></tr>
                <tr><th>本社所在地</th><td>{COMPANY.hq.postal} {COMPANY.hq.address}</td></tr>
                <tr><th>適格請求書登録番号</th><td className="mono">{COMPANY.invoiceNumber}</td></tr>
                <tr><th>資本金 / 設立</th><td>{COMPANY.capital} ／ {COMPANY.founded}</td></tr>
                <tr><th>電話窓口</th><td className="mono">{COMPANY.contact.supportPhone}（{COMPANY.contact.supportHours}）</td></tr>
                <tr><th>メール窓口</th><td className="mono">{COMPANY.contact.supportEmail}</td></tr>
                <tr><th>振込先銀行口座</th><td>三菱UFJ銀行（0005）渋谷明治通支店（168）普通 4829103 カ）モノフィールド</td></tr>
              </tbody>
            </table>
          </section>
        )}

        {tab === "support" && (
          <section aria-label="お客様サポート（Muse軽量表示）">
            <h2>お客様サポート・お問い合わせ</h2>
            <p>電話：{COMPANY.contact.supportPhone}（{COMPANY.contact.supportHours}）／ メール：{COMPANY.contact.supportEmail}</p>
            <form
              className="muse-form"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const res = await submitInquiry({
                    category: "ご注文・発送状況・発送前キャンセルのご連絡",
                    orderNumber: inqOrderNo.trim() || undefined,
                    name: name || user?.name || "お客様",
                    email: email || user?.email || "support@monofield.jp",
                    message: inqMsg.trim(),
                  });
                  setInqReceipt(`受付完了：${res.ticketNumber}`);
                  setInqMsg("");
                } catch (err) {
                  setInqReceipt(err instanceof Error ? err.message : "送信失敗");
                }
              }}
            >
              <fieldset>
                <legend>クイックお問い合わせ送信</legend>
                <label>注文番号（任意） <input value={inqOrderNo} onChange={(e) => setInqOrderNo(e.target.value)} /></label>
                <label>お名前 <input required value={name} onChange={(e) => setName(e.target.value)} /></label>
                <label>メール <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
                <label>お問い合わせ内容 <textarea required value={inqMsg} onChange={(e) => setInqMsg(e.target.value)} /></label>
                <button type="submit">送信する</button>
                {inqReceipt && <div>{inqReceipt}</div>}
              </fieldset>
            </form>
          </section>
        )}

        {tab === "legal" && (
          <section aria-label="特定商取引法・規約・セキュリティ（Muse軽量表示）">
            <h2>法務・特定商取引法・情報セキュリティ要旨（{currentPath}）</h2>
            <pre className="muse-pre">
              {`販売事業者: ${COMPANY.legalName} / 代表: ${COMPANY.ceo}
所在地: ${COMPANY.hq.postal} ${COMPANY.hq.address}
適格請求書登録番号: ${COMPANY.invoiceNumber}
配送料: 税込3,000円以上全国無料（未満: 本州等660円 / 沖縄離島1,320円）
出荷体制: 平日14:00まで当日出荷 / 土日祝・年末年始(12/30-1/3)は翌営業日出荷
キャンセル: 出荷手配前はオンライン即時キャンセル・在庫戻入・全額返金対応
返品・保証: 初期不良14日以内(当社送料負担) / 未開封返品30日以内 / 電気製品1年間国内店舗保証
セキュリティ: TLS 1.3 / CSP / CSRF保護 / D1レート制限 / 不変監査ログ / 窓口 security@monofield.jp`}
            </pre>
          </section>
        )}

        {tab === "mcp" && (
          <section aria-label="MCPサーバー接続情報">
            <h2>Mono FIELD 低トークン MCP サーバー</h2>
            <pre className="muse-pre">
              {`Endpoint: https://mono-field.pages.dev/mcp (Streamable HTTP / JSON-RPC 2.0)
Discovery: https://mono-field.pages.dev/.well-known/mcp.json
Agent Doc: https://mono-field.pages.dev/llms.txt
Tools (10): catalog, product, rankings, reviews, coupon, order, orders_lookup(lookup|cancel|return_request), account, support, compliance
Company: ${COMPANY.legalName} (${COMPANY.invoiceNumber}) | Support: ${COMPANY.contact.supportPhone}`}
            </pre>
          </section>
        )}
      </main>
    </div>
  );
}
