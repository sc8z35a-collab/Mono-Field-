import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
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
  tokenizePaymentCardApi,
  validateCoupon,
} from "../lib/api";
import {
  DELIVERY_TIME_SLOTS,
  JAPAN_PREFECTURES,
  KONBINI_STORES,
  calculateClientShippingFee,
  formatCardExpiryDisplay,
  formatCardNumberDisplay,
  formatJapaneseDate,
  formatPostalCodeDisplay,
  formatYen,
  getClientCardMeta,
  getEffectiveVariantPrice,
  getEffectiveVariantStock,
  getJstShippingForecast,
  getProductPath,
  getStockDisplay,
  isValidClientCardholder,
  isValidClientEmail,
  isValidClientLuhn,
  isValidClientMobilePhone,
  isValidClientPhone,
  validateClientCardExpiry,
  validateClientDeliveryDate,
} from "../lib/format";
import { scoreProductSearch } from "../lib/search";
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
  wishlistIds: string[];
  user: AuthUser | null;
  savedCheckout: SavedCheckoutProfile | null;
  firstCouponEligible: boolean;
  onExitMuseMode: () => void;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onToggleWishlist: (productId: string) => void;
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
  | "wishlist"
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
    return { tab: "detail", productSlug: decodeURIComponent(path.replace("/products/", "").replace(/\/$/, "")) };
  }
  if (path === "/ranking") return { tab: "ranking" };
  if (path === "/orders") return { tab: "orders" };
  if (path === "/account") return { tab: "wishlist" };
  if (path === "/checkout") return { tab: "checkout" };
  if (path === "/compliance/safety" || path === "/compliance/board" || path.startsWith("/compliance/board/")) {
    return { tab: "compliance" };
  }
  if (path === "/company") return { tab: "company" };
  if (path === "/support") return { tab: "support" };
  if (path.startsWith("/legal/") || path === "/accessibility") return { tab: "legal" };
  if (path === "/muse") return { tab: "mcp" };
  return { tab: "catalog" };
}

export function MuseWorkspace({
  currentPath,
  products,
  cart,
  wishlistIds,
  user,
  savedCheckout,
  firstCouponEligible,
  onExitMuseMode,
  onGoogleLogin,
  onLogout,
  onToggleWishlist,
  onAddToCart,
  onUpdateCartQty,
  onRemoveCartItem,
  onOrderComplete,
  onSavedCheckoutChanged,
  onNavigate,
}: MuseWorkspaceProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const initialRoute = pathToMuseTab(currentPath);
  const [tab, setTab] = useState<MuseTab>(initialRoute.tab);
  const [detailSlug, setDetailSlug] = useState<string>(initialRoute.productSlug || "");
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailReviews, setDetailReviews] = useState<Review[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailVariantCode, setDetailVariantCode] = useState("");
  const [detailQty, setDetailQty] = useState(1);
  const [detailCopied, setDetailCopied] = useState(false);

  const [showImages, setShowImages] = useState(false);
  const [showShortcutHelp, setShowShortcutHelp] = useState(false);
  const [category, setCategory] = useState("すべて");
  const [brandFilter, setBrandFilter] = useState("すべて");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("ranking");
  const [page, setPage] = useState(1);

  // Ranking filters
  const [rankCat, setRankCat] = useState("総合");
  const [rankPeriod, setRankPeriod] = useState<"30d" | "90d" | "all">("30d");

  // Isolated direct checkout item so "即購入" never pollutes existing cart
  const [directBuyItem, setDirectBuyItem] = useState<CartItem | null>(null);

  // Flat 1-Screen Checkout State
  const [name, setName] = useState("");
  const [kana, setKana] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [prefecture, setPrefecture] = useState("東京都");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryTime, setDeliveryTime] = useState<string>(DELIVERY_TIME_SLOTS[0]);
  const [giftWrapping, setGiftWrapping] = useState(false);
  const [pointsToUse, setPointsToUse] = useState(0);
  const [saveProfile, setSaveProfile] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credit_card");
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardExp, setCardExp] = useState("");
  const [cardCsc, setCardCsc] = useState("");
  const [installments, setInstallments] = useState("一括払い");
  const [paypayPhone, setPaypayPhone] = useState("");
  const [konbiniStore, setKonbiniStore] = useState<string>("");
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

  const shippingForecast = useMemo(() => getJstShippingForecast(prefecture, postalCode), [prefecture, postalCode]);

  // Synchronize URL path -> active Muse Mode view
  useEffect(() => {
    const mapped = pathToMuseTab(currentPath);
    setTab(mapped.tab);
    if (mapped.productSlug) setDetailSlug(mapped.productSlug);
  }, [currentPath]);

  // Dynamic document.title per Muse tab
  useEffect(() => {
    const tabLabels: Record<MuseTab, string> = {
      catalog: "商品一覧",
      detail: detailProduct ? detailProduct.name : "商品詳細",
      wishlist: "お気に入り",
      checkout: "1画面決済",
      ranking: "売上ランキング",
      orders: "注文照会",
      compliance: "製品安全・掲示板",
      company: "会社概要",
      support: "サポート",
      legal: "特商法・規約",
      mcp: "MCP接続情報",
    };
    document.title = `${tabLabels[tab]} [Museモード] | Mono FIELD`;
  }, [tab, detailProduct]);

  // Keyboard shortcuts (/, c, w, r, ?) when not typing in an input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "/") {
        e.preventDefault();
        setTab("catalog");
        window.setTimeout(() => searchInputRef.current?.focus(), 30);
      } else if (e.key === "c") {
        setTab("checkout");
      } else if (e.key === "w") {
        setTab("wishlist");
      } else if (e.key === "r") {
        navigateMuse("/ranking", "ranking");
      } else if (e.key === "?") {
        setShowShortcutHelp((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Load product detail
  useEffect(() => {
    if (tab !== "detail" || !detailSlug) return;
    setDetailLoading(true);
    fetchProductDetail(detailSlug)
      .then((res) => {
        setDetailProduct(res.product);
        setDetailReviews(res.reviews);
        setDetailVariantCode(res.product.variants[0]?.code || "");
        setDetailQty(1);
      })
      .catch(() => {
        setDetailProduct(null);
        setDetailReviews([]);
      })
      .finally(() => setDetailLoading(false));
  }, [tab, detailSlug]);

  // Auto-load own orders when logged in and viewing orders tab
  useEffect(() => {
    if (tab === "orders" && user && lookupResults.length === 0) {
      lookupOrders({ email: user.email })
        .then(setLookupResults)
        .catch(() => {});
    }
  }, [tab, user]);

  // Pre-fill ONLY when savedCheckout is unlocked via step-up re-auth; wipe on logout
  useEffect(() => {
    if (!user) {
      setName("");
      setKana("");
      setEmail("");
      setPhone("");
      setPostalCode("");
      setAddressLine1("");
      setAddressLine2("");
      setCardNumber("");
      setCardName("");
      setCardExp("");
      setCardCsc("");
      setPaypayPhone("");
      setBoardAuthor("");
      return;
    }
    if (savedCheckout && savedCheckout.locked === false) {
      setName(savedCheckout.customerName || user.name || "");
      setKana(savedCheckout.customerKana || "");
      setEmail(savedCheckout.customerEmail || user.email || "");
      setPhone(savedCheckout.customerPhone || "");
      setPostalCode(savedCheckout.postalCode || "");
      setPrefecture(savedCheckout.prefecture || "東京都");
      setAddressLine1(savedCheckout.addressLine1 || "");
      setAddressLine2(savedCheckout.addressLine2 || "");
      setDeliveryTime(savedCheckout.deliveryTime || DELIVERY_TIME_SLOTS[0]);
      setPaymentMethod(savedCheckout.paymentMethod || "credit_card");
      setCardNumber("");
      setCardName(savedCheckout.cardName || "");
      setCardExp(savedCheckout.cardExp || "");
      setCardCsc("");
      setInstallments(savedCheckout.cardInstallments || "一括払い");
      setPaypayPhone(savedCheckout.paypayPhone || "");
      if (savedCheckout.konbiniStore) setKonbiniStore(savedCheckout.konbiniStore);
      setBoardAuthor(savedCheckout.customerName || user.name || "");
    } else {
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
    if (nextTab !== "checkout") setDirectBuyItem(null);
    if (productSlug) setDetailSlug(productSlug);
    const sep = nextPath.includes("?") ? "&" : "?";
    onNavigate(`${nextPath}${sep}muse=1`);
  };

  const startDirectBuy = (p: Product, variant: ProductVariant, q = 1) => {
    setDirectBuyItem({
      productId: p.id,
      slug: p.slug,
      sku: p.sku,
      name: p.name,
      imageUrl: variant.image || p.imageUrl,
      price: getEffectiveVariantPrice(p, variant.code),
      variantCode: variant.code,
      variantLabel: variant.label,
      variantHex: variant.hex,
      quantity: Math.max(1, Math.min(5, q)),
    });
    setCompletedOrder(null);
    setTab("checkout");
  };

  const categories = useMemo(() => {
    const set = new Set<string>(["すべて"]);
    for (const p of products) set.add(p.category);
    return Array.from(set);
  }, [products]);

  const brands = useMemo(() => {
    const set = new Set<string>(["すべて"]);
    for (const p of products) if (p.brand) set.add(p.brand);
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const scored = products
      .filter((p) => category === "すべて" || p.category === category)
      .filter((p) => brandFilter === "すべて" || p.brand === brandFilter)
      .filter((p) => !inStockOnly || p.stock > 0)
      .map((p) => ({ p, score: q ? scoreProductSearch(p, q) : 1 }))
      .filter((x) => x.score > 0);
    scored.sort((a, b) => {
      if (q && sortBy === "ranking" && b.score !== a.score) return b.score - a.score;
      if (sortBy === "ranking") return b.p.salesCount - a.p.salesCount || b.p.avgRating - a.p.avgRating;
      if (sortBy === "price_asc") return a.p.price - b.p.price;
      if (sortBy === "price_desc") return b.p.price - a.p.price;
      if (sortBy === "rating") return b.p.avgRating - a.p.avgRating || b.p.reviewCount - a.p.reviewCount;
      if (sortBy === "sku") return a.p.sku.localeCompare(b.p.sku);
      return 0;
    });
    return scored.map((x) => x.p);
  }, [products, category, brandFilter, inStockOnly, query, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const checkoutItems = directBuyItem ? [directBuyItem] : cart;
  const subtotal = checkoutItems.reduce((s, i) => s + i.price * i.quantity, 0);
  const discount = couponResult?.valid ? couponResult.discount : 0;
  const maxPoints = user && user.points >= 100 ? Math.min(user.points, Math.max(0, subtotal - discount)) : 0;
  const effPoints = pointsToUse >= 100 ? Math.min(pointsToUse, maxPoints) : 0;
  const discountedSubtotal = Math.max(0, subtotal - discount - effPoints);
  const shipCalc = calculateClientShippingFee(discountedSubtotal, prefecture, postalCode);
  const shippingFee = checkoutItems.length === 0 ? 0 : shipCalc.fee;
  const giftFee = giftWrapping ? 550 : 0;
  const paymentFee = paymentMethod === "konbini" ? 220 : 0;
  const total = Math.max(0, discountedSubtotal + shippingFee + giftFee + paymentFee);
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);

  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const handleApplyCoupon = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    setCouponCode(trimmed);
    if (!trimmed) {
      setCouponResult(null);
      return;
    }
    const res = await validateCoupon(trimmed, subtotal, email || user?.email);
    setCouponResult(res);
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    setOrderErr("");
    if (checkoutItems.length === 0) {
      setOrderErr("購入対象の商品が入っていません。");
      return;
    }
    if (!isValidClientEmail(email.trim())) {
      setOrderErr("有効なメールアドレス（半角英数）を入力してください。");
      return;
    }
    if (!isValidClientPhone(phone.trim())) {
      setOrderErr("有効な国内電話番号（0から始まる10〜11桁）を入力してください。");
      return;
    }
    if (deliveryDate.trim()) {
      const derr = validateClientDeliveryDate(deliveryDate, prefecture, postalCode);
      if (derr) {
        setOrderErr(derr);
        return;
      }
    }
    if (paymentMethod === "credit_card") {
      const digits = cardNumber.replace(/\D/g, "");
      const meta = getClientCardMeta(digits);
      if (!meta.expectedLengths.includes(digits.length) || !isValidClientLuhn(digits)) {
        setOrderErr("有効なクレジットカード番号（Luhn検証・AMEX15桁/Diners14桁/他16桁）を入力してください。");
        return;
      }
      const expErr = validateClientCardExpiry(cardExp);
      if (expErr) {
        setOrderErr(expErr);
        return;
      }
      if (!new RegExp(`^\\d{${meta.cscLength}}$`).test(cardCsc.trim())) {
        setOrderErr(`セキュリティコード（${meta.cscLength}桁）を入力してください。`);
        return;
      }
      if (!isValidClientCardholder(cardName)) {
        setOrderErr("カード名義人をローマ字またはカタカナで入力してください。");
        return;
      }
    }
    if (paymentMethod === "paypay" && !isValidClientMobilePhone(paypayPhone.trim())) {
      setOrderErr("PayPay登録携帯電話番号（070/080/090の11桁）を入力してください。");
      return;
    }
    if (paymentMethod === "konbini" && !konbiniStore) {
      setOrderErr("お支払い先のコンビニ店舗を選択してください。");
      return;
    }

    setSubmittingOrder(true);
    try {
      let paymentToken: string | undefined;
      if (paymentMethod === "credit_card") {
        const tok = await tokenizePaymentCardApi({
          cardNumber,
          cardName,
          cardExp,
          cardCsc,
          vault: false,
        });
        paymentToken = tok.paymentToken;
      }

      const order = await createOrder({
        idempotencyKey: `muse-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        items: checkoutItems.map((i) => ({
          productId: i.productId,
          variantCode: i.variantCode,
          variantLabel: i.variantLabel,
          quantity: i.quantity,
        })),
        customer: {
          name: name.trim(),
          kana: kana.trim(),
          email: email.trim(),
          phone: phone.trim(),
          postalCode: formatPostalCodeDisplay(postalCode),
          prefecture,
          addressLine1: addressLine1.trim(),
          addressLine2: addressLine2.trim(),
        },
        delivery: { date: deliveryDate, time: deliveryTime, giftWrapping },
        couponCode: couponResult?.valid && couponResult.code ? couponResult.code : undefined,
        pointsToUse: effPoints > 0 ? effPoints : undefined,
        saveProfile: user ? saveProfile : false,
        payment: {
          method: paymentMethod,
          paymentToken: paymentMethod === "credit_card" ? paymentToken : undefined,
          cardName: paymentMethod === "credit_card" ? cardName : undefined,
          cardExp: paymentMethod === "credit_card" ? cardExp : undefined,
          installments: paymentMethod === "credit_card" ? installments : undefined,
          paypayPhone: paymentMethod === "paypay" ? paypayPhone : undefined,
          konbiniStore: paymentMethod === "konbini" ? konbiniStore : undefined,
        },
      });
      setCardCsc("");
      setCardNumber("");
      setDirectBuyItem(null);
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
    let paymentToken: string | undefined;
    if (paymentMethod === "credit_card" && cardNumber.trim() && cardCsc.trim()) {
      const tok = await tokenizePaymentCardApi({
        cardNumber,
        cardName,
        cardExp,
        cardCsc,
        vault: true,
      });
      paymentToken = tok.paymentToken;
    }
    const res = await saveCheckoutProfileApi({
      customerName: name,
      customerKana: kana,
      customerEmail: email,
      customerPhone: phone,
      postalCode: formatPostalCodeDisplay(postalCode),
      prefecture,
      addressLine1,
      addressLine2,
      deliveryTime,
      paymentMethod,
      paymentToken,
      cardName,
      cardExp,
      cardInstallments: installments,
      paypayPhone,
      konbiniStore: konbiniStore || undefined,
    });
    setCardNumber("");
    setCardCsc("");
    onSavedCheckoutChanged(res.savedCheckout);
  };

  const detailSelectedVariant =
    detailProduct?.variants.find((v) => v.code === detailVariantCode) || detailProduct?.variants[0];

  const rankedList = useMemo(() => {
    const list = rankCat === "総合" ? [...products] : products.filter((p) => p.category === rankCat);
    const factor = rankPeriod === "all" ? 1 : rankPeriod === "90d" ? 0.52 : 0.25;
    return list.sort((a, b) => b.salesCount * factor - a.salesCount * factor || b.avgRating - a.avgRating).slice(0, 20);
  }, [products, rankCat, rankPeriod]);

  return (
    <div className="muse-shell" data-muse-workspace="active" data-current-path={currentPath}>
      <header className="muse-topbar" role="banner">
        <div className="muse-topbar-row">
          <h1 style={{ fontSize: "15px", margin: 0 }}>Mono FIELD [MUSE MODE — 超軽量・低トークン操作UI]</h1>
          <span className="mono">
            URL: {currentPath}?muse=1 | MCP: /mcp | {shippingForecast.shipHeadline} | [?]ショートカット
          </span>
        </div>
        <nav className="muse-nav-row" aria-label="Museモード操作メニュー">
          <button type="button" aria-pressed={tab === "catalog" || tab === "detail"} onClick={() => navigateMuse("/", "catalog")}>
            商品一覧 ({products.length})
          </button>
          <button type="button" aria-pressed={tab === "ranking"} onClick={() => navigateMuse("/ranking", "ranking")}>
            売上ランキング
          </button>
          <button type="button" aria-pressed={tab === "wishlist"} onClick={() => setTab("wishlist")}>
            お気に入り ({wishlistIds.length})
          </button>
          <button type="button" aria-pressed={tab === "checkout"} onClick={() => { setDirectBuyItem(null); setTab("checkout"); }}>
            カート＆決済 ({cartCount}点 / 合計{formatYen(total)})
          </button>
          <button type="button" aria-pressed={tab === "orders"} onClick={() => navigateMuse("/orders", "orders")}>
            注文照会・キャンセル
          </button>
          <button type="button" aria-pressed={tab === "compliance"} onClick={() => navigateMuse("/compliance/safety", "compliance")}>
            製品安全・掲示板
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
          <button type="button" onClick={() => setShowImages((v) => !v)}>画像: {showImages ? "表示" : "非表示"}</button>
          {user ? (
            <button type="button" onClick={onLogout}>ログアウト ({user.name} / {user.points}pt)</button>
          ) : (
            <button type="button" onClick={onGoogleLogin}>Googleログイン</button>
          )}
          <button type="button" onClick={onExitMuseMode}>通常通販UIへ戻す</button>
        </nav>
        {showShortcutHelp && (
          <div className="muse-box" style={{ marginTop: "0.45rem", fontSize: "12px" }}>
            <strong>キーボードショートカット：</strong> <code>/</code>=商品検索フォーカス | <code>c</code>=カート＆決済 | <code>w</code>=お気に入り | <code>r</code>=売上ランキング | <code>?</code>=ヘルプ切替
          </div>
        )}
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
                ブランド:
                <select value={brandFilter} onChange={(e) => { setBrandFilter(e.target.value); setPage(1); }}>
                  {brands.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </label>
              <label>
                検索:
                <input
                  ref={searchInputRef}
                  type="search"
                  placeholder="商品名・SKU・価格条件"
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
                  <option value="sku">型番順</option>
                </select>
              </label>
              <label>
                <input type="checkbox" checked={inStockOnly} onChange={(e) => { setInStockOnly(e.target.checked); setPage(1); }} /> 在庫ありのみ
              </label>
              <span className="mono">
                {filtered.length === 0 ? "該当：0件" : `${filtered.length}件中 ${(safePage - 1) * PAGE_SIZE + 1}-${Math.min(safePage * PAGE_SIZE, filtered.length)}件`}
              </span>
              {(query || category !== "すべて" || brandFilter !== "すべて" || inStockOnly) && (
                <button type="button" onClick={() => { setQuery(""); setCategory("すべて"); setBrandFilter("すべて"); setInStockOnly(false); setPage(1); }}>
                  リセット
                </button>
              )}
            </div>

            {filtered.length === 0 ? (
              <div className="muse-box">該当する商品がありません。条件をリセットしてください。</div>
            ) : (
              <>
                <table className="muse-table">
                  <thead>
                    <tr>
                      {showImages && <th>画像</th>}
                      <th><button type="button" className="muse-link" onClick={() => setSortBy("sku")}>型番</button></th>
                      <th>商品名・カテゴリ</th>
                      <th><button type="button" className="muse-link" onClick={() => setSortBy(sortBy === "price_asc" ? "price_desc" : "price_asc")}>税込価格</button></th>
                      <th><button type="button" className="muse-link" onClick={() => setSortBy("rating")}>評価</button></th>
                      <th><button type="button" className="muse-link" onClick={() => setSortBy("ranking")}>販売実績</button></th>
                      <th>在庫</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map((p) => {
                      const soldOut = p.stock <= 0;
                      const wish = wishlistIds.includes(p.id);
                      return (
                        <tr key={p.id}>
                          {showImages && <td><img src={p.imageUrl} alt="" width={44} height={44} loading="lazy" decoding="async" /></td>}
                          <td className="mono">{p.sku}</td>
                          <td>
                            <button type="button" className="muse-link" onClick={() => navigateMuse(getProductPath(p), "detail", p.slug || p.id)}>
                              {p.name}
                            </button>
                            <div>{p.brand} / {p.category}</div>
                          </td>
                          <td className="mono"><strong>{formatYen(p.price)}</strong><br />+{Math.floor(p.price / 50)}pt</td>
                          <td className="mono">★{p.avgRating.toFixed(2)} / {p.reviewCount}件</td>
                          <td className="mono">{p.salesCount}件</td>
                          <td className="mono">{getStockDisplay(p.stock).label}</td>
                          <td>
                            <button type="button" onClick={() => onToggleWishlist(p.id)} aria-label={`${p.name}をお気に入り切替`}>{wish ? "♥" : "♡"}</button>{" "}
                            <button type="button" onClick={() => navigateMuse(getProductPath(p), "detail", p.slug || p.id)}>詳細</button>{" "}
                            <button type="button" disabled={soldOut} onClick={() => onAddToCart(p, p.variants[0], 1, false)}>カート+1</button>{" "}
                            <button type="button" disabled={soldOut} onClick={() => startDirectBuy(p, p.variants[0], 1)}>即購入</button>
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

        {tab === "wishlist" && (
          <section aria-label="お気に入り一覧">
            <h2>お気に入り（欲しいものリスト：{wishlistProducts.length}件）</h2>
            {!user ? (
              <div className="muse-box">
                Googleログインするとお気に入り商品がアカウントへ同期されます。<button type="button" onClick={onGoogleLogin}>Googleログイン</button>
              </div>
            ) : wishlistProducts.length === 0 ? (
              <div className="muse-box">お気に入り登録された商品はありません。</div>
            ) : (
              <table className="muse-table">
                <thead><tr><th>型番</th><th>商品名</th><th>税込価格</th><th>在庫</th><th>操作</th></tr></thead>
                <tbody>
                  {wishlistProducts.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.sku}</td>
                      <td><button type="button" className="muse-link" onClick={() => navigateMuse(getProductPath(p), "detail", p.slug || p.id)}>{p.name}</button></td>
                      <td className="mono">{formatYen(p.price)}</td>
                      <td className="mono">{getStockDisplay(p.stock).label}</td>
                      <td>
                        <button type="button" disabled={p.stock <= 0} onClick={() => onAddToCart(p, p.variants[0], 1, false)}>カート追加</button>{" "}
                        <button type="button" onClick={() => onToggleWishlist(p.id)}>解除</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
            ) : !detailProduct || !detailSelectedVariant ? (
              <div className="muse-err">指定された商品が見つかりませんでした。</div>
            ) : (
              <div className="muse-box">
                <h2 style={{ marginTop: 0 }}>{detailProduct.name}</h2>
                <p className="mono">
                  ブランド: {detailProduct.brand} | 型番: {detailSelectedVariant.code} | カテゴリ: {detailProduct.category} | 価格: <strong>{formatYen(getEffectiveVariantPrice(detailProduct, detailSelectedVariant.code))}</strong> | 付与: +{Math.floor(getEffectiveVariantPrice(detailProduct, detailSelectedVariant.code) / 50)}pt | 在庫: {getStockDisplay(getEffectiveVariantStock(detailProduct, detailSelectedVariant.code)).label}
                </p>
                <p>{shippingForecast.shipHeadline} ／ {shippingForecast.arrivalRangeLabel} ／ {shippingForecast.cancelDeadlineLabel}</p>
                <p>{detailProduct.description}</p>

                <div className="muse-controls" style={{ marginBottom: "0.85rem" }}>
                  <label>
                    仕様選択:
                    <select value={detailSelectedVariant.code} onChange={(e) => setDetailVariantCode(e.target.value)}>
                      {detailProduct.variants.map((v) => (
                        <option key={v.code} value={v.code}>
                          {v.label} — {formatYen(getEffectiveVariantPrice(detailProduct, v.code))}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    数量:
                    <select value={detailQty} onChange={(e) => setDetailQty(Number(e.target.value))}>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}個</option>)}
                    </select>
                  </label>
                  <button type="button" disabled={getEffectiveVariantStock(detailProduct, detailSelectedVariant.code) <= 0} onClick={() => onAddToCart(detailProduct, detailSelectedVariant, detailQty, false)}>
                    カートに追加
                  </button>
                  <button type="button" disabled={getEffectiveVariantStock(detailProduct, detailSelectedVariant.code) <= 0} onClick={() => startDirectBuy(detailProduct, detailSelectedVariant, detailQty)}>
                    今すぐ購入（単独決済）
                  </button>
                  <button type="button" onClick={() => onToggleWishlist(detailProduct.id)}>
                    {wishlistIds.includes(detailProduct.id) ? "♥ お気に入り済" : "♡ お気に入り"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${window.location.origin}${getProductPath(detailProduct)}`).catch(() => {});
                      setDetailCopied(true);
                      window.setTimeout(() => setDetailCopied(false), 2000);
                    }}
                  >
                    {detailCopied ? "URLコピー済" : "URL共有"}
                  </button>
                </div>

                <h3>製品仕様</h3>
                <table className="muse-table" style={{ marginBottom: "1rem" }}>
                  <tbody>
                    {detailProduct.specs.map((s) => (
                      <tr key={s.label}><th>{s.label}</th><td>{s.value}</td></tr>
                    ))}
                  </tbody>
                </table>

                <h3>購入者レビュー（全{detailReviews.length}件・平均 ★{detailProduct.avgRating.toFixed(2)}）</h3>
                <table className="muse-table">
                  <thead><tr><th>日付</th><th>評価</th><th>投稿者</th><th>件名・本文</th></tr></thead>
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
          <section aria-label="売上ランキング">
            <h2>ライブ売上ランキング TOP 20</h2>
            <div className="muse-controls">
              <label>
                カテゴリー:
                <select value={rankCat} onChange={(e) => setRankCat(e.target.value)}>
                  <option value="総合">総合</option>
                  {categories.filter((c) => c !== "すべて").map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>
                集計期間:
                <select value={rankPeriod} onChange={(e) => setRankPeriod(e.target.value as "30d" | "90d" | "all")}>
                  <option value="30d">直近30日</option>
                  <option value="90d">直近90日</option>
                  <option value="all">累計</option>
                </select>
              </label>
            </div>
            <table className="muse-table">
              <thead><tr><th>順位</th><th>商品名</th><th>カテゴリ</th><th>税込価格</th><th>評価</th><th>販売実績</th><th>操作</th></tr></thead>
              <tbody>
                {rankedList.map((p, i) => (
                  <tr key={p.id}>
                    <td className="mono"><strong>{i + 1}位</strong></td>
                    <td>
                      <button type="button" className="muse-link" onClick={() => navigateMuse(getProductPath(p), "detail", p.slug || p.id)}>
                        {p.name} — {p.sku}
                      </button>
                    </td>
                    <td>{p.category}</td>
                    <td className="mono">{formatYen(p.price)}</td>
                    <td className="mono">★{p.avgRating.toFixed(2)} / {p.reviewCount}件</td>
                    <td className="mono">{p.salesCount}件</td>
                    <td>
                      <button type="button" disabled={p.stock <= 0} onClick={() => startDirectBuy(p, p.variants[0], 1)}>
                        即購入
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
            <h2>{directBuyItem ? "今すぐ購入（単独決済）" : "カート内容 & 1画面チェックアウト"}</h2>
            {directBuyItem && (
              <div className="muse-box" style={{ marginBottom: "0.75rem" }}>
                選択商品のみを決済します（通常カート内の商品は保持されます）。{" "}
                <button type="button" onClick={() => setDirectBuyItem(null)}>通常カート決済へ切替</button>
              </div>
            )}
            {completedOrder ? (
              <div className="muse-box">
                <h3>注文完了：{completedOrder.orderNumber}</h3>
                <p>合計：{formatYen(completedOrder.total)} ／ 獲得ポイント：+{completedOrder.pointsEarned}pt ／ 状態：{completedOrder.statusLabel}</p>
                <p>登録メール（<strong>{completedOrder.customer.email}</strong>）宛に公式メールを発行しました：</p>
                <ul>
                  {(completedOrder.emails || []).map((em) => (
                    <li key={em.id}>
                      <strong>{em.subject}</strong>（宛先：{em.toAddress}）
                      <details><summary>メール本文</summary><pre className="muse-pre">{em.textBody}</pre></details>
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => { setCompletedOrder(null); navigateMuse("/", "catalog"); }}>商品一覧へ戻る</button>
              </div>
            ) : (
              <>
                {checkoutItems.length === 0 ? (
                  <p>対象商品がありません。<button type="button" onClick={() => navigateMuse("/", "catalog")}>商品を選ぶ</button></p>
                ) : (
                  <table className="muse-table" style={{ marginBottom: "1rem" }}>
                    <thead><tr><th>商品</th><th>単価</th><th>数量(1-5)</th><th>小計</th><th>操作</th></tr></thead>
                    <tbody>
                      {checkoutItems.map((it) => (
                        <tr key={it.variantCode}>
                          <td>{it.name} — {it.variantLabel}</td>
                          <td className="mono">{formatYen(it.price)}</td>
                          <td>
                            {directBuyItem ? (
                              <span className="mono">{it.quantity}</span>
                            ) : (
                              <>
                                <button type="button" onClick={() => onUpdateCartQty(it.variantCode, -1)}>-</button>{" "}
                                <span className="mono">{it.quantity}</span>{" "}
                                <button type="button" disabled={it.quantity >= 5} onClick={() => onUpdateCartQty(it.variantCode, 1)}>+</button>
                              </>
                            )}
                          </td>
                          <td className="mono">{formatYen(it.price * it.quantity)}</td>
                          <td>
                            <button type="button" onClick={() => (directBuyItem ? setDirectBuyItem(null) : onRemoveCartItem(it.variantCode))}>削除</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                <div className="muse-box" style={{ marginBottom: "1rem" }}>
                  <strong>クーポン・ポイント：</strong>
                  {firstCouponEligible && <button type="button" onClick={() => handleApplyCoupon("FIRST150")}>初回150円OFF</button>}{" "}
                  <button type="button" onClick={() => handleApplyCoupon("MF1000")}>¥6,000以上で¥1,000OFF</button>{" "}
                  <input type="text" placeholder="コード入力" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} />
                  <button type="button" onClick={() => handleApplyCoupon(couponCode)}>適用</button>
                  {user && maxPoints >= 100 && (
                    <span style={{ marginLeft: "0.75rem" }}>
                      ポイント利用(保有{user.points}pt):{" "}
                      <input type="number" min={0} max={maxPoints} value={pointsToUse} onChange={(e) => setPointsToUse(Number(e.target.value) || 0)} style={{ width: "80px" }} />
                    </span>
                  )}
                  {couponResult && <div>{couponResult.message}</div>}
                  <div className="mono" style={{ marginTop: "0.4rem" }}>
                    小計:{formatYen(subtotal)} / 割引:-{formatYen(discount)} / ポイント:-{formatYen(effPoints)} / 送料:{formatYen(shippingFee)} / 手数料:{formatYen(paymentFee + giftFee)} / <strong>合計:{formatYen(total)}</strong>
                  </div>
                </div>

                <form onSubmit={handlePlaceOrder} className="muse-form">
                  <fieldset>
                    <legend>1. お届け先・配送指定</legend>
                    <label>氏名(必須) <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
                    <label>フリガナ <input value={kana} onChange={(e) => setKana(e.target.value)} /></label>
                    <label>メールアドレス(必須) <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
                    <label>電話番号(必須・国内10-11桁) <input type="tel" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
                    <label>郵便番号(必須) <input required autoComplete="postal-code" value={postalCode} onChange={(e) => setPostalCode(formatPostalCodeDisplay(e.target.value))} /></label>
                    <label>都道府県
                      <select autoComplete="address-level1" value={prefecture} onChange={(e) => setPrefecture(e.target.value)}>
                        {JAPAN_PREFECTURES.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </label>
                    <label>市区町村・番地(必須) <input required autoComplete="street-address" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} /></label>
                    <label>建物名・部屋番号 <input value={addressLine2} onChange={(e) => setAddressLine2(e.target.value)} /></label>
                    <label>希望日({shippingForecast.minDeliveryDateIso}〜) <input type="date" min={shippingForecast.minDeliveryDateIso} max={shippingForecast.maxDeliveryDateIso} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} /></label>
                    <label>時間帯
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
                        <option value="paypay">PayPay（携帯番号必須・15分以内決済）</option>
                        <option value="bank_transfer">銀行振込（三菱UFJ銀行 渋谷明治通支店・店番470）</option>
                        <option value="konbini">コンビニ支払い（+¥220・上限¥300,000）</option>
                      </select>
                    </label>
                    {paymentMethod === "credit_card" && (
                      <>
                        <label>カード番号(AMEX15/Diners14/他16桁) <input autoComplete="cc-number" value={cardNumber} onChange={(e) => setCardNumber(formatCardNumberDisplay(e.target.value))} required /></label>
                        <label>カード名義 <input autoComplete="cc-name" value={cardName} onChange={(e) => setCardName(e.target.value)} required /></label>
                        <label>有効期限(MM/YY) <input autoComplete="cc-exp" placeholder="08/29" value={cardExp} onChange={(e) => setCardExp(formatCardExpiryDisplay(e.target.value))} required /></label>
                        <label>セキュリティコード(3-4桁・非保存) <input autoComplete="cc-csc" maxLength={4} value={cardCsc} onChange={(e) => setCardCsc(e.target.value.replace(/\D/g, "").slice(0, 4))} required /></label>
                        <label>支払区分
                          <select value={installments} onChange={(e) => setInstallments(e.target.value)}>
                            <option value="一括払い">一括払い</option>
                            <option value="2回払い">2回払い</option>
                            <option value="3回払い">3回払い</option>
                            <option value="6回払い">6回払い</option>
                            <option value="12回払い">12回払い</option>
                            <option value="リボ払い">リボ払い</option>
                          </select>
                        </label>
                      </>
                    )}
                    {paymentMethod === "paypay" && (
                      <label>PayPay登録携帯電話番号(必須・070/080/090) <input required value={paypayPhone} onChange={(e) => setPaypayPhone(e.target.value)} /></label>
                    )}
                    {paymentMethod === "konbini" && (
                      <label>コンビニ店舗(必須)
                        <select required value={konbiniStore} onChange={(e) => setKonbiniStore(e.target.value)}>
                          <option value="">店舗を選択してください</option>
                          {KONBINI_STORES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </label>
                    )}
                    {user && (
                      <label><input type="checkbox" checked={saveProfile} onChange={(e) => setSaveProfile(e.target.checked)} /> 今回のお届け先・決済設定をGoogleアカウントへ保存（CVV除く）</label>
                    )}
                  </fieldset>

                  {orderErr && <div className="muse-err" role="alert">{orderErr}</div>}
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <button type="submit" disabled={submittingOrder || checkoutItems.length === 0}>
                      {submittingOrder ? "処理中..." : `注文を確定する（${formatYen(total)} 税込）`}
                    </button>
                    {user && <button type="button" onClick={handleSaveProfileOnly}>入力情報を今すぐ保存</button>}
                  </div>
                </form>
              </>
            )}
          </section>
        )}

        {tab === "orders" && (
          <section aria-label="注文照会・追跡・キャンセル">
            <h2>注文照会・追跡・発送前キャンセル（営業日14:00締切）</h2>
            <p style={{ fontSize: "12px", color: "var(--ink-secondary)", marginTop: 0 }}>
              個人情報保護のため、ゲスト照会はご注文番号と購入時メールアドレスの両方が必要です（Googleログイン時はご自身の注文を自動表示）。
            </p>
            <form
              className="muse-controls"
              onSubmit={async (e) => {
                e.preventDefault();
                setLookupErr("");
                if (!user && (!lookupOrderNo.trim() || !lookupEmail.trim())) {
                  setLookupErr("ご注文番号と購入時メールアドレスの両方を入力してください。");
                  return;
                }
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
            {lookupErr && <div className="muse-err" role="alert">{lookupErr}</div>}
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
                            const r = await cancelOrderApi(o.orderNumber, { email: o.customer.email, reason: "Museモードからの発送前キャンセル" });
                            setLookupResults((prev) => prev.map((x) => (x.orderNumber === o.orderNumber ? r.order : x)));
                          } catch (err) {
                            setLookupErr(err instanceof Error ? err.message : "キャンセル失敗");
                          }
                        }}
                      >
                        発送前キャンセルを実行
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
                <tr><th>法人番号 / インボイス登録番号</th><td className="mono">{COMPANY.corporateNumber} ／ {COMPANY.invoiceNumber}</td></tr>
                <tr><th>資本金 / 設立</th><td>{COMPANY.capital} ／ {COMPANY.founded}</td></tr>
                <tr><th>電話・FAX窓口</th><td className="mono">TEL {COMPANY.contact.supportPhone}（{COMPANY.contact.supportHours}） ／ FAX 03-6412-8849</td></tr>
                <tr><th>メール窓口</th><td className="mono">{COMPANY.contact.supportEmail} ／ 製品安全24h: {COMPANY.contact.safetyEmail}</td></tr>
                <tr><th>振込先銀行口座</th><td>{COMPANY.bankTransfer.bankName}（{COMPANY.bankTransfer.bankCode}）{COMPANY.bankTransfer.branchName}（店番{COMPANY.bankTransfer.branchCode}）{COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber} {COMPANY.bankTransfer.accountHolderKana}</td></tr>
              </tbody>
            </table>
          </section>
        )}

        {tab === "support" && (
          <section aria-label="お客様サポート（Muse軽量表示）">
            <h2>お客様サポート・お問い合わせ</h2>
            <p>電話：{COMPANY.contact.supportPhone}（{COMPANY.contact.supportHours}）／ FAX：03-6412-8849 ／ メール：{COMPANY.contact.supportEmail}</p>
            <form
              className="muse-form"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const res = await submitInquiry({
                    category: "ご注文・配送について",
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
            <h2>特定商取引法・利用規約・プライバシー・アクセシビリティ要旨（{currentPath}）</h2>
            <pre className="muse-pre">
              {`販売事業者: ${COMPANY.legalName} / 運営統括責任者: ${COMPANY.operationsManager}
所在地: ${COMPANY.hq.postal} ${COMPANY.hq.address}
電話窓口: ${COMPANY.contact.supportPhone}（${COMPANY.contact.supportHours}） / FAX: 03-6412-8849
法人番号: ${COMPANY.corporateNumber} / 適格請求書登録番号: ${COMPANY.invoiceNumber}
お支払い方法・時期: クレカ（注文時即時承認・一括/2/3/6/12/リボ）、PayPay（確定後15分以内）、銀行振込（三菱UFJ銀行 0005 渋谷明治通支店 店番470 普通 4829103 カ）モノフィールド／7日以降営業日まで前払い）、コンビニ（+¥220・上限¥300,000／7日以降営業日まで前払い）
配送料: 割引後商品小計 税込3,000円以上で沖縄・離島含め全国送料無料（未満: 本州等¥660 / 沖縄県・離島¥1,320）
出荷・キャンセル締切: 営業日14:00まで当日出荷・発送前キャンセル受付（土日祝・年末年始12/29-1/3休業、営業時間外注文は翌営業日14:00までキャンセル可）
返品・保証: 初期不良14日以内（当社着払い） / 未開封返品30日以内（元払い・初回送料等返金除外） / 電気製品1年間国内店舗保証
セキュリティ・CVV非保持: TLS 1.3 / CSP / CSRF保護 / D1レート制限 / CVV完全非保存 / 窓口 security@monofield.jp`}
            </pre>
          </section>
        )}

        {tab === "mcp" && (
          <section aria-label="MCPサーバー接続情報">
            <h2>Mono FIELD 低トークン MCP サーバー v2.5.0（認証必須・スコープ分離）</h2>
            <pre className="muse-pre">
              {`Endpoint: https://mono-field.pages.dev/mcp (Streamable HTTP / JSON-RPC 2.0 / 2025-06-18)
Auth: Mandatory Authorization: Bearer <token> (read / read,write scopes — issue at /account?tab=mcp)
Discovery: https://mono-field.pages.dev/.well-known/mcp.json
Agent Doc: https://mono-field.pages.dev/llms.txt
Tools (10): catalog, product, rankings, reviews, coupon, order (paymentToken + idempotencyKey), orders_lookup, account, support, compliance
Resources (3) + Templates (2): monofield://store/guide, monofield://company/profile, monofield://compliance/safety, monofield://products/{productId}, monofield://safety/{noticeId}
Company: ${COMPANY.legalName} (${COMPANY.invoiceNumber}) | Support: ${COMPANY.contact.supportPhone}`}
            </pre>
          </section>
        )}
      </main>
    </div>
  );
}
