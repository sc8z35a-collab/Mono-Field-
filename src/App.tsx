import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CartDrawer } from "./components/CartDrawer";
import { CookieDialog, type CookiePrefs } from "./components/CookieDialog";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { clearMcpSessionCache, fetchAuthMe, fetchProducts, toggleWishlistApi } from "./lib/api";
import { signInWithGoogleFirebase, signOutAllDevicesFirebase, signOutGoogleFirebase } from "./lib/firebaseAuth";
import { clearCheckoutDraft, getEffectiveVariantPrice } from "./lib/format";
import { initModernWebEnhancements } from "./lib/formA11y";
import { saveSearchHistoryTerm } from "./lib/search";
import type { LegalSlug } from "./pages/LegalPages";
import { NotFoundPage } from "./pages/NotFoundPage";
import { StorefrontPage } from "./pages/StorefrontPage";
import type {
  AuthUser,
  CartItem,
  CouponResult,
  OrderRecord,
  Product,
  ProductVariant,
  SavedCheckoutProfile,
} from "./types";

const CheckoutDialog = lazy(() =>
  import("./components/CheckoutDialog").then((m) => ({ default: m.CheckoutDialog }))
);
const MuseWorkspace = lazy(() =>
  import("./components/MuseWorkspace").then((m) => ({ default: m.MuseWorkspace }))
);
const AccountPage = lazy(() =>
  import("./pages/AccountPage").then((m) => ({ default: m.AccountPage }))
);
const AdminPage = lazy(() =>
  import("./pages/AdminPage").then((m) => ({ default: m.AdminPage }))
);
const CompanyPage = lazy(() =>
  import("./pages/CompanyPage").then((m) => ({ default: m.CompanyPage }))
);
const ExternalBoardPage = lazy(() =>
  import("./pages/ExternalBoardPage").then((m) => ({ default: m.ExternalBoardPage }))
);
const LegalPages = lazy(() =>
  import("./pages/LegalPages").then((m) => ({ default: m.LegalPages }))
);
const MuseAndMcpPage = lazy(() =>
  import("./pages/MuseAndMcpPage").then((m) => ({ default: m.MuseAndMcpPage }))
);
const OrdersPage = lazy(() =>
  import("./pages/OrdersPage").then((m) => ({ default: m.OrdersPage }))
);
const ProductDetailPage = lazy(() =>
  import("./pages/ProductDetailPage").then((m) => ({ default: m.ProductDetailPage }))
);
const ProductSafetyPage = lazy(() =>
  import("./pages/ProductSafetyPage").then((m) => ({ default: m.ProductSafetyPage }))
);
const RankingPage = lazy(() =>
  import("./pages/RankingPage").then((m) => ({ default: m.RankingPage }))
);
const SupportPage = lazy(() =>
  import("./pages/SupportPage").then((m) => ({ default: m.SupportPage }))
);

const CART_STORAGE_KEY = "monofield_cart_v2";
const COUPONS_STORAGE_KEY = "monofield_coupons_v1";
const LEGACY_RECENT_ORDERS_KEY = "monofield_recent_orders_v1";
const COOKIE_PREFS_KEY = "monofield_cookie_prefs_v1";
const FIRST_COUPON_USED_KEY = "monofield_first150_used_v1";
const LOGOUT_BROADCAST_KEY = "monofield_logout_broadcast_v1";
const PERSONAL_STORAGE_KEYS = [
  CART_STORAGE_KEY,
  COUPONS_STORAGE_KEY,
  LEGACY_RECENT_ORDERS_KEY,
  FIRST_COUPON_USED_KEY,
  "monofield_search_history_v1",
  "monofield_recent_viewed_v1",
  "monofield_board_own_posts_v1",
  "monofield_board_upvotes_v1",
  "monofield_review_helpful_v1",
] as const;
const MAX_ITEM_QTY = 5;

const VALID_LEGAL_SLUGS: LegalSlug[] = [
  "tokushoho",
  "terms",
  "privacy",
  "returns",
  "shipping",
  "security",
  "accessibility",
];

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// Enter Muse mode ONLY when explicitly requested in the URL (?muse=1 or ?mode=muse); never hijack plain '/'
function detectInitialMuseMode(): boolean {
  try {
    const qs = new URLSearchParams(window.location.search);
    return qs.get("muse") === "1" || qs.get("mode") === "muse";
  } catch {
    return false;
  }
}

function readInitialSearchFromUrl(): { q: string; cat: string } {
  try {
    const qs = new URLSearchParams(window.location.search);
    return {
      q: qs.get("q") || "",
      cat: qs.get("cat") || "すべて",
    };
  } catch {
    return { q: "", cat: "すべて" };
  }
}

function updateMetaDescription(content: string) {
  let el = document.querySelector('meta[name="description"]');
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", "description");
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function PageFallback() {
  return (
    <div className="container" style={{ padding: "3rem 1.25rem", textAlign: "center", color: "var(--ink-muted)" }}>
      ページを読み込んでいます...
    </div>
  );
}

interface ToastState {
  message: string;
  showCartAction?: boolean;
}

export function App() {
  const mainRef = useRef<HTMLElement>(null);
  const [path, setPath] = useState<string>(() => window.location.pathname || "/");
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [museMode, setMuseMode] = useState<boolean>(detectInitialMuseMode);

  const initialSearch = useMemo(() => readInitialSearchFromUrl(), []);
  const [globalQuery, setGlobalQuery] = useState(initialSearch.q);
  const [globalCategory, setGlobalCategory] = useState(initialSearch.cat);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [savedCheckout, setSavedCheckout] = useState<SavedCheckoutProfile | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [needsStandaloneAuth, setNeedsStandaloneAuth] = useState(false);
  const [serverFirstEligible, setServerFirstEligible] = useState(true);
  const [localFirstUsed, setLocalFirstUsed] = useState<boolean>(() =>
    readStorage<boolean>(FIRST_COUPON_USED_KEY, false)
  );

  const [cart, setCart] = useState<CartItem[]>(() => readStorage<CartItem[]>(CART_STORAGE_KEY, []));
  const [buyNowItem, setBuyNowItem] = useState<CartItem | null>(null);
  const [lastRemovedItem, setLastRemovedItem] = useState<CartItem | null>(null);
  const [acquiredCoupons, setAcquiredCoupons] = useState<string[]>(() =>
    readStorage<string[]>(COUPONS_STORAGE_KEY, [])
  );
  const [appliedCoupon, setAppliedCoupon] = useState<CouponResult | null>(null);

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(() => window.location.pathname === "/checkout");
  const [returnPathBeforeCheckout, setReturnPathBeforeCheckout] = useState<string>("/");
  const [cookieOpen, setCookieOpen] = useState(false);
  const [cookiePrefs, setCookiePrefs] = useState<CookiePrefs | null>(() =>
    readStorage<CookiePrefs | null>(COOKIE_PREFS_KEY, null)
  );
  const [toast, setToast] = useState<ToastState | null>(null);

  const firstCouponEligible = user ? serverFirstEligible : !localFirstUsed;
  const allowPersonalization = Boolean(cookiePrefs?.personalization);

  const showToast = useCallback((message: string, showCartAction = false) => {
    setToast({ message, showCartAction });
  }, []);

  const clearAllClientPersonalState = useCallback(() => {
    clearCheckoutDraft();
    clearMcpSessionCache();
    try {
      for (const key of PERSONAL_STORAGE_KEYS) {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
    setUser(null);
    setWishlistIds([]);
    setSavedCheckout(null);
    setCart([]);
    setBuyNowItem(null);
    setLastRemovedItem(null);
    setAcquiredCoupons([]);
    setAppliedCoupon(null);
    setServerFirstEligible(true);
    setLocalFirstUsed(false);
    setCartOpen(false);
    setCheckoutOpen(false);
    setAuthError("");
  }, []);

  // Purge legacy localStorage PII order cache on load
  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_RECENT_ORDERS_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Cross-tab synchronization for cart, coupons, cookie preferences, and full logout wipe
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOGOUT_BROADCAST_KEY && e.newValue) {
        clearAllClientPersonalState();
      } else if (e.key === CART_STORAGE_KEY) {
        try {
          setCart(e.newValue ? (JSON.parse(e.newValue) as CartItem[]) : []);
        } catch {
          setCart([]);
        }
      } else if (e.key === COUPONS_STORAGE_KEY) {
        try {
          setAcquiredCoupons(e.newValue ? (JSON.parse(e.newValue) as string[]) : []);
        } catch {
          setAcquiredCoupons([]);
        }
      } else if (e.key === COOKIE_PREFS_KEY && e.newValue) {
        try {
          setCookiePrefs(JSON.parse(e.newValue) as CookiePrefs);
        } catch {
          // ignore
        }
      } else if (e.key === FIRST_COUPON_USED_KEY) {
        setLocalFirstUsed(e.newValue === "true");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [clearAllClientPersonalState]);

  useEffect(() => {
    document.documentElement.dataset.museMode = museMode ? "on" : "off";
  }, [museMode]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    initModernWebEnhancements();
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      const list = await fetchProducts();
      setProducts(list);
    } catch {
      // keep existing state
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    const me = await fetchAuthMe();
    setUser(me.user);
    setWishlistIds(me.wishlistIds || []);
    setServerFirstEligible(me.firstCouponEligible);
    setSavedCheckout(me.savedCheckout || null);
  }, []);

  useEffect(() => {
    loadProducts();
    refreshAuth();
  }, [loadProducts, refreshAuth]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(acquiredCoupons));
    } catch {
      // ignore
    }
  }, [acquiredCoupons]);

  useEffect(() => {
    const onPopState = () => {
      const qs = new URLSearchParams(window.location.search);
      setMuseMode(qs.get("muse") === "1" || qs.get("mode") === "muse");
      const nextPath = window.location.pathname || "/";
      setPath(nextPath);
      setCheckoutOpen(nextPath === "/checkout");
      if (nextPath !== "/checkout") setBuyNowItem(null);
      if (nextPath === "/") {
        setGlobalQuery(qs.get("q") || "");
        setGlobalCategory(qs.get("cat") || "すべて");
      }
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const allCategoryNames = useMemo(() => {
    const set = new Set<string>(["すべて"]);
    for (const p of products) set.add(p.category);
    return Array.from(set);
  }, [products]);

  const rankLookup = useMemo(() => {
    const sorted = [...products].sort(
      (a, b) => b.salesCount - a.salesCount || b.avgRating - a.avgRating || a.sortOrder - b.sortOrder
    );
    const overall = new Map<string, number>();
    const category = new Map<string, number>();
    const catCounters = new Map<string, number>();
    sorted.forEach((p, idx) => {
      overall.set(p.id, idx + 1);
      const nextCatRank = (catCounters.get(p.category) || 0) + 1;
      catCounters.set(p.category, nextCatRank);
      category.set(p.id, nextCatRank);
    });
    return { overall, category };
  }, [products]);

  const isKnownRoute = useMemo(() => {
    if (
      path === "/" ||
      path === "/checkout" ||
      path === "/admin" ||
      path === "/ranking" ||
      path === "/compliance/safety" ||
      path === "/compliance/board" ||
      path === "/muse" ||
      path === "/account" ||
      path === "/company" ||
      path === "/support" ||
      path === "/orders" ||
      path === "/accessibility"
    ) {
      return true;
    }
    if (/^\/compliance\/board\/\d+\/?$/.test(path)) {
      return true;
    }
    if (path.startsWith("/legal/")) {
      const slug = path.replace("/legal/", "").replace(/\/$/, "");
      return VALID_LEGAL_SLUGS.includes(slug as LegalSlug);
    }
    if (path.startsWith("/products/")) {
      const slugOrId = decodeURIComponent(path.replace("/products/", "").replace(/\/$/, ""));
      if (!slugOrId) return false;
      if (loadingProducts && products.length === 0) return true;
      return products.some(
        (p) =>
          p.slug.toLowerCase() === slugOrId.toLowerCase() ||
          p.id.toLowerCase() === slugOrId.toLowerCase() ||
          p.sku.toLowerCase() === slugOrId.toLowerCase()
      );
    }
    return false;
  }, [path, products, loadingProducts]);

  // Synchronized document.title & <meta name="description"> across all routes
  useEffect(() => {
    if (museMode && path !== "/admin") {
      document.title = "Mono FIELD [Museモード — 低トークン操作UI]";
      updateMetaDescription("Mono FIELDの超軽量・低トークン操作UI（Museモード）。検索・比較・注文・照会を最小DOMで完結できます。");
      return;
    }
    if (!isKnownRoute) {
      document.title = "ページが見つかりません（404） | Mono FIELD";
      updateMetaDescription("お探しのページは見つかりませんでした。Mono FIELD公式オンラインストアの商品一覧または検索をご利用ください。");
      return;
    }
    if (path === "/") {
      document.title = "Mono FIELD 公式オンラインストア | オーディオ・電源・PC周辺機器・生活家電・キッチン・日用品";
      updateMetaDescription("株式会社Mono FIELD公式オンラインストア。オーディオ・電源/バッテリー・PC周辺機器・生活家電/計測機器・キッチン・日用品の全45製品を国内正規保証・割引後税込3,000円以上全国送料無料でお届けします。");
    } else if (path === "/checkout") {
      document.title = "ご購入手続き（レジ） | Mono FIELD";
      updateMetaDescription("Mono FIELD公式オンラインストアのご購入手続き画面。クレジットカード・PayPay・銀行振込・コンビニ支払い対応。");
    } else if (path === "/admin") {
      document.title = "運営管理コンソール（OMS・WMS・RMA） | Mono FIELD";
    } else if (path === "/ranking") {
      document.title = "売上ランキング | Mono FIELD";
      updateMetaDescription("Mono FIELD公式オンラインストアの総合・カテゴリー別リアルタイム売上ランキング。");
    } else if (path === "/compliance/safety") {
      document.title = "製品安全への取り組み（PSE・技適・食品衛生法） | Mono FIELD";
      updateMetaDescription("株式会社Mono FIELDのPSE・技適・食品衛生法適合確認、検査記録、リコール照会および24時間安全報告窓口。");
    } else if (path === "/compliance/board" || path.startsWith("/compliance/board/")) {
      document.title = "社外掲示板（公開ご意見・改善ボード） | Mono FIELD";
      updateMetaDescription("製品仕様・安全確認・サービス改善要望をオープンにやり取りできるMono FIELD公式の社外掲示板。");
    } else if (path === "/muse") {
      document.title = "Museモード・MCPサーバー接続ガイド | Mono FIELD";
      updateMetaDescription("Meta Muse等のAIエージェント向け低トークンUI（Museモード）および認証必須・スコープ分離対応リモートMCPサーバー（v2.5.0）の接続仕様。");
    } else if (path.startsWith("/products/")) {
      const slugOrId = decodeURIComponent(path.replace("/products/", "").replace(/\/$/, ""));
      const found = products.find((p) => p.slug === slugOrId || p.id === slugOrId || p.sku === slugOrId);
      document.title = found ? `${found.name} | Mono FIELD` : "商品詳細 | Mono FIELD";
      if (found) {
        updateMetaDescription(`${found.name}（${found.sku}）税込¥${found.price.toLocaleString("ja-JP")}。${found.shortDescription}`);
      }
    } else if (path === "/company") {
      document.title = "会社概要・運営体制 | 株式会社Mono FIELD";
      updateMetaDescription("株式会社Mono FIELDの会社概要、法人番号5011001154829、役員・5部門体制、物流連携および法令遵守体制。");
    } else if (path === "/support") {
      document.title = "ヘルプセンター・お客様サポート | Mono FIELD";
      updateMetaDescription("よくある質問（FAQ）、配送・返品・1年間国内店舗保証のご案内、および自社専任オペレーター直通お問い合わせ窓口。");
    } else if (path === "/orders") {
      document.title = "ご注文照会・キャンセル・返品申請・領収書 | Mono FIELD";
      updateMetaDescription("ご注文番号とメールアドレスの2要素照合による配送追跡、発送前キャンセル、RMA返品申請、適格領収書発行。");
    } else if (path === "/account") {
      document.title = "マイページ（Googleアカウント連携） | Mono FIELD";
      updateMetaDescription("ポイント残高、購入履歴、欲しいものリスト、保存済み住所・決済情報、プライバシー設定およびMCPトークン管理。");
    } else if (path === "/legal/tokushoho") {
      document.title = "特定商取引法に基づく表記 | Mono FIELD";
      updateMetaDescription("株式会社Mono FIELDの特定商取引法に基づく表記。登録番号T5011001154829、送料・支払方法・返品条件。");
    } else if (path === "/legal/terms") {
      document.title = "ご利用規約 | Mono FIELD";
    } else if (path === "/legal/privacy") {
      document.title = "プライバシーポリシー | Mono FIELD";
    } else if (path === "/legal/returns") {
      document.title = "返品・交換・返金・1年間店舗保証 | Mono FIELD";
    } else if (path === "/legal/shipping") {
      document.title = "ご利用ガイド（配送・決済・クーポン・ポイント） | Mono FIELD";
    } else if (path === "/legal/security") {
      document.title = "情報セキュリティ基本方針 | Mono FIELD";
    } else if (path === "/legal/accessibility" || path === "/accessibility") {
      document.title = "ウェブアクセシビリティ方針 | Mono FIELD";
      updateMetaDescription("株式会社Mono FIELDのJIS X 8341-3:2016 / WCAG 2.1 AA 準拠に向けたウェブアクセシビリティ方針および代替窓口。");
    }
  }, [path, products, museMode, isKnownRoute]);

  const navigate = useCallback(
    (nextUrl: string) => {
      const url = new URL(nextUrl, window.location.origin);
      if (museMode && url.pathname !== "/admin" && url.searchParams.get("muse") !== "0") {
        url.searchParams.set("muse", "1");
      }
      const targetPath = url.pathname || "/";
      const finalUrl = `${targetPath}${url.search}${url.hash}`;
      window.history.pushState({}, "", finalUrl);
      setPath(targetPath);
      setCheckoutOpen(targetPath === "/checkout");
      if (targetPath !== "/checkout") setBuyNowItem(null);

      const hash = url.hash ? url.hash.slice(1) : "";
      if (hash) {
        window.setTimeout(() => {
          document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" });
        }, 120);
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.setTimeout(() => {
          mainRef.current?.focus({ preventScroll: true });
        }, 60);
      }
    },
    [museMode]
  );

  const openCheckoutFlow = useCallback(
    (directItem: CartItem | null = null) => {
      setCartOpen(false);
      setBuyNowItem(directItem);
      if (path !== "/checkout") {
        setReturnPathBeforeCheckout(path === "/checkout" ? "/" : path);
        window.history.pushState({}, "", "/checkout");
        setPath("/checkout");
      }
      setCheckoutOpen(true);
    },
    [path]
  );

  const closeCheckoutFlow = useCallback(() => {
    setCheckoutOpen(false);
    setBuyNowItem(null);
    if (window.location.pathname === "/checkout") {
      const target = returnPathBeforeCheckout && returnPathBeforeCheckout !== "/checkout" ? returnPathBeforeCheckout : "/";
      window.history.pushState({}, "", target);
      setPath(target);
    }
  }, [returnPathBeforeCheckout]);

  const handleToggleMuseMode = (next: boolean) => {
    setMuseMode(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("muse", "1");
    else url.searchParams.delete("muse");
    window.history.replaceState({}, "", url.pathname + url.search);
    showToast(next ? "Museモード（超軽量・低トークンUI）を有効にしました。" : "通常の通販UIへ戻しました。");
  };

  const handleHeaderSearch = (q: string, cat: string) => {
    const cleanQ = q.trim();
    if (cleanQ && allowPersonalization) saveSearchHistoryTerm(cleanQ);
    setGlobalQuery(cleanQ);
    setGlobalCategory(cat);
    const qs = new URLSearchParams();
    if (cleanQ) qs.set("q", cleanQ);
    if (cat && cat !== "すべて") qs.set("cat", cat);
    const searchStr = qs.toString() ? `?${qs.toString()}` : "";
    if (path !== "/") {
      navigate(`/${searchStr}#collection`);
    } else {
      window.history.replaceState({}, "", `/${searchStr}#collection`);
      window.setTimeout(() => {
        document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    }
  };

  const handleGoogleLogin = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError("");
    setNeedsStandaloneAuth(false);
    try {
      const result = await signInWithGoogleFirebase();
      if (result.ok && result.authMe?.user) {
        setUser(result.authMe.user);
        setWishlistIds(result.authMe.wishlistIds || []);
        setServerFirstEligible(result.authMe.firstCouponEligible);
        setSavedCheckout(result.authMe.savedCheckout || null);
        showToast(`${result.authMe.user.name} 様のGoogleアカウントでログインしました。`);
      } else if (result.error) {
        setAuthError(result.error);
        setNeedsStandaloneAuth(Boolean(result.needsStandaloneBrowser));
        showToast(result.error);
        if (result.needsStandaloneBrowser && path !== "/account") {
          navigate("/account");
        }
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await signOutGoogleFirebase();
    clearAllClientPersonalState();
    try {
      localStorage.setItem(LOGOUT_BROADCAST_KEY, String(Date.now()));
      localStorage.removeItem(LOGOUT_BROADCAST_KEY);
    } catch {
      // ignore
    }
    showToast("ログアウトし、個人情報・カート・クーポン・ポイントをすべてクリアしました。");
    if (path === "/account" || path === "/checkout") {
      navigate("/");
    }
  };

  const handleLogoutAllDevices = async () => {
    await signOutAllDevicesFirebase();
    clearAllClientPersonalState();
    try {
      localStorage.setItem(LOGOUT_BROADCAST_KEY, String(Date.now()));
      localStorage.removeItem(LOGOUT_BROADCAST_KEY);
    } catch {
      // ignore
    }
    showToast("全端末のログインセッションを失効し、端末上のデータをすべてクリアしました。");
    if (path === "/account" || path === "/checkout") {
      navigate("/");
    }
  };

  const handleToggleWishlist = async (productId: string) => {
    if (!user) {
      showToast("欲しいものリスト（♥）を保存するにはGoogleアカウントでログインしてください。");
      navigate("/account");
      return;
    }
    try {
      const res = await toggleWishlistApi(productId);
      setWishlistIds(res.wishlistIds);
      showToast(
        res.wishlisted
          ? "欲しいものリスト（Googleアカウント連携）に追加しました。"
          : "欲しいものリストから削除しました。"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "更新に失敗しました。");
    }
  };

  const handleAcquireCoupon = (code: string, message: string) => {
    setAcquiredCoupons((prev) => (prev.includes(code) ? prev : [...prev, code]));
    showToast(message);
  };

  const handleAddToCart = (
    product: Product,
    variant: ProductVariant,
    qty: number,
    openCartAfter = false
  ) => {
    const clampedAdd = Math.max(1, Math.min(MAX_ITEM_QTY, qty));
    const currentProductTotal = cart
      .filter((i) => i.productId === product.id)
      .reduce((sum, i) => sum + i.quantity, 0);

    if (currentProductTotal >= MAX_ITEM_QTY) {
      showToast(`「${product.name}」は1注文につき上限（${MAX_ITEM_QTY}個）に達しています。`, true);
      if (openCartAfter && !museMode) setCartOpen(true);
      return;
    }

    const allowedAdd = Math.min(clampedAdd, MAX_ITEM_QTY - currentProductTotal);
    const capped = allowedAdd < clampedAdd;
    const unitPrice = getEffectiveVariantPrice(product, variant.code);
    const img = variant.image || product.imageUrl;

    setLastRemovedItem(null);
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.variantCode === variant.code);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          price: unitPrice,
          imageUrl: img,
          quantity: Math.min(MAX_ITEM_QTY, next[idx].quantity + allowedAdd),
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          slug: product.slug,
          sku: product.sku,
          name: product.name,
          imageUrl: img,
          price: unitPrice,
          variantCode: variant.code,
          variantLabel: variant.label,
          variantHex: variant.hex,
          quantity: allowedAdd,
        },
      ];
    });

    if (capped) {
      showToast(`「${product.name}」は上限${MAX_ITEM_QTY}個までのため、${allowedAdd}個のみ追加しました。`, !museMode);
    } else {
      showToast(`「${product.name}（${variant.label}）」をカートに追加しました。`, !museMode);
    }

    if (openCartAfter && !museMode) {
      setCartOpen(true);
    }
  };

  // Isolated direct checkout: NEVER merges into or overwrites existing cart!
  const handleBuyNow = (product: Product, variant: ProductVariant, qty: number) => {
    const directQty = Math.max(1, Math.min(MAX_ITEM_QTY, qty));
    const directItem: CartItem = {
      productId: product.id,
      slug: product.slug,
      sku: product.sku,
      name: product.name,
      imageUrl: variant.image || product.imageUrl,
      price: getEffectiveVariantPrice(product, variant.code),
      variantCode: variant.code,
      variantLabel: variant.label,
      variantHex: variant.hex,
      quantity: directQty,
    };
    openCheckoutFlow(directItem);
  };

  const handleChangeCartVariant = (oldVariantCode: string, product: Product, nextVariant: ProductVariant) => {
    const nextPrice = getEffectiveVariantPrice(product, nextVariant.code);
    const nextImg = nextVariant.image || product.imageUrl;
    setCart((prev) => {
      const oldItem = prev.find((i) => i.variantCode === oldVariantCode);
      if (!oldItem) return prev;
      const existingTarget = prev.find((i) => i.variantCode === nextVariant.code && i.variantCode !== oldVariantCode);
      if (existingTarget) {
        return prev
          .filter((i) => i.variantCode !== oldVariantCode)
          .map((i) =>
            i.variantCode === nextVariant.code
              ? { ...i, quantity: Math.min(MAX_ITEM_QTY, i.quantity + oldItem.quantity), price: nextPrice, imageUrl: nextImg }
              : i
          );
      }
      return prev.map((i) =>
        i.variantCode === oldVariantCode
          ? {
              ...i,
              variantCode: nextVariant.code,
              variantLabel: nextVariant.label,
              variantHex: nextVariant.hex,
              price: nextPrice,
              imageUrl: nextImg,
            }
          : i
      );
    });
  };

  const handleUpdateCartQty = (variantCode: string, delta: number) => {
    const target = cart.find((i) => i.variantCode === variantCode);
    if (!target) return;
    if (delta > 0) {
      const productTotal = cart
        .filter((i) => i.productId === target.productId)
        .reduce((s, i) => s + i.quantity, 0);
      if (productTotal >= MAX_ITEM_QTY) {
        showToast(`「${target.name}」は1注文あたり最大${MAX_ITEM_QTY}個までです。`);
        return;
      }
    }
    const nextQty = target.quantity + delta;
    if (nextQty <= 0) {
      setLastRemovedItem(target);
      setCart((prev) => prev.filter((item) => item.variantCode !== variantCode));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.variantCode === variantCode ? { ...item, quantity: Math.min(MAX_ITEM_QTY, nextQty) } : item
      )
    );
  };

  const handleSetCartQty = (variantCode: string, exactQty: number) => {
    const target = cart.find((i) => i.variantCode === variantCode);
    if (!target) return;
    const otherSameProduct = cart
      .filter((i) => i.productId === target.productId && i.variantCode !== variantCode)
      .reduce((s, i) => s + i.quantity, 0);
    const maxAllowedForLine = Math.max(1, MAX_ITEM_QTY - otherSameProduct);
    if (exactQty > maxAllowedForLine) {
      showToast(`「${target.name}」の購入上限は合計${MAX_ITEM_QTY}個までです。`);
    }
    const clamped = Math.max(1, Math.min(maxAllowedForLine, Math.floor(exactQty)));
    setCart((prev) =>
      prev.map((item) => (item.variantCode === variantCode ? { ...item, quantity: clamped } : item))
    );
  };

  const handleRemoveCartItem = (variantCode: string) => {
    const target = cart.find((i) => i.variantCode === variantCode);
    if (target) setLastRemovedItem(target);
    setCart((prev) => prev.filter((item) => item.variantCode !== variantCode));
  };

  const handleUndoRemoveCartItem = () => {
    if (!lastRemovedItem) return;
    const itemToRestore = lastRemovedItem;
    setLastRemovedItem(null);
    setCart((prev) => {
      if (prev.some((i) => i.variantCode === itemToRestore.variantCode)) return prev;
      return [...prev, itemToRestore];
    });
    showToast(`「${itemToRestore.name}」をカートに戻しました。`);
  };

  const handleOrderComplete = (_order: OrderRecord) => {
    if (buyNowItem) {
      setBuyNowItem(null);
    } else {
      setCart([]);
      setLastRemovedItem(null);
    }
    setAppliedCoupon(null);
    setLocalFirstUsed(true);
    setServerFirstEligible(false);
    try {
      localStorage.setItem(FIRST_COUPON_USED_KEY, "true");
    } catch {
      // ignore
    }
    loadProducts();
    refreshAuth();
  };

  const handleOrderUpdated = useCallback(
    (_updated: OrderRecord) => {
      loadProducts();
      refreshAuth();
    },
    [loadProducts, refreshAuth]
  );

  const handleSaveCookiePrefs = (next: CookiePrefs) => {
    setCookiePrefs(next);
    try {
      localStorage.setItem(COOKIE_PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast("Cookie設定を保存しました。");
  };

  if (museMode && path !== "/admin") {
    return (
      <Suspense fallback={<PageFallback />}>
        <MuseWorkspace
          currentPath={path}
          products={products}
          cart={cart}
          wishlistIds={wishlistIds}
          user={user}
          savedCheckout={savedCheckout}
          firstCouponEligible={firstCouponEligible}
          onExitMuseMode={() => handleToggleMuseMode(false)}
          onGoogleLogin={handleGoogleLogin}
          onLogout={handleLogout}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={handleAddToCart}
          onUpdateCartQty={handleUpdateCartQty}
          onRemoveCartItem={handleRemoveCartItem}
          onOrderComplete={handleOrderComplete}
          onSavedCheckoutChanged={setSavedCheckout}
          onNavigate={navigate}
        />
      </Suspense>
    );
  }

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const activeCheckoutItems = buyNowItem ? [buyNowItem] : cart;

  const renderPage = () => {
    if (!isKnownRoute) {
      return <NotFoundPage path={path} onNavigate={navigate} />;
    }
    if (path === "/admin") {
      return <AdminPage onNavigate={navigate} onInventoryOrOrderChanged={loadProducts} />;
    }
    if (path === "/ranking") {
      return (
        <RankingPage
          products={products}
          wishlistIds={wishlistIds}
          onToggleWishlist={handleToggleWishlist}
          onNavigate={navigate}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
        />
      );
    }
    if (path === "/compliance/safety") {
      return <ProductSafetyPage user={user} savedCheckout={savedCheckout} onNavigate={navigate} />;
    }
    if (path === "/compliance/board" || /^\/compliance\/board\/\d+\/?$/.test(path)) {
      const m = path.match(/^\/compliance\/board\/(\d+)\/?$/);
      const initialPostId = m ? Number(m[1]) : undefined;
      return (
        <ExternalBoardPage
          user={user}
          savedCheckout={savedCheckout}
          initialPostId={initialPostId}
          onNavigate={navigate}
        />
      );
    }
    if (path === "/muse") {
      return (
        <MuseAndMcpPage
          museMode={museMode}
          onToggleMuseMode={handleToggleMuseMode}
          onNavigate={navigate}
        />
      );
    }
    if (path.startsWith("/products/")) {
      const slugOrId = decodeURIComponent(path.replace("/products/", "").replace(/\/$/, ""));
      const matched = products.find(
        (p) =>
          p.slug.toLowerCase() === slugOrId.toLowerCase() ||
          p.id.toLowerCase() === slugOrId.toLowerCase() ||
          p.sku.toLowerCase() === slugOrId.toLowerCase()
      );
      const rankKey = matched ? matched.id : slugOrId;
      return (
        <ProductDetailPage
          productId={slugOrId}
          allProducts={products}
          wishlistIds={wishlistIds}
          user={user}
          isAuthenticated={Boolean(user)}
          allowPersonalization={allowPersonalization}
          firstCouponEligible={firstCouponEligible}
          overallRank={rankLookup.overall.get(rankKey)}
          categoryRank={rankLookup.category.get(rankKey)}
          onSelectCategory={(cat) => {
            setGlobalCategory(cat);
            setGlobalQuery("");
            const qs = new URLSearchParams();
            if (cat !== "すべて") qs.set("cat", cat);
            navigate(`/${qs.toString() ? `?${qs.toString()}` : ""}#collection`);
          }}
          onToggleWishlist={handleToggleWishlist}
          onNavigate={navigate}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          onReviewAdded={loadProducts}
        />
      );
    }
    if (path === "/account") {
      return (
        <AccountPage
          user={user}
          authBusy={authBusy}
          authError={authError}
          needsStandaloneAuth={needsStandaloneAuth}
          onNavigate={navigate}
          onGoogleLogin={handleGoogleLogin}
          onLogout={handleLogout}
          onLogoutAllDevices={handleLogoutAllDevices}
          onRefreshAuth={refreshAuth}
          onSavedCheckoutChanged={setSavedCheckout}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
        />
      );
    }
    if (path === "/company") return <CompanyPage onNavigate={navigate} />;
    if (path === "/support") return <SupportPage user={user} savedCheckout={savedCheckout} onNavigate={navigate} />;
    if (path === "/orders") {
      return <OrdersPage onNavigate={navigate} onOrderUpdated={handleOrderUpdated} />;
    }
    if (path === "/accessibility") {
      return <LegalPages slug="accessibility" onNavigate={navigate} />;
    }
    if (path.startsWith("/legal/")) {
      const rawSlug = path.replace("/legal/", "").replace(/\/$/, "") as LegalSlug;
      return <LegalPages slug={rawSlug} onNavigate={navigate} />;
    }
    return (
      <StorefrontPage
        products={products}
        loading={loadingProducts}
        acquiredCoupons={acquiredCoupons}
        wishlistIds={wishlistIds}
        firstCouponEligible={firstCouponEligible}
        externalQuery={globalQuery}
        externalCategory={globalCategory}
        onSyncGlobalFilters={(nextQ, nextCat) => {
          setGlobalQuery(nextQ);
          setGlobalCategory(nextCat);
        }}
        onResetGlobalFilters={() => {
          setGlobalQuery("");
          setGlobalCategory("すべて");
        }}
        onAcquireCoupon={handleAcquireCoupon}
        onToggleWishlist={handleToggleWishlist}
        onToggleMuseMode={handleToggleMuseMode}
        onNavigate={navigate}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
      />
    );
  };

  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        メインコンテンツへ移動
      </a>

      <Header
        currentPath={path}
        cartCount={cartCount}
        wishlistCount={wishlistIds.length}
        user={user}
        museMode={museMode}
        products={products}
        searchQuery={globalQuery}
        searchCategory={globalCategory}
        categories={allCategoryNames}
        onSearchSubmit={handleHeaderSearch}
        onToggleMuseMode={handleToggleMuseMode}
        onNavigate={navigate}
        onOpenCart={() => setCartOpen(true)}
        onGoogleLogin={handleGoogleLogin}
        onLogout={handleLogout}
      />

      <main ref={mainRef} id="main-content" tabIndex={-1} style={{ flex: 1 }}>
        <Suspense fallback={<PageFallback />}>{renderPage()}</Suspense>
      </main>

      <Footer
        onNavigate={navigate}
        onOpenCookieSettings={() => setCookieOpen(true)}
        onCouponAcquired={handleAcquireCoupon}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        allProducts={products}
        user={user}
        lastRemovedItem={lastRemovedItem}
        appliedCoupon={appliedCoupon}
        acquiredCoupons={acquiredCoupons}
        firstCouponEligible={firstCouponEligible}
        onClose={() => setCartOpen(false)}
        onNavigate={navigate}
        onUpdateQty={handleUpdateCartQty}
        onSetQty={handleSetCartQty}
        onChangeVariant={handleChangeCartVariant}
        onRemove={handleRemoveCartItem}
        onUndoRemove={handleUndoRemoveCartItem}
        onApplyCoupon={setAppliedCoupon}
        onProceedToCheckout={() => openCheckoutFlow(null)}
      />

      {checkoutOpen && (
        <Suspense fallback={null}>
          <CheckoutDialog
            open={checkoutOpen}
            items={activeCheckoutItems}
            isBuyNow={Boolean(buyNowItem)}
            appliedCoupon={appliedCoupon}
            acquiredCoupons={acquiredCoupons}
            firstCouponEligible={firstCouponEligible}
            user={user}
            savedCheckout={savedCheckout}
            onClose={closeCheckoutFlow}
            onApplyCoupon={setAppliedCoupon}
            onOrderComplete={handleOrderComplete}
            onSavedCheckoutChanged={setSavedCheckout}
            onNavigateLegal={navigate}
          />
        </Suspense>
      )}

      <CookieDialog
        open={cookieOpen}
        prefs={
          cookiePrefs || {
            essential: true,
            analytics: false,
            personalization: false,
            savedAt: "",
          }
        }
        onSave={handleSaveCookiePrefs}
        onClose={() => setCookieOpen(false)}
        onNavigate={navigate}
      />

      {!cookiePrefs && !cookieOpen && (
        <aside className="cookie-banner no-print" aria-label="Cookie利用のご案内">
          <div style={{ fontWeight: 700, color: "var(--ink-primary)", marginBottom: "0.25rem" }}>
            Cookieおよび利用データについて
          </div>
          <div style={{ fontSize: "12.5px", lineHeight: 1.65 }}>
            当ストアではカート保持・セキュリティ維持のため必須Cookieを使用しています。計測・閲覧履歴の記録（任意）の有効／無効を選択いただけます。詳細は{" "}
            <a
              href="/legal/privacy"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                navigate("/legal/privacy");
              }}
              style={{ textDecoration: "underline", color: "var(--ec-link)" }}
            >
              プライバシーポリシー
            </a>{" "}
            をご覧ください。
          </div>
          <div className="cookie-banner-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                handleSaveCookiePrefs({
                  essential: true,
                  analytics: false,
                  personalization: false,
                  savedAt: new Date().toISOString(),
                })
              }
            >
              すべて拒否（必須のみ）
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                handleSaveCookiePrefs({
                  essential: true,
                  analytics: true,
                  personalization: true,
                  savedAt: new Date().toISOString(),
                })
              }
            >
              すべて許可
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCookieOpen(true)}>
              詳細設定
            </button>
          </div>
        </aside>
      )}

      {toast && (
        <div className="toast-banner no-print" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.showCartAction && (
            <button
              type="button"
              className="toast-action-btn"
              onClick={() => {
                setToast(null);
                setCartOpen(true);
              }}
            >
              カートを見る
            </button>
          )}
          <button
            type="button"
            className="toast-close-btn"
            onClick={() => setToast(null)}
            aria-label="通知を閉じる"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
