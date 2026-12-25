import { useCallback, useEffect, useMemo, useState } from "react";
import { CartDrawer } from "./components/CartDrawer";
import { CheckoutDialog } from "./components/CheckoutDialog";
import { CookieDialog, type CookiePrefs } from "./components/CookieDialog";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import {
  fetchAuthMe,
  fetchProducts,
  toggleWishlistApi,
} from "./lib/api";
import {
  signInWithGoogleFirebase,
  signOutGoogleFirebase,
} from "./lib/firebaseAuth";
import { initModernWebEnhancements } from "./lib/formA11y";
import { AccountPage } from "./pages/AccountPage";
import { CompanyPage } from "./pages/CompanyPage";
import { LegalPages, type LegalSlug } from "./pages/LegalPages";
import { OrdersPage } from "./pages/OrdersPage";
import { ProductDetailPage } from "./pages/ProductDetailPage";
import { RankingPage } from "./pages/RankingPage";
import { StorefrontPage } from "./pages/StorefrontPage";
import { SupportPage } from "./pages/SupportPage";
import type {
  AuthUser,
  CartItem,
  CouponResult,
  OrderRecord,
  Product,
  ProductVariant,
  SavedCheckoutProfile,
} from "./types";

const CART_STORAGE_KEY = "monofield_cart_v2";
const COUPONS_STORAGE_KEY = "monofield_coupons_v1";
const RECENT_ORDERS_KEY = "monofield_recent_orders_v1";
const COOKIE_PREFS_KEY = "monofield_cookie_prefs_v1";
const FIRST_COUPON_USED_KEY = "monofield_first150_used_v1";
const MAX_ITEM_QTY = 5;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function App() {
  const [path, setPath] = useState<string>(() => window.location.pathname || "/");
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Google Auth (Firebase Auth -> D1 Session) & Account State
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
  const [acquiredCoupons, setAcquiredCoupons] = useState<string[]>(() =>
    readStorage<string[]>(COUPONS_STORAGE_KEY, [])
  );
  const [appliedCoupon, setAppliedCoupon] = useState<CouponResult | null>(null);
  const [recentOrders, setRecentOrders] = useState<OrderRecord[]>(() =>
    readStorage<OrderRecord[]>(RECENT_ORDERS_KEY, [])
  );

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [cookieOpen, setCookieOpen] = useState(false);
  const [cookiePrefs, setCookiePrefs] = useState<CookiePrefs | null>(() =>
    readStorage<CookiePrefs | null>(COOKIE_PREFS_KEY, null)
  );

  const [toast, setToast] = useState<string | null>(null);

  const firstCouponEligible = user ? serverFirstEligible : !localFirstUsed;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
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
      // ignore storage quota errors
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
    try {
      localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(recentOrders));
    } catch {
      // ignore
    }
  }, [recentOrders]);

  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname || "/");
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Precompute overall & category sales ranks for PDP badges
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

  // Keep page <title> accurately synchronized per route
  useEffect(() => {
    if (path === "/") document.title = "Mono FIELD | 公式オンラインストア";
    else if (path === "/ranking") document.title = "売上ランキング | Mono FIELD";
    else if (path.startsWith("/products/")) {
      const id = path.replace("/products/", "");
      const found = products.find((p) => p.id === id);
      document.title = found ? `${found.name} | Mono FIELD` : "商品詳細 | Mono FIELD";
    } else if (path === "/company") document.title = "会社概要・運営体制 | 株式会社Mono FIELD";
    else if (path === "/support") document.title = "ヘルプセンター・お客様サポート | Mono FIELD";
    else if (path === "/orders") document.title = "ご注文照会・適格領収書 | Mono FIELD";
    else if (path === "/account") document.title = "マイページ（Googleアカウント連携） | Mono FIELD";
    else if (path === "/legal/tokushoho") document.title = "特定商取引法に基づく表記 | Mono FIELD";
    else if (path === "/legal/terms") document.title = "ご利用規約 | Mono FIELD";
    else if (path === "/legal/privacy") document.title = "プライバシーポリシー | Mono FIELD";
    else if (path === "/legal/returns") document.title = "返品・交換・1年間店舗保証 | Mono FIELD";
    else if (path === "/legal/shipping") document.title = "ご利用ガイド（配送・決済・クーポン） | Mono FIELD";
  }, [path, products]);

  const navigate = useCallback((nextUrl: string) => {
    const [nextPath, hash] = nextUrl.split("#");
    const targetPath = nextPath || "/";
    window.history.pushState({}, "", nextUrl);
    setPath(targetPath);
    if (hash) {
      window.setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" });
      }, 120);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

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
    setUser(null);
    setWishlistIds([]);
    setSavedCheckout(null);
    setAuthError("");
    showToast("Googleアカウントからログアウトしました。");
    if (path === "/account") {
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
    openCartAfter = true
  ) => {
    const clampedAdd = Math.max(1, Math.min(MAX_ITEM_QTY, qty));
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.variantCode === variant.code);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(MAX_ITEM_QTY, next[idx].quantity + clampedAdd),
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          imageUrl: product.imageUrl,
          price: product.price,
          variantCode: variant.code,
          variantLabel: variant.label,
          variantHex: variant.hex,
          quantity: clampedAdd,
        },
      ];
    });
    if (openCartAfter) {
      setCartOpen(true);
    } else {
      showToast(`「${product.name}」をカートに追加しました。`);
    }
  };

  const handleBuyNow = (product: Product, variant: ProductVariant, qty: number) => {
    handleAddToCart(product, variant, qty, false);
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  const handleUpdateCartQty = (variantCode: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.variantCode === variantCode
            ? { ...item, quantity: Math.min(MAX_ITEM_QTY, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (variantCode: string) => {
    setCart((prev) => prev.filter((item) => item.variantCode !== variantCode));
  };

  const handleOrderComplete = (order: OrderRecord) => {
    setCart([]);
    setAppliedCoupon(null);
    if (order.couponCode === "FIRST150") {
      setLocalFirstUsed(true);
      try {
        localStorage.setItem(FIRST_COUPON_USED_KEY, "true");
      } catch {
        // ignore
      }
    }
    setRecentOrders((prev) => [order, ...prev.filter((o) => o.orderNumber !== order.orderNumber)].slice(0, 15));
    loadProducts();
    refreshAuth();
  };

  const handleSaveCookiePrefs = (next: CookiePrefs) => {
    setCookiePrefs(next);
    try {
      localStorage.setItem(COOKIE_PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast("Cookie設定を保存しました。");
  };

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);

  const renderPage = () => {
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
    if (path.startsWith("/products/")) {
      const productId = path.replace("/products/", "").replace(/\/$/, "");
      return (
        <ProductDetailPage
          productId={productId}
          wishlistIds={wishlistIds}
          isAuthenticated={Boolean(user)}
          overallRank={rankLookup.overall.get(productId)}
          categoryRank={rankLookup.category.get(productId)}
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
          onSavedCheckoutChanged={setSavedCheckout}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
        />
      );
    }
    if (path === "/company") return <CompanyPage onNavigate={navigate} />;
    if (path === "/support") return <SupportPage onNavigate={navigate} />;
    if (path === "/orders") return <OrdersPage recentOrders={recentOrders} onNavigate={navigate} />;
    if (path.startsWith("/legal/")) {
      const rawSlug = path.replace("/legal/", "").replace(/\/$/, "");
      const validSlugs: LegalSlug[] = ["tokushoho", "terms", "privacy", "returns", "shipping"];
      const slug: LegalSlug = validSlugs.includes(rawSlug as LegalSlug)
        ? (rawSlug as LegalSlug)
        : "tokushoho";
      return <LegalPages slug={slug} onNavigate={navigate} />;
    }
    return (
      <StorefrontPage
        products={products}
        loading={loadingProducts}
        acquiredCoupons={acquiredCoupons}
        wishlistIds={wishlistIds}
        firstCouponEligible={firstCouponEligible}
        onAcquireCoupon={handleAcquireCoupon}
        onToggleWishlist={handleToggleWishlist}
        onNavigate={navigate}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
      />
    );
  };

  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Header
        currentPath={path}
        cartCount={cartCount}
        wishlistCount={wishlistIds.length}
        user={user}
        onNavigate={navigate}
        onOpenCart={() => setCartOpen(true)}
        onGoogleLogin={handleGoogleLogin}
        onLogout={handleLogout}
      />

      <main style={{ flex: 1 }}>{renderPage()}</main>

      <Footer
        onNavigate={navigate}
        onOpenCookieSettings={() => setCookieOpen(true)}
        onCouponAcquired={handleAcquireCoupon}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        appliedCoupon={appliedCoupon}
        acquiredCoupons={acquiredCoupons}
        firstCouponEligible={firstCouponEligible}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveCartItem}
        onApplyCoupon={setAppliedCoupon}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutDialog
        open={checkoutOpen}
        items={cart}
        appliedCoupon={appliedCoupon}
        acquiredCoupons={acquiredCoupons}
        firstCouponEligible={firstCouponEligible}
        user={user}
        savedCheckout={savedCheckout}
        onClose={() => setCheckoutOpen(false)}
        onApplyCoupon={setAppliedCoupon}
        onOrderComplete={handleOrderComplete}
        onNavigateLegal={navigate}
      />

      <CookieDialog
        open={cookieOpen}
        prefs={
          cookiePrefs || {
            essential: true,
            analytics: true,
            personalization: true,
            savedAt: "",
          }
        }
        onSave={handleSaveCookiePrefs}
        onClose={() => setCookieOpen(false)}
      />

      {!cookiePrefs && (
        <aside className="cookie-banner no-print" aria-label="Cookie利用のご案内">
          <div style={{ fontWeight: 600, color: "var(--ink-primary)", marginBottom: "0.3rem" }}>
            Cookieの利用について
          </div>
          <div>
            当ストアではカート保持・セキュリティ維持および利便性向上のためCookieを使用しています。詳細は{" "}
            <button
              type="button"
              onClick={() => navigate("/legal/privacy")}
              style={{ background: "none", border: "none", padding: 0, textDecoration: "underline" }}
            >
              プライバシーポリシー
            </button>{" "}
            をご覧ください。
          </div>
          <div className="cookie-banner-actions">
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
              すべて同意
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setCookieOpen(true)}
            >
              詳細設定
            </button>
          </div>
        </aside>
      )}

      {toast && (
        <div className="toast-banner no-print" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
