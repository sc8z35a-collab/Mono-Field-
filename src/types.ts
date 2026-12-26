export interface ProductVariant {
  code: string;
  label: string;
  hex: string;
  stock: number;
}

export interface ProductImage {
  url: string;
  label: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductFeature {
  title: string;
  detail: string;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  brand: string;
  name: string;
  englishName: string;
  category: string;
  price: number;
  releaseDate: string;
  stock: number;
  salesCount: number;
  imageUrl: string;
  images: ProductImage[];
  shortDescription: string;
  description: string;
  designNote: string;
  variants: ProductVariant[];
  specs: ProductSpec[];
  care: string[];
  features: ProductFeature[];
  included: string[];
  isFeatured: boolean;
  sortOrder: number;
  reviewCount: number;
  avgRating: number;
}

export interface Review {
  id: number;
  productId: string;
  authorName: string;
  authorMeta: string;
  variantPurchased: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  helpfulCount: number;
  createdAt: string;
}

export interface ProductDetailResponse {
  product: Product;
  distribution: Record<number, number>;
  reviews: Review[];
}

export interface RankingsResponse {
  overall: Product[];
  byCategory: Record<string, Product[]>;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  slug?: string;
  sku: string;
  name: string;
  imageUrl: string;
  price: number;
  variantCode: string;
  variantLabel: string;
  variantHex: string;
  quantity: number;
}

export type PaymentMethod = "credit_card" | "paypay" | "bank_transfer" | "konbini";

export interface SavedCheckoutProfile {
  customerName: string;
  customerKana: string;
  customerEmail: string;
  customerPhone: string;
  postalCode: string;
  prefecture: string;
  addressLine1: string;
  addressLine2: string;
  deliveryTime: string;
  paymentMethod: PaymentMethod;
  cardNumber: string;
  cardName: string;
  cardExp: string;
  cardCsc: string;
  cardInstallments: string;
  paypayPhone: string;
  konbiniStore: string;
  updatedAt: string;
}

export interface CouponResult {
  valid: boolean;
  code: string | null;
  label: string;
  discount: number;
  message: string;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  variantCode: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  imageUrl: string;
}

export type OrderEmailType =
  | "order_confirmation_invoice"
  | "returns_refunds_warranty"
  | "payment_confirmed"
  | "shipment_dispatched"
  | "order_cancelled"
  | "rma_status_update";

export interface OrderEmailRecord {
  id: number;
  orderNumber: string;
  emailType: OrderEmailType;
  fromAddress: string;
  toAddress: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  deliveryStatus: string;
  deliveryProvider: string;
  providerMessageId: string | null;
  createdAt: string;
}

export interface PaymentTransactionRecord {
  transactionId: string;
  txnType: string;
  gateway: string;
  amount: number;
  currency: string;
  status: string;
  maskedAccount: string | null;
  authCode: string | null;
  note: string | null;
  createdAt: string;
}

export interface ReturnRequestRecord {
  rmaNumber: string;
  orderNumber: string;
  requestType: "defect_exchange" | "defect_refund" | "customer_return" | "warranty_1yr" | string;
  requestTypeLabel: string;
  reasonCategory: string;
  reasonDetail: string;
  refundAmount: number;
  status: string;
  statusLabel: string;
  shippingCostBearer: "company" | "customer" | string;
  operatorNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderInquiryBrief {
  ticketNumber: string;
  category: string;
  message: string;
  status: string;
  createdAt: string;
}

export interface OrderRecord {
  orderNumber: string;
  status: string;
  statusLabel: string;
  paymentStatus?: string;
  paymentDueAt?: string | null;
  trackingNumber?: string | null;
  carrier?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  refundedAmount?: number;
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
  paymentMethod: PaymentMethod;
  paymentMethodLabel: string;
  paymentDetail: Record<string, string | number>;
  couponCode: string | null;
  subtotal: number;
  discount: number;
  shippingFee: number;
  giftFee: number;
  paymentFee: number;
  taxIncluded: number;
  total: number;
  pointsEarned: number;
  items: OrderItem[];
  emails?: OrderEmailRecord[];
  transactions?: PaymentTransactionRecord[];
  returnRequests?: ReturnRequestRecord[];
  inquiries?: OrderInquiryBrief[];
  createdAt: string;
  updatedAt?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  points: number;
  firstCouponUsed?: boolean;
  firstCouponEligible?: boolean;
}

export interface AuthMeResponse {
  authenticated: boolean;
  user: AuthUser | null;
  wishlistIds: string[];
  firstCouponEligible: boolean;
  googleConfigured: boolean;
  savedCheckout?: SavedCheckoutProfile | null;
}

export interface PointTransaction {
  id: number;
  orderNumber: string | null;
  pointsDelta: number;
  reason: string;
  createdAt: string;
}

export interface AccountOverview {
  user: AuthUser;
  orders: OrderRecord[];
  wishlist: Array<Product & { wishlistedAt: string }>;
  browsingHistory: Array<Product & { viewedAt: string }>;
  pointTransactions: PointTransaction[];
  savedCheckout: SavedCheckoutProfile | null;
}

export interface SafetyNotice {
  id: string;
  category: string;
  severity: "info" | "advisory" | "recall";
  title: string;
  targetProducts: string;
  summary: string;
  details: string;
  publishedAt: string;
  status: string;
}

export interface BoardPost {
  id: number;
  category: string;
  title: string;
  body: string;
  authorName: string;
  authorRole: string;
  isOfficial: boolean;
  isPinned: boolean;
  status: "open" | "answered" | "resolved";
  upvotes: number;
  reportCount: number;
  replyCount: number;
  createdAt: string;
}

export interface BoardReply {
  id: number;
  postId: number;
  authorName: string;
  authorRole: string;
  isOfficial: boolean;
  body: string;
  createdAt: string;
}
