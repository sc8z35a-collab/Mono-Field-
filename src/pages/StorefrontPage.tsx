import { useMemo, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { formatJapaneseDate, formatYen } from "../lib/format";
import type { Product, ProductVariant } from "../types";
import { Stars } from "../components/Stars";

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
  const [sortBy, setSortBy] = useState("recommended");
  const [query, setQuery] = useState("");

  const categories = useMemo(() => {
    const set = new Set<string>(["すべて"]);
    for (const p of products) set.add(p.category);
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (selectedCategory !== "すべて" && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.englishName.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q)
      );
    });

    list = [...list];
    if (sortBy === "reviews") list.sort((a, b) => b.reviewCount - a.reviewCount);
    else if (sortBy === "rating") list.sort((a, b) => b.avgRating - a.avgRating);
    else if (sortBy === "price_asc") list.sort((a, b) => a.price - b.price);
    else if (sortBy === "price_desc") list.sort((a, b) => b.price - a.price);
    else if (sortBy === "newest") list.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
    else list.sort((a, b) => a.sortOrder - b.sortOrder);

    return list;
  }, [products, selectedCategory, sortBy, query]);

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

  return (
    <div>
      {/* Editorial Hero */}
      <section className="hero-section">
        <div className="container">
          <div className="hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">TOKYO AOBADAI DESIGN STUDIO — EST. 2023</div>
              <h1 className="hero-title">
                静寂を携え、
                <br />
                都市と自然の境界を行き来する。
              </h1>
              <p className="hero-lead">
                株式会社Mono FIELDは、豊岡・燕・諏訪・かほくの国内専門工房と協業し、過剰な装飾を削ぎ落とした5つの定番プロダクトを設計・製造しています。すべての製品に2年間品質保証と国内リペア体制を備えています。
              </p>
              <div className="hero-actions">
                <a href="#collection" className="btn btn-primary">
                  コレクションを見る（全5製品）
                </a>
                <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/company")}>
                  会社概要・青葉台スタジオ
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
                  <strong>2-YEAR WARRANTY</strong>
                  <span>全製品2年間品質保証</span>
                </div>
              </div>
            </div>

            <div className="hero-media">
              <img
                src="/images/hero-monofield.jpg"
                alt="Mono FIELD プロダクトコレクション：KAGEROUアルミランタン、チタニウムボトル、モジュラースリングパック、CNCアルミデスクオーガナイザー"
                fetchPriority="high"
              />
              <div className="hero-media-caption">COLLECTION 2024–2026 ／ MF-01 — MF-05</div>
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
                通年セールは実施しておりません。{firstCouponEligible ? "初回ご注文時は1回限りの150円OFFクーポンもカートで自動選択可能です。" : ""}（メルマガ登録特典は3%OFF／他クーポン併用不可）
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

      {/* Product Catalog (Exactly 5 Flagship Products) */}
      <section id="collection" className="section section-bordered">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="eyebrow">COLLECTION</div>
              <h2 className="section-title">プロダクト一覧</h2>
              <p className="section-subtitle">
                全5製品、消費税込みの定価販売です。各製品ページにて発売以降に寄せられた購入者レビューを全件公開しています。
              </p>
            </div>
            <div className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
              表示中：{filteredProducts.length} / {products.length} 製品
            </div>
          </div>

          <div className="catalog-toolbar">
            <div className="filter-pills" role="group" aria-label="カテゴリ絞り込み">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className="filter-pill"
                  aria-pressed={selectedCategory === cat}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="toolbar-controls">
              <label htmlFor="catalog-search" className="visually-hidden">
                製品を検索
              </label>
              <input
                id="catalog-search"
                type="search"
                className="toolbar-input"
                placeholder="型番・製品名で検索..."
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
              製品カタログを読み込んでいます...
            </p>
          ) : filteredProducts.length === 0 ? (
            <p style={{ padding: "3rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
              条件に一致する製品が見つかりませんでした。
            </p>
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
                      <span className="product-card-sku">{product.sku}</span>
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
                      <p className="product-card-en">{product.englishName}</p>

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

                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                        <div className="swatch-row" aria-label="展開カラー・仕様" style={{ marginTop: 0 }}>
                          {product.variants.slice(0, 4).map((v) => (
                            <span
                              key={v.code}
                              className="swatch-dot"
                              style={{ backgroundColor: v.hex }}
                              title={v.label}
                            />
                          ))}
                          <span style={{ fontSize: "11.5px", color: "var(--ink-muted)", marginLeft: "0.2rem" }}>
                            {product.variants.length}仕様
                          </span>
                        </div>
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

      {/* Japanese Craftsmanship & Partner Workshops */}
      <section className="section section-bordered">
        <div className="container">
          <div className="section-header">
            <div>
              <div className="eyebrow">DOMESTIC MANUFACTURING</div>
              <h2 className="section-title">国内4産地の専門工房とともに作る</h2>
              <p className="section-subtitle">
                素材ごとに最適化した産地工場と直接契約し、部品単体の供給と長期修理体制を維持しています。
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("/company")}>
              製造パートナー・会社概要を見る
            </button>
          </div>

          <div className="craft-grid">
            {COMPANY.partners.map((p) => (
              <div key={p.region} className="craft-card">
                <span className="craft-region">{p.region}</span>
                <h3>{p.craft}</h3>
                <p>{p.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Aobadai Flagship Studio */}
      <section className="section">
        <div className="container">
          <div className="showroom-split">
            <div className="showroom-split-img">
              <img
                src="/images/atelier-studio.jpg"
                alt="Mono FIELD 青葉台デザインスタジオおよび直営ショールーム内観"
                loading="lazy"
              />
            </div>
            <div className="showroom-split-content">
              <div className="eyebrow">FLAGSHIP SHOWROOM</div>
              <h2 className="section-title" style={{ marginTop: 0 }}>
                {COMPANY.showroom.name}
              </h2>
              <p style={{ margin: 0, fontSize: "13.8px", color: "var(--ink-secondary)", lineHeight: 1.85 }}>
                東京・目黒区青葉台の本社1階にて、全5製品の実物展示・サイズ試着・修理相談を承っております。画面越しでは伝わりにくいチタンの軽さやアルミ削り出しの質感、3層シェルの袖通しを実際にお確かめいただけます。
              </p>
              <div style={{ fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
                <div>
                  <strong>所在地：</strong>
                  {COMPANY.showroom.postal} {COMPANY.showroom.address}
                </div>
                <div>
                  <strong>アクセス：</strong>
                  {COMPANY.hq.access}
                </div>
                <div>
                  <strong>営業時間：</strong>
                  {COMPANY.showroom.hours}
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "0.4rem" }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate("/company")}>
                  アクセス・会社概要を見る
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("/support")}>
                  ヘルプ・サポート窓口
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Commercial Trust Strip */}
      <section className="trust-strip" aria-label="ご利用案内・保証体制">
        <div className="container">
          <div className="trust-grid">
            <div className="trust-item">
              <h3>税込3,000円以上で国内送料無料</h3>
              <p>千葉湾岸フルフィルメントセンターよりヤマト運輸宅急便で発送。平日14時迄のご注文は当日出荷。</p>
            </div>
            <div className="trust-item">
              <h3>50円で1ポイント＆4種決済対応</h3>
              <p>クレジットカード・PayPay・銀行振込（三菱UFJ銀行）・コンビニ支払い対応。Googleログインで履歴・ポイント自動連携。</p>
            </div>
            <div className="trust-item">
              <h3>30日間返品対応 &amp; 2年間品質保証</h3>
              <p>未使用品は到着後30日以内の返品・サイズ交換が可能。初期不良は当社送料負担で即時交換。</p>
            </div>
            <div className="trust-item">
              <h3>国内オペレーター直通サポート</h3>
              <p>
                TEL <span className="mono">{COMPANY.contact.supportPhone}</span>（平日10:00〜18:00）。製品選定から修理受付まで自社スタッフが対応。
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
