// Mono FIELD — Ultra-Low-Token Remote MCP Server (Streamable HTTP / JSON-RPC 2.0)
// Engineered specifically for Meta Muse (Secure VM / Sentinel / Custom Connector / Muse Code)
// and any MCP-compatible AI agent:
//   - Compact 10-tool schema (< 2.5 KB tools/list) covering 100% of site features
//   - Terse pipe-delimited TSV default responses (~80% fewer tokens than REST/DOM)
//   - Zero Base64 / low-entropy text outputs to stay cleanly within Sentinel egress rules
//   - Public HTTPS Streamable HTTP with CORS, zero OAuth wall for instant setup

import type { ApiEnv } from "./api";
import { handleApiRequest } from "./api";

const MCP_PROTOCOL_VERSION = "2025-03-26";
const SERVER_INFO = {
  name: "mono-field-mcp",
  version: "1.0.0",
};

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Authorization, X-User-Email",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

// Ultra-compact tool catalog: minimal schema tokens, 100% full-store coverage
export const MCP_TOOLS = [
  {
    name: "catalog",
    description: "Search/filter/sort products. Returns terse TSV (id|sku|name|cat|price|rating|revs|stock|sales).",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Search keyword" },
        category: { type: "string", description: "Category exact name" },
        brand: { type: "string", description: "Brand name" },
        sort: { type: "string", enum: ["recommended", "ranking", "rating", "reviews", "price_asc", "price_desc", "newest"] },
        limit: { type: "integer", default: 10, minimum: 1, maximum: 45 },
        offset: { type: "integer", default: 0, minimum: 0 },
        fmt: { type: "string", enum: ["tsv", "json"], default: "tsv" },
      },
    },
  },
  {
    name: "product",
    description: "Get compact product detail, variants, specs, stock (<100 exact), and optional reviews slice.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Product id or SKU" },
        includeReviews: { type: "boolean", default: false },
        reviewLimit: { type: "integer", default: 5, minimum: 1, maximum: 25 },
      },
    },
  },
  {
    name: "rankings",
    description: "Live sales ranking (overall or by category) in compact TSV.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string", description: "Omit for overall ranking" },
        limit: { type: "integer", default: 10, minimum: 1, maximum: 45 },
      },
    },
  },
  {
    name: "reviews",
    description: "List/filter product reviews, post a review, or vote helpful.",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "post", "helpful"] },
        productId: { type: "string" },
        star: { type: "integer", minimum: 1, maximum: 5 },
        sort: { type: "string", enum: ["newest", "oldest", "highest", "lowest", "helpful"], default: "newest" },
        limit: { type: "integer", default: 10, minimum: 1, maximum: 50 },
        offset: { type: "integer", default: 0, minimum: 0 },
        reviewId: { type: "integer", description: "For helpful" },
        authorName: { type: "string" },
        authorMeta: { type: "string" },
        rating: { type: "integer", minimum: 1, maximum: 5 },
        title: { type: "string" },
        body: { type: "string" },
      },
    },
  },
  {
    name: "coupon",
    description: "Validate coupon code (FIRST150, MF1000>=6000, MEMBER3) against subtotal.",
    inputSchema: {
      type: "object",
      required: ["code", "subtotal"],
      properties: {
        code: { type: "string" },
        subtotal: { type: "integer", minimum: 0 },
        email: { type: "string" },
      },
    },
  },
  {
    name: "order",
    description: "Place order (credit_card|paypay|bank_transfer|konbini). Qty 1-5/item. Dispatches 2 official emails to customer.email.",
    inputSchema: {
      type: "object",
      required: ["items", "customer", "payment"],
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            required: ["productId", "quantity"],
            properties: {
              productId: { type: "string" },
              variantCode: { type: "string" },
              variantLabel: { type: "string" },
              quantity: { type: "integer", minimum: 1, maximum: 5 },
            },
          },
        },
        customer: {
          type: "object",
          required: ["name", "email", "phone", "postalCode", "prefecture", "addressLine1"],
          properties: {
            name: { type: "string" },
            kana: { type: "string" },
            email: { type: "string" },
            phone: { type: "string" },
            postalCode: { type: "string" },
            prefecture: { type: "string" },
            addressLine1: { type: "string" },
            addressLine2: { type: "string" },
          },
        },
        delivery: {
          type: "object",
          properties: {
            date: { type: "string" },
            time: { type: "string" },
            giftWrapping: { type: "boolean" },
          },
        },
        couponCode: { type: "string" },
        payment: {
          type: "object",
          required: ["method"],
          properties: {
            method: { type: "string", enum: ["credit_card", "paypay", "bank_transfer", "konbini"] },
            cardNumber: { type: "string" },
            cardName: { type: "string" },
            cardExp: { type: "string" },
            cardCsc: { type: "string" },
            installments: { type: "string" },
            paypayPhone: { type: "string" },
            konbiniStore: { type: "string" },
          },
        },
        accountEmail: { type: "string", description: "Optional Google account email to link points & auto-save profile" },
      },
    },
  },
  {
    name: "orders_lookup",
    description: "Lookup orders/tracking/emails, self-cancel eligible pre-shipment order, or submit RMA return/exchange/warranty.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["lookup", "cancel", "return_request"], default: "lookup" },
        orderNumber: { type: "string" },
        email: { type: "string" },
        includeEmails: { type: "boolean", default: false },
        reason: { type: "string", description: "For cancel" },
        requestType: {
          type: "string",
          enum: ["defect_exchange", "defect_refund", "customer_return", "warranty_1yr"],
          description: "For return_request",
        },
        reasonDetail: { type: "string", description: "For return_request" },
      },
    },
  },
  {
    name: "account",
    description: "Manage Google-linked account by email: overview, wishlist, history, saved checkout get/save/delete.",
    inputSchema: {
      type: "object",
      required: ["action", "email"],
      properties: {
        action: {
          type: "string",
          enum: ["overview", "wishlist_toggle", "history_add", "history_clear", "saved_get", "saved_save", "saved_delete"],
        },
        email: { type: "string", description: "Google account email" },
        productId: { type: "string" },
        profile: { type: "object", description: "For saved_save" },
      },
    },
  },
  {
    name: "support",
    description: "Read compact company/legal/FAQ info, submit inquiry ticket, or subscribe newsletter (MEMBER3).",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["info", "inquiry", "newsletter"] },
        topic: { type: "string", enum: ["company", "tokushoho", "shipping", "returns", "privacy", "all"], default: "all" },
        category: { type: "string" },
        orderNumber: { type: "string" },
        name: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        message: { type: "string" },
      },
    },
  },
  {
    name: "compliance",
    description: "Product Safety notices/reports & External Notice Board (list/thread/post/reply/upvote/report).",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: {
          type: "string",
          enum: ["safety_list", "safety_report", "board_list", "board_thread", "board_post", "board_reply", "board_upvote", "board_report"],
        },
        category: { type: "string" },
        q: { type: "string" },
        postId: { type: "integer" },
        limit: { type: "integer", default: 10, minimum: 1, maximum: 30 },
        title: { type: "string" },
        body: { type: "string" },
        authorName: { type: "string" },
        authorRole: { type: "string" },
        productName: { type: "string" },
        orderNumber: { type: "string" },
        symptomType: { type: "string" },
        reporterName: { type: "string" },
        reporterEmail: { type: "string" },
        reporterPhone: { type: "string" },
      },
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: "monofield://store/guide",
    name: "Store Rules & Quick Guide",
    mimeType: "text/plain",
    description: "Compact store rules (shipping, points, coupons, payments, Muse mode).",
  },
  {
    uri: "monofield://company/profile",
    name: "Corporate & Legal Profile",
    mimeType: "text/plain",
    description: "Verified corporate profile, bank account, Tokushoho & returns desk.",
  },
  {
    uri: "monofield://compliance/safety",
    name: "Product Safety Compliance",
    mimeType: "text/plain",
    description: "PSE, Giteki, Food Sanitation Law & recall status (0 recalls).",
  },
];

function getResourceText(uri: string): string | null {
  if (uri === "monofield://store/guide") {
    return [
      "Mono FIELD 公式オンラインストア — Quick Rules",
      "URL: https://mono-field.pages.dev | Muse Mode: https://mono-field.pages.dev/?muse=1 | MCP: https://mono-field.pages.dev/mcp",
      "Shipping: Yamato Takkyubin, FREE >= ¥3,000 (else ¥660, Okinawa/Remote ¥1,320). Same-day dispatch <=14:00 JST weekdays; cancel <=13:30.",
      "Qty: 1-5/item. Stock shown exact when <100, else 在庫あり.",
      "Points: ¥50 = 1pt (after coupon). Payments: credit_card(14-16d,MM/YY,3d CSC), paypay, bank_transfer(MUFG 0005-168 4829103), konbini(+¥220,7d).",
      "Coupons (1/order): FIRST150 (-¥150 first order), MF1000 (-¥1000 >=¥6000), MEMBER3 (-3% newsletter).",
      "Emails: Every order dispatches 2 official emails to checkout customer.email: (1) Invoice+Guidelines (2) Returns/Refunds/1yr Warranty.",
    ].join("\n");
  }
  if (uri === "monofield://company/profile") {
    return [
      "株式会社Mono FIELD (Mono FIELD Inc.) | Est. 2023-04-10 | Capital: ¥30M | Staff: 18 (5 depts) | CEO: 橘 遼太郎",
      "Corp#: 8011001154829 | Invoice#: T8011001154829 | HQ: 〒150-0002 東京都渋谷区渋谷2-19-15 MF渋谷スクエア 6F",
      "Support: 03-6412-8840 (Weekdays 10:00-18:00 JST) / support@monofield.jp | Corp: 03-6412-8841 / corporate@monofield.jp",
      "Bank: 三菱UFJ銀行(0005) 渋谷明治通支店(168) 普通 4829103 カ）モノフィールド",
      "Returns Desk (pre-contact required): 〒272-0127 千葉県市川市塩浜2-18-3 ロジポート市川 3F 提携物流センター内 株式会社Mono FIELD 返品・検品受付係",
      "Policy: 14d DOA company-paid replacement/refund | 30d unused return (excl. hygiene/opened media) | 1yr store warranty (electronics).",
    ].join("\n");
  }
  if (uri === "monofield://compliance/safety") {
    return [
      "Mono FIELD Product Safety Compliance (Recalls to date: 0)",
      "PSE: Importer registered (Kanto Bureau of Economy, Trade and Industry). Verified per lot on chargers/batteries/kettle/appliances.",
      "Radio Act (技適): Verified Giteki marks on BT audio, wireless keyboard/mouse, GPS tracker, Raspberry Pi.",
      "Food Sanitation Law: Material compliance verified for tumbler, folding kettle, kitchen scissors, sharpener, bamboo toothpicks/chopsticks.",
      "Pages: /compliance/safety (notices & incident report) | /compliance/board (public external notice board).",
    ].join("\n");
  }
  return null;
}

export function buildLlmsTxt(): string {
  return [
    "# Mono FIELD — Official Online Store (AI Agent & Meta Muse Guide)",
    "",
    "> Preferred low-token interface: Remote Streamable HTTP MCP Server",
    "- MCP Endpoint: https://mono-field.pages.dev/mcp (JSON-RPC 2.0, Streamable HTTP, CORS enabled, no auth required for store actions)",
    "- Discovery JSON: https://mono-field.pages.dev/.well-known/mcp.json",
    "- Muse Mode Web UI (Zero-image, Accessibility-Tree optimized, 1-screen flat checkout): https://mono-field.pages.dev/?muse=1",
    "",
    "## Available MCP Tools (10 compact tools = 100% store coverage)",
    "- catalog: Search/filter/sort products (returns terse TSV to minimize token usage)",
    "- product: Compact product details, variants, specs, stock, optional reviews",
    "- rankings: Live overall & category sales rankings",
    "- reviews: List/filter/post/helpful product reviews",
    "- coupon: Validate FIRST150 / MF1000 (>=¥6000) / MEMBER3",
    "- order: Place orders (credit_card / paypay / bank_transfer / konbini); sends 2 official emails to customer.email",
    "- orders_lookup: Lookup orders, qualified invoices (T8011001154829), and dispatched official emails",
    "- account: Google-linked account overview, wishlist, history, auto-saved checkout profile",
    "- support: Company/legal/policy digest, submit inquiry ticket, subscribe newsletter",
    "- compliance: Product safety notices & incident report (/compliance/safety) + External Notice Board (/compliance/board)",
    "",
    "## Store Rules",
    "- Free shipping >= ¥3,000 JPY (else ¥660; Okinawa/Remote ¥1,320). Points: ¥50 = 1pt. Qty: 1-5 per item.",
    "- Every order generates 2 official emails to customer.email: (1) Detailed Invoice & Guidelines (2) Returns, Refunds & 1-Year Warranty.",
  ].join("\n");
}

export function buildWellKnownMcp(): Record<string, unknown> {
  return {
    schema_version: 1,
    name: "mono-field",
    title: "Mono FIELD Official Online Store MCP",
    description: "Ultra-low-token Streamable HTTP MCP server covering 100% of Mono FIELD EC store, checkout, orders, account, product safety, and external notice board.",
    transport: "streamable_http",
    url: "https://mono-field.pages.dev/mcp",
    auth: { type: "none", optionalHeaders: ["X-User-Email"] },
    muse_mode_url: "https://mono-field.pages.dev/?muse=1",
    llms_txt: "https://mono-field.pages.dev/llms.txt",
    tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
  };
}

async function internalApi(
  env: ApiEnv,
  method: string,
  path: string,
  body?: unknown,
  origin = "https://mono-field.pages.dev"
): Promise<{ status: number; data: Record<string, unknown> }> {
  const req = new Request(`${origin}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const res = await handleApiRequest(req, env);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

function stockText(stock: number): string {
  return stock < 100 ? `残${stock}` : "在庫あり";
}

function cleanCell(v: unknown): string {
  return String(v ?? "").replace(/[\r\n|]+/g, " ").trim();
}

async function executeMcpTool(
  name: string,
  args: Record<string, unknown>,
  env: ApiEnv,
  origin: string
): Promise<{ text: string; isError?: boolean }> {
  // 1. catalog
  if (name === "catalog") {
    const q = String(args.q || "").trim().toLowerCase();
    const category = String(args.category || "").trim();
    const brand = String(args.brand || "").trim();
    const sort = String(args.sort || "recommended");
    const limit = Math.max(1, Math.min(45, Number(args.limit || 10)));
    const offset = Math.max(0, Number(args.offset || 0));
    const fmt = String(args.fmt || "tsv");

    const { data } = await internalApi(env, "GET", "/api/products", undefined, origin);
    let list = (data.products as Array<Record<string, unknown>>) || [];
    const cats = Array.from(new Set(list.map((p) => String(p.category))));

    if (category) list = list.filter((p) => p.category === category);
    if (brand) list = list.filter((p) => String(p.brand || "").toLowerCase() === brand.toLowerCase());
    if (q) {
      list = list.filter((p) =>
        `${p.id} ${p.sku} ${p.brand} ${p.name} ${p.englishName} ${p.category} ${p.shortDescription}`
          .toLowerCase()
          .includes(q)
      );
    }

    if (sort === "ranking") list.sort((a, b) => Number(b.salesCount) - Number(a.salesCount));
    else if (sort === "rating") list.sort((a, b) => Number(b.avgRating) - Number(a.avgRating));
    else if (sort === "reviews") list.sort((a, b) => Number(b.reviewCount) - Number(a.reviewCount));
    else if (sort === "price_asc") list.sort((a, b) => Number(a.price) - Number(b.price));
    else if (sort === "price_desc") list.sort((a, b) => Number(b.price) - Number(a.price));
    else if (sort === "newest") list.sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate)));

    const total = list.length;
    const slice = list.slice(offset, offset + limit);

    if (fmt === "json") {
      return {
        text: JSON.stringify({
          total,
          offset,
          limit,
          cats,
          items: slice.map((p) => ({
            id: p.id,
            sku: p.sku,
            name: p.name,
            cat: p.category,
            price: p.price,
            rating: p.avgRating,
            revs: p.reviewCount,
            stock: stockText(Number(p.stock)),
            sales: p.salesCount,
          })),
        }),
      };
    }

    const lines = [
      `total=${total} offset=${offset} limit=${limit} cats=${cats.join(",")}`,
      "id|sku|name|cat|price|rating|revs|stock|sales",
      ...slice.map((p) =>
        [
          p.id,
          p.sku,
          cleanCell(p.name),
          cleanCell(p.category),
          `¥${p.price}`,
          Number(p.avgRating).toFixed(2),
          p.reviewCount,
          stockText(Number(p.stock)),
          p.salesCount,
        ].join("|")
      ),
    ];
    return { text: lines.join("\n") };
  }

  // 2. product
  if (name === "product") {
    let id = String(args.id || "").trim();
    if (!id) return { text: "error: id required", isError: true };
    if (!id.startsWith("p")) {
      const row = await env.DB.prepare("SELECT id FROM products WHERE LOWER(sku) = ? OR LOWER(id) = ?")
        .bind(id.toLowerCase(), id.toLowerCase())
        .first<{ id: string }>();
      if (row?.id) id = row.id;
    }
    const { status, data } = await internalApi(env, "GET", `/api/products/${encodeURIComponent(id)}`, undefined, origin);
    if (status !== 200 || !data.product) return { text: `error: ${data.error || "not found"}`, isError: true };

    const p = data.product as Record<string, unknown>;
    const variants = (p.variants as Array<{ code: string; label: string }>) || [];
    const specs = (p.specs as Array<{ label: string; value: string }>) || [];
    const reviews = (data.reviews as Array<Record<string, unknown>>) || [];
    const includeReviews = Boolean(args.includeReviews);
    const reviewLimit = Math.max(1, Math.min(25, Number(args.reviewLimit || 5)));

    const compact: Record<string, unknown> = {
      id: p.id,
      sku: p.sku,
      brand: p.brand,
      name: p.name,
      cat: p.category,
      price: p.price,
      points: Math.floor(Number(p.price) / 50),
      release: p.releaseDate,
      stock: stockText(Number(p.stock)),
      sales: p.salesCount,
      rating: p.avgRating,
      revs: p.reviewCount,
      dist: data.distribution,
      variants: variants.map((v) => `${v.code}:${v.label}`),
      desc: p.shortDescription,
      specs: specs.map((s) => `${s.label}=${s.value}`),
      included: p.included,
    };
    if (includeReviews) {
      compact.reviews = reviews.slice(0, reviewLimit).map((r) => ({
        id: r.id,
        d: r.createdAt,
        s: r.rating,
        by: r.authorName,
        t: r.title,
        b: r.body,
        h: r.helpfulCount,
      }));
    }
    return { text: JSON.stringify(compact) };
  }

  // 3. rankings
  if (name === "rankings") {
    const category = String(args.category || "").trim();
    const limit = Math.max(1, Math.min(45, Number(args.limit || 10)));
    const { data } = await internalApi(env, "GET", "/api/rankings", undefined, origin);
    const byCategory = (data.byCategory as Record<string, Array<Record<string, unknown>>>) || {};
    const list = category
      ? byCategory[category] || []
      : ((data.overall as Array<Record<string, unknown>>) || []);
    const slice = list.slice(0, limit);
    const lines = [
      `scope=${category || "総合"} updated=${data.updatedAt} cats=${Object.keys(byCategory).join(",")}`,
      "rank|id|name|cat|price|rating|revs|stock|sales",
      ...slice.map((p, idx) =>
        [
          idx + 1,
          p.id,
          cleanCell(p.name),
          cleanCell(p.category),
          `¥${p.price}`,
          Number(p.avgRating).toFixed(2),
          p.reviewCount,
          stockText(Number(p.stock)),
          p.salesCount,
        ].join("|")
      ),
    ];
    return { text: lines.join("\n") };
  }

  // 4. reviews
  if (name === "reviews") {
    const action = String(args.action || "list");
    if (action === "helpful") {
      const reviewId = Number(args.reviewId || 0);
      if (!reviewId) return { text: "error: reviewId required", isError: true };
      const { status, data } = await internalApi(env, "POST", `/api/reviews/${reviewId}/helpful`, undefined, origin);
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    const productId = String(args.productId || "").trim();
    if (!productId) return { text: "error: productId required", isError: true };

    if (action === "post") {
      const { status, data } = await internalApi(
        env,
        "POST",
        `/api/products/${encodeURIComponent(productId)}/reviews`,
        {
          authorName: args.authorName,
          authorMeta: args.authorMeta || "日本",
          rating: args.rating,
          title: args.title,
          body: args.body,
        },
        origin
      );
      return { text: JSON.stringify(data), isError: status >= 400 };
    }

    const { status, data } = await internalApi(env, "GET", `/api/products/${encodeURIComponent(productId)}`, undefined, origin);
    if (status !== 200) return { text: JSON.stringify(data), isError: true };
    let list = (data.reviews as Array<Record<string, unknown>>) || [];
    if (args.star) list = list.filter((r) => Number(r.rating) === Number(args.star));
    const sort = String(args.sort || "newest");
    if (sort === "oldest") list.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    else if (sort === "highest") list.sort((a, b) => Number(b.rating) - Number(a.rating));
    else if (sort === "lowest") list.sort((a, b) => Number(a.rating) - Number(b.rating));
    else if (sort === "helpful") list.sort((a, b) => Number(b.helpfulCount) - Number(a.helpfulCount));
    const limit = Math.max(1, Math.min(50, Number(args.limit || 10)));
    const offset = Math.max(0, Number(args.offset || 0));
    const slice = list.slice(offset, offset + limit);
    const lines = [
      `productId=${productId} total=${list.length} offset=${offset} dist=${JSON.stringify(data.distribution)}`,
      "id|date|star|author|helpful|title|body",
      ...slice.map((r) =>
        [r.id, r.createdAt, r.rating, cleanCell(r.authorName), r.helpfulCount, cleanCell(r.title), cleanCell(r.body)].join("|")
      ),
    ];
    return { text: lines.join("\n") };
  }

  // 5. coupon
  if (name === "coupon") {
    const { status, data } = await internalApi(
      env,
      "POST",
      "/api/coupons/validate",
      { code: args.code, subtotal: args.subtotal, email: args.email },
      origin
    );
    return { text: JSON.stringify(data), isError: status >= 400 };
  }

  // 6. order
  if (name === "order") {
    const itemsRaw = (args.items as Array<Record<string, unknown>>) || [];
    const resolvedItems = [];
    for (const it of itemsRaw) {
      const pid = String(it.productId || "");
      let vCode = String(it.variantCode || "");
      let vLabel = String(it.variantLabel || "");
      if (!vCode && pid) {
        const pRow = await env.DB.prepare("SELECT variants_json FROM products WHERE id = ? OR slug = ?")
          .bind(pid, pid)
          .first<{ variants_json: string }>();
        if (pRow?.variants_json) {
          const parsed = JSON.parse(pRow.variants_json) as Array<{ code: string; label: string }>;
          vCode = parsed[0]?.code || "STD";
          vLabel = parsed[0]?.label || "標準";
        }
      }
      resolvedItems.push({
        productId: pid,
        variantCode: vCode,
        variantLabel: vLabel,
        quantity: Number(it.quantity || 1),
      });
    }
    const { status, data } = await internalApi(
      env,
      "POST",
      "/api/orders",
      {
        items: resolvedItems,
        customer: args.customer,
        delivery: args.delivery || { date: "", time: "指定なし（最短お届け）", giftWrapping: false },
        couponCode: args.couponCode || "",
        payment: args.payment,
        accountEmail: args.accountEmail || "",
      },
      origin
    );
    if (status >= 400 || !data.order) {
      return { text: JSON.stringify(data), isError: true };
    }
    const o = data.order as Record<string, unknown>;
    const emails = (o.emails as Array<{ emailType: string; toAddress: string; subject: string; deliveryStatus: string }>) || [];
    return {
      text: JSON.stringify({
        orderNumber: o.orderNumber,
        status: o.statusLabel,
        total: o.total,
        subtotal: o.subtotal,
        discount: o.discount,
        shipping: o.shippingFee,
        pointsEarned: o.pointsEarned,
        payment: o.paymentDetail,
        emailsDispatched: emails.map((e) => ({
          type: e.emailType,
          to: e.toAddress,
          subject: e.subject,
          status: e.deliveryStatus,
        })),
      }),
    };
  }

  // 7. orders_lookup (lookup | cancel | return_request)
  if (name === "orders_lookup") {
    const action = String(args.action || "lookup");
    if (action === "cancel") {
      const orderNo = String(args.orderNumber || "").trim().toUpperCase();
      if (!orderNo) return { text: "error: orderNumber required", isError: true };
      const { status, data } = await internalApi(
        env,
        "POST",
        `/api/orders/${encodeURIComponent(orderNo)}/cancel`,
        { email: args.email, reason: args.reason },
        origin
      );
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    if (action === "return_request") {
      const orderNo = String(args.orderNumber || "").trim().toUpperCase();
      if (!orderNo) return { text: "error: orderNumber required", isError: true };
      const { status, data } = await internalApi(
        env,
        "POST",
        `/api/orders/${encodeURIComponent(orderNo)}/returns`,
        {
          email: args.email,
          requestType: args.requestType || "defect_exchange",
          reasonDetail: args.reasonDetail || "",
        },
        origin
      );
      return { text: JSON.stringify(data), isError: status >= 400 };
    }

    const qs = new URLSearchParams();
    if (args.orderNumber) qs.set("orderNumber", String(args.orderNumber));
    if (args.email) qs.set("email", String(args.email));
    const { status, data } = await internalApi(env, "GET", `/api/orders/lookup?${qs.toString()}`, undefined, origin);
    if (status >= 400) return { text: JSON.stringify(data), isError: true };
    const orders = (data.orders as Array<Record<string, unknown>>) || [];
    const includeEmails = Boolean(args.includeEmails);
    return {
      text: JSON.stringify(
        orders.map((o) => ({
          orderNumber: o.orderNumber,
          date: o.createdAt,
          status: o.status,
          statusLabel: o.statusLabel,
          trackingNumber: o.trackingNumber || null,
          carrier: o.carrier || null,
          total: o.total,
          payment: o.paymentMethodLabel,
          points: o.pointsEarned,
          returnRequests: o.returnRequests || [],
          items: (o.items as Array<{ name: string; quantity: number; lineTotal: number }>).map(
            (i) => `${i.name}x${i.quantity}(¥${i.lineTotal})`
          ),
          ...(includeEmails
            ? {
                emails: ((o.emails as Array<Record<string, unknown>>) || []).map((e) => ({
                  type: e.emailType,
                  to: e.toAddress,
                  subject: e.subject,
                  status: e.deliveryStatus,
                })),
              }
            : {}),
        }))
      ),
    };
  }

  // 8. account (by Google account email)
  if (name === "account") {
    const email = String(args.email || "").trim().toLowerCase();
    const action = String(args.action || "overview");
    if (!email) return { text: "error: email required", isError: true };
    const user = await env.DB.prepare("SELECT * FROM users WHERE LOWER(email) = ?")
      .bind(email)
      .first<{ id: string; email: string; name: string; points: number }>();
    if (!user) return { text: "error: Google account not found. Sign in once on mono-field.pages.dev first.", isError: true };

    if (action === "saved_get") {
      const row = await env.DB.prepare("SELECT * FROM user_saved_checkout WHERE user_id = ?").bind(user.id).first();
      return { text: JSON.stringify({ savedCheckout: row || null }) };
    }
    if (action === "saved_delete") {
      await env.DB.prepare("DELETE FROM user_saved_checkout WHERE user_id = ?").bind(user.id).run();
      return { text: JSON.stringify({ deleted: true }) };
    }
    if (action === "saved_save") {
      const p = (args.profile as Record<string, string>) || {};
      const prev = await env.DB.prepare("SELECT * FROM user_saved_checkout WHERE user_id = ?")
        .bind(user.id)
        .first<Record<string, string>>();
      const nowIso = new Date(Date.now() + 9 * 3600 * 1000).toISOString().replace("Z", "+09:00");
      await env.DB.prepare(`
        INSERT INTO user_saved_checkout (
          user_id, customer_name, customer_kana, customer_email, customer_phone,
          postal_code, prefecture, address_line1, address_line2, delivery_time,
          payment_method, card_number, card_name, card_exp, card_csc, card_installments,
          paypay_phone, konbini_store, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          customer_name=excluded.customer_name, customer_kana=excluded.customer_kana,
          customer_email=excluded.customer_email, customer_phone=excluded.customer_phone,
          postal_code=excluded.postal_code, prefecture=excluded.prefecture,
          address_line1=excluded.address_line1, address_line2=excluded.address_line2,
          delivery_time=excluded.delivery_time, payment_method=excluded.payment_method,
          card_number=excluded.card_number, card_name=excluded.card_name,
          card_exp=excluded.card_exp, card_csc=excluded.card_csc,
          card_installments=excluded.card_installments, paypay_phone=excluded.paypay_phone,
          konbini_store=excluded.konbini_store, updated_at=excluded.updated_at
      `)
        .bind(
          user.id,
          p.customerName ?? prev?.customer_name ?? "",
          p.customerKana ?? prev?.customer_kana ?? "",
          p.customerEmail ?? prev?.customer_email ?? user.email,
          p.customerPhone ?? prev?.customer_phone ?? "",
          p.postalCode ?? prev?.postal_code ?? "",
          p.prefecture ?? prev?.prefecture ?? "東京都",
          p.addressLine1 ?? prev?.address_line1 ?? "",
          p.addressLine2 ?? prev?.address_line2 ?? "",
          p.deliveryTime ?? prev?.delivery_time ?? "指定なし（最短お届け）",
          p.paymentMethod ?? prev?.payment_method ?? "credit_card",
          (p.cardNumber ?? prev?.card_number ?? "").replace(/\D/g, "").slice(0, 16),
          p.cardName ?? prev?.card_name ?? "",
          p.cardExp ?? prev?.card_exp ?? "",
          (p.cardCsc ?? prev?.card_csc ?? "").replace(/\D/g, "").slice(0, 3),
          p.cardInstallments ?? prev?.card_installments ?? "一括払い",
          p.paypayPhone ?? prev?.paypay_phone ?? "",
          p.konbiniStore ?? prev?.konbini_store ?? "セブン-イレブン",
          nowIso
        )
        .run();
      return { text: JSON.stringify({ saved: true }) };
    }
    if (action === "wishlist_toggle") {
      const pid = String(args.productId || "").trim();
      if (!pid) return { text: "error: productId required", isError: true };
      const ex = await env.DB.prepare("SELECT 1 as ok FROM wishlist WHERE user_id = ? AND product_id = ?")
        .bind(user.id, pid)
        .first();
      if (ex) {
        await env.DB.prepare("DELETE FROM wishlist WHERE user_id = ? AND product_id = ?").bind(user.id, pid).run();
        return { text: JSON.stringify({ wishlisted: false, productId: pid }) };
      }
      await env.DB.prepare("INSERT OR REPLACE INTO wishlist (user_id, product_id, created_at) VALUES (?, ?, ?)")
        .bind(user.id, pid, new Date().toISOString())
        .run();
      return { text: JSON.stringify({ wishlisted: true, productId: pid }) };
    }
    if (action === "history_add") {
      const pid = String(args.productId || "").trim();
      if (!pid) return { text: "error: productId required", isError: true };
      await env.DB.prepare(
        "INSERT INTO browsing_history (user_id, product_id, viewed_at) VALUES (?, ?, ?) ON CONFLICT(user_id, product_id) DO UPDATE SET viewed_at = excluded.viewed_at"
      )
        .bind(user.id, pid, new Date().toISOString())
        .run();
      return { text: JSON.stringify({ recorded: true, productId: pid }) };
    }
    if (action === "history_clear") {
      await env.DB.prepare("DELETE FROM browsing_history WHERE user_id = ?").bind(user.id).run();
      return { text: JSON.stringify({ cleared: true }) };
    }

    // overview
    const [wl, hist, ords, saved] = await Promise.all([
      env.DB.prepare("SELECT product_id FROM wishlist WHERE user_id = ?").bind(user.id).all<{ product_id: string }>(),
      env.DB.prepare("SELECT product_id FROM browsing_history WHERE user_id = ? ORDER BY viewed_at DESC LIMIT 10")
        .bind(user.id)
        .all<{ product_id: string }>(),
      env.DB.prepare("SELECT order_number, status_label, total, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 10")
        .bind(user.id)
        .all(),
      env.DB.prepare("SELECT customer_name, customer_email, prefecture, payment_method, updated_at FROM user_saved_checkout WHERE user_id = ?")
        .bind(user.id)
        .first(),
    ]);
    return {
      text: JSON.stringify({
        user: { name: user.name, email: user.email, points: user.points },
        wishlistIds: (wl.results || []).map((r) => r.product_id),
        recentViewedIds: (hist.results || []).map((r) => r.product_id),
        orders: ords.results || [],
        hasSavedCheckout: Boolean(saved),
        savedSummary: saved || null,
      }),
    };
  }

  // 9. support
  if (name === "support") {
    const action = String(args.action || "info");
    if (action === "inquiry") {
      const { status, data } = await internalApi(
        env,
        "POST",
        "/api/inquiries",
        {
          category: args.category || "ご注文・発送状況・発送前キャンセルのご連絡",
          orderNumber: args.orderNumber,
          name: args.name,
          email: args.email,
          phone: args.phone,
          message: args.message,
        },
        origin
      );
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    if (action === "newsletter") {
      const { status, data } = await internalApi(env, "POST", "/api/newsletter", { email: args.email }, origin);
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    return {
      text: [getResourceText("monofield://store/guide"), "---", getResourceText("monofield://company/profile")].join("\n"),
    };
  }

  // 10. compliance
  if (name === "compliance") {
    const action = String(args.action || "safety_list");
    if (action === "safety_list") {
      const qs = new URLSearchParams();
      if (args.category) qs.set("category", String(args.category));
      if (args.q) qs.set("q", String(args.q));
      const { data } = await internalApi(env, "GET", `/api/compliance/safety?${qs.toString()}`, undefined, origin);
      const notices = (data.notices as Array<Record<string, unknown>>) || [];
      return {
        text: [
          `recalls=${data.recallCount} total=${notices.length}`,
          "id|date|cat|status|title|targets",
          ...notices.map((n) =>
            [n.id, n.publishedAt, n.category, n.status, cleanCell(n.title), cleanCell(n.targetProducts)].join("|")
          ),
        ].join("\n"),
      };
    }
    if (action === "safety_report") {
      const { status, data } = await internalApi(
        env,
        "POST",
        "/api/compliance/safety/report",
        {
          productName: args.productName,
          orderNumber: args.orderNumber,
          symptomType: args.symptomType || "その他安全上の懸念",
          reporterName: args.reporterName,
          reporterEmail: args.reporterEmail,
          reporterPhone: args.reporterPhone,
          details: args.body,
        },
        origin
      );
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    if (action === "board_list") {
      const qs = new URLSearchParams();
      if (args.category) qs.set("category", String(args.category));
      if (args.q) qs.set("q", String(args.q));
      const { data } = await internalApi(env, "GET", `/api/compliance/board?${qs.toString()}`, undefined, origin);
      const posts = ((data.posts as Array<Record<string, unknown>>) || []).slice(0, Number(args.limit || 10));
      return {
        text: [
          `total=${(data.posts as unknown[])?.length || 0}`,
          "id|date|cat|status|upvotes|replies|author|title",
          ...posts.map((p) =>
            [p.id, String(p.createdAt).slice(0, 10), p.category, p.status, p.upvotes, p.replyCount, cleanCell(p.authorName), cleanCell(p.title)].join("|")
          ),
        ].join("\n"),
      };
    }
    if (action === "board_thread") {
      const postId = Number(args.postId || 0);
      if (!postId) return { text: "error: postId required", isError: true };
      const { status, data } = await internalApi(env, "GET", `/api/compliance/board/${postId}`, undefined, origin);
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    if (action === "board_post") {
      const { status, data } = await internalApi(
        env,
        "POST",
        "/api/compliance/board",
        {
          category: args.category || "ご利用相談・情報共有",
          title: args.title,
          body: args.body,
          authorName: args.authorName,
          authorRole: args.authorRole || "お客様",
        },
        origin
      );
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    if (action === "board_reply") {
      const postId = Number(args.postId || 0);
      if (!postId) return { text: "error: postId required", isError: true };
      const { status, data } = await internalApi(
        env,
        "POST",
        `/api/compliance/board/${postId}/replies`,
        { authorName: args.authorName, authorRole: args.authorRole || "お客様", body: args.body },
        origin
      );
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    if (action === "board_upvote") {
      const postId = Number(args.postId || 0);
      const { status, data } = await internalApi(env, "POST", `/api/compliance/board/${postId}/upvote`, undefined, origin);
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
    if (action === "board_report") {
      const postId = Number(args.postId || 0);
      const { status, data } = await internalApi(env, "POST", `/api/compliance/board/${postId}/report`, undefined, origin);
      return { text: JSON.stringify(data), isError: status >= 400 };
    }
  }

  return { text: `error: unknown tool ${name}`, isError: true };
}

function rpcOk(id: unknown, result: unknown, sessionId?: string): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    ...CORS_HEADERS,
  };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, result }), { status: 200, headers });
}

function rpcErr(id: unknown, code: number, message: string, httpStatus = 200): Response {
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }),
    {
      status: httpStatus,
      headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
    }
  );
}

export async function handleMcpRequest(request: Request, env: ApiEnv): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method === "GET") {
    return new Response(JSON.stringify(buildWellKnownMcp()), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
    });
  }

  if (request.method === "DELETE") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== "POST") {
    return rpcErr(null, -32600, "Method Not Allowed", 405);
  }

  const origin = new URL(request.url).origin;
  let body: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return rpcErr(null, -32700, "Parse error", 400);
  }

  const { id, method, params } = body;

  // Notifications without id return 202 Accepted
  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  if (method === "initialize") {
    const sessionId = request.headers.get("Mcp-Session-Id") || `mf-${crypto.randomUUID().slice(0, 12)}`;
    return rpcOk(
      id,
      {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: SERVER_INFO,
        instructions:
          "Mono FIELD low-token MCP. Use catalog/rankings/product/reviews/coupon/order/orders_lookup/account/support/compliance. Responses default to compact TSV to save tokens.",
      },
      sessionId
    );
  }

  if (method === "ping") {
    return rpcOk(id, {});
  }

  if (method === "tools/list") {
    return rpcOk(id, { tools: MCP_TOOLS });
  }

  if (method === "resources/list") {
    return rpcOk(id, { resources: MCP_RESOURCES });
  }

  if (method === "resources/read") {
    const uri = String(params?.uri || "");
    const text = getResourceText(uri);
    if (!text) return rpcErr(id, -32602, `Unknown resource: ${uri}`);
    return rpcOk(id, {
      contents: [{ uri, mimeType: "text/plain", text }],
    });
  }

  if (method === "tools/call") {
    const toolName = String(params?.name || "");
    const toolArgs = (params?.arguments as Record<string, unknown>) || {};
    const out = await executeMcpTool(toolName, toolArgs, env, origin);
    return rpcOk(id, {
      content: [{ type: "text", text: out.text }],
      ...(out.isError ? { isError: true } : {}),
    });
  }

  return rpcErr(id, -32601, `Method not found: ${method || ""}`);
}
