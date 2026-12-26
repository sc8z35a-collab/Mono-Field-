import { useEffect, useMemo, useState } from "react";
import { Stars } from "../components/Stars";
import { COMPANY } from "../data/companyAndLegal";
import { formatYen, getJstShippingForecast, getProductPath } from "../lib/format";
import type { Product, ProductVariant } from "../types";

interface StorefrontPageProps {
  products: Product[];
  loading: boolean;
  acquiredCoupons: string[];
  wishlistIds: string[];
  firstCouponEligible: boolean;
  externalQuery?: string;
  externalCategory?: string;
  onResetGlobalFilters?: () => void;
  onAcquireCoupon: (code: string, message: string) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleMuseMode: (next: boolean) => void;
  onNavigate: (path: string) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
}

const CATALOG_PAGE_SIZE = 16;
const NEW_ARRIVAL_IDS = ["p36-shera-airduster", "p37-midot-3in1", "p41-tbell-bone", "p38-cloken-co2"];
const STAPLE_PICK_IDS = ["p22-midot-120w", "p08-phece10000", "p11-nozia50", "p30-shera-kscissors"];

export function StorefrontPage({
  products,
  loading,
  acquiredCoupons,
  wishlistIds,
  firstCouponEligible,
  externalQuery = "",
  externalCategory = "すべて",
  onResetGlobalFilters,
  onAcquireCoupon,
  onToggleWishlist,
  onToggleMuseMode,
  onNavigate,
  onAddToCart,
  onBuyNow,
}: StorefrontPageProps) {
  const [selectedCategory, setSelectedCategory] = useState(externalCategory || "すべて");
  const [selectedBrand, setSelectedBrand] = useState("すべて");
  const [sortBy, setSortBy] = useState("ranking");
  const [query, setQuery] = useState(externalQuery || "");
  const [page, setPage] = useState(1);
  const [showAllCatalog, setShowAllCatalog] = useState(false);

  const shippingForecast = useMemo(() => getJstShippingForecast(), []);

  useEffect(() => {
    setQuery(externalQuery);
    setSelectedCategory(externalCategory || "すべて");
    setPage(1);
  }, [externalQuery, externalCategory]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }
    return [
      { label: "すべて", count: products.length },
      ...Array.from(counts.entries()).map(([label, count]) => ({ label, count })),
    ];
  }, [products]);

  const brands = useMemo(() => {
    const set = new Set<string>(["すべて"]);
    for (const p of products) {
      if (p.brand) set.add(p.brand);
    }
    return Array.from(set);
  }, [products]);

  const rankedOverall = useMemo(() => {
    return [...products].sort(
      (a, b) => b.salesCount - a.salesCount || b.avgRating - a.avgRating || a.sortOrder - b.sortOrder
    );
  }, [products]);

  const bentoCards = useMemo(() => {
    if (products.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    const topRanked = rankedOverall.slice(0, 4);
    const newArrivals = NEW_ARRIVAL_IDS.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
    const topRated = [...products]
      .sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount)
      .slice(0, 4);
    const staples = STAPLE_PICK_IDS.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));

    return [
      {
        title: "売上ランキング TOP 4",
        sub: "ご注文実績で自動更新",
        action: () => onNavigate("/ranking"),
        items: topRanked.map((p, idx) => ({
          product: p,
          badge: `総合${idx + 1}位`,
          caption: `${formatYen(p.price)}`,
        })),
      },
      {
        title: "注目の新着アイテム",
        sub: "実機検証・法令適合済",
        action: () => {
          setSelectedCategory("すべて");
          setSortBy("newest");
          setPage(1);
          document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
        },
        items: (newArrivals.length === 4 ? newArrivals : products.slice(0, 4)).map((p) => ({
          product: p,
          badge: p.price >= 3000 ? "送料無料対象" : "新着",
          caption: `${formatYen(p.price)}`,
        })),
      },
      {
        title: "購入者高評価ピックアップ",
        sub: "リアル口コミ集計",
        action: () => {
          setSelectedCategory("すべて");
          setSortBy("rating");
          setPage(1);
          document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
        },
        items: topRated.map((p) => ({
          product: p,
          badge: `★${p.avgRating.toFixed(2)}`,
          caption: `口コミ${p.reviewCount}件`,
        })),
      },
      {
        title: "定番のおすすめセレクト",
        sub: "50円=1pt還元・1年保証",
        action: () => {
          setSelectedCategory("すべて");
          setSortBy("recommended");
          setPage(1);
          document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
        },
        items: (staples.length === 4 ? staples : products.slice(4, 8)).map((p) => ({
          product: p,
          badge: `+${Math.floor(p.price / 50)}pt`,
          caption: `${formatYen(p.price)}`,
        })),
      },
    ];
  }, [products, rankedOverall]);

  // Include ALL categories (including オーディオ) so zero categories are missing from pickup
  const categoryShowcaseRow = useMemo(() => {
    const groups = categories.filter((c) => c.label !== "すべて");
    return groups.map((g) => ({
      category: g.label,
      count: g.count,
      items: rankedOverall.filter((p) => p.category === g.label).slice(0, 2),
    }));
  }, [categories, rankedOverall]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (selectedCategory !== "すべて" && p.category !== selectedCategory) return false;
      if (selectedBrand !== "すべて" && p.brand !== selectedBrand) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.englishName.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q)
      );
    });

    list = [...list];
    if (sortBy === "ranking") list.sort((a, b) => b.salesCount - a.salesCount || b.avgRating - a.avgRating);
    else if (sortBy === "reviews") list.sort((a, b) => b.reviewCount - a.reviewCount);
    else if (sortBy === "rating") list.sort((a, b) => b.avgRating - a.avgRating);
    else if (sortBy === "price_asc") list.sort((a, b) => a.price - b.price);
    else if (sortBy === "price_desc") list.sort((a, b) => b.price - a.price);
    else if (sortBy === "newest") list.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
    else list.sort((a, b) => a.sortOrder - b.sortOrder);

    return list;
  }, [products, selectedCategory, selectedBrand, sortBy, query]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / CATALOG_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleProducts = showAllCatalog
    ? filteredProducts
    : filteredProducts.slice((safePage - 1) * CATALOG_PAGE_SIZE, safePage * CATALOG_PAGE_SIZE);

  const hasMf1000 = acquiredCoupons.includes("MF1000");

  const handleGetMf1000 = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText("MF1000").catch(() => {});
    }
    onAcquireCoupon(
      "MF1000",
      "1,000円OFFクーポン「MF1000」（商品小計 ¥6,000以上対象）を取得しました。カートまたは決済画面から適用できます。"
    );
  };

  const resetFilters = () => {
    setSelectedCategory("すべて");
    setSelectedBrand("すべて");
    setQuery("");
    setPage(1);
    onResetGlobalFilters?.();
  };

  return (
    <div className="ec-page-wrap">
      {/* Compact Coupon & Utility Banner */}
      <section className="ec-promo-strip" aria-label="クーポン・お買い得案内">
        <div className="container ec-promo-strip-inner">
          <div className="ec-promo-left">
            <span className="ec-badge danger">公式クーポン</span>
            <span>
              税込6,000円以上で <strong>1,000円OFF（MF1000）</strong>
              {firstCouponEligible ? " ／ 初回注文150円OFF（FIRST150）自動選択可" : " ／ 50円ごとに1pt還元"}
              {" ／ "}税込3,000円以上で全国送料無料
            </span>
          </div>
          <div className="ec-promo-right">
            <button
              type="button"
              id="acquire-mf1000-btn"
              className={`btn btn-sm ${hasMf1000 ? "btn-secondary" : "btn-primary"}`}
              onClick={handleGetMf1000}
            >
              {hasMf1000 ? "MF1000 取得済" : "1,000円OFFクーポンを取得"}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onToggleMuseMode(true)}
            >
              Museモード（軽量UI）
            </button>
          </div>
        </div>
      </section>

      {shippingForecast.yearEndNotice && (
        <div style={{ background: "#fff8eb", borderBottom: "1px solid #f0d7a7", fontSize: "12px", color: "#6b4400" }}>
          <div className="container" style={{ padding: "0.45rem 1.25rem", display: "flex", flexWrap: "wrap", gap: "0.5rem", justifyContent: "space-between" }}>
            <span><strong>出荷スケジュール：</strong>{shippingForecast.shipHeadline}（{shippingForecast.arrivalRangeLabel}）</span>
            <span>{shippingForecast.yearEndNotice}</span>
          </div>
        </div>
      )}

      <div className="container" style={{ paddingTop: "1.1rem", paddingBottom: "3rem" }}>
        {/* Row 1: Commercial EC 4-Card 2x2 Bento Showcase (Matches Amazon.co.jp reference layout) */}
        {!query && selectedCategory === "すべて" && selectedBrand === "すべて" && bentoCards.length > 0 && (
          <section aria-label="おすすめ・ランキング特集" style={{ marginBottom: "1.25rem" }}>
            <div className="ec-bento-heading-row">
              <h1>あなたにおすすめの定番アイテム・売れ筋ランキング</h1>
              <button type="button" className="link-btn" onClick={() => onNavigate("/ranking")}>
                売上ランキング全件を見る &rsaquo;
              </button>
            </div>

            <div className="ec-bento-grid">
              {bentoCards.map((card, cardIdx) => (
                <div key={card.title} className="ec-bento-card">
                  <div className="ec-bento-card-head">
                    <div>
                      <h2>{card.title}</h2>
                      <span className="ec-bento-sub">{card.sub}</span>
                    </div>
                    <button
                      type="button"
                      className="ec-bento-chevron"
                      onClick={card.action}
                      aria-label={`${card.title} をもっと見る`}
                    >
                      &rsaquo;
                    </button>
                  </div>

                  <div className="ec-sub-grid">
                    {card.items.map((entry, itemIdx) => {
                      const isLcpCandidate = cardIdx === 0 && itemIdx < 2;
                      return (
                        <button
                          key={entry.product.id}
                          type="button"
                          className="ec-sub-tile"
                          onClick={() => onNavigate(getProductPath(entry.product))}
                        >
                          <div className="ec-sub-img-wrap">
                            <img
                              src={entry.product.imageUrl}
                              alt={entry.product.name}
                              width={140}
                              height={140}
                              fetchPriority={isLcpCandidate ? "high" : undefined}
                              loading={isLcpCandidate ? undefined : "lazy"}
                              decoding="async"
                            />
                          </div>
                          <div className="ec-sub-meta">
                            <span className="ec-red-pill">{entry.badge}</span>
                            <span className="ec-sub-price mono">{entry.caption}</span>
                          </div>
                          <span className="ec-sub-name">{entry.product.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Row 2: All-Categories Quick Browse Grid (Includes Audio and every category) */}
        {!query && selectedCategory === "すべて" && selectedBrand === "すべて" && categoryShowcaseRow.length > 0 && (
          <section aria-label="カテゴリー別ピックアップ" style={{ marginBottom: "1.5rem" }}>
            <div className="ec-bento-heading-row" style={{ marginBottom: "0.6rem" }}>
              <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>カテゴリー別ピックアップ（全{categoryShowcaseRow.length}カテゴリー）</h2>
            </div>
            <div className="ec-bento-grid ec-category-grid">
              {categoryShowcaseRow.map((catCard) => (
                <div key={catCard.category} className="ec-bento-card compact">
                  <div className="ec-bento-card-head">
                    <h2>{catCard.category}</h2>
                    <button
                      type="button"
                      className="ec-bento-chevron"
                      aria-label={`${catCard.category} を絞り込む`}
                      onClick={() => {
                        setSelectedCategory(catCard.category);
                        setPage(1);
                        document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      &rsaquo;
                    </button>
                  </div>
                  <div className="ec-sub-grid two-col">
                    {catCard.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="ec-sub-tile"
                        onClick={() => onNavigate(getProductPath(item))}
                      >
                        <div className="ec-sub-img-wrap">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            width={130}
                            height={130}
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                        <span className="ec-sub-name">{item.name}</span>
                        <span className="ec-sub-price mono">{formatYen(item.price)}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ marginTop: "0.45rem", fontSize: "12px" }}
                    onClick={() => {
                      setSelectedCategory(catCard.category);
                      setPage(1);
                      document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    {catCard.category}の商品を見る（{catCard.count}件）
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Full Interactive Catalog Section (Paginated to reduce rendering/DOM load) */}
        <section id="collection" className="ec-panel" aria-labelledby="catalog-heading">
          <div className="section-header" style={{ marginBottom: "0.9rem" }}>
            <div>
              <h2 id="catalog-heading" style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}>
                取扱商品一覧
              </h2>
              <p style={{ margin: "0.2rem 0 0", fontSize: "12.5px", color: "var(--ink-muted)" }}>
                全品消費税込み総額表示。各商品ページにて詳細仕様と購入者レビュー全件をご確認いただけます。
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
              <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
                {filteredProducts.length === 0
                  ? "該当する商品：0件"
                  : showAllCatalog || totalPages === 1
                    ? `全 ${filteredProducts.length} 件を表示中`
                    : `全 ${filteredProducts.length} 件中 ${(safePage - 1) * CATALOG_PAGE_SIZE + 1}〜${Math.min(safePage * CATALOG_PAGE_SIZE, filteredProducts.length)} 件を表示`}
              </span>
              {filteredProducts.length > CATALOG_PAGE_SIZE && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setShowAllCatalog((v) => !v);
                    setPage(1);
                  }}
                >
                  {showAllCatalog ? `${CATALOG_PAGE_SIZE}件ずつ表示（省負荷）` : "全件を一括表示"}
                </button>
              )}
            </div>
          </div>

          <div className="catalog-toolbar">
            <div className="filter-pills" role="group" aria-label="カテゴリ絞り込み">
              {categories.map((cat) => (
                <button
                  key={cat.label}
                  type="button"
                  className="filter-pill"
                  aria-pressed={selectedCategory === cat.label}
                  onClick={() => {
                    setSelectedCategory(cat.label);
                    setPage(1);
                  }}
                >
                  {cat.label}
                  <span className="filter-pill-count">{cat.count}</span>
                </button>
              ))}
            </div>

            <div className="toolbar-controls">
              <label htmlFor="catalog-brand" className="visually-hidden">ブランド絞り込み</label>
              <select
                id="catalog-brand"
                className="toolbar-select"
                value={selectedBrand}
                onChange={(e) => {
                  setSelectedBrand(e.target.value);
                  setPage(1);
                }}
              >
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b === "すべて" ? "すべてのブランド" : `ブランド：${b}`}
                  </option>
                ))}
              </select>

              <label htmlFor="catalog-search" className="visually-hidden">商品を絞り込み検索</label>
              <input
                id="catalog-search"
                type="search"
                className="toolbar-input"
                placeholder="キーワードで絞り込み..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />

              <label htmlFor="catalog-sort" className="visually-hidden">並び替え</label>
              <select
                id="catalog-sort"
                className="toolbar-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ranking">売上ランキング順（人気順）</option>
                <option value="recommended">おすすめ順</option>
                <option value="reviews">口コミ件数が多い順</option>
                <option value="rating">評価が高い順</option>
                <option value="newest">取扱開始が新しい順</option>
                <option value="price_asc">価格が安い順</option>
                <option value="price_desc">価格が高い順</option>
              </select>
            </div>
          </div>

          {loading ? (
            <p style={{ padding: "2.5rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
              商品カタログを読み込んでいます...
            </p>
          ) : filteredProducts.length === 0 ? (
            <div style={{ padding: "2.5rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
              <p style={{ margin: "0 0 0.85rem" }}>
                {query ? `「${query}」に一致する商品が見つかりませんでした。` : "条件に一致する商品が見つかりませんでした。"}
              </p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                絞り込み条件をリセット
              </button>
            </div>
          ) : (
            <>
              <div className="ec-product-grid">
                {visibleProducts.map((product) => {
                  const defaultVariant = product.variants[0];
                  const isSoldOut = product.stock <= 0;
                  const showExactStock = !isSoldOut && product.stock < 100;
                  const isLowStock = !isSoldOut && product.stock <= 10;
                  const isWishlisted = wishlistIds.includes(product.id);
                  const points = Math.floor(product.price / 50);
                  const prodPath = getProductPath(product);

                  return (
                    <article
                      key={product.id}
                      className="ec-product-card ec-deferred-card"
                      data-product-id={product.id}
                    >
                      <div
                        className="ec-product-media"
                        onClick={() => onNavigate(prodPath)}
                      >
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          width={240}
                          height={240}
                          loading="lazy"
                          decoding="async"
                        />
                        <span className="ec-media-brand">{product.brand || product.sku}</span>
                        {isSoldOut && <span className="sold-out-badge">SOLD OUT</span>}
                        <button
                          type="button"
                          className={`wishlist-heart-btn ${isWishlisted ? "active" : ""}`}
                          aria-pressed={isWishlisted}
                          aria-label={
                            isWishlisted
                              ? `${product.name} を欲しいものリストから削除`
                              : `${product.name} を欲しいものリストに追加`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWishlist(product.id);
                          }}
                        >
                          <span aria-hidden="true" style={{ fontSize: "16px", lineHeight: 1 }}>
                            {isWishlisted ? "♥" : "♡"}
                          </span>
                        </button>
                      </div>

                      <div className="ec-product-body">
                        <div className="ec-product-meta-row">
                          <span>{product.category}</span>
                          <span className="mono">{product.sku}</span>
                        </div>

                        <h3 className="ec-product-title">
                          <button type="button" onClick={() => onNavigate(prodPath)}>
                            {product.name}
                          </button>
                        </h3>

                        <button
                          type="button"
                          onClick={() => onNavigate(`${prodPath}#reviews`)}
                          className="rating-inline"
                          style={{ background: "none", border: "none", padding: 0, width: "fit-content" }}
                        >
                          <Stars rating={product.avgRating} size={13} />
                          <span className="rating-score">{product.avgRating.toFixed(2)}</span>
                          <span className="rating-count">({product.reviewCount}件)</span>
                        </button>

                        <div className="ec-price-block">
                          <span className="ec-price-val mono">{formatYen(product.price)}</span>
                          <span className="ec-price-tax">税込</span>
                          <span className="points-chip">+{points}pt</span>
                        </div>

                        <div className="ec-stock-row">
                          <span className={`ec-stock-label ${isSoldOut || isLowStock ? "low" : ""}`}>
                            {isSoldOut
                              ? "在庫切れ（入荷待ち）"
                              : showExactStock
                                ? isLowStock
                                  ? `残りわずか（残り ${product.stock}点）`
                                  : `残り在庫 ${product.stock}点`
                                : "在庫あり"}
                          </span>
                          {!isSoldOut && product.price >= 3000 && <span className="ec-freeship-tag">送料無料</span>}
                        </div>

                        <div className="ec-card-actions">
                          <button
                            type="button"
                            className="btn btn-cart btn-sm"
                            disabled={isSoldOut}
                            onClick={() => onAddToCart(product, defaultVariant, 1, true)}
                          >
                            {isSoldOut ? "在庫切れ" : "カートに追加"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-buy btn-sm"
                            disabled={isSoldOut}
                            onClick={() => onBuyNow(product, defaultVariant, 1)}
                          >
                            今すぐ購入
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {!showAllCatalog && totalPages > 1 && (
                <div className="pagination-bar" style={{ marginTop: "1.25rem" }}>
                  <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
                    全 {filteredProducts.length} 商品中 {(safePage - 1) * CATALOG_PAGE_SIZE + 1}〜
                    {Math.min(safePage * CATALOG_PAGE_SIZE, filteredProducts.length)} 件を表示
                  </span>
                  <div className="page-numbers">
                    <button
                      type="button"
                      className="page-btn"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      前へ
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="page-btn"
                        aria-current={n === safePage ? "page" : undefined}
                        onClick={() => {
                          setPage(n);
                          document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        {n}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="page-btn"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(totalPages, p + 1));
                        document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      次へ
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* Compact Commercial EC Assurance & Compliance Shortcuts */}
        <section className="ec-panel ec-deferred-section" style={{ marginTop: "1.25rem" }} aria-label="あんしんお買い物・コンプライアンス案内">
          <div className="ec-trust-cards">
            <div className="ec-trust-card">
              <h3>配送・送料・公式メール2通</h3>
              <p>税込3,000円以上で全国送料無料・平日14時迄当日出荷。購入時登録メールへ「詳細明細書・ガイドライン」と「返品・返金案内」を送信します。</p>
              <button type="button" className="link-btn" onClick={() => onNavigate("/legal/shipping")}>ご利用ガイドを見る &rsaquo;</button>
            </div>
            <div className="ec-trust-card">
              <h3>Googleログインで自動入力</h3>
              <p>一度入力したお届け先・決済情報はGoogleアカウントに自動保存され、次回以降は入力不要。ゲスト購入にも対応しています。</p>
              <button type="button" className="link-btn" onClick={() => onNavigate("/account")}>マイページを確認 &rsaquo;</button>
            </div>
            <div className="ec-trust-card">
              <h3>製品安全・社外掲示板（コンプライアンス）</h3>
              <p>PSE・技適・食品衛生法の定期確認記録とリコール照会、およびお客様・法人向け公開社外掲示板を常時運用しています。</p>
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                <button type="button" className="link-btn" onClick={() => onNavigate("/compliance/safety")}>製品安全ページ &rsaquo;</button>
                <button type="button" className="link-btn" onClick={() => onNavigate("/compliance/board")}>社外掲示板 &rsaquo;</button>
              </div>
            </div>
            <div className="ec-trust-card">
              <h3>自社直通サポート &amp; Muse/MCP</h3>
              <p>TEL <span className="mono">{COMPANY.contact.supportPhone}</span>（平日10〜18時）。Meta Muse向け軽量モードおよび低トークンMCPも公開中。</p>
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                <button type="button" className="link-btn" onClick={() => onNavigate("/support")}>サポート窓口 &rsaquo;</button>
                <button type="button" className="link-btn" onClick={() => onNavigate("/muse")}>Muse / MCP &rsaquo;</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
