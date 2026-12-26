import type { ApiEnv } from "../server/api";
import { applySecurityHeaders } from "../server/security";

interface PagesMiddlewareContext {
  request: Request;
  env: ApiEnv;
  next: () => Promise<Response>;
}

const KNOWN_EXACT_ROUTES = new Set([
  "/",
  "/ranking",
  "/company",
  "/support",
  "/orders",
  "/account",
  "/checkout",
  "/admin",
  "/muse",
  "/compliance/safety",
  "/compliance/board",
  "/legal/tokushoho",
  "/legal/terms",
  "/legal/privacy",
  "/legal/returns",
  "/legal/shipping",
  "/legal/security",
  "/legal/accessibility",
  "/accessibility",
]);

const NOINDEX_ROUTES = new Set(["/admin", "/orders", "/account", "/checkout"]);

const ROUTE_META: Record<string, { title: string; description: string }> = {
  "/": {
    title: "Mono FIELD 公式オンラインストア | オーディオ・電源・PC周辺機器・生活家電・キッチン・日用品",
    description:
      "株式会社Mono FIELD公式オンラインストア。オーディオ、電源・バッテリー、PC周辺機器・記録メディア、生活家電・計測機器、キッチン・テーブルウェア、生活雑貨・文具まで厳選アイテムをお届け。対象電気・無線・食品接触製品の法令適合確認済、税込3,000円以上送料無料。",
  },
  "/ranking": {
    title: "売上ランキング | Mono FIELD 公式オンラインストア",
    description: "Mono FIELDの総合・カテゴリー別リアルタイム売上ランキング。期間・販売数・評価を比較してそのまま購入できます。",
  },
  "/company": {
    title: "会社概要・運営体制 | 株式会社Mono FIELD",
    description: "株式会社Mono FIELDの会社概要、経営陣・組織体制、適格請求書登録番号（T5011001154829）、物流・法令遵守体制を公開しています。",
  },
  "/support": {
    title: "ヘルプセンター・お客様サポート | Mono FIELD",
    description: "自社専任オペレーター直通のお電話窓口（03-6412-8840）、FAQ検索、24時間お問い合わせフォームをご案内します。",
  },
  "/orders": {
    title: "ご注文照会・配送追跡・キャンセル・返品申請 | Mono FIELD",
    description: "ご注文番号とメールアドレスの2要素照合から配送状況、ヤマト追跡番号、キャンセル、返品・1年間保証申請、領収書発行が行えます。",
  },
  "/account": {
    title: "マイページ（Googleアカウント連携） | Mono FIELD",
    description: "Googleログイン連携によるポイント残高、購入履歴、閲覧履歴、欲しいものリスト、保存済み住所・MCP連携トークンの管理ページ。",
  },
  "/checkout": {
    title: "ご注文手続き・お支払い | Mono FIELD",
    description: "お届け先入力・配送日時指定・クーポン・ポイント利用・お支払い手続き。",
  },
  "/admin": {
    title: "運営管理コンソール（OMS・WMS・RMA） | Mono FIELD",
    description: "株式会社Mono FIELD 運営担当者向け受注・在庫・返品・監査管理コンソール。",
  },
  "/muse": {
    title: "Museモード・低トークンMCPサーバー接続ガイド | Mono FIELD",
    description: "Meta Muse対応の超軽量MuseモードおよびリモートStreamable HTTP MCPサーバー（MCP 2025-03-26準拠）接続ガイド。",
  },
  "/compliance/safety": {
    title: "製品安全への取り組み（PSE・技適・リコール照会） | Mono FIELD",
    description: "電気用品安全法（PSE）・電波法（技適）・食品衛生法の適合確認状況、自主点検報告、24時間安全報告窓口。",
  },
  "/compliance/board": {
    title: "社外掲示板（公開ご意見・改善ボード） | Mono FIELD",
    description: "お客様・取引先とMono FIELD担当部門が公開で意見交換・製品安全確認を行う社外掲示板。",
  },
  "/legal/tokushoho": {
    title: "特定商取引法に基づく表記 | Mono FIELD",
    description: "株式会社Mono FIELDの特定商取引法に基づく表記、配送料（沖縄・離島含む）、支払方法・期限、返品・キャンセル規定。",
  },
  "/legal/terms": {
    title: "ご利用規約（全14条） | Mono FIELD",
    description: "Mono FIELD公式オンラインストアのご利用規約（誤価格取消・ポイント・クーポン・消費者契約法準拠）。",
  },
  "/legal/privacy": {
    title: "プライバシーポリシー（個人情報保護方針） | Mono FIELD",
    description: "株式会社Mono FIELDの個人情報保護方針、保有期間・Cookie一覧、開示・削除請求窓口。",
  },
  "/legal/returns": {
    title: "返品・交換・キャンセル・1年間店舗保証ポリシー | Mono FIELD",
    description: "初期不良14日以内全額当社負担交換・返金、30日間未開封返品、電気製品1年間国内店舗保証の詳細規定。",
  },
  "/legal/shipping": {
    title: "ご利用ガイド（配送・送料・決済・ポイント・クーポン） | Mono FIELD",
    description: "割引後税込3,000円以上全国送料無料、営業日14時当日出荷、4種決済方法、50円=1pt付与・1pt=1円利用ガイド。",
  },
  "/legal/security": {
    title: "情報セキュリティ基本方針 | Mono FIELD",
    description: "TLS 1.3暗号化、CVV非保存、CSP/CSRF対策、レート制限、権限管理・不変監査ログ、CSIRT脆弱性報告窓口。",
  },
  "/legal/accessibility": {
    title: "ウェブアクセシビリティ方針（JIS X 8341-3:2016） | Mono FIELD",
    description: "株式会社Mono FIELDのウェブアクセシビリティ方針、適合レベルAA目標、対応状況、聴覚障害者向け代替連絡手段。",
  },
  "/accessibility": {
    title: "ウェブアクセシビリティ方針（JIS X 8341-3:2016） | Mono FIELD",
    description: "株式会社Mono FIELDのウェブアクセシビリティ方針、適合レベルAA目標、対応状況、代替連絡手段。",
  },
};

const ASSET_EXTENSION_RE =
  /\.(js|mjs|cjs|css|map|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|eot|json|xml|txt|webmanifest|rss|atom|pdf|zip)$/i;

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

function rewriteHtmlMeta(
  response: Response,
  status: number,
  meta: {
    title: string;
    description: string;
    canonicalUrl: string;
    ogType: string;
    ogImage: string;
    jsonLd?: Record<string, unknown>;
    noindex?: boolean;
  }
): Response {
  const headers = new Headers(response.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  // Prevent stale SPA HTML shell pointing at older hashed CSS/JS after deploy
  headers.set("Cache-Control", "no-cache, must-revalidate");
  headers.delete("Content-Length");

  const rewriter = new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(meta.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute("content", meta.description);
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute("href", meta.canonicalUrl);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute("content", meta.title);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute("content", meta.description);
      },
    })
    .on('meta[property="og:type"]', {
      element(el) {
        el.setAttribute("content", meta.ogType);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute("content", meta.canonicalUrl);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute("content", meta.ogImage);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute("content", meta.title);
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute("content", meta.description);
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute("content", meta.ogImage);
      },
    });

  if (meta.jsonLd) {
    rewriter.on('script[id="mf-ld-json"]', {
      element(el) {
        el.setInnerContent(escapeJsonLd(meta.jsonLd), { html: true });
      },
    });
  }

  if (meta.noindex) {
    rewriter.on("head", {
      element(el) {
        el.append(`<meta name="robots" content="${escapeAttr("noindex, nofollow")}" />`, { html: true });
      },
    });
  }

  const transformed = rewriter.transform(
    new Response(response.body, {
      status,
      headers,
    })
  );
  return applySecurityHeaders(transformed, { noindex: meta.noindex });
}

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // 1. Let API, MCP, llms.txt, sitemap.xml, and .well-known/mcp.json handle themselves directly
  if (
    path.startsWith("/api/") ||
    path === "/mcp" ||
    path === "/llms.txt" ||
    path === "/sitemap.xml" ||
    path === "/.well-known/mcp.json"
  ) {
    return context.next();
  }

  // 2. Trailing-slash normalization (including /mcp/ -> /mcp)
  if (path.length > 1 && path.endsWith("/")) {
    const cleanPath = path.replace(/\/+$/, "");
    return Response.redirect(`${url.origin}${cleanPath}${url.search}`, 308);
  }

  // 3. Static assets & known files: let Cloudflare Pages CDN serve natively (preserves Range, HEAD Content-Length, ETag & public/_headers!)
  if (
    path.startsWith("/assets/") ||
    path.startsWith("/images/") ||
    path === "/favicon.ico" ||
    path === "/favicon.svg" ||
    path === "/apple-touch-icon.png" ||
    path === "/manifest.webmanifest" ||
    path === "/og-image.svg" ||
    path === "/robots.txt" ||
    path === "/.well-known/security.txt"
  ) {
    const res = await context.next();
    const ct = (res.headers.get("Content-Type") || "").toLowerCase();
    // If Cloudflare Pages SPA fallback returned index.html for a missing static asset (e.g., .map / unknown file), return real 404!
    if (ct.includes("text/html")) {
      return applySecurityHeaders(
        new Response("Not Found", {
          status: 404,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Length": "9",
            "Cache-Control": "no-store",
          },
        }),
        { noindex: true }
      );
    }
    return res;
  }

  // 4. Any other path with a static/data file extension that wasn't a real file -> real 404 (not SPA HTML 200!)
  if (ASSET_EXTENSION_RE.test(path)) {
    const res = await context.next();
    const ct = (res.headers.get("Content-Type") || "").toLowerCase();
    if (ct.includes("text/html")) {
      return applySecurityHeaders(
        new Response("Not Found", {
          status: 404,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Length": "9",
            "Cache-Control": "no-store",
          },
        }),
        { noindex: true }
      );
    }
    return res;
  }

  // 5. Case normalization redirect for SPA routes (e.g. /Ranking -> /ranking, /Products/... -> /products/...)
  if (path !== path.toLowerCase()) {
    return Response.redirect(`${url.origin}${path.toLowerCase()}${url.search}`, 308);
  }

  // 6. Resolve SPA route status & dynamic SEO / OGP / JSON-LD metadata
  const baseResponse = await context.next();
  const canonicalOrigin = "https://mono-field.pages.dev";

  if (KNOWN_EXACT_ROUTES.has(path)) {
    const info = ROUTE_META[path] || ROUTE_META["/"];
    return rewriteHtmlMeta(baseResponse, 200, {
      title: info.title,
      description: info.description,
      canonicalUrl: `${canonicalOrigin}${path}`,
      ogType: "website",
      ogImage: `${canonicalOrigin}/og-image.svg`,
      noindex: NOINDEX_ROUTES.has(path),
    });
  }

  // Product detail route: verify product exists in D1 and emit real Product JSON-LD + OGP (or HTTP 404 if missing!)
  const prodMatch = path.match(/^\/products\/([a-z0-9-]+)$/);
  if (prodMatch) {
    const slugOrId = prodMatch[1];
    try {
      const prod = await env.DB.prepare(`
        SELECT p.id, p.slug, p.sku, p.brand, p.name, p.short_description, p.price, p.stock, p.image_url,
               COUNT(r.id) AS review_count, COALESCE(AVG(r.rating), 0) AS avg_rating
        FROM products p
        LEFT JOIN reviews r ON r.product_id = p.id
        WHERE LOWER(p.slug) = ? OR LOWER(p.id) = ?
        GROUP BY p.id
      `)
        .bind(slugOrId, slugOrId)
        .first<{
          id: string;
          slug: string;
          sku: string;
          brand: string;
          name: string;
          short_description: string;
          price: number;
          stock: number;
          image_url: string;
          review_count: number;
          avg_rating: number;
        }>();

      if (prod) {
        const canonicalSlug = prod.slug || prod.id;
        const prodUrl = `${canonicalOrigin}/products/${canonicalSlug}`;
        const prodImg = prod.image_url.startsWith("http") ? prod.image_url : `${canonicalOrigin}${prod.image_url}`;
        const productJsonLd: Record<string, unknown> = {
          "@context": "https://schema.org",
          "@type": "Product",
          name: prod.name,
          sku: prod.sku,
          brand: { "@type": "Brand", name: prod.brand || "Mono FIELD" },
          description: prod.short_description,
          image: [prodImg],
          url: prodUrl,
          offers: {
            "@type": "Offer",
            priceCurrency: "JPY",
            price: prod.price,
            availability: prod.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            url: prodUrl,
            seller: { "@type": "Organization", name: "株式会社Mono FIELD" },
          },
        };
        if (prod.review_count > 0) {
          productJsonLd.aggregateRating = {
            "@type": "AggregateRating",
            ratingValue: Math.round(prod.avg_rating * 100) / 100,
            reviewCount: prod.review_count,
          };
        }
        return rewriteHtmlMeta(baseResponse, 200, {
          title: `${prod.name}（${prod.sku}） | Mono FIELD 公式オンラインストア`,
          description: prod.short_description,
          canonicalUrl: prodUrl,
          ogType: "product",
          ogImage: prodImg,
          jsonLd: productJsonLd,
        });
      }
    } catch {
      // fall through to 404
    }
  }

  // Board thread permalink route: /compliance/board/:id
  const boardMatch = path.match(/^\/compliance\/board\/(\d+)$/);
  if (boardMatch) {
    const postId = Number(boardMatch[1]);
    try {
      const post = await env.DB.prepare("SELECT id, title, body FROM external_board_posts WHERE id = ?")
        .bind(postId)
        .first<{ id: number; title: string; body: string }>();
      if (post) {
        return rewriteHtmlMeta(baseResponse, 200, {
          title: `${post.title} | 社外掲示板 | Mono FIELD`,
          description: post.body.slice(0, 140),
          canonicalUrl: `${canonicalOrigin}/compliance/board/${post.id}`,
          ogType: "article",
          ogImage: `${canonicalOrigin}/og-image.svg`,
        });
      }
    } catch {
      // fall through to 404
    }
  }

  // 7. Unknown route -> Real HTTP 404 with SPA HTML (React renders NotFoundPage cleanly!)
  return rewriteHtmlMeta(baseResponse, 404, {
    title: "ページが見つかりません（404） | Mono FIELD 公式オンラインストア",
    description: "お探しのページは存在しないか、移動・削除された可能性があります。",
    canonicalUrl: `${canonicalOrigin}/`,
    ogType: "website",
    ogImage: `${canonicalOrigin}/og-image.svg`,
    noindex: true,
  });
}
