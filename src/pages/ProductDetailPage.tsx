import { FormEvent, useEffect, useMemo, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import {
  fetchProductDetail,
  markReviewHelpful,
  recordBrowsingHistoryApi,
  submitProductReview,
} from "../lib/api";
import {
  formatJapaneseDate,
  formatYen,
  getJstShippingForecast,
  getProductPath,
} from "../lib/format";
import type { Product, ProductVariant, Review } from "../types";
import { Stars } from "../components/Stars";

interface ProductDetailPageProps {
  productId: string;
  allProducts?: Product[];
  wishlistIds: string[];
  isAuthenticated: boolean;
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
  isAuthenticated,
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
  const [selectedVariantCode, setSelectedVariantCode] = useState("");
  const [qty, setQty] = useState(1);

  // Review filtering, sorting, pagination & show-all mode
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [reviewSort, setReviewSort] = useState<"newest" | "oldest" | "highest" | "lowest" | "helpful">("newest");
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [helpfulClicked, setHelpfulClicked] = useState<Set<number>>(new Set());

  // New review form state
  const [writeOpen, setWriteOpen] = useState(false);
  const [authorName, setAuthorName] = useState("");
  const [authorMeta, setAuthorMeta] = useState("東京都・30代");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewBody, setReviewBody] = useState("");
  const [postingReview, setPostingReview] = useState(false);
  const [postError, setPostError] = useState("");
  const [postSuccess, setPostSuccess] = useState("");

  const shippingForecast = useMemo(() => getJstShippingForecast(), []);

  const loadDetail = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchProductDetail(productId);
      setProduct(data.product);
      setDistribution(data.distribution);
      setReviews(data.reviews);
      setSelectedVariantCode(data.product.variants[0]?.code || "");
      setActiveImageIdx(0);
      // Canonically rewrite legacy /products/pXX-... URL to clean model slug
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
    setStarFilter(null);
    setCurrentPage(1);
    setShowAllReviews(false);
    setQty(1);
    setActiveImageIdx(0);
    setCopiedUrl(false);
    loadDetail();
  }, [productId]);

  useEffect(() => {
    if (isAuthenticated && product?.id) {
      recordBrowsingHistoryApi(product.id);
    }
  }, [isAuthenticated, product?.id]);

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
    const merged = [...sameCat, ...sameBrand];
    if (merged.length < 4) {
      for (const p of allProducts) {
        if (p.id !== product.id && !merged.some((m) => m.id === p.id)) merged.push(p);
        if (merged.length >= 4) break;
      }
    }
    return merged.slice(0, 4);
  }, [product, allProducts]);

  const filteredReviews = useMemo(() => {
    let list = starFilter === null ? [...reviews] : reviews.filter((r) => r.rating === starFilter);
    if (reviewSort === "newest") {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
    } else if (reviewSort === "oldest") {
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
    } else if (reviewSort === "highest") {
      list.sort((a, b) => b.rating - a.rating || b.createdAt.localeCompare(a.createdAt));
    } else if (reviewSort === "lowest") {
      list.sort((a, b) => a.rating - b.rating || b.createdAt.localeCompare(a.createdAt));
    } else if (reviewSort === "helpful") {
      list.sort((a, b) => b.helpfulCount - a.helpfulCount || b.createdAt.localeCompare(a.createdAt));
    }
    return list;
  }, [reviews, starFilter, reviewSort]);

  const totalPages = Math.max(1, Math.ceil(filteredReviews.length / REVIEWS_PER_PAGE));
  const visibleReviews = showAllReviews
    ? filteredReviews
    : filteredReviews.slice((currentPage - 1) * REVIEWS_PER_PAGE, currentPage * REVIEWS_PER_PAGE);

  const selectedVariant =
    product?.variants.find((v) => v.code === selectedVariantCode) || product?.variants[0];

  const galleryImages = useMemo(() => {
    if (!product) return [];
    if (product.images && product.images.length > 0) return product.images;
    return [{ url: product.imageUrl, label: "メイン" }];
  }, [product]);

  const activeImage = galleryImages[activeImageIdx] || galleryImages[0];

  const handleHelpful = async (reviewId: number) => {
    if (helpfulClicked.has(reviewId)) return;
    try {
      const nextCount = await markReviewHelpful(reviewId);
      setHelpfulClicked((prev) => new Set(prev).add(reviewId));
      setReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, helpfulCount: nextCount } : r))
      );
    } catch {
      // ignore transient error
    }
  };

  const handlePostReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!product || !selectedVariant) return;
    setPostError("");
    setPostSuccess("");
    setPostingReview(true);
    try {
      const created = await submitProductReview(product.id, {
        authorName,
        authorMeta,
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
      setReviewTitle("");
      setReviewBody("");
      setPostSuccess("レビューを投稿いたしました。貴重なご意見をありがとうございます。");
      setWriteOpen(false);
      onReviewAdded();
    } catch (err) {
      setPostError(err instanceof Error ? err.message : "投稿に失敗しました。");
    } finally {
      setPostingReview(false);
    }
  };

  const handleCopyShareUrl = () => {
    if (!product) return;
    const canonical = `${window.location.origin}${getProductPath(product)}`;
    navigator.clipboard?.writeText(canonical).catch(() => {});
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

  const totalRevCount = reviews.length;
  const isWishlisted = wishlistIds.includes(product.id);
  const isSoldOut = product.stock <= 0;
  const showExactStock = !isSoldOut && product.stock < 100;
  const isLowStock = !isSoldOut && product.stock <= 10;
  const maxSelectableQty = isSoldOut ? 0 : Math.min(5, product.stock);
  const pointsForSelection = Math.floor((product.price * qty) / 50);
  const canonicalUrl = `${window.location.origin}${getProductPath(product)}`;
  const shareText = `${product.name}（${formatYen(product.price)} 税込）｜Mono FIELD 公式オンラインストア`;

  return (
    <div className="container" style={{ paddingBottom: "4rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>
          オンラインストア
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => {
            if (onSelectCategory) onSelectCategory(product.category);
            else onNavigate("/#collection");
          }}
        >
          {product.category}
        </button>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
          {product.name}
        </span>
      </nav>

      {/* Main Product Grid */}
      <div className="pdp-grid">
        <div className="pdp-gallery">
          <div className="pdp-main-img">
            {activeImage && (
              <img src={activeImage.url} alt={`${product.name}（${activeImage.label}）`} />
            )}
            {isSoldOut && <span className="sold-out-badge">SOLD OUT</span>}
            {galleryImages.length > 1 && (
              <span className="pdp-img-badge">
                {activeImageIdx + 1} / {galleryImages.length}：{activeImage?.label}
              </span>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="pdp-thumbs" role="group" aria-label="商品画像の切り替え">
              {galleryImages.map((img, idx) => (
                <button
                  key={img.url}
                  type="button"
                  className={`pdp-thumb-btn ${idx === activeImageIdx ? "active" : ""}`}
                  aria-pressed={idx === activeImageIdx}
                  onClick={() => setActiveImageIdx(idx)}
                >
                  <img src={img.url} alt={`${product.name} ${img.label}`} />
                  <span>{img.label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="pdp-design-quote">
            <h2>BUYER SELECTION NOTE — バイヤー選定理由</h2>
            <p>{product.designNote}</p>
          </div>

          {product.included.length > 0 && (
            <div className="pdp-design-quote">
              <h2>IN THE BOX — 同梱内容</h2>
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
              <span>型番：{product.sku}</span>
              <span>／</span>
              <span>{product.category}</span>
              <span>／</span>
              <span>取扱開始：{formatJapaneseDate(product.releaseDate)}</span>
            </div>
            {((overallRank && overallRank <= 10) || categoryRank === 1) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginTop: "0.55rem" }}>
                {overallRank && overallRank <= 10 && (
                  <button
                    type="button"
                    className="pdp-rank-pill"
                    onClick={() => onNavigate("/ranking")}
                  >
                    総合売上ランキング {overallRank}位
                  </button>
                )}
                {categoryRank === 1 && (
                  <button
                    type="button"
                    className="pdp-rank-pill category"
                    onClick={() => onNavigate("/ranking")}
                  >
                    {product.category} 売上1位
                  </button>
                )}
              </div>
            )}
            <h1 className="pdp-title" style={{ marginTop: "0.45rem" }}>
              {product.name}
            </h1>
            <p className="mono" style={{ margin: "0.2rem 0 0.7rem", fontSize: "12.5px", color: "var(--ink-muted)" }}>
              {product.englishName}
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.65rem" }}>
              <a href="#reviews" className="rating-inline" style={{ textDecoration: "none" }}>
                <Stars rating={product.avgRating} size={15} />
                <span className="rating-score" style={{ fontSize: "14px" }}>
                  {product.avgRating.toFixed(2)}
                </span>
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
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyShareUrl} style={{ fontSize: "11.5px", padding: "0.35rem 0.6rem" }}>
                  {copiedUrl ? "URLコピー済 ✓" : "URL共有"}
                </button>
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
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.6rem" }}>
              <span className="pdp-price">{formatYen(product.price)}</span>
              <span style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>税込</span>
            </div>
            <span className="points-chip">
              +{pointsForSelection.toLocaleString("ja-JP")} pt 付与（50円で1pt）
            </span>
          </div>

          {/* Real JST Business-Day Shipping & Concrete Arrival Forecast */}
          <div className="pdp-shipping-forecast">
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.4rem", alignItems: "center" }}>
              <strong style={{ color: isSoldOut ? "#b12704" : "var(--accent-moss)", fontSize: "13.5px" }}>
                {isSoldOut ? "現在在庫切れ（次回入荷調整中）" : `最短お届け目安：${shippingForecast.arrivalRangeLabel}`}
              </strong>
              <span className="mono" style={{ fontSize: "12px", fontWeight: 600 }}>
                {isSoldOut ? "SOLD OUT" : shippingForecast.shipHeadline}
              </span>
            </div>
            {!isSoldOut && (
              <p style={{ margin: "0.35rem 0 0", fontSize: "12px", color: "var(--ink-secondary)", lineHeight: 1.65 }}>
                {shippingForecast.shipDetail}
                {shippingForecast.yearEndNotice && (
                  <>
                    <br />
                    <span style={{ color: "#8a5300" }}>{shippingForecast.yearEndNotice}</span>
                  </>
                )}
              </p>
            )}
          </div>

          <p style={{ margin: 0, fontSize: "14px", color: "var(--ink-secondary)", lineHeight: 1.9 }}>
            {product.description}
          </p>

          {/* Variant Selector (Only interactive when multiple variants exist; clean spec readout if 1 standard model) */}
          <div className="pdp-variant-group">
            <label>
              仕様・モデル：<span style={{ fontWeight: 400 }}>{selectedVariant.label}</span>
              <span
                className="mono"
                style={{
                  marginLeft: "0.65rem",
                  fontSize: "12px",
                  color: isSoldOut || isLowStock ? "#b12704" : "var(--accent-moss)",
                  fontWeight: 600,
                }}
              >
                {isSoldOut
                  ? "在庫切れ（SOLD OUT）"
                  : showExactStock
                    ? isLowStock
                      ? `残りわずか（残り ${product.stock}点）`
                      : `残り在庫 ${product.stock}点`
                    : "在庫あり"}
              </span>
            </label>
            {product.variants.length > 1 ? (
              <div className="variant-options" role="group" aria-label="バリエーション選択">
                {product.variants.map((v) => (
                  <button
                    key={v.code}
                    type="button"
                    className="variant-btn"
                    aria-pressed={v.code === selectedVariant.code}
                    onClick={() => setSelectedVariantCode(v.code)}
                  >
                    <span className="swatch-dot" style={{ backgroundColor: v.hex }} />
                    <span>{v.label}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="single-variant-pill">
                <span className="swatch-dot" style={{ backgroundColor: selectedVariant.hex }} />
                <span>標準単一仕様：{selectedVariant.label}（型番 {selectedVariant.code}）</span>
              </div>
            )}
          </div>

          {/* Quantity (1〜5個, capped by live stock) & CTAs */}
          <div className="qty-purchase-row">
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.85rem" }}>
              <label htmlFor="pdp-qty-select" style={{ fontSize: "12.5px", fontWeight: 600 }}>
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
                  <option key={n} value={n}>
                    {n} 個
                  </option>
                ))}
              </select>
              <span className="mono" style={{ fontSize: "13px", color: "var(--ink-muted)" }}>
                小計 {formatYen(product.price * qty)}
              </span>
            </div>

            <div className="pdp-cta-stack">
              <button
                type="button"
                id="pdp-add-cart-btn"
                className="btn btn-secondary"
                disabled={isSoldOut}
                onClick={() => onAddToCart(product, selectedVariant, qty, true)}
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
              <strong>配送料・出荷：</strong>税込 3,000円以上で国内送料無料 ／ 平日14時までの決済完了で当日出荷（土日祝・年末年始12/30〜1/3は翌営業日出荷）
            </div>
            <div>
              <strong>お支払い方法：</strong>クレジットカード・PayPay・銀行振込（三菱UFJ銀行）・コンビニ支払い（ログインなしでも購入可）
            </div>
            <div>
              <strong>クーポン＆ポイント：</strong>50円につき1pt付与 ／{" "}
              {firstCouponEligible ? "初回注文150円OFF（1回限り）・" : ""}
              税込6,000円以上で1,000円OFFクーポン（MF1000）対応
            </div>
          </div>

          {/* Specifications Table */}
          <div>
            <h2 style={{ fontSize: "14px", fontWeight: 600, margin: "0 0 0.7rem" }}>製品仕様・品質表示</h2>
            <div className="table-wrapper" tabIndex={0} role="region" aria-label={`${product.name} 製品仕様`}>
              <table className="data-table">
                <tbody>
                  {product.specs.map((spec) => (
                    <tr key={spec.label}>
                      <th>{spec.label}</th>
                      <td>{spec.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Care & Warranty Accordions */}
          <div className="accordion" aria-label="お手入れ・配送・保証詳細">
            <details>
              <summary>ご使用上・お手入れ上の注意</summary>
              <div className="accordion-body">
                <ul>
                  {product.care.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </details>
            <details>
              <summary>配送・送料・返品および1年間店舗保証について</summary>
              <div className="accordion-body">
                <p style={{ margin: "0 0 0.5rem" }}>
                  ヤマト運輸宅急便にて全国へお届けいたします（税込 ¥3,000以上で全国送料無料／未満は全国一律 ¥660・沖縄離島 ¥1,320）。平日14時までの決済完了で当日出荷、土日祝・年末年始（12/30〜1/3）は翌営業日出荷となります。
                </p>
                <p style={{ margin: 0 }}>
                  未開封・未使用品は到着後30日以内の返品に対応しております（消耗品を除く）。初期不良（14日以内）は当社送料負担で即時交換いたします。電気機器・オーディオ・PC周辺機器には1年間の国内店舗保証が付帯します。ご相談は{" "}
                  <span className="mono">{COMPANY.contact.supportPhone}</span>（平日10〜18時）またはオンライン照会ページのRMA申請より承ります。
                </p>
              </div>
            </details>
          </div>
        </div>
      </div>

      {/* Detailed Feature Highlights */}
      {product.features.length > 0 && (
        <section className="pdp-features-section" aria-labelledby="pdp-features-heading">
          <div className="eyebrow">PRODUCT HIGHLIGHTS</div>
          <h2 id="pdp-features-heading" className="section-title">
            主な特長・選定ポイント
          </h2>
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

      {/* ====================================================================
          ALL CUSTOMER REVIEWS SECTION (全件閲覧対応)
         ==================================================================== */}
      <section id="reviews" className="reviews-section" aria-labelledby="reviews-heading">
        <div className="section-header" style={{ marginBottom: "1.5rem" }}>
          <div>
            <div className="eyebrow">VERIFIED CUSTOMER REVIEWS</div>
            <h2 id="reviews-heading" className="section-title">
              購入者レビュー（全 {totalRevCount} 件）
            </h2>
            <p className="section-subtitle">
              {formatJapaneseDate(product.releaseDate)} の発売開始以降に寄せられた実際の評価を編集・削除せず全件掲載しています。
            </p>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setWriteOpen((prev) => !prev)}
          >
            {writeOpen ? "投稿フォームを閉じる" : "この商品のレビューを投稿する"}
          </button>
        </div>

        {postSuccess && (
          <div className="alert-box success" style={{ marginBottom: "1.25rem" }}>
            {postSuccess}
          </div>
        )}

        {writeOpen && (
          <form onSubmit={handlePostReview} className="checkout-card" style={{ marginBottom: "1.75rem" }}>
            <h3>レビューを投稿する（{product.name}）</h3>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="rev-author">
                  ニックネーム <span className="req-badge">必須</span>
                </label>
                <span id="rev-author-hint" className="field-hint">公開される表示名（イニシャル可）</span>
                <input
                  id="rev-author"
                  type="text"
                  required
                  maxLength={32}
                  placeholder="K.T."
                  aria-describedby="rev-author-hint"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="rev-meta">居住地域・年代</label>
                <span id="rev-meta-hint" className="field-hint">例：東京都・30代</span>
                <input
                  id="rev-meta"
                  type="text"
                  maxLength={32}
                  aria-describedby="rev-meta-hint"
                  value={authorMeta}
                  onChange={(e) => setAuthorMeta(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="rev-rating">
                  総合評価（星1〜5） <span className="req-badge">必須</span>
                </label>
                <select
                  id="rev-rating"
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                >
                  <option value={5}>★★★★★（5：非常に満足）</option>
                  <option value={4}>★★★★☆（4：満足）</option>
                  <option value={3}>★★★☆☆（3：普通・長所短所あり）</option>
                  <option value={2}>★★☆☆☆（2：やや不満）</option>
                  <option value={1}>★☆☆☆☆（1：不満）</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="rev-title">
                  レビュータイトル <span className="req-badge">必須</span>
                </label>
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
                <label htmlFor="rev-body">
                  レビュー本文 <span className="req-badge">必須</span>
                </label>
                <textarea
                  id="rev-body"
                  required
                  maxLength={1200}
                  placeholder="良かった点・改善してほしい点など率直なご感想をご記入ください。"
                  value={reviewBody}
                  onChange={(e) => setReviewBody(e.target.value)}
                />
              </div>
            </div>

            {postError && (
              <div className="alert-box error" style={{ marginTop: "0.85rem" }}>
                {postError}
              </div>
            )}

            <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end", gap: "0.65rem" }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWriteOpen(false)}>
                キャンセル
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={postingReview}>
                {postingReview ? "送信中..." : "レビューを投稿する"}
              </button>
            </div>
          </form>
        )}

        {/* Rating Summary & Clickable Histogram */}
        <div className="reviews-overview">
          <div className="reviews-score-box">
            <span className="eyebrow">AVERAGE RATING</span>
            <div className="reviews-big-score">{product.avgRating.toFixed(2)}</div>
            <div style={{ margin: "0.3rem 0" }}>
              <Stars rating={product.avgRating} size={17} />
            </div>
            <span style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
              全 {totalRevCount} 件のレビュー集計
            </span>
          </div>

          <div className="reviews-bars" role="group" aria-label="星数別レビュー内訳（クリックで絞り込み）">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = distribution[star] || 0;
              const pct = totalRevCount > 0 ? Math.round((count / totalRevCount) * 100) : 0;
              const isActive = starFilter === star;
              return (
                <button
                  key={star}
                  type="button"
                  className={`review-bar-row ${isActive ? "active" : ""}`}
                  onClick={() => {
                    setStarFilter((prev) => (prev === star ? null : star));
                    setCurrentPage(1);
                  }}
                >
                  <span className="mono" style={{ fontWeight: isActive ? 700 : 500 }}>
                    ★ {star}
                  </span>
                  <span className="review-bar-track">
                    <span className="review-bar-fill" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="mono" style={{ textAlign: "right", color: "var(--ink-muted)" }}>
                    {count}件 ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Review Controls (Histogram above acts as star filter — no duplicate ★1-5 buttons!) */}
        <div className="review-controls">
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
            {starFilter !== null ? (
              <>
                <span className="ec-badge ok">★{starFilter} のレビューで絞り込み中（{filteredReviews.length}件）</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setStarFilter(null);
                    setCurrentPage(1);
                  }}
                >
                  絞り込みを解除して全 {totalRevCount} 件を表示
                </button>
              </>
            ) : (
              <span style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
                上の星数バーをクリックすると評価別に絞り込めます（全 {totalRevCount} 件表示中）
              </span>
            )}
          </div>

          <div className="toolbar-controls">
            <label htmlFor="review-sort-select" className="visually-hidden">
              レビュー並び替え
            </label>
            <select
              id="review-sort-select"
              className="toolbar-select"
              value={reviewSort}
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

            <button
              type="button"
              id="toggle-all-reviews-btn"
              className={`btn btn-sm ${showAllReviews ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setShowAllReviews((prev) => !prev);
                setCurrentPage(1);
              }}
            >
              {showAllReviews
                ? `ページ表示に戻す（${REVIEWS_PER_PAGE}件ずつ）`
                : `全 ${filteredReviews.length} 件を一括表示`}
            </button>
          </div>
        </div>

        {/* Review Cards */}
        <div className="review-list">
          {visibleReviews.map((review) => (
            <article key={review.id} className="review-card">
              <div className="review-card-top">
                <div className="review-author-line">
                  <Stars rating={review.rating} size={14} />
                  <span className="review-author-name">{review.authorName}</span>
                  <span>（{review.authorMeta}）</span>
                  {review.verifiedPurchase && <span className="verified-badge">公式ストア購入確認済</span>}
                </div>
                <time className="review-date" dateTime={review.createdAt}>
                  投稿日：{formatJapaneseDate(review.createdAt)}
                </time>
              </div>

              <h3 className="review-title">{review.title}</h3>
              <p className="review-body">{review.body}</p>

              <div className="review-card-footer">
                <span>購入仕様：{review.variantPurchased}</span>
                <button
                  type="button"
                  className="helpful-btn"
                  disabled={helpfulClicked.has(review.id)}
                  onClick={() => handleHelpful(review.id)}
                >
                  {helpfulClicked.has(review.id) ? "参考になった（投票済）" : "参考になった"}（
                  <span className="mono">{review.helpfulCount}</span>）
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Pagination / Full Count Bar */}
        {!showAllReviews && totalPages > 1 && (
          <div className="pagination-bar" aria-label="レビューページ移動">
            <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
              全 {filteredReviews.length} 件中{" "}
              {(currentPage - 1) * REVIEWS_PER_PAGE + 1}〜
              {Math.min(currentPage * REVIEWS_PER_PAGE, filteredReviews.length)} 件を表示
            </span>

            <div className="page-numbers">
              <button
                type="button"
                className="page-btn"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                前へ
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  className="page-btn"
                  aria-current={page === currentPage ? "page" : undefined}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                className="page-btn"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                次へ
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Related Products (Same Category / Brand) */}
      {relatedProducts.length > 0 && (
        <section className="ec-panel" style={{ marginTop: "2.5rem" }} aria-labelledby="related-products-heading">
          <div className="section-header" style={{ marginBottom: "1rem" }}>
            <div>
              <div className="eyebrow">RELATED ITEMS</div>
              <h2 id="related-products-heading" style={{ margin: "0.2rem 0 0", fontSize: "17px", fontWeight: 700 }}>
                関連商品・同カテゴリーの人気アイテム
              </h2>
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                if (onSelectCategory) onSelectCategory(product.category);
                else onNavigate("/#collection");
              }}
            >
              {product.category}をすべて見る &rsaquo;
            </button>
          </div>
          <div className="ec-product-grid">
            {relatedProducts.map((rel) => {
              const relPath = getProductPath(rel);
              const relSoldOut = rel.stock <= 0;
              return (
                <article key={rel.id} className="ec-product-card">
                  <div className="ec-product-media" onClick={() => onNavigate(relPath)}>
                    <img src={rel.imageUrl} alt={rel.name} width={220} height={220} loading="lazy" decoding="async" />
                    <span className="ec-media-brand">{rel.brand || rel.sku}</span>
                    {relSoldOut && <span className="sold-out-badge">SOLD OUT</span>}
                  </div>
                  <div className="ec-product-body">
                    <div className="ec-product-meta-row">
                      <span>{rel.category}</span>
                      <span className="mono">{rel.sku}</span>
                    </div>
                    <h3 className="ec-product-title">
                      <button type="button" onClick={() => onNavigate(relPath)}>
                        {rel.name}
                      </button>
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
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
