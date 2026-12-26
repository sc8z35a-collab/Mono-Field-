import { FormEvent, useEffect, useMemo, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import {
  addSavedAddressApi,
  clearBrowsingHistoryApi,
  createMcpAccessTokenApi,
  deleteAccountApi,
  deleteBrowsingHistoryItemApi,
  deleteSavedAddressApi,
  deleteSavedCheckoutApi,
  exportAccountDataApi,
  fetchAccountOverview,
  fetchActiveSessionsApi,
  fetchMcpTokensApi,
  fetchPrivacyRequestsApi,
  fetchSavedCheckoutApi,
  fetchSecurityEmailsApi,
  isReauthRequiredError,
  revokeMcpAccessTokensApi,
  revokeMcpTokenByIdApi,
  revokeOtherSessionsApi,
  revokeSessionApi,
  saveCheckoutProfileApi,
  submitPrivacyRequestApi,
  tokenizePaymentCardApi,
  updateAccountPreferencesApi,
} from "../lib/api";
import { reauthenticateWithGoogleFirebase } from "../lib/firebaseAuth";
import {
  DELIVERY_TIME_SLOTS,
  JAPAN_PREFECTURES,
  KONBINI_STORES,
  checkClientPostalPrefectureMatch,
  detectClientCardBrand,
  formatCardExpiryDisplay,
  formatCardNumberDisplay,
  formatJapaneseDate,
  formatJapaneseDateTime,
  formatPostalCodeDisplay,
  formatYen,
  getClientCardMeta,
  getProductPath,
  isValidClientCardholder,
  isValidClientEmail,
  isValidClientLuhn,
  isValidClientMobilePhone,
  isValidClientPhone,
  validateClientCardExpiry,
} from "../lib/format";
import type {
  AccountOverview,
  ActiveSessionRecord,
  AuthUser,
  McpTokenRecord,
  OrderRecord,
  PaymentMethod,
  PrivacyRequestRecord,
  Product,
  ProductVariant,
  SavedCheckoutProfile,
  SystemEmailRecord,
} from "../types";
import { ReceiptView } from "../components/ReceiptView";
import { Stars } from "../components/Stars";

interface AccountPageProps {
  user: AuthUser | null;
  authBusy: boolean;
  authError: string;
  needsStandaloneAuth: boolean;
  onNavigate: (path: string) => void;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onLogoutAllDevices?: () => void;
  onRefreshAuth?: () => void;
  onSavedCheckoutChanged: (profile: SavedCheckoutProfile | null) => void;
  onToggleWishlist: (productId: string) => Promise<void>;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number, openCart?: boolean) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
}

type AccountTab = "wishlist" | "history" | "orders" | "saved" | "points" | "privacy" | "mcp";

const VALID_TABS: AccountTab[] = ["wishlist", "history", "orders", "saved", "points", "privacy", "mcp"];

function readInitialTab(): AccountTab {
  try {
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (raw && (VALID_TABS as string[]).includes(raw)) return raw as AccountTab;
  } catch {
    // ignore
  }
  return "wishlist";
}

function maskPhone(phone: string): string {
  if (!phone) return "未登録";
  if (phone.includes("*")) return phone;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return phone;
  return `${digits.slice(0, 3)}-****-${digits.slice(-4)}`;
}

function formatSavedCardLabel(p: SavedCheckoutProfile | null | undefined): string {
  if (!p) return "未登録";
  if (p.cardMasked) return p.cardMasked;
  if (p.cardLast4) return `${p.cardBrand ? `${p.cardBrand} ` : ""}•••• •••• •••• ${p.cardLast4}`;
  return "未登録";
}

export function AccountPage({
  user,
  authBusy,
  authError,
  needsStandaloneAuth,
  onNavigate,
  onGoogleLogin,
  onLogout,
  onLogoutAllDevices,
  onRefreshAuth,
  onSavedCheckoutChanged,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
}: AccountPageProps) {
  const [overview, setOverview] = useState<AccountOverview | null>(null);
  const [loading, setLoading] = useState(Boolean(user));
  const [tab, setTab] = useState<AccountTab>(readInitialTab);

  // Step-up re-authentication state
  const [reauthVerified, setReauthVerified] = useState(false);
  const [reauthExpiresAt, setReauthExpiresAt] = useState<string | null>(null);
  const [reauthBusy, setReauthBusy] = useState(false);

  // Wishlist filters & undo
  const [wlQuery, setWlQuery] = useState("");
  const [wlSort, setWlSort] = useState<"recent" | "price_asc" | "price_desc" | "rating">("recent");
  const [lastRemovedWl, setLastRemovedWl] = useState<{ id: string; name: string } | null>(null);

  // Browsing history filters
  const [histQuery, setHistQuery] = useState("");
  const [histSort, setHistSort] = useState<"recent" | "price_asc" | "price_desc">("recent");
  const [confirmClearHist, setConfirmClearHist] = useState(false);

  // Order filters
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<"all" | "awaiting" | "processing" | "shipped" | "cancelled">("all");

  // Saved checkout profile editor state (tokenized payment vault — raw PAN & CVV NEVER stored!)
  const [editProfileMode, setEditProfileMode] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerKana, setCustomerKana] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [prefecture, setPrefecture] = useState("東京都");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [deliveryTime, setDeliveryTime] = useState<string>(DELIVERY_TIME_SLOTS[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credit_card");
  // Temporary tokenization inputs (cleared immediately after vault token issued)
  const [cardNumber, setCardNumber] = useState("");
  const [cardCscTemp, setCardCscTemp] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardExp, setCardExp] = useState("");
  const [cardInstallments, setCardInstallments] = useState("一括払い");
  const [paypayPhone, setPaypayPhone] = useState("");
  const [konbiniStore, setKonbiniStore] = useState<string>(KONBINI_STORES[0]);
  const [profileDirty, setProfileDirty] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  // Multiple address book add form
  const [addAddrOpen, setAddAddrOpen] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState("勤務先");
  const [newAddrName, setNewAddrName] = useState("");
  const [newAddrKana, setNewAddrKana] = useState("");
  const [newAddrPhone, setNewAddrPhone] = useState("");
  const [newAddrPostal, setNewAddrPostal] = useState("");
  const [newAddrPref, setNewAddrPref] = useState("東京都");
  const [newAddrLine1, setNewAddrLine1] = useState("");
  const [newAddrLine2, setNewAddrLine2] = useState("");
  const [newAddrDefault, setNewAddrDefault] = useState(false);
  const [addingAddr, setAddingAddr] = useState(false);

  // Privacy, Multi-Device Sessions, DSR & Security Inbox state
  const [prefEmailNotif, setPrefEmailNotif] = useState(true);
  const [prefBrowsingHist, setPrefBrowsingHist] = useState(true);
  const [prefBusy, setPrefBusy] = useState(false);
  const [prefMsg, setPrefMsg] = useState("");
  const [prefErr, setPrefErr] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [withdrawCheck, setWithdrawCheck] = useState(false);
  const [withdrawConfirmWord, setWithdrawConfirmWord] = useState("");
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawErr, setWithdrawErr] = useState("");

  const [activeSessions, setActiveSessions] = useState<ActiveSessionRecord[]>([]);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequestRecord[]>([]);
  const [securityEmails, setSecurityEmails] = useState<SystemEmailRecord[]>([]);
  const [dsrType, setDsrType] = useState<"disclosure" | "correction" | "deletion" | "suspension" | "password_auth_help">("disclosure");
  const [dsrOrderNo, setDsrOrderNo] = useState("");
  const [dsrDetails, setDsrDetails] = useState("");
  const [dsrBusy, setDsrBusy] = useState(false);

  // Personal MCP Bearer token state (with read / read,write scope separation)
  const [mcpTokenLabel, setMcpTokenLabel] = useState("Muse / MCP Client");
  const [mcpTokenScope, setMcpTokenScope] = useState<"read" | "read,write">("read");
  const [mcpTokensList, setMcpTokensList] = useState<McpTokenRecord[]>([]);
  const [issuedMcpToken, setIssuedMcpToken] = useState("");
  const [mcpTokenMsg, setMcpTokenMsg] = useState("");
  const [mcpTokenErr, setMcpTokenErr] = useState("");
  const [mcpTokenBusy, setMcpTokenBusy] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  const selectTab = (nextTab: AccountTab) => {
    setTab(nextTab);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nextTab);
      window.history.replaceState({}, "", `${url.pathname}?${url.searchParams.toString()}`);
    } catch {
      // ignore
    }
  };

  const populateForm = (p: SavedCheckoutProfile | null, fallbackUser: AuthUser) => {
    if (p && p.locked !== false) {
      // Keep editor empty while locked so masked values are never mistakenly submitted
      setCustomerName("");
      setCustomerKana("");
      setCustomerEmail(fallbackUser.email || "");
      setCustomerPhone("");
      setPostalCode("");
      setPrefecture(p.prefecture || "東京都");
      setAddressLine1("");
      setAddressLine2("");
      setDeliveryTime(p.deliveryTime || DELIVERY_TIME_SLOTS[0]);
      setPaymentMethod(p.paymentMethod || "credit_card");
      setCardNumber("");
      setCardCscTemp("");
      setCardName("");
      setCardExp(p.cardExp || "");
      setCardInstallments(p.cardInstallments || "一括払い");
      setPaypayPhone("");
      setKonbiniStore(p.konbiniStore || KONBINI_STORES[0]);
      setProfileDirty(false);
      return;
    }
    setCustomerName(p?.customerName || fallbackUser.name || "");
    setCustomerKana(p?.customerKana || "");
    setCustomerEmail(p?.customerEmail || fallbackUser.email || "");
    setCustomerPhone(p?.customerPhone || "");
    setPostalCode(p?.postalCode || "");
    setPrefecture(p?.prefecture || "東京都");
    setAddressLine1(p?.addressLine1 || "");
    setAddressLine2(p?.addressLine2 || "");
    setDeliveryTime(p?.deliveryTime || DELIVERY_TIME_SLOTS[0]);
    setPaymentMethod(p?.paymentMethod || "credit_card");
    setCardNumber("");
    setCardCscTemp("");
    setCardName(p?.cardName || "");
    setCardExp(p?.cardExp || "");
    setCardInstallments(p?.cardInstallments || "一括払い");
    setPaypayPhone(p?.paypayPhone || "");
    setKonbiniStore(p?.konbiniStore || KONBINI_STORES[0]);
    setProfileDirty(false);
  };

  const loadSecurityPanels = async () => {
    if (!user) return;
    const [sess, dsrs, secMails, tokens] = await Promise.all([
      fetchActiveSessionsApi().catch(() => []),
      fetchPrivacyRequestsApi().catch(() => []),
      fetchSecurityEmailsApi().catch(() => []),
      fetchMcpTokensApi().catch(() => []),
    ]);
    setActiveSessions(sess);
    setPrivacyRequests(dsrs);
    setSecurityEmails(secMails);
    setMcpTokensList(tokens);
  };

  const loadOverview = async () => {
    if (!user) {
      setOverview(null);
      setReauthVerified(false);
      setReauthExpiresAt(null);
      setActiveSessions([]);
      setPrivacyRequests([]);
      setSecurityEmails([]);
      setMcpTokensList([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchAccountOverview();
      setOverview(data);
      setReauthVerified(Boolean(data.session?.reauthVerified));
      setReauthExpiresAt(data.session?.reauthExpiresAt || null);
      populateForm(data.savedCheckout, user);
      setPrefEmailNotif(data.user.preferences?.emailNotifications !== false);
      setPrefBrowsingHist(data.user.preferences?.browsingHistoryEnabled !== false);
      onSavedCheckoutChanged(data.savedCheckout);
      await loadSecurityPanels();
    } catch {
      // handled silently
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [user]);

  const ensureStepUpReauth = async (): Promise<boolean> => {
    if (reauthVerified) return true;
    setReauthBusy(true);
    try {
      const res = await reauthenticateWithGoogleFirebase();
      if (!res.ok) {
        setSaveError(res.error || "Google再認証に失敗しました。");
        setPrefErr(res.error || "Google再認証に失敗しました。");
        return false;
      }
      setReauthVerified(true);
      setReauthExpiresAt(res.reauthExpiresAt || null);
      await loadOverview();
      return true;
    } finally {
      setReauthBusy(false);
    }
  };

  const handleUnlockAndEditProfile = async () => {
    setSaveError("");
    setSaveMessage("");
    const ok = await ensureStepUpReauth();
    if (!ok || !user) return;
    try {
      const revealed = await fetchSavedCheckoutApi(true);
      populateForm(revealed, user);
      onSavedCheckoutChanged(revealed);
      setEditProfileMode(true);
      setSaveMessage("Google再認証を確認しました（10分間有効）。保存済みの個人・決済設定を確認・編集できます。");
    } catch (err) {
      if (isReauthRequiredError(err)) {
        setReauthVerified(false);
        setSaveError(err.message);
      } else {
        setSaveError(err instanceof Error ? err.message : "保存情報の読み込みに失敗しました。");
      }
    }
  };

  const handleRemoveWishlist = async (p: Product) => {
    await onToggleWishlist(p.id);
    setLastRemovedWl({ id: p.id, name: p.name });
    loadOverview();
  };

  const handleUndoWishlist = async () => {
    if (!lastRemovedWl) return;
    await onToggleWishlist(lastRemovedWl.id);
    setLastRemovedWl(null);
    loadOverview();
  };

  const handleBulkAddWishlist = () => {
    if (!overview) return;
    const inStock = filteredWishlist.filter((p) => p.stock > 0);
    inStock.forEach((p) => {
      const defVar = p.variants[0];
      if (defVar) onAddToCart(p, defVar, 1, false);
    });
  };

  const handleDeleteHistoryItem = async (productId: string) => {
    try {
      await deleteBrowsingHistoryItemApi(productId);
      setOverview((prev) =>
        prev ? { ...prev, browsingHistory: prev.browsingHistory.filter((h) => h.id !== productId) } : prev
      );
    } catch {
      // ignore
    }
  };

  const handleClearHistory = async () => {
    await clearBrowsingHistoryApi();
    setConfirmClearHist(false);
    loadOverview();
  };

  const handleReorder = (order: OrderRecord) => {
    for (const item of order.items) {
      const stubProduct: Product = {
        id: item.productId,
        slug: item.productId,
        sku: item.sku,
        brand: "",
        name: item.name,
        englishName: "",
        category: "",
        price: item.unitPrice,
        releaseDate: "",
        stock: 99,
        salesCount: 0,
        imageUrl: item.imageUrl,
        images: [{ url: item.imageUrl, label: item.name }],
        shortDescription: "",
        description: "",
        designNote: "",
        variants: [{ code: item.variantCode, label: item.variantLabel, hex: "#131921", stock: 99, price: item.unitPrice }],
        specs: [],
        care: [],
        features: [],
        included: [],
        isFeatured: false,
        sortOrder: 0,
        reviewCount: 0,
        avgRating: 0,
      };
      onAddToCart(stubProduct, stubProduct.variants[0], Math.min(5, item.quantity), false);
    }
  };

  const handleSaveCheckoutProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaveMessage("");
    setSaveError("");

    if (customerEmail.trim() && !isValidClientEmail(customerEmail.trim())) {
      setSaveError("連絡用メールアドレスの形式が正しくありません。");
      return;
    }
    if (customerPhone.trim() && !isValidClientPhone(customerPhone.trim())) {
      setSaveError("電話番号は国内の10〜11桁の半角数字（ハイフン可）で入力してください。");
      return;
    }
    if (postalCode.trim()) {
      const pDigits = postalCode.replace(/\D/g, "");
      if (pDigits.length !== 7) {
        setSaveError("郵便番号は7桁（例：150-0002）で入力してください。");
        return;
      }
      const match = checkClientPostalPrefectureMatch(postalCode, prefecture);
      if (!match.matched) {
        setSaveError(`郵便番号と都道府県（${prefecture}）が一致しません（該当候補：${match.expected?.join("・")}）。`);
        return;
      }
    }
    const registeringNewCard = paymentMethod === "credit_card" && cardNumber.trim().length > 0;
    if (registeringNewCard) {
      const digits = cardNumber.replace(/\D/g, "");
      const meta = getClientCardMeta(digits);
      if (!meta.expectedLengths.includes(digits.length) || !isValidClientLuhn(digits)) {
        setSaveError("クレジットカード番号の桁数またはチェックディジットが正しくありません。");
        return;
      }
      if (!isValidClientCardholder(cardName)) {
        setSaveError("カード名義人は半角英字または全角カタカナで入力してください。");
        return;
      }
      const expErr = validateClientCardExpiry(cardExp);
      if (expErr) {
        setSaveError(expErr);
        return;
      }
      if (!new RegExp(`^\\d{${meta.cscLength}}$`).test(cardCscTemp.trim())) {
        setSaveError(`新しいカードのトークン発行確認にはセキュリティコード（${meta.cscLength}桁・非保存）の入力が必要です。`);
        return;
      }
    }
    if (paymentMethod === "paypay" && paypayPhone.trim() && !isValidClientMobilePhone(paypayPhone)) {
      setSaveError("PayPay登録携帯電話番号は070/080/090から始まる11桁で入力してください。");
      return;
    }

    setSavingProfile(true);
    try {
      let vaultedPaymentToken: string | undefined;
      if (registeringNewCard) {
        const tok = await tokenizePaymentCardApi({
          cardNumber,
          cardName,
          cardExp,
          cardCsc: cardCscTemp,
          vault: true,
        });
        vaultedPaymentToken = tok.paymentToken;
      }

      const res = await saveCheckoutProfileApi({
        customerName,
        customerKana,
        customerEmail,
        customerPhone,
        postalCode: postalCode ? formatPostalCodeDisplay(postalCode) : "",
        prefecture,
        addressLine1,
        addressLine2,
        deliveryTime,
        paymentMethod,
        paymentToken: vaultedPaymentToken,
        cardName,
        cardExp,
        cardInstallments,
        paypayPhone,
        konbiniStore,
      });
      setCardNumber("");
      setCardCscTemp("");
      setSaveMessage(res.message);
      setProfileDirty(false);
      setEditProfileMode(false);
      onSavedCheckoutChanged(res.savedCheckout);
      setOverview((prev) => (prev ? { ...prev, savedCheckout: res.savedCheckout } : prev));
    } catch (err) {
      if (isReauthRequiredError(err)) {
        setReauthVerified(false);
        setSaveError("再認証の有効期限（10分）が切れました。再度Google再認証を行ってください。");
      } else {
        setSaveError(err instanceof Error ? err.message : "保存に失敗しました。");
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleScopedDeleteSavedProfile = async (scope: "address" | "payment" | "all") => {
    const labelMap = {
      address: "保存済みのお届け先住所情報",
      payment: "保存済みのお支払い・決済トークン情報",
      all: "保存済みのお届け先およびお支払い情報すべて",
    };
    if (!window.confirm(`${labelMap[scope]}をサーバーから削除しますか？`)) return;
    setSaveMessage("");
    setSaveError("");
    const ok = await ensureStepUpReauth();
    if (!ok) return;
    try {
      await deleteSavedCheckoutApi(scope);
      await loadOverview();
      setSaveMessage(`${labelMap[scope]}をサーバーから削除しました。`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "削除に失敗しました。");
    }
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError("");
    if (!newAddrName.trim() || !newAddrPostal.trim() || !newAddrLine1.trim()) {
      setSaveError("お届け先氏名・郵便番号・市区町村番地は必須です。");
      return;
    }
    const match = checkClientPostalPrefectureMatch(newAddrPostal, newAddrPref);
    if (!match.matched) {
      setSaveError(`追加住所の郵便番号と都道府県（${newAddrPref}）が一致しません。`);
      return;
    }
    if (newAddrPhone.trim() && !isValidClientPhone(newAddrPhone)) {
      setSaveError("追加住所の電話番号形式が正しくありません。");
      return;
    }
    const ok = await ensureStepUpReauth();
    if (!ok) return;
    setAddingAddr(true);
    try {
      const res = await addSavedAddressApi({
        label: newAddrLabel.trim() || "自宅",
        customerName: newAddrName.trim(),
        customerKana: newAddrKana.trim(),
        customerPhone: newAddrPhone.trim(),
        postalCode: formatPostalCodeDisplay(newAddrPostal),
        prefecture: newAddrPref,
        addressLine1: newAddrLine1.trim(),
        addressLine2: newAddrLine2.trim(),
        isDefault: newAddrDefault,
      });
      setSaveMessage(res.message);
      setAddAddrOpen(false);
      setNewAddrName("");
      setNewAddrKana("");
      setNewAddrPhone("");
      setNewAddrPostal("");
      setNewAddrLine1("");
      setNewAddrLine2("");
      setNewAddrDefault(false);
      loadOverview();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "住所の追加に失敗しました。");
    } finally {
      setAddingAddr(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (!window.confirm("この登録住所を削除しますか？")) return;
    const ok = await ensureStepUpReauth();
    if (!ok) return;
    try {
      await deleteSavedAddressApi(id);
      setOverview((prev) =>
        prev ? { ...prev, addresses: (prev.addresses || []).filter((a) => a.id !== id) } : prev
      );
      setSaveMessage("お届け先住所を削除しました。");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "住所の削除に失敗しました。");
    }
  };

  const handleSavePreferences = async (nextEmail: boolean, nextHist: boolean) => {
    setPrefBusy(true);
    setPrefMsg("");
    setPrefErr("");
    try {
      const res = await updateAccountPreferencesApi({
        emailNotifications: nextEmail,
        browsingHistoryEnabled: nextHist,
      });
      setPrefEmailNotif(res.emailNotifications);
      setPrefBrowsingHist(res.browsingHistoryEnabled);
      setPrefMsg(res.message);
      onRefreshAuth?.();
    } catch (err) {
      setPrefErr(err instanceof Error ? err.message : "設定の保存に失敗しました。");
    } finally {
      setPrefBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setSessionBusy(true);
    setPrefMsg("");
    setPrefErr("");
    try {
      await revokeSessionApi(sessionId);
      setActiveSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setPrefMsg("指定した端末のセッションを失効しました。");
    } catch (err) {
      setPrefErr(err instanceof Error ? err.message : "セッション失効に失敗しました。");
    } finally {
      setSessionBusy(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (!window.confirm("現在の端末以外のすべてのログインセッションをログアウトしますか？")) return;
    setSessionBusy(true);
    setPrefMsg("");
    setPrefErr("");
    try {
      const res = await revokeOtherSessionsApi();
      setPrefMsg(res.message);
      await loadSecurityPanels();
    } catch (err) {
      setPrefErr(err instanceof Error ? err.message : "他端末ログアウトに失敗しました。");
    } finally {
      setSessionBusy(false);
    }
  };

  const handleSubmitDsr = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPrefMsg("");
    setPrefErr("");
    if (dsrDetails.trim().length < 10) {
      setPrefErr("ご請求内容は10文字以上で具体的にご記入ください。");
      return;
    }
    setDsrBusy(true);
    try {
      const res = await submitPrivacyRequestApi({
        requestType: dsrType,
        requesterName: user.name,
        requesterEmail: user.email,
        orderNumber: dsrOrderNo.trim() || undefined,
        details: dsrDetails.trim(),
      });
      setDsrOrderNo("");
      setDsrDetails("");
      setPrefMsg(`${res.message}（受付番号：${res.requestNumber}）`);
      await loadSecurityPanels();
    } catch (err) {
      setPrefErr(err instanceof Error ? err.message : "開示・削除請求の送信に失敗しました。");
    } finally {
      setDsrBusy(false);
    }
  };

  const handleExportData = async () => {
    setPrefMsg("");
    setPrefErr("");
    const ok = await ensureStepUpReauth();
    if (!ok) return;
    setExportBusy(true);
    try {
      const data = await exportAccountDataApi();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mono-field-account-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setPrefMsg("Google再認証を確認し、保有データのJSONエクスポートをダウンロードしました。");
    } catch (err) {
      setPrefErr(err instanceof Error ? err.message : "エクスポートに失敗しました。");
    } finally {
      setExportBusy(false);
    }
  };

  const handleWithdrawAccount = async (e: FormEvent) => {
    e.preventDefault();
    setWithdrawErr("");
    if (!withdrawCheck || withdrawConfirmWord.trim() !== "退会する") {
      setWithdrawErr("確認チェックを入れ、確認欄に「退会する」と入力してください。");
      return;
    }
    const ok = await ensureStepUpReauth();
    if (!ok) {
      setWithdrawErr("退会・Google連携解除の実行にはGoogleアカウント再認証が必要です。");
      return;
    }
    setWithdrawBusy(true);
    try {
      await deleteAccountApi();
      onLogout();
    } catch (err) {
      setWithdrawErr(err instanceof Error ? err.message : "退会手続きに失敗しました。");
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleIssueMcpToken = async (e: FormEvent) => {
    e.preventDefault();
    setMcpTokenMsg("");
    setMcpTokenErr("");
    if (mcpTokenScope === "read,write") {
      const ok = await ensureStepUpReauth();
      if (!ok) {
        setMcpTokenErr("書き込み権限（read,write）付きMCPトークンの発行にはGoogle再認証が必要です。");
        return;
      }
    }
    setMcpTokenBusy(true);
    try {
      const res = await createMcpAccessTokenApi(mcpTokenLabel.trim() || "MCP Client", mcpTokenScope);
      setIssuedMcpToken(res.token);
      setMcpTokenMsg(
        `個人用 MCP Bearer トークン（権限：${res.scopes.join(", ")} ／ 有効期限：${formatJapaneseDate(res.expiresAt)}）を発行しました。この画面を閉じると再表示できないため必ず控えてください。`
      );
      await loadSecurityPanels();
    } catch (err) {
      if (isReauthRequiredError(err)) {
        setReauthVerified(false);
        setMcpTokenErr(err.message);
      } else {
        setMcpTokenErr(err instanceof Error ? err.message : "トークンの発行に失敗しました。");
      }
    } finally {
      setMcpTokenBusy(false);
    }
  };

  const handleRevokeSingleMcpToken = async (tokenId: string) => {
    if (!window.confirm("このMCPトークンを直ちに失効しますか？")) return;
    setMcpTokenBusy(true);
    setMcpTokenErr("");
    try {
      await revokeMcpTokenByIdApi(tokenId);
      setMcpTokenMsg("選択したMCPトークンを失効しました。");
      await loadSecurityPanels();
    } catch (err) {
      setMcpTokenErr(err instanceof Error ? err.message : "トークン失効に失敗しました。");
    } finally {
      setMcpTokenBusy(false);
    }
  };

  const handleRevokeMcpTokens = async () => {
    if (!window.confirm("発行済みの個人用 MCP Bearer トークンをすべて失効しますか？")) return;
    setMcpTokenBusy(true);
    setMcpTokenMsg("");
    setMcpTokenErr("");
    try {
      await revokeMcpAccessTokensApi();
      setIssuedMcpToken("");
      setMcpTokenMsg("発行済みの個人用 MCP トークンをすべて失効しました。");
      await loadSecurityPanels();
    } catch (err) {
      setMcpTokenErr(err instanceof Error ? err.message : "失効処理に失敗しました。");
    } finally {
      setMcpTokenBusy(false);
    }
  };

  // Filtered & sorted collections
  const filteredWishlist = useMemo(() => {
    const list = overview?.wishlist || [];
    const q = wlQuery.trim().toLowerCase();
    const filtered = q
      ? list.filter((p) => `${p.name} ${p.brand} ${p.sku} ${p.category}`.toLowerCase().includes(q))
      : [...list];
    if (wlSort === "price_asc") filtered.sort((a, b) => a.price - b.price);
    else if (wlSort === "price_desc") filtered.sort((a, b) => b.price - a.price);
    else if (wlSort === "rating") filtered.sort((a, b) => b.avgRating - a.avgRating);
    return filtered;
  }, [overview, wlQuery, wlSort]);

  const groupedHistory = useMemo(() => {
    const list = overview?.browsingHistory || [];
    const q = histQuery.trim().toLowerCase();
    const filtered = q
      ? list.filter((p) => `${p.name} ${p.brand} ${p.sku} ${p.category}`.toLowerCase().includes(q))
      : [...list];
    if (histSort === "price_asc") filtered.sort((a, b) => a.price - b.price);
    else if (histSort === "price_desc") filtered.sort((a, b) => b.price - a.price);

    const groups: Array<{ dateLabel: string; items: typeof filtered }> = [];
    for (const item of filtered) {
      const label = formatJapaneseDate(item.viewedAt) || "日付不明";
      const existing = groups.find((g) => g.dateLabel === label);
      if (existing) existing.items.push(item);
      else groups.push({ dateLabel: label, items: [item] });
    }
    return groups;
  }, [overview, histQuery, histSort]);

  const filteredOrders = useMemo(() => {
    const list = overview?.orders || [];
    const q = orderQuery.trim().toLowerCase();
    return list.filter((o) => {
      if (orderStatusFilter === "awaiting" && !o.status.startsWith("awaiting_")) return false;
      if (orderStatusFilter === "processing" && !["paid", "preparing"].includes(o.status)) return false;
      if (orderStatusFilter === "shipped" && !["shipped", "delivered"].includes(o.status)) return false;
      if (orderStatusFilter === "cancelled" && o.status !== "cancelled") return false;
      if (!q) return true;
      const hay = `${o.orderNumber} ${o.statusLabel} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [overview, orderQuery, orderStatusFilter]);

  // Point summary + running balance
  const pendingPoints = useMemo(() => {
    return (overview?.orders || [])
      .filter((o) => o.pointsStatus === "pending_payment")
      .reduce((sum, o) => sum + (o.pointsEarned || 0), 0);
  }, [overview]);

  const pointsWithBalance = useMemo(() => {
    const txs = overview?.pointTransactions || [];
    // txs are DESC; compute running balance chronologically (ASC) then return DESC
    const asc = [...txs].reverse();
    let bal = 0;
    const mapped = asc.map((tx) => {
      bal += tx.pointsDelta;
      return { ...tx, runningBalance: bal };
    });
    return mapped.reverse();
  }, [overview]);

  const pointExpiryLabel = useMemo(() => {
    const latestEarn = (overview?.pointTransactions || []).find((t) => t.pointsDelta > 0);
    if (!latestEarn) return "ポイント付与がありません（最終付与日より1年間有効）";
    const ts = Date.parse(latestEarn.createdAt);
    if (!Number.isFinite(ts)) return "最終付与日より1年間";
    const exp = new Date(ts + 365 * 86400 * 1000);
    return `${formatJapaneseDate(exp.toISOString())} まで（最終付与日から1年間）`;
  }, [overview]);

  const handleDownloadPointsCsv = () => {
    if (!pointsWithBalance.length) return;
    const header = ["日時", "内容", "ご注文番号", "増減ポイント", "残高推移"];
    const rows = pointsWithBalance.map((t) => [
      formatJapaneseDateTime(t.createdAt),
      `"${t.reason.replace(/"/g, '""')}"`,
      t.orderNumber || "",
      String(t.pointsDelta),
      String(t.runningBalance),
    ]);
    const csv = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mono-field-points-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const standaloneUrl =
    typeof window !== "undefined" ? window.location.href : "https://mono-field.pages.dev/account";
  const savedCardDigits = cardNumber.replace(/\D/g, "");
  const savedCardMeta = getClientCardMeta(cardNumber);
  const hasSavedProfile = Boolean(overview?.savedCheckout?.customerName || overview?.savedCheckout?.postalCode || overview?.savedCheckout?.hasPaymentToken);

  return (
    <div className="container" style={{ paddingBottom: "4.5rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <a
          href="/"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            onNavigate("/");
          }}
        >
          オンラインストア
        </a>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 600 }}>
          マイページ（Googleアカウント連携）
        </span>
      </nav>

      {authError && !user && (
        <div className="alert-box error" style={{ marginBottom: "1.5rem" }} role="alert">
          <div>{authError}</div>
          {needsStandaloneAuth && (
            <div style={{ marginTop: "0.75rem" }}>
              <a href={standaloneUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                新しいブラウザタブで開いてログインする
              </a>
            </div>
          )}
        </div>
      )}

      {!user ? (
        <div className="checkout-card" style={{ maxWidth: "660px", margin: "1.5rem auto", padding: "2.25rem" }}>
          <div className="eyebrow">GOOGLE ACCOUNT LINK</div>
          <h1 className="section-title" style={{ marginTop: "0.3rem", marginBottom: "0.75rem" }}>
            Googleアカウントでログイン
          </h1>
          <p style={{ margin: "0 0 1.25rem", fontSize: "14px", color: "var(--ink-secondary)", lineHeight: 1.85 }}>
            Mono FIELDでは、ログインなし（ゲスト購入）でもすべてのお買い物をご利用いただけます。Googleアカウントでログインいただくと、以下の機能を複数端末で安全に連携できます。
          </p>

          <ul style={{ margin: "0 0 1.25rem", paddingLeft: "1.25rem", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.9 }}>
            <li>
              <strong>お届け先・決済情報の任意保存</strong>：ご希望に応じて住所・決済方法を登録し、次回チェックアウトをスムーズ化（セキュリティコードCVVは一切保存しません）
            </li>
            <li>
              <strong>欲しいものリスト（♥）・閲覧履歴</strong>：気になる商品の比較や閲覧履歴の自動保存・個別削除
            </li>
            <li>
              <strong>購入履歴・適格領収書（インボイス）</strong>：ご注文履歴・発送追跡・キャンセル・返品（RMA）・領収書を一元管理
            </li>
            <li>
              <strong>Mono FIELDポイント</strong>：割引後商品代金50円につき1pt付与、100pt以上1pt＝1円で利用可能
            </li>
            <li>
              <strong>データ管理・いつでも退会可能</strong>：JSONエクスポート、通知/履歴記録のON/OFF、退会・連携解除をマイページから即時実行可能
            </li>
          </ul>

          <div
            style={{
              marginBottom: "1.25rem",
              padding: "0.75rem 0.9rem",
              background: "var(--bg-stone)",
              border: "1px solid var(--border-hairline)",
              fontSize: "12px",
              color: "var(--ink-secondary)",
              lineHeight: 1.7,
            }}
          >
            <strong>Google OAuth取得情報の範囲について：</strong>
            Google認証で当社が取得するのは「お名前・メールアドレス・プロフィール画像・Googleアカウント識別子」のみです。Googleパスワードやメール本文・Googleドライブ等の権限は一切要求しません。ログインにより{" "}
            <a
              href="/legal/terms"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--ec-link)", textDecoration: "underline" }}
            >
              ご利用規約
            </a>{" "}
            および{" "}
            <a
              href="/legal/privacy"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--ec-link)", textDecoration: "underline" }}
            >
              プライバシーポリシー
            </a>{" "}
            に同意いただいたものとみなします。
          </div>

          <button
            type="button"
            id="account-google-signin-btn"
            className="btn btn-primary btn-block"
            disabled={authBusy}
            onClick={onGoogleLogin}
            style={{ gap: "0.65rem" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#fff" d="M21.35 11.1H12v2.92h5.35c-.23 1.24-.93 2.29-1.98 3v2.49h3.2c1.88-1.73 2.96-4.28 2.96-7.32 0-.69-.06-1.35-.18-2.09z" />
              <path fill="#fff" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.2-2.49c-.89.6-2.03.95-3.42.95-2.63 0-4.86-1.78-5.65-4.17H3.04v2.57A10 10 0 0 0 12 22z" />
              <path fill="#fff" d="M6.35 13.86A5.99 5.99 0 0 1 6.03 12c0-.65.11-1.28.32-1.86V7.57H3.04A10 10 0 0 0 2 12c0 1.61.39 3.14 1.04 4.43l3.31-2.57z" />
              <path fill="#fff" d="M12 5.97c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.97 14.7 2 12 2a10 10 0 0 0-8.96 5.57l3.31 2.57C7.14 7.75 9.37 5.97 12 5.97z" />
            </svg>
            {authBusy ? "Google認証画面を開いています..." : "Googleアカウントでログインする"}
          </button>

          <div
            style={{
              marginTop: "1.5rem",
              paddingTop: "1.1rem",
              borderTop: "1px solid var(--border-hairline)",
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "0.5rem",
            }}
          >
            <a
              href="/"
              className="btn btn-secondary btn-sm"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                onNavigate("/");
              }}
            >
              ログインせずにストアを見る
            </a>
            <a
              href="/orders"
              className="btn btn-ghost btn-sm"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                onNavigate("/orders");
              }}
            >
              ご注文番号で照会する（ゲスト）
            </a>
          </div>
        </div>
      ) : (
        <div>
          {/* Authenticated Account Profile Hero */}
          <div className="account-hero">
            <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              {user.picture ? (
                <img
                  src={user.picture}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  style={{ width: "56px", height: "56px", borderRadius: "50%", border: "1px solid var(--border-hairline)" }}
                />
              ) : (
                <div className="account-avatar-fallback" style={{ width: "56px", height: "56px", fontSize: "20px" }}>
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <div className="eyebrow">GOOGLE ACCOUNT CONNECTED</div>
                <h1 style={{ margin: "0.15rem 0 0.1rem", fontSize: "20px", fontWeight: 700 }}>{user.name} 様</h1>
                <div className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
                  {user.email}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "1.25rem" }}>
              <div style={{ textAlign: "right" }}>
                <span style={{ fontSize: "11.5px", color: "var(--ink-muted)", display: "block" }}>
                  保有確定 Mono FIELD ポイント（1pt＝¥1 / 100pt〜利用可）
                </span>
                <strong className="mono" style={{ fontSize: "26px", color: "var(--accent-moss)" }}>
                  {(overview?.user.points ?? user.points).toLocaleString("ja-JP")}{" "}
                  <span style={{ fontSize: "14px" }}>pt</span>
                </strong>
                {pendingPoints > 0 && (
                  <div style={{ fontSize: "11.5px", color: "var(--ink-secondary)" }}>
                    ＋ 入金確認待ち予定：{pendingPoints.toLocaleString("ja-JP")} pt
                  </div>
                )}
              </div>

              <button type="button" id="account-logout-btn" className="btn btn-secondary btn-sm" onClick={onLogout}>
                ログアウト
              </button>
            </div>
          </div>

          {/* Account Tabs (URL-synced) */}
          <div className="account-tabs" role="tablist" aria-label="マイページメニュー">
            <button type="button" role="tab" aria-selected={tab === "wishlist"} className="filter-pill" aria-pressed={tab === "wishlist"} onClick={() => selectTab("wishlist")}>
              ♥ 欲しいものリスト{overview ? `（${overview.wishlist.length}）` : ""}
            </button>
            <button type="button" role="tab" aria-selected={tab === "history"} className="filter-pill" aria-pressed={tab === "history"} onClick={() => selectTab("history")}>
              閲覧履歴{overview ? `（${overview.browsingHistory.length}）` : ""}
            </button>
            <button type="button" role="tab" aria-selected={tab === "orders"} className="filter-pill" aria-pressed={tab === "orders"} onClick={() => selectTab("orders")}>
              購入履歴・領収書{overview ? `（${overview.orders.length}）` : ""}
            </button>
            <button type="button" role="tab" aria-selected={tab === "saved"} className="filter-pill" aria-pressed={tab === "saved"} onClick={() => selectTab("saved")}>
              住所録・決済情報
            </button>
            <button type="button" role="tab" aria-selected={tab === "points"} className="filter-pill" aria-pressed={tab === "points"} onClick={() => selectTab("points")}>
              ポイント履歴{overview ? `（${overview.pointTransactions.length}）` : ""}
            </button>
            <button type="button" role="tab" aria-selected={tab === "privacy"} className="filter-pill" aria-pressed={tab === "privacy"} onClick={() => selectTab("privacy")}>
              プライバシー・退会
            </button>
            <button type="button" role="tab" aria-selected={tab === "mcp"} className="filter-pill" aria-pressed={tab === "mcp"} onClick={() => selectTab("mcp")}>
              MCP連携トークン
            </button>
          </div>

          {loading ? (
            <div className="checkout-card" aria-busy="true" aria-label="アカウントデータ読み込み中">
              <div style={{ display: "grid", gap: "0.75rem" }}>
                <div style={{ height: "18px", width: "42%", background: "var(--bg-stone)", borderRadius: "4px" }} />
                <div style={{ height: "14px", width: "78%", background: "var(--bg-stone)", borderRadius: "4px" }} />
                <div style={{ height: "96px", width: "100%", background: "var(--bg-stone)", borderRadius: "4px" }} />
              </div>
              <p style={{ margin: "0.85rem 0 0", fontSize: "12.5px", color: "var(--ink-muted)" }}>
                Googleアカウント連携データを読み込んでいます...
              </p>
            </div>
          ) : (
            <>
              {/* WISHLIST TAB */}
              {tab === "wishlist" && (
                <div>
                  {lastRemovedWl && (
                    <div className="alert-box" role="status" style={{ marginBottom: "1rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                      <span>「{lastRemovedWl.name}」を欲しいものリストから外しました。</span>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={handleUndoWishlist}>
                        元に戻す
                      </button>
                    </div>
                  )}

                  {overview && overview.wishlist.length > 0 ? (
                    <>
                      <div className="catalog-toolbar" style={{ paddingTop: 0, borderTop: "none" }}>
                        <div className="toolbar-controls">
                          <label htmlFor="wl-search" className="visually-hidden">
                            欲しいものリストを検索
                          </label>
                          <input
                            id="wl-search"
                            type="search"
                            className="toolbar-input"
                            placeholder="商品名・ブランドで絞り込み..."
                            value={wlQuery}
                            onChange={(e) => setWlQuery(e.target.value)}
                          />
                          <label htmlFor="wl-sort" className="visually-hidden">
                            並び替え
                          </label>
                          <select
                            id="wl-sort"
                            className="toolbar-select"
                            value={wlSort}
                            onChange={(e) => setWlSort(e.target.value as typeof wlSort)}
                          >
                            <option value="recent">登録が新しい順</option>
                            <option value="price_asc">価格が安い順</option>
                            <option value="price_desc">価格が高い順</option>
                            <option value="rating">評価が高い順</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={filteredWishlist.every((p) => p.stock <= 0)}
                          onClick={handleBulkAddWishlist}
                        >
                          表示中の在庫あり商品を一括カート追加
                        </button>
                      </div>

                      {filteredWishlist.length === 0 ? (
                        <div className="checkout-card" style={{ color: "var(--ink-muted)" }}>
                          「{wlQuery}」に一致する欲しいものリスト商品は見つかりませんでした。
                        </div>
                      ) : (
                        <div className="product-grid">
                          {filteredWishlist.map((p) => {
                            const defVar = p.variants[0];
                            const pPath = getProductPath(p);
                            return (
                              <article key={p.id} className="product-card">
                                <div className="product-card-media">
                                  <a
                                    href={pPath}
                                    onClick={(e) => {
                                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                      e.preventDefault();
                                      onNavigate(pPath);
                                    }}
                                    style={{ display: "block", width: "100%", height: "100%" }}
                                  >
                                    <img src={p.imageUrl} alt={p.name} loading="lazy" />
                                  </a>
                                  <span className="product-card-sku">{p.brand || p.sku}</span>
                                  <button
                                    type="button"
                                    className="wishlist-heart-btn active"
                                    aria-label={`${p.name} を欲しいものリストから外す`}
                                    onClick={() => handleRemoveWishlist(p)}
                                  >
                                    ♥
                                  </button>
                                </div>
                                <div className="product-card-body">
                                  <h3 className="product-card-title">
                                    <a
                                      href={pPath}
                                      onClick={(e) => {
                                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                        e.preventDefault();
                                        onNavigate(pPath);
                                      }}
                                    >
                                      {p.name}
                                    </a>
                                  </h3>
                                  <div className="rating-inline">
                                    <Stars rating={p.avgRating} />
                                    <span className="rating-score">{p.avgRating.toFixed(2)}</span>
                                    <span className="rating-count">({p.reviewCount}件)</span>
                                  </div>
                                  <div className="price-main" style={{ marginTop: "0.35rem" }}>
                                    {formatYen(p.price)}
                                    <span className="price-tax">税込</span>
                                  </div>
                                  <div className="product-card-actions" style={{ marginTop: "0.65rem" }}>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      disabled={p.stock <= 0}
                                      onClick={() => defVar && onAddToCart(p, defVar, 1, false)}
                                    >
                                      {p.stock <= 0 ? "在庫切れ" : "カートに追加"}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      disabled={p.stock <= 0}
                                      onClick={() => defVar && onBuyNow(p, defVar, 1)}
                                    >
                                      今すぐ購入
                                    </button>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="checkout-card" style={{ color: "var(--ink-secondary)" }}>
                      <p style={{ margin: "0 0 0.8rem" }}>
                        欲しいものリストに登録された商品はまだありません。商品カードのハートボタン（♡）を押すとGoogleアカウントに保存されます。
                      </p>
                      <a
                        href="/"
                        className="btn btn-secondary btn-sm"
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                          e.preventDefault();
                          onNavigate("/");
                        }}
                      >
                        商品一覧を見る
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* BROWSING HISTORY TAB */}
              {tab === "history" && (
                <div>
                  {overview && overview.browsingHistory.length > 0 ? (
                    <>
                      <div className="catalog-toolbar" style={{ paddingTop: 0, borderTop: "none" }}>
                        <div className="toolbar-controls">
                          <label htmlFor="hist-search" className="visually-hidden">
                            閲覧履歴を検索
                          </label>
                          <input
                            id="hist-search"
                            type="search"
                            className="toolbar-input"
                            placeholder="商品名・ブランドで絞り込み..."
                            value={histQuery}
                            onChange={(e) => setHistQuery(e.target.value)}
                          />
                          <label htmlFor="hist-sort" className="visually-hidden">
                            並び替え
                          </label>
                          <select
                            id="hist-sort"
                            className="toolbar-select"
                            value={histSort}
                            onChange={(e) => setHistSort(e.target.value as typeof histSort)}
                          >
                            <option value="recent">閲覧が新しい順</option>
                            <option value="price_asc">価格が安い順</option>
                            <option value="price_desc">価格が高い順</option>
                          </select>
                        </div>
                        {confirmClearHist ? (
                          <div style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
                            <span style={{ fontSize: "12.5px", color: "var(--ec-red)" }}>全履歴を削除しますか？</span>
                            <button type="button" className="btn btn-primary btn-sm" onClick={handleClearHistory}>
                              削除を実行
                            </button>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmClearHist(false)}>
                              キャンセル
                            </button>
                          </div>
                        ) : (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClearHist(true)}>
                            閲覧履歴をすべて削除
                          </button>
                        )}
                      </div>

                      {groupedHistory.length === 0 ? (
                        <div className="checkout-card" style={{ color: "var(--ink-muted)" }}>
                          「{histQuery}」に一致する閲覧履歴はありません。
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
                          {groupedHistory.map((group) => (
                            <section key={group.dateLabel}>
                              <h2 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 0.75rem", color: "var(--ink-secondary)" }}>
                                {group.dateLabel}（{group.items.length}件）
                              </h2>
                              <div className="product-grid">
                                {group.items.map((p) => {
                                  const defVar = p.variants[0];
                                  const pPath = getProductPath(p);
                                  return (
                                    <article key={p.id} className="product-card">
                                      <div className="product-card-media">
                                        <a
                                          href={pPath}
                                          onClick={(e) => {
                                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                            e.preventDefault();
                                            onNavigate(pPath);
                                          }}
                                          style={{ display: "block", width: "100%", height: "100%" }}
                                        >
                                          <img src={p.imageUrl} alt={p.name} loading="lazy" />
                                        </a>
                                        <span className="product-card-sku">{p.brand || p.sku}</span>
                                      </div>
                                      <div className="product-card-body">
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                                          <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                                            {formatJapaneseDateTime(p.viewedAt)}
                                          </span>
                                          <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            style={{ padding: "0.15rem 0.45rem", fontSize: "11px" }}
                                            aria-label={`${p.name} を閲覧履歴から削除`}
                                            onClick={() => handleDeleteHistoryItem(p.id)}
                                          >
                                            削除
                                          </button>
                                        </div>
                                        <h3 className="product-card-title">
                                          <a
                                            href={pPath}
                                            onClick={(e) => {
                                              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                              e.preventDefault();
                                              onNavigate(pPath);
                                            }}
                                          >
                                            {p.name}
                                          </a>
                                        </h3>
                                        <div className="price-main">
                                          {formatYen(p.price)}
                                          <span className="price-tax">税込</span>
                                        </div>
                                        <div className="product-card-actions" style={{ marginTop: "0.6rem" }}>
                                          <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            disabled={p.stock <= 0}
                                            onClick={() => defVar && onAddToCart(p, defVar, 1, false)}
                                          >
                                            カートに追加
                                          </button>
                                          <button
                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            disabled={p.stock <= 0}
                                            onClick={() => defVar && onBuyNow(p, defVar, 1)}
                                          >
                                            今すぐ購入
                                          </button>
                                        </div>
                                      </div>
                                    </article>
                                  );
                                })}
                              </div>
                            </section>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="checkout-card" style={{ color: "var(--ink-secondary)" }}>
                      まだ閲覧履歴がありません。商品ページを開くとGoogleアカウントへ記録されます（記録のON/OFFは「プライバシー・退会」タブで設定可能）。
                    </div>
                  )}
                </div>
              )}

              {/* ORDERS TAB */}
              {tab === "orders" && (
                <div>
                  {overview && overview.orders.length > 0 ? (
                    <>
                      <div className="catalog-toolbar" style={{ paddingTop: 0, borderTop: "none" }}>
                        <div className="filter-pills" role="group" aria-label="注文ステータス絞り込み">
                          {[
                            { id: "all", label: "すべて" },
                            { id: "awaiting", label: "お支払い待ち" },
                            { id: "processing", label: "出荷準備中" },
                            { id: "shipped", label: "発送済み" },
                            { id: "cancelled", label: "キャンセル済" },
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              className="filter-pill"
                              aria-pressed={orderStatusFilter === f.id}
                              onClick={() => setOrderStatusFilter(f.id as typeof orderStatusFilter)}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                        <div className="toolbar-controls">
                          <label htmlFor="ord-search" className="visually-hidden">
                            注文番号・商品名で検索
                          </label>
                          <input
                            id="ord-search"
                            type="search"
                            className="toolbar-input"
                            placeholder="注文番号・商品名を検索..."
                            value={orderQuery}
                            onChange={(e) => setOrderQuery(e.target.value)}
                          />
                        </div>
                      </div>

                      {filteredOrders.length === 0 ? (
                        <div className="checkout-card" style={{ color: "var(--ink-muted)" }}>
                          条件に一致するご注文が見つかりませんでした。
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
                          {filteredOrders.map((order) => (
                            <div key={order.orderNumber}>
                              <div
                                className="no-print"
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  flexWrap: "wrap",
                                  gap: "0.5rem",
                                  padding: "0.6rem 0.9rem",
                                  background: "var(--bg-stone)",
                                  border: "1px solid var(--border-strong)",
                                  borderBottom: "none",
                                  fontSize: "12.5px",
                                }}
                              >
                                <span className="mono">
                                  注文日時：{formatJapaneseDateTime(order.createdAt)} ／ <strong>{order.orderNumber}</strong>
                                </span>
                                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleReorder(order)}
                                  >
                                    もう一度注文する（カートに追加）
                                  </button>
                                  {order.items[0] && order.status !== "cancelled" && (
                                    <a
                                      href={`/products/${order.items[0].productId}#reviews-section`}
                                      className="btn btn-ghost btn-sm"
                                      onClick={(e) => {
                                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                        e.preventDefault();
                                        onNavigate(`/products/${order.items[0].productId}#reviews-section`);
                                      }}
                                    >
                                      レビューを書く
                                    </a>
                                  )}
                                </div>
                              </div>
                              <ReceiptView
                                order={order}
                                showPrintButton
                                onNavigate={onNavigate}
                                onOrderUpdated={(updated) => {
                                  setOverview((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          orders: prev.orders.map((o) =>
                                            o.orderNumber === updated.orderNumber ? updated : o
                                          ),
                                        }
                                      : prev
                                  );
                                  onRefreshAuth?.();
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="checkout-card" style={{ color: "var(--ink-secondary)" }}>
                      このGoogleアカウントに紐づく購入履歴はまだありません。
                    </div>
                  )}
                </div>
              )}

              {/* SAVED CHECKOUT PROFILE & ADDRESS BOOK TAB */}
              {tab === "saved" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", maxWidth: "860px" }}>
                  <div className="checkout-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
                      <div>
                        <div className="eyebrow">SAVED CHECKOUT PROFILE &amp; TOKENIZED PAYMENT</div>
                        <h2 style={{ margin: "0.2rem 0 0", fontSize: "18px", borderBottom: "none", paddingBottom: 0 }}>
                          標準のお届け先・決済トークン設定
                        </h2>
                        <div style={{ marginTop: "0.35rem", display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                          <span className={`ec-badge ${hasSavedProfile ? "ok" : "neutral"}`}>
                            {hasSavedProfile ? "登録済み" : "未登録"}
                          </span>
                          <span className={`ec-badge ${reauthVerified ? "ok" : "neutral"}`}>
                            {reauthVerified
                              ? `Google再認証済${reauthExpiresAt ? `（${formatJapaneseDateTime(reauthExpiresAt)}まで有効）` : ""}`
                              : "保護ロック中（表示・編集にはGoogle再認証が必要）"}
                          </span>
                          {overview?.savedCheckout?.updatedAt && (
                            <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                              最終更新：{formatJapaneseDateTime(overview.savedCheckout.updatedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                        {!editProfileMode ? (
                          <button
                            type="button"
                            id="account-reauth-edit-btn"
                            className="btn btn-primary btn-sm"
                            disabled={reauthBusy}
                            onClick={handleUnlockAndEditProfile}
                          >
                            {reauthBusy
                              ? "Google再認証中..."
                              : reauthVerified
                                ? "登録情報を確認・編集する"
                                : "Google再認証して表示・編集する"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              if (profileDirty && !window.confirm("未保存の変更を破棄して閉じますか？")) return;
                              if (user) populateForm(overview?.savedCheckout || null, user);
                              setEditProfileMode(false);
                            }}
                          >
                            {profileDirty ? "変更を破棄して閉じる" : "編集を閉じる"}
                          </button>
                        )}
                      </div>
                    </div>

                    {saveMessage && (
                      <div className="alert-box success" style={{ marginBottom: "1rem" }} role="status">
                        {saveMessage}
                      </div>
                    )}
                    {saveError && (
                      <div className="alert-box error" style={{ marginBottom: "1rem" }} role="alert">
                        {saveError}
                      </div>
                    )}

                    {/* Masked summary when not actively editing */}
                    {!editProfileMode ? (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1rem" }}>
                        <div className="bank-info-box">
                          <div style={{ fontWeight: 700, marginBottom: "0.45rem" }}>保存済みお届け先（マスク保護表示）</div>
                          <dl>
                            <dt>お名前</dt>
                            <dd>{overview?.savedCheckout?.customerName || "未登録"}</dd>
                            <dt>電話番号</dt>
                            <dd className="mono">{maskPhone(overview?.savedCheckout?.customerPhone || "")}</dd>
                            <dt>ご住所</dt>
                            <dd>
                              {overview?.savedCheckout?.postalCode
                                ? `〒${overview.savedCheckout.postalCode} ${overview.savedCheckout.prefecture} ${overview.savedCheckout.addressLine1}`
                                : "未登録"}
                            </dd>
                            <dt>配送時間帯</dt>
                            <dd>{overview?.savedCheckout?.deliveryTime || DELIVERY_TIME_SLOTS[0]}</dd>
                          </dl>
                        </div>
                        <div className="bank-info-box">
                          <div style={{ fontWeight: 700, marginBottom: "0.45rem" }}>保存済み決済方法（トークン方式）</div>
                          <dl>
                            <dt>優先方法</dt>
                            <dd>
                              {paymentMethod === "credit_card"
                                ? "クレジットカード（決済代行トークン）"
                                : paymentMethod === "paypay"
                                  ? "PayPay"
                                  : paymentMethod === "bank_transfer"
                                    ? "銀行振込（三菱UFJ）"
                                    : "コンビニ支払い"}
                            </dd>
                            <dt>登録カード</dt>
                            <dd className="mono">{formatSavedCardLabel(overview?.savedCheckout)}</dd>
                            <dt>有効期限</dt>
                            <dd className="mono">{overview?.savedCheckout?.cardExp || "未登録"}</dd>
                            <dt>カード番号・CVV</dt>
                            <dd>自社DB完全非保持（トークン＋下4桁参照のみ）</dd>
                          </dl>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleSaveCheckoutProfile} onChange={() => setProfileDirty(true)}>
                        {profileDirty && (
                          <div className="alert-box" style={{ marginBottom: "0.9rem", fontSize: "12.5px" }}>
                            未保存の変更があります。内容をご確認のうえ「お届け先・決済トークンを保存する」を押してください。
                          </div>
                        )}
                        <h3 style={{ fontSize: "14px", margin: "1rem 0 0.75rem" }}>お届け先情報</h3>
                        <div className="form-grid">
                          <div className="field">
                            <label htmlFor="sv-name">お名前</label>
                            <input id="sv-name" type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="山田 太郎" />
                          </div>
                          <div className="field">
                            <label htmlFor="sv-kana">フリガナ</label>
                            <input id="sv-kana" type="text" value={customerKana} onChange={(e) => setCustomerKana(e.target.value)} placeholder="ヤマダ タロウ" />
                          </div>
                          <div className="field">
                            <label htmlFor="sv-email">連絡用メールアドレス</label>
                            <input id="sv-email" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
                          </div>
                          <div className="field">
                            <label htmlFor="sv-phone">電話番号</label>
                            <input id="sv-phone" type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="090-1234-5678" />
                          </div>
                          <div className="field">
                            <label htmlFor="sv-postal">郵便番号</label>
                            <input
                              id="sv-postal"
                              type="text"
                              inputMode="numeric"
                              maxLength={8}
                              value={postalCode}
                              onChange={(e) => setPostalCode(formatPostalCodeDisplay(e.target.value))}
                              placeholder="150-0002"
                            />
                          </div>
                          <div className="field">
                            <label htmlFor="sv-pref">都道府県</label>
                            <select id="sv-pref" value={prefecture} onChange={(e) => setPrefecture(e.target.value)}>
                              {JAPAN_PREFECTURES.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="field field-full">
                            <label htmlFor="sv-addr1">市区町村・番地</label>
                            <input id="sv-addr1" type="text" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder="渋谷区神宮前3-12-5" />
                          </div>
                          <div className="field">
                            <label htmlFor="sv-addr2">建物名・部屋番号</label>
                            <input id="sv-addr2" type="text" value={addressLine2} onChange={(e) => setAddressLine2(e.target.value)} placeholder="パークサイド神宮前 302" />
                          </div>
                          <div className="field">
                            <label htmlFor="sv-time">よく使う配送時間帯</label>
                            <select id="sv-time" value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)}>
                              {DELIVERY_TIME_SLOTS.map((slot) => (
                                <option key={slot} value={slot}>
                                  {slot}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <h3 style={{ fontSize: "14px", margin: "1.5rem 0 0.75rem" }}>お支払い情報（決済代行トークン方式・任意保存）</h3>
                        <div className="form-grid">
                          <div className="field field-full">
                            <label htmlFor="sv-method">優先お支払い方法</label>
                            <select
                              id="sv-method"
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                            >
                              <option value="credit_card">クレジットカード決済（トークン方式）</option>
                              <option value="paypay">PayPay（オンライン決済）</option>
                              <option value="bank_transfer">銀行振込（前払い）</option>
                              <option value="konbini">コンビニ支払い（前払い）</option>
                            </select>
                          </div>

                          {paymentMethod === "credit_card" && (
                            <>
                              {overview?.savedCheckout?.hasPaymentToken && (
                                <div className="field field-full">
                                  <div className="bank-info-box" style={{ fontSize: "12.5px" }}>
                                    現在の登録カードトークン：<strong className="mono">{formatSavedCardLabel(overview.savedCheckout)}</strong>（有効期限：<span className="mono">{overview.savedCheckout.cardExp || "未設定"}</span>）
                                    <br />
                                    ※カードを変更しない場合は下のカード番号欄を空欄のまま保存できます。
                                  </div>
                                </div>
                              )}
                              <div className="field field-full">
                                <label htmlFor="sv-cc-num">
                                  新しいクレジットカード番号（変更時のみ入力・即座にトークン化され番号自体は非保持）
                                  {savedCardDigits.length >= 14 && (
                                    <span className="points-chip" style={{ marginLeft: "0.5rem" }}>
                                      {detectClientCardBrand(cardNumber)} 末尾 {savedCardDigits.slice(-4)}
                                    </span>
                                  )}
                                </label>
                                <input
                                  id="sv-cc-num"
                                  type="text"
                                  autoComplete="cc-number"
                                  inputMode="numeric"
                                  maxLength={19}
                                  placeholder="新しくトークン登録する場合のみカード番号を入力"
                                  value={cardNumber}
                                  onChange={(e) => setCardNumber(formatCardNumberDisplay(e.target.value))}
                                />
                              </div>
                              <div className="field">
                                <label htmlFor="sv-cc-name">カード名義人</label>
                                <input id="sv-cc-name" type="text" autoComplete="cc-name" placeholder="TARO YAMADA" value={cardName} onChange={(e) => setCardName(e.target.value)} />
                              </div>
                              <div className="field">
                                <label htmlFor="sv-cc-inst">お支払い回数</label>
                                <select id="sv-cc-inst" value={cardInstallments} onChange={(e) => setCardInstallments(e.target.value)}>
                                  <option value="一括払い">一括払い</option>
                                  <option value="2回払い">2回払い</option>
                                  <option value="3回払い">3回払い</option>
                                  <option value="6回払い">6回払い</option>
                                  <option value="12回払い">12回払い</option>
                                  <option value="リボ払い">リボ払い</option>
                                </select>
                              </div>
                              <div className="field">
                                <label htmlFor="sv-cc-exp">有効期限（MM/YY）</label>
                                <span id="sv-cc-exp-hint" className="field-hint">形式：MM/YY（例：08/29）</span>
                                <input
                                  id="sv-cc-exp"
                                  type="text"
                                  autoComplete="cc-exp"
                                  inputMode="numeric"
                                  maxLength={5}
                                  placeholder="08/29"
                                  aria-describedby="sv-cc-exp-hint"
                                  value={cardExp}
                                  onChange={(e) => setCardExp(formatCardExpiryDisplay(e.target.value))}
                                />
                              </div>
                              <div className="field">
                                <label htmlFor="sv-cc-csc">
                                  セキュリティコード（{savedCardMeta.cscLength}桁・新カード登録時の検証のみ／完全非保存）
                                </label>
                                <span id="sv-cc-csc-hint" className="field-hint">トークン発行確認後に即座に破棄されます</span>
                                <input
                                  id="sv-cc-csc"
                                  type="text"
                                  autoComplete="cc-csc"
                                  inputMode="numeric"
                                  maxLength={savedCardMeta.cscLength}
                                  placeholder={cardNumber.trim() ? (savedCardMeta.cscLength === 4 ? "1234" : "123") : "カード変更時のみ"}
                                  aria-describedby="sv-cc-csc-hint"
                                  value={cardCscTemp}
                                  onChange={(e) => setCardCscTemp(e.target.value.replace(/\D/g, "").slice(0, savedCardMeta.cscLength))}
                                />
                              </div>
                            </>
                          )}

                          {paymentMethod === "paypay" && (
                            <div className="field field-full">
                              <label htmlFor="sv-paypay">PayPay登録携帯電話番号（070/080/090）</label>
                              <input id="sv-paypay" type="tel" value={paypayPhone} onChange={(e) => setPaypayPhone(e.target.value)} placeholder="090-1234-5678" />
                            </div>
                          )}

                          {paymentMethod === "konbini" && (
                            <div className="field field-full">
                              <label htmlFor="sv-konbini">よく使うコンビニ店舗</label>
                              <select id="sv-konbini" value={konbiniStore} onChange={(e) => setKonbiniStore(e.target.value)}>
                                {KONBINI_STORES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {paymentMethod === "bank_transfer" && (
                            <div className="field field-full">
                              <div className="bank-info-box">
                                振込先：{COMPANY.bankTransfer.bankName}（{COMPANY.bankTransfer.bankCode}）{" "}
                                {COMPANY.bankTransfer.branchName}（店番 {COMPANY.bankTransfer.branchCode}）{" "}
                                {COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber}{" "}
                                {COMPANY.bankTransfer.accountHolderKana}
                              </div>
                            </div>
                          )}
                        </div>

                        <div style={{ marginTop: "1.35rem", display: "flex", justifyContent: "flex-end", gap: "0.65rem" }}>
                          <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                            {savingProfile ? "トークン発行・保存中..." : "お届け先・決済トークンを保存する"}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Scoped Delete Controls */}
                    <div
                      style={{
                        marginTop: "1.25rem",
                        paddingTop: "1rem",
                        borderTop: "1px solid var(--border-hairline)",
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "0.55rem",
                        alignItems: "center",
                      }}
                    >
                      <span style={{ fontSize: "12px", color: "var(--ink-muted)", marginRight: "0.35rem" }}>部分・全削除：</span>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleScopedDeleteSavedProfile("address")}>
                        住所情報のみ削除
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleScopedDeleteSavedProfile("payment")}>
                        決済情報のみ削除
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleScopedDeleteSavedProfile("all")}>
                        保存情報をすべて削除
                      </button>
                    </div>
                  </div>

                  {/* Multiple Address Book */}
                  <div className="checkout-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.65rem", marginBottom: "0.9rem" }}>
                      <div>
                        <div className="eyebrow">ADDRESS BOOK</div>
                        <h2 style={{ margin: "0.15rem 0 0", fontSize: "16px", borderBottom: "none", paddingBottom: 0 }}>
                          登録住所録（自宅・勤務先・ご家族宛など）
                        </h2>
                      </div>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAddAddrOpen((v) => !v)}>
                        {addAddrOpen ? "追加フォームを閉じる" : "＋ 新しいお届け先を追加"}
                      </button>
                    </div>

                    {addAddrOpen && (
                      <form onSubmit={handleAddAddress} style={{ marginBottom: "1.1rem", padding: "1rem", background: "var(--bg-paper)", border: "1px solid var(--border-hairline)" }}>
                        <div className="form-grid">
                          <div className="field">
                            <label htmlFor="na-label">ラベル（例：自宅・勤務先・実家）</label>
                            <input id="na-label" type="text" maxLength={30} value={newAddrLabel} onChange={(e) => setNewAddrLabel(e.target.value)} />
                          </div>
                          <div className="field">
                            <label htmlFor="na-name">お届け先氏名 <span className="req-badge">必須</span></label>
                            <input id="na-name" type="text" required value={newAddrName} onChange={(e) => setNewAddrName(e.target.value)} />
                          </div>
                          <div className="field">
                            <label htmlFor="na-kana">フリガナ</label>
                            <input id="na-kana" type="text" value={newAddrKana} onChange={(e) => setNewAddrKana(e.target.value)} />
                          </div>
                          <div className="field">
                            <label htmlFor="na-phone">電話番号</label>
                            <input id="na-phone" type="tel" value={newAddrPhone} onChange={(e) => setNewAddrPhone(e.target.value)} placeholder="090-1234-5678" />
                          </div>
                          <div className="field">
                            <label htmlFor="na-postal">郵便番号 <span className="req-badge">必須</span></label>
                            <input id="na-postal" type="text" required maxLength={8} value={newAddrPostal} onChange={(e) => setNewAddrPostal(formatPostalCodeDisplay(e.target.value))} placeholder="150-0002" />
                          </div>
                          <div className="field">
                            <label htmlFor="na-pref">都道府県 <span className="req-badge">必須</span></label>
                            <select id="na-pref" value={newAddrPref} onChange={(e) => setNewAddrPref(e.target.value)}>
                              {JAPAN_PREFECTURES.map((p) => (
                                <option key={p} value={p}>{p}</option>
                              ))}
                            </select>
                          </div>
                          <div className="field field-full">
                            <label htmlFor="na-line1">市区町村・番地 <span className="req-badge">必須</span></label>
                            <input id="na-line1" type="text" required value={newAddrLine1} onChange={(e) => setNewAddrLine1(e.target.value)} />
                          </div>
                          <div className="field field-full">
                            <label htmlFor="na-line2">建物名・部屋番号</label>
                            <input id="na-line2" type="text" value={newAddrLine2} onChange={(e) => setNewAddrLine2(e.target.value)} />
                          </div>
                        </div>
                        <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", marginTop: "0.75rem", fontSize: "13px" }}>
                          <input type="checkbox" checked={newAddrDefault} onChange={(e) => setNewAddrDefault(e.target.checked)} />
                          通常のお届け先に設定する
                        </label>
                        <div style={{ marginTop: "0.85rem" }}>
                          <button type="submit" className="btn btn-primary btn-sm" disabled={addingAddr}>
                            {addingAddr ? "追加中..." : "住所録に保存する"}
                          </button>
                        </div>
                      </form>
                    )}

                    {overview?.addresses && overview.addresses.length > 0 ? (
                      <div style={{ display: "grid", gap: "0.75rem" }}>
                        {overview.addresses.map((addr) => (
                          <div key={addr.id} className="bank-info-box" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem", flexWrap: "wrap" }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", marginBottom: "0.25rem" }}>
                                <strong>{addr.label}</strong>
                                {addr.isDefault && <span className="ec-badge ok">標準</span>}
                              </div>
                              <div style={{ fontSize: "13px" }}>
                                {addr.customerName} {addr.customerKana && `（${addr.customerKana}）`}
                              </div>
                              <div style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                                〒{addr.postalCode} {addr.prefecture} {addr.addressLine1} {addr.addressLine2}
                              </div>
                              {addr.customerPhone && (
                                <div className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                                  TEL：{maskPhone(addr.customerPhone)}
                                </div>
                              )}
                            </div>
                            <div style={{ display: "flex", gap: "0.45rem" }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={async () => {
                                  if (addr.locked || !reauthVerified) {
                                    await handleUnlockAndEditProfile();
                                    return;
                                  }
                                  setCustomerName(addr.customerName);
                                  setCustomerKana(addr.customerKana);
                                  setCustomerPhone(addr.customerPhone);
                                  setPostalCode(addr.postalCode);
                                  setPrefecture(addr.prefecture);
                                  setAddressLine1(addr.addressLine1);
                                  setAddressLine2(addr.addressLine2);
                                  setEditProfileMode(true);
                                  setProfileDirty(true);
                                }}
                              >
                                {addr.locked || !reauthVerified ? "再認証して編集へ反映" : "標準フォームへ反映"}
                              </button>
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDeleteAddress(addr.id)}>
                                削除
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-muted)" }}>
                        追加登録されたお届け先はまだありません。勤務先やご家族宛など複数住所を管理できます。
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* POINTS TAB */}
              {tab === "points" && (
                <div>
                  <div className="desk-grid" style={{ marginBottom: "1.25rem" }}>
                    <div className="desk-card">
                      <span className="eyebrow">CONFIRMED POINTS</span>
                      <h2>利用可能な確定ポイント</h2>
                      <div className="desk-phone" style={{ color: "var(--accent-moss)" }}>
                        {(overview?.user.points ?? user.points).toLocaleString("ja-JP")} pt
                      </div>
                      <p style={{ margin: 0, fontSize: "12px", color: "var(--ink-muted)" }}>
                        100pt以上・1pt単位（1pt＝¥1）でお支払いにご利用いただけます
                      </p>
                    </div>
                    <div className="desk-card">
                      <span className="eyebrow">PENDING POINTS</span>
                      <h2>入金確認待ち・付与予定ポイント</h2>
                      <div className="desk-phone">{pendingPoints.toLocaleString("ja-JP")} pt</div>
                      <p style={{ margin: 0, fontSize: "12px", color: "var(--ink-muted)" }}>
                        銀行振込・コンビニ払いの入金確認後に確定残高へ加算されます
                      </p>
                    </div>
                    <div className="desk-card">
                      <span className="eyebrow">EXPIRATION &amp; RULE</span>
                      <h2>有効期限・還元ルール</h2>
                      <div style={{ fontSize: "13.5px", fontWeight: 700, margin: "0.35rem 0" }}>{pointExpiryLabel}</div>
                      <p style={{ margin: 0, fontSize: "12px", color: "var(--ink-muted)" }}>
                        割引後商品代金（送料・手数料・ギフト料除く）50円ごとに1pt付与（端数切捨）
                      </p>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", flexWrap: "wrap", gap: "0.5rem" }}>
                    <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700 }}>ポイント獲得・利用明細</h2>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={pointsWithBalance.length === 0}
                      onClick={handleDownloadPointsCsv}
                    >
                      明細をCSVでダウンロード
                    </button>
                  </div>

                  <div className="table-wrapper" tabIndex={0} role="region" aria-label="ポイント履歴">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>日時（JST）</th>
                          <th>内容</th>
                          <th>ご注文番号</th>
                          <th style={{ textAlign: "right" }}>増減</th>
                          <th style={{ textAlign: "right" }}>残高推移</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pointsWithBalance.length > 0 ? (
                          pointsWithBalance.map((tx) => (
                            <tr key={tx.id}>
                              <td className="mono">{formatJapaneseDateTime(tx.createdAt)}</td>
                              <td>{tx.reason}</td>
                              <td className="mono">
                                {tx.orderNumber ? (
                                  <a
                                    href={`/orders?order=${encodeURIComponent(tx.orderNumber)}`}
                                    onClick={(e) => {
                                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                      e.preventDefault();
                                      onNavigate(`/orders?order=${encodeURIComponent(tx.orderNumber!)}`);
                                    }}
                                    style={{ color: "var(--ec-link)", textDecoration: "underline" }}
                                  >
                                    {tx.orderNumber}
                                  </a>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td
                                className="mono"
                                style={{
                                  textAlign: "right",
                                  fontWeight: 700,
                                  color: tx.pointsDelta >= 0 ? "var(--accent-moss)" : "var(--ec-red)",
                                }}
                              >
                                {tx.pointsDelta >= 0 ? "+" : ""}
                                {tx.pointsDelta.toLocaleString("ja-JP")} pt
                              </td>
                              <td className="mono" style={{ textAlign: "right" }}>
                                {tx.runningBalance.toLocaleString("ja-JP")} pt
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} style={{ color: "var(--ink-muted)" }}>
                              まだポイント履歴はありません。商品代金（税込・割引後）50円につき1ポイントが付与されます。
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* PRIVACY, SESSIONS, DSR & WITHDRAWAL TAB */}
              {tab === "privacy" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", maxWidth: "840px" }}>
                  {prefMsg && (
                    <div className="alert-box success" role="status">
                      {prefMsg}
                    </div>
                  )}
                  {prefErr && (
                    <div className="alert-box error" role="alert">
                      {prefErr}
                    </div>
                  )}

                  {/* Active Sessions & Multi-Device Management */}
                  <div className="checkout-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.65rem", marginBottom: "0.85rem" }}>
                      <div>
                        <div className="eyebrow">ACTIVE SESSIONS &amp; MULTI-DEVICE SECURITY</div>
                        <h2 style={{ margin: "0.2rem 0 0", fontSize: "17px" }}>ログイン中の端末・セッション管理</h2>
                        <p style={{ margin: "0.3rem 0 0", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                          セッション有効期限は最大7日間（無操作24時間で自動失効）、個人・決済情報の再認証は10分間有効です。
                        </p>
                      </div>
                      <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={sessionBusy || activeSessions.filter((s) => !s.isCurrent).length === 0}
                          onClick={handleRevokeOtherSessions}
                        >
                          他の端末をすべてログアウト
                        </button>
                        {onLogoutAllDevices && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "var(--ec-red)" }}
                            onClick={() => {
                              if (window.confirm("現在ご利用中の端末を含むすべての端末からログアウトしますか？")) {
                                onLogoutAllDevices();
                              }
                            }}
                          >
                            全端末からログアウト
                          </button>
                        )}
                      </div>
                    </div>

                    {activeSessions.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                        {activeSessions.map((s) => (
                          <div
                            key={s.id}
                            className="bank-info-box"
                            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.65rem" }}
                          >
                            <div style={{ fontSize: "12.5px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                                <strong>{s.deviceLabel}</strong>
                                {s.isCurrent && <span className="ec-badge ok">現在の端末</span>}
                                {s.reauthVerified && <span className="ec-badge">再認証済</span>}
                              </div>
                              <div className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)", marginTop: "0.2rem" }}>
                                ネットワーク：{s.ipPrefix} ／ 最終利用：{formatJapaneseDateTime(s.lastSeenAt)} ／ 期限：{formatJapaneseDateTime(s.expiresAt)}
                              </div>
                            </div>
                            {!s.isCurrent && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={sessionBusy}
                                onClick={() => handleRevokeSession(s.id)}
                              >
                                この端末を失効
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: "12.5px", color: "var(--ink-muted)" }}>
                        有効なセッション情報を読み込み中です。
                      </p>
                    )}
                  </div>

                  {/* Notification & Browsing History Preferences */}
                  <div className="checkout-card">
                    <div className="eyebrow">NOTIFICATION &amp; HISTORY PREFERENCES</div>
                    <h2 style={{ margin: "0.2rem 0 0.75rem", fontSize: "17px" }}>通知・閲覧履歴の記録設定</h2>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.65rem", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={prefEmailNotif}
                          disabled={prefBusy}
                          onChange={(e) => handleSavePreferences(e.target.checked, prefBrowsingHist)}
                          style={{ marginTop: "0.2rem", width: "16px", height: "16px" }}
                        />
                        <span>
                          <strong>お知らせ・キャンペーンメール通知</strong>
                          <span style={{ display: "block", fontSize: "12px", color: "var(--ink-muted)" }}>
                            ※注文確認・発送通知・返金完了・セキュリティ／再認証通知等の重要な業務連絡メールは本設定に関わらず送信されます。
                          </span>
                        </span>
                      </label>
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.65rem", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={prefBrowsingHist}
                          disabled={prefBusy}
                          onChange={(e) => handleSavePreferences(prefEmailNotif, e.target.checked)}
                          style={{ marginTop: "0.2rem", width: "16px", height: "16px" }}
                        />
                        <span>
                          <strong>商品閲覧履歴をアカウントへ自動保存する</strong>
                          <span style={{ display: "block", fontSize: "12px", color: "var(--ink-muted)" }}>
                            オフにすると、以降に閲覧した商品はサーバー側の閲覧履歴へ記録されません。
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Online APPI Data Subject Request (Disclosure / Correction / Deletion / Auth Help) */}
                  <div className="checkout-card">
                    <div className="eyebrow">PERSONAL DATA DISCLOSURE &amp; DELETION REQUEST (APPI)</div>
                    <h2 style={{ margin: "0.2rem 0 0.5rem", fontSize: "17px" }}>
                      個人情報保護法に基づく開示・訂正・削除請求フォーム（原則14営業日以内回答・無料）
                    </h2>
                    <p style={{ margin: "0 0 0.9rem", fontSize: "12.5px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
                      保有個人データの開示・訂正・消去・第三者提供停止、またはGoogleアカウントログイン／認証セキュリティに関するご請求をオンラインで受け付け、受付番号（<code className="mono">DSR-...</code>）と確認通知メールを即時発行します。保持期間の詳細は{" "}
                      <a
                        href="/legal/privacy"
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                          e.preventDefault();
                          onNavigate("/legal/privacy");
                        }}
                        style={{ color: "var(--ec-link)", textDecoration: "underline" }}
                      >
                        プライバシーポリシー
                      </a>{" "}
                      をご確認ください。
                    </p>
                    <form onSubmit={handleSubmitDsr} className="form-grid" style={{ gap: "0.75rem" }}>
                      <div className="field">
                        <label htmlFor="dsr-type">ご請求の区分</label>
                        <select
                          id="dsr-type"
                          value={dsrType}
                          onChange={(e) => setDsrType(e.target.value as typeof dsrType)}
                        >
                          <option value="disclosure">保有個人データの開示請求</option>
                          <option value="correction">個人情報の訂正・追加・削除請求</option>
                          <option value="deletion">個人情報の利用停止・消去請求</option>
                          <option value="suspension">第三者提供の停止請求</option>
                          <option value="password_auth_help">ログイン・再認証・パスワード/アカウント保護のご相談</option>
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="dsr-order">関連ご注文番号（任意）</label>
                        <input
                          id="dsr-order"
                          type="text"
                          placeholder="例：MF-20261226-..."
                          value={dsrOrderNo}
                          onChange={(e) => setDsrOrderNo(e.target.value)}
                        />
                      </div>
                      <div className="field field-full">
                        <label htmlFor="dsr-details">ご請求内容の詳細（10文字以上・必須）</label>
                        <textarea
                          id="dsr-details"
                          rows={3}
                          required
                          placeholder="対象となるデータ項目やご希望の対応内容をご記入ください（カード番号・パスワード等は入力しないでください）。"
                          value={dsrDetails}
                          onChange={(e) => setDsrDetails(e.target.value)}
                        />
                      </div>
                      <div className="field field-full">
                        <button type="submit" className="btn btn-primary btn-sm" disabled={dsrBusy}>
                          {dsrBusy ? "送信中..." : "個人情報開示・削除請求を送信する"}
                        </button>
                      </div>
                    </form>

                    {privacyRequests.length > 0 && (
                      <div style={{ marginTop: "1.1rem", borderTop: "1px solid var(--border-hairline)", paddingTop: "0.9rem" }}>
                        <h3 style={{ margin: "0 0 0.55rem", fontSize: "13.5px" }}>受付済みの個人情報ご請求履歴</h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                          {privacyRequests.map((req) => (
                            <div key={req.requestNumber} className="bank-info-box" style={{ fontSize: "12px" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem" }}>
                                <strong className="mono">{req.requestNumber}</strong>
                                <span className="ec-badge">{req.status}</span>
                              </div>
                              <div style={{ color: "var(--ink-muted)", marginTop: "0.15rem" }}>
                                区分：{req.requestType} ／ 受付日時：{formatJapaneseDateTime(req.createdAt)}
                              </div>
                              <div style={{ marginTop: "0.25rem" }}>{req.details}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Security & Auth Notification Inbox */}
                  <div className="checkout-card">
                    <div className="eyebrow">SECURITY &amp; AUTHENTICATION NOTIFICATIONS</div>
                    <h2 style={{ margin: "0.2rem 0 0.5rem", fontSize: "17px" }}>セキュリティ・認証関連メール送信履歴</h2>
                    <p style={{ margin: "0 0 0.85rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                      別端末ログイン、Google再認証、セッション失効、MCPトークン発行、個人情報開示請求等のセキュリティ通知メールの配信記録です。
                    </p>
                    {securityEmails.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {securityEmails.slice(0, 10).map((em) => (
                          <details key={em.id} className="bank-info-box" style={{ fontSize: "12px" }}>
                            <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                              <span className="mono" style={{ color: "var(--ink-muted)", marginRight: "0.5rem" }}>
                                {formatJapaneseDateTime(em.createdAt)}
                              </span>
                              {em.subject}
                              <span className="ec-badge" style={{ marginLeft: "0.5rem" }}>
                                {em.deliveryProvider}/{em.deliveryStatus}
                              </span>
                            </summary>
                            <pre className="email-preview-pre" style={{ marginTop: "0.5rem" }}>{em.textBody}</pre>
                          </details>
                        ))}
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: "12.5px", color: "var(--ink-muted)" }}>
                        セキュリティ通知の送信履歴はまだありません。
                      </p>
                    )}
                  </div>

                  {/* JSON Data Portability Export (Step-Up Re-Auth Required) */}
                  <div className="checkout-card">
                    <div className="eyebrow">DATA PORTABILITY (JSON EXPORT)</div>
                    <h2 style={{ margin: "0.2rem 0 0.5rem", fontSize: "17px" }}>保有個人データのJSONエクスポート</h2>
                    <p style={{ margin: "0 0 0.9rem", fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
                      個人情報保護法に基づくデータポータビリティ対応として、お客様のアカウント情報・保存済み配送先（決済トークン末尾4桁のみ）・注文履歴・欲しいものリスト・閲覧履歴・ポイント明細をJSON形式で即時ダウンロードできます（実行時にGoogle再認証が必要です）。
                    </p>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={exportBusy || reauthBusy} onClick={handleExportData}>
                      {exportBusy ? "生成中..." : reauthVerified ? "マイデータをJSON形式でダウンロード" : "Google再認証してJSONエクスポート"}
                    </button>
                  </div>

                  {/* Account Withdrawal & Google Unlink (Step-Up Re-Auth Required) */}
                  <div className="checkout-card" style={{ borderColor: "#e6b8c2" }}>
                    <div className="eyebrow" style={{ color: "var(--ec-red)" }}>
                      ACCOUNT WITHDRAWAL &amp; GOOGLE UNLINK
                    </div>
                    <h2 style={{ margin: "0.2rem 0 0.5rem", fontSize: "17px", color: "var(--ec-red)" }}>
                      退会・Googleアカウント連携の解除
                    </h2>
                    <p style={{ margin: "0 0 0.85rem", fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
                      退会を実行すると、保存済みお届け先・決済トークン、登録住所録、欲しいものリスト、閲覧履歴、ニュースレター登録、全ログインセッション、MCPアクセストークン、および保有ポイントが直ちに削除・失効され、Googleアカウント連携が解除されます（実行時にGoogle再認証が必要です）。
                      <br />
                      ※税法および電子帳簿保存法に基づき、確定済みのご注文会計・適格請求書記録のみ法定期間（7年間）保管いたします。
                    </p>
                    <form onSubmit={handleWithdrawAccount}>
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.55rem", fontSize: "13px", marginBottom: "0.75rem", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={withdrawCheck}
                          onChange={(e) => setWithdrawCheck(e.target.checked)}
                          style={{ marginTop: "0.2rem", width: "16px", height: "16px" }}
                        />
                        <span>保有ポイントおよび保存データが失効し、退会後は元に戻せないことを理解しました。</span>
                      </label>
                      <div className="field" style={{ maxWidth: "300px", marginBottom: "0.75rem" }}>
                        <label htmlFor="withdraw-confirm-word">確認のため「退会する」と入力してください</label>
                        <input
                          id="withdraw-confirm-word"
                          type="text"
                          placeholder="退会する"
                          value={withdrawConfirmWord}
                          onChange={(e) => setWithdrawConfirmWord(e.target.value)}
                        />
                      </div>
                      {withdrawErr && (
                        <div className="alert-box error" role="alert" style={{ marginBottom: "0.75rem" }}>
                          {withdrawErr}
                        </div>
                      )}
                      <button
                        type="submit"
                        className="btn btn-secondary btn-sm"
                        style={{ borderColor: "var(--ec-red)", color: "var(--ec-red)" }}
                        disabled={withdrawBusy || reauthBusy}
                      >
                        {withdrawBusy ? "退会処理中..." : "Google再認証のうえ退会・Google連携解除を実行する"}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* PERSONAL MCP BEARER TOKEN TAB (v2.5.0 Mandatory Auth + Read/Write Scope Separation) */}
              {tab === "mcp" && (
                <div className="checkout-card" style={{ maxWidth: "820px" }}>
                  <div className="eyebrow">PERSONAL MCP BEARER TOKEN (v2.5.0 SCOPED AUTH)</div>
                  <h2 style={{ margin: "0.2rem 0 0.5rem", fontSize: "18px", borderBottom: "none", paddingBottom: 0 }}>
                    個人用 MCP アクセストークン管理（読み取り／書き込み権限分離）
                  </h2>
                  <p style={{ margin: "0 0 1rem", fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
                    Mono FIELD MCP v2.5.0 ではすべてのツール呼び出し（<code>POST /mcp</code>・<code>DELETE /mcp</code>）に認証が必要です。用途に応じて最小権限のスコープ（読み取り専用 <code>read</code> または 読み取り＋書き込み <code>read,write</code>）を選択して発行できます。発行トークンは1回のみ表示され、サーバーにはSHA-256ハッシュ値のみ保管されます。
                  </p>

                  {mcpTokenMsg && (
                    <div className="alert-box success" role="status" style={{ marginBottom: "1rem" }}>
                      {mcpTokenMsg}
                    </div>
                  )}
                  {mcpTokenErr && (
                    <div className="alert-box error" role="alert" style={{ marginBottom: "1rem" }}>
                      {mcpTokenErr}
                    </div>
                  )}

                  {issuedMcpToken && (
                    <div className="bank-info-box" style={{ marginBottom: "1.1rem" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, marginBottom: "0.4rem", color: "var(--accent-moss)" }}>
                        発行済み Bearer トークン（この画面を閉じると再表示できません）
                      </div>
                      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                        <code
                          className="mono"
                          style={{
                            wordBreak: "break-all",
                            fontSize: "12.5px",
                            padding: "0.45rem 0.6rem",
                            background: "#fff",
                            border: "1px solid var(--border-hairline)",
                            flex: 1,
                          }}
                        >
                          {issuedMcpToken}
                        </code>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            navigator.clipboard?.writeText(issuedMcpToken).then(() => {
                              setCopiedToken(true);
                              window.setTimeout(() => setCopiedToken(false), 2000);
                            });
                          }}
                        >
                          {copiedToken ? "コピーしました" : "コピー"}
                        </button>
                      </div>
                      <p style={{ margin: "0.5rem 0 0", fontSize: "11.5px", color: "var(--ink-muted)" }}>
                        使用例：HTTPヘッダーに <code>Authorization: Bearer {issuedMcpToken.slice(0, 12)}...</code> を付与して <code>POST /mcp</code> を呼び出します。
                      </p>
                    </div>
                  )}

                  <form onSubmit={handleIssueMcpToken} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="mcp-token-label">クライアント識別メモ</label>
                        <input
                          id="mcp-token-label"
                          type="text"
                          maxLength={40}
                          value={mcpTokenLabel}
                          onChange={(e) => setMcpTokenLabel(e.target.value)}
                          placeholder="例：Meta Muse / 自宅PC"
                        />
                      </div>
                      <div className="field">
                        <label>権限スコープ</label>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontSize: "12.5px", marginTop: "0.2rem" }}>
                          <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", cursor: "pointer" }}>
                            <input
                              type="radio"
                              name="mcp-scope"
                              value="read"
                              checked={mcpTokenScope === "read"}
                              onChange={() => setMcpTokenScope("read")}
                              style={{ width: "auto" }}
                            />
                            <span>
                              <strong>read（読み取り専用・90日有効・推奨）</strong>：検索・詳細・ランキング・照会・クーポン検証のみ
                            </span>
                          </label>
                          <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", cursor: "pointer" }}>
                            <input
                              type="radio"
                              name="mcp-scope"
                              value="read,write"
                              checked={mcpTokenScope === "read,write"}
                              onChange={() => setMcpTokenScope("read,write")}
                              style={{ width: "auto" }}
                            />
                            <span>
                              <strong>read,write（読み取り＋書き込み・30日有効・要Google再認証）</strong>：注文作成・キャンセル・RMA・レビュー/掲示板投稿を許可
                            </span>
                          </label>
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={mcpTokenBusy || reauthBusy}>
                        {mcpTokenBusy ? "発行中..." : mcpTokenScope === "read,write" ? "Google再認証して read,write トークンを発行" : "read 専用トークンを発行"}
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={mcpTokenBusy} onClick={handleRevokeMcpTokens}>
                        発行済みトークンをすべて失効
                      </button>
                    </div>
                  </form>

                  {/* Active Issued Tokens Table */}
                  <div style={{ marginTop: "1.25rem", borderTop: "1px solid var(--border-hairline)", paddingTop: "1rem" }}>
                    <h3 style={{ margin: "0 0 0.6rem", fontSize: "14px" }}>発行済みMCPトークン一覧</h3>
                    {mcpTokensList.length > 0 ? (
                      <div className="table-wrapper">
                        <table className="data-table" style={{ fontSize: "12px" }}>
                          <thead>
                            <tr>
                              <th>メモ</th>
                              <th>プレフィックス</th>
                              <th>スコープ</th>
                              <th>最終利用 / 期限</th>
                              <th>操作</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mcpTokensList.map((tk) => (
                              <tr key={tk.tokenId}>
                                <td>{tk.label}</td>
                                <td className="mono">{tk.tokenPrefix}</td>
                                <td className="mono">
                                  <span className={`ec-badge ${tk.scopes.includes("write") ? "warn" : "ok"}`}>
                                    {tk.scopes.join(", ")}
                                  </span>
                                </td>
                                <td className="mono">
                                  {tk.lastUsedAt ? formatJapaneseDateTime(tk.lastUsedAt) : "未使用"}
                                  <br />
                                  期限：{tk.expiresAt ? formatJapaneseDate(tk.expiresAt) : "—"}
                                </td>
                                <td>
                                  {tk.active ? (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      disabled={mcpTokenBusy}
                                      onClick={() => handleRevokeSingleMcpToken(tk.tokenId)}
                                    >
                                      失効
                                    </button>
                                  ) : (
                                    <span style={{ color: "var(--ink-muted)" }}>失効済</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: "12.5px", color: "var(--ink-muted)" }}>
                        有効なMCPアクセストークンはまだ発行されていません。
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
