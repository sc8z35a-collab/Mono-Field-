import { useEffect, useMemo, useState } from "react";
import { Stars } from "../components/Stars";
import { fetchRankings } from "../lib/api";
import { formatJapaneseDate, formatJapaneseDateTime, formatYen } from "../lib/format";
import type { Product, ProductVariant, RankingsResponse } from "../types";

interface RankingPageProps {
  products: Product[];
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  onNavigate: (path: string) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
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
  const [selectedCategory, setSelectedCategory] = useState<string>("総合");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchRankings()
      .then((data) => {
        if (!cancelled) setRankings(data);
      })
      .catch(() => {
        // fallback to client-side sorting from products prop
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const overallList = useMemo(() => {
    if (rankings?.overall && rankings.overall.length > 0) return rankings.overall;
    return [...products].sort(
      (a, b) => b.salesCount - a.salesCount || b.avgRating - a.avgRating || a.sortOrder - b.sortOrder
    );
  }, [rankings, products]);

  const byCategoryMap = useMemo(() => {
    if (rankings?.byCategory && Object.keys(rankings.byCategory).length > 0) {
      return rankings.byCategory;
    }
    const map: Record<string, Product[]> = {};
    for (const p of overallList) {
      if (!map[p.category]) map[p.category] = [];
      map[p.category].push(p);
    }
    return map;
  }, [rankings, overallList]);

  const categoryTabs = useMemo(() => {
    return [
      { label: "総合", count: overallList.length },
      ...Object.entries(byCategoryMap).map(([label, list]) => ({
        label,
        count: list.length,
      })),
    ];
  }, [overallList, byCategoryMap]);

  const activeList = useMemo(() => {
    if (selectedCategory === "総合") return overallList;
    return byCategoryMap[selectedCategory] || [];
  }, [selectedCategory, overallList, byCategoryMap]);

  const categoryWinners = useMemo(() => {
    return Object.entries(byCategoryMap)
      .map(([category, list]) => ({ category, winner: list[0] }))
      .filter((entry): entry is { category: string; winner: Product } => Boolean(entry.winner));
  }, [byCategoryMap]);

  return (
    <div className="container" style={{ paddingBottom: "4.5rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>
          オンラインストア
        </button>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
          売上ランキング
        </span>
      </nav>

      <header style={{ marginBottom: "2.25rem" }}>
        <div className="eyebrow">LIVE SALES RANKING — BEST SELLERS</div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "1rem",
          }}
        >
          <div>
            <h1 className="section-title" style={{ fontSize: "clamp(1.7rem, 2.8vw, 2.35rem)" }}>
              売上ランキング
            </h1>
            <p style={{ maxWidth: "66ch", color: "var(--ink-secondary)", fontSize: "14px", lineHeight: 1.85, margin: "0.4rem 0 0" }}>
              公式オンラインストアでのご注文実績にもとづき自動集計している売れ筋ランキングです。総合順位のほか、各カテゴリー別の人気アイテムを比較しながらそのままご購入いただけます。
            </p>
          </div>
          {rankings?.updatedAt && (
            <div className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
              集計更新：{formatJapaneseDateTime(rankings.updatedAt)}
            </div>
          )}
        </div>
      </header>

      {/* Category #1 Highlights Strip */}
      {selectedCategory === "総合" && categoryWinners.length > 0 && (
        <section style={{ marginBottom: "2.75rem" }} aria-labelledby="cat-winners-heading">
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "0.9rem" }}>
            <h2 id="cat-winners-heading" style={{ fontSize: "15px", fontWeight: 600, margin: 0 }}>
              カテゴリー別 売上1位ピックアップ
            </h2>
            <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
              クリックすると各カテゴリー順位へ絞り込みます
            </span>
          </div>
          <div className="cat-winner-strip">
            {categoryWinners.map(({ category, winner }) => (
              <button
                key={category}
                type="button"
                className="cat-winner-card"
                onClick={() => setSelectedCategory(category)}
              >
                <div className="cat-winner-thumb">
                  <img src={winner.imageUrl} alt={winner.name} loading="lazy" />
                  <span className="rank-badge rank-1">1位</span>
                </div>
                <div className="cat-winner-info">
                  <span className="cat-winner-label">{category}</span>
                  <strong>{winner.name}</strong>
                  <span className="mono" style={{ fontSize: "12px", color: "var(--accent-moss)", fontWeight: 600 }}>
                    {formatYen(winner.price)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Category Filter Tabs */}
      <div className="catalog-toolbar" style={{ marginBottom: "1.75rem" }}>
        <div className="filter-pills" role="group" aria-label="ランキングカテゴリー切り替え">
          {categoryTabs.map((tab) => (
            <button
              key={tab.label}
              type="button"
              className="filter-pill"
              aria-pressed={selectedCategory === tab.label}
              onClick={() => setSelectedCategory(tab.label)}
            >
              {tab.label === "総合" ? "総合ランキング" : tab.label}
              <span className="filter-pill-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("/#collection")}>
          すべての商品カタログへ
        </button>
      </div>

      {loading && activeList.length === 0 ? (
        <p style={{ padding: "3rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
          売上ランキングを集計しています...
        </p>
      ) : activeList.length === 0 ? (
        <div className="checkout-card" style={{ textAlign: "center", color: "var(--ink-muted)" }}>
          該当カテゴリーのランキングデータがありません。
        </div>
      ) : (
        <div className="ranking-grid">
          {activeList.map((product, index) => {
            const rank = index + 1;
            const rankClass = rank === 1 ? "rank-1" : rank === 2 ? "rank-2" : rank === 3 ? "rank-3" : "rank-other";
            const defaultVariant = product.variants[0];
            const isSoldOut = product.stock <= 0;
            const showExactStock = !isSoldOut && product.stock < 100;
            const isLowStock = !isSoldOut && product.stock <= 10;
            const isWishlisted = wishlistIds.includes(product.id);
            const points = Math.floor(product.price / 50);
            const prodPath = `/products/${product.slug || product.id}`;

            return (
              <article key={product.id} className="product-card ranking-card" data-rank={rank}>
                <div
                  className="product-card-media"
                  onClick={() => onNavigate(prodPath)}
                >
                  <img src={product.imageUrl} alt={product.name} loading="lazy" />
                  <span className={`rank-badge ${rankClass}`} aria-label={`${selectedCategory}第${rank}位`}>
                    {rank}位
                  </span>
                  <span className={`product-card-stock ${isSoldOut || isLowStock ? "low" : ""}`}>
                    {isSoldOut
                      ? "SOLD OUT（在庫切れ）"
                      : showExactStock
                        ? isLowStock
                          ? `残りわずか（残り ${product.stock}点）`
                          : `残り在庫 ${product.stock}点`
                        : "在庫あり"}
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

                  <h3 className="product-card-title">
                    <button type="button" onClick={() => onNavigate(prodPath)}>
                      {product.name}
                    </button>
                  </h3>

                  <p className="product-card-en">
                    型番：{product.sku} ／ 取扱開始：{formatJapaneseDate(product.releaseDate)}
                  </p>

                  <button
                    type="button"
                    onClick={() => onNavigate(`${prodPath}#reviews`)}
                    className="rating-inline"
                    style={{ background: "none", border: "none", padding: 0, width: "fit-content" }}
                  >
                    <Stars rating={product.avgRating} />
                    <span className="rating-score">{product.avgRating.toFixed(2)}</span>
                    <span className="rating-count">（口コミ {product.reviewCount}件）</span>
                  </button>

                  <p className="product-card-desc">{product.shortDescription}</p>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "0.4rem",
                    }}
                  >
                    <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                      {selectedCategory === "総合" ? `総合 ${rank}位` : `${selectedCategory} ${rank}位`}
                    </span>
                    <span className="points-chip">{points.toLocaleString("ja-JP")} pt 付与</span>
                  </div>

                  <div className="product-card-footer">
                    <div className="price-row">
                      <div className="price-main">
                        {formatYen(product.price)}
                        <span className="price-tax">税込</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(prodPath)}
                        style={{
                          background: "none",
                          border: "none",
                          fontSize: "12px",
                          color: "var(--ink-secondary)",
                          textDecoration: "underline",
                          textUnderlineOffset: "3px",
                        }}
                      >
                        詳細・全レビュー
                      </button>
                    </div>

                    <div className="product-card-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={isSoldOut}
                        onClick={() => onAddToCart(product, defaultVariant, 1, true)}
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
      )}
    </div>
  );
}
