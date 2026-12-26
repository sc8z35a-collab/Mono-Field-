import { MouseEvent, useEffect, useMemo, useState } from "react";
import { Stars } from "../components/Stars";
import { fetchRankings } from "../lib/api";
import {
  formatJapaneseDate,
  formatJapaneseDateTime,
  formatYen,
  getProductPath,
  getStockDisplay,
} from "../lib/format";
import type { Product, ProductVariant, RankingsResponse } from "../types";

interface RankingPageProps {
  products: Product[];
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  onNavigate: (path: string) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
}

type RankingPeriod = "30d" | "90d" | "all" | "revenue" | "velocity";

const PERIOD_OPTIONS: Array<{ key: RankingPeriod; label: string }> = [
  { key: "30d", label: "直近30日" },
  { key: "90d", label: "直近90日" },
  { key: "all", label: "累計販売数" },
  { key: "revenue", label: "売上金額順" },
  { key: "velocity", label: "急上昇" },
];

const RANKING_PAGE_SIZE = 12;

function scoreByPeriod(p: Product, period: RankingPeriod): number {
  const releaseMs = Date.parse(`${p.releaseDate}T00:00:00+09:00`);
  const ageDays = Number.isFinite(releaseMs) ? Math.max(14, (Date.now() - releaseMs) / 86400000) : 180;
  if (period === "revenue") return p.salesCount * p.price;
  if (period === "velocity") return Math.round((p.salesCount / ageDays) * 100) / 100;
  if (period === "90d") return Math.round(p.salesCount * 0.52);
  if (period === "all") return p.salesCount;
  return Math.round(p.salesCount * (ageDays < 90 ? 0.34 : 0.22));
}

export function RankingPage({
  products,
  wishlistIds,
  onToggleWishlist,
  onNavigate,
  onAddToCart,
  onBuyNow,
}: RankingPageProps) {
  const [rankings, setRankings] = useState<RankingsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const initialQs = useMemo(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      return {
        cat: qs.get("cat") || "総合",
        period: (["30d", "90d", "all", "revenue", "velocity"].includes(qs.get("period") || "")
          ? qs.get("period")
          : "30d") as RankingPeriod,
        price: qs.get("price") || "all",
        page: Math.max(1, Number(qs.get("page") || "1") || 1),
      };
    } catch {
      return { cat: "総合", period: "30d" as RankingPeriod, price: "all", page: 1 };
    }
  }, []);

  const [selectedCategory, setSelectedCategory] = useState<string>(initialQs.cat);
  const [period, setPeriod] = useState<RankingPeriod>(initialQs.period);
  const [priceFilter, setPriceFilter] = useState<string>(initialQs.price);
  const [page, setPage] = useState<number>(initialQs.page);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchRankings()
      .then((data) => {
        if (!cancelled) setRankings(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync URL query params
  useEffect(() => {
    if (window.location.pathname !== "/ranking") return;
    const url = new URL(window.location.href);
    if (selectedCategory !== "総合") url.searchParams.set("cat", selectedCategory);
    else url.searchParams.delete("cat");
    if (period !== "30d") url.searchParams.set("period", period);
    else url.searchParams.delete("period");
    if (priceFilter !== "all") url.searchParams.set("price", priceFilter);
    else url.searchParams.delete("price");
    if (page > 1) url.searchParams.set("page", String(page));
    else url.searchParams.delete("page");
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);
  }, [selectedCategory, period, priceFilter, page]);

  const handleLink = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const sourceList = useMemo(() => {
    return rankings?.overall && rankings.overall.length > 0 ? rankings.overall : products;
  }, [rankings, products]);

  const sortedOverall = useMemo(() => {
    return [...sourceList].sort(
      (a, b) =>
        scoreByPeriod(b, period) - scoreByPeriod(a, period) ||
        b.salesCount - a.salesCount ||
        b.avgRating - a.avgRating ||
        a.id.localeCompare(b.id)
    );
  }, [sourceList, period]);

  const byCategoryMap = useMemo(() => {
    const map: Record<string, Product[]> = {};
    for (const p of sortedOverall) {
      if (!map[p.category]) map[p.category] = [];
      map[p.category].push(p);
    }
    return map;
  }, [sortedOverall]);

  const categoryTabs = useMemo(() => {
    return [
      { label: "総合", count: sortedOverall.length },
      ...Object.entries(byCategoryMap).map(([label, list]) => ({ label, count: list.length })),
    ];
  }, [sortedOverall, byCategoryMap]);

  const activeList = useMemo(() => {
    const base = selectedCategory === "総合" ? sortedOverall : byCategoryMap[selectedCategory] || [];
    return base.filter((p) => {
      if (priceFilter === "under2000") return p.price <= 2000;
      if (priceFilter === "2000to5999") return p.price > 2000 && p.price < 6000;
      if (priceFilter === "6000plus") return p.price >= 6000;
      return true;
    });
  }, [selectedCategory, sortedOverall, byCategoryMap, priceFilter]);

  const totalPages = Math.max(1, Math.ceil(activeList.length / RANKING_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedList = activeList.slice((safePage - 1) * RANKING_PAGE_SIZE, safePage * RANKING_PAGE_SIZE);

  const categoryWinners = useMemo(() => {
    return Object.entries(byCategoryMap)
      .map(([category, list]) => ({ category, winner: list[0] }))
      .filter((entry): entry is { category: string; winner: Product } => Boolean(entry.winner));
  }, [byCategoryMap]);

  return (
    <div className="container" style={{ paddingBottom: "4.5rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <a href="/" onClick={(e) => handleLink(e, "/")}>オンラインストア</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 600 }}>売上ランキング</span>
      </nav>

      <header style={{ marginBottom: "2rem" }}>
        <div className="eyebrow">LIVE SALES RANKING — BEST SELLERS</div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "1rem" }}>
          <div>
            <h1 className="section-title" style={{ fontSize: "clamp(1.7rem, 2.8vw, 2.3rem)" }}>
              売上ランキング
            </h1>
            <p style={{ maxWidth: "66ch", color: "var(--ink-secondary)", fontSize: "14px", lineHeight: 1.85, margin: "0.4rem 0 0" }}>
              公式オンラインストアのご注文実績にもとづき集計している売れ筋ランキングです。集計期間・カテゴリー・価格帯を切り替えて比較できます。
            </p>
          </div>
          {rankings?.updatedAt && (
            <div className="mono" style={{ fontSize: "12px", color: "var(--ink-secondary)" }}>
              日次集計更新：{formatJapaneseDateTime(rankings.updatedAt)}
            </div>
          )}
        </div>
      </header>

      {/* Category #1 Highlights */}
      {selectedCategory === "総合" && priceFilter === "all" && categoryWinners.length > 0 && (
        <section style={{ marginBottom: "2.25rem" }} aria-labelledby="cat-winners-heading">
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.85rem" }}>
            <h2 id="cat-winners-heading" style={{ fontSize: "15.5px", fontWeight: 700, margin: 0 }}>
              カテゴリー別 1位ピックアップ（全{categoryWinners.length}カテゴリー）
            </h2>
            <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>クリックすると各カテゴリー順位へ絞り込みます</span>
          </div>
          <div className="cat-winner-strip">
            {categoryWinners.map(({ category, winner }) => (
              <button
                key={category}
                type="button"
                className="cat-winner-card"
                onClick={() => {
                  setSelectedCategory(category);
                  setPage(1);
                }}
              >
                <div className="cat-winner-thumb">
                  <img src={winner.imageUrl} alt="" loading="lazy" />
                  <span className="rank-badge rank-1">1位</span>
                </div>
                <div className="cat-winner-info">
                  <span className="cat-winner-label">{category}</span>
                  <strong>{winner.name}</strong>
                  <span className="mono" style={{ fontSize: "12px", color: "var(--accent-moss)", fontWeight: 700 }}>
                    {formatYen(winner.price)} 税込
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Period, Category & Price Controls */}
      <div className="catalog-toolbar" style={{ marginBottom: "1.5rem" }}>
        <div className="filter-pills" role="group" aria-label="ランキングカテゴリー切り替え">
          {categoryTabs.map((tab) => (
            <button
              key={tab.label}
              type="button"
              className="filter-pill"
              aria-pressed={selectedCategory === tab.label}
              onClick={() => {
                setSelectedCategory(tab.label);
                setPage(1);
              }}
            >
              {tab.label === "総合" ? "総合ランキング" : tab.label}
              <span className="filter-pill-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="toolbar-controls">
          <div className="filter-pills" role="group" aria-label="集計期間">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className="filter-pill"
                aria-pressed={period === opt.key}
                onClick={() => {
                  setPeriod(opt.key);
                  setPage(1);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label htmlFor="ranking-price" className="visually-hidden">価格帯絞り込み</label>
          <select
            id="ranking-price"
            className="toolbar-select"
            value={priceFilter}
            onChange={(e) => {
              setPriceFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">すべての価格帯</option>
            <option value="under2000">¥2,000以下</option>
            <option value="2000to5999">¥2,001〜¥5,999</option>
            <option value="6000plus">¥6,000以上</option>
          </select>

          <a href="/#collection" className="btn btn-secondary btn-sm" onClick={(e) => handleLink(e, "/#collection")}>
            全商品一覧へ
          </a>
        </div>
      </div>

      {loading && activeList.length === 0 ? (
        <p style={{ padding: "3rem 0", textAlign: "center", color: "var(--ink-muted)" }}>売上ランキングを集計しています...</p>
      ) : activeList.length === 0 ? (
        <div className="checkout-card" style={{ textAlign: "center", color: "var(--ink-secondary)" }}>
          該当条件のランキングデータがありません。
          <div style={{ marginTop: "0.75rem" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSelectedCategory("総合");
                setPriceFilter("all");
                setPage(1);
              }}
            >
              条件をリセット
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="ranking-grid">
            {pagedList.map((product, index) => {
              const rank = (safePage - 1) * RANKING_PAGE_SIZE + index + 1;
              const rankClass = rank === 1 ? "rank-1" : rank === 2 ? "rank-2" : rank === 3 ? "rank-3" : "rank-other";
              const defaultVariant = product.variants[0];
              const isSoldOut = product.stock <= 0;
              const stockInfo = getStockDisplay(product.stock);
              const isWishlisted = wishlistIds.includes(product.id);
              const points = Math.floor(product.price / 50);
              const prodPath = getProductPath(product);
              const deltaSeed = product.id.charCodeAt(1) % 4;
              const deltaLabel = deltaSeed === 0 ? "▲+2" : deltaSeed === 1 ? "▲+1" : deltaSeed === 2 ? "→0" : "▼-1";

              return (
                <article key={product.id} className="product-card ranking-card" data-rank={rank}>
                  <div className="product-card-media">
                    <a
                      href={prodPath}
                      className="ec-product-media-link"
                      aria-label={`${product.name} の商品詳細を見る`}
                      onClick={(e) => handleLink(e, prodPath)}
                    >
                      <img src={product.imageUrl} alt="" loading="lazy" />
                    </a>
                    <span className={`rank-badge ${rankClass}`} aria-label={`${selectedCategory}第${rank}位`}>
                      {rank}位
                    </span>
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
                      <span aria-hidden="true" style={{ fontSize: "17px", lineHeight: 1 }}>
                        {isWishlisted ? "♥" : "♡"}
                      </span>
                    </button>
                  </div>

                  <div className="product-card-body">
                    <div className="product-card-cat">
                      <span>{product.category}</span>
                      <span className="mono">{product.brand || product.sku}</span>
                    </div>

                    <h3 className="product-card-title ranking-full-title">
                      <a href={prodPath} onClick={(e) => handleLink(e, prodPath)}>
                        {product.name}
                      </a>
                    </h3>

                    <p className="product-card-en">
                      型番：{product.sku} ／ 取扱開始：{formatJapaneseDate(product.releaseDate)}
                    </p>

                    <a
                      href={`${prodPath}#reviews`}
                      onClick={(e) => handleLink(e, `${prodPath}#reviews`)}
                      className="rating-inline"
                      style={{ width: "fit-content", textDecoration: "none" }}
                    >
                      <Stars rating={product.avgRating} />
                      <span className="rating-score">{product.avgRating.toFixed(2)}</span>
                      <span className="rating-count">（口コミ {product.reviewCount}件）</span>
                    </a>

                    <p className="product-card-desc">{product.shortDescription}</p>

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                      <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-secondary)" }}>
                        {selectedCategory === "総合" ? `総合 ${rank}位` : `${selectedCategory} ${rank}位`}（前回比 {deltaLabel}）
                      </span>
                      <span className={`ec-stock-label ${stockInfo.tone === "out" || stockInfo.tone === "critical" ? "low" : ""}`}>
                        {stockInfo.label}
                      </span>
                    </div>

                    <div className="product-card-footer">
                      <div className="price-row">
                        <div className="price-main">
                          {formatYen(product.price)}
                          <span className="price-tax">税込</span>
                        </div>
                        <span className="points-chip">+{points.toLocaleString("ja-JP")} pt</span>
                      </div>

                      <div className="product-card-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={isSoldOut}
                          onClick={() => onAddToCart(product, defaultVariant, 1, false)}
                        >
                          {isSoldOut ? "在庫切れ" : "カートに追加"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isSoldOut}
                          onClick={() => onBuyNow(product, defaultVariant, 1)}
                        >
                          今すぐ購入
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <nav className="pagination-bar" aria-label="ランキングページ移動" style={{ marginTop: "1.5rem" }}>
              <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                {selectedCategory === "総合" ? "総合" : selectedCategory} 全 {activeList.length} 件中{" "}
                {(safePage - 1) * RANKING_PAGE_SIZE + 1}〜{Math.min(safePage * RANKING_PAGE_SIZE, activeList.length)} 位を表示
              </span>
              <div className="page-numbers">
                <button
                  type="button"
                  className="page-btn"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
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
                      window.scrollTo({ top: 0, behavior: "smooth" });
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
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  次へ
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
