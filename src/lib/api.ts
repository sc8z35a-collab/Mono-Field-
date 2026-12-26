import type {
  AccountOverview,
  AuthMeResponse,
  CouponResult,
  OrderRecord,
  PaymentMethod,
  Product,
  ProductDetailResponse,
  RankingsResponse,
  Review,
  SavedCheckoutProfile,
} from "../types";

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
    };
  }
  return (await res.json()) as AuthMeResponse;
}

export async function logoutAccount(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
}

export async function fetchAccountOverview(): Promise<AccountOverview> {
  const res = await fetch("/api/account/overview", { credentials: "same-origin" });
  const data = (await res.json()) as AccountOverview & { error?: string };
  if (!res.ok) throw new Error(data.error || "アカウント情報の取得に失敗しました。");
  return data;
}

export async function fetchSavedCheckoutApi(): Promise<SavedCheckoutProfile | null> {
  const res = await fetch("/api/account/saved-checkout", { credentials: "same-origin" });
  if (!res.ok) return null;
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
  const data = (await res.json()) as {
    savedCheckout?: SavedCheckoutProfile | null;
    message?: string;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || "保存に失敗しました。");
  return {
    savedCheckout: data.savedCheckout || null,
    message: data.message || "保存しました。",
  };
}

export async function deleteSavedCheckoutApi(): Promise<void> {
  const res = await fetch("/api/account/saved-checkout", {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) throw new Error("保存情報の削除に失敗しました。");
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
  }
): Promise<Review> {
  const res = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { review?: Review; error?: string };
  if (!res.ok || !data.review) {
    throw new Error(data.error || "レビューの投稿に失敗しました。");
  }
  return data.review;
}

export async function markReviewHelpful(reviewId: number): Promise<number> {
  const res = await fetch(`/api/reviews/${reviewId}/helpful`, { method: "POST" });
  const data = (await res.json()) as { helpfulCount?: number; error?: string };
  if (!res.ok || data.helpfulCount === undefined) {
    throw new Error(data.error || "操作に失敗しました。");
  }
  return data.helpfulCount;
}

export async function validateCoupon(
  code: string,
  subtotal: number,
  email?: string
): Promise<CouponResult> {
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
  };
  couponCode?: string;
  payment: {
    method: PaymentMethod;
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

export async function lookupOrders(params: { orderNumber?: string; email?: string }): Promise<OrderRecord[]> {
  const qs = new URLSearchParams();
  if (params.orderNumber) qs.set("orderNumber", params.orderNumber);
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

export async function subscribeNewsletter(email: string): Promise<{ couponCode: string; message: string }> {
  const res = await fetch("/api/newsletter", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json()) as { couponCode?: string; message?: string; error?: string };
  if (!res.ok || !data.couponCode) {
    throw new Error(data.error || "登録に失敗しました。");
  }
  return { couponCode: data.couponCode, message: data.message || "" };
}

export async function fetchSafetyNotices(params?: {
  category?: string;
  q?: string;
}): Promise<{ notices: import("../types").SafetyNotice[]; recallCount: number; reportCount: number }> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== "すべて") qs.set("category", params.category);
  if (params?.q?.trim()) qs.set("q", params.q.trim());
  const res = await fetch(`/api/compliance/safety?${qs.toString()}`);
  if (!res.ok) throw new Error("製品安全情報の取得に失敗しました。");
  return (await res.json()) as {
    notices: import("../types").SafetyNotice[];
    recallCount: number;
    reportCount: number;
  };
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
  q?: string;
  sort?: string;
}): Promise<import("../types").BoardPost[]> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== "すべて") qs.set("category", params.category);
  if (params?.q?.trim()) qs.set("q", params.q.trim());
  if (params?.sort) qs.set("sort", params.sort);
  const res = await fetch(`/api/compliance/board?${qs.toString()}`);
  if (!res.ok) throw new Error("社外掲示板の取得に失敗しました。");
  const data = (await res.json()) as { posts: import("../types").BoardPost[] };
  return data.posts || [];
}

export async function fetchBoardThread(postId: number): Promise<{
  post: import("../types").BoardPost;
  replies: import("../types").BoardReply[];
}> {
  const res = await fetch(`/api/compliance/board/${postId}`);
  const data = (await res.json()) as {
    post?: import("../types").BoardPost;
    replies?: import("../types").BoardReply[];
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
}): Promise<import("../types").BoardPost> {
  const res = await fetch("/api/compliance/board", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { post?: import("../types").BoardPost; error?: string };
  if (!res.ok || !data.post) throw new Error(data.error || "投稿に失敗しました。");
  return data.post;
}

export async function replyBoardPost(
  postId: number,
  payload: { authorName: string; authorRole?: string; body: string }
): Promise<import("../types").BoardReply> {
  const res = await fetch(`/api/compliance/board/${postId}/replies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { reply?: import("../types").BoardReply; error?: string };
  if (!res.ok || !data.reply) throw new Error(data.error || "返信の投稿に失敗しました。");
  return data.reply;
}

export async function upvoteBoardPost(postId: number): Promise<number> {
  const res = await fetch(`/api/compliance/board/${postId}/upvote`, { method: "POST" });
  const data = (await res.json()) as { upvotes?: number; error?: string };
  if (!res.ok || data.upvotes === undefined) throw new Error(data.error || "操作に失敗しました。");
  return data.upvotes;
}

export async function reportBoardPost(postId: number): Promise<{ reported: boolean; message: string }> {
  const res = await fetch(`/api/compliance/board/${postId}/report`, { method: "POST" });
  const data = (await res.json()) as { reported?: boolean; message?: string; error?: string };
  if (!res.ok) throw new Error(data.error || "通報に失敗しました。");
  return { reported: true, message: data.message || "事務局へ通報を受け付けました。" };
}

export async function callMcpRpc(method: string, params?: Record<string, unknown>): Promise<unknown> {
  const res = await fetch("/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  return await res.json();
}
