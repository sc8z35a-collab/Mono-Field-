import { MouseEvent, useEffect, useMemo, useState } from "react";
import { Stars } from "../components/Stars";
import {
  FREE_SHIPPING_THRESHOLD,
  formatYen,
  getJstShippingForecast,
  getProductPath,
  getStockDisplay,
} from "../lib/format";
import {
  computeRecommendationScore,
  normalizeBrandAlias,
  scoreProductSearch,
} from "../lib/search";
import type { Product, ProductVariant } from "../types";

interface StorefrontPageProps {
  products: Product[];
  loading: boolean;
  acquiredCoupons: string[];
  wishlistIds: string[];
  firstCouponEligible: boolean;
  externalQuery?: string;
  externalCategory?: string;
  onSyncGlobalFilters?: (query: string, category: string) => void;
  onResetGlobalFilters?: () => void;
  onAcquireCoupon: (code: string, message: string) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleMuseMode: (next: boolean) => void;
  onNavigate: (path: string) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
}

const STAPLE_PICK_IDS = ["p22-midot-120w", "p08-phece10000", "p11-nozia50", "p30-shera-kscissors"];
const SUGGESTED_KEYWORDS = ["120W充電器", "イヤホン", "モバイルバッテリー", "SDカード", "3000円以下", "SHERA"];

function readInitialCatalogUrlState(fallbackQuery: string, fallbackCat: string) {
  try {
    const qs = new URLSearchParams(window.location.search);
    const rawSize = Number(qs.get("size") || "12");
    const pageSize = [12, 24, 48].includes(rawSize) ? rawSize : 12;
    return {
      q: qs.get("q") ?? fallbackQuery,
      cat: qs.get("cat") || fallbackCat || "すべて",
      brand: qs.get("brand") || "すべて",
      price: qs.get("price") || "all",
      rating: qs.get("rating") || "all",
      stock: qs.get("stock") === "1",
      freeShip: qs.get("freeship") === "1",
      sort: qs.get("sort") || "ranking",
      page: Math.max(1, Number(qs.get("page") || "1") || 1),
      pageSize,
    };
  } catch {
    return {
      q: fallbackQuery,
      cat: fallbackCat || "すべて",
      brand: "すべて",
      price: "all",
      rating: "all",
      stock: false,
      freeShip: false,
      sort: "ranking",
      page: 1,
      pageSize: 12,
    };
  }
}

export function StorefrontPage({
  products,
  loading,
  acquiredCoupons,
  wishlistIds,
  firstCouponEligible,
  externalQuery = "",
  externalCategory = "すべて",
  onSyncGlobalFilters,
  onResetGlobalFilters,
  onAcquireCoupon,
  onToggleWishlist,
  onToggleMuseMode,
  onNavigate,
  onAddToCart,
  onBuyNow,
}: StorefrontPageProps) {
  const init = useMemo(() => readInitialCatalogUrlState(externalQuery, externalCategory), []);

  const [selectedCategory, setSelectedCategory] = useState(init.cat);
  const [selectedBrand, setSelectedBrand] = useState(init.brand);
  const [priceRange, setPriceRange] = useState(init.price);
  const [minRating, setMinRating] = useState(init.rating);
  const [inStockOnly, setInStockOnly] = useState(init.stock);
  const [freeShipOnly, setFreeShipOnly] = useState(init.freeShip);
  const [sortBy, setSortBy] = useState(init.sort);
  const [query, setQuery] = useState(init.q);
  const [page, setPage] = useState(init.page);
  const [pageSize, setPageSize] = useState<number>(init.pageSize);

  const shippingForecast = useMemo(() => getJstShippingForecast(), []);

  useEffect(() => {
    setQuery(externalQuery);
    setSelectedCategory(externalCategory || "すべて");
    setPage(1);
  }, [externalQuery, externalCategory]);

  // Synchronize filter state into URL query string
  useEffect(() => {
    if (window.location.pathname !== "/") return;
    const url = new URL(window.location.href);
    const setOrDel = (k: string, val: string, def: string) => {
      if (val && val !== def) url.searchParams.set(k, val);
      else url.searchParams.delete(k);
    };
    setOrDel("q", query.trim(), "");
    setOrDel("cat", selectedCategory, "すべて");
    setOrDel("brand", selectedBrand, "すべて");
    setOrDel("price", priceRange, "all");
    setOrDel("rating", minRating, "all");
    if (inStockOnly) url.searchParams.set("stock", "1");
    else url.searchParams.delete("stock");
    if (freeShipOnly) url.searchParams.set("freeship", "1");
    else url.searchParams.delete("freeship");
    setOrDel("sort", sortBy, "ranking");
    if (page > 1) url.searchParams.set("page", String(page));
    else url.searchParams.delete("page");
    if (pageSize !== 12) url.searchParams.set("size", String(pageSize));
    else url.searchParams.delete("size");

    const nextHref = `${url.pathname}${url.search}${url.hash}`;
    const currHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextHref !== currHref) {
      window.history.replaceState({}, "", nextHref);
    }
  }, [query, selectedCategory, selectedBrand, priceRange, minRating, inStockOnly, freeShipOnly, sortBy, page, pageSize]);

  const handleLinkNav = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  // Dynamic category counts (respecting non-category filters so counts always reflect reality)
  const categories = useMemo(() => {
    const trimmedQ = query.trim();
    const normBrand = selectedBrand === "すべて" ? "" : normalizeBrandAlias(selectedBrand);
    const minRatingVal = minRating === "4.5" ? 4.5 : minRating === "4.0" ? 4.0 : 0;

    const baseCounts = new Map<string, number>();
    const filteredCounts = new Map<string, number>();
    let totalMatching = 0;

    for (const p of products) {
      baseCounts.set(p.category, (baseCounts.get(p.category) || 0) + 1);
      if (normBrand && normalizeBrandAlias(p.brand) !== normBrand) continue;
      if (inStockOnly && p.stock <= 0) continue;
      if (freeShipOnly && p.price < FREE_SHIPPING_THRESHOLD) continue;
      if (minRatingVal > 0 && p.avgRating < minRatingVal) continue;
      if (priceRange === "under1500" && p.price > 1500) continue;
      if (priceRange === "1500to4999" && (p.price < 1500 || p.price >= 5000)) continue;
      if (priceRange === "5000plus" && p.price < 5000) continue;
      if (trimmedQ && scoreProductSearch(p, trimmedQ) <= 0) continue;

      filteredCounts.set(p.category, (filteredCounts.get(p.category) || 0) + 1);
      totalMatching += 1;
    }

    return [
      { label: "すべて", count: totalMatching },
      ...Array.from(baseCounts.keys()).map((label) => ({
        label,
        count: filteredCounts.get(label) || 0,
      })),
    ];
  }, [products, query, selectedBrand, inStockOnly, freeShipOnly, minRating, priceRange]);

  const brandCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      if (p.brand) map.set(p.brand, (map.get(p.brand) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [products]);

  const rankedOverall = useMemo(() => {
    return [...products].sort(
      (a, b) => b.salesCount - a.salesCount || b.avgRating - a.avgRating || a.sortOrder - b.sortOrder
    );
  }, [products]);

  // Non-duplicate Bento Showcase (TOP 4, Genuine Newest by releaseDate DESC, High-Rated, Staples)
  const bentoCards = useMemo(() => {
    if (products.length === 0) return [];
    const usedIds = new Set<string>();
    const pickUnique = (list: Product[], count: number) => {
      const picked: Product[] = [];
      for (const p of list) {
        if (!usedIds.has(p.id)) {
          picked.push(p);
          usedIds.add(p.id);
          if (picked.length >= count) break;
        }
      }
      return picked;
    };

    const topRanked = pickUnique(rankedOverall, 4);
    const newestSorted = [...products].sort(
      (a, b) => b.releaseDate.localeCompare(a.releaseDate) || b.salesCount - a.salesCount
    );
    const newArrivals = pickUnique(newestSorted, 4);
    const ratedSorted = [...products].sort(
      (a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount || b.salesCount - a.salesCount
    );
    const topRated = pickUnique(ratedSorted, 4);
    const byId = new Map(products.map((p) => [p.id, p]));
    const stapleSeed = STAPLE_PICK_IDS.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
    const staples = pickUnique([...stapleSeed, ...rankedOverall], 4);

    return [
      {
        title: "売上ランキング TOP 4",
        sub: "ご注文実績で自動更新",
        action: () => onNavigate("/ranking"),
        items: topRanked.map((p, idx) => ({
          product: p,
          badge: `総合${idx + 1}位`,
          caption: `${formatYen(p.price)} 税込`,
        })),
      },
      {
        title: "注目の新着アイテム",
        sub: "発売日順・法令適合確認済",
        action: () => {
          setSelectedCategory("すべて");
          setSortBy("newest");
          setPage(1);
          document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
        },
        items: newArrivals.map((p) => ({
          product: p,
          badge: `${p.releaseDate.slice(0, 7).replace("-", "/")}発売`,
          caption: `${formatYen(p.price)} 税込`,
        })),
      },
      {
        title: "購入者高評価ピックアップ",
        sub: "評価・レビュー件数順",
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
        sub: "50円=1pt還元・1年店舗保証",
        action: () => {
          setSelectedCategory("すべて");
          setSortBy("recommended");
          setPage(1);
          document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
        },
        items: staples.map((p) => ({
          product: p,
          badge: `+${Math.floor(p.price / 50)}pt`,
          caption: `${formatYen(p.price)} 税込`,
        })),
      },
    ];
  }, [products, rankedOverall]);

  const categoryShowcaseRow = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const p of rankedOverall) {
      if (!map.has(p.category)) map.set(p.category, []);
      map.get(p.category)!.push(p);
    }
    return Array.from(map.entries()).map(([category, list]) => ({
      category,
      count: list.length,
      items: list.slice(0, 4),
    }));
  }, [rankedOverall]);

  const filteredProducts = useMemo(() => {
    const trimmedQ = query.trim();
    const normBrand = selectedBrand === "すべて" ? "" : normalizeBrandAlias(selectedBrand);
    const minRatingVal = minRating === "4.5" ? 4.5 : minRating === "4.0" ? 4.0 : 0;

    const scored: Array<{ product: Product; score: number }> = [];
    for (const p of products) {
      if (selectedCategory !== "すべて" && p.category !== selectedCategory) continue;
      if (normBrand && normalizeBrandAlias(p.brand) !== normBrand) continue;
      if (inStockOnly && p.stock <= 0) continue;
      if (freeShipOnly && p.price < FREE_SHIPPING_THRESHOLD) continue;
      if (minRatingVal > 0 && p.avgRating < minRatingVal) continue;
      if (priceRange === "under1500" && p.price > 1500) continue;
      if (priceRange === "1500to4999" && (p.price < 1500 || p.price >= 5000)) continue;
      if (priceRange === "5000plus" && p.price < 5000) continue;

      const s = trimmedQ ? scoreProductSearch(p, trimmedQ) : 1;
      if (s <= 0) continue;
      scored.push({ product: p, score: s });
    }

    scored.sort((a, b) => {
      if (trimmedQ && (sortBy === "ranking" || sortBy === "recommended") && b.score !== a.score) {
        return b.score - a.score;
      }
      if (sortBy === "ranking") {
        return b.product.salesCount - a.product.salesCount || b.product.avgRating - a.product.avgRating || a.product.id.localeCompare(b.product.id);
      }
      if (sortBy === "reviews") {
        return b.product.reviewCount - a.product.reviewCount || b.product.avgRating - a.product.avgRating;
      }
      if (sortBy === "rating") {
        return b.product.avgRating - a.product.avgRating || b.product.reviewCount - a.product.reviewCount || b.product.salesCount - a.product.salesCount;
      }
      if (sortBy === "price_asc") return a.product.price - b.product.price || a.product.id.localeCompare(b.product.id);
      if (sortBy === "price_desc") return b.product.price - a.product.price || a.product.id.localeCompare(b.product.id);
      if (sortBy === "newest") return b.product.releaseDate.localeCompare(a.product.releaseDate) || a.product.id.localeCompare(b.product.id);
      return computeRecommendationScore(b.product) - computeRecommendationScore(a.product);
    });

    return scored.map((x) => x.product);
  }, [products, selectedCategory, selectedBrand, priceRange, minRating, inStockOnly, freeShipOnly, sortBy, query]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleProducts = filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeFilterChips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (query.trim()) {
    activeFilterChips.push({
      key: "q",
      label: `検索：「${query.trim()}」`,
      onRemove: () => {
        setQuery("");
        onSyncGlobalFilters?.("", selectedCategory);
        setPage(1);
      },
    });
  }
  if (selectedCategory !== "すべて") {
    activeFilterChips.push({
      key: "cat",
      label: `カテゴリー：${selectedCategory}`,
      onRemove: () => {
        setSelectedCategory("すべて");
        onSyncGlobalFilters?.(query, "すべて");
        setPage(1);
      },
    });
  }
  if (selectedBrand !== "すべて") {
    activeFilterChips.push({
      key: "brand",
      label: `ブランド：${selectedBrand}`,
      onRemove: () => {
        setSelectedBrand("すべて");
        setPage(1);
      },
    });
  }
  if (priceRange !== "all") {
    const map: Record<string, string> = {
      under1500: "¥1,500以下",
      "1500to4999": "¥1,500〜¥4,999",
      "5000plus": "¥5,000以上",
    };
    activeFilterChips.push({
      key: "price",
      label: `価格：${map[priceRange] || priceRange}`,
      onRemove: () => {
        setPriceRange("all");
        setPage(1);
      },
    });
  }
  if (minRating !== "all") {
    activeFilterChips.push({
      key: "rating",
      label: `評価：★${minRating}以上`,
      onRemove: () => {
        setMinRating("all");
        setPage(1);
      },
    });
  }
  if (inStockOnly) {
    activeFilterChips.push({
      key: "stock",
      label: "在庫ありのみ",
      onRemove: () => {
        setInStockOnly(false);
        setPage(1);
      },
    });
  }
  if (freeShipOnly) {
    activeFilterChips.push({
      key: "freeship",
      label: "単品送料無料（¥3,000以上）",
      onRemove: () => {
        setFreeShipOnly(false);
        setPage(1);
      },
    });
  }

  const hasActiveFilter = activeFilterChips.length > 0;
  const hasMf1000 = acquiredCoupons.includes("MF1000");

  const handleGetMf1000 = () => {
    if (navigator.clipboard) navigator.clipboard.writeText("MF1000").catch(() => {});
    onAcquireCoupon(
      "MF1000",
      "1,000円OFFクーポン（商品小計 ¥6,000以上・有効期限 2027年3月31日）を取得しました。カートまたはご購入手続き画面からワンクリック適用できます。"
    );
  };

  const resetFilters = () => {
    setSelectedCategory("すべて");
    setSelectedBrand("すべて");
    setPriceRange("all");
    setMinRating("all");
    setInStockOnly(false);
    setFreeShipOnly(false);
    setSortBy("ranking");
    setQuery("");
    setPage(1);
    onResetGlobalFilters?.();
  };

  const showHomeShowcase = !hasActiveFilter && bentoCards.length > 0;

  const renderPagination = (position: "top" | "bottom") => {
    if (filteredProducts.length === 0 || totalPages <= 1) return null;
    return (
      <nav
        className="pagination-bar"
        aria-label={`商品一覧ページ移動（${position === "top" ? "上部" : "下部"}）`}
        style={{ marginTop: position === "bottom" ? "1.25rem" : "0.75rem", marginBottom: position === "top" ? "0.9rem" : 0 }}
      >
        <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
          全 {filteredProducts.length} 件中 {(safePage - 1) * pageSize + 1}〜{Math.min(safePage * pageSize, filteredProducts.length)} 件を表示（{safePage} / {totalPages}ページ）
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
      </nav>
    );
  };

  return (
    <div className="ec-page-wrap">
      {/* Dedicated Coupon Campaign Strip (Separated from Muse Mode utility) */}
      <section className="ec-promo-strip" aria-label="公式クーポン・送料無料キャンペーン">
        <div className="container ec-promo-strip-inner">
          <div className="ec-promo-left">
            <span className="ec-badge danger">公式キャンペーン</span>
            <span>
              税込6,000円以上で <strong>1,000円OFFクーポン配布中</strong>（有効期限：2027/03/31）
              {firstCouponEligible ? " ／ 初回限定150円OFF対象" : " ／ 50円=1pt還元"}
              {" ／ "}割引後税込3,000円以上で全国送料無料
            </span>
          </div>
          <div className="ec-promo-right">
            <button
              type="button"
              id="acquire-mf1000-btn"
              className={`btn btn-sm ${hasMf1000 ? "btn-secondary" : "btn-primary"}`}
              aria-pressed={hasMf1000}
              onClick={handleGetMf1000}
            >
              {hasMf1000 ? "1,000円OFF取得済み ✓" : "1,000円OFFクーポンを取得"}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ fontSize: "11.5px" }}
              onClick={() => onToggleMuseMode(true)}
            >
              AI・軽量UI（Museモード）
            </button>
          </div>
        </div>
      </section>

      {shippingForecast.yearEndNotice && (
        <div style={{ background: "#fff8eb", borderBottom: "1px solid #f0d7a7", fontSize: "12px", color: "#6b4400" }}>
          <div className="container" style={{ padding: "0.45rem 1.25rem", display: "flex", flexWrap: "wrap", gap: "0.5rem", justifyContent: "space-between" }}>
            <span><strong>出荷目安：</strong>{shippingForecast.shipHeadline}（{shippingForecast.arrivalRangeLabel}）</span>
            <span>{shippingForecast.yearEndNotice}</span>
          </div>
        </div>
      )}

      <div className="container" style={{ paddingTop: "1.1rem", paddingBottom: "3rem" }}>
        {/* Row 1: 4-Card Bento Showcase */}
        {showHomeShowcase && (
          <section aria-label="おすすめ・ランキング特集" style={{ marginBottom: "1.25rem" }}>
            <div className="ec-bento-heading-row">
              <h1>Mono FIELD 公式オンラインストア — おすすめ・売れ筋ランキング</h1>
              <a href="/ranking" className="link-btn" onClick={(e) => handleLinkNav(e, "/ranking")}>
                売上ランキング全件を見る &rsaquo;
              </a>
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
                      const prodPath = getProductPath(entry.product);
                      return (
                        <a
                          key={entry.product.id}
                          href={prodPath}
                          className="ec-sub-tile"
                          onClick={(e) => handleLinkNav(e, prodPath)}
                        >
                          <div className="ec-sub-img-wrap">
                            <img
                              src={entry.product.imageUrl}
                              alt=""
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
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Row 2: All 6 Categories Pickup */}
        {showHomeShowcase && categoryShowcaseRow.length > 0 && (
          <section aria-label="カテゴリー別ピックアップ" style={{ marginBottom: "1.25rem" }}>
            <div className="ec-bento-heading-row" style={{ marginBottom: "0.6rem" }}>
              <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>
                カテゴリー別ピックアップ（全{categoryShowcaseRow.length}カテゴリー）
              </h2>
            </div>
            <div className="ec-bento-grid ec-category-grid">
              {categoryShowcaseRow.map((catCard) => (
                <div key={catCard.category} className="ec-bento-card compact">
                  <div className="ec-bento-card-head">
                    <h3>{catCard.category}</h3>
                    <button
                      type="button"
                      className="ec-bento-chevron"
                      aria-label={`${catCard.category} の商品一覧へ`}
                      onClick={() => {
                        setSelectedCategory(catCard.category);
                        onSyncGlobalFilters?.(query, catCard.category);
                        setPage(1);
                        document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      &rsaquo;
                    </button>
                  </div>
                  <div className="ec-sub-grid">
                    {catCard.items.map((item) => {
                      const prodPath = getProductPath(item);
                      return (
                        <a
                          key={item.id}
                          href={prodPath}
                          className="ec-sub-tile"
                          onClick={(e) => handleLinkNav(e, prodPath)}
                        >
                          <div className="ec-sub-img-wrap">
                            <img src={item.imageUrl} alt="" width={120} height={120} loading="lazy" decoding="async" />
                          </div>
                          <span className="ec-sub-name">{item.name}</span>
                          <span className="ec-sub-price mono">{formatYen(item.price)} 税込</span>
                        </a>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ marginTop: "0.5rem", fontSize: "12px" }}
                    onClick={() => {
                      setSelectedCategory(catCard.category);
                      onSyncGlobalFilters?.(query, catCard.category);
                      setPage(1);
                      document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    {catCard.category}をすべて見る（全{catCard.count}件）
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Row 3: Quick Brand Strip with Counts */}
        {showHomeShowcase && brandCounts.length > 0 && (
          <section className="ec-panel" aria-label="取扱ブランドから探す" style={{ marginBottom: "1.25rem", padding: "0.95rem 1.1rem" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.55rem" }}>
              <h2 style={{ fontSize: "14.5px", fontWeight: 700, margin: 0 }}>取扱ブランドから探す（{brandCounts.length}ブランド）</h2>
              <span style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>全品国内検品・法令適合確認済み</span>
            </div>
            <div className="filter-pills">
              {brandCounts.map(([b, cnt]) => (
                <button
                  key={b}
                  type="button"
                  className="filter-pill"
                  onClick={() => {
                    setSelectedBrand(b);
                    setPage(1);
                    document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  {b}
                  <span className="filter-pill-count">{cnt}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Full Interactive Catalog Section */}
        <section id="collection" className="ec-panel" aria-labelledby="catalog-heading">
          <div className="section-header" style={{ marginBottom: "0.9rem" }}>
            <div>
              {showHomeShowcase ? (
                <h2 id="catalog-heading" style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}>
                  取扱商品一覧
                </h2>
              ) : (
                <h1 id="catalog-heading" style={{ fontSize: "20px", fontWeight: 700, margin: 0 }}>
                  取扱商品一覧{query.trim() ? `：「${query.trim()}」の検索結果` : selectedCategory !== "すべて" ? `（${selectedCategory}）` : ""}
                </h1>
              )}
              <p style={{ margin: "0.2rem 0 0", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                全品消費税込み総額表示。各商品ページで詳細仕様・PSE/技適適合・購入者レビュー全件をご確認いただけます。
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
              <span className="mono" role="status" aria-live="polite" style={{ fontSize: "12.5px", color: "var(--ink-secondary)", fontWeight: 600 }}>
                {loading && products.length === 0
                  ? "商品カタログを読み込み中..."
                  : filteredProducts.length === 0
                    ? "該当する商品はありません（0件）"
                    : `該当 ${filteredProducts.length} 件（${(safePage - 1) * pageSize + 1}〜${Math.min(safePage * pageSize, filteredProducts.length)} 件表示）`}
              </span>
              <label htmlFor="catalog-pagesize" className="visually-hidden">1ページの表示件数</label>
              <select
                id="catalog-pagesize"
                className="toolbar-select"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={12}>12件表示</option>
                <option value={24}>24件表示</option>
                <option value={48}>全件表示（最大48件）</option>
              </select>
            </div>
          </div>

          <div className="catalog-toolbar">
            <div className="filter-pills" role="group" aria-label="カテゴリー絞り込み">
              {categories.map((cat) => (
                <button
                  key={cat.label}
                  type="button"
                  className="filter-pill"
                  aria-pressed={selectedCategory === cat.label}
                  onClick={() => {
                    setSelectedCategory(cat.label);
                    onSyncGlobalFilters?.(query, cat.label);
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
                <option value="すべて">すべてのブランド</option>
                {brandCounts.map(([b, cnt]) => (
                  <option key={b} value={b}>
                    {b}（{cnt}件）
                  </option>
                ))}
              </select>

              <label htmlFor="catalog-price" className="visually-hidden">価格帯絞り込み</label>
              <select
                id="catalog-price"
                className="toolbar-select"
                value={priceRange}
                onChange={(e) => {
                  setPriceRange(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">すべての価格帯</option>
                <option value="under1500">¥1,500以下</option>
                <option value="1500to4999">¥1,500〜¥4,999</option>
                <option value="5000plus">¥5,000以上</option>
              </select>

              <label htmlFor="catalog-rating" className="visually-hidden">評価絞り込み</label>
              <select
                id="catalog-rating"
                className="toolbar-select"
                value={minRating}
                onChange={(e) => {
                  setMinRating(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">すべての評価</option>
                <option value="4.0">★4.0以上</option>
                <option value="4.5">★4.5以上</option>
              </select>

              <label className="toolbar-check">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => {
                    setInStockOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>在庫ありのみ</span>
              </label>

              <label className="toolbar-check">
                <input
                  type="checkbox"
                  checked={freeShipOnly}
                  onChange={(e) => {
                    setFreeShipOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>送料無料対象のみ</span>
              </label>

              <label htmlFor="catalog-search" className="visually-hidden">商品を絞り込み検索</label>
              <input
                id="catalog-search"
                type="search"
                className="toolbar-input"
                placeholder="型番・複数語・価格条件（例：3000円以下）"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  onSyncGlobalFilters?.(e.target.value, selectedCategory);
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

          {/* Active Filter Chips */}
          {hasActiveFilter && (
            <div className="active-filters-bar" aria-label="適用中の絞り込み条件">
              {activeFilterChips.map((chip) => (
                <button key={chip.key} type="button" className="active-filter-chip" onClick={chip.onRemove}>
                  <span>{chip.label}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                すべて解除
              </button>
            </div>
          )}

          {renderPagination("top")}

          {loading && products.length === 0 ? (
            <div className="catalog-skeleton-grid" aria-busy="true" aria-label="商品読み込み中">
              {Array.from({ length: 8 }, (_, idx) => (
                <div key={idx} className="catalog-skeleton-card" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div style={{ padding: "2.25rem 1rem", textAlign: "center", border: "1px solid var(--border-hairline)", background: "var(--bg-paper)" }}>
              <p style={{ margin: "0 0 0.5rem", fontWeight: 700, color: "var(--ink-primary)" }}>
                現在の条件（{activeFilterChips.map((c) => c.label).join(" ／ ")}）に一致する商品が見つかりませんでした。
              </p>
              <p style={{ margin: "0 0 1rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                検索キーワードを短くするか、絞り込み条件を一部解除してお試しください。
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0.45rem", marginBottom: "1rem" }}>
                {SUGGESTED_KEYWORDS.map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      resetFilters();
                      setQuery(kw);
                      onSyncGlobalFilters?.(kw, "すべて");
                    }}
                  >
                    「{kw}」で検索
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={resetFilters}>
                絞り込み条件をすべてリセット
              </button>
            </div>
          ) : (
            <>
              <div className="ec-product-grid">
                {visibleProducts.map((product) => {
                  const defaultVariant = product.variants[0];
                  const isSoldOut = product.stock <= 0;
                  const stockInfo = getStockDisplay(product.stock);
                  const isWishlisted = wishlistIds.includes(product.id);
                  const points = Math.floor(product.price / 50);
                  const prodPath = getProductPath(product);
                  const shipShortfall = Math.max(0, FREE_SHIPPING_THRESHOLD - product.price);

                  return (
                    <article
                      key={product.id}
                      className="ec-product-card ec-deferred-card"
                      data-product-id={product.id}
                    >
                      <div className="ec-product-media">
                        <a
                          href={prodPath}
                          className="ec-product-media-link"
                          aria-label={`${product.name} の商品詳細を見る`}
                          onClick={(e) => handleLinkNav(e, prodPath)}
                        >
                          <img
                            src={product.imageUrl}
                            alt=""
                            width={240}
                            height={240}
                            loading="lazy"
                            decoding="async"
                          />
                        </a>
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
                          <span className="ec-brand-tag">{product.brand || product.category}</span>
                          <span className="mono">{product.sku}</span>
                        </div>

                        <h3 className="ec-product-title">
                          <a href={prodPath} onClick={(e) => handleLinkNav(e, prodPath)}>
                            {product.name}
                          </a>
                        </h3>

                        <a
                          href={`${prodPath}#reviews`}
                          onClick={(e) => handleLinkNav(e, `${prodPath}#reviews`)}
                          className="rating-inline"
                          style={{ width: "fit-content", textDecoration: "none" }}
                        >
                          <Stars rating={product.avgRating} size={13} />
                          <span className="rating-score">{product.avgRating.toFixed(2)}</span>
                          <span className="rating-count">({product.reviewCount}件)</span>
                        </a>

                        <div className="ec-price-block">
                          <span className="ec-price-val mono">{formatYen(product.price)}</span>
                          <span className="ec-price-tax">税込</span>
                          <span className="points-chip">+{points}pt</span>
                        </div>

                        <div className="ec-stock-row">
                          <span
                            className={`ec-stock-label ${
                              stockInfo.tone === "out" || stockInfo.tone === "critical" ? "low" : ""
                            }`}
                          >
                            {stockInfo.label}
                          </span>
                          {!isSoldOut && (
                            shipShortfall === 0 ? (
                              <span className="ec-freeship-tag">全国送料無料</span>
                            ) : (
                              <span className="ec-ship-note">あと{formatYen(shipShortfall)}で送料無料</span>
                            )
                          )}
                        </div>
                        {!isSoldOut && (
                          <div style={{ fontSize: "11px", color: "var(--ink-muted)" }}>
                            最短：{shippingForecast.shipDateLabel}出荷
                          </div>
                        )}

                        <div className="ec-card-actions">
                          <button
                            type="button"
                            className="btn btn-cart btn-sm"
                            disabled={isSoldOut}
                            onClick={() => onAddToCart(product, defaultVariant, 1, false)}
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

              {renderPagination("bottom")}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
