import { FormEvent, KeyboardEvent, MouseEvent, useEffect, useMemo, useState } from "react";
import { Stars } from "../components/Stars";
import { COMPANY } from "../data/companyAndLegal";
import {
  deleteProductReviewApi,
  fetchProductDetail,
  recordBrowsingHistoryApi,
  submitProductReview,
  toggleReviewHelpfulApi,
  updateProductReviewApi,
} from "../lib/api";
import {
  FREE_SHIPPING_THRESHOLD,
  JAPAN_PREFECTURES,
  computeBalancedPercentages,
  formatJapaneseDate,
  formatYen,
  getEffectiveVariantPrice,
  getEffectiveVariantStock,
  getJstShippingForecast,
  getProductPath,
  getStockDisplay,
} from "../lib/format";
import type { AuthUser, Product, ProductVariant, Review } from "../types";

const HELPFUL_STORAGE_KEY = "monofield_review_helpful_v1";
const RECENT_VIEWS_KEY = "monofield_recent_views_v1";

function loadHelpfulIds(): Set<number> {
  try {
    const raw = localStorage.getItem(HELPFUL_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((n): n is number => typeof n === "number") : []);
  } catch {
    return new Set();
  }
}

function saveHelpfulIds(set: Set<number>): void {
  try {
    localStorage.setItem(HELPFUL_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

function recordLocalRecentView(productId: string): string[] {
  try {
    const raw = localStorage.getItem(RECENT_VIEWS_KEY);
    const prev = raw ? (JSON.parse(raw) as string[]) : [];
    const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
    localStorage.setItem(RECENT_VIEWS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

function loadLocalRecentViews(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_VIEWS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

interface ProductDetailPageProps {
  productId: string;
  allProducts?: Product[];
  wishlistIds: string[];
  user?: AuthUser | null;
  isAuthenticated: boolean;
  allowPersonalization?: boolean;
  firstCouponEligible: boolean;
  overallRank?: number;
  categoryRank?: number;
  onSelectCategory?: (category: string) => void;
  onToggleWishlist: (productId: string) => void;
  onNavigate: (path: string) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
  onReviewAdded: () => void;
}

const REVIEWS_PER_PAGE = 10;

export function ProductDetailPage({
  productId,
  allProducts = [],
  wishlistIds,
  user = null,
  isAuthenticated,
  allowPersonalization = false,
  firstCouponEligible,
  overallRank,
  categoryRank,
  onSelectCategory,
  onToggleWishlist,
  onNavigate,
  onAddToCart,
  onBuyNow,
  onReviewAdded,
}: ProductDetailPageProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [distribution, setDistribution] = useState<Record<number, number>>({ 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 });
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [selectedVariantCode, setSelectedVariantCode] = useState("");
  const [qty, setQty] = useState(1);
  const [estPrefecture, setEstPrefecture] = useState("東京都");
  const [recentViewIds, setRecentViewIds] = useState<string[]>(() => loadLocalRecentViews());

  // Review filtering, sorting, pagination (URL-synced)
  const [starFilter, setStarFilter] = useState<number | null>(() => {
    const s = Number(new URLSearchParams(window.location.search).get("star") || "0");
    return s >= 1 && s <= 5 ? s : null;
  });
  const [reviewSort, setReviewSort] = useState<"newest" | "oldest" | "highest" | "lowest" | "helpful">(() => {
    const rs = new URLSearchParams(window.location.search).get("rsort") || "newest";
    return (["newest", "oldest", "highest", "lowest", "helpful"].includes(rs) ? rs : "newest") as "newest";
  });
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [helpfulClicked, setHelpfulClicked] = useState<Set<number>>(() => loadHelpfulIds());

  // New review form state (NO pre-selected 5★, NO pre-filled region/age!)
  const [writeOpen, setWriteOpen] = useState(false);
  const [authorName, setAuthorName] = useState("");
  const [authorMeta, setAuthorMeta] = useState("");
  const [reviewRating, setReviewRating] = useState<number>(0);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewBody, setReviewBody] = useState("");
  const [reviewConsent, setReviewConsent] = useState(false);
  const [postingReview, setPostingReview] = useState(false);
  const [postError, setPostError] = useState("");
  const [postSuccess, setPostSuccess] = useState("");

  // Own review inline editing
  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");

  const shippingForecast = useMemo(() => getJstShippingForecast(estPrefecture), [estPrefecture]);

  const handleLink = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const loadDetail = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchProductDetail(productId);
      setProduct(data.product);
      setDistribution(data.distribution);
      setReviews(data.reviews);

      const qs = new URLSearchParams(window.location.search);
      const qv = qs.get("v");
      const matchedVariant = data.product.variants.find((v) => v.code === qv) || data.product.variants[0];
      setSelectedVariantCode(matchedVariant?.code || "");

      const qq = Number(qs.get("qty") || "1");
      if (Number.isInteger(qq) && qq >= 1 && qq <= 5) setQty(qq);

      setActiveImageIdx(0);
      if (data.product.slug && window.location.pathname === `/products/${data.product.id}` && data.product.slug !== data.product.id) {
        window.history.replaceState({}, "", `/products/${data.product.slug}${window.location.search}${window.location.hash}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "商品情報の取得に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCurrentPage(1);
    setShowAllReviews(false);
    setActiveImageIdx(0);
    setLightboxOpen(false);
    setCopiedUrl(false);
    loadDetail();
  }, [productId]);

  // Cookie-gated browsing history recording
  useEffect(() => {
    if (!product?.id) return;
    if (allowPersonalization) {
      setRecentViewIds(recordLocalRecentView(product.id));
      if (isAuthenticated) {
        recordBrowsingHistoryApi(product.id);
      }
    }
  }, [isAuthenticated, allowPersonalization, product?.id]);

  // Sync variant / qty / review filter to URL
  useEffect(() => {
    if (!product) return;
    const url = new URL(window.location.href);
    if (selectedVariantCode && product.variants.length > 1) url.searchParams.set("v", selectedVariantCode);
    else url.searchParams.delete("v");
    if (qty > 1) url.searchParams.set("qty", String(qty));
    else url.searchParams.delete("qty");
    if (starFilter) url.searchParams.set("star", String(starFilter));
    else url.searchParams.delete("star");
    if (reviewSort !== "newest") url.searchParams.set("rsort", reviewSort);
    else url.searchParams.delete("rsort");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, [product, selectedVariantCode, qty, starFilter, reviewSort]);

  // Close lightbox or review form on Escape
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lightboxOpen) setLightboxOpen(false);
        else if (writeOpen) setWriteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, writeOpen]);

  useEffect(() => {
    if (!loading && window.location.hash === "#reviews") {
      document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth" });
    }
  }, [loading, productId]);

  const relatedProducts = useMemo(() => {
    if (!product || allProducts.length === 0) return [];
    const sameCat = allProducts
      .filter((p) => p.id !== product.id && p.category === product.category)
      .sort((a, b) => b.salesCount - a.salesCount);
    const sameBrand = allProducts
      .filter((p) => p.id !== product.id && p.category !== product.category && p.brand && p.brand === product.brand)
      .sort((a, b) => b.salesCount - a.salesCount);
    return [...sameCat, ...sameBrand].slice(0, 4);
  }, [product, allProducts]);

  const recentlyViewedProducts = useMemo(() => {
    if (!allowPersonalization || !product || allProducts.length === 0) return [];
    return recentViewIds
      .filter((id) => id !== product.id)
      .map((id) => allProducts.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p))
      .slice(0, 4);
  }, [allowPersonalization, recentViewIds, product, allProducts]);

  const filteredReviews = useMemo(() => {
    const list = starFilter === null ? [...reviews] : reviews.filter((r) => r.rating === starFilter);
    if (reviewSort === "newest") list.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
    else if (reviewSort === "oldest") list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
    else if (reviewSort === "highest") list.sort((a, b) => b.rating - a.rating || b.createdAt.localeCompare(a.createdAt));
    else if (reviewSort === "lowest") list.sort((a, b) => a.rating - b.rating || b.createdAt.localeCompare(a.createdAt));
    else if (reviewSort === "helpful") list.sort((a, b) => b.helpfulCount - a.helpfulCount || b.createdAt.localeCompare(a.createdAt));
    return list;
  }, [reviews, starFilter, reviewSort]);

  const balancedPercentages = useMemo(() => computeBalancedPercentages(distribution), [distribution]);
  const totalPages = Math.max(1, Math.ceil(filteredReviews.length / REVIEWS_PER_PAGE));
  const visibleReviews = showAllReviews
    ? filteredReviews
    : filteredReviews.slice((currentPage - 1) * REVIEWS_PER_PAGE, currentPage * REVIEWS_PER_PAGE);

  const selectedVariant =
    product?.variants.find((v) => v.code === selectedVariantCode) || product?.variants[0];

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const base =
      product.images && product.images.length > 0
        ? product.images
        : [{ url: product.imageUrl, label: "本体正面・外観" }];
    if (selectedVariant?.image && !base.some((img) => img.url === selectedVariant.image)) {
      return [{ url: selectedVariant.image, label: `${selectedVariant.label}` }, ...base];
    }
    return base;
  }, [product, selectedVariant]);

  const activeImage = galleryImages[activeImageIdx] || galleryImages[0];

  const handleGalleryKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (galleryImages.length <= 1) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveImageIdx((prev) => (prev + 1) % galleryImages.length);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveImageIdx((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveImageIdx(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveImageIdx(galleryImages.length - 1);
    }
  };

  // Toggleable helpful vote (never permanently disables button so keyboard focus stays intact!)
  const handleHelpful = async (reviewId: number) => {
    try {
      const res = await toggleReviewHelpfulApi(reviewId);
      setHelpfulClicked((prev) => {
        const next = new Set(prev);
        if (res.voted) next.add(reviewId);
        else next.delete(reviewId);
        saveHelpfulIds(next);
        return next;
      });
      setReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, helpfulCount: res.helpfulCount } : r))
      );
    } catch {
      // keep current state
    }
  };

  const handlePostReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!product || !selectedVariant) return;
    setPostError("");
    setPostSuccess("");
    if (reviewRating < 1 || reviewRating > 5) {
      setPostError("星1〜5の評価を選択してください。");
      return;
    }
    if (!reviewConsent) {
      setPostError("レビュー掲載ガイドラインおよびプライバシーポリシーへの同意チェックが必要です。");
      return;
    }
    setPostingReview(true);
    try {
      const created = await submitProductReview(product.id, {
        authorName,
        authorMeta: authorMeta.trim(),
        variantPurchased: selectedVariant.label,
        rating: reviewRating,
        title: reviewTitle,
        body: reviewBody,
      });
      setReviews((prev) => [created, ...prev]);
      setDistribution((prev) => ({ ...prev, [created.rating]: (prev[created.rating] || 0) + 1 }));
      setProduct((prev) => {
        if (!prev) return prev;
        const nextCount = prev.reviewCount + 1;
        const sum = prev.avgRating * prev.reviewCount + created.rating;
        return { ...prev, reviewCount: nextCount, avgRating: Math.round((sum / nextCount) * 100) / 100 };
      });
      setAuthorName("");
      setAuthorMeta("");
      setReviewRating(0);
      setReviewTitle("");
      setReviewBody("");
      setReviewConsent(false);
      setPostSuccess("レビューを投稿いたしました。貴重なご意見をありがとうございます。");
      setWriteOpen(false);
      onReviewAdded();
    } catch (err) {
      setPostError(err instanceof Error ? err.message : "投稿に失敗しました。");
    } finally {
      setPostingReview(false);
    }
  };

  const handleSaveEditReview = async (reviewId: number) => {
    try {
      const updated = await updateProductReviewApi(reviewId, {
        rating: editRating,
        title: editTitle,
        body: editBody,
      });
      setReviews((prev) => prev.map((r) => (r.id === reviewId ? updated : r)));
      setEditingReviewId(null);
      onReviewAdded();
    } catch (err) {
      setPostError(err instanceof Error ? err.message : "更新に失敗しました。");
    }
  };

  const handleDeleteOwnReview = async (reviewId: number) => {
    if (!window.confirm("このレビューを削除しますか？")) return;
    try {
      await deleteProductReviewApi(reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      onReviewAdded();
    } catch (err) {
      setPostError(err instanceof Error ? err.message : "削除に失敗しました。");
    }
  };

  const handleCopyShareUrl = () => {
    if (!product || !selectedVariant) return;
    const shareUrl = `${window.location.origin}${getProductPath(product)}${
      product.variants.length > 1 ? `?v=${encodeURIComponent(selectedVariant.code)}&qty=${qty}` : ""
    }`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2500);
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: "5rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
        商品詳細とレビューを読み込んでいます...
      </div>
    );
  }

  if (error || !product || !selectedVariant) {
    return (
      <div className="container" style={{ padding: "4rem 0" }}>
        <div className="alert-box error">{error || "商品が見つかりませんでした。"}</div>
        <button type="button" className="btn btn-secondary" style={{ marginTop: "1rem" }} onClick={() => onNavigate("/")}>
          ストアトップへ戻る
        </button>
      </div>
    );
  }

  const effectivePrice = getEffectiveVariantPrice(product, selectedVariant.code);
  const effectiveStock = getEffectiveVariantStock(product, selectedVariant.code);
  const totalRevCount = reviews.length;
  const isWishlisted = wishlistIds.includes(product.id);
  const isSoldOut = effectiveStock <= 0;
  const stockInfo = getStockDisplay(effectiveStock);
  const maxSelectableQty = isSoldOut ? 0 : Math.min(5, effectiveStock);
  const lineSubtotal = effectivePrice * qty;
  const pointsForSelection = Math.floor(lineSubtotal / 50);
  const freeShipShortfall = Math.max(0, FREE_SHIPPING_THRESHOLD - lineSubtotal);
  const canonicalUrl = `${window.location.origin}${getProductPath(product)}`;
  const shareText = `${product.name}（${formatYen(effectivePrice)} 税込）｜Mono FIELD 公式オンラインストア`;
  const categoryUrl = `/?cat=${encodeURIComponent(product.category)}#collection`;

  return (
    <div className="container" style={{ paddingBottom: "5.5rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <a href="/" onClick={(e) => handleLink(e, "/")}>オンラインストア</a>
        <span aria-hidden="true">/</span>
        <a
          href={categoryUrl}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            if (onSelectCategory) onSelectCategory(product.category);
            else onNavigate(categoryUrl);
          }}
        >
          {product.category}
        </a>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 600 }}>
          {product.name}
        </span>
      </nav>

      {/* Main Product Grid (H1 appears cleanly before any H2!) */}
      <div className="pdp-grid">
        <div className="pdp-gallery" onKeyDown={handleGalleryKeyDown}>
          <div
            className="pdp-main-img"
            tabIndex={galleryImages.length > 1 ? 0 : undefined}
            role={galleryImages.length > 1 ? "region" : undefined}
            aria-label={
              galleryImages.length > 1
                ? `${product.name} 画像ギャラリー（全${galleryImages.length}枚・左右矢印キーで切り替え可能）`
                : undefined
            }
          >
            {activeImage && (
              <button
                type="button"
                className="pdp-zoom-trigger"
                onClick={() => setLightboxOpen(true)}
                aria-label={`${product.name}（${activeImage.label}）を拡大表示する`}
              >
                <img
                  src={activeImage.url}
                  alt={`${product.name} — ${activeImage.label}`}
                  style={{ objectFit: "contain" }}
                />
              </button>
            )}
            {isSoldOut && <span className="sold-out-badge">SOLD OUT</span>}
            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  className="pdp-gallery-nav prev"
                  aria-label="前の画像を表示"
                  onClick={() => setActiveImageIdx((prev) => (prev - 1 + galleryImages.length) % galleryImages.length)}
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="pdp-gallery-nav next"
                  aria-label="次の画像を表示"
                  onClick={() => setActiveImageIdx((prev) => (prev + 1) % galleryImages.length)}
                >
                  ›
                </button>
                <span className="pdp-img-badge">
                  {activeImageIdx + 1} / {galleryImages.length}：{activeImage?.label}（クリックで拡大）
                </span>
              </>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="pdp-thumbs" role="group" aria-label="商品画像の切り替え">
              {galleryImages.map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  type="button"
                  className={`pdp-thumb-btn ${idx === activeImageIdx ? "active" : ""}`}
                  aria-pressed={idx === activeImageIdx}
                  onClick={() => setActiveImageIdx(idx)}
                >
                  <img src={img.url} alt="" />
                  <span>{img.label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="pdp-design-quote">
            <div className="pdp-note-heading">BUYER SELECTION NOTE — バイヤー選定理由</div>
            <p>{product.designNote}</p>
          </div>

          {product.included.length > 0 && (
            <div className="pdp-design-quote">
              <div className="pdp-note-heading">IN THE BOX — 同梱内容</div>
              <ul style={{ margin: 0, paddingLeft: "1.2rem", fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
                {product.included.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="pdp-info">
          <div>
            <div className="pdp-meta-line">
              {product.brand && <strong style={{ color: "var(--ink-primary)" }}>{product.brand}</strong>}
              {product.brand && <span>／</span>}
              <span>型番：{selectedVariant.code || product.sku}</span>
              <span>／</span>
              <span>{product.category}</span>
              <span>／</span>
              <span>取扱開始：{formatJapaneseDate(product.releaseDate)}</span>
            </div>
            {((overallRank && overallRank <= 10) || categoryRank === 1) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginTop: "0.55rem" }}>
                {overallRank && overallRank <= 10 && (
                  <a href="/ranking" className="pdp-rank-pill" onClick={(e) => handleLink(e, "/ranking")}>
                    総合売上ランキング {overallRank}位
                  </a>
                )}
                {categoryRank === 1 && (
                  <a href="/ranking" className="pdp-rank-pill category" onClick={(e) => handleLink(e, "/ranking")}>
                    {product.category} 売上1位
                  </a>
                )}
              </div>
            )}
            <h1 className="pdp-title" style={{ marginTop: "0.45rem" }}>{product.name}</h1>
            <p className="mono" style={{ margin: "0.2rem 0 0.7rem", fontSize: "12.5px", color: "var(--ink-muted)" }}>
              {product.englishName}
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.65rem" }}>
              <a href="#reviews" className="rating-inline" style={{ textDecoration: "none" }}>
                <Stars rating={product.avgRating} size={15} />
                <span className="rating-score" style={{ fontSize: "14px" }}>{product.avgRating.toFixed(2)}</span>
                <span className="rating-count" style={{ textDecoration: "underline", textUnderlineOffset: "3px" }}>
                  全 {totalRevCount} 件の購入者レビューを見る
                </span>
              </a>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", alignItems: "center" }}>
                <button
                  type="button"
                  id="pdp-wishlist-btn"
                  className={`pdp-wishlist-btn ${isWishlisted ? "active" : ""}`}
                  aria-pressed={isWishlisted}
                  onClick={() => onToggleWishlist(product.id)}
                >
                  <span aria-hidden="true">{isWishlisted ? "♥" : "♡"}</span>
                  <span>{isWishlisted ? "欲しいもの登録済" : "欲しいもの"}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleCopyShareUrl}
                  style={{ fontSize: "11.5px", padding: "0.35rem 0.6rem" }}
                >
                  {copiedUrl ? "URLコピー済 ✓" : "URL共有"}
                </button>
                <span className="visually-hidden" role="status" aria-live="polite">
                  {copiedUrl ? "商品URLをクリップボードにコピーしました。" : ""}
                </span>
                <a
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: "11.5px", padding: "0.35rem 0.6rem", textDecoration: "none" }}
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(canonicalUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  X共有
                </a>
                <a
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: "11.5px", padding: "0.35rem 0.6rem", textDecoration: "none" }}
                  href={`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(canonicalUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  LINE
                </a>
              </div>
            </div>
          </div>

          <div className="pdp-price-block" style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.6rem", flexWrap: "wrap" }}>
              <span className="pdp-price">{formatYen(effectivePrice)}</span>
              <span style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>税込</span>
              {selectedVariant.unitPriceNote && (
                <span style={{ fontSize: "12px", color: "var(--ink-secondary)" }}>（{selectedVariant.unitPriceNote}）</span>
              )}
            </div>
            <span className="points-chip">
              +{pointsForSelection.toLocaleString("ja-JP")} pt 付与（50円=1pt）
            </span>
          </div>

          {/* Prefecture-aware Delivery Date Estimator */}
          <div className="pdp-shipping-forecast">
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem", alignItems: "center" }}>
              <strong style={{ color: isSoldOut ? "#b12704" : "var(--accent-moss)", fontSize: "13.5px" }}>
                {isSoldOut ? "現在在庫切れ（次回入荷調整中）" : `最短お届け目安：${shippingForecast.arrivalRangeLabel}`}
              </strong>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "12px" }}>
                <span>お届け先：</span>
                <select
                  value={estPrefecture}
                  onChange={(e) => setEstPrefecture(e.target.value)}
                  style={{ fontSize: "12px", padding: "0.2rem 0.4rem", border: "1px solid var(--border-strong)", background: "#fff" }}
                >
                  {JAPAN_PREFECTURES.map((pref) => (
                    <option key={pref} value={pref}>{pref}</option>
                  ))}
                </select>
              </label>
            </div>
            {!isSoldOut && (
              <p style={{ margin: "0.35rem 0 0", fontSize: "12px", color: "var(--ink-secondary)", lineHeight: 1.65 }}>
                {shippingForecast.shipHeadline} ／ {shippingForecast.shipDetail}
                <br />
                {freeShipShortfall === 0 ? (
                  <strong style={{ color: "var(--accent-moss)" }}>このご注文は全国送料無料（沖縄・離島含む）対象です。</strong>
                ) : (
                  <>
                    あと <strong className="mono">{formatYen(freeShipShortfall)}</strong> で全国送料無料（{estPrefecture}向け送料：{shippingForecast.isRemoteIsland ? "¥1,320" : "¥660"}）
                  </>
                )}
              </p>
            )}
          </div>

          <p style={{ margin: 0, fontSize: "14px", color: "var(--ink-secondary)", lineHeight: 1.9 }}>
            {product.description}
          </p>

          {/* Variant Selector (role="radiogroup" with per-variant price & stock) */}
          <div className="pdp-variant-group">
            <div style={{ fontSize: "13px", fontWeight: 700, marginBottom: "0.45rem" }}>
              仕様・カラー：<span style={{ fontWeight: 500 }}>{selectedVariant.label}</span>
              <span
                className="mono"
                style={{
                  marginLeft: "0.65rem",
                  fontSize: "12px",
                  color: stockInfo.tone === "out" || stockInfo.tone === "critical" ? "#b12704" : "var(--accent-moss)",
                  fontWeight: 700,
                }}
              >
                {stockInfo.label}
              </span>
            </div>
            {selectedVariant.specNote && (
              <p style={{ margin: "0 0 0.5rem", fontSize: "12px", color: "var(--ink-secondary)" }}>
                仕様補足：{selectedVariant.specNote}
              </p>
            )}
            {product.variants.length > 1 ? (
              <div className="variant-options" role="radiogroup" aria-label="バリエーション選択">
                {product.variants.map((v) => {
                  const vPrice = getEffectiveVariantPrice(product, v.code);
                  const vStock = getEffectiveVariantStock(product, v.code);
                  const active = v.code === selectedVariant.code;
                  return (
                    <button
                      key={v.code}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`variant-btn ${active ? "selected" : ""}`}
                      onClick={() => {
                        setSelectedVariantCode(v.code);
                        setQty((q) => Math.min(q, Math.max(1, Math.min(5, vStock))));
                      }}
                    >
                      <span className="swatch-dot" style={{ backgroundColor: v.hex }} />
                      <span>
                        {v.label}
                        {vPrice !== product.price && <small className="mono"> ({formatYen(vPrice)})</small>}
                        {vStock <= 0 && <small> [売切]</small>}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="single-variant-pill">
                <span className="swatch-dot" style={{ backgroundColor: selectedVariant.hex }} />
                <span>標準単一仕様：{selectedVariant.label}（型番 {selectedVariant.code}）</span>
              </div>
            )}
          </div>

          {/* Quantity Stepper & CTAs */}
          <div className="qty-purchase-row">
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.85rem" }}>
              <label htmlFor="pdp-qty-select" style={{ fontSize: "12.5px", fontWeight: 700 }}>
                購入数量（1〜{Math.max(1, maxSelectableQty)}個）
              </label>
              <select
                id="pdp-qty-select"
                className="toolbar-select mono"
                disabled={isSoldOut}
                value={Math.min(qty, Math.max(1, maxSelectableQty))}
                onChange={(e) => setQty(Number(e.target.value))}
                style={{ minWidth: "92px" }}
              >
                {Array.from({ length: Math.max(1, maxSelectableQty) }, (_, idx) => idx + 1).map((n) => (
                  <option key={n} value={n}>{n} 個</option>
                ))}
              </select>
              <span className="mono" style={{ fontSize: "13.5px", fontWeight: 700, color: "var(--ink-primary)" }}>
                小計 {formatYen(lineSubtotal)}
              </span>
            </div>

            <div className="pdp-cta-stack">
              <button
                type="button"
                id="pdp-add-cart-btn"
                className="btn btn-secondary"
                disabled={isSoldOut}
                onClick={() => onAddToCart(product, selectedVariant, qty, false)}
              >
                {isSoldOut ? "在庫切れ" : "カートに追加"}
              </button>
              <button
                type="button"
                id="pdp-buy-now-btn"
                className="btn btn-primary"
                disabled={isSoldOut}
                onClick={() => onBuyNow(product, selectedVariant, qty)}
              >
                今すぐ購入
              </button>
            </div>
          </div>

          <div className="pdp-benefits">
            <div>
              <strong>配送料・出荷：</strong>割引後税込3,000円以上で沖縄・離島含め全国送料無料 ／ 営業日14:00まで当日出荷（発送前キャンセルも営業日14:00まで）
            </div>
            <div>
              <strong>お支払い方法：</strong>クレジットカード（VISA/MC/JCB/AMEX/Diners）・PayPay・銀行振込（三菱UFJ銀行 渋谷明治通支店）・コンビニ支払い
            </div>
            <div>
              <strong>クーポン＆ポイント：</strong>50円=1pt付与（100ptから1pt単位で利用可） ／{" "}
              {firstCouponEligible ? "初回限定150円OFF・" : ""}
              税込6,000円以上で1,000円OFF対応
            </div>
          </div>

          {/* Semantic Specifications Table */}
          <div>
            <h2 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 0.7rem" }}>製品仕様・品質表示</h2>
            <div className="table-wrapper" tabIndex={0} role="region" aria-label={`${product.name} 製品仕様`}>
              <table className="data-table">
                <caption className="visually-hidden">{product.name} の製品仕様・法令適合情報</caption>
                <tbody>
                  {product.specs.map((spec) => (
                    <tr key={spec.label}>
                      <th scope="row">{spec.label}</th>
                      <td>{spec.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Care, Warranty & Product Q&A */}
          <div className="accordion" aria-label="お手入れ・配送・保証・Q&A">
            <details>
              <summary>ご使用上・お手入れ・廃棄上の注意</summary>
              <div className="accordion-body">
                <ul>
                  {product.care.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </details>
            <details>
              <summary>配送・送料・返品および1年間国内店舗保証</summary>
              <div className="accordion-body">
                <p style={{ margin: "0 0 0.5rem" }}>
                  ヤマト運輸宅急便（割引後税込¥3,000以上で沖縄・離島含め全国送料無料／¥3,000未満は本州等¥660、沖縄県・離島¥1,320）。営業日14:00まで当日出荷・発送前キャンセル受付。
                </p>
                <p style={{ margin: 0 }}>
                  初期不良は到着日含む14日以内（当社着払い交換・全額返金）、お客様都合は未開封・到着日含む30日以内（元払い／衛生消耗品除く）。電気機器・オーディオ・電源・PC周辺機器・計測機器は到着日起算1年間の国内店舗保証付きです（窓口：<span className="mono">{COMPANY.contact.supportPhone}</span>）。
                </p>
              </div>
            </details>
            <details>
              <summary>この製品についてよくあるご質問（Q&amp;A・社外掲示板へ質問）</summary>
              <div className="accordion-body">
                <p style={{ margin: "0 0 0.5rem", fontSize: "13px" }}>
                  <strong>Q. 適格請求書（インボイス）対応の領収書は発行できますか？</strong>
                  <br />
                  A. はい。お支払い完了後にマイページまたは「ご注文照会」から登録番号（<span className="mono">{COMPANY.invoiceNumber}</span>）入りの領収書を宛名編集のうえ印刷いただけます。
                </p>
                <p style={{ margin: "0 0 0.65rem", fontSize: "13px" }}>
                  <strong>Q. 法人・学校などで6点以上まとめ買いしたい場合は？</strong>
                  <br />
                  A. 法人専用窓口（<span className="mono">{COMPANY.contact.corporatePhone}</span> / {COMPANY.contact.corporateEmail}）にて見積書・請求書払いをご案内します。
                </p>
                <a
                  href={`/compliance/board?q=${encodeURIComponent(product.sku)}`}
                  className="btn btn-secondary btn-sm"
                  onClick={(e) => handleLink(e, `/compliance/board?q=${encodeURIComponent(product.sku)}`)}
                >
                  社外掲示板でこの商品の仕様相談を見る・投稿する &rsaquo;
                </a>
              </div>
            </details>
          </div>
        </div>
      </div>

      {/* Feature Highlights */}
      {product.features.length > 0 && (
        <section className="pdp-features-section" aria-labelledby="pdp-features-heading">
          <div className="eyebrow">PRODUCT HIGHLIGHTS</div>
          <h2 id="pdp-features-heading" className="section-title">主な特長・選定ポイント</h2>
          <div className="pdp-features-grid">
            {product.features.map((feat, idx) => (
              <div key={feat.title} className="pdp-feature-card">
                <span className="pdp-feature-num">POINT 0{idx + 1}</span>
                <h3>{feat.title}</h3>
                <p>{feat.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ALL CUSTOMER REVIEWS */}
      <section id="reviews" className="reviews-section" aria-labelledby="reviews-heading">
        <div className="section-header" style={{ marginBottom: "1.5rem" }}>
          <div>
            <div className="eyebrow">VERIFIED CUSTOMER REVIEWS</div>
            <h2 id="reviews-heading" className="section-title">購入者レビュー（全 {totalRevCount} 件）</h2>
            <p className="section-subtitle">
              {formatJapaneseDate(product.releaseDate)} の取扱開始以降に寄せられた評価を全件掲載しています。
            </p>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-expanded={writeOpen}
            aria-controls="pdp-review-form"
            onClick={() => setWriteOpen((prev) => !prev)}
          >
            {writeOpen ? "投稿フォームを閉じる" : "この商品のレビューを投稿する"}
          </button>
        </div>

        {postSuccess && <div className="alert-box success" role="status" style={{ marginBottom: "1.25rem" }}>{postSuccess}</div>}

        {writeOpen && (
          <form id="pdp-review-form" onSubmit={handlePostReview} className="checkout-card" style={{ marginBottom: "1.75rem" }} noValidate>
            <h3>レビューを投稿する（{product.name}）</h3>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="rev-author">ニックネーム <span className="req-badge">必須</span></label>
                <span id="rev-author-hint" className="field-hint">公開される表示名（イニシャル可・32文字以内）</span>
                <input
                  id="rev-author"
                  type="text"
                  required
                  maxLength={32}
                  placeholder="例：K.T."
                  aria-describedby="rev-author-hint"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="rev-meta">居住地域・年代（任意）</label>
                <span id="rev-meta-hint" className="field-hint">未入力でも投稿可能（例：大阪府・40代）</span>
                <input
                  id="rev-meta"
                  type="text"
                  maxLength={32}
                  placeholder="任意入力"
                  aria-describedby="rev-meta-hint"
                  value={authorMeta}
                  onChange={(e) => setAuthorMeta(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="rev-rating">総合評価（星1〜5） <span className="req-badge">必須</span></label>
                <select
                  id="rev-rating"
                  required
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                >
                  <option value={0}>評価を選択してください</option>
                  <option value={5}>★★★★★（5：非常に満足）</option>
                  <option value={4}>★★★★☆（4：満足）</option>
                  <option value={3}>★★★☆☆（3：普通・長所短所あり）</option>
                  <option value={2}>★★☆☆☆（2：やや不満）</option>
                  <option value={1}>★☆☆☆☆（1：不満）</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="rev-title">レビュータイトル <span className="req-badge">必須</span></label>
                <input
                  id="rev-title"
                  type="text"
                  required
                  maxLength={80}
                  placeholder="使い心地や気になった点を一言で"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                />
              </div>

              <div className="field field-full">
                <label htmlFor="rev-body">レビュー本文 <span className="req-badge">必須</span></label>
                <span className="field-hint">URL・メールアドレス・電話番号等の個人情報は記載しないでください（{reviewBody.length}/1000文字）</span>
                <textarea
                  id="rev-body"
                  required
                  maxLength={1000}
                  placeholder="良かった点・改善してほしい点など率直なご感想をご記入ください。"
                  value={reviewBody}
                  onChange={(e) => setReviewBody(e.target.value)}
                />
              </div>

              <div className="field field-full">
                <label style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", fontSize: "12.5px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={reviewConsent}
                    onChange={(e) => setReviewConsent(e.target.checked)}
                    style={{ width: "auto", marginTop: "0.2rem" }}
                  />
                  <span>
                    投稿内容が公開されること、および{" "}
                    <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" style={{ color: "var(--ec-link)", textDecoration: "underline" }}>
                      プライバシーポリシー
                    </a>{" "}
                    に同意のうえ投稿します。
                  </span>
                </label>
              </div>
            </div>

            {postError && <div className="alert-box error" role="alert" style={{ marginTop: "0.85rem" }}>{postError}</div>}

            <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end", gap: "0.65rem" }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWriteOpen(false)}>キャンセル</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={postingReview}>
                {postingReview ? "送信中..." : "レビューを投稿する"}
              </button>
            </div>
          </form>
        )}

        {/* Rating Summary & Balanced 100% Histogram */}
        <div className="reviews-overview">
          <div className="reviews-score-box">
            <span className="eyebrow">AVERAGE RATING</span>
            <div className="reviews-big-score">{product.avgRating.toFixed(2)}</div>
            <div style={{ margin: "0.3rem 0" }}><Stars rating={product.avgRating} size={17} /></div>
            <span style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>全 {totalRevCount} 件のレビュー集計</span>
          </div>

          <div className="reviews-bars" role="group" aria-label="星数別レビュー内訳（クリックで絞り込み）">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = distribution[star] || 0;
              const pct = balancedPercentages[star] ?? 0;
              const isActive = starFilter === star;
              return (
                <button
                  key={star}
                  type="button"
                  className={`review-bar-row ${isActive ? "active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => {
                    setStarFilter((prev) => (prev === star ? null : star));
                    setCurrentPage(1);
                  }}
                >
                  <span className="mono" style={{ fontWeight: isActive ? 700 : 500 }}>★ {star}</span>
                  <span className="review-bar-track">
                    <span className="review-bar-fill" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="mono" style={{ textAlign: "right", color: "var(--ink-secondary)" }}>
                    {count}件 ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Review Controls */}
        <div className="review-controls">
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
            {starFilter !== null ? (
              <>
                <span className="ec-badge ok">★{starFilter} で絞り込み中（{filteredReviews.length}件）</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setStarFilter(null); setCurrentPage(1); }}>
                  絞り込み解除（全 {totalRevCount} 件）
                </button>
              </>
            ) : (
              <span style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                星数バーをクリックすると評価別に絞り込めます（全 {totalRevCount} 件）
              </span>
            )}
          </div>

          <div className="toolbar-controls">
            <label htmlFor="review-sort-select" className="visually-hidden">レビュー並び替え</label>
            <select
              id="review-sort-select"
              className="toolbar-select"
              value={reviewSort}
              disabled={filteredReviews.length === 0}
              onChange={(e) => {
                setReviewSort(e.target.value as typeof reviewSort);
                setCurrentPage(1);
              }}
            >
              <option value="newest">投稿日が新しい順</option>
              <option value="oldest">投稿日が古い順</option>
              <option value="highest">評価が高い順</option>
              <option value="lowest">評価が低い順</option>
              <option value="helpful">参考になった順</option>
            </select>

            {filteredReviews.length > REVIEWS_PER_PAGE && (
              <button
                type="button"
                id="toggle-all-reviews-btn"
                className={`btn btn-sm ${showAllReviews ? "btn-primary" : "btn-secondary"}`}
                onClick={() => {
                  setShowAllReviews((prev) => !prev);
                  setCurrentPage(1);
                }}
              >
                {showAllReviews ? `ページ表示に戻す（${REVIEWS_PER_PAGE}件ずつ）` : `全 ${filteredReviews.length} 件を一括表示`}
              </button>
            )}
          </div>
        </div>

        {filteredReviews.length === 0 ? (
          <div className="checkout-card" style={{ textAlign: "center", color: "var(--ink-secondary)", padding: "2rem 1rem" }}>
            <p style={{ margin: "0 0 0.85rem" }}>
              {starFilter !== null ? `★${starFilter} のレビューはまだありません。` : "レビューはまだ投稿されていません。"}
            </p>
            {starFilter !== null && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setStarFilter(null); setCurrentPage(1); }}>
                すべての評価を表示する（全 {totalRevCount} 件）
              </button>
            )}
          </div>
        ) : (
          <div className="review-list">
            {visibleReviews.map((review) => {
              const hasVoted = helpfulClicked.has(review.id);
              const isOwner = Boolean(user && review.userId && review.userId === user.id);
              const isEditing = editingReviewId === review.id;
              return (
                <article key={review.id} className="review-card">
                  <div className="review-card-top">
                    <div className="review-author-line">
                      <Stars rating={review.rating} size={14} />
                      <span className="review-author-name">{review.authorName}</span>
                      {review.authorMeta && <span>（{review.authorMeta}）</span>}
                      {review.verifiedPurchase && <span className="verified-badge">公式ストア購入確認済</span>}
                    </div>
                    <time className="review-date" dateTime={review.createdAt}>
                      投稿日：{formatJapaneseDate(review.createdAt)}
                      {review.updatedAt ? "（編集済）" : ""}
                    </time>
                  </div>

                  {isEditing ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", margin: "0.6rem 0" }}>
                      <select value={editRating} onChange={(e) => setEditRating(Number(e.target.value))}>
                        {[5, 4, 3, 2, 1].map((s) => <option key={s} value={s}>★{s}</option>)}
                      </select>
                      <input type="text" value={editTitle} maxLength={80} onChange={(e) => setEditTitle(e.target.value)} />
                      <textarea rows={3} value={editBody} maxLength={1000} onChange={(e) => setEditBody(e.target.value)} />
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => handleSaveEditReview(review.id)}>保存</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingReviewId(null)}>キャンセル</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <h3 className="review-title">{review.title}</h3>
                      <p className="review-body">{review.body}</p>
                    </>
                  )}

                  <div className="review-card-footer">
                    <span>購入仕様：{review.variantPurchased}</span>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                      {isOwner && !isEditing && (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setEditingReviewId(review.id);
                              setEditRating(review.rating);
                              setEditTitle(review.title);
                              setEditBody(review.body);
                            }}
                          >
                            編集
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDeleteOwnReview(review.id)}>
                            削除
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className={`helpful-btn ${hasVoted ? "voted" : ""}`}
                        aria-pressed={hasVoted}
                        onClick={() => handleHelpful(review.id)}
                      >
                        {hasVoted ? "参考になった（投票済・クリックで取消）" : "参考になった"}（<span className="mono">{review.helpfulCount}</span>）
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!showAllReviews && filteredReviews.length > REVIEWS_PER_PAGE && totalPages > 1 && (
          <nav className="pagination-bar" aria-label="レビューページ移動">
            <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
              全 {filteredReviews.length} 件中 {(currentPage - 1) * REVIEWS_PER_PAGE + 1}〜{Math.min(currentPage * REVIEWS_PER_PAGE, filteredReviews.length)} 件を表示
            </span>
            <div className="page-numbers">
              <button type="button" className="page-btn" disabled={currentPage === 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>前へ</button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => (
                <button key={pg} type="button" className="page-btn" aria-current={pg === currentPage ? "page" : undefined} onClick={() => setCurrentPage(pg)}>
                  {pg}
                </button>
              ))}
              <button type="button" className="page-btn" disabled={currentPage === totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>次へ</button>
            </div>
          </nav>
        )}
      </section>

      {/* Related Products with Quick Add */}
      {relatedProducts.length > 0 && (
        <section className="ec-panel" style={{ marginTop: "2.25rem" }} aria-labelledby="related-products-heading">
          <div className="section-header" style={{ marginBottom: "1rem" }}>
            <div>
              <div className="eyebrow">RELATED ITEMS</div>
              <h2 id="related-products-heading" style={{ margin: "0.2rem 0 0", fontSize: "17px", fontWeight: 700 }}>
                関連商品・よく一緒に見られているアイテム
              </h2>
            </div>
            <a
              href={categoryUrl}
              className="link-btn"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                if (onSelectCategory) onSelectCategory(product.category);
                else onNavigate(categoryUrl);
              }}
            >
              {product.category}をすべて見る &rsaquo;
            </a>
          </div>
          <div className="ec-product-grid">
            {relatedProducts.map((rel) => {
              const relPath = getProductPath(rel);
              const relSoldOut = rel.stock <= 0;
              return (
                <article key={rel.id} className="ec-product-card">
                  <div className="ec-product-media">
                    <a href={relPath} className="ec-product-media-link" aria-label={`${rel.name} の商品詳細を見る`} onClick={(e) => handleLink(e, relPath)}>
                      <img src={rel.imageUrl} alt="" width={220} height={220} loading="lazy" decoding="async" />
                    </a>
                    {relSoldOut && <span className="sold-out-badge">SOLD OUT</span>}
                  </div>
                  <div className="ec-product-body">
                    <div className="ec-product-meta-row">
                      <span className="ec-brand-tag">{rel.brand || rel.category}</span>
                      <span className="mono">{rel.sku}</span>
                    </div>
                    <h3 className="ec-product-title">
                      <a href={relPath} onClick={(e) => handleLink(e, relPath)}>{rel.name}</a>
                    </h3>
                    <div className="rating-inline">
                      <Stars rating={rel.avgRating} size={13} />
                      <span className="rating-score">{rel.avgRating.toFixed(2)}</span>
                      <span className="rating-count">({rel.reviewCount}件)</span>
                    </div>
                    <div className="ec-price-block">
                      <span className="ec-price-val mono">{formatYen(rel.price)}</span>
                      <span className="ec-price-tax">税込</span>
                    </div>
                    <div className="ec-card-actions" style={{ marginTop: "0.5rem" }}>
                      <button
                        type="button"
                        className="btn btn-cart btn-sm"
                        disabled={relSoldOut}
                        onClick={() => onAddToCart(rel, rel.variants[0], 1, false)}
                      >
                        {relSoldOut ? "在庫切れ" : "カートに追加"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Recently Viewed (Cookie personalization opt-in only) */}
      {recentlyViewedProducts.length > 0 && (
        <section className="ec-panel" style={{ marginTop: "1.5rem" }} aria-labelledby="recent-viewed-heading">
          <h2 id="recent-viewed-heading" style={{ margin: "0 0 0.85rem", fontSize: "15.5px", fontWeight: 700 }}>
            最近チェックした商品
          </h2>
          <div className="ec-product-grid">
            {recentlyViewedProducts.map((rv) => {
              const rvPath = getProductPath(rv);
              return (
                <article key={rv.id} className="ec-product-card">
                  <div className="ec-product-media">
                    <a href={rvPath} className="ec-product-media-link" aria-label={`${rv.name} の商品詳細を見る`} onClick={(e) => handleLink(e, rvPath)}>
                      <img src={rv.imageUrl} alt="" width={180} height={180} loading="lazy" decoding="async" />
                    </a>
                  </div>
                  <div className="ec-product-body">
                    <h3 className="ec-product-title">
                      <a href={rvPath} onClick={(e) => handleLink(e, rvPath)}>{rv.name}</a>
                    </h3>
                    <div className="ec-price-block">
                      <span className="ec-price-val mono">{formatYen(rv.price)}</span>
                      <span className="ec-price-tax">税込</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Lightbox Image Zoom Modal */}
      {lightboxOpen && activeImage && (
        <div
          className="pdp-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} 拡大画像`}
          onClick={() => setLightboxOpen(false)}
        >
          <div className="pdp-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="dialog-close-btn" onClick={() => setLightboxOpen(false)} aria-label="拡大画像を閉じる">
              ×
            </button>
            <img src={activeImage.url} alt={`${product.name} — ${activeImage.label}`} />
            <div style={{ textAlign: "center", marginTop: "0.5rem", fontSize: "13px", color: "#fff" }}>
              {product.name}（{activeImage.label}）
            </div>
          </div>
        </div>
      )}

      {/* Sticky Quick-Buy Bottom Bar */}
      <div className="pdp-sticky-bar no-print" role="region" aria-label="購入クイックバー">
        <div className="container pdp-sticky-inner">
          <div className="pdp-sticky-info">
            <strong>{product.name}</strong>
            <span className="mono">
              {selectedVariant.label} ／ {formatYen(effectivePrice)} 税込（×{qty}＝{formatYen(lineSubtotal)}）
            </span>
          </div>
          <div className="pdp-sticky-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isSoldOut}
              onClick={() => onAddToCart(product, selectedVariant, qty, false)}
            >
              {isSoldOut ? "在庫切れ" : "カートに追加"}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isSoldOut}
              onClick={() => onBuyNow(product, selectedVariant, qty)}
            >
              今すぐ購入
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
