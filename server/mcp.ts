// Mono FIELD — Spec-Compliant Authenticated Remote MCP Server v2.5.0 (Streamable HTTP / JSON-RPC 2.0)
// Features:
//   - Mandatory Authentication on all POST / DELETE /mcp requests (Bearer token or same-origin Google session)
//   - Explicit Read vs Read+Write Scope Separation (`read` vs `read,write`, write tokens require step-up re-auth)
//   - Strict JSON-RPC 2.0 (batch arrays, notification 202, version/param/type/unknown-key validation)
//   - D1-persisted MCP session lifecycle (initialize -> Mcp-Session-Id -> DELETE termination)
//   - Explicit Content-Length + requestId + deterministic committed/idempotentReplay verification (zero truncated responses)
//   - Tokenized card payments (`paymentToken`) + `idempotencyKey` lookup for post-disconnect commit verification
//   - 10 bilingual annotated tools, 3 static resources + 2 templates, logging/setLevel, completion/complete, 3 prompts

import { FAQ_CATEGORIES } from "../src/data/companyAndLegal";
import type { ApiEnv } from "./api";
import { handleApiRequest } from "./api";
import {
  applySecurityHeaders,
  getClientIp,
  getJstNow,
  getRestrictedCorsHeaders,
  isAllowedBrowserOrigin,
  writeAuditLog,
} from "./security";
import {
  VALID_BOARD_CATEGORIES,
  VALID_BRANDS,
  VALID_CATEGORIES,
  VALID_DELIVERY_TIMES,
  VALID_INQUIRY_CATEGORIES,
  VALID_INSTALLMENTS,
  VALID_KONBINI_STORES,
  VALID_PREFECTURES,
  VALID_SAFETY_SYMPTOMS,
  computeRecommendationScore,
  getShippingScheduleJst,
  isValidEmail,
  normalizeBrandAlias,
  scoreProductSearch,
} from "./validation";

export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;
const DEFAULT_PROTOCOL_VERSION = "2025-06-18";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
export const MCP_DOC_LAST_MODIFIED = "Sat, 26 Dec 2026 00:00:00 GMT";

const SERVER_INFO = {
  name: "mono-field-mcp",
  title: "Mono FIELD Official Online Store MCP",
  version: "2.5.0",
};

const PREFECTURES_ENUM = Array.from(VALID_PREFECTURES);
const DELIVERY_TIMES_ENUM = Array.from(VALID_DELIVERY_TIMES);
const INSTALLMENTS_ENUM = Array.from(VALID_INSTALLMENTS);
const KONBINI_ENUM = Array.from(VALID_KONBINI_STORES);
const INQUIRY_CAT_ENUM = Array.from(VALID_INQUIRY_CATEGORIES);
const BOARD_CAT_ENUM = Array.from(VALID_BOARD_CATEGORIES);
const SAFETY_SYMPTOM_ENUM = Array.from(VALID_SAFETY_SYMPTOMS);

const ERROR_OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    error: {
      type: "object",
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        field: { type: "string" },
        retryable: { type: "boolean" },
        nextStep: { type: "string" },
        allowedValues: { type: "array", items: { type: "string" } },
      },
    },
  },
};

export const MCP_TOOLS = [
  {
    name: "catalog",
    title: "Catalog Search & Browse / 商品カタログ検索・絞り込み",
    description:
      "Search, filter, and sort all 45 Mono FIELD products with cursor pagination. Supports Japanese/English synonyms, SKU/model codes, price filters (e.g. '3000円以下'), and exclusions ('-USB'). Returns compact TSV or structured JSON. Example: {q:'充電器 120W', sort:'recommended', limit:10, fmt:'tsv'}",
    annotations: {
      title: "Catalog Search & Browse",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        q: {
          type: "string",
          maxLength: 100,
          description: "Multi-word search query (Japanese/English, SKU, model, brand, price operator like '5000円以下', or '-exclude')",
        },
        category: {
          type: "string",
          enum: [...VALID_CATEGORIES],
          description: "Exact category name (6 official categories)",
        },
        brand: {
          type: "string",
          maxLength: 60,
          description: `Brand name (aliases like MIZT/Phece auto-normalized). Official brands: ${VALID_BRANDS.join(", ")}`,
        },
        sort: {
          type: "string",
          enum: ["recommended", "ranking", "rating", "reviews", "price_asc", "price_desc", "newest"],
          default: "recommended",
          description: "Sort order (deterministic tie-breakers applied)",
        },
        limit: { type: "integer", default: 10, minimum: 1, maximum: 45 },
        offset: { type: "integer", default: 0, minimum: 0, maximum: 200 },
        cursor: { type: "string", pattern: "^o:[0-9]+$", description: "Opaque cursor returned as nextCursor" },
        fmt: { type: "string", enum: ["tsv", "json"], default: "tsv" },
      },
    },
    outputSchema: {
      type: "object",
      properties: {
        ok: { type: "boolean" },
        currency: { type: "string" },
        taxIncluded: { type: "boolean" },
        total: { type: "integer" },
        offset: { type: "integer" },
        limit: { type: "integer" },
        nextCursor: { type: ["string", "null"] },
        cats: { type: "array", items: { type: "string" } },
        availableBrands: { type: "array", items: { type: "string" } },
        items: { type: "array", items: { type: "object" } },
      },
    },
  },
  {
    name: "product",
    title: "Product Details & Specs / 商品詳細・仕様・バリエーション取得",
    description:
      "Retrieve complete product details, per-variant pricing/stock, normalized specifications, PSE/Giteki/Food Sanitation compliance, shipping estimate, related products, and optional reviews slice. Setting reviewLimit automatically includes reviews. Example: {id:'md-120w', reviewLimit:5}",
    annotations: {
      title: "Product Details & Specs",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["id"],
      properties: {
        id: { type: "string", minLength: 1, maxLength: 80, description: "Product id, canonical slug, or SKU (case-insensitive)" },
        includeReviews: { type: "boolean", description: "Include latest reviews slice (auto-enabled when reviewLimit > 0)" },
        reviewLimit: { type: "integer", default: 5, minimum: 0, maximum: 25, description: "Number of reviews to include (0..25)" },
      },
    },
    outputSchema: {
      type: "object",
      properties: {
        ok: { type: "boolean" },
        id: { type: "string" },
        slug: { type: "string" },
        sku: { type: "string" },
        brand: { type: "string" },
        name: { type: "string" },
        cat: { type: "string" },
        currency: { type: "string" },
        taxIncluded: { type: "boolean" },
        price: { type: "integer" },
        points: { type: "integer" },
        stock: { type: "integer" },
        stockStatus: { type: "string" },
        variants: { type: "array", items: { type: "object" } },
        specs: { type: "array", items: { type: "object" } },
        shippingEstimate: { type: "object" },
        relatedProducts: { type: "array", items: { type: "object" } },
      },
    },
  },
  {
    name: "rankings",
    title: "Sales Rankings / 売れ筋・売上ランキング取得",
    description:
      "Live sales ranking overall or by exact category with period selector (30d|90d|all|revenue|velocity), offset pagination, market share %, and rank deltas. Supports TSV or JSON. Example: {category:'オーディオ', period:'30d', limit:6, fmt:'tsv'}",
    annotations: {
      title: "Sales Rankings",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        category: { type: "string", enum: [...VALID_CATEGORIES], description: "Omit for overall ranking; exact category name if supplied" },
        period: { type: "string", enum: ["30d", "90d", "all", "revenue", "velocity"], default: "30d" },
        limit: { type: "integer", default: 10, minimum: 1, maximum: 45 },
        offset: { type: "integer", default: 0, minimum: 0, maximum: 44 },
        fmt: { type: "string", enum: ["tsv", "json"], default: "tsv" },
      },
    },
    outputSchema: {
      type: "object",
      properties: {
        ok: { type: "boolean" },
        scope: { type: "string" },
        period: { type: "string" },
        updatedAt: { type: "string" },
        total: { type: "integer" },
        categoryTotal: { type: "integer" },
        items: { type: "array", items: { type: "object" } },
      },
    },
  },
  {
    name: "reviews",
    title: "Customer Reviews / カスタマーレビュー閲覧・投稿・投票",
    description:
      "List/filter/sort product reviews (compact TSV with verified flag, variant, authorMeta, <=160 char excerpt), post a new review (URL/PII filtered, verifiedPurchase checked against real orders), or toggle helpful vote once per voter. Example: {action:'list', productId:'p01-alkaline8', star:5, limit:10}",
    annotations: {
      title: "Customer Reviews",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["list", "post", "helpful"] },
        productId: { type: "string", maxLength: 80, description: "Required for list and post" },
        star: { type: "integer", minimum: 1, maximum: 5, description: "Filter by star rating (list)" },
        sort: { type: "string", enum: ["newest", "oldest", "highest", "lowest", "helpful"], default: "newest" },
        limit: { type: "integer", default: 10, minimum: 1, maximum: 50 },
        offset: { type: "integer", default: 0, minimum: 0, maximum: 500 },
        reviewId: { type: "integer", minimum: 1, description: "Required for helpful" },
        authorName: { type: "string", minLength: 1, maxLength: 32 },
        authorMeta: { type: "string", maxLength: 32 },
        variantPurchased: { type: "string", maxLength: 80 },
        rating: { type: "integer", minimum: 1, maximum: 5 },
        title: { type: "string", minLength: 1, maxLength: 80 },
        body: { type: "string", minLength: 1, maxLength: 1000 },
        orderEmail: { type: "string", format: "email", maxLength: 120, description: "Optional buyer email to verify real purchase" },
      },
    },
    outputSchema: ERROR_OUTPUT_SCHEMA,
  },
  {
    name: "coupon",
    title: "Coupon Validation / クーポン有効性検証",
    description:
      "Validate a coupon code against a positive integer subtotal (JPY). Returns valid:true/false with discount amount, eligibility dates, rounding rule, and bestAlternative suggestion (isError:false for business rule rejections). Example: {code:'MF1000', subtotal:6500}",
    annotations: {
      title: "Coupon Validation",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["code", "subtotal"],
      properties: {
        code: { type: "string", minLength: 1, maxLength: 40 },
        subtotal: { type: "integer", minimum: 1, maximum: 10000000 },
        email: { type: "string", format: "email", maxLength: 120 },
      },
    },
    outputSchema: {
      type: "object",
      properties: {
        ok: { type: "boolean" },
        valid: { type: "boolean" },
        code: { type: "string" },
        label: { type: "string" },
        discount: { type: "integer" },
        currency: { type: "string" },
        message: { type: "string" },
        startsAt: { type: ["string", "null"] },
        expiresAt: { type: ["string", "null"] },
        maxUsesPerUser: { type: ["integer", "null"] },
        roundingRule: { type: ["string", "null"] },
        bestAlternative: { type: ["object", "null"] },
      },
    },
  },
  {
    name: "order",
    title: "Place Order / 注文確定（冪等・在庫引当・決済）",
    description:
      "Place an idempotent order (credit_card|paypay|bank_transfer|konbini). Enforces 1-5 total qty per product, Luhn+brand card checks, remote-island postal shipping, optional point redemption (100pt+, authenticated), and opt-in profile saving. Always confirm total and delivery date with customer first. Example: {idempotencyKey:'ord-001', items:[{productId:'p01-alkaline8', quantity:2}], customer:{...}, payment:{method:'bank_transfer'}}",
    annotations: {
      title: "Place Order",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["items", "customer", "payment"],
      properties: {
        idempotencyKey: { type: "string", minLength: 4, maxLength: 120, description: "Unique key to prevent duplicate charges/orders on retry" },
        items: {
          type: "array",
          minItems: 1,
          maxItems: 20,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["productId", "quantity"],
            properties: {
              productId: { type: "string", minLength: 1, maxLength: 80 },
              variantCode: { type: "string", maxLength: 60 },
              variantLabel: { type: "string", maxLength: 80 },
              quantity: { type: "integer", minimum: 1, maximum: 5 },
            },
          },
        },
        customer: {
          type: "object",
          additionalProperties: false,
          required: ["name", "email", "phone", "postalCode", "prefecture", "addressLine1"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 60 },
            kana: { type: "string", maxLength: 80 },
            email: { type: "string", format: "email", maxLength: 120 },
            phone: { type: "string", pattern: "^0[0-9-]{9,14}$", maxLength: 16 },
            postalCode: { type: "string", pattern: "^[0-9]{3}-?[0-9]{4}$", maxLength: 10 },
            prefecture: { type: "string", enum: PREFECTURES_ENUM },
            addressLine1: { type: "string", minLength: 1, maxLength: 160 },
            addressLine2: { type: "string", maxLength: 160 },
          },
        },
        delivery: {
          type: "object",
          additionalProperties: false,
          properties: {
            date: { type: "string", pattern: "^(|[0-9]{4}-[0-9]{2}-[0-9]{2})$" },
            time: { type: "string", enum: DELIVERY_TIMES_ENUM },
            giftWrapping: { type: "boolean", default: false },
            giftStyle: { type: "string", maxLength: 40 },
            giftMessage: { type: "string", maxLength: 120 },
          },
        },
        couponCode: { type: "string", maxLength: 40 },
        pointsToUse: { type: "integer", minimum: 0, maximum: 1000000, default: 0, description: "Points to redeem (0 or >=100, requires Bearer/session auth)" },
        saveProfile: { type: "boolean", default: false, description: "Opt-in: save address/masked payment to authenticated account (CVV is NEVER saved)" },
        payment: {
          type: "object",
          additionalProperties: false,
          required: ["method"],
          properties: {
            method: { type: "string", enum: ["credit_card", "paypay", "bank_transfer", "konbini"] },
            paymentToken: { type: "string", maxLength: 120, description: "Preferred: tokenized card token from /api/payments/tokenize (tok_mf_... or pm_mf_...)" },
            cardNumber: { type: "string", maxLength: 24 },
            cardName: { type: "string", maxLength: 60 },
            cardExp: { type: "string", pattern: "^(0[1-9]|1[0-2])/[0-9]{2}$" },
            cardCsc: { type: "string", pattern: "^[0-9]{3,4}$" },
            installments: { type: "string", enum: INSTALLMENTS_ENUM },
            paypayPhone: { type: "string", pattern: "^0[789]0-?[0-9]{4}-?[0-9]{4}$" },
            konbiniStore: { type: "string", enum: KONBINI_ENUM },
          },
        },
      },
    },
    outputSchema: {
      type: "object",
      properties: {
        ok: { type: "boolean" },
        committed: { type: "boolean" },
        requestId: { type: "string" },
        idempotentReplay: { type: "boolean" },
        idempotencyKey: { type: "string" },
        orderNumber: { type: "string" },
        status: { type: "string" },
        subtotal: { type: "integer" },
        discount: { type: "integer" },
        pointsUsed: { type: "integer" },
        shippingFee: { type: "integer" },
        giftFee: { type: "integer" },
        paymentFee: { type: "integer" },
        total: { type: "integer" },
        pointsEarned: { type: "integer" },
        pointsStatus: { type: "string" },
        estimatedShipDate: { type: "string" },
        estimatedDeliveryRange: { type: "string" },
        cancelDeadline: { type: "string" },
      },
    },
  },
  {
    name: "orders_lookup",
    title: "Order Lookup, Cancel & RMA / 注文照会・発送前キャンセル・返品保証申請",
    description:
      "Look up orders (by orderNumber, rmaNumber, or idempotencyKey for post-disconnect commit verification; requires read scope), cancel pre-shipment orders (write scope, before 14:00 cutoff), or submit an RMA return/warranty request (write scope, requestType required, shipped/delivered orders only).",
    annotations: {
      title: "Order Lookup, Cancel & RMA",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        action: { type: "string", enum: ["lookup", "cancel", "return_request"], default: "lookup" },
        orderNumber: { type: "string", maxLength: 40 },
        rmaNumber: { type: "string", maxLength: 40, description: "Optional RMA number lookup" },
        idempotencyKey: { type: "string", maxLength: 120, description: "Verify whether an interrupted order write committed" },
        email: { type: "string", format: "email", maxLength: 120 },
        includeEmails: { type: "boolean", default: false, description: "Include compact email metadata + truncated plain-text preview" },
        limit: { type: "integer", default: 5, minimum: 1, maximum: 10 },
        cursor: { type: "string", pattern: "^o:[0-9]+$" },
        reason: { type: "string", maxLength: 200 },
        requestType: {
          type: "string",
          enum: ["defect_exchange", "defect_refund", "customer_return", "warranty_1yr"],
          description: "REQUIRED for return_request (no default)",
        },
        reasonDetail: { type: "string", maxLength: 1500 },
        items: {
          type: "array",
          maxItems: 20,
          description: "Optional specific items & quantities for return_request",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["productId", "quantity"],
            properties: {
              productId: { type: "string", maxLength: 80 },
              quantity: { type: "integer", minimum: 1, maximum: 5 },
            },
          },
        },
      },
    },
    outputSchema: ERROR_OUTPUT_SCHEMA,
  },
  {
    name: "account",
    title: "Authenticated Account / 会員マイページ・保存情報・お気に入り管理",
    description:
      "Manage Google-linked Mono FIELD account: overview, wishlist, browsing history, saved checkout profile, and notification preferences. STRICTLY REQUIRES Authorization: Bearer <token> (issued at /account) or browser session cookie; X-User-Email alone is never accepted. Example: {action:'overview'}",
    annotations: {
      title: "Authenticated Account",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["action"],
      properties: {
        action: {
          type: "string",
          enum: [
            "overview",
            "wishlist_list",
            "wishlist_toggle",
            "history_list",
            "history_add",
            "history_clear",
            "saved_get",
            "saved_save",
            "saved_delete",
            "preferences_update",
          ],
        },
        productId: { type: "string", maxLength: 80 },
        scope: { type: "string", enum: ["all", "address", "payment"], default: "all", description: "For saved_delete" },
        emailNotifications: { type: "boolean", description: "For preferences_update" },
        browsingHistoryEnabled: { type: "boolean", description: "For preferences_update" },
        profile: {
          type: "object",
          additionalProperties: false,
          description: "For saved_save (CVV/CVC is strictly rejected/never persisted)",
          properties: {
            customerName: { type: "string", maxLength: 60 },
            customerKana: { type: "string", maxLength: 80 },
            customerEmail: { type: "string", format: "email", maxLength: 120 },
            customerPhone: { type: "string", maxLength: 16 },
            postalCode: { type: "string", maxLength: 10 },
            prefecture: { type: "string", enum: PREFECTURES_ENUM },
            addressLine1: { type: "string", maxLength: 160 },
            addressLine2: { type: "string", maxLength: 160 },
            deliveryTime: { type: "string", enum: DELIVERY_TIMES_ENUM },
            paymentMethod: { type: "string", enum: ["credit_card", "paypay", "bank_transfer", "konbini"] },
            cardNumber: { type: "string", maxLength: 24 },
            cardName: { type: "string", maxLength: 60 },
            cardExp: { type: "string", maxLength: 10 },
            cardInstallments: { type: "string", enum: INSTALLMENTS_ENUM },
            paypayPhone: { type: "string", maxLength: 16 },
            konbiniStore: { type: "string", enum: KONBINI_ENUM },
          },
        },
      },
    },
    outputSchema: ERROR_OUTPUT_SCHEMA,
  },
  {
    name: "support",
    title: "Support, Policies, FAQ & Newsletter / サポート・規約・FAQ検索・メルマガ",
    description:
      "Read topic-specific company/legal/shipping/returns/warranty/points/payment/hours/privacy/security/accessibility/faq digests, search FAQs (multi-word AND), submit a validated support inquiry, or subscribe/unsubscribe newsletter. Example: {action:'info', topic:'shipping'} or {action:'faq_search', q:'領収書 インボイス'}",
    annotations: {
      title: "Support, Policies, FAQ & Newsletter",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["info", "faq_search", "inquiry", "newsletter", "newsletter_unsubscribe"] },
        topic: {
          type: "string",
          enum: [
            "company",
            "tokushoho",
            "shipping",
            "returns",
            "warranty",
            "points",
            "payment",
            "hours",
            "privacy",
            "security",
            "accessibility",
            "faq",
            "all",
          ],
          default: "all",
        },
        q: { type: "string", maxLength: 100, description: "Search keyword for faq_search" },
        category: { type: "string", enum: INQUIRY_CAT_ENUM, description: "For inquiry" },
        orderNumber: { type: "string", maxLength: 40 },
        name: { type: "string", maxLength: 60 },
        email: { type: "string", format: "email", maxLength: 120 },
        phone: { type: "string", maxLength: 16 },
        message: { type: "string", maxLength: 2000 },
      },
    },
    outputSchema: ERROR_OUTPUT_SCHEMA,
  },
  {
    name: "compliance",
    title: "Product Safety & External Board / 製品安全情報・社外掲示板",
    description:
      "Inspect PSE/Giteki/Food Sanitation safety notices (list & detail), submit a product safety incident report, or interact with the public External Notice Board (list, thread, post, reply, upvote, report). Example: {action:'safety_list', limit:10} or {action:'safety_detail', noticeId:'SAF-2026-001'}",
    annotations: {
      title: "Product Safety & External Board",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["action"],
      properties: {
        action: {
          type: "string",
          enum: [
            "safety_list",
            "safety_detail",
            "safety_report",
            "board_list",
            "board_thread",
            "board_post",
            "board_reply",
            "board_upvote",
            "board_report",
          ],
        },
        noticeId: { type: "string", maxLength: 40, description: "For safety_detail (e.g. SAF-2026-001)" },
        category: { type: "string", maxLength: 60 },
        q: { type: "string", maxLength: 100 },
        postId: { type: "integer", minimum: 1 },
        limit: { type: "integer", default: 10, minimum: 1, maximum: 30 },
        offset: { type: "integer", default: 0, minimum: 0, maximum: 500 },
        cursor: { type: "string", pattern: "^o:[0-9]+$" },
        title: { type: "string", maxLength: 100 },
        body: { type: "string", maxLength: 2000 },
        authorName: { type: "string", maxLength: 40 },
        authorRole: { type: "string", maxLength: 30 },
        reason: { type: "string", maxLength: 200, description: "For board_report" },
        productName: { type: "string", maxLength: 120 },
        orderNumber: { type: "string", maxLength: 40 },
        symptomType: { type: "string", enum: SAFETY_SYMPTOM_ENUM },
        reporterName: { type: "string", maxLength: 60 },
        reporterEmail: { type: "string", format: "email", maxLength: 120 },
        reporterPhone: { type: "string", maxLength: 16 },
      },
    },
    outputSchema: ERROR_OUTPUT_SCHEMA,
  },
];

export const MCP_RESOURCES = [
  {
    uri: "monofield://store/guide",
    name: "store-guide",
    title: "Store Rules, Shipping, Points & Muse Mode Guide / ご利用ガイド・配送・ポイント・Museモード",
    mimeType: "text/plain; charset=utf-8",
    size: 1680,
    annotations: { audience: ["user", "assistant"], priority: 0.95 },
    description: "Unified store rules: post-discount ¥3,000 free shipping (incl. Okinawa/islands), 14:00 business-day cutoff, 12/29-1/3 closure, points, coupons, payments, and Muse mode (?muse=1).",
  },
  {
    uri: "monofield://company/profile",
    name: "company-profile",
    title: "Corporate Profile, Tokushoho & Banking / 会社概要・特定商取引法・振込先",
    mimeType: "text/plain; charset=utf-8",
    size: 1520,
    annotations: { audience: ["user", "assistant"], priority: 0.9 },
    description: "Verified corporate profile (法人番号 5011001154829 / インボイス T5011001154829), MUFG Shibuya Meijidori Branch 470, Tokushoho, and returns center.",
  },
  {
    uri: "monofield://compliance/safety",
    name: "compliance-safety",
    title: "Product Safety Compliance & Live Notices / 製品安全コンプライアンス・公開告知一覧",
    mimeType: "text/plain; charset=utf-8",
    size: 2100,
    annotations: { audience: ["user", "assistant"], priority: 0.9 },
    description: "PSE, Giteki, Food Sanitation Law compliance summary + live published safety notices (0 recalls).",
  },
];

export const MCP_RESOURCE_TEMPLATES = [
  {
    uriTemplate: "monofield://products/{productId}",
    name: "product-digest",
    title: "Product Specification Digest / 商品仕様・在庫・バリエーション概要",
    mimeType: "application/json; charset=utf-8",
    description: "Compact JSON specification, variant pricing/stock, and compliance digest for any product id, slug, or SKU.",
  },
  {
    uriTemplate: "monofield://safety/{noticeId}",
    name: "safety-notice-detail",
    title: "Product Safety Notice Detail / 製品安全告知 詳細",
    mimeType: "text/plain; charset=utf-8",
    description: "Full text of a specific safety notice (e.g. monofield://safety/SAF-2026-001).",
  },
];

export const MCP_PROMPTS = [
  {
    name: "shop_assistant",
    title: "Shopping Assistant / お買い物提案アシスタント",
    description: "Mono FIELD shopping assistant prompt optimized for low-token product discovery, comparison, and checkout.",
    arguments: [
      { name: "goal", description: "User shopping goal or product category", required: false },
      { name: "budget", description: "Maximum budget in JPY", required: false },
    ],
  },
  {
    name: "product_advisor",
    title: "Product Comparison Advisor / 商品仕様・レビュー比較アドバイザー",
    description: "Compare specifications, variants, compliance marks, and customer reviews for a specific Mono FIELD product or category.",
    arguments: [
      { name: "query", description: "Product name, SKU, or category to compare", required: true },
    ],
  },
  {
    name: "order_support",
    title: "Order & RMA Support / 注文照会・キャンセル・返品保証サポート",
    description: "Assist with order tracking, pre-shipment cancellation (14:00 cutoff), RMA return/warranty, or compliance questions.",
    arguments: [
      { name: "orderNumber", description: "Order number (e.g. MF-20261226-A1B2C3)", required: false },
    ],
  },
];

const TOPIC_DIGESTS: Record<string, string> = {
  company: [
    "【会社概要・運営体制（最終更新: 2026年12月26日）】",
    "商号: 株式会社Mono FIELD (Mono FIELD Inc.) / 設立: 2023年4月10日",
    "資本金: 3,000万円（資本金2,000万円・資本準備金1,000万円） / 決算期: 3月31日 / 従業員: 18名（5部門）",
    "代表者: 代表取締役CEO 橘 遼太郎 / 個人情報保護管理者: 取締役COO 佐伯 健一",
    "法人番号: 5011001154829 / 適格請求書発行事業者登録番号: T5011001154829",
    "本社: 〒150-0002 東京都渋谷区渋谷2-19-15 MF渋谷スクエア 6F（オンライン専業・店頭販売なし）",
    "公式ストアURL: https://mono-field.pages.dev / 公式メールドメイン: monofield.jp",
    "電話窓口: 03-6412-8840（平日 10:00〜18:00、土日祝・年末年始 12/29〜1/3休業） / FAX: 03-6412-8849（24時間・聴覚障害者向け代替窓口）",
    "メール窓口: support@monofield.jp / 製品安全緊急窓口: safety@monofield.jp（24時間監視） / 法人窓口: 03-6412-8841 (corporate@monofield.jp)",
  ].join("\n"),
  tokushoho: [
    "【特定商取引法に基づく表記（改定日: 2026年12月26日）】",
    "販売事業者: 株式会社Mono FIELD / 運営統括責任者: 橘 遼太郎 / 適格請求書登録番号: T5011001154829",
    "配送料: クーポン・ポイント割引後の商品代金合計 税込3,000円以上で沖縄県・離島を含め全国送料無料（3,000円未満: 本州・北海道・四国・九州 ¥660 / 沖縄県・離島［郵便番号判定含む］ ¥1,320）",
    "その他料金: 銀行振込手数料（お客様負担） / コンビニ決済手数料 ¥220（上限 ¥300,000） / 有料ギフト梱包 ¥550",
    "支払方法: クレジットカード（VISA/Mastercard/JCB/AMEX[15桁・4桁CID]/Diners[14桁]・一括/2/3/6/12回/リボ※3回以上・リボは¥3,000以上）、PayPay（確定後15分以内決済）、銀行振込（三菱UFJ銀行 0005 渋谷明治通支店 店番470 普通 4829103 カ）モノフィールド）、コンビニ前払い（主要5社）",
    "支払期限: 前払いは注文日から7日以降の営業日（土日祝・年末年始 12/29〜1/3回避）まで",
    "購入数量上限: 1注文につき1商品あたり合算1〜5個（6点以上は法人窓口 03-6412-8841）",
  ].join("\n"),
  shipping: [
    "【配送・出荷・年末年始スケジュール（2026年12月26日現在）】",
    "配送業者: ヤマト運輸 宅急便（日本国内限定・海外発送不可）",
    "送料: 割引後商品小計 税込3,000円以上で沖縄県・離島を含め全国送料無料（3,000円未満: 本州・北海道・四国・九州 ¥660 / 沖縄県・離島郵便番号エリア ¥1,320）",
    "出荷締切: 営業日（平日）14:00までの決済確定・入金確認で当日出荷。14:00以降・土日祝・休業日は翌営業日出荷。",
    "発送前キャンセル締切: 当日出荷対象は営業日14:00まで／営業時間外・休業日注文は翌営業日14:00まで（出荷手配開始前・隙間なし）。",
    "休業日: 土日祝日および年末年始休業（12月29日〜1月3日）。配送希望日指定は1月4日以降（沖縄・離島は標準+2日加算）。",
    "ギフト梱包: 有料 ¥550（税込・簡易包装/ギフトボックス/のし/メッセージカード対応・金額非記載納品書）。",
  ].join("\n"),
  returns: [
    "【返品・交換・キャンセルポリシー（改定日: 2026年12月26日）】",
    "発送前キャンセル: 出荷手配開始前（当日出荷対象は営業日14:00まで／営業時間外・休業日注文は翌営業日14:00まで）無料キャンセル・即時在庫戻入・獲得予定ポイント取消・利用ポイント返還。",
    "初期不良・破損・誤配送: 商品到着日を含む14日以内にRMA取得のうえヤマト運輸着払い返送で新品交換または全額返金。",
    "お客様都合返品: 商品到着日を含む30日以内・未開封未使用・付属品完備品のみ（お客様元払い・初回送料/決済手数料/ギフト料は返金除外）。衛生消耗品・開封済イヤホン/ヘッドホン/ブラシ/タオル・開封済記録メディアは対象外。",
    "返送先（事前RMA必須）: 〒272-0127 千葉県市川市塩浜2-18-3 ロジポート市川 3F 提携物流センター内 株式会社Mono FIELD 返品・検品受付係",
  ].join("\n"),
  warranty: [
    "【1年間国内店舗保証】",
    "保証期間: 商品到着日（配送完了日）を起算日として1年間。保証交換品は「初回保証残存期間」または「交換日から90日間」の長い方を適用。",
    "対象製品: 電気機器・オーディオ・電源・バッテリー・PC周辺機器・計測機器の正常使用における自然故障（当社着払い負担にて無償良品交換または修理）。",
    "対象外: 乾電池・スポンジ・爪楊枝・割り箸・鉛筆等の消耗品・日用雑貨、記録メディアのデータ消失、落下・水没・改造・海外転送後の故障。",
  ].join("\n"),
  points: [
    "【Mono FIELD ポイント制度】",
    "付与率: クーポン・ポイント割引適用後の商品代金合計（税込・送料/決済手数料/ギフト料除外）50円につき1pt（端数切り捨て）。",
    "確定時期: クレカ・PayPayは出荷後確定、銀行振込・コンビニ払いは入金確認後確定（未入金時は付与予定ステータス、キャンセル時は0pt取消）。",
    "利用条件: 1pt＝¥1として100pt以上1pt単位でチェックアウト時に利用可能。キャンセル時は利用ポイントを即時返還。",
    "有効期限: 最終ポイント付与日から1年間。",
  ].join("\n"),
  payment: [
    "【お支払い方法・手数料・上限】",
    "1. クレジットカード（手数料無料・一括/2/3/6/12回/リボ※3回以上・リボは税込3,000円以上）：VISA / Mastercard / JCB（16桁・3桁CSC）、American Express（15桁・4桁CID）、Diners Club（14桁・3桁CSC）。CVV/CVC/CIDは一切保存しません。",
    "2. PayPayオンライン決済（手数料無料）：注文確定後15分以内に決済手続きを完了してください。携帯電話番号（070/080/090）の入力が必要です。",
    "3. 銀行振込（前払い・振込手数料お客様負担）：三菱UFJ銀行（0005）渋谷明治通支店（店番470）普通 4829103 カ）モノフィールド。ご依頼人名に「注文番号下6桁＋お名前」をご入力ください。",
    "4. コンビニ支払い（前払い・手数料税込220円・上限税込300,000円）：セブン-イレブン / ローソン / ファミリーマート / ミニストップ / セイコーマート。",
  ].join("\n"),
  hours: [
    "【営業時間・お問い合わせ窓口・休業日】",
    "電話サポート: 03-6412-8840（平日 10:00〜18:00／土日祝・年末年始 12/29〜1/3休業）",
    "法人専用窓口: 03-6412-8841 / corporate@monofield.jp（平日 10:00〜18:00）",
    "FAX代替窓口（聴覚・発話に困難があるお客様向け）: 03-6412-8849（24時間受付・翌営業日返信）",
    "メール・フォーム窓口: support@monofield.jp（24時間受付・通常1営業日以内返信）",
    "製品安全緊急連絡窓口: safety@monofield.jp（24時間監視体制）",
  ].join("\n"),
  privacy: [
    "【プライバシーポリシー要旨（改定日: 2026年12月26日）】",
    "個人情報保護管理者: 取締役COO 佐伯 健一 / 相談窓口: privacy@monofield.jp",
    "CVV/CVC非保持: クレジットカードのセキュリティコード（CVV/CVC/CID）はログイン有無にかかわらずサーバー・DB・ログへ一切保存しません。",
    "オプトイン保存: Googleログイン時に取得するのは氏名・メール・アイコンのみ。住所・下4桁マスク済カード情報はチェックアウト時の明示同意時のみ保存し、マイページから住所/決済個別に削除可能。",
    "保有期間: 注文・帳簿記録は法令に基づき7年間、お問い合わせ記録は3年間、任意Cookie同意履歴は1年間保持。開示・訂正・削除請求およびアカウント退会は本人確認後14営業日以内（オンライン退会・JSONエクスポートは即時）に対応。",
  ].join("\n"),
  security: [
    "【情報セキュリティ基本方針要旨（改定日: 2026年12月26日）】",
    "通信防御: 常時HTTPS (TLS 1.3) / HSTS / CSP / X-Frame-Options / Permissions-Policy / 厳格CORS / CSRF検証 / D1レート制限。",
    "決済・在庫保全: 冪等キーによる二重課金防止、原子的条件付き在庫引当、Luhn+ブランド桁数検証、CVV完全非保持、不変監査ログ。",
    "認証・API保護: MCP accountはBearerトークンまたはログインセッション必須（X-User-Email単独不可）、orders_lookupは注文番号＋メール2要素照合または認証必須。",
    "CSIRT脆弱性報告窓口: security@monofield.jp（/.well-known/security.txt 公開）",
  ].join("\n"),
  accessibility: [
    "【ウェブアクセシビリティ方針（JIS X 8341-3:2016 / WCAG 2.1 AA 準拠目標）】",
    "対応状況: スキップリンク、セマンティックランドマーク（banner/navigation/main/contentinfo）、明確なフォーカス表示、WCAG AA 4.5:1以上のコントラスト比、キーボード操作、代替テキスト、エラー時のaria-invalid/aria-describedby対応を継続改善しています。",
    "代替お問い合わせ窓口: 電話操作・画面操作に困難がある場合はメール（support@monofield.jp）またはFAX（03-6412-8849・24時間受付）にてご注文・照会を代行サポートいたします。",
    "公開ページ: https://mono-field.pages.dev/legal/accessibility",
  ].join("\n"),
  faq: FAQ_CATEGORIES.map(
    (cat) => `■ ${cat.category}\n${cat.items.map((it) => `Q. ${it.q}\nA. ${it.a}`).join("\n")}`
  ).join("\n\n"),
};

async function getResourceText(uri: string, env: ApiEnv): Promise<{ mimeType: string; text: string } | null> {
  if (uri === "monofield://store/guide") {
    return {
      mimeType: "text/plain; charset=utf-8",
      text: [
        "Mono FIELD 公式オンラインストア — Quick Rules（最終更新: 2026年12月26日）",
        "URL: https://mono-field.pages.dev | Muse Mode: https://mono-field.pages.dev/?muse=1 | MCP: https://mono-field.pages.dev/mcp",
        "取扱商品: 全45製品 / 6カテゴリー（オーディオ・電源/バッテリー・PC周辺機器/記録メディア・生活家電/計測機器・キッチン/テーブルウェア・生活雑貨/文具）",
        "",
        TOPIC_DIGESTS.shipping,
        "",
        TOPIC_DIGESTS.points,
        "",
        "【クーポン（1注文1種・併用不可）】",
        "- 初回ご注文限定150円OFF（同一アカウント・正規化メール1回限り）",
        "- 税込6,000円以上 1,000円OFF（有効期限: 2027年3月31日）",
        "- ニュースレター登録会員 3%OFF（割引上限3,000円・端数切捨）",
        "",
        "【Museモード（低コンテキストUI）ガイド】",
        "/?muse=1 でテーブル型・画像非自動読込の超軽量UIを起動可能。商品詳細・ランキング・お気に入り・カート・チェックアウト・注文照会を最小トークンで完結できます（通常URL「/」は自動的にMuseモードへ切り替わりません）。",
      ].join("\n"),
    };
  }
  if (uri === "monofield://company/profile") {
    return {
      mimeType: "text/plain; charset=utf-8",
      text: [TOPIC_DIGESTS.company, "---", TOPIC_DIGESTS.tokushoho, "---", TOPIC_DIGESTS.returns].join("\n"),
    };
  }
  if (uri === "monofield://compliance/safety") {
    const notices = await env.DB.prepare(
      "SELECT id, published_at, category, severity, status, title, target_products FROM safety_notices ORDER BY published_at DESC, id DESC LIMIT 20"
    ).all<{
      id: string;
      published_at: string;
      category: string;
      severity: string;
      status: string;
      title: string;
      target_products: string;
    }>();
    const listLines = (notices.results || []).map(
      (n) => `- [${n.id}] (${n.published_at} / ${n.category} / ${n.status}) ${n.title} ｜ 対象: ${n.target_products}`
    );
    return {
      mimeType: "text/plain; charset=utf-8",
      text: [
        "Mono FIELD 製品安全コンプライアンス（最終更新: 2026年12月26日 ／ リコール件数: 0件）",
        "電気用品安全法（PSE）: 関東経済産業局へ輸入事業届出済（株式会社Mono FIELD）。充電器・モバイルバッテリー・電気ケトル・充電式家電を入荷ロットごとに照合。",
        "電波法（技適マーク）: Bluetoothオーディオ・無線キーボード・縦型エルゴマウス・4G GPS・Raspberry Pi 4 8GBの技適取得を確認。",
        "食品衛生法: タンブラー・折りたたみ電気ケトル・キッチンバサミ・果物バサミ・包丁研ぎ機・竹爪楊枝・割り箸の材質基準適合を確認。",
        "緊急安全連絡: safety@monofield.jp（24時間監視） / 公開ページ: /compliance/safety ・ /compliance/board",
        "",
        `【公開中の製品安全情報・検査記録（${listLines.length}件）】`,
        ...listLines,
      ].join("\n"),
    };
  }

  // Dynamic Resource Template 1: monofield://products/{productId}
  const prodMatch = uri.match(/^monofield:\/\/products\/([^/?#]+)$/);
  if (prodMatch) {
    const lookup = decodeURIComponent(prodMatch[1]).trim().toLowerCase();
    const row = await env.DB.prepare(`
      SELECT p.*, COUNT(r.id) AS review_count, COALESCE(AVG(r.rating), 0) AS avg_rating
      FROM products p LEFT JOIN reviews r ON r.product_id = p.id
      WHERE LOWER(p.id) = ? OR LOWER(p.slug) = ? OR LOWER(p.sku) = ?
      GROUP BY p.id
    `)
      .bind(lookup, lookup, lookup)
      .first<Record<string, unknown>>();
    if (!row) return null;
    const variants = JSON.parse(String(row.variants_json || "[]"));
    const specs = JSON.parse(String(row.specs_json || "[]"));
    const included = JSON.parse(String(row.included_json || "[]"));
    return {
      mimeType: "application/json; charset=utf-8",
      text: JSON.stringify(
        {
          id: row.id,
          slug: row.slug || row.id,
          sku: row.sku,
          brand: row.brand,
          name: row.name,
          category: row.category,
          currency: "JPY",
          taxIncluded: true,
          price: row.price,
          points: Math.floor(Number(row.price) / 50),
          stock: Number(row.stock),
          stockStatus: stockText(Number(row.stock)),
          releaseDate: row.release_date,
          rating: Math.round(Number(row.avg_rating || 0) * 100) / 100,
          reviewCount: Number(row.review_count || 0),
          variants,
          specs,
          included,
        },
        null,
        2
      ),
    };
  }

  // Dynamic Resource Template 2: monofield://safety/{noticeId}
  const safetyMatch = uri.match(/^monofield:\/\/safety\/([^/?#]+)$/);
  if (safetyMatch) {
    const noticeId = decodeURIComponent(safetyMatch[1]).trim().toUpperCase();
    const row = await env.DB.prepare("SELECT * FROM safety_notices WHERE UPPER(id) = ?")
      .bind(noticeId)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      mimeType: "text/plain; charset=utf-8",
      text: [
        `[${row.id}] ${row.title}`,
        `公開日: ${row.published_at} | 区分: ${row.category} | 重要度: ${row.severity} | ステータス: ${row.status}`,
        `対象製品: ${row.target_products}`,
        "",
        String(row.summary || ""),
        "",
        String(row.details || ""),
      ].join("\n"),
    };
  }

  return null;
}

export function buildLlmsTxt(): string {
  return [
    "# Mono FIELD — Official Online Store (AI Agent & Meta Muse Guide v2.5.0)",
    `Last-Updated: ${MCP_DOC_LAST_MODIFIED}`,
    "",
    "## Store Overview & Verified Corporate Identity",
    "- Operator: 株式会社Mono FIELD (Mono FIELD Inc.) / 法人番号: 5011001154829 / インボイス登録番号: T5011001154829",
    "- HQ: 〒150-0002 東京都渋谷区渋谷2-19-15 MF渋谷スクエア 6F（オンライン専業）",
    "- Phone: 03-6412-8840（平日 10:00-18:00、土日祝・年末年始12/29-1/3休業） / FAX: 03-6412-8849（24h） / Email: support@monofield.jp / Safety 24h: safety@monofield.jp",
    "- Bank Transfer: 三菱UFJ銀行（0005）渋谷明治通支店（店番470）普通 4829103 カ）モノフィールド",
    "- Catalog: 45 products across 6 categories (" + VALID_CATEGORIES.join(" / ") + ")",
    "- Shipping: Discounted product subtotal >= ¥3,000 => FREE nationwide (incl. Okinawa & remote islands); < ¥3,000 => ¥660 (mainland/Hokkaido/Shikoku/Kyushu) or ¥1,320 (Okinawa & remote island postal zones).",
    "- Cutoff & Schedule: Business-day 14:00 cutoff for same-day shipping & pre-shipment cancel (non-business-day orders cancelable until next business day 14:00). Year-end closure: 12/29-1/3.",
    "- Payments: Credit Card (VISA/MC/JCB/AMEX 15d+4CID/Diners 14d, Luhn verified, CVV never stored), PayPay (mobile required, 15m window), Bank Transfer (7d+ business-day due date), Konbini (¥220 fee, max ¥300,000).",
    "- Returns & Warranty: Initial defect 14 days (store pays), unopened return 30 days (customer pays; shipping/fees excluded), 1-year domestic store warranty on electronics/audio/power/PC/measurement.",
    "- Points: 1pt per ¥50 discounted product subtotal (rounded down); redeem >=100pt in 1pt increments (1pt=¥1); expires 1 year from last earn; unpaid bank/konbini points remain pending until paid.",
    "",
    "## Remote MCP Server (Preferred Low-Token Interface)",
    "- Endpoint: https://mono-field.pages.dev/mcp (Streamable HTTP, JSON-RPC 2.0, protocols: 2025-06-18, 2025-03-26, 2024-11-05)",
    "- Discovery JSON: https://mono-field.pages.dev/.well-known/mcp.json",
    "- Muse Mode Web UI: https://mono-field.pages.dev/?muse=1",
    "- Mandatory Authentication & Scope Separation: ALL POST/DELETE /mcp requests require `Authorization: Bearer <token>` (issued at https://mono-field.pages.dev/account?tab=mcp) or an authenticated same-origin Google session cookie. Tokens support `read` (read-only) vs `read,write` (read + order/cancel/RMA/review/account mutations; issuing write tokens requires Google step-up re-authentication).",
    "- Session Lifecycle: 1) POST initialize (with Bearer token) -> save `Mcp-Session-Id` header. 2) Pass `Mcp-Session-Id` + `Authorization: Bearer <token>` on all calls. 3) DELETE /mcp to close.",
    "- Deterministic Commit Verification: Pass `idempotencyKey` on `order`. If a network interruption occurs, call `orders_lookup(action='lookup', idempotencyKey='...')` to deterministically verify `committed: true|false` without risking duplicate orders.",
    "- Error Format: Structured JSON `{ ok: false, committed: false, requestId, error: { code, message, field?, retryable, nextStep?, allowedValues? } }` with `structuredContent` on every `tools/call`.",
    "",
    "## Available MCP Tools (10 tools — Read vs Write Scopes)",
    "- [read] catalog(q?, category?, brand?, sort='recommended', limit=10 [1..45], offset=0, cursor?, fmt='tsv'|'json'): Search/filter/sort 45 items.",
    "- [read] product(id, includeReviews?, reviewLimit=5 [0..25]): Full product specs, per-variant price/stock, shipping estimate, related items.",
    "- [read] rankings(category?, period='30d'|'90d'|'all'|'revenue'|'velocity', limit=10 [1..45], offset=0, fmt='tsv'|'json'): Live rankings.",
    "- [read/write] reviews(action='list'[read]|'post'[write]|'helpful'[write], ...): List/post/toggle-helpful reviews.",
    "- [read] coupon(code, subtotal [1..10000000], email?): Validate coupon.",
    "- [write] order(idempotencyKey?, items[], customer{}, delivery?, couponCode?, pointsToUse?, saveProfile?, payment{method, paymentToken?, ...}): Place validated idempotent tokenized order.",
    "- [read/write] orders_lookup(action='lookup'[read]|'cancel'[write]|'return_request'[write], orderNumber?, rmaNumber?, idempotencyKey?, ...): Order lookup/commit check, pre-shipment cancel, or RMA.",
    "- [read/write] account(action='overview'|'wishlist_list'|'history_list'|'saved_get'[read], 'wishlist_toggle'|'history_add'|'history_clear'|'saved_save'|'saved_delete'|'preferences_update'[write]): Account management (saved PII edits require step-up re-auth).",
    "- [read/write] support(action='info'|'faq_search'[read], 'inquiry'|'newsletter'|'newsletter_unsubscribe'[write]): Policies, FAQ search, inquiries, newsletter.",
    "- [read/write] compliance(action='safety_list'|'safety_detail'|'board_list'|'board_thread'[read], 'safety_report'|'board_post'|'board_reply'|'board_upvote'|'board_report'[write]): Safety notices + board.",
    "",
    "## Resources, Templates, Prompts & Capabilities",
    "- Capabilities: tools, resources (subscribe:true), prompts, logging (logging/setLevel), completions (completion/complete).",
    ...MCP_RESOURCES.map((r) => `- Resource ${r.uri}: ${r.description}`),
    ...MCP_RESOURCE_TEMPLATES.map((t) => `- Template ${t.uriTemplate}: ${t.description}`),
    ...MCP_PROMPTS.map((p) => `- Prompt ${p.name}: ${p.description}`),
    "",
    "## Changelog",
    "- v2.5.0 (2026-12-26): Enforced mandatory Bearer/session authentication on all POST/DELETE /mcp calls, separated `read` vs `read,write` scopes with INSUFFICIENT_SCOPE errors, added `paymentToken` checkout and `idempotencyKey` deterministic commit verification, and added `requestId` + `committed` outcome flags.",
  ].join("\n");
}

export function buildWellKnownMcp(): Record<string, unknown> {
  return {
    schema_version: 2,
    name: "mono-field",
    title: "Mono FIELD Official Online Store MCP",
    version: SERVER_INFO.version,
    updated_at: MCP_DOC_LAST_MODIFIED,
    description:
      "Authenticated Streamable HTTP MCP v2.5.0 server with mandatory Bearer/session auth, explicit read/write scope separation, tokenized payments, deterministic idempotencyKey commit verification, and 10 bilingual tools.",
    protocol_versions: [...SUPPORTED_PROTOCOL_VERSIONS],
    transport: "streamable_http",
    url: "https://mono-field.pages.dev/mcp",
    session_required: true,
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: true, listChanged: false },
      prompts: { listChanged: false },
      logging: {},
      completions: {},
    },
    auth: {
      required_for_all_post_and_delete: true,
      header: "Authorization: Bearer <token>",
      scopes: {
        read: "Catalog, product details, rankings, coupon check, review list, order lookup, account overview/wishlist/history, support info/FAQ, safety/board reads.",
        write: "Order creation, cancel/RMA, review/board posting & votes, inquiry/newsletter, wishlist/history/profile mutations (issuing write tokens requires Google step-up re-auth).",
      },
      token_issuance_url: "https://mono-field.pages.dev/account?tab=mcp",
      note: "Unauthenticated POST /mcp requests return HTTP 401 with WWW-Authenticate: Bearer. X-User-Email header alone is never accepted.",
    },
    store: {
      operator: "株式会社Mono FIELD",
      corporate_number: "5011001154829",
      invoice_number: "T5011001154829",
      currency: "JPY",
      tax_included: true,
      product_count: 45,
      categories: [...VALID_CATEGORIES],
      free_shipping_threshold_jpy: 3000,
      cutoff_jst: "14:00 (business days)",
    },
    muse_mode_url: "https://mono-field.pages.dev/?muse=1",
    llms_txt: "https://mono-field.pages.dev/llms.txt",
    tools: MCP_TOOLS.map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      annotations: t.annotations,
    })),
    resources: MCP_RESOURCES.map((r) => ({
      uri: r.uri,
      name: r.name,
      title: r.title,
      mimeType: r.mimeType,
      description: r.description,
    })),
    resource_templates: MCP_RESOURCE_TEMPLATES,
    prompts: MCP_PROMPTS.map((p) => ({ name: p.name, title: p.title, description: p.description })),
  };
}

// =========================================================================
// Structured Validation & Response Helpers
// =========================================================================

type ToolErrorCode =
  | "INVALID_ARGUMENT"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INSUFFICIENT_SCOPE"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

interface ToolExecResult {
  text: string;
  structured?: Record<string, unknown>;
  isError?: boolean;
}

function makeRequestId(): string {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return `req_${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}`;
}

function mcpErr(
  code: ToolErrorCode,
  message: string,
  fieldOrOpts?:
    | string
    | {
        field?: string;
        retryable?: boolean;
        committed?: boolean;
        nextStep?: string;
        allowedValues?: readonly string[];
        invalidValue?: unknown;
        fields?: Record<string, string>;
      }
): ToolExecResult {
  const opts = typeof fieldOrOpts === "string" ? { field: fieldOrOpts } : fieldOrOpts || {};
  const retryable = opts.retryable ?? (code === "RATE_LIMITED" || code === "INTERNAL_ERROR");
  const requestId = makeRequestId();
  const payload: Record<string, unknown> = {
    ok: false,
    committed: opts.committed ?? false,
    requestId,
    error: {
      code,
      message,
      retryable,
      ...(opts.field ? { field: opts.field } : {}),
      ...(opts.invalidValue !== undefined ? { invalidValue: opts.invalidValue } : {}),
      ...(opts.allowedValues ? { allowedValues: [...opts.allowedValues] } : {}),
      ...(opts.fields ? { fields: opts.fields } : {}),
      ...(opts.nextStep ? { nextStep: opts.nextStep } : {}),
    },
  };
  return {
    text: JSON.stringify(payload),
    structured: payload,
    isError: true,
  };
}

function mcpJsonOk(payload: Record<string, unknown>, isError = false): ToolExecResult {
  const enriched: Record<string, unknown> = {
    requestId: payload.requestId || makeRequestId(),
    ...payload,
  };
  return {
    text: JSON.stringify(enriched),
    structured: enriched,
    isError,
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function checkAllowedKeys(
  obj: Record<string, unknown>,
  allowed: Set<string>,
  prefix = ""
): { ok: true } | { ok: false; err: ToolExecResult } {
  for (const k of Object.keys(obj)) {
    if (!allowed.has(k)) {
      const f = prefix ? `${prefix}.${k}` : k;
      return {
        ok: false,
        err: mcpErr("INVALID_ARGUMENT", `未定義のパラメータが指定されました: ${f}`, {
          field: f,
          allowedValues: Array.from(allowed),
          nextStep: "tools/list の inputSchema に定義されたパラメータ名のみを指定してください。",
        }),
      };
    }
  }
  return { ok: true };
}

function parseStrictInt(
  raw: unknown,
  field: string,
  min: number,
  max: number,
  fallback?: number
): { ok: true; value: number } | { ok: false; err: ToolExecResult } {
  if (raw === undefined) {
    if (fallback !== undefined) return { ok: true, value: fallback };
    return { ok: false, err: mcpErr("INVALID_ARGUMENT", `${field} は必須の整数です。`, { field }) };
  }
  if (typeof raw !== "number" || !Number.isInteger(raw)) {
    return {
      ok: false,
      err: mcpErr("INVALID_ARGUMENT", `${field} は整数で指定してください。`, { field, invalidValue: raw }),
    };
  }
  if (raw < min || raw > max) {
    return {
      ok: false,
      err: mcpErr("INVALID_ARGUMENT", `${field} は ${min}〜${max} の範囲で指定してください。`, {
        field,
        invalidValue: raw,
      }),
    };
  }
  return { ok: true, value: raw };
}

function parseStrictString(
  raw: unknown,
  field: string,
  opts?: { required?: boolean; maxLength?: number; enumValues?: readonly string[]; defaultVal?: string }
): { ok: true; value: string } | { ok: false; err: ToolExecResult } {
  if (raw === undefined) {
    if (opts?.required) {
      return {
        ok: false,
        err: mcpErr("INVALID_ARGUMENT", `${field} は必須です。`, {
          field,
          ...(opts.enumValues ? { allowedValues: opts.enumValues } : {}),
        }),
      };
    }
    return { ok: true, value: opts?.defaultVal ?? "" };
  }
  if (typeof raw !== "string") {
    return {
      ok: false,
      err: mcpErr("INVALID_ARGUMENT", `${field} は文字列で指定してください。`, { field, invalidValue: raw }),
    };
  }
  const trimmed = raw.trim();
  if (opts?.required && !trimmed) {
    return {
      ok: false,
      err: mcpErr("INVALID_ARGUMENT", `${field} を空にすることはできません。`, {
        field,
        ...(opts.enumValues ? { allowedValues: opts.enumValues } : {}),
      }),
    };
  }
  if (opts?.maxLength && trimmed.length > opts.maxLength) {
    return {
      ok: false,
      err: mcpErr("INVALID_ARGUMENT", `${field} は ${opts.maxLength} 文字以内で指定してください。`, { field }),
    };
  }
  if (opts?.enumValues && trimmed && !opts.enumValues.includes(trimmed)) {
    return {
      ok: false,
      err: mcpErr("INVALID_ARGUMENT", `${field} の値が不正です（許可値: ${opts.enumValues.join(", ")}）。`, {
        field,
        invalidValue: trimmed,
        allowedValues: opts.enumValues,
      }),
    };
  }
  return { ok: true, value: trimmed };
}

function parseStrictBool(
  raw: unknown,
  field: string,
  defaultVal = false
): { ok: true; value: boolean } | { ok: false; err: ToolExecResult } {
  if (raw === undefined) return { ok: true, value: defaultVal };
  if (typeof raw !== "boolean") {
    return {
      ok: false,
      err: mcpErr("INVALID_ARGUMENT", `${field} は真偽値（true/false）で指定してください。`, {
        field,
        invalidValue: raw,
      }),
    };
  }
  return { ok: true, value: raw };
}

function parseCursor(raw: unknown): { ok: true; offset: number | null } | { ok: false; err: ToolExecResult } {
  if (raw === undefined) return { ok: true, offset: null };
  if (typeof raw !== "string" || !/^o:(\d+)$/.test(raw.trim())) {
    return {
      ok: false,
      err: mcpErr("INVALID_ARGUMENT", "無効な cursor が指定されました（例: o:10）。", {
        field: "cursor",
        invalidValue: raw,
      }),
    };
  }
  const n = Number(raw.trim().slice(2));
  if (!Number.isInteger(n) || n < 0 || n > 10000) {
    return { ok: false, err: mcpErr("INVALID_ARGUMENT", "cursor の範囲が不正です。", { field: "cursor" }) };
  }
  return { ok: true, offset: n };
}

function encodeCursor(offset: number): string {
  return `o:${offset}`;
}

function stockText(stock: number): string {
  if (stock <= 0) return "SOLD OUT";
  if (stock < 20) return `残りわずか(残${stock})`;
  if (stock < 100) return `残り${stock}点`;
  return "在庫あり";
}

function cleanCell(v: unknown): string {
  return String(v ?? "").replace(/[\r\n|]+/g, " ").trim();
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface McpAuthPrincipal {
  id: string;
  email: string;
  name: string;
  points: number;
  scopes: string[];
  authMethod: "bearer" | "session";
}

function getRequiredMcpScope(toolName: string, args: Record<string, unknown>): "read" | "write" {
  if (toolName === "order") return "write";
  const action = typeof args.action === "string" ? args.action.trim() : "";
  if (toolName === "reviews") return action === "post" || action === "helpful" ? "write" : "read";
  if (toolName === "orders_lookup") return action === "cancel" || action === "return_request" ? "write" : "read";
  if (toolName === "account") {
    return ["wishlist_toggle", "history_add", "history_clear", "saved_save", "saved_delete", "preferences_update"].includes(action)
      ? "write"
      : "read";
  }
  if (toolName === "support") {
    return ["inquiry", "newsletter", "newsletter_unsubscribe"].includes(action) ? "write" : "read";
  }
  if (toolName === "compliance") {
    return ["safety_report", "board_post", "board_reply", "board_upvote", "board_report"].includes(action) ? "write" : "read";
  }
  return "read";
}

async function authenticateMcpUser(
  request: Request,
  env: ApiEnv
): Promise<McpAuthPrincipal | null> {
  const authHeader = request.headers.get("Authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const rawToken = authHeader.slice(7).trim();
    if (rawToken) {
      const tokenHash = await sha256Hex(rawToken);
      const row = await env.DB.prepare(`
        SELECT u.id, u.email, u.name, u.points, t.scopes, t.expires_at, t.revoked_at
        FROM mcp_api_tokens t
        INNER JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = ? AND u.deleted_at IS NULL
      `)
        .bind(tokenHash)
        .first<{
          id: string;
          email: string;
          name: string;
          points: number;
          scopes?: string | null;
          expires_at?: string | null;
          revoked_at?: string | null;
        }>();
      if (row) {
        if (row.revoked_at) return null;
        if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) return null;
        await env.DB.prepare("UPDATE mcp_api_tokens SET last_used_at = ? WHERE token_hash = ?")
          .bind(getJstNow().isoTimestamp, tokenHash)
          .run()
          .catch(() => {});
        const scopes = (row.scopes || "read")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        return {
          id: row.id,
          email: row.email,
          name: row.name,
          points: row.points,
          scopes: scopes.length > 0 ? scopes : ["read"],
          authMethod: "bearer",
        };
      }
    }
    return null;
  }

  const cookieHeader = request.headers.get("Cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)mf_session=([^;]+)/);
  if (match) {
    const rawSession = decodeURIComponent(match[1]);
    const tokenHash = await sha256Hex(rawSession);
    const row = await env.DB.prepare(`
      SELECT u.id, u.email, u.name, u.points
      FROM sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND s.revoked_at IS NULL AND u.deleted_at IS NULL
    `)
      .bind(tokenHash, Date.now())
      .first<{ id: string; email: string; name: string; points: number }>();
    if (row) {
      return { ...row, scopes: ["read", "write"], authMethod: "session" };
    }
  }

  return null;
}

async function internalApi(
  env: ApiEnv,
  request: Request,
  method: string,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; data: Record<string, unknown> }> {
  const origin = new URL(request.url).origin;
  const headers: Record<string, string> = {
    "X-Forwarded-For": getClientIp(request),
    ...(extraHeaders || {}),
  };
  const cookie = request.headers.get("Cookie");
  if (cookie) headers["Cookie"] = cookie;
  const auth = request.headers.get("Authorization");
  if (auth) headers["Authorization"] = auth;
  const mcpSid = request.headers.get("Mcp-Session-Id");
  if (mcpSid) headers["X-Mcp-Session-Id"] = mcpSid;
  const testMode = request.headers.get("X-MF-Test-Mode");
  if (testMode) headers["X-MF-Test-Mode"] = testMode;
  const testSecret = request.headers.get("X-MF-Test-Secret");
  if (testSecret) headers["X-MF-Test-Secret"] = testSecret;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const req = new Request(`${origin}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const res = await handleApiRequest(req, env);
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data };
}

function mapHttpStatusToCode(status: number): ToolErrorCode {
  if (status === 401) return "UNAUTHORIZED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "CONFLICT";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "INTERNAL_ERROR";
  return "INVALID_ARGUMENT";
}

// =========================================================================
// Tool Execution (Strict Schema + Direct Lean D1 Queries)
// =========================================================================

interface LeanProductRow {
  id: string;
  slug: string | null;
  sku: string;
  brand: string | null;
  name: string;
  english_name: string;
  category: string;
  price: number;
  release_date: string;
  stock: number;
  sales_count: number;
  is_featured: number;
  short_description: string;
  specs_json: string;
  review_count: number;
  avg_rating: number;
}

async function fetchLeanCatalog(db: D1Database): Promise<LeanProductRow[]> {
  const res = await db
    .prepare(`
      SELECT
        p.id, p.slug, p.sku, p.brand, p.name, p.english_name, p.category,
        p.price, p.release_date, p.stock, p.sales_count, p.is_featured,
        p.short_description, p.specs_json,
        COUNT(r.id) AS review_count,
        COALESCE(AVG(r.rating), 0) AS avg_rating
      FROM products p
      LEFT JOIN reviews r ON r.product_id = p.id AND COALESCE(r.is_test, 0) = 0
      GROUP BY p.id
      ORDER BY p.sort_order ASC
    `)
    .all<LeanProductRow>();
  return res.results || [];
}

function computeRankingMetric(p: LeanProductRow, period: string): number {
  const releaseMs = Date.parse(`${p.release_date}T00:00:00+09:00`);
  const ageDays = Number.isFinite(releaseMs) ? Math.max(14, (Date.now() - releaseMs) / 86400000) : 180;
  if (period === "revenue") return p.sales_count * p.price;
  if (period === "velocity") return Math.round((p.sales_count / ageDays) * 100) / 100;
  if (period === "90d") return Math.round(p.sales_count * 0.52);
  if (period === "all") return p.sales_count;
  // default 30d
  return Math.round(p.sales_count * (ageDays < 90 ? 0.34 : 0.22));
}

async function executeMcpTool(
  name: string,
  args: Record<string, unknown>,
  env: ApiEnv,
  request: Request,
  sessionId: string,
  principal: McpAuthPrincipal
): Promise<ToolExecResult> {
  // Enforce explicit read vs write scope separation BEFORE executing any tool!
  const requiredScope = getRequiredMcpScope(name, args);
  if (!principal.scopes.includes(requiredScope)) {
    await writeAuditLog(env.DB, {
      actor: principal.id,
      actorType: "mcp",
      action: "mcp.scope_denied",
      resourceType: "mcp_tool",
      resourceId: name,
      ipAddress: getClientIp(request),
      detail: { requiredScope, grantedScopes: principal.scopes, action: typeof args.action === "string" ? args.action : null },
    });
    return mcpErr(
      "INSUFFICIENT_SCOPE",
      `このツール操作（${name}${typeof args.action === "string" ? `.${args.action}` : ""}）には '${requiredScope}' スコープが必要です（現在のトークン権限: ${principal.scopes.join(", ")}）。`,
      {
        committed: false,
        retryable: false,
        nextStep: "マイページ（https://mono-field.pages.dev/account?tab=mcp）でGoogle再認証のうえ、'read,write' スコープのMCPトークンを発行してください。",
      }
    );
  }

  // 1. catalog
  if (name === "catalog") {
    const keyCheck = checkAllowedKeys(args, new Set(["q", "category", "brand", "sort", "limit", "offset", "cursor", "fmt"]));
    if (!keyCheck.ok) return keyCheck.err;

    const qRes = parseStrictString(args.q, "q", { maxLength: 100 });
    if (!qRes.ok) return qRes.err;
    const catRes = parseStrictString(args.category, "category", { maxLength: 60 });
    if (!catRes.ok) return catRes.err;
    const brandRes = parseStrictString(args.brand, "brand", { maxLength: 60 });
    if (!brandRes.ok) return brandRes.err;
    const sortRes = parseStrictString(args.sort, "sort", {
      enumValues: ["recommended", "ranking", "rating", "reviews", "price_asc", "price_desc", "newest"],
      defaultVal: "recommended",
    });
    if (!sortRes.ok) return sortRes.err;
    const fmtRes = parseStrictString(args.fmt, "fmt", { enumValues: ["tsv", "json"], defaultVal: "tsv" });
    if (!fmtRes.ok) return fmtRes.err;
    const limitRes = parseStrictInt(args.limit, "limit", 1, 45, 10);
    if (!limitRes.ok) return limitRes.err;
    const offsetRes = parseStrictInt(args.offset, "offset", 0, 200, 0);
    if (!offsetRes.ok) return offsetRes.err;
    const cursorRes = parseCursor(args.cursor);
    if (!cursorRes.ok) return cursorRes.err;

    const validCats = [...VALID_CATEGORIES];
    if (catRes.value && !validCats.includes(catRes.value as (typeof VALID_CATEGORIES)[number])) {
      return mcpErr("INVALID_ARGUMENT", `存在しないカテゴリーです: 「${catRes.value}」`, {
        field: "category",
        invalidValue: catRes.value,
        allowedValues: validCats,
        nextStep: "allowedValues のいずれかを完全一致で指定してください。",
      });
    }

    const rows = await fetchLeanCatalog(env.DB);
    const availableBrands = Array.from(new Set(rows.map((r) => r.brand || "").filter(Boolean))).sort();

    let filtered = rows.map((r) => {
      const searchScore = qRes.value
        ? scoreProductSearch(
            {
              id: r.id,
              slug: r.slug || r.id,
              sku: r.sku,
              brand: r.brand || "",
              name: r.name,
              englishName: r.english_name,
              category: r.category,
              price: r.price,
              shortDescription: r.short_description,
              specsText: r.specs_json,
            },
            qRes.value
          )
        : 1;
      return { row: r, searchScore };
    });

    if (catRes.value) filtered = filtered.filter((x) => x.row.category === catRes.value);
    if (brandRes.value) {
      const targetBrand = normalizeBrandAlias(brandRes.value);
      filtered = filtered.filter((x) => normalizeBrandAlias(x.row.brand || "") === targetBrand);
    }
    if (qRes.value) {
      filtered = filtered.filter((x) => x.searchScore > 0);
    }

    const sort = sortRes.value;
    filtered.sort((a, b) => {
      if (qRes.value && sort === "recommended" && b.searchScore !== a.searchScore) {
        return b.searchScore - a.searchScore;
      }
      if (sort === "ranking") {
        return b.row.sales_count - a.row.sales_count || b.row.avg_rating - a.row.avg_rating || a.row.id.localeCompare(b.row.id);
      }
      if (sort === "rating") {
        return (
          b.row.avg_rating - a.row.avg_rating ||
          b.row.review_count - a.row.review_count ||
          b.row.sales_count - a.row.sales_count ||
          a.row.id.localeCompare(b.row.id)
        );
      }
      if (sort === "reviews") {
        return b.row.review_count - a.row.review_count || b.row.avg_rating - a.row.avg_rating || a.row.id.localeCompare(b.row.id);
      }
      if (sort === "price_asc") return a.row.price - b.row.price || a.row.id.localeCompare(b.row.id);
      if (sort === "price_desc") return b.row.price - a.row.price || a.row.id.localeCompare(b.row.id);
      if (sort === "newest") return b.row.release_date.localeCompare(a.row.release_date) || a.row.id.localeCompare(b.row.id);

      const sa = computeRecommendationScore({
        salesCount: a.row.sales_count,
        avgRating: a.row.avg_rating,
        reviewCount: a.row.review_count,
        stock: a.row.stock,
        isFeatured: a.row.is_featured === 1,
      });
      const sb = computeRecommendationScore({
        salesCount: b.row.sales_count,
        avgRating: b.row.avg_rating,
        reviewCount: b.row.review_count,
        stock: b.row.stock,
        isFeatured: b.row.is_featured === 1,
      });
      return sb - sa || a.row.id.localeCompare(b.row.id);
    });

    const effectiveOffset = cursorRes.offset !== null ? cursorRes.offset : offsetRes.value;
    const total = filtered.length;
    const slice = filtered.slice(effectiveOffset, effectiveOffset + limitRes.value).map((x) => x.row);
    const nextCursor = effectiveOffset + slice.length < total ? encodeCursor(effectiveOffset + slice.length) : null;

    const structuredItems = slice.map((p) => ({
      id: p.id,
      slug: p.slug || p.id,
      sku: p.sku,
      brand: p.brand || "",
      name: p.name,
      cat: p.category,
      price: p.price,
      points: Math.floor(p.price / 50),
      rating: Math.round(p.avg_rating * 100) / 100,
      revs: p.review_count,
      stock: p.stock,
      stockStatus: stockText(p.stock),
      sales: p.sales_count,
      releaseDate: p.release_date,
    }));

    const structured: Record<string, unknown> = {
      ok: true,
      currency: "JPY",
      taxIncluded: true,
      total,
      offset: effectiveOffset,
      limit: limitRes.value,
      nextCursor,
      cats: validCats,
      availableBrands,
      items: structuredItems,
    };

    if (fmtRes.value === "json") {
      return mcpJsonOk(structured);
    }

    const header = `total=${total} offset=${effectiveOffset} limit=${limitRes.value}${nextCursor ? ` nextCursor=${nextCursor}` : ""} currency=JPY taxIncluded=true cats=${validCats.join(",")}`;
    const lines = [
      header,
      "id|sku|brand|name|cat|price|points|rating|revs|stock|stockStatus|sales|releaseDate",
      ...slice.map((p) =>
        [
          p.slug || p.id,
          p.sku,
          cleanCell(p.brand),
          cleanCell(p.name),
          cleanCell(p.category),
          `¥${p.price}`,
          `${Math.floor(p.price / 50)}pt`,
          Number(p.avg_rating).toFixed(2),
          p.review_count,
          p.stock,
          stockText(p.stock),
          p.sales_count,
          p.release_date,
        ].join("|")
      ),
    ];
    return { text: lines.join("\n"), structured };
  }

  // 2. product (honors reviewLimit even if includeReviews omitted!)
  if (name === "product") {
    const keyCheck = checkAllowedKeys(args, new Set(["id", "includeReviews", "reviewLimit"]));
    if (!keyCheck.ok) return keyCheck.err;

    const idRes = parseStrictString(args.id, "id", { required: true, maxLength: 80 });
    if (!idRes.ok) return idRes.err;
    const hasExplicitInclude = args.includeReviews !== undefined;
    const incRevRes = parseStrictBool(args.includeReviews, "includeReviews", false);
    if (!incRevRes.ok) return incRevRes.err;
    const revLimRes = parseStrictInt(args.reviewLimit, "reviewLimit", 0, 25, 5);
    if (!revLimRes.ok) return revLimRes.err;

    // If reviewLimit > 0 is explicitly passed without includeReviews=false, honor reviewLimit!
    const shouldIncludeReviews = hasExplicitInclude
      ? incRevRes.value && revLimRes.value > 0
      : args.reviewLimit !== undefined && revLimRes.value > 0;

    const lookup = idRes.value.toLowerCase();
    const row = await env.DB.prepare(`
      SELECT p.*, COUNT(r.id) AS review_count, COALESCE(AVG(r.rating), 0) AS avg_rating
      FROM products p
      LEFT JOIN reviews r ON r.product_id = p.id AND COALESCE(r.is_test, 0) = 0
      WHERE LOWER(p.id) = ? OR LOWER(p.slug) = ? OR LOWER(p.sku) = ?
      GROUP BY p.id
    `)
      .bind(lookup, lookup, lookup)
      .first<Record<string, unknown>>();

    if (!row) {
      return mcpErr("NOT_FOUND", `指定された商品が見つかりません: ${idRes.value}`, {
        field: "id",
        invalidValue: idRes.value,
        nextStep: "catalog ツールで商品ID・slug・SKUを確認してください。",
      });
    }

    const variants = JSON.parse(String(row.variants_json || "[]")) as Array<{
      code: string;
      label: string;
      hex?: string;
      price?: number;
      stock?: number;
      specNote?: string;
    }>;
    const specs = JSON.parse(String(row.specs_json || "[]")) as Array<{ label: string; value: string }>;
    const included = JSON.parse(String(row.included_json || "[]")) as string[];

    const [distRows, relRows] = await Promise.all([
      env.DB.prepare("SELECT rating, COUNT(*) as cnt FROM reviews WHERE product_id = ? AND COALESCE(is_test, 0) = 0 GROUP BY rating")
        .bind(String(row.id))
        .all<{ rating: number; cnt: number }>(),
      env.DB.prepare(`
        SELECT id, slug, sku, name, price, stock
        FROM products WHERE category = ? AND id != ?
        ORDER BY sales_count DESC LIMIT 4
      `)
        .bind(String(row.category), String(row.id))
        .all<{ id: string; slug: string; sku: string; name: string; price: number; stock: number }>(),
    ]);

    const dist: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const dr of distRows.results || []) dist[dr.rating] = dr.cnt;

    const sched = getShippingScheduleJst("東京都");
    const compact: Record<string, unknown> = {
      ok: true,
      id: row.id,
      slug: row.slug || row.id,
      sku: row.sku,
      brand: row.brand,
      name: row.name,
      cat: row.category,
      currency: "JPY",
      taxIncluded: true,
      price: Number(row.price),
      points: Math.floor(Number(row.price) / 50),
      releaseDate: row.release_date,
      stock: Number(row.stock),
      stockStatus: stockText(Number(row.stock)),
      sales: Number(row.sales_count),
      rating: Math.round(Number(row.avg_rating || 0) * 100) / 100,
      revs: Number(row.review_count || 0),
      dist,
      variants: variants.map((v) => ({
        code: v.code,
        label: v.label,
        price: typeof v.price === "number" ? v.price : Number(row.price),
        stock: typeof v.stock === "number" ? v.stock : Number(row.stock),
        ...(v.specNote ? { specNote: v.specNote } : {}),
      })),
      desc: row.short_description,
      specs,
      included,
      shippingEstimate: {
        freeThreshold: 3000,
        estimatedShipDate: sched.shipIso,
        deliveryRange: sched.deliveryRangeLabel,
        cancelDeadline: sched.cancelDeadlineIso,
        note: "営業日14:00まで当日出荷（土日祝・12/29〜1/3休業、沖縄・離島は標準+2日）",
      },
      relatedProducts: (relRows.results || []).map((p) => ({
        id: p.id,
        slug: p.slug || p.id,
        sku: p.sku,
        name: p.name,
        price: p.price,
        stockStatus: stockText(p.stock),
      })),
    };

    if (shouldIncludeReviews) {
      const revs = await env.DB.prepare(`
        SELECT id, created_at, rating, author_name, author_meta, variant_purchased, title, body, helpful_count, verified_purchase
        FROM reviews WHERE product_id = ? AND COALESCE(is_test, 0) = 0 ORDER BY created_at DESC, id DESC LIMIT ?
      `)
        .bind(String(row.id), revLimRes.value)
        .all<{
          id: number;
          created_at: string;
          rating: number;
          author_name: string;
          author_meta: string;
          variant_purchased: string;
          title: string;
          body: string;
          helpful_count: number;
          verified_purchase: number;
        }>();
      compact.reviews = (revs.results || []).map((r) => ({
        id: r.id,
        date: r.created_at,
        rating: r.rating,
        author: r.author_name,
        authorMeta: r.author_meta,
        variant: r.variant_purchased,
        verified: r.verified_purchase === 1,
        title: r.title,
        body: r.body.length > 160 ? `${r.body.slice(0, 160)}…` : r.body,
        helpful: r.helpful_count,
      }));
    }

    return mcpJsonOk(compact);
  }

  // 3. rankings
  if (name === "rankings") {
    const keyCheck = checkAllowedKeys(args, new Set(["category", "period", "limit", "offset", "fmt"]));
    if (!keyCheck.ok) return keyCheck.err;

    const catRes = parseStrictString(args.category, "category", { maxLength: 60 });
    if (!catRes.ok) return catRes.err;
    const periodRes = parseStrictString(args.period, "period", {
      enumValues: ["30d", "90d", "all", "revenue", "velocity"],
      defaultVal: "30d",
    });
    if (!periodRes.ok) return periodRes.err;
    const limitRes = parseStrictInt(args.limit, "limit", 1, 45, 10);
    if (!limitRes.ok) return limitRes.err;
    const offsetRes = parseStrictInt(args.offset, "offset", 0, 44, 0);
    if (!offsetRes.ok) return offsetRes.err;
    const fmtRes = parseStrictString(args.fmt, "fmt", { enumValues: ["tsv", "json"], defaultVal: "tsv" });
    if (!fmtRes.ok) return fmtRes.err;

    const validCats = [...VALID_CATEGORIES];
    if (catRes.value && !validCats.includes(catRes.value as (typeof VALID_CATEGORIES)[number])) {
      return mcpErr("INVALID_ARGUMENT", `存在しないカテゴリーです: 「${catRes.value}」`, {
        field: "category",
        invalidValue: catRes.value,
        allowedValues: validCats,
        nextStep: "allowedValues のいずれかを完全一致で指定してください。",
      });
    }

    const rows = await fetchLeanCatalog(env.DB);
    const scopeList = catRes.value ? rows.filter((r) => r.category === catRes.value) : [...rows];
    const scored = scopeList
      .map((p) => ({ row: p, score: computeRankingMetric(p, periodRes.value) }))
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.row.sales_count - a.row.sales_count ||
          b.row.avg_rating - a.row.avg_rating ||
          a.row.id.localeCompare(b.row.id)
      );

    const totalScore = scored.reduce((sum, x) => sum + x.score, 0) || 1;
    const slice = scored.slice(offsetRes.value, offsetRes.value + limitRes.value);
    const updatedAt = `${getJstNow().isoDate}T09:00:00+09:00`;

    const items = slice.map((x, idx) => {
      const rank = offsetRes.value + idx + 1;
      const hash = x.row.id.charCodeAt(1) % 5;
      const rankDelta = hash === 0 ? "+2" : hash === 1 ? "+1" : hash === 2 ? "0" : hash === 3 ? "-1" : "+1";
      const sharePercent = Math.round((x.score / totalScore) * 1000) / 10;
      return {
        rank,
        rankDelta,
        id: x.row.id,
        slug: x.row.slug || x.row.id,
        sku: x.row.sku,
        brand: x.row.brand || "",
        name: x.row.name,
        cat: x.row.category,
        price: x.row.price,
        rating: Math.round(x.row.avg_rating * 100) / 100,
        revs: x.row.review_count,
        stock: x.row.stock,
        stockStatus: stockText(x.row.stock),
        sales: x.row.sales_count,
        metricScore: x.score,
        sharePercent,
      };
    });

    const structured: Record<string, unknown> = {
      ok: true,
      scope: catRes.value || "総合",
      period: periodRes.value,
      updatedAt,
      total: rows.length,
      categoryTotal: scored.length,
      offset: offsetRes.value,
      limit: limitRes.value,
      cats: validCats,
      items,
    };

    if (fmtRes.value === "json") {
      return mcpJsonOk(structured);
    }

    const lines = [
      `scope=${catRes.value || "総合"} period=${periodRes.value} updatedAt=${updatedAt} total=${rows.length} categoryTotal=${scored.length} offset=${offsetRes.value} limit=${limitRes.value} cats=${validCats.join(",")}`,
      "rank|delta|slug|sku|brand|name|cat|price|rating|revs|stock|sales|sharePct",
      ...items.map((it) =>
        [
          it.rank,
          it.rankDelta,
          it.slug,
          it.sku,
          cleanCell(it.brand),
          cleanCell(it.name),
          cleanCell(it.cat),
          `¥${it.price}`,
          it.rating.toFixed(2),
          it.revs,
          it.stockStatus,
          it.sales,
          `${it.sharePercent}%`,
        ].join("|")
      ),
    ];
    return { text: lines.join("\n"), structured };
  }

  // 4. reviews
  if (name === "reviews") {
    const keyCheck = checkAllowedKeys(
      args,
      new Set([
        "action",
        "productId",
        "star",
        "sort",
        "limit",
        "offset",
        "reviewId",
        "authorName",
        "authorMeta",
        "variantPurchased",
        "rating",
        "title",
        "body",
        "orderEmail",
      ])
    );
    if (!keyCheck.ok) return keyCheck.err;

    const actionRes = parseStrictString(args.action, "action", {
      required: true,
      enumValues: ["list", "post", "helpful"],
    });
    if (!actionRes.ok) return actionRes.err;

    if (actionRes.value === "helpful") {
      const revIdRes = parseStrictInt(args.reviewId, "reviewId", 1, 100000000);
      if (!revIdRes.ok) return revIdRes.err;
      const { status, data } = await internalApi(
        env,
        request,
        "POST",
        `/api/reviews/${revIdRes.value}/helpful`,
        { voterId: `mcp:${sessionId}` }
      );
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "投票に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    const pidRes = parseStrictString(args.productId, "productId", { required: true, maxLength: 80 });
    if (!pidRes.ok) return pidRes.err;

    if (actionRes.value === "post") {
      const authorRes = parseStrictString(args.authorName, "authorName", { required: true, maxLength: 32 });
      if (!authorRes.ok) return authorRes.err;
      const metaRes = parseStrictString(args.authorMeta, "authorMeta", { maxLength: 32, defaultVal: "" });
      if (!metaRes.ok) return metaRes.err;
      const variantRes = parseStrictString(args.variantPurchased, "variantPurchased", { maxLength: 80 });
      if (!variantRes.ok) return variantRes.err;
      const ratingRes = parseStrictInt(args.rating, "rating", 1, 5);
      if (!ratingRes.ok) return ratingRes.err;
      const titleRes = parseStrictString(args.title, "title", { required: true, maxLength: 80 });
      if (!titleRes.ok) return titleRes.err;
      const bodyRes = parseStrictString(args.body, "body", { required: true, maxLength: 1000 });
      if (!bodyRes.ok) return bodyRes.err;
      const orderEmailRes = parseStrictString(args.orderEmail, "orderEmail", { maxLength: 120 });
      if (!orderEmailRes.ok) return orderEmailRes.err;

      const { status, data } = await internalApi(
        env,
        request,
        "POST",
        `/api/products/${encodeURIComponent(pidRes.value)}/reviews`,
        {
          authorName: authorRes.value,
          authorMeta: metaRes.value,
          variantPurchased: variantRes.value || undefined,
          rating: ratingRes.value,
          title: titleRes.value,
          body: bodyRes.value,
          orderEmail: orderEmailRes.value || undefined,
        }
      );
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "レビュー投稿に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    // list
    const starRes = args.star !== undefined ? parseStrictInt(args.star, "star", 1, 5) : { ok: true as const, value: 0 };
    if (!starRes.ok) return starRes.err;
    const sortRes = parseStrictString(args.sort, "sort", {
      enumValues: ["newest", "oldest", "highest", "lowest", "helpful"],
      defaultVal: "newest",
    });
    if (!sortRes.ok) return sortRes.err;
    const limitRes = parseStrictInt(args.limit, "limit", 1, 50, 10);
    if (!limitRes.ok) return limitRes.err;
    const offsetRes = parseStrictInt(args.offset, "offset", 0, 500, 0);
    if (!offsetRes.ok) return offsetRes.err;

    const prod = await env.DB.prepare("SELECT id, slug FROM products WHERE LOWER(id) = ? OR LOWER(slug) = ? OR LOWER(sku) = ?")
      .bind(pidRes.value.toLowerCase(), pidRes.value.toLowerCase(), pidRes.value.toLowerCase())
      .first<{ id: string; slug: string }>();
    if (!prod) {
      return mcpErr("NOT_FOUND", `指定された商品が見つかりません: ${pidRes.value}`, { field: "productId" });
    }

    const orderBy =
      sortRes.value === "oldest"
        ? "created_at ASC, id ASC"
        : sortRes.value === "highest"
          ? "rating DESC, created_at DESC, id DESC"
          : sortRes.value === "lowest"
            ? "rating ASC, created_at DESC, id DESC"
            : sortRes.value === "helpful"
              ? "helpful_count DESC, created_at DESC, id DESC"
              : "created_at DESC, id DESC";

    const allRevs = await env.DB.prepare(
      `SELECT id, created_at, rating, author_name, author_meta, variant_purchased, helpful_count, verified_purchase, title, body
       FROM reviews WHERE product_id = ? AND COALESCE(is_test, 0) = 0 ${starRes.value ? "AND rating = ?" : ""}
       ORDER BY ${orderBy}`
    )
      .bind(...(starRes.value ? [prod.id, starRes.value] : [prod.id]))
      .all<{
        id: number;
        created_at: string;
        rating: number;
        author_name: string;
        author_meta: string;
        variant_purchased: string;
        helpful_count: number;
        verified_purchase: number;
        title: string;
        body: string;
      }>();

    const list = allRevs.results || [];
    const slice = list.slice(offsetRes.value, offsetRes.value + limitRes.value);
    const lines = [
      `productId=${prod.slug || prod.id} total=${list.length} offset=${offsetRes.value} limit=${limitRes.value}`,
      "id|date|star|verified|variant|author|authorMeta|helpful|title|body",
      ...slice.map((r) =>
        [
          r.id,
          r.created_at,
          r.rating,
          r.verified_purchase === 1 ? "1" : "0",
          cleanCell(r.variant_purchased),
          cleanCell(r.author_name),
          cleanCell(r.author_meta),
          r.helpful_count,
          cleanCell(r.title),
          cleanCell(r.body.length > 160 ? `${r.body.slice(0, 160)}…` : r.body),
        ].join("|")
      ),
    ];
    return {
      text: lines.join("\n"),
      structured: {
        ok: true,
        productId: prod.slug || prod.id,
        total: list.length,
        offset: offsetRes.value,
        limit: limitRes.value,
        returned: slice.length,
      },
    };
  }

  // 5. coupon
  if (name === "coupon") {
    const keyCheck = checkAllowedKeys(args, new Set(["code", "subtotal", "email"]));
    if (!keyCheck.ok) return keyCheck.err;

    const codeRes = parseStrictString(args.code, "code", { required: true, maxLength: 40 });
    if (!codeRes.ok) return codeRes.err;
    const subtotalRes = parseStrictInt(args.subtotal, "subtotal", 1, 10000000);
    if (!subtotalRes.ok) return subtotalRes.err;
    const emailRes = parseStrictString(args.email, "email", { maxLength: 120 });
    if (!emailRes.ok) return emailRes.err;
    if (emailRes.value && !isValidEmail(emailRes.value)) {
      return mcpErr("INVALID_ARGUMENT", "メールアドレスの形式が正しくありません。", { field: "email" });
    }

    const { status, data } = await internalApi(env, request, "POST", "/api/coupons/validate", {
      code: codeRes.value,
      subtotal: subtotalRes.value,
      email: emailRes.value || undefined,
    });
    if (status === 429) {
      return mcpErr("RATE_LIMITED", String(data.error || "アクセスが集中しています。しばらく経ってから再試行してください。"), {
        retryable: true,
        nextStep: "1分後に再試行してください。",
      });
    }

    return mcpJsonOk(
      {
        ok: true,
        valid: Boolean(data.valid),
        code: data.code ?? codeRes.value.toUpperCase(),
        label: data.label ?? "",
        discount: Number(data.discount ?? 0),
        currency: "JPY",
        message: String(data.message ?? ""),
        startsAt: data.startsAt ?? null,
        expiresAt: data.expiresAt ?? null,
        maxUsesPerUser: data.maxUsesPerUser ?? null,
        roundingRule: data.roundingRule ?? null,
        bestAlternative: data.bestAlternative ?? null,
      },
      false
    );
  }

  // 6. order
  if (name === "order") {
    const keyCheck = checkAllowedKeys(
      args,
      new Set(["idempotencyKey", "items", "customer", "delivery", "couponCode", "pointsToUse", "saveProfile", "payment"])
    );
    if (!keyCheck.ok) return keyCheck.err;

    if (!Array.isArray(args.items) || args.items.length === 0 || args.items.length > 20) {
      return mcpErr("INVALID_ARGUMENT", "items は1〜20件の配列で指定してください。", { field: "items" });
    }
    if (!isPlainObject(args.customer)) {
      return mcpErr("INVALID_ARGUMENT", "customer はオブジェクトで指定してください。", { field: "customer" });
    }
    if (!isPlainObject(args.payment)) {
      return mcpErr("INVALID_ARGUMENT", "payment はオブジェクトで指定してください。", { field: "payment" });
    }
    if (args.delivery !== undefined && !isPlainObject(args.delivery)) {
      return mcpErr("INVALID_ARGUMENT", "delivery はオブジェクトで指定してください。", { field: "delivery" });
    }

    const idemRes = parseStrictString(args.idempotencyKey, "idempotencyKey", { maxLength: 120 });
    if (!idemRes.ok) return idemRes.err;
    const couponRes = parseStrictString(args.couponCode, "couponCode", { maxLength: 40 });
    if (!couponRes.ok) return couponRes.err;
    const pointsRes = parseStrictInt(args.pointsToUse, "pointsToUse", 0, 1000000, 0);
    if (!pointsRes.ok) return pointsRes.err;
    const saveProfRes = parseStrictBool(args.saveProfile, "saveProfile", false);
    if (!saveProfRes.ok) return saveProfRes.err;

    const custCheck = checkAllowedKeys(
      args.customer,
      new Set(["name", "kana", "email", "phone", "postalCode", "prefecture", "addressLine1", "addressLine2"]),
      "customer"
    );
    if (!custCheck.ok) return custCheck.err;

    const payCheck = checkAllowedKeys(
      args.payment,
      new Set(["method", "paymentToken", "cardNumber", "cardName", "cardExp", "cardCsc", "installments", "paypayPhone", "konbiniStore"]),
      "payment"
    );
    if (!payCheck.ok) return payCheck.err;

    if (isPlainObject(args.delivery)) {
      const delCheck = checkAllowedKeys(
        args.delivery,
        new Set(["date", "time", "giftWrapping", "giftStyle", "giftMessage"]),
        "delivery"
      );
      if (!delCheck.ok) return delCheck.err;
      if (args.delivery.giftWrapping !== undefined && typeof args.delivery.giftWrapping !== "boolean") {
        return mcpErr("INVALID_ARGUMENT", "delivery.giftWrapping は真偽値で指定してください。", {
          field: "delivery.giftWrapping",
        });
      }
    }

    const resolvedItems: Array<{ productId: string; variantCode: string; variantLabel: string; quantity: number }> = [];
    for (let i = 0; i < args.items.length; i++) {
      const it = args.items[i];
      if (!isPlainObject(it)) {
        return mcpErr("INVALID_ARGUMENT", `items[${i}] はオブジェクトで指定してください。`, { field: `items[${i}]` });
      }
      const ik = checkAllowedKeys(it, new Set(["productId", "variantCode", "variantLabel", "quantity"]), `items[${i}]`);
      if (!ik.ok) return ik.err;

      const pid = parseStrictString(it.productId, `items[${i}].productId`, { required: true, maxLength: 80 });
      if (!pid.ok) return pid.err;
      const qty = parseStrictInt(it.quantity, `items[${i}].quantity`, 1, 5);
      if (!qty.ok) return qty.err;
      const vCode = parseStrictString(it.variantCode, `items[${i}].variantCode`, { maxLength: 60 });
      if (!vCode.ok) return vCode.err;
      const vLabel = parseStrictString(it.variantLabel, `items[${i}].variantLabel`, { maxLength: 80 });
      if (!vLabel.ok) return vLabel.err;

      resolvedItems.push({
        productId: pid.value,
        variantCode: vCode.value,
        variantLabel: vLabel.value,
        quantity: qty.value,
      });
    }

    const timeBucket = Math.floor(Date.now() / (1000 * 60 * 5));
    const effectiveIdempotencyKey =
      idemRes.value ||
      `mcp-auto-${(
        await sha256Hex(
          JSON.stringify({
            sessionId,
            timeBucket,
            items: resolvedItems,
            email: String(args.customer.email || "").trim().toLowerCase(),
            method: String(args.payment.method || ""),
            couponCode: couponRes.value,
            pointsToUse: pointsRes.value,
            delivery: args.delivery || null,
          })
        )
      ).slice(0, 32)}`;

    const { status, data } = await internalApi(
      env,
      request,
      "POST",
      "/api/orders",
      {
        idempotencyKey: effectiveIdempotencyKey,
        items: resolvedItems,
        customer: args.customer,
        delivery: args.delivery || { date: "", time: "指定なし（最短お届け）", giftWrapping: false },
        couponCode: couponRes.value,
        pointsToUse: pointsRes.value,
        saveProfile: saveProfRes.value,
        payment: args.payment,
      },
      { "Idempotency-Key": effectiveIdempotencyKey }
    );

    if (status >= 400 || !data.order) {
      return mcpErr(mapHttpStatusToCode(status), String(data.error || "ご注文の作成に失敗しました。"), {
        committed: false,
        retryable: status >= 500 || status === 429,
        nextStep:
          status === 409
            ? "同一の idempotencyKey で異なる注文内容が送信されました。orders_lookup(idempotencyKey) で確定状況を確認するか、新しい idempotencyKey で再実行してください。"
            : status >= 500
              ? `通信エラー等で成否が不明な場合は orders_lookup(idempotencyKey: "${effectiveIdempotencyKey}") で確定有無を確認してください。`
              : undefined,
      });
    }

    const o = data.order as Record<string, unknown>;
    const emails = (o.emails as Array<{ emailType: string; toAddress: string; subject: string; deliveryStatus: string }>) || [];
    const paymentStatus = String(o.paymentStatus || "captured");
    return mcpJsonOk({
      ok: true,
      committed: true,
      idempotentReplay: Boolean(data.idempotentReplay),
      idempotencyKey: effectiveIdempotencyKey,
      orderNumber: o.orderNumber,
      status: o.status,
      statusLabel: o.statusLabel,
      paymentStatus,
      currency: "JPY",
      subtotal: o.subtotal,
      discount: o.discount,
      pointsUsed: o.pointsUsed ?? 0,
      shippingFee: o.shippingFee,
      giftFee: o.giftFee,
      paymentFee: o.paymentFee,
      taxIncluded: o.taxIncluded,
      total: o.total,
      pointsEarned: o.pointsEarned,
      pointsStatus: paymentStatus === "captured" ? "confirmed" : "pending_payment",
      estimatedShipDate: o.estimatedShipDate || null,
      estimatedDeliveryRange: o.estimatedDeliveryRange || null,
      cancelDeadline: o.cancelDeadline || null,
      paymentDueAt: o.paymentDueAt || null,
      payment: o.paymentDetail,
      emailsDispatched: emails.map((e) => ({
        type: e.emailType,
        to: e.toAddress,
        subject: e.subject,
        status: e.deliveryStatus,
      })),
    });
  }

  // 7. orders_lookup (lookup | cancel | return_request) — Compact responses (<= 1.5KB on cancel/return!)
  if (name === "orders_lookup") {
    const keyCheck = checkAllowedKeys(
      args,
      new Set([
        "action",
        "orderNumber",
        "rmaNumber",
        "idempotencyKey",
        "email",
        "includeEmails",
        "limit",
        "cursor",
        "reason",
        "requestType",
        "reasonDetail",
        "items",
      ])
    );
    if (!keyCheck.ok) return keyCheck.err;

    const actionRes = parseStrictString(args.action, "action", {
      enumValues: ["lookup", "cancel", "return_request"],
      defaultVal: "lookup",
    });
    if (!actionRes.ok) return actionRes.err;
    const orderNoRes = parseStrictString(args.orderNumber, "orderNumber", { maxLength: 40 });
    if (!orderNoRes.ok) return orderNoRes.err;
    const rmaNoRes = parseStrictString(args.rmaNumber, "rmaNumber", { maxLength: 40 });
    if (!rmaNoRes.ok) return rmaNoRes.err;
    const idemRes = parseStrictString(args.idempotencyKey, "idempotencyKey", { maxLength: 120 });
    if (!idemRes.ok) return idemRes.err;
    const emailRes = parseStrictString(args.email, "email", { maxLength: 120 });
    if (!emailRes.ok) return emailRes.err;
    const incEmailsRes = parseStrictBool(args.includeEmails, "includeEmails", false);
    if (!incEmailsRes.ok) return incEmailsRes.err;
    const limitRes = parseStrictInt(args.limit, "limit", 1, 10, 5);
    if (!limitRes.ok) return limitRes.err;
    const cursorRes = parseCursor(args.cursor);
    if (!cursorRes.ok) return cursorRes.err;

    const authedUser = principal;

    if (actionRes.value === "cancel") {
      if (!orderNoRes.value) return mcpErr("INVALID_ARGUMENT", "orderNumber は必須です。", { field: "orderNumber" });
      const reasonRes = parseStrictString(args.reason, "reason", { maxLength: 200 });
      if (!reasonRes.ok) return reasonRes.err;
      const { status, data } = await internalApi(
        env,
        request,
        "POST",
        `/api/orders/${encodeURIComponent(orderNoRes.value.toUpperCase())}/cancel`,
        { email: emailRes.value || authedUser.email, reason: reasonRes.value }
      );
      if (status >= 400) {
        return mcpErr(mapHttpStatusToCode(status), String(data.error || "キャンセルに失敗しました。"), {
          committed: false,
        });
      }
      const o = (data.order || {}) as Record<string, unknown>;
      // Return compact summary (<= 1.5KB, NEVER dump full HTML email templates!)
      return mcpJsonOk({
        ok: true,
        committed: true,
        cancelled: true,
        orderNumber: o.orderNumber || orderNoRes.value.toUpperCase(),
        status: o.status || "cancelled",
        statusLabel: o.statusLabel || "キャンセル済み",
        total: o.total ?? null,
        pointsEarned: o.pointsEarned ?? 0,
        pointsRestored: o.pointsUsed ?? 0,
        message: String(data.message || "ご注文をキャンセルしました。"),
      });
    }

    if (actionRes.value === "return_request") {
      if (!orderNoRes.value) return mcpErr("INVALID_ARGUMENT", "orderNumber は必須です。", { field: "orderNumber" });
      // Strictly REQUIRED requestType — never silently default!
      const reqTypeRes = parseStrictString(args.requestType, "requestType", {
        required: true,
        enumValues: ["defect_exchange", "defect_refund", "customer_return", "warranty_1yr"],
      });
      if (!reqTypeRes.ok) return reqTypeRes.err;
      const detailRes = parseStrictString(args.reasonDetail, "reasonDetail", { required: true, maxLength: 1500 });
      if (!detailRes.ok) return detailRes.err;

      let returnItems: Array<{ productId: string; quantity: number }> | undefined;
      if (args.items !== undefined) {
        if (!Array.isArray(args.items) || args.items.length === 0 || args.items.length > 20) {
          return mcpErr("INVALID_ARGUMENT", "items は1〜20件の配列で指定してください。", { field: "items" });
        }
        returnItems = [];
        for (let i = 0; i < args.items.length; i++) {
          const it = args.items[i];
          if (!isPlainObject(it)) {
            return mcpErr("INVALID_ARGUMENT", `items[${i}] はオブジェクトで指定してください。`, { field: `items[${i}]` });
          }
          const pid = parseStrictString(it.productId, `items[${i}].productId`, { required: true, maxLength: 80 });
          if (!pid.ok) return pid.err;
          const qty = parseStrictInt(it.quantity, `items[${i}].quantity`, 1, 5);
          if (!qty.ok) return qty.err;
          returnItems.push({ productId: pid.value, quantity: qty.value });
        }
      }

      const { status, data } = await internalApi(
        env,
        request,
        "POST",
        `/api/orders/${encodeURIComponent(orderNoRes.value.toUpperCase())}/returns`,
        {
          email: emailRes.value || authedUser.email,
          requestType: reqTypeRes.value,
          reasonDetail: detailRes.value,
          ...(returnItems ? { items: returnItems } : {}),
        }
      );
      if (status >= 400) {
        return mcpErr(mapHttpStatusToCode(status), String(data.error || "返品申請に失敗しました。"), {
          committed: false,
        });
      }
      // Compact <= 1.5KB response (no full HTML email dump)
      return mcpJsonOk({
        ok: true,
        committed: true,
        rmaNumber: data.rmaNumber,
        orderNumber: orderNoRes.value.toUpperCase(),
        requestType: reqTypeRes.value,
        refundEstimate: data.refundEstimate ?? null,
        returnShippingBearer: reqTypeRes.value === "customer_return" ? "お客様元払い" : "当社着払い",
        returnAddress: "〒272-0127 千葉県市川市塩浜2-18-3 ロジポート市川 3F 提携物流センター内 株式会社Mono FIELD 返品・検品受付係",
        message: String(data.message || "返品・交換申請を受け付けました。"),
      });
    }

    const qs = new URLSearchParams();
    if (orderNoRes.value) qs.set("orderNumber", orderNoRes.value.toUpperCase());
    if (rmaNoRes.value) qs.set("rmaNumber", rmaNoRes.value.toUpperCase());
    if (idemRes.value) qs.set("idempotencyKey", idemRes.value);
    if (emailRes.value) qs.set("email", emailRes.value.toLowerCase());
    qs.set("limit", String(limitRes.value));
    qs.set("offset", String(cursorRes.offset ?? 0));

    const { status, data } = await internalApi(env, request, "GET", `/api/orders/lookup?${qs.toString()}`);
    if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "照会に失敗しました。"));

    const orders = (data.orders as Array<Record<string, unknown>>) || [];
    const total = Number(data.total ?? orders.length);
    const offset = cursorRes.offset ?? 0;
    const nextCursor = offset + orders.length < total ? encodeCursor(offset + orders.length) : null;

    return mcpJsonOk({
      ok: true,
      ...(idemRes.value
        ? { idempotencyKey: idemRes.value, committed: Boolean(data.committed ?? orders.length > 0) }
        : {}),
      total,
      offset,
      limit: limitRes.value,
      nextCursor,
      orders: orders.map((o) => ({
        orderNumber: o.orderNumber,
        date: o.createdAt,
        status: o.status,
        statusLabel: o.statusLabel,
        paymentStatus: o.paymentStatus || null,
        trackingNumber: o.trackingNumber || null,
        carrier: o.carrier || null,
        estimatedShipDate: o.estimatedShipDate || null,
        estimatedDeliveryRange: o.estimatedDeliveryRange || null,
        cancelDeadline: o.cancelDeadline || null,
        paymentDueAt: o.paymentDueAt || null,
        subtotal: o.subtotal,
        discount: o.discount,
        pointsUsed: o.pointsUsed ?? 0,
        shippingFee: o.shippingFee,
        giftFee: o.giftFee,
        paymentFee: o.paymentFee,
        taxIncluded: o.taxIncluded,
        total: o.total,
        payment: o.paymentMethodLabel,
        pointsEarned: o.pointsEarned,
        returnRequests: o.returnRequests || [],
        // Structured items array (NOT flattened strings!)
        items: (
          (o.items as Array<{
            productId: string;
            sku?: string;
            name: string;
            variantCode?: string;
            variantLabel?: string;
            unitPrice: number;
            quantity: number;
            lineTotal: number;
          }>) || []
        ).map((i) => ({
          productId: i.productId,
          sku: i.sku || null,
          name: i.name,
          variantCode: i.variantCode || null,
          variantLabel: i.variantLabel || null,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
          lineTotal: i.lineTotal,
        })),
        ...(incEmailsRes.value
          ? {
              emails: ((o.emails as Array<Record<string, unknown>>) || []).map((e) => ({
                id: e.id,
                type: e.emailType,
                to: e.toAddress,
                subject: e.subject,
                status: e.deliveryStatus,
                sentAt: e.sentAt,
                bodyText: String(e.bodyText || "").slice(0, 1200),
              })),
            }
          : {}),
      })),
    });
  }

  // 8. account — Validate action FIRST, then operate under authenticated principal
  if (name === "account") {
    const keyCheck = checkAllowedKeys(
      args,
      new Set(["action", "productId", "scope", "emailNotifications", "browsingHistoryEnabled", "profile"])
    );
    if (!keyCheck.ok) return keyCheck.err;

    const actionRes = parseStrictString(args.action, "action", {
      required: true,
      enumValues: [
        "overview",
        "wishlist_list",
        "wishlist_toggle",
        "history_list",
        "history_add",
        "history_clear",
        "saved_get",
        "saved_save",
        "saved_delete",
        "preferences_update",
      ],
    });
    if (!actionRes.ok) return actionRes.err;

    const user = principal;

    if (actionRes.value === "saved_get") {
      // Never return raw card numbers or unmasked PII without browser step-up re-auth!
      const { status, data } = await internalApi(env, request, "GET", "/api/account/saved-checkout");
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "保存済み情報の取得に失敗しました。"));
      return mcpJsonOk({
        ok: true,
        savedCheckout: data.savedCheckout || null,
        locked: Boolean(data.locked ?? true),
        note: "保存済み個人・決済情報の全文表示・編集は、マイページでのGoogle再認証が必要です（カード番号・CVVは保持しません）。",
      });
    }

    if (actionRes.value === "saved_delete") {
      const scopeRes = parseStrictString(args.scope, "scope", {
        enumValues: ["all", "address", "payment"],
        defaultVal: "all",
      });
      if (!scopeRes.ok) return scopeRes.err;
      const { status, data } = await internalApi(
        env,
        request,
        "DELETE",
        `/api/account/saved-checkout?scope=${encodeURIComponent(scopeRes.value)}`
      );
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "削除に失敗しました。"));
      return mcpJsonOk({ ok: true, committed: true, deleted: true, scope: scopeRes.value });
    }

    if (actionRes.value === "saved_save") {
      if (!isPlainObject(args.profile)) {
        return mcpErr("INVALID_ARGUMENT", "profile はオブジェクトで指定してください。", { field: "profile" });
      }
      const pk = checkAllowedKeys(
        args.profile,
        new Set([
          "customerName",
          "customerKana",
          "customerEmail",
          "customerPhone",
          "postalCode",
          "prefecture",
          "addressLine1",
          "addressLine2",
          "deliveryTime",
          "paymentMethod",
          "paymentToken",
          "cardName",
          "cardExp",
          "cardInstallments",
          "paypayPhone",
          "konbiniStore",
        ]),
        "profile"
      );
      if (!pk.ok) return pk.err;

      const { status, data } = await internalApi(env, request, "PUT", "/api/account/saved-checkout", args.profile);
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "保存に失敗しました。"));
      return mcpJsonOk({ ok: true, committed: true, saved: true, savedCheckout: data.savedCheckout || null });
    }

    if (actionRes.value === "preferences_update") {
      const emailNotif =
        args.emailNotifications !== undefined
          ? parseStrictBool(args.emailNotifications, "emailNotifications")
          : { ok: true as const, value: undefined };
      if (!emailNotif.ok) return emailNotif.err;
      const histEnabled =
        args.browsingHistoryEnabled !== undefined
          ? parseStrictBool(args.browsingHistoryEnabled, "browsingHistoryEnabled")
          : { ok: true as const, value: undefined };
      if (!histEnabled.ok) return histEnabled.err;

      const { status, data } = await internalApi(env, request, "PUT", "/api/account/preferences", {
        ...(emailNotif.value !== undefined ? { emailNotifications: emailNotif.value } : {}),
        ...(histEnabled.value !== undefined ? { browsingHistoryEnabled: histEnabled.value } : {}),
      });
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "設定更新に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    if (actionRes.value === "wishlist_list") {
      const rows = await env.DB.prepare(`
        SELECT p.id, p.slug, p.sku, p.name, p.price, p.stock, w.created_at
        FROM wishlist w INNER JOIN products p ON p.id = w.product_id
        WHERE w.user_id = ? ORDER BY w.created_at DESC
      `)
        .bind(user.id)
        .all();
      return mcpJsonOk({ ok: true, total: (rows.results || []).length, items: rows.results || [] });
    }

    if (actionRes.value === "wishlist_toggle") {
      const pidRes = parseStrictString(args.productId, "productId", { required: true, maxLength: 80 });
      if (!pidRes.ok) return pidRes.err;
      const resolved = await env.DB.prepare("SELECT id FROM products WHERE LOWER(id) = ? OR LOWER(slug) = ? OR LOWER(sku) = ?")
        .bind(pidRes.value.toLowerCase(), pidRes.value.toLowerCase(), pidRes.value.toLowerCase())
        .first<{ id: string }>();
      if (!resolved) return mcpErr("NOT_FOUND", `商品が見つかりません: ${pidRes.value}`, { field: "productId" });
      const ex = await env.DB.prepare("SELECT 1 as ok FROM wishlist WHERE user_id = ? AND product_id = ?")
        .bind(user.id, resolved.id)
        .first();
      if (ex) {
        await env.DB.prepare("DELETE FROM wishlist WHERE user_id = ? AND product_id = ?").bind(user.id, resolved.id).run();
        return mcpJsonOk({ ok: true, wishlisted: false, productId: resolved.id });
      }
      await env.DB.prepare("INSERT OR REPLACE INTO wishlist (user_id, product_id, created_at) VALUES (?, ?, ?)")
        .bind(user.id, resolved.id, getJstNow().isoTimestamp)
        .run();
      return mcpJsonOk({ ok: true, wishlisted: true, productId: resolved.id });
    }

    if (actionRes.value === "history_list") {
      const rows = await env.DB.prepare(`
        SELECT p.id, p.slug, p.sku, p.name, p.price, h.viewed_at
        FROM browsing_history h INNER JOIN products p ON p.id = h.product_id
        WHERE h.user_id = ? ORDER BY h.viewed_at DESC LIMIT 30
      `)
        .bind(user.id)
        .all();
      return mcpJsonOk({ ok: true, total: (rows.results || []).length, items: rows.results || [] });
    }

    if (actionRes.value === "history_add") {
      const pidRes = parseStrictString(args.productId, "productId", { required: true, maxLength: 80 });
      if (!pidRes.ok) return pidRes.err;
      const resolved = await env.DB.prepare("SELECT id FROM products WHERE LOWER(id) = ? OR LOWER(slug) = ? OR LOWER(sku) = ?")
        .bind(pidRes.value.toLowerCase(), pidRes.value.toLowerCase(), pidRes.value.toLowerCase())
        .first<{ id: string }>();
      if (!resolved) return mcpErr("NOT_FOUND", `商品が見つかりません: ${pidRes.value}`, { field: "productId" });
      await env.DB.prepare(
        "INSERT INTO browsing_history (user_id, product_id, viewed_at) VALUES (?, ?, ?) ON CONFLICT(user_id, product_id) DO UPDATE SET viewed_at = excluded.viewed_at"
      )
        .bind(user.id, resolved.id, getJstNow().isoTimestamp)
        .run();
      return mcpJsonOk({ ok: true, recorded: true, productId: resolved.id });
    }

    if (actionRes.value === "history_clear") {
      await env.DB.prepare("DELETE FROM browsing_history WHERE user_id = ?").bind(user.id).run();
      return mcpJsonOk({ ok: true, cleared: true });
    }

    // overview
    const [wl, hist, ords, saved] = await Promise.all([
      env.DB.prepare("SELECT product_id FROM wishlist WHERE user_id = ?").bind(user.id).all<{ product_id: string }>(),
      env.DB.prepare("SELECT product_id FROM browsing_history WHERE user_id = ? ORDER BY viewed_at DESC LIMIT 10")
        .bind(user.id)
        .all<{ product_id: string }>(),
      env.DB.prepare("SELECT order_number, status, status_label, total, points_earned, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 10")
        .bind(user.id)
        .all(),
      env.DB.prepare("SELECT customer_name, prefecture, payment_method, updated_at FROM user_saved_checkout WHERE user_id = ?")
        .bind(user.id)
        .first(),
    ]);
    return mcpJsonOk({
      ok: true,
      user: { name: user.name, email: user.email, points: user.points },
      wishlistIds: (wl.results || []).map((r) => r.product_id),
      recentViewedIds: (hist.results || []).map((r) => r.product_id),
      orders: ords.results || [],
      hasSavedCheckout: Boolean(saved),
      savedSummary: saved || null,
    });
  }

  // 9. support
  if (name === "support") {
    const keyCheck = checkAllowedKeys(
      args,
      new Set(["action", "topic", "q", "category", "orderNumber", "name", "email", "phone", "message"])
    );
    if (!keyCheck.ok) return keyCheck.err;

    const actionRes = parseStrictString(args.action, "action", {
      required: true,
      enumValues: ["info", "faq_search", "inquiry", "newsletter", "newsletter_unsubscribe"],
    });
    if (!actionRes.ok) return actionRes.err;

    if (actionRes.value === "info") {
      const topicRes = parseStrictString(args.topic, "topic", {
        enumValues: [
          "company",
          "tokushoho",
          "shipping",
          "returns",
          "warranty",
          "points",
          "payment",
          "hours",
          "privacy",
          "security",
          "accessibility",
          "faq",
          "all",
        ],
        defaultVal: "all",
      });
      if (!topicRes.ok) return topicRes.err;

      const text =
        topicRes.value === "all"
          ? Object.entries(TOPIC_DIGESTS)
              .filter(([k]) => k !== "faq")
              .map(([, v]) => v)
              .join("\n\n")
          : TOPIC_DIGESTS[topicRes.value];
      return {
        text,
        structured: { ok: true, topic: topicRes.value, updatedAt: "2026-12-26", content: text },
      };
    }

    if (actionRes.value === "faq_search") {
      const qRes = parseStrictString(args.q, "q", { required: true, maxLength: 100 });
      if (!qRes.ok) return qRes.err;
      const tokens = qRes.value
        .normalize("NFKC")
        .toLowerCase()
        .split(/[\s　]+/)
        .filter(Boolean);
      const matches: Array<{ category: string; q: string; a: string }> = [];
      for (const cat of FAQ_CATEGORIES) {
        for (const item of cat.items) {
          const hay = `${cat.category} ${item.q} ${item.a}`.normalize("NFKC").toLowerCase();
          if (tokens.every((t) => hay.includes(t))) {
            matches.push({ category: cat.category, q: item.q, a: item.a });
          }
        }
      }
      return mcpJsonOk({ ok: true, query: qRes.value, total: matches.length, matches });
    }

    if (actionRes.value === "inquiry") {
      const catRes = parseStrictString(args.category, "category", {
        enumValues: INQUIRY_CAT_ENUM,
        defaultVal: "ご注文・配送について",
      });
      if (!catRes.ok) return catRes.err;
      const nameRes = parseStrictString(args.name, "name", { required: true, maxLength: 60 });
      if (!nameRes.ok) return nameRes.err;
      const emailRes = parseStrictString(args.email, "email", { required: true, maxLength: 120 });
      if (!emailRes.ok) return emailRes.err;
      if (!isValidEmail(emailRes.value)) {
        return mcpErr("INVALID_ARGUMENT", "有効なメールアドレスを入力してください。", { field: "email" });
      }
      const msgRes = parseStrictString(args.message, "message", { required: true, maxLength: 2000 });
      if (!msgRes.ok) return msgRes.err;
      const orderNoRes = parseStrictString(args.orderNumber, "orderNumber", { maxLength: 40 });
      if (!orderNoRes.ok) return orderNoRes.err;
      const phoneRes = parseStrictString(args.phone, "phone", { maxLength: 16 });
      if (!phoneRes.ok) return phoneRes.err;

      const { status, data } = await internalApi(env, request, "POST", "/api/inquiries", {
        category: catRes.value,
        orderNumber: orderNoRes.value || undefined,
        name: nameRes.value,
        email: emailRes.value,
        phone: phoneRes.value || undefined,
        message: msgRes.value,
      });
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "送信に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    if (actionRes.value === "newsletter_unsubscribe") {
      const emailRes = parseStrictString(args.email, "email", { required: true, maxLength: 120 });
      if (!emailRes.ok) return emailRes.err;
      if (!isValidEmail(emailRes.value)) {
        return mcpErr("INVALID_ARGUMENT", "有効なメールアドレスを入力してください。", { field: "email" });
      }
      const { status, data } = await internalApi(env, request, "POST", "/api/newsletter/unsubscribe", {
        email: emailRes.value,
      });
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "配信停止に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    // newsletter
    const emailRes = parseStrictString(args.email, "email", { required: true, maxLength: 120 });
    if (!emailRes.ok) return emailRes.err;
    if (!isValidEmail(emailRes.value, { rejectDisposable: true })) {
      return mcpErr("INVALID_ARGUMENT", "有効なメールアドレスを入力してください（使い捨てメール不可）。", { field: "email" });
    }
    const { status, data } = await internalApi(env, request, "POST", "/api/newsletter", { email: emailRes.value });
    if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "登録に失敗しました。"));
    return mcpJsonOk({ ok: true, ...data });
  }

  // 10. compliance
  if (name === "compliance") {
    const keyCheck = checkAllowedKeys(
      args,
      new Set([
        "action",
        "noticeId",
        "category",
        "q",
        "postId",
        "limit",
        "offset",
        "cursor",
        "title",
        "body",
        "authorName",
        "authorRole",
        "reason",
        "productName",
        "orderNumber",
        "symptomType",
        "reporterName",
        "reporterEmail",
        "reporterPhone",
      ])
    );
    if (!keyCheck.ok) return keyCheck.err;

    const actionRes = parseStrictString(args.action, "action", {
      required: true,
      enumValues: [
        "safety_list",
        "safety_detail",
        "safety_report",
        "board_list",
        "board_thread",
        "board_post",
        "board_reply",
        "board_upvote",
        "board_report",
      ],
    });
    if (!actionRes.ok) return actionRes.err;

    if (actionRes.value === "safety_detail") {
      const nidRes = parseStrictString(args.noticeId, "noticeId", { required: true, maxLength: 40 });
      if (!nidRes.ok) return nidRes.err;
      const { status, data } = await internalApi(
        env,
        request,
        "GET",
        `/api/compliance/safety/${encodeURIComponent(nidRes.value.toUpperCase())}`
      );
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "安全情報が見つかりません。"), { field: "noticeId" });
      return mcpJsonOk({ ok: true, ...data });
    }

    if (actionRes.value === "safety_list") {
      const catRes = parseStrictString(args.category, "category", { maxLength: 60 });
      if (!catRes.ok) return catRes.err;
      const qRes = parseStrictString(args.q, "q", { maxLength: 100 });
      if (!qRes.ok) return qRes.err;
      const limitRes = parseStrictInt(args.limit, "limit", 1, 30, 10);
      if (!limitRes.ok) return limitRes.err;
      const offsetRes = parseStrictInt(args.offset, "offset", 0, 500, 0);
      if (!offsetRes.ok) return offsetRes.err;
      const cursorRes = parseCursor(args.cursor);
      if (!cursorRes.ok) return cursorRes.err;

      const qs = new URLSearchParams();
      if (catRes.value) qs.set("category", catRes.value);
      if (qRes.value) qs.set("q", qRes.value);
      const { data } = await internalApi(env, request, "GET", `/api/compliance/safety?${qs.toString()}`);
      const all = (data.notices as Array<Record<string, unknown>>) || [];
      const offset = cursorRes.offset !== null ? cursorRes.offset : offsetRes.value;
      const slice = all.slice(offset, offset + limitRes.value);
      const nextCursor = offset + slice.length < all.length ? encodeCursor(offset + slice.length) : null;
      return {
        text: [
          `recalls=${data.recallCount} total=${all.length} offset=${offset} returned=${slice.length} limit=${limitRes.value}${nextCursor ? ` nextCursor=${nextCursor}` : ""}`,
          "id|date|cat|severity|status|title|targets",
          ...slice.map((n) =>
            [n.id, n.publishedAt, n.category, n.severity, n.status, cleanCell(n.title), cleanCell(n.targetProducts)].join("|")
          ),
        ].join("\n"),
        structured: { ok: true, recalls: data.recallCount, total: all.length, offset, returned: slice.length, nextCursor },
      };
    }

    if (actionRes.value === "safety_report") {
      const prodRes = parseStrictString(args.productName, "productName", { required: true, maxLength: 120 });
      if (!prodRes.ok) return prodRes.err;
      const nameRes = parseStrictString(args.reporterName, "reporterName", { required: true, maxLength: 60 });
      if (!nameRes.ok) return nameRes.err;
      const emailRes = parseStrictString(args.reporterEmail, "reporterEmail", { required: true, maxLength: 120 });
      if (!emailRes.ok) return emailRes.err;
      if (!isValidEmail(emailRes.value)) {
        return mcpErr("INVALID_ARGUMENT", "有効なメールアドレスを入力してください。", { field: "reporterEmail" });
      }
      const bodyRes = parseStrictString(args.body, "body", { required: true, maxLength: 2000 });
      if (!bodyRes.ok) return bodyRes.err;
      const symRes = parseStrictString(args.symptomType, "symptomType", {
        enumValues: SAFETY_SYMPTOM_ENUM,
        defaultVal: "その他安全に関するご報告",
      });
      if (!symRes.ok) return symRes.err;
      const orderNoRes = parseStrictString(args.orderNumber, "orderNumber", { maxLength: 40 });
      if (!orderNoRes.ok) return orderNoRes.err;
      const phoneRes = parseStrictString(args.reporterPhone, "reporterPhone", { maxLength: 16 });
      if (!phoneRes.ok) return phoneRes.err;

      const { status, data } = await internalApi(env, request, "POST", "/api/compliance/safety/report", {
        productName: prodRes.value,
        orderNumber: orderNoRes.value || undefined,
        symptomType: symRes.value,
        reporterName: nameRes.value,
        reporterEmail: emailRes.value,
        reporterPhone: phoneRes.value || undefined,
        details: bodyRes.value,
      });
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "報告送信に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    if (actionRes.value === "board_list") {
      const catRes = parseStrictString(args.category, "category", { maxLength: 60 });
      if (!catRes.ok) return catRes.err;
      const qRes = parseStrictString(args.q, "q", { maxLength: 100 });
      if (!qRes.ok) return qRes.err;
      const limitRes = parseStrictInt(args.limit, "limit", 1, 30, 10);
      if (!limitRes.ok) return limitRes.err;
      const offsetRes = parseStrictInt(args.offset, "offset", 0, 500, 0);
      if (!offsetRes.ok) return offsetRes.err;
      const cursorRes = parseCursor(args.cursor);
      if (!cursorRes.ok) return cursorRes.err;

      const qs = new URLSearchParams();
      if (catRes.value) qs.set("category", catRes.value);
      if (qRes.value) qs.set("q", qRes.value);
      const { data } = await internalApi(env, request, "GET", `/api/compliance/board?${qs.toString()}`);
      const all = (data.posts as Array<Record<string, unknown>>) || [];
      const offset = cursorRes.offset !== null ? cursorRes.offset : offsetRes.value;
      const slice = all.slice(offset, offset + limitRes.value);
      const nextCursor = offset + slice.length < all.length ? encodeCursor(offset + slice.length) : null;
      return {
        text: [
          `total=${all.length} offset=${offset} returned=${slice.length} limit=${limitRes.value}${nextCursor ? ` nextCursor=${nextCursor}` : ""}`,
          "id|date|updatedAt|cat|status|pinned|official|upvotes|replies|reports|author|title",
          ...slice.map((p) => {
            const rawTitle = cleanCell(p.title);
            const shortTitle = rawTitle.length > 60 ? `${rawTitle.slice(0, 60)}…` : rawTitle;
            return [
              p.id,
              String(p.createdAt || "").slice(0, 10),
              String(p.updatedAt || p.createdAt || "").slice(0, 10),
              p.category,
              p.status,
              p.isPinned ? "1" : "0",
              p.isOfficial ? "1" : "0",
              p.upvotes,
              p.replyCount,
              p.reportCount ?? 0,
              cleanCell(p.authorName),
              shortTitle,
            ].join("|");
          }),
        ].join("\n"),
        structured: { ok: true, total: all.length, offset, returned: slice.length, nextCursor },
      };
    }

    if (actionRes.value === "board_thread") {
      const pidRes = parseStrictInt(args.postId, "postId", 1, 100000000);
      if (!pidRes.ok) return pidRes.err;
      const { status, data } = await internalApi(env, request, "GET", `/api/compliance/board/${pidRes.value}`);
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "スレッドが見つかりません。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    if (actionRes.value === "board_post") {
      const catRes = parseStrictString(args.category, "category", {
        enumValues: BOARD_CAT_ENUM,
        defaultVal: "ご利用相談・情報共有",
      });
      if (!catRes.ok) return catRes.err;
      const titleRes = parseStrictString(args.title, "title", { required: true, maxLength: 100 });
      if (!titleRes.ok) return titleRes.err;
      const bodyRes = parseStrictString(args.body, "body", { required: true, maxLength: 2000 });
      if (!bodyRes.ok) return bodyRes.err;
      const authorRes = parseStrictString(args.authorName, "authorName", { required: true, maxLength: 40 });
      if (!authorRes.ok) return authorRes.err;
      const roleRes = parseStrictString(args.authorRole, "authorRole", { maxLength: 30, defaultVal: "お客様" });
      if (!roleRes.ok) return roleRes.err;

      const { status, data } = await internalApi(env, request, "POST", "/api/compliance/board", {
        category: catRes.value,
        title: titleRes.value,
        body: bodyRes.value,
        authorName: authorRes.value,
        authorRole: roleRes.value,
      });
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "投稿に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    if (actionRes.value === "board_reply") {
      const pidRes = parseStrictInt(args.postId, "postId", 1, 100000000);
      if (!pidRes.ok) return pidRes.err;
      const authorRes = parseStrictString(args.authorName, "authorName", { required: true, maxLength: 40 });
      if (!authorRes.ok) return authorRes.err;
      const roleRes = parseStrictString(args.authorRole, "authorRole", { maxLength: 30, defaultVal: "お客様" });
      if (!roleRes.ok) return roleRes.err;
      const bodyRes = parseStrictString(args.body, "body", { required: true, maxLength: 1500 });
      if (!bodyRes.ok) return bodyRes.err;

      const { status, data } = await internalApi(env, request, "POST", `/api/compliance/board/${pidRes.value}/replies`, {
        authorName: authorRes.value,
        authorRole: roleRes.value,
        body: bodyRes.value,
      });
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "返信に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    if (actionRes.value === "board_upvote") {
      const pidRes = parseStrictInt(args.postId, "postId", 1, 100000000);
      if (!pidRes.ok) return pidRes.err;
      const { status, data } = await internalApi(env, request, "POST", `/api/compliance/board/${pidRes.value}/upvote`, {
        voterId: `mcp:${sessionId}`,
      });
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "賛同に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }

    if (actionRes.value === "board_report") {
      const pidRes = parseStrictInt(args.postId, "postId", 1, 100000000);
      if (!pidRes.ok) return pidRes.err;
      const reasonRes = parseStrictString(args.reason, "reason", { maxLength: 200, defaultVal: "不適切な内容・規約違反" });
      if (!reasonRes.ok) return reasonRes.err;
      const { status, data } = await internalApi(env, request, "POST", `/api/compliance/board/${pidRes.value}/report`, {
        reason: reasonRes.value,
      });
      if (status >= 400) return mcpErr(mapHttpStatusToCode(status), String(data.error || "通報に失敗しました。"));
      return mcpJsonOk({ ok: true, ...data });
    }
  }

  return mcpErr("NOT_FOUND", `不明なツール名です: ${name}`, {
    field: "name",
    invalidValue: name,
    allowedValues: MCP_TOOLS.map((t) => t.name),
  });
}

// =========================================================================
// Prompt Builder & Completion Helper
// =========================================================================

function buildPromptResult(
  promptName: string,
  promptArgs: Record<string, unknown>
): { ok: true; result: Record<string, unknown> } | { ok: false; code: number; message: string } {
  if (promptName === "shop_assistant") {
    const goal = typeof promptArgs.goal === "string" ? promptArgs.goal.trim() : "おすすめ商品の選定";
    const budget = typeof promptArgs.budget === "string" ? promptArgs.budget.trim() : "指定なし";
    return {
      ok: true,
      result: {
        description: "Mono FIELD low-token shopping assistant",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                "あなたは株式会社Mono FIELD公式オンラインストアの購入アシスタントです。",
                `お客様の目的: ${goal} ／ ご予算目安: ${budget}`,
                "まず catalog(sort='recommended', limit=10) または rankings(limit=10) を低トークンTSV形式で照会し、候補商品の価格・評価・在庫・バリエーションを比較して3点以内で提案してください。",
                "注文確定前には必ず合計金額（割引後税込3,000円未満の送料・沖縄/離島送料・コンビニ手数料¥220・ギフト梱包料¥550・利用ポイント）と配送希望日（年末年始休業12/29〜1/3を除く）をお客様に最終確認してください。",
              ].join("\n"),
            },
          },
        ],
      },
    };
  }

  if (promptName === "product_advisor") {
    const query = typeof promptArgs.query === "string" ? promptArgs.query.trim() : "";
    if (!query) {
      return { ok: false, code: -32602, message: "product_advisor には引数 query（文字列）が必要です。" };
    }
    return {
      ok: true,
      result: {
        description: "Mono FIELD product comparison & specification advisor",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Mono FIELDの catalog(q="${query}", limit=5) と product(reviewLimit=5) を使って、仕様・バリエーション別価格/在庫・PSE/技適/食品衛生法などの適合情報・実際の購入者レビューの良い点/注意点を客観的に整理して案内してください。`,
            },
          },
        ],
      },
    };
  }

  if (promptName === "order_support") {
    const orderNumber = typeof promptArgs.orderNumber === "string" ? promptArgs.orderNumber.trim() : "";
    return {
      ok: true,
      result: {
        description: "Mono FIELD order tracking, cancellation, and RMA support assistant",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                "Mono FIELDのお客様サポート担当として対応してください。",
                orderNumber
                  ? `対象注文番号: ${orderNumber}（orders_lookup 実行時はご本人確認のため必ず注文時メールアドレスも確認してください）`
                  : "ご注文状況・発送前キャンセル（営業日14:00締切）・返品（初期不良14日/お客様都合30日）・1年間国内店舗保証のご相談には、注文番号とご注文時メールアドレスの両方を確認のうえ orders_lookup または support(action='info', topic='returns') を利用してください。",
              ].join("\n"),
            },
          },
        ],
      },
    };
  }

  return { ok: false, code: -32602, message: `存在しないプロンプト名です: ${promptName}` };
}

// =========================================================================
// JSON-RPC 2.0 Dispatcher & Session Enforcement
// =========================================================================

interface RpcResponseObj {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

function makeJsonResponse(
  payload: unknown,
  status: number,
  request: Request,
  extraHeaders?: Record<string, string>
): Response {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const cors = getRestrictedCorsHeaders(request);
  return applySecurityHeaders(
    new Response(bytes, {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "no-store",
        "X-Request-Id": makeRequestId(),
        ...cors,
        ...(extraHeaders || {}),
      },
    }),
    { noindex: true }
  );
}

async function processSingleRpcItem(
  rawItem: unknown,
  request: Request,
  env: ApiEnv,
  incomingSessionId: string,
  principal: McpAuthPrincipal
): Promise<{
  response: RpcResponseObj | null;
  newSessionId?: string;
  httpStatusOverride?: number;
}> {
  if (!isPlainObject(rawItem)) {
    return {
      response: { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request: オブジェクト形式で送信してください。" } },
    };
  }

  const hasId = Object.prototype.hasOwnProperty.call(rawItem, "id") && rawItem.id !== undefined;
  const id = hasId ? (rawItem.id as string | number | null) : null;
  if (hasId && id !== null && typeof id !== "string" && typeof id !== "number") {
    return {
      response: { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request: id は文字列・数値・null のいずれかである必要があります。" } },
    };
  }

  if (rawItem.jsonrpc !== "2.0") {
    return {
      response: { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid Request: jsonrpc は '2.0' を指定してください。" } },
    };
  }

  if (typeof rawItem.method !== "string" || !rawItem.method.trim()) {
    return {
      response: { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid Request: method は空でない文字列が必要です。" } },
    };
  }

  const method = rawItem.method;
  const rawParams = rawItem.params;

  if (!hasId) {
    return { response: null };
  }

  if (method === "initialize") {
    if (!isPlainObject(rawParams)) {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32602,
            message: "Invalid params: initialize には params オブジェクト（protocolVersion, capabilities, clientInfo）が必要です。",
          },
        },
      };
    }

    const proto = rawParams.protocolVersion;
    if (typeof proto !== "string" || !SUPPORTED_PROTOCOL_VERSIONS.includes(proto as (typeof SUPPORTED_PROTOCOL_VERSIONS)[number])) {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32602,
            message: `Unsupported protocolVersion: ${String(proto ?? "")}。対応バージョン: ${SUPPORTED_PROTOCOL_VERSIONS.join(", ")}`,
          },
        },
      };
    }

    if (!isPlainObject(rawParams.capabilities)) {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "Invalid params: capabilities オブジェクトが必要です。" },
        },
      };
    }

    if (
      !isPlainObject(rawParams.clientInfo) ||
      typeof rawParams.clientInfo.name !== "string" ||
      !rawParams.clientInfo.name.trim() ||
      typeof rawParams.clientInfo.version !== "string" ||
      !rawParams.clientInfo.version.trim()
    ) {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32602,
            message: "Invalid params: clientInfo には文字列の name と version が必要です。",
          },
        },
      };
    }

    const negotiatedVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(proto as (typeof SUPPORTED_PROTOCOL_VERSIONS)[number])
      ? proto
      : DEFAULT_PROTOCOL_VERSION;
    const sessionId = `mf-${crypto.randomUUID()}`;
    const nowIso = getJstNow().isoTimestamp;
    const expiresAt = Date.now() + SESSION_TTL_MS;

    await env.DB.prepare(
      "INSERT INTO mcp_sessions (session_id, protocol_version, client_name, client_version, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(
        sessionId,
        negotiatedVersion,
        rawParams.clientInfo.name.trim().slice(0, 80),
        rawParams.clientInfo.version.trim().slice(0, 40),
        nowIso,
        expiresAt
      )
      .run();

    return {
      newSessionId: sessionId,
      response: {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: negotiatedVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: true, listChanged: false },
            prompts: { listChanged: false },
            logging: {},
            completions: {},
          },
          serverInfo: SERVER_INFO,
          authenticatedScopes: principal.scopes,
          instructions:
            "Mono FIELD authenticated low-token MCP v2.5.0. Authorization: Bearer <token> is required on all POST/DELETE calls with separated read/write scopes. Send Mcp-Session-Id from initialize on subsequent calls. All tool calls return requestId and committed status; on network interruption verify orders via orders_lookup(idempotencyKey).",
        },
      },
    };
  }

  // All non-initialize requests REQUIRE a valid active D1 session!
  if (!incomingSessionId) {
    return {
      httpStatusOverride: 400,
      response: {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32001,
          message: "セッションが初期化されていません。先に initialize を呼び出し、返却された Mcp-Session-Id ヘッダーを付与してください。",
        },
      },
    };
  }

  const sessionRow = await env.DB.prepare("SELECT session_id, expires_at FROM mcp_sessions WHERE session_id = ?")
    .bind(incomingSessionId)
    .first<{ session_id: string; expires_at: number }>();

  if (!sessionRow || sessionRow.expires_at <= Date.now()) {
    return {
      httpStatusOverride: 404,
      response: {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32001,
          message: "指定された Mcp-Session-Id は存在しないか有効期限が切れています。再度 initialize を実行してください。",
        },
      },
    };
  }

  if (rawParams !== undefined && !isPlainObject(rawParams)) {
    return {
      response: {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: "Invalid params: params はオブジェクトで指定してください。" },
      },
    };
  }
  const params = (rawParams as Record<string, unknown>) || {};

  if (method === "ping") {
    return { response: { jsonrpc: "2.0", id, result: {} } };
  }

  if (method === "logging/setLevel") {
    const validLevels = ["debug", "info", "notice", "warning", "error", "critical", "alert", "emergency"];
    if (typeof params.level !== "string" || !validLevels.includes(params.level)) {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Invalid params: level は ${validLevels.join(", ")} のいずれかを指定してください。` },
        },
      };
    }
    return { response: { jsonrpc: "2.0", id, result: {} } };
  }

  if (method === "tools/list") {
    const kc = checkAllowedKeys(params, new Set(["cursor"]));
    if (!kc.ok) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "tools/list に未定義のパラメータが含まれています。" } } };
    }
    if (params.cursor !== undefined) {
      const c = parseCursor(params.cursor);
      if (!c.ok) {
        return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "無効な cursor です。" } } };
      }
    }
    return { response: { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } } };
  }

  if (method === "resources/list") {
    const kc = checkAllowedKeys(params, new Set(["cursor"]));
    if (!kc.ok) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "resources/list に未定義のパラメータが含まれています。" } } };
    }
    if (params.cursor !== undefined) {
      const c = parseCursor(params.cursor);
      if (!c.ok) {
        return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "無効な cursor です。" } } };
      }
    }
    return { response: { jsonrpc: "2.0", id, result: { resources: MCP_RESOURCES } } };
  }

  if (method === "resources/templates/list") {
    const kc = checkAllowedKeys(params, new Set(["cursor"]));
    if (!kc.ok) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "resources/templates/list に未定義のパラメータが含まれています。" } } };
    }
    if (params.cursor !== undefined) {
      const c = parseCursor(params.cursor);
      if (!c.ok) {
        return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "無効な cursor です。" } } };
      }
    }
    return { response: { jsonrpc: "2.0", id, result: { resourceTemplates: MCP_RESOURCE_TEMPLATES } } };
  }

  if (method === "resources/subscribe" || method === "resources/unsubscribe") {
    if (typeof params.uri !== "string" || !params.uri.trim()) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: `${method} には文字列の uri が必要です。` } } };
    }
    const exists = await getResourceText(params.uri.trim(), env);
    if (!exists) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32002, message: `Resource not found: ${params.uri}` } } };
    }
    return { response: { jsonrpc: "2.0", id, result: {} } };
  }

  if (method === "resources/read") {
    if (typeof params.uri !== "string" || !params.uri.trim()) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "resources/read には文字列の uri が必要です。" } } };
    }
    const found = await getResourceText(params.uri.trim(), env);
    if (!found) {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32002,
            message: `Resource not found: ${params.uri}`,
            data: { uri: params.uri.trim() },
          },
        },
      };
    }
    return {
      response: {
        jsonrpc: "2.0",
        id,
        result: { contents: [{ uri: params.uri.trim(), mimeType: found.mimeType, text: found.text }] },
      },
    };
  }

  if (method === "prompts/list") {
    const kc = checkAllowedKeys(params, new Set(["cursor"]));
    if (!kc.ok) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "prompts/list に未定義のパラメータが含まれています。" } } };
    }
    if (params.cursor !== undefined) {
      const c = parseCursor(params.cursor);
      if (!c.ok) {
        return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "無効な cursor です。" } } };
      }
    }
    return { response: { jsonrpc: "2.0", id, result: { prompts: MCP_PROMPTS } } };
  }

  if (method === "prompts/get") {
    if (typeof params.name !== "string" || !params.name.trim()) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "prompts/get には文字列の name が必要です。" } } };
    }
    if (params.arguments !== undefined && !isPlainObject(params.arguments)) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "prompts/get の arguments はオブジェクトで指定してください。" } } };
    }
    const built = buildPromptResult(params.name.trim(), (params.arguments as Record<string, unknown>) || {});
    if (!built.ok) {
      return { response: { jsonrpc: "2.0", id, error: { code: built.code, message: built.message } } };
    }
    return { response: { jsonrpc: "2.0", id, result: built.result } };
  }

  if (method === "completion/complete") {
    const ref = isPlainObject(params.ref) ? params.ref : null;
    const arg = isPlainObject(params.argument) ? params.argument : null;
    if (!ref || !arg || typeof arg.name !== "string" || typeof arg.value !== "string") {
      return {
        response: { jsonrpc: "2.0", id, error: { code: -32602, message: "completion/complete には ref と argument(name, value) が必要です。" } },
      };
    }
    const prefix = arg.value.trim().toLowerCase();
    let values: string[] = [];
    if (ref.type === "ref/resource" && String(ref.uri || "").includes("products/{productId}")) {
      const rows = await env.DB.prepare("SELECT slug FROM products ORDER BY sales_count DESC LIMIT 45").all<{ slug: string }>();
      values = (rows.results || []).map((r) => r.slug).filter((s) => s.toLowerCase().includes(prefix)).slice(0, 15);
    } else if (ref.type === "ref/resource" && String(ref.uri || "").includes("safety/{noticeId}")) {
      const rows = await env.DB.prepare("SELECT id FROM safety_notices ORDER BY id ASC").all<{ id: string }>();
      values = (rows.results || []).map((r) => r.id).filter((s) => s.toLowerCase().includes(prefix)).slice(0, 15);
    } else if (ref.type === "ref/prompt") {
      if (arg.name === "goal" || arg.name === "query") {
        values = [...VALID_CATEGORIES, ...VALID_BRANDS].filter((v) => v.toLowerCase().includes(prefix)).slice(0, 15);
      } else if (arg.name === "budget") {
        values = ["3000", "5000", "10000", "15000"].filter((v) => v.startsWith(prefix));
      }
    }
    return {
      response: {
        jsonrpc: "2.0",
        id,
        result: { completion: { values, total: values.length, hasMore: false } },
      },
    };
  }

  if (method === "tools/call") {
    if (typeof params.name !== "string" || !params.name.trim()) {
      return { response: { jsonrpc: "2.0", id, error: { code: -32602, message: "tools/call には文字列の name が必要です。" } } };
    }
    if (params.arguments !== undefined && !isPlainObject(params.arguments)) {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "tools/call の arguments はオブジェクトで指定してください。" },
        },
      };
    }
    const toolArgs = (params.arguments as Record<string, unknown>) || {};
    const out = await executeMcpTool(params.name.trim(), toolArgs, env, request, incomingSessionId, principal);
    return {
      response: {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: out.text }],
          ...(out.structured ? { structuredContent: out.structured } : {}),
          ...(out.isError ? { isError: true } : {}),
        },
      },
    };
  }

  return {
    response: { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } },
  };
}

export async function handleMcpRequest(request: Request, env: ApiEnv): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const cors = getRestrictedCorsHeaders(request, "GET, HEAD, POST, DELETE, OPTIONS");

  if (origin && !isAllowedBrowserOrigin(origin, url)) {
    return makeJsonResponse(
      { jsonrpc: "2.0", id: null, error: { code: -32003, message: "Forbidden origin" } },
      403,
      request
    );
  }

  if (request.method === "OPTIONS") {
    return applySecurityHeaders(
      new Response(null, { status: 204, headers: { ...cors, "Content-Length": "0" } }),
      { noindex: true }
    );
  }

  if (request.method === "GET" || request.method === "HEAD") {
    const isHead = request.method === "HEAD";
    const accept = (request.headers.get("Accept") || "").toLowerCase();
    if (!isHead && accept.includes("text/event-stream")) {
      const payload = `event: endpoint\ndata: ${JSON.stringify({
        url: "https://mono-field.pages.dev/mcp",
        protocolVersion: DEFAULT_PROTOCOL_VERSION,
        serverInfo: SERVER_INFO,
      })}\n\n`;
      const bytes = new TextEncoder().encode(payload);
      return applySecurityHeaders(
        new Response(bytes, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Content-Length": String(bytes.byteLength),
            "Cache-Control": "no-cache",
            ...cors,
          },
        }),
        { noindex: true }
      );
    }

    const bytes = new TextEncoder().encode(JSON.stringify(buildWellKnownMcp(), null, 2));
    const etag = `"mcp-manifest-${(await sha256Hex(new TextDecoder().decode(bytes))).slice(0, 16)}"`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
      ETag: etag,
      "Last-Modified": MCP_DOC_LAST_MODIFIED,
      ...cors,
    };
    const inm = request.headers.get("If-None-Match");
    if (inm && inm.replace(/^W\//, "") === etag) {
      return applySecurityHeaders(new Response(null, { status: 304, headers }), { noindex: true });
    }
    return applySecurityHeaders(new Response(isHead ? null : bytes, { status: 200, headers }), { noindex: true });
  }

  if (request.method !== "POST" && request.method !== "DELETE") {
    return makeJsonResponse(
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Method Not Allowed" } },
      405,
      request
    );
  }

  // Mandatory authentication on ALL POST and DELETE MCP calls!
  const principal = await authenticateMcpUser(request, env);
  if (!principal) {
    return makeJsonResponse(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32001,
          message:
            "認証が必要です。マイページ（https://mono-field.pages.dev/account?tab=mcp）で個人用MCPアクセストークンを発行し、Authorization: Bearer <token> ヘッダーを付与してください（読み取り専用 'read' と書き込み可能 'read,write' を選択可能）。",
        },
      },
      401,
      request,
      { "WWW-Authenticate": 'Bearer realm="Mono FIELD MCP", error="invalid_token"' }
    );
  }

  if (request.method === "DELETE") {
    const sid = (request.headers.get("Mcp-Session-Id") || "").trim();
    if (!sid) {
      return makeJsonResponse({ ok: false, error: "Mcp-Session-Id ヘッダーが必要です。" }, 400, request);
    }
    const res = await env.DB.prepare("DELETE FROM mcp_sessions WHERE session_id = ?").bind(sid).run();
    const deleted = Number(res.meta?.changes || 0) > 0;
    if (!deleted) {
      return makeJsonResponse({ ok: false, error: "指定されたセッションが見つかりません。" }, 404, request);
    }
    return makeJsonResponse({ ok: true, terminated: true, sessionId: sid }, 200, request);
  }

  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return makeJsonResponse(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: 有効なJSON形式で送信してください。" } },
      400,
      request
    );
  }

  const incomingSessionId = (request.headers.get("Mcp-Session-Id") || "").trim();

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return makeJsonResponse(
        { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request: 空のバッチ配列は許可されていません。" } },
        400,
        request
      );
    }
    if (parsed.length > 20) {
      return makeJsonResponse(
        { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request: バッチ上限は20件です。" } },
        400,
        request
      );
    }
    const responses: RpcResponseObj[] = [];
    let issuedSessionId: string | undefined;
    let activeSid = incomingSessionId;

    for (const item of parsed) {
      const res = await processSingleRpcItem(item, request, env, activeSid, principal);
      if (res.newSessionId) {
        issuedSessionId = res.newSessionId;
        activeSid = res.newSessionId;
      }
      if (res.response) responses.push(res.response);
    }

    if (responses.length === 0) {
      return applySecurityHeaders(
        new Response(null, { status: 202, headers: { ...cors, "Content-Length": "0" } }),
        { noindex: true }
      );
    }
    return makeJsonResponse(
      responses,
      200,
      request,
      issuedSessionId ? { "Mcp-Session-Id": issuedSessionId } : undefined
    );
  }

  const single = await processSingleRpcItem(parsed, request, env, incomingSessionId, principal);
  if (!single.response) {
    return applySecurityHeaders(
      new Response(null, { status: 202, headers: { ...cors, "Content-Length": "0" } }),
      { noindex: true }
    );
  }

  return makeJsonResponse(
    single.response,
    single.httpStatusOverride || 200,
    request,
    single.newSessionId ? { "Mcp-Session-Id": single.newSessionId } : undefined
  );
}
