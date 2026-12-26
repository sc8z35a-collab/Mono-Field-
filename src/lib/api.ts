import type {
  AccountOverview,
  ActiveSessionRecord,
  AuthMeResponse,
  BoardPost,
  BoardReply,
  CouponResult,
  McpTokenRecord,
  OrderRecord,
  PaymentMethod,
  PrivacyRequestRecord,
  Product,
  ProductDetailResponse,
  RankingsResponse,
  Review,
  SafetyNotice,
  SavedCheckoutProfile,
  SystemEmailRecord,
} from "../types";

export class ReauthRequiredError extends Error {
  readonly reauthRequired = true;
  constructor(message = "個人・決済情報の表示・編集にはGoogleアカウントによる再認証が必要です。") {
    super(message);
    this.name = "ReauthRequiredError";
  }
}

export function isReauthRequiredError(err: unknown): err is ReauthRequiredError {
  return err instanceof ReauthRequiredError || (typeof err === "object" && err !== null && "reauthRequired" in err);
}

async function parseApiError(res: Response, fallback: string): Promise<Error> {
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string; reauthRequired?: boolean };
  if (res.status === 403 && (data.code === "REAUTH_REQUIRED" || data.reauthRequired)) {
    return new ReauthRequiredError(data.error || "Googleアカウントによる再認証が必要です。");
  }
  return new Error(data.error || fallback);
}

export async function fetchAuthMe(): Promise<AuthMeResponse> {
  const res = await fetch("/api/auth/me", { credentials: "same-origin" });
  if (!res.ok) {
    return {
      authenticated: false,
      user: null,
      wishlistIds: [],
      firstCouponEligible: true,
      googleConfigured: true,
      savedCheckout: null,
      session: null,
    };
  }
  return (await res.json()) as AuthMeResponse;
}

export async function logoutAccount(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
}

export async function fetchActiveSessionsApi(): Promise<ActiveSessionRecord[]> {
  const res = await fetch("/api/account/sessions", { credentials: "same-origin" });
  if (!res.ok) throw await parseApiError(res, "ログイン端末一覧の取得に失敗しました。");
  const data = (await res.json()) as { sessions?: ActiveSessionRecord[] };
  return data.sessions || [];
}

export async function revokeSessionApi(sessionId: string): Promise<void> {
  const res = await fetch(`/api/account/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) throw await parseApiError(res, "セッションの失効に失敗しました。");
}

export async function revokeOtherSessionsApi(): Promise<{ message: string }> {
  const res = await fetch("/api/account/sessions/revoke-others", {
    method: "POST",
    credentials: "same-origin",
  });
  if (!res.ok) throw await parseApiError(res, "他端末セッションの失効に失敗しました。");
  const data = (await res.json()) as { message?: string };
  return { message: data.message || "他の端末のセッションをすべてログアウトしました。" };
}

export async function tokenizePaymentCardApi(payload: {
  cardNumber: string;
  cardName: string;
  cardExp: string;
  cardCsc: string;
  vault?: boolean;
}): Promise<{
  paymentToken: string;
  brand: string;
  last4: string;
  maskedCard: string;
  cardExp: string;
  cardName: string;
  vaulted: boolean;
}> {
  const res = await fetch("/api/payments/tokenize", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseApiError(res, "決済トークンの発行に失敗しました。");
  return (await res.json()) as {
    paymentToken: string;
    brand: string;
    last4: string;
    maskedCard: string;
    cardExp: string;
    cardName: string;
    vaulted: boolean;
  };
}

export async function fetchAccountOverview(): Promise<AccountOverview> {
  const res = await fetch("/api/account/overview", { credentials: "same-origin" });
  if (!res.ok) throw await parseApiError(res, "アカウント情報の取得に失敗しました。");
  return (await res.json()) as AccountOverview;
}

export async function fetchSavedCheckoutApi(reveal = false): Promise<SavedCheckoutProfile | null> {
  const qs = reveal ? "?reveal=1" : "";
  const res = await fetch(`/api/account/saved-checkout${qs}`, { credentials: "same-origin" });
  if (!res.ok) {
    if (reveal) throw await parseApiError(res, "保存済み情報の取得に失敗しました。");
    return null;
  }
  const data = (await res.json()) as { savedCheckout?: SavedCheckoutProfile | null };
  return data.savedCheckout || null;
}

export async function saveCheckoutProfileApi(
  payload: Partial<SavedCheckoutProfile>
): Promise<{ savedCheckout: SavedCheckoutProfile | null; message: string }> {
  const res = await fetch("/api/account/saved-checkout", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseApiError(res, "保存に失敗しました。");
  const data = (await res.json()) as {
    savedCheckout?: SavedCheckoutProfile | null;
    message?: string;
  };
  return {
    savedCheckout: data.savedCheckout || null,
    message: data.message || "保存しました。",
  };
}

export async function deleteSavedCheckoutApi(scope: "all" | "address" | "payment" = "all"): Promise<void> {
  const qs = scope !== "all" ? `?scope=${encodeURIComponent(scope)}` : "";
  const res = await fetch(`/api/account/saved-checkout${qs}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) throw await parseApiError(res, "保存情報の削除に失敗しました。");
}

export async function updateAccountPreferencesApi(payload: {
  emailNotifications?: boolean;
  browsingHistoryEnabled?: boolean;
}): Promise<{ emailNotifications: boolean; browsingHistoryEnabled: boolean; message: string }> {
  const res = await fetch("/api/account/preferences", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseApiError(res, "設定の保存に失敗しました。");
  const data = (await res.json()) as {
    preferences?: { emailNotifications?: boolean; browsingHistoryEnabled?: boolean };
    emailNotifications?: boolean;
    browsingHistoryEnabled?: boolean;
    message?: string;
  };
  const emailNotif = data.preferences?.emailNotifications ?? data.emailNotifications;
  const histEnabled = data.preferences?.browsingHistoryEnabled ?? data.browsingHistoryEnabled;
  return {
    emailNotifications: emailNotif !== false,
    browsingHistoryEnabled: histEnabled !== false,
    message: data.message || "設定を保存しました。",
  };
}

export async function addSavedAddressApi(payload: {
  label: string;
  customerName: string;
  customerKana?: string;
  customerPhone?: string;
  postalCode: string;
  prefecture: string;
  addressLine1: string;
  addressLine2?: string;
  isDefault?: boolean;
}): Promise<{ id: string; message: string }> {
  const res = await fetch("/api/account/addresses", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseApiError(res, "住所の追加に失敗しました。");
  const data = (await res.json()) as { id?: string; message?: string };
  if (!data.id) throw new Error("住所の追加に失敗しました。");
  return { id: data.id, message: data.message || "お届け先住所を追加しました。" };
}

export async function deleteSavedAddressApi(id: string): Promise<void> {
  const res = await fetch(`/api/account/addresses/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) throw await parseApiError(res, "住所の削除に失敗しました。");
}

export async function exportAccountDataApi(): Promise<Record<string, unknown>> {
  const res = await fetch("/api/account/export", { credentials: "same-origin" });
  if (!res.ok) throw await parseApiError(res, "データのエクスポートに失敗しました。");
  return (await res.json()) as Record<string, unknown>;
}

export async function deleteAccountApi(): Promise<{ message: string }> {
  const res = await fetch("/api/account", {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });
  if (!res.ok) throw await parseApiError(res, "退会手続きに失敗しました。");
  const data = (await res.json()) as { message?: string };
  return { message: data.message || "退会手続きが完了しました。" };
}

export async function submitPrivacyRequestApi(payload: {
  requestType: "disclosure" | "correction" | "deletion" | "suspension" | "password_auth_help";
  requesterName: string;
  requesterEmail: string;
  orderNumber?: string;
  details: string;
}): Promise<{ requestNumber: string; message: string }> {
  const res = await fetch("/api/privacy/requests", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseApiError(res, "個人情報請求の受付に失敗しました。");
  const data = (await res.json()) as { requestNumber?: string; message?: string };
  return {
    requestNumber: data.requestNumber || "",
    message: data.message || "個人情報に関するご請求を受け付けました。",
  };
}

export async function fetchPrivacyRequestsApi(): Promise<PrivacyRequestRecord[]> {
  const res = await fetch("/api/privacy/requests", { credentials: "same-origin" });
  if (!res.ok) return [];
  const data = (await res.json()) as { requests?: PrivacyRequestRecord[] };
  return data.requests || [];
}

export async function fetchSecurityEmailsApi(): Promise<SystemEmailRecord[]> {
  const res = await fetch("/api/account/security-emails", { credentials: "same-origin" });
  if (!res.ok) return [];
  const data = (await res.json()) as { emails?: SystemEmailRecord[] };
  return data.emails || [];
}

export async function toggleWishlistApi(
  productId: string
): Promise<{ wishlisted: boolean; wishlistIds: string[] }> {
  const res = await fetch("/api/account/wishlist/toggle", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productId }),
  });
  const data = (await res.json()) as { wishlisted?: boolean; wishlistIds?: string[]; error?: string };
  if (!res.ok) throw new Error(data.error || "欲しいものリストの更新に失敗しました。");
  return {
    wishlisted: Boolean(data.wishlisted),
    wishlistIds: data.wishlistIds || [],
  };
}

export async function recordBrowsingHistoryApi(productId: string): Promise<void> {
  await fetch("/api/account/history", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productId }),
  }).catch(() => {});
}

export async function deleteBrowsingHistoryItemApi(productId: string): Promise<void> {
  const res = await fetch(`/api/account/history/${encodeURIComponent(productId)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) throw new Error("閲覧履歴の削除に失敗しました。");
}

export async function clearBrowsingHistoryApi(): Promise<void> {
  await fetch("/api/account/history", {
    method: "DELETE",
    credentials: "same-origin",
  });
}

export async function fetchProducts(): Promise<Product[]> {
  const res = await fetch("/api/products");
  if (!res.ok) throw new Error("商品一覧の取得に失敗しました。");
  const data = (await res.json()) as { products: Product[] };
  return data.products;
}

export async function fetchRankings(): Promise<RankingsResponse> {
  const res = await fetch("/api/rankings");
  if (!res.ok) throw new Error("売上ランキングの取得に失敗しました。");
  return (await res.json()) as RankingsResponse;
}

export async function fetchProductDetail(productId: string): Promise<ProductDetailResponse> {
  const res = await fetch(`/api/products/${encodeURIComponent(productId)}`);
  if (!res.ok) throw new Error("商品詳細の取得に失敗しました。");
  return (await res.json()) as ProductDetailResponse;
}

export async function submitProductReview(
  productId: string,
  payload: {
    authorName: string;
    authorMeta: string;
    variantPurchased: string;
    rating: number;
    title: string;
    body: string;
    orderEmail?: string;
  }
): Promise<Review> {
  const res = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { review?: Review; error?: string };
  if (!res.ok || !data.review) {
    throw new Error(data.error || "レビューの投稿に失敗しました。");
  }
  return data.review;
}

export async function updateProductReviewApi(
  reviewId: number,
  payload: { rating: number; title: string; body: string }
): Promise<Review> {
  const res = await fetch(`/api/reviews/${reviewId}`, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { review?: Review; error?: string };
  if (!res.ok || !data.review) throw new Error(data.error || "レビューの更新に失敗しました。");
  return data.review;
}

export async function deleteProductReviewApi(reviewId: number): Promise<void> {
  const res = await fetch(`/api/reviews/${reviewId}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error || "レビューの削除に失敗しました。");
}

export async function toggleReviewHelpfulApi(reviewId: number): Promise<{ helpfulCount: number; voted: boolean }> {
  const res = await fetch(`/api/reviews/${reviewId}/helpful`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ toggle: true }),
  });
  const data = (await res.json()) as { helpfulCount?: number; voted?: boolean; error?: string };
  if (!res.ok || data.helpfulCount === undefined) {
    throw new Error(data.error || "操作に失敗しました。");
  }
  return { helpfulCount: data.helpfulCount, voted: data.voted !== false };
}

export async function markReviewHelpful(reviewId: number): Promise<number> {
  const out = await toggleReviewHelpfulApi(reviewId);
  return out.helpfulCount;
}

export async function validateCoupon(code: string, subtotal: number, email?: string): Promise<CouponResult> {
  const res = await fetch("/api/coupons/validate", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, subtotal, email }),
  });
  return (await res.json()) as CouponResult;
}

export async function checkFirstOrderEligibility(email?: string): Promise<boolean> {
  const qs = email?.trim() ? `?email=${encodeURIComponent(email.trim())}` : "";
  try {
    const res = await fetch(`/api/coupons/eligibility${qs}`, { credentials: "same-origin" });
    if (!res.ok) return true;
    const data = (await res.json()) as { firstCouponEligible?: boolean };
    return data.firstCouponEligible !== false;
  } catch {
    return true;
  }
}

export async function createOrder(payload: {
  idempotencyKey?: string;
  items: Array<{ productId: string; variantCode: string; variantLabel: string; quantity: number }>;
  customer: {
    name: string;
    kana: string;
    email: string;
    phone: string;
    postalCode: string;
    prefecture: string;
    addressLine1: string;
    addressLine2: string;
  };
  delivery: {
    date: string;
    time: string;
    giftWrapping: boolean;
    giftStyle?: string;
    giftMessage?: string;
  };
  couponCode?: string;
  pointsToUse?: number;
  saveProfile?: boolean;
  payment: {
    method: PaymentMethod;
    paymentToken?: string;
    cardNumber?: string;
    cardName?: string;
    cardExp?: string;
    cardCsc?: string;
    installments?: string;
    paypayPhone?: string;
    konbiniStore?: string;
  };
}): Promise<OrderRecord> {
  const res = await fetch("/api/orders", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(payload.idempotencyKey ? { "Idempotency-Key": payload.idempotencyKey } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { order?: OrderRecord; error?: string };
  if (!res.ok || !data.order) {
    throw new Error(data.error || "注文処理中にエラーが発生しました。");
  }
  return data.order;
}

export async function lookupOrders(params: {
  orderNumber?: string;
  rmaNumber?: string;
  idempotencyKey?: string;
  email?: string;
}): Promise<OrderRecord[]> {
  const qs = new URLSearchParams();
  if (params.orderNumber) qs.set("orderNumber", params.orderNumber);
  if (params.rmaNumber) qs.set("rmaNumber", params.rmaNumber);
  if (params.idempotencyKey) qs.set("idempotencyKey", params.idempotencyKey);
  if (params.email) qs.set("email", params.email);
  const res = await fetch(`/api/orders/lookup?${qs.toString()}`, { credentials: "same-origin" });
  const data = (await res.json()) as { orders?: OrderRecord[]; error?: string };
  if (!res.ok || !data.orders) {
    throw new Error(data.error || "該当するご注文が見つかりませんでした。");
  }
  return data.orders;
}

export async function cancelOrderApi(
  orderNumber: string,
  payload: { email?: string; reason?: string }
): Promise<{ order: OrderRecord; message: string }> {
  const res = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}/cancel`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { order?: OrderRecord; message?: string; error?: string };
  if (!res.ok || !data.order) {
    throw new Error(data.error || "キャンセル処理に失敗しました。");
  }
  return { order: data.order, message: data.message || "キャンセルを完了しました。" };
}

export async function submitReturnRequestApi(
  orderNumber: string,
  payload: {
    email?: string;
    requestType: "defect_exchange" | "defect_refund" | "customer_return" | "warranty_1yr";
    reasonCategory?: string;
    reasonDetail: string;
    items?: Array<{ productId: string; quantity: number }>;
  }
): Promise<{ rmaNumber: string; order: OrderRecord; message: string }> {
  const res = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}/returns`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    rmaNumber?: string;
    order?: OrderRecord;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.order || !data.rmaNumber) {
    throw new Error(data.error || "返品・保証申請の送信に失敗しました。");
  }
  return { rmaNumber: data.rmaNumber, order: data.order, message: data.message || "申請を受け付けました。" };
}

export async function submitInquiry(payload: {
  category: string;
  orderNumber?: string;
  name: string;
  email: string;
  phone?: string;
  message: string;
}): Promise<{ ticketNumber: string; createdAt: string; message: string }> {
  const res = await fetch("/api/inquiries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ticketNumber?: string;
    createdAt?: string;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.ticketNumber) {
    throw new Error(data.error || "送信に失敗しました。");
  }
  return {
    ticketNumber: data.ticketNumber,
    createdAt: data.createdAt || "",
    message: data.message || "",
  };
}

export async function subscribeNewsletter(
  email: string
): Promise<{ couponCode?: string; alreadySubscribed?: boolean; message: string }> {
  const res = await fetch("/api/newsletter", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json()) as {
    couponCode?: string;
    alreadySubscribed?: boolean;
    message?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "登録に失敗しました。");
  }
  return {
    couponCode: data.couponCode,
    alreadySubscribed: Boolean(data.alreadySubscribed),
    message: data.message || "",
  };
}

export async function unsubscribeNewsletterApi(email: string): Promise<{ message: string }> {
  const res = await fetch("/api/newsletter/unsubscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json()) as { message?: string; error?: string };
  if (!res.ok) throw new Error(data.error || "配信停止に失敗しました。");
  return { message: data.message || "配信停止を承りました。" };
}

export async function fetchMcpTokensApi(): Promise<McpTokenRecord[]> {
  const res = await fetch("/api/account/mcp-tokens", { credentials: "same-origin" });
  if (!res.ok) return [];
  const data = (await res.json()) as { tokens?: McpTokenRecord[] };
  return data.tokens || [];
}

export async function createMcpAccessTokenApi(
  label = "Personal MCP Client",
  scopes: "read" | "read,write" = "read"
): Promise<{ token: string; tokenId?: string; scopes: string[]; expiresAt: string; createdAt: string }> {
  const res = await fetch("/api/account/mcp-token", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label, scopes }),
  });
  if (!res.ok) throw await parseApiError(res, "MCPトークンの発行に失敗しました。");
  const data = (await res.json()) as {
    token?: string;
    tokenId?: string;
    scopes?: string[];
    expiresAt?: string;
    createdAt?: string;
  };
  if (!data.token) throw new Error("MCPトークンの発行に失敗しました。");
  return {
    token: data.token,
    tokenId: data.tokenId,
    scopes: data.scopes || scopes.split(","),
    expiresAt: data.expiresAt || "",
    createdAt: data.createdAt || "",
  };
}

export async function revokeMcpTokenByIdApi(tokenId: string): Promise<void> {
  const res = await fetch(`/api/account/mcp-token/${encodeURIComponent(tokenId)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) throw await parseApiError(res, "MCPトークンの失効に失敗しました。");
}

export async function revokeMcpAccessTokensApi(): Promise<void> {
  const res = await fetch("/api/account/mcp-token", {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) throw await parseApiError(res, "MCPトークンの失効に失敗しました。");
}

export async function fetchSafetyNotices(params?: {
  category?: string;
  q?: string;
}): Promise<{ notices: SafetyNotice[]; recallCount: number; reportCount: number }> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== "すべて") qs.set("category", params.category);
  if (params?.q?.trim()) qs.set("q", params.q.trim());
  const res = await fetch(`/api/compliance/safety?${qs.toString()}`);
  if (!res.ok) throw new Error("製品安全情報の取得に失敗しました。");
  return (await res.json()) as {
    notices: SafetyNotice[];
    recallCount: number;
    reportCount: number;
  };
}

export async function fetchSafetyNoticeDetailApi(noticeId: string): Promise<SafetyNotice> {
  const res = await fetch(`/api/compliance/safety/${encodeURIComponent(noticeId)}`);
  const data = (await res.json()) as { notice?: SafetyNotice; error?: string };
  if (!res.ok || !data.notice) throw new Error(data.error || "安全情報の取得に失敗しました。");
  return data.notice;
}

export async function submitSafetyReport(payload: {
  productName: string;
  orderNumber?: string;
  symptomType: string;
  reporterName: string;
  reporterEmail: string;
  reporterPhone?: string;
  details: string;
}): Promise<{ reportNumber: string; createdAt: string; message: string }> {
  const res = await fetch("/api/compliance/safety/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    reportNumber?: string;
    createdAt?: string;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.reportNumber) {
    throw new Error(data.error || "安全報告の送信に失敗しました。");
  }
  return {
    reportNumber: data.reportNumber,
    createdAt: data.createdAt || "",
    message: data.message || "",
  };
}

export async function fetchBoardPosts(params?: {
  category?: string;
  status?: string;
  q?: string;
  sort?: string;
}): Promise<BoardPost[]> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== "すべて") qs.set("category", params.category);
  if (params?.status && params.status !== "すべて") qs.set("status", params.status);
  if (params?.q?.trim()) qs.set("q", params.q.trim());
  if (params?.sort) qs.set("sort", params.sort);
  const res = await fetch(`/api/compliance/board?${qs.toString()}`);
  if (!res.ok) throw new Error("社外掲示板の取得に失敗しました。");
  const data = (await res.json()) as { posts: BoardPost[] };
  return data.posts || [];
}

export async function fetchBoardThread(postId: number): Promise<{
  post: BoardPost;
  replies: BoardReply[];
}> {
  const res = await fetch(`/api/compliance/board/${postId}`);
  const data = (await res.json()) as {
    post?: BoardPost;
    replies?: BoardReply[];
    error?: string;
  };
  if (!res.ok || !data.post) throw new Error(data.error || "投稿が見つかりません。");
  return { post: data.post, replies: data.replies || [] };
}

export async function createBoardPost(payload: {
  category: string;
  title: string;
  body: string;
  authorName: string;
  authorRole?: string;
  deleteKey?: string;
}): Promise<BoardPost> {
  const res = await fetch("/api/compliance/board", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { post?: BoardPost; error?: string };
  if (!res.ok || !data.post) throw new Error(data.error || "投稿に失敗しました。");
  return data.post;
}

export async function deleteBoardPostApi(postId: number, deleteKey?: string): Promise<void> {
  const res = await fetch(`/api/compliance/board/${postId}`, {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deleteKey: deleteKey || "" }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error || "投稿の削除に失敗しました。");
}

export async function replyBoardPost(
  postId: number,
  payload: { authorName: string; authorRole?: string; body: string }
): Promise<BoardReply> {
  const res = await fetch(`/api/compliance/board/${postId}/replies`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { reply?: BoardReply; error?: string };
  if (!res.ok || !data.reply) throw new Error(data.error || "返信の投稿に失敗しました。");
  return data.reply;
}

export async function upvoteBoardPost(postId: number): Promise<number> {
  const res = await fetch(`/api/compliance/board/${postId}/upvote`, { method: "POST" });
  const data = (await res.json()) as { upvotes?: number; error?: string };
  if (!res.ok || data.upvotes === undefined) throw new Error(data.error || "操作に失敗しました。");
  return data.upvotes;
}

export async function reportBoardPost(postId: number, reason = "不適切な内容・規約違反"): Promise<{ reported: boolean; message: string }> {
  const res = await fetch(`/api/compliance/board/${postId}/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  const data = (await res.json()) as { reported?: boolean; message?: string; error?: string };
  if (!res.ok) throw new Error(data.error || "通報に失敗しました。");
  return { reported: true, message: data.message || "事務局へ通報を受け付けました。" };
}

let cachedMcpSessionId: string | null = null;

export function clearMcpSessionCache(): void {
  cachedMcpSessionId = null;
}

async function ensureMcpSession(bearerToken?: string): Promise<string> {
  if (cachedMcpSessionId && !bearerToken) return cachedMcpSessionId;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (bearerToken?.trim()) headers["Authorization"] = `Bearer ${bearerToken.trim()}`;
  const initRes = await fetch("/mcp", {
    method: "POST",
    credentials: "same-origin",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "init-" + Date.now(),
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "mono-field-web-client", version: "2.5.0" },
      },
    }),
  });
  const sid = initRes.headers.get("Mcp-Session-Id");
  if (initRes.status === 401) {
    const errBody = (await initRes.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(
      errBody.error?.message ||
        "MCPエンドポイント（v2.5.0）は認証必須です。Googleアカウントでログインするか、マイページ発行の個人用Bearerトークンを入力してください。"
    );
  }
  if (!initRes.ok || !sid) {
    throw new Error("MCPセッションの初期化に失敗しました。");
  }
  if (!bearerToken) cachedMcpSessionId = sid;
  return sid;
}

export async function callMcpRpc(
  method: string,
  params?: Record<string, unknown>,
  bearerToken?: string
): Promise<unknown> {
  const sid = await ensureMcpSession(bearerToken);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Mcp-Session-Id": sid,
  };
  if (bearerToken?.trim()) headers["Authorization"] = `Bearer ${bearerToken.trim()}`;

  const res = await fetch("/mcp", {
    method: "POST",
    credentials: "same-origin",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  if (res.status === 404 || res.status === 400) {
    cachedMcpSessionId = null;
    const newSid = await ensureMcpSession(bearerToken);
    const retryHeaders = { ...headers, "Mcp-Session-Id": newSid };
    const retry = await fetch("/mcp", {
      method: "POST",
      credentials: "same-origin",
      headers: retryHeaders,
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    });
    return await retry.json();
  }
  return await res.json();
}
