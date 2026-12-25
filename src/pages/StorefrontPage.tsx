import { useMemo, useState } from "react";
import { Stars } from "../components/Stars";
import { COMPANY } from "../data/companyAndLegal";
import { formatJapaneseDate, formatYen } from "../lib/format";
import type { Product, ProductVariant } from "../types";

interface StorefrontPageProps {
  products: Product[];
  loading: boolean;
  acquiredCoupons: string[];
  wishlistIds: string[];
  firstCouponEligible: boolean;
  onAcquireCoupon: (code: string, message: string) => void;
  onToggleWishlist: (productId: string) => void;
  onNavigate: (path: string) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
}

const HERO_PICK_IDS = ["p07-hx100a", "p36-shera-airduster", "p37-midot-3in1", "p41-tbell-bone"];

export function StorefrontPage({
  products,
  loading,
  acquiredCoupons,
  wishlistIds,
  firstCouponEligible,
  onAcquireCoupon,
  onToggleWishlist,
  onNavigate,
  onAddToCart,
  onBuyNow,
}: StorefrontPageProps) {
  const [selectedCategory, setSelectedCategory] = useState("すべて");
  const [selectedBrand, setSelectedBrand] = useState("すべて");
  const [sortBy, setSortBy] = useState("recommended");
  const [query, setQuery] = useState("");
  const [rankingTab, setRankingTab] = useState("総合");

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

  const heroPicks = useMemo(() => {
    if (products.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    const picks = HERO_PICK_IDS.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
    return picks.length === 4 ? picks : products.slice(0, 4);
  }, [products]);

  const rankedOverall = useMemo(() => {
    return [...products].sort(
      (a, b) => b.salesCount - a.salesCount || b.avgRating - a.avgRating || a.sortOrder - b.sortOrder
    );
  }, [products]);

  const rankingPreviewItems = useMemo(() => {
    const pool =
      rankingTab === "総合"
        ? rankedOverall
        : rankedOverall.filter((p) => p.category === rankingTab);
    return pool.slice(0, 6);
  }, [rankedOverall, rankingTab]);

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
        p.category.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q)
      );
    });

    list = [...list];
    if (sortBy === "ranking") {
      list.sort((a, b) => b.salesCount - a.salesCount || b.avgRating - a.avgRating);
    } else if (sortBy === "reviews") list.sort((a, b) => b.reviewCount - a.reviewCount);
    else if (sortBy === "rating") list.sort((a, b) => b.avgRating - a.avgRating);
    else if (sortBy === "price_asc") list.sort((a, b) => a.price - b.price);
    else if (sortBy === "price_desc") list.sort((a, b) => b.price - a.price);
    else if (sortBy === "newest") list.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
    else list.sort((a, b) => a.sortOrder - b.sortOrder);

    return list;
  }, [products, selectedCategory, selectedBrand, sortBy, query]);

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
  };

  return (
    <div>
      {/* Commercial EC Hero with Real Flagship Product Showcase */}
      <section className="hero-section">
        <div className="container">
          <div className="hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">MONO FIELD — OFFICIAL ONLINE SELECT STORE</div>
              <h1 className="hero-title">
                暮らしと仕事の定番を、
                <br />
                確かな検品と適正価格で。
              </h1>
              <p className="hero-lead">
                株式会社Mono FIELDは、オーディオ・GaN充電器・モバイルバッテリー・PC周辺機器・記録メディアから生活家電・SHERA日用品まで、実機検証と法令適合確認を通過した定番アイテムを適正価格でお届けするオンライン専門のセレクトECストアです。
              </p>
              <div className="hero-actions">
                <a href="#collection" className="btn btn-primary">
                  商品ラインナップを見る
                </a>
                <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/ranking")}>
                  売上ランキングを見る
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => onNavigate("/company")}>
                  会社概要・運営体制
                </button>
              </div>
              <div className="hero-meta-row">
                <div className="hero-meta-item">
                  <strong>¥3,000+ FREE SHIP</strong>
                  <span>税込3,000円以上送料無料</span>
                </div>
                <div className="hero-meta-item">
                  <strong>50 YEN = 1 PT</strong>
                  <span>50円ごとに1ポイント付与</span>
                </div>
                <div className="hero-meta-item">
                  <strong>SAME-DAY DISPATCH</strong>
                  <span>平日14時迄の決済で当日出荷</span>
                </div>
              </div>
            </div>

            <div className="hero-showcase" aria-label="注目ピックアップ製品">
              {heroPicks.length > 0 ? (
                <div className="hero-mosaic">
                  {heroPicks.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="hero-mosaic-card"
                      onClick={() => onNavigate(`/products/${item.id}`)}
                    >
                      <div className="hero-mosaic-img">
                        <img src={item.imageUrl} alt={item.name} fetchPriority="high" />
                      </div>
                      <div className="hero-mosaic-meta">
                        <span className="hero-mosaic-brand">{item.brand}</span>
                        <strong>{item.name}</strong>
                        <span className="mono">{formatYen(item.price)}</span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="hero-mosaic-skeleton">ラインナップを読み込んでいます...</div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Obtainable ¥1,000 OFF Coupon Strip + First-order ¥150 OFF notice */}
      <section className="coupon-strip" aria-label="オンラインストア限定クーポン">
        <div className="container coupon-strip-inner">
          <div className="coupon-strip-left">
            <span className="coupon-tag">ONLINE COUPON</span>
            <div className="coupon-text">
              <strong>税込 6,000円以上のご注文で使える 1,000円OFF クーポン</strong>
              <small>
                常時値引き販売は実施しておりません。
                {firstCouponEligible
                  ? "初回ご注文時は1回限りの150円OFFクーポンもカートで自動選択可能です。"
                  : ""}
                （メルマガ登録特典は3%OFF／他クーポン併用不可）
              </small>
            </div>
          </div>

          <div className="coupon-strip-right">
            <span className="coupon-code-pill" aria-label="クーポンコード MF1000">
              MF1000
            </span>
            <button
              type="button"
              id="acquire-mf1000-btn"
              className={`btn btn-sm ${hasMf1000 ? "btn-accent" : "btn-primary"}`}
              onClick={handleGetMf1000}
            >
              {hasMf1000 ? "取得済み（カートで適用可）" : "1,000円OFFクーポンを取得"}
            </button>
          </div>
        </div>
      </section>

      {/* Live Sales Ranking Showcase */}
      {!loading && rankedOverall.length > 0 && (
        <section id="ranking-preview" className="section section-bordered" aria-labelledby="store-ranking-heading">
          <div className="container">
            <div className="section-header">
              <div>
                <div className="eyebrow">BEST SELLERS — LIVE SALES RANKING</div>
                <h2 id="store-ranking-heading" className="section-title">
                  売上ランキング
                </h2>
                <p className="section-subtitle">
                  ご注文実績をもとに自動集計している売れ筋アイテムです。カテゴリー別の人気定番品を比較いただけます。
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate("/ranking")}
              >
                ランキングをすべて見る →
              </button>
            </div>

            <div className="filter-pills" role="group" aria-label="売上ランキング カテゴリー切替" style={{ marginBottom: "1.5rem" }}>
              <button
                type="button"
                className="filter-pill"
                aria-pressed={rankingTab === "総合"}
                onClick={() => setRankingTab("総合")}
              >
                総合 TOP 6
              </button>
              {categories
                .filter((c) => c.label !== "すべて")
                .map((cat) => (
                  <button
                    key={cat.label}
                    type="button"
                    className="filter-pill"
                    aria-pressed={rankingTab === cat.label}
                    onClick={() => setRankingTab(cat.label)}
                  >
                    {cat.label}
                  </button>
                ))}
            </div>

            <div className="ranking-grid">
              {rankingPreviewItems.map((product, idx) => {
                const rank = idx + 1;
                const rankClass = rank === 1 ? "rank-1" : rank === 2 ? "rank-2" : rank === 3 ? "rank-3" : "rank-other";
                const defaultVariant = product.variants[0];
                const isWishlisted = wishlistIds.includes(product.id);
                const points = Math.floor(product.price / 50);

                return (
                  <article key={product.id} className="product-card ranking-card">
                    <div
                      className="product-card-media"
                      onClick={() => onNavigate(`/products/${product.id}`)}
                    >
                      <img src={product.imageUrl} alt={product.name} loading="lazy" />
                      <span className={`rank-badge ${rankClass}`}>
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

                      <h3 className="product-card-title">
                        <button type="button" onClick={() => onNavigate(`/products/${product.id}`)}>
                          {product.name}
                        </button>
                      </h3>

                      <button
                        type="button"
                        onClick={() => onNavigate(`/products/${product.id}#reviews`)}
                        className="rating-inline"
                        style={{ background: "none", border: "none", padding: 0, width: "fit-content" }}
                      >
                        <Stars rating={product.avgRating} />
                        <span className="rating-score">{product.avgRating.toFixed(2)}</span>
                        <span className="rating-count">（口コミ {product.reviewCount}件）</span>
                      </button>

                      <div className="product-card-footer">
                        <div className="price-row">
                          <div className="price-main">
                            {formatYen(product.price)}
                            <span className="price-tax">税込</span>
                          </div>
                          <span className="points-chip">{points.toLocaleString("ja-JP")} pt</span>
                        </div>

                        <div className="product-card-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onAddToCart(product, defaultVariant, 1, true)}
                          >
                            カートに追加
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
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
          </div>
        </section>
      )}

      {/* Full Product Catalog */}
      <section id="collection" className="section section-bordered">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="eyebrow">ALL PRODUCTS CATALOG</div>
              <h2 className="section-title">取扱商品一覧</h2>
              <p className="section-subtitle">
                全品消費税込みの総額表示です。各商品ページにて仕様写真・製品詳細と、発売以降に寄せられた購入者レビューを全件公開しています。
              </p>
            </div>
            <div className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
              表示中：{filteredProducts.length} / {products.length} 商品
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
                  onClick={() => setSelectedCategory(cat.label)}
                >
                  {cat.label}
                  <span className="filter-pill-count">{cat.count}</span>
                </button>
              ))}
            </div>

            <div className="toolbar-controls">
              <label htmlFor="catalog-brand" className="visually-hidden">
                ブランド絞り込み
              </label>
              <select
                id="catalog-brand"
                className="toolbar-select"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
              >
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b === "すべて" ? "すべてのブランド" : `ブランド：${b}`}
                  </option>
                ))}
              </select>

              <label htmlFor="catalog-search" className="visually-hidden">
                商品を検索
              </label>
              <input
                id="catalog-search"
                type="search"
                className="toolbar-input"
                placeholder="商品名・ブランド・型番で検索..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />

              <label htmlFor="catalog-sort" className="visually-hidden">
                並び替え
              </label>
              <select
                id="catalog-sort"
                className="toolbar-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="recommended">おすすめ順</option>
                <option value="ranking">売上ランキング順（人気順）</option>
                <option value="reviews">口コミ件数が多い順</option>
                <option value="rating">評価が高い順</option>
                <option value="newest">発売日が新しい順</option>
                <option value="price_asc">価格が安い順</option>
                <option value="price_desc">価格が高い順</option>
              </select>
            </div>
          </div>

          {loading ? (
            <p style={{ padding: "3rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
              商品カタログを読み込んでいます...
            </p>
          ) : filteredProducts.length === 0 ? (
            <div style={{ padding: "3rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
              <p style={{ margin: "0 0 1rem" }}>条件に一致する商品が見つかりませんでした。</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                絞り込み条件をリセット
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {filteredProducts.map((product) => {
                const defaultVariant = product.variants[0];
                const showExactStock = product.stock < 100;
                const isLowStock = product.stock <= 10;
                const isWishlisted = wishlistIds.includes(product.id);
                const points = Math.floor(product.price / 50);

                return (
                  <article key={product.id} className="product-card" data-product-id={product.id}>
                    <div
                      className="product-card-media"
                      onClick={() => onNavigate(`/products/${product.id}`)}
                    >
                      <img src={product.imageUrl} alt={product.name} loading="lazy" />
                      <span className="product-card-sku">{product.brand || product.sku}</span>
                      <span className={`product-card-stock ${isLowStock ? "low" : ""}`}>
                        {showExactStock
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
                        <span className="mono">{formatJapaneseDate(product.releaseDate)} 発売</span>
                      </div>

                      <h3 className="product-card-title">
                        <button type="button" onClick={() => onNavigate(`/products/${product.id}`)}>
                          {product.name}
                        </button>
                      </h3>
                      <p className="product-card-en">
                        {product.sku} — {product.englishName}
                      </p>

                      <button
                        type="button"
                        onClick={() => onNavigate(`/products/${product.id}#reviews`)}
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
                          {product.images.length > 1 ? `写真・仕様図 ${product.images.length}枚` : "国内検品済"}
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
                            onClick={() => onNavigate(`/products/${product.id}`)}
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
                            onClick={() => onAddToCart(product, defaultVariant, 1, true)}
                          >
                            カートに追加
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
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
      </section>

      {/* EC Operational Pillars */}
      <section className="section section-bordered">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="eyebrow">MONO FIELD EC STANDARDS</div>
              <h2 className="section-title">オンライン専門ECとしての品質基準</h2>
              <p className="section-subtitle">
                実店舗コストを抑えたオンライン専業体制により、法令適合確認・検品品質・当日出荷・国内直通サポートへ投資しています。
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("/company")}>
              会社概要・法令遵守体制を見る
            </button>
          </div>

          <div className="craft-grid">
            {COMPANY.ecPillars.map((p) => (
              <div key={p.code} className="craft-card">
                <span className="craft-region">{p.code}</span>
                <h3>{p.title}</h3>
                <p>{p.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Authorized Brand Portfolio */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="eyebrow">CURATED BRAND LINEUP</div>
              <h2 className="section-title">正規取扱ブランド・カテゴリー体制</h2>
              <p className="section-subtitle">
                電気用品安全法（PSE）・電波法（技適）・食品衛生法などの国内基準に適合した正規流通品のみを取り扱っています。
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("/support")}>
              ヘルプセンター・サポート窓口
            </button>
          </div>

          <div className="craft-grid">
            {COMPANY.authorizedBrands.map((b) => (
              <div key={b.group} className="craft-card">
                <span className="craft-region">{b.group}</span>
                <h3>{b.brands}</h3>
                <p>{b.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Commercial Trust Strip */}
      <section className="trust-strip" aria-label="ご利用案内・保証体制">
        <div className="container">
          <div className="trust-grid">
            <div className="trust-item">
              <h3>税込3,000円以上で全国送料無料</h3>
              <p>ヤマト運輸宅急便で全国へお届け。平日14時までの決済完了で当日出荷に対応しています。</p>
            </div>
            <div className="trust-item">
              <h3>Googleログインで再入力不要＆ポイント連携</h3>
              <p>4種決済・50円＝1pt還元。ログイン購入ならお届け先や決済情報・履歴・欲しいものリストを自動保存します。</p>
            </div>
            <div className="trust-item">
              <h3>30日間未使用返品 &amp; 1年間国内店舗保証</h3>
              <p>未開封・未使用品は到着後30日以内の返品に対応。初期不良（14日以内）は当社送料負担で即時交換。</p>
            </div>
            <div className="trust-item">
              <h3>自社専任オペレーター直通サポート</h3>
              <p>
                TEL <span className="mono">{COMPANY.contact.supportPhone}</span>（平日10:00〜18:00）。仕様確認から交換・領収書発行まで一貫対応。
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
