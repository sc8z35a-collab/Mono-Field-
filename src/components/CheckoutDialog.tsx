import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import {
  checkFirstOrderEligibility,
  createOrder,
  fetchSavedCheckoutApi,
  tokenizePaymentCardApi,
  validateCoupon,
} from "../lib/api";
import { reauthenticateWithGoogleFirebase } from "../lib/firebaseAuth";
import {
  DELIVERY_TIME_SLOTS,
  GIFT_STYLES,
  GIFT_WRAPPING_FEE,
  JAPAN_PREFECTURES,
  KONBINI_PAYMENT_FEE,
  KONBINI_STORES,
  calculateClientShippingFee,
  checkClientPostalPrefectureMatch,
  formatCardExpiryDisplay,
  formatCardNumberDisplay,
  formatPostalCodeDisplay,
  formatYen,
  getClientCardMeta,
  getJstShippingForecast,
  isValidClientCardholder,
  isValidClientEmail,
  isValidClientLuhn,
  isValidClientMobilePhone,
  isValidClientPhone,
  validateClientCardExpiry,
  validateClientDeliveryDate,
} from "../lib/format";
import type {
  AuthUser,
  CartItem,
  CouponResult,
  OrderRecord,
  PaymentMethod,
  SavedCheckoutProfile,
} from "../types";
import { ReceiptView } from "./ReceiptView";

interface CheckoutDialogProps {
  open: boolean;
  items: CartItem[];
  isBuyNow?: boolean;
  appliedCoupon: CouponResult | null;
  acquiredCoupons: string[];
  firstCouponEligible: boolean;
  user: AuthUser | null;
  savedCheckout: SavedCheckoutProfile | null;
  onClose: () => void;
  onApplyCoupon: (coupon: CouponResult | null) => void;
  onOrderComplete: (order: OrderRecord) => void;
  onSavedCheckoutChanged?: (profile: SavedCheckoutProfile | null) => void;
  onNavigateLegal: (path: string) => void;
}

const CARD_BRANDS = ["VISA", "Mastercard", "JCB", "AMEX", "Diners"] as const;
const CHECKOUT_DRAFT_KEY = "monofield_checkout_draft_v2";
const KONBINI_MAX_TOTAL = 300000;

interface CheckoutDraft {
  step?: 1 | 2 | 3;
  name?: string;
  kana?: string;
  email?: string;
  phone?: string;
  postalCode?: string;
  prefecture?: string;
  addressLine1?: string;
  addressLine2?: string;
  deliveryDate?: string;
  deliveryTime?: string;
  giftWrapping?: boolean;
  giftStyle?: string;
  giftMessage?: string;
  paymentMethod?: PaymentMethod;
  installments?: string;
  konbiniStore?: string;
  pointsToUse?: number;
  couponCode?: string;
}

function readCheckoutDraft(): CheckoutDraft | null {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as CheckoutDraft) : null;
  } catch {
    return null;
  }
}

function writeCheckoutDraft(draft: CheckoutDraft): void {
  try {
    sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export function clearCheckoutDraft(): void {
  try {
    sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function CheckoutDialog({
  open,
  items,
  isBuyNow = false,
  appliedCoupon,
  acquiredCoupons,
  firstCouponEligible,
  user,
  savedCheckout,
  onClose,
  onApplyCoupon,
  onOrderComplete,
  onSavedCheckoutChanged,
  onNavigateLegal,
}: CheckoutDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const submittingRef = useRef(false);

  const initialDraft = useMemo(() => readCheckoutDraft(), []);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(
    initialDraft?.step === 2 ? 2 : 1
  );

  // Step 1: Customer & Shipping
  const [name, setName] = useState(initialDraft?.name || "");
  const [kana, setKana] = useState(initialDraft?.kana || "");
  const [email, setEmail] = useState(initialDraft?.email || "");
  const [phone, setPhone] = useState(initialDraft?.phone || "");
  const [postalCode, setPostalCode] = useState(initialDraft?.postalCode || "");
  const [prefecture, setPrefecture] = useState(initialDraft?.prefecture || "東京都");
  const [addressLine1, setAddressLine1] = useState(initialDraft?.addressLine1 || "");
  const [addressLine2, setAddressLine2] = useState(initialDraft?.addressLine2 || "");
  const [deliveryDate, setDeliveryDate] = useState(initialDraft?.deliveryDate || "");
  const [deliveryTime, setDeliveryTime] = useState<string>(initialDraft?.deliveryTime || DELIVERY_TIME_SLOTS[0]);
  const [giftWrapping, setGiftWrapping] = useState(Boolean(initialDraft?.giftWrapping));
  const [giftStyle, setGiftStyle] = useState<string>(initialDraft?.giftStyle || GIFT_STYLES[0]);
  const [giftMessage, setGiftMessage] = useState(initialDraft?.giftMessage || "");
  const [step1Errors, setStep1Errors] = useState<Record<string, string>>({});

  // Step 2: Payment, Points & Opt-in Save (tokenized card vault — NEVER holds raw PAN/CVV!)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initialDraft?.paymentMethod || "credit_card");
  const [cardFormExpanded, setCardFormExpanded] = useState(false);
  const [savedProfileLocked, setSavedProfileLocked] = useState(false);
  const [unlockingSaved, setUnlockingSaved] = useState(false);
  const [unlockError, setUnlockError] = useState("");
  const [savedPaymentToken, setSavedPaymentToken] = useState("");
  const [savedCardBrand, setSavedCardBrand] = useState("");
  const [savedCardLast4, setSavedCardLast4] = useState("");
  const [hasServerSavedAddress, setHasServerSavedAddress] = useState(false);
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardExp, setCardExp] = useState("");
  const [cardCsc, setCardCsc] = useState("");
  const [installments, setInstallments] = useState(initialDraft?.installments || "一括払い");
  const [paypayPhone, setPaypayPhone] = useState("");
  // Konbini initially unselected ("") so user explicitly picks a store!
  const [konbiniStore, setKonbiniStore] = useState<string>(initialDraft?.konbiniStore || "");
  const [pointsToUse, setPointsToUse] = useState<number>(initialDraft?.pointsToUse || 0);
  // Strictly opt-in profile saving (default UNCHECKED)
  const [saveProfile, setSaveProfile] = useState(false);
  const [bankCopied, setBankCopied] = useState(false);

  // Step 3: Legal Consent & Final Review
  const [agreedTerms, setAgreedTerms] = useState(false);

  // Coupon + Email Eligibility
  const [couponInput, setCouponInput] = useState(appliedCoupon?.code || initialDraft?.couponCode || "");
  const [couponMsg, setCouponMsg] = useState("");
  const [emailFirstEligible, setEmailFirstEligible] = useState<boolean>(firstCouponEligible);

  // Submission
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);

  const effectiveFirstEligible = firstCouponEligible && emailFirstEligible;
  const shippingForecast = useMemo(() => getJstShippingForecast(prefecture, postalCode), [prefecture, postalCode]);
  const postalMismatch = useMemo(
    () => checkClientPostalPrefectureMatch(postalCode, prefecture),
    [postalCode, prefecture]
  );

  // Price & fee calculations (100% synced with server/api.ts!)
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discount = appliedCoupon?.valid ? appliedCoupon.discount : 0;
  const userAvailablePoints = user?.points || 0;
  const maxUsablePoints = userAvailablePoints >= 100 ? Math.min(userAvailablePoints, Math.max(0, subtotal - discount)) : 0;
  const effectivePointsUsed =
    pointsToUse >= 100 ? Math.min(pointsToUse, maxUsablePoints) : 0;
  const discountedProductSubtotal = Math.max(0, subtotal - discount - effectivePointsUsed);
  const shippingCalc = useMemo(
    () => calculateClientShippingFee(discountedProductSubtotal, prefecture, postalCode),
    [discountedProductSubtotal, prefecture, postalCode]
  );
  const shippingFee = shippingCalc.fee;
  const giftFee = giftWrapping ? GIFT_WRAPPING_FEE : 0;
  const prePaymentFeeTotal = discountedProductSubtotal + shippingFee + giftFee;
  const konbiniOverLimit = prePaymentFeeTotal + KONBINI_PAYMENT_FEE > KONBINI_MAX_TOTAL;
  const paymentFee = paymentMethod === "konbini" ? KONBINI_PAYMENT_FEE : 0;
  const total = Math.max(0, prePaymentFeeTotal + paymentFee);
  const taxIncluded = Math.floor((total * 10) / 110);
  const pointsEarned = Math.floor(discountedProductSubtotal / 50);

  const usingVaultedCard = Boolean(savedPaymentToken && savedCardLast4 && !cardFormExpanded);
  const cardMeta = usingVaultedCard
    ? {
        brand: savedCardBrand || "クレジットカード",
        expectedLengths: [16],
        cscLength: savedCardBrand === "AMEX" ? 4 : 3,
      }
    : getClientCardMeta(cardNumber);
  const cardDigitsOnly = cardNumber.replace(/\D/g, "");

  // Regenerate idempotencyKey when cart/coupon/points composition changes (stable across retries/double-clicks!)
  const orderFingerprint = useMemo(
    () =>
      JSON.stringify({
        items: items.map((i) => [i.productId, i.variantCode, i.quantity]),
        coupon: appliedCoupon?.valid ? appliedCoupon.code : "",
        points: effectivePointsUsed,
        gift: giftWrapping,
        method: paymentMethod,
      }),
    [items, appliedCoupon?.valid, appliedCoupon?.code, effectivePointsUsed, giftWrapping, paymentMethod]
  );

  useEffect(() => {
    if (!open || step === 4) return;
    setIdempotencyKey(`idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
  }, [open, orderFingerprint]);

  // Persist non-sensitive draft across reload / back / forward
  useEffect(() => {
    if (!open || step === 4) return;
    writeCheckoutDraft({
      step: step === 3 ? 2 : step,
      name,
      kana,
      email,
      phone,
      postalCode,
      prefecture,
      addressLine1,
      addressLine2,
      deliveryDate,
      deliveryTime,
      giftWrapping,
      giftStyle,
      giftMessage,
      paymentMethod,
      installments,
      konbiniStore,
      pointsToUse: effectivePointsUsed,
      couponCode: appliedCoupon?.valid ? (appliedCoupon.code || "") : couponInput,
    });
  }, [
    open,
    step,
    name,
    kana,
    email,
    phone,
    postalCode,
    prefecture,
    addressLine1,
    addressLine2,
    deliveryDate,
    deliveryTime,
    giftWrapping,
    giftStyle,
    giftMessage,
    paymentMethod,
    installments,
    konbiniStore,
    effectivePointsUsed,
    appliedCoupon?.code,
    appliedCoupon?.valid,
    couponInput,
  ]);

  // Reset scroll to top & move focus to step heading on step change
  useEffect(() => {
    if (!open) return;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    window.setTimeout(() => titleRef.current?.focus(), 30);
  }, [step, open]);

  useEffect(() => {
    setEmailFirstEligible(firstCouponEligible);
  }, [firstCouponEligible]);

  // Clear card inputs when switching away from credit_card
  const handleSelectPaymentMethod = (next: PaymentMethod) => {
    if (next === "konbini" && konbiniOverLimit) return;
    if (paymentMethod === "credit_card" && next !== "credit_card") {
      setCardNumber("");
      setCardExp("");
      setCardCsc("");
      setCardFormExpanded(false);
    }
    setPaymentMethod(next);
    setErrorMessage("");
  };

  useEffect(() => {
    const trimmed = email.trim();
    if (!open || !trimmed || !isValidClientEmail(trimmed)) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      checkFirstOrderEligibility(trimmed).then((ok) => {
        if (cancelled) return;
        setEmailFirstEligible(ok);
        if (!ok && appliedCoupon?.code === "FIRST150") {
          onApplyCoupon(null);
          setCouponMsg("ご入力のメールアドレスには過去のご注文履歴があるため、初回限定クーポンを解除しました。");
        }
      });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [email, open]);

  const applyUnlockedSavedProfile = (profile: SavedCheckoutProfile | null, fallbackUser: AuthUser | null) => {
    if (!fallbackUser || !profile) {
      setHasServerSavedAddress(false);
      setSavedPaymentToken("");
      setSavedCardBrand("");
      setSavedCardLast4("");
      return;
    }
    // NEVER auto-fill locked (un-reauthenticated) masked data into inputs!
    if (profile.locked !== false) {
      setSavedProfileLocked(true);
      setHasServerSavedAddress(false);
      setSavedPaymentToken("");
      setSavedCardBrand(profile.cardBrand || "");
      setSavedCardLast4(profile.cardLast4 || "");
      return;
    }
    setSavedProfileLocked(false);
    setName(profile.customerName || fallbackUser.name || "");
    setKana(profile.customerKana || "");
    setEmail(profile.customerEmail || fallbackUser.email || "");
    setPhone(profile.customerPhone || "");
    setPostalCode(profile.postalCode || "");
    setPrefecture(profile.prefecture || "東京都");
    setAddressLine1(profile.addressLine1 || "");
    setAddressLine2(profile.addressLine2 || "");
    setDeliveryTime(profile.deliveryTime || DELIVERY_TIME_SLOTS[0]);
    if (profile.paymentMethod) setPaymentMethod(profile.paymentMethod);

    setCardNumber("");
    setCardName(profile.cardName || "");
    setCardExp(profile.cardExp || "");
    setCardCsc(""); // CVV/CSC is NEVER stored
    setInstallments(profile.cardInstallments || "一括払い");
    setPaypayPhone(profile.paypayPhone || "");
    if (profile.konbiniStore) setKonbiniStore(profile.konbiniStore);

    setSavedPaymentToken(profile.paymentToken || "");
    setSavedCardBrand(profile.cardBrand || "");
    setSavedCardLast4(profile.cardLast4 || "");
    const addrComplete = Boolean(profile.customerName && profile.postalCode && profile.addressLine1 && profile.customerPhone);
    setHasServerSavedAddress(addrComplete);
    setCardFormExpanded(false);
  };

  const handleUnlockSavedProfile = async () => {
    if (!user || unlockingSaved) return;
    setUnlockingSaved(true);
    setUnlockError("");
    try {
      const reauth = await reauthenticateWithGoogleFirebase();
      if (!reauth.ok) {
        setUnlockError(reauth.error || "Google再認証に失敗しました。");
        return;
      }
      const revealed = await fetchSavedCheckoutApi(true);
      if (revealed) {
        applyUnlockedSavedProfile(revealed, user);
        onSavedCheckoutChanged?.(revealed);
      } else {
        setSavedProfileLocked(false);
        setUnlockError("保存済みのお届け先・決済情報はまだ登録されていません。");
      }
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "保存済み情報の呼び出しに失敗しました。");
    } finally {
      setUnlockingSaved(false);
    }
  };

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      const draft = readCheckoutDraft();
      setStep(draft?.step === 2 && draft.name && draft.email && draft.addressLine1 ? 2 : 1);
      setErrorMessage("");
      setUnlockError("");
      setStep1Errors({});
      setCouponMsg("");
      setAgreedTerms(false);
      setSaveProfile(false);
      setCompletedOrder(null);
      setCouponInput(appliedCoupon?.code || draft?.couponCode || "");
      setIdempotencyKey(`idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
      if (user) {
        if (savedCheckout && savedCheckout.locked === false) {
          applyUnlockedSavedProfile(savedCheckout, user);
        } else {
          setSavedProfileLocked(Boolean(savedCheckout));
          setHasServerSavedAddress(false);
          setSavedPaymentToken("");
          setSavedCardBrand(savedCheckout?.cardBrand || "");
          setSavedCardLast4(savedCheckout?.cardLast4 || "");
          setCardFormExpanded(false);
        }
      } else {
        setSavedProfileLocked(false);
        setHasServerSavedAddress(false);
        setSavedPaymentToken("");
        setSavedCardBrand("");
        setSavedCardLast4("");
        setCardFormExpanded(false);
        setPointsToUse(0);
      }
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, user, savedCheckout]);

  const handleRequestClose = () => {
    if (step !== 4 && (name.trim() || addressLine1.trim() || cardNumber.trim())) {
      const ok = window.confirm("ご購入手続きを中断して閉じますか？（お届け先の下書きは同一タブ内で保持されます）");
      if (!ok) return;
    }
    onClose();
  };

  const handleStep1Submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage("");
    const errs: Record<string, string> = {};
    if (!name.trim()) errs["co-name"] = "お名前を入力してください。";
    if (!kana.trim()) errs["co-kana"] = "フリガナを入力してください。";
    else if (!/^[ァ-ヶぁ-んー・\s　]+$/.test(kana.trim())) {
      errs["co-kana"] = "フリガナはカタカナまたはひらがなで入力してください。";
    }
    if (!isValidClientEmail(email.trim())) {
      errs["co-email"] = "有効なメールアドレス（半角英数・例：taro@example.jp）を入力してください。";
    }
    if (!isValidClientPhone(phone.trim())) {
      errs["co-phone"] = "有効な日本国内の電話番号（0から始まる10〜11桁・半角数字）を入力してください。";
    }
    if (!/^\d{3}-\d{4}$/.test(formatPostalCodeDisplay(postalCode))) {
      errs["co-postal"] = "7桁の郵便番号を入力してください（例：150-0002）。";
    }
    if (!addressLine1.trim()) {
      errs["co-addr1"] = "市区町村・番地を入力してください。";
    }
    if (deliveryDate.trim()) {
      const dateErr = validateClientDeliveryDate(deliveryDate, prefecture, postalCode);
      if (dateErr) errs["co-date"] = dateErr;
    }

    setStep1Errors(errs);
    const firstKey = Object.keys(errs)[0];
    if (firstKey) {
      document.getElementById(firstKey)?.focus();
      return;
    }

    setPostalCode(formatPostalCodeDisplay(postalCode));
    setStep(2);
    setCardFormExpanded(false);
  };

  const handleStep2Continue = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage("");

    if (pointsToUse > 0 && pointsToUse < 100) {
      setErrorMessage("ポイント利用は100pt以上（1pt単位）からご利用いただけます。");
      return;
    }
    if (pointsToUse > maxUsablePoints) {
      setErrorMessage(`利用可能ポイントの上限（${maxUsablePoints} pt）を超えています。`);
      return;
    }

    if (paymentMethod === "credit_card") {
      if (usingVaultedCard) {
        const expErr = validateClientCardExpiry(cardExp);
        if (expErr) {
          setCardFormExpanded(true);
          setErrorMessage(`登録カードの有効期限が切れています（${expErr}）。新しいカードをご入力ください。`);
          return;
        }
        const cscRe = new RegExp(`^\\d{${cardMeta.cscLength}}$`);
        if (!cscRe.test(cardCsc.trim())) {
          setErrorMessage(
            cardMeta.cscLength === 4
              ? "American Express のセキュリティコード（カード表面4桁の半角数字）を入力してください。"
              : "セキュリティコード（カード裏面3桁の半角数字）を入力してください。"
          );
          document.getElementById("cc-csc-saved")?.focus();
          return;
        }
      } else {
        if (!cardFormExpanded) {
          setCardFormExpanded(true);
          setErrorMessage("クレジットカード情報を入力してください。");
          return;
        }
        const digits = cardNumber.replace(/\D/g, "");
        if (!cardMeta.expectedLengths.includes(digits.length)) {
          setCardFormExpanded(true);
          setErrorMessage(
            cardMeta.brand === "AMEX"
              ? "American Express のカード番号は15桁の半角数字で入力してください。"
              : cardMeta.brand === "Diners"
                ? "Diners Club のカード番号は14桁（または16桁）の半角数字で入力してください。"
                : "カード番号は16桁の半角数字で入力してください（AMEXは15桁・Dinersは14桁）。"
          );
          return;
        }
        if (!isValidClientLuhn(digits)) {
          setCardFormExpanded(true);
          setErrorMessage("カード番号の入力誤り（チェックディジット不一致）が検出されました。番号をご確認ください。");
          return;
        }
        const expErr = validateClientCardExpiry(cardExp);
        if (expErr) {
          setCardFormExpanded(true);
          setErrorMessage(expErr);
          return;
        }
        const cscRe = new RegExp(`^\\d{${cardMeta.cscLength}}$`);
        if (!cscRe.test(cardCsc.trim())) {
          setErrorMessage(
            cardMeta.cscLength === 4
              ? "American Express のセキュリティコード（カード表面4桁の半角数字）を入力してください。"
              : "セキュリティコード（カード裏面3桁の半角数字）を入力してください。"
          );
          document.getElementById("cc-csc")?.focus();
          return;
        }
        if (!isValidClientCardholder(cardName)) {
          setCardFormExpanded(true);
          setErrorMessage("カード名義人はローマ字（例：TARO YAMADA）または全角カタカナで入力してください。");
          return;
        }
      }
      if (["3回払い", "6回払い", "12回払い", "リボ払い"].includes(installments) && total < 3000) {
        setErrorMessage("3回以上の分割払い・リボ払いはご請求合計が税込3,000円以上のご注文でご利用いただけます。");
        return;
      }
    }

    if (paymentMethod === "paypay") {
      if (!isValidClientMobilePhone(paypayPhone.trim())) {
        setErrorMessage("PayPay決済にはご登録携帯電話番号（070/080/090から始まる11桁）の入力が必要です。");
        document.getElementById("paypay-phone")?.focus();
        return;
      }
    }

    if (paymentMethod === "konbini") {
      if (konbiniOverLimit) {
        setErrorMessage("コンビニ支払いは税込300,000円以下のご注文でご利用いただけます。");
        return;
      }
      if (!konbiniStore) {
        setErrorMessage("お支払い先のコンビニエンスストアを選択してください。");
        return;
      }
    }

    setStep(3);
  };

  const handleApplyCoupon = async (codeRaw: string) => {
    const code = codeRaw.trim().toUpperCase();
    if (!code) {
      setCouponMsg("クーポンコードを入力してください。");
      return;
    }
    setCouponMsg("");
    const res = await validateCoupon(code, subtotal, email || user?.email);
    if (res.valid) {
      onApplyCoupon(res);
      setCouponInput(code);
      setCouponMsg(res.message);
    } else {
      setCouponMsg(res.message);
    }
  };

  const handleFinalSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMessage("");
    if (!agreedTerms) {
      setErrorMessage("ご利用規約・特定商取引法に基づく表記・プライバシーポリシーへの同意が必要です。");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      let paymentTokenForOrder: string | undefined;
      if (paymentMethod === "credit_card") {
        if (usingVaultedCard) {
          paymentTokenForOrder = savedPaymentToken;
        } else {
          // Always tokenize via payment gateway endpoint FIRST — NEVER transmit raw cardNumber/CVV to /api/orders!
          const tok = await tokenizePaymentCardApi({
            cardNumber,
            cardName,
            cardExp,
            cardCsc,
            vault: false,
          });
          paymentTokenForOrder = tok.paymentToken;
        }
      }

      const order = await createOrder({
        idempotencyKey,
        items: items.map((i) => ({
          productId: i.productId,
          variantCode: i.variantCode,
          variantLabel: i.variantLabel,
          quantity: i.quantity,
        })),
        customer: {
          name: name.trim(),
          kana: kana.trim(),
          email: email.trim(),
          phone: phone.trim(),
          postalCode: formatPostalCodeDisplay(postalCode),
          prefecture,
          addressLine1: addressLine1.trim(),
          addressLine2: addressLine2.trim(),
        },
        delivery: {
          date: deliveryDate,
          time: deliveryTime,
          giftWrapping,
          giftStyle: giftWrapping ? giftStyle : undefined,
          giftMessage: giftWrapping && giftMessage.trim() ? giftMessage.trim() : undefined,
        },
        couponCode: appliedCoupon?.valid && appliedCoupon.code ? appliedCoupon.code : undefined,
        pointsToUse: effectivePointsUsed > 0 ? effectivePointsUsed : undefined,
        saveProfile: user ? saveProfile : false,
        payment: {
          method: paymentMethod,
          paymentToken: paymentMethod === "credit_card" ? paymentTokenForOrder : undefined,
          cardName: paymentMethod === "credit_card" ? cardName : undefined,
          cardExp: paymentMethod === "credit_card" ? cardExp : undefined,
          installments: paymentMethod === "credit_card" ? installments : undefined,
          paypayPhone: paymentMethod === "paypay" ? paypayPhone : undefined,
          konbiniStore: paymentMethod === "konbini" ? konbiniStore : undefined,
        },
      });

      clearCheckoutDraft();
      setCardCsc("");
      setCardNumber("");
      setCardExp("");
      if (user && saveProfile && onSavedCheckoutChanged) {
        fetchSavedCheckoutApi(false).then((latest) => onSavedCheckoutChanged(latest)).catch(() => {});
      }
      setCompletedOrder(order);
      setStep(4);
      onOrderComplete(order);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "注文の確定に失敗しました。");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const installmentPreview = useMemo(() => {
    const map: Record<string, number> = { "2回払い": 2, "3回払い": 3, "6回払い": 6, "12回払い": 12 };
    const n = map[installments];
    if (!n) return null;
    return `目安：約 ${formatYen(Math.ceil(total / n))}/回 × ${n}回（別途カード会社所定手数料）`;
  }, [installments, total]);

  const activeCardLast4 = usingVaultedCard ? savedCardLast4 : cardDigitsOnly.slice(-4);
  const paymentMethodLabel =
    paymentMethod === "credit_card"
      ? `クレジットカード決済（${cardMeta.brand || "カード"} 末尾 ${activeCardLast4}・トークン決済 / ${installments}）`
      : paymentMethod === "paypay"
        ? `PayPayオンライン決済（${paypayPhone}）`
        : paymentMethod === "bank_transfer"
          ? `銀行振込（${COMPANY.bankTransfer.bankName} ${COMPANY.bankTransfer.branchName}）`
          : `コンビニ支払い（${konbiniStore || "未選択"}・手数料+¥220）`;

  return (
    <dialog
      ref={dialogRef}
      id="checkout-modal-dialog"
      className="modal-dialog"
      aria-labelledby="checkout-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        handleRequestClose();
      }}
    >
      <div className="dialog-header no-print">
        <h2 ref={titleRef} tabIndex={-1} id="checkout-modal-title" className="dialog-title">
          {step === 1 && `ご購入手続き${isBuyNow ? "（今すぐ購入）" : ""} — 1. お届け先・配送指定`}
          {step === 2 && "ご購入手続き — 2. お支払い方法・ポイント利用"}
          {step === 3 && "ご購入手続き — 3. ご注文内容の最終確認"}
          {step === 4 && "ご注文が完了しました"}
        </h2>
        <button type="button" className="dialog-close-btn" onClick={handleRequestClose} aria-label="ご購入手続きを閉じる">
          ×
        </button>
      </div>

      {/* Clickable Step Progress Bar with Non-Color Icons */}
      <div className="checkout-steps-bar no-print" aria-label="ご購入ステップ">
        <button
          type="button"
          className={`checkout-step-item ${step === 1 ? "active" : "done"}`}
          disabled={step === 4 || step === 1}
          onClick={() => step < 4 && setStep(1)}
        >
          <span>{step > 1 ? "✓" : "1"}</span> お届け先・配送
        </button>
        <button
          type="button"
          className={`checkout-step-item ${step === 2 ? "active" : step > 2 ? "done" : ""}`}
          disabled={step === 4 || step <= 2}
          onClick={() => step === 3 && setStep(2)}
        >
          <span>{step > 2 ? "✓" : "2"}</span> お支払い・ポイント
        </button>
        <div className={`checkout-step-item ${step === 3 ? "active" : step > 3 ? "done" : ""}`}>
          <span>{step > 3 ? "✓" : "3"}</span> 最終確認・確定
        </div>
        <div className={`checkout-step-item ${step === 4 ? "active" : ""}`}>
          <span>4</span> 完了・領収書
        </div>
      </div>

      <div ref={bodyRef} className="dialog-body">
        {step !== 4 && items.length === 0 ? (
          <div style={{ padding: "3rem 1rem", textAlign: "center", color: "var(--ink-muted)" }}>
            <p style={{ marginBottom: "1rem" }}>対象商品が入っていないため、ご購入手続きを開始できません。</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              オンラインストアで商品を選ぶ
            </button>
          </div>
        ) : step === 4 && completedOrder ? (
          <div>
            <div className="alert-box success no-print" style={{ marginBottom: "1.25rem" }}>
              ご注文を承りました。確認メール2通を <strong>{completedOrder.customer.email}</strong> 宛にお送りしました。ご注文番号（
              <strong className="mono">{completedOrder.orderNumber}</strong>
              ）は「ご注文照会」ページでいつでもご確認いただけます。
            </div>
            <ReceiptView
              order={completedOrder}
              showPrintButton
              onOrderUpdated={(updated) => setCompletedOrder(updated)}
              onNavigate={(p) => {
                onClose();
                onNavigateLegal(p);
              }}
            />
            <div className="no-print" style={{ marginTop: "1.25rem", display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onClose();
                  onNavigateLegal("/orders");
                }}
              >
                ご注文照会ページへ
              </button>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                ストアへ戻る
              </button>
            </div>
          </div>
        ) : (
          <div className="checkout-grid">
            <div>
              {/* STEP 1: Shipping & Delivery */}
              {step === 1 && (
                <form id="checkout-step1-form" onSubmit={handleStep1Submit} className="checkout-card" noValidate>
                  <h3>お客様情報・お届け先</h3>

                  {user && savedProfileLocked && !hasServerSavedAddress && (
                    <div
                      className="alert-box"
                      style={{
                        marginBottom: "1rem",
                        fontSize: "12.5px",
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "0.6rem",
                      }}
                    >
                      <span>
                        <strong>保存済みお届け先・登録カード（保護ロック中）</strong>
                        <br />
                        セキュリティ保護のため、保存済みの個人情報・決済トークンの呼び出しにはGoogle再認証（10分間有効）が必要です。
                      </span>
                      <button
                        type="button"
                        id="checkout-reauth-unlock-btn"
                        className="btn btn-secondary btn-sm"
                        disabled={unlockingSaved}
                        onClick={handleUnlockSavedProfile}
                      >
                        {unlockingSaved ? "Google再認証中..." : "Google再認証して呼び出す"}
                      </button>
                    </div>
                  )}

                  {unlockError && (
                    <div className="alert-box error" role="alert" style={{ marginBottom: "1rem", fontSize: "12.5px" }}>
                      {unlockError}
                    </div>
                  )}

                  {user && hasServerSavedAddress && (
                    <div className="alert-box success" style={{ marginBottom: "1rem", fontSize: "12.5px" }}>
                      <strong>Google再認証済み：保存済みお届け先を入力しました</strong>（{user.email}）
                    </div>
                  )}

                  {Object.keys(step1Errors).length > 0 && (
                    <div className="alert-box error" role="alert" aria-live="assertive" style={{ marginBottom: "1rem" }}>
                      入力内容に不備があります。赤字の項目をご確認ください。
                    </div>
                  )}

                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="co-name">お名前 <span className="req-badge">必須</span></label>
                      <span id="co-name-hint" className="field-hint">フルネームでご入力ください</span>
                      <input
                        id="co-name"
                        type="text"
                        required
                        autoComplete="name"
                        enterKeyHint="next"
                        placeholder="山田 太郎"
                        aria-invalid={Boolean(step1Errors["co-name"])}
                        aria-describedby={step1Errors["co-name"] ? "co-name-error" : "co-name-hint"}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (step1Errors["co-name"]) setStep1Errors((p) => { const n = { ...p }; delete n["co-name"]; return n; });
                        }}
                      />
                      {step1Errors["co-name"] && <div id="co-name-error" className="field-error visible" role="alert">{step1Errors["co-name"]}</div>}
                    </div>

                    <div className="field">
                      <label htmlFor="co-kana">フリガナ <span className="req-badge">必須</span></label>
                      <span id="co-kana-hint" className="field-hint">全角カタカナ（振込名義照合に使用）</span>
                      <input
                        id="co-kana"
                        type="text"
                        required
                        enterKeyHint="next"
                        placeholder="ヤマダ タロウ"
                        aria-invalid={Boolean(step1Errors["co-kana"])}
                        aria-describedby={step1Errors["co-kana"] ? "co-kana-error" : "co-kana-hint"}
                        value={kana}
                        onChange={(e) => {
                          setKana(e.target.value);
                          if (step1Errors["co-kana"]) setStep1Errors((p) => { const n = { ...p }; delete n["co-kana"]; return n; });
                        }}
                      />
                      {step1Errors["co-kana"] && <div id="co-kana-error" className="field-error visible" role="alert">{step1Errors["co-kana"]}</div>}
                    </div>

                    <div className="field">
                      <label htmlFor="co-email">メールアドレス <span className="req-badge">必須</span></label>
                      <span id="co-email-hint" className="field-hint">詳細明細書と返品・保証案内の2通が届きます</span>
                      <input
                        id="co-email"
                        type="email"
                        required
                        autoComplete="email"
                        enterKeyHint="next"
                        placeholder="taro@example.jp"
                        aria-invalid={Boolean(step1Errors["co-email"])}
                        aria-describedby={step1Errors["co-email"] ? "co-email-error" : "co-email-hint"}
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (step1Errors["co-email"]) setStep1Errors((p) => { const n = { ...p }; delete n["co-email"]; return n; });
                        }}
                      />
                      {step1Errors["co-email"] && <div id="co-email-error" className="field-error visible" role="alert">{step1Errors["co-email"]}</div>}
                    </div>

                    <div className="field">
                      <label htmlFor="co-phone">電話番号 <span className="req-badge">必須</span></label>
                      <span id="co-phone-hint" className="field-hint">国内電話番号（0から始まる10〜11桁）</span>
                      <input
                        id="co-phone"
                        type="tel"
                        required
                        autoComplete="tel"
                        inputMode="tel"
                        enterKeyHint="next"
                        placeholder="090-1234-5678"
                        aria-invalid={Boolean(step1Errors["co-phone"])}
                        aria-describedby={step1Errors["co-phone"] ? "co-phone-error" : "co-phone-hint"}
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (step1Errors["co-phone"]) setStep1Errors((p) => { const n = { ...p }; delete n["co-phone"]; return n; });
                        }}
                      />
                      {step1Errors["co-phone"] && <div id="co-phone-error" className="field-error visible" role="alert">{step1Errors["co-phone"]}</div>}
                    </div>

                    <div className="field">
                      <label htmlFor="co-postal">郵便番号 <span className="req-badge">必須</span></label>
                      <span id="co-postal-hint" className="field-hint">7桁入力でハイフン自動整形（離島送料判定あり）</span>
                      <input
                        id="co-postal"
                        type="text"
                        required
                        autoComplete="shipping postal-code"
                        inputMode="numeric"
                        enterKeyHint="next"
                        maxLength={8}
                        placeholder="150-0002"
                        aria-invalid={Boolean(step1Errors["co-postal"])}
                        aria-describedby={step1Errors["co-postal"] ? "co-postal-error" : "co-postal-hint"}
                        value={postalCode}
                        onChange={(e) => {
                          setPostalCode(formatPostalCodeDisplay(e.target.value));
                          if (step1Errors["co-postal"]) setStep1Errors((p) => { const n = { ...p }; delete n["co-postal"]; return n; });
                        }}
                      />
                      {step1Errors["co-postal"] && <div id="co-postal-error" className="field-error visible" role="alert">{step1Errors["co-postal"]}</div>}
                    </div>

                    <div className="field">
                      <label htmlFor="co-pref">都道府県 <span className="req-badge">必須</span></label>
                      <span id="co-pref-hint" className="field-hint">割引後¥3,000以上は沖縄・離島含め全国送料無料</span>
                      <select
                        id="co-pref"
                        required
                        autoComplete="shipping address-level1"
                        value={prefecture}
                        onChange={(e) => setPrefecture(e.target.value)}
                      >
                        {JAPAN_PREFECTURES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>

                    {!postalMismatch.matched && postalMismatch.expected && (
                      <div className="field field-full">
                        <div className="alert-box" role="status" style={{ background: "#fffbeb", borderColor: "#f59e0b", color: "#92400e", fontSize: "12.5px" }}>
                          ご注意：郵便番号「{postalCode}」は通常「{postalMismatch.expected.join(" / ")}」のエリアです。都道府県（{prefecture}）にお間違いがないかご確認ください。
                        </div>
                      </div>
                    )}

                    <div className="field field-full">
                      <label htmlFor="co-addr1">市区町村・番地 <span className="req-badge">必須</span></label>
                      <input
                        id="co-addr1"
                        type="text"
                        required
                        autoComplete="shipping address-line1"
                        enterKeyHint="next"
                        placeholder="渋谷区神宮前3-12-5"
                        aria-invalid={Boolean(step1Errors["co-addr1"])}
                        aria-describedby={step1Errors["co-addr1"] ? "co-addr1-error" : undefined}
                        value={addressLine1}
                        onChange={(e) => {
                          setAddressLine1(e.target.value);
                          if (step1Errors["co-addr1"]) setStep1Errors((p) => { const n = { ...p }; delete n["co-addr1"]; return n; });
                        }}
                      />
                      {step1Errors["co-addr1"] && <div id="co-addr1-error" className="field-error visible" role="alert">{step1Errors["co-addr1"]}</div>}
                    </div>

                    <div className="field field-full">
                      <label htmlFor="co-addr2">建物名・部屋番号（任意）</label>
                      <input
                        id="co-addr2"
                        type="text"
                        autoComplete="shipping address-line2"
                        enterKeyHint="done"
                        placeholder="パークサイド神宮前 302"
                        value={addressLine2}
                        onChange={(e) => setAddressLine2(e.target.value)}
                      />
                    </div>
                  </div>

                  <h3 style={{ marginTop: "1.5rem" }}>配送日時・ギフトオプション</h3>
                  <div style={{ fontSize: "12px", color: "var(--ink-secondary)", background: "var(--bg-paper)", padding: "0.65rem 0.85rem", border: "1px solid var(--border-hairline)", marginBottom: "0.85rem", lineHeight: 1.65 }}>
                    <strong>{shippingForecast.shipHeadline}</strong>（{shippingForecast.arrivalRangeLabel}）
                    <br />
                    {shippingForecast.cancelDeadlineLabel}
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="co-date">お届け希望日（任意）</label>
                      <span id="co-date-hint" className="field-hint">
                        選択可能範囲：{shippingForecast.minDeliveryDateIso} 〜 {shippingForecast.maxDeliveryDateIso}（12/29〜1/3指定不可）
                      </span>
                      <input
                        id="co-date"
                        type="date"
                        min={shippingForecast.minDeliveryDateIso}
                        max={shippingForecast.maxDeliveryDateIso}
                        aria-invalid={Boolean(step1Errors["co-date"])}
                        aria-describedby={step1Errors["co-date"] ? "co-date-error" : "co-date-hint"}
                        value={deliveryDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDeliveryDate(val);
                          if (!val) setDeliveryTime(DELIVERY_TIME_SLOTS[0]);
                          const err = val ? validateClientDeliveryDate(val, prefecture, postalCode) : null;
                          setStep1Errors((prev) => {
                            const next = { ...prev };
                            if (err) next["co-date"] = err;
                            else delete next["co-date"];
                            return next;
                          });
                        }}
                      />
                      {step1Errors["co-date"] && <div id="co-date-error" className="field-error visible" role="alert">{step1Errors["co-date"]}</div>}
                    </div>

                    <div className="field">
                      <label htmlFor="co-time">お届け希望時間帯</label>
                      <span id="co-time-hint" className="field-hint">ヤマト運輸 宅急便</span>
                      <select id="co-time" value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)}>
                        {DELIVERY_TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>{slot}</option>
                        ))}
                      </select>
                    </div>

                    <div className="field field-full">
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem", padding: "0.8rem 0.95rem", border: "1px solid var(--border-hairline)", background: "var(--bg-paper)", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={giftWrapping}
                          onChange={(e) => setGiftWrapping(e.target.checked)}
                          style={{ width: "auto", marginTop: "0.2rem" }}
                        />
                        <span>
                          <strong>Mono FIELD ギフト梱包（+¥550 税込）</strong>
                          <span style={{ display: "block", fontSize: "12px", color: "var(--ink-muted)", fontWeight: 400 }}>
                            金額記載のない納品書を同梱し、専用のギフト包装にてお届けします。
                          </span>
                        </span>
                      </label>
                    </div>

                    {giftWrapping && (
                      <>
                        <div className="field">
                          <label htmlFor="co-gift-style">ギフト包装の種類</label>
                          <select id="co-gift-style" value={giftStyle} onChange={(e) => setGiftStyle(e.target.value)}>
                            {GIFT_STYLES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor="co-gift-msg">メッセージカード文面（任意・120文字以内）</label>
                          <input
                            id="co-gift-msg"
                            type="text"
                            maxLength={120}
                            placeholder="例：お誕生日おめでとうございます！"
                            value={giftMessage}
                            onChange={(e) => setGiftMessage(e.target.value)}
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div style={{ marginTop: "1.5rem", display: "flex", justifyContent: "flex-end" }}>
                    <button type="submit" id="checkout-to-payment-btn" className="btn btn-primary">
                      お支払い方法・ポイント利用へ進む
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: Payment & Points */}
              {step === 2 && (
                <form id="checkout-step2-form" onSubmit={handleStep2Continue} className="checkout-card" noValidate>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                    <h3 style={{ margin: 0 }}>お支払い方法を選択</h3>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(1)}>
                      お届け先を修正
                    </button>
                  </div>

                  {/* Points Redemption (Authenticated Users) */}
                  {user && (
                    <div style={{ border: "1px solid var(--border-hairline)", background: "var(--bg-paper)", padding: "0.85rem 1rem", marginBottom: "1rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                        <strong style={{ fontSize: "13px" }}>
                          Mono FIELD ポイント利用（保有：<span className="mono">{userAvailablePoints.toLocaleString("ja-JP")} pt</span>）
                        </strong>
                        <span style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>1pt＝¥1（100pt以上・1pt単位）</span>
                      </div>
                      {maxUsablePoints >= 100 ? (
                        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginTop: "0.55rem", flexWrap: "wrap" }}>
                          <label htmlFor="co-points" className="visually-hidden">利用ポイント数</label>
                          <input
                            id="co-points"
                            type="number"
                            min={0}
                            max={maxUsablePoints}
                            value={pointsToUse}
                            onChange={(e) => setPointsToUse(Math.max(0, Math.min(maxUsablePoints, Math.floor(Number(e.target.value) || 0))))}
                            style={{ width: "130px", border: "1px solid var(--border-strong)", padding: "0.4rem 0.6rem" }}
                          />
                          <span style={{ fontSize: "12.5px" }}>pt 利用</span>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPointsToUse(maxUsablePoints)}>
                            全額使う（{maxUsablePoints}pt）
                          </button>
                          {pointsToUse > 0 && (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPointsToUse(0)}>
                              使わない
                            </button>
                          )}
                        </div>
                      ) : (
                        <p style={{ margin: "0.4rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
                          ※100pt以上貯まると1pt単位でご利用いただけます。
                        </p>
                      )}
                    </div>
                  )}

                  <div className="payment-methods-list" role="radiogroup" aria-label="お支払い方法">
                    {/* 1. Credit Card */}
                    <div className={`payment-option ${paymentMethod === "credit_card" ? "selected" : ""}`}>
                      <label className="payment-option-header">
                        <span className="payment-option-left">
                          <input
                            type="radio"
                            name="payment_method"
                            value="credit_card"
                            checked={paymentMethod === "credit_card"}
                            onChange={() => handleSelectPaymentMethod("credit_card")}
                          />
                          <span>
                            <span className="payment-option-title" style={{ display: "block" }}>クレジットカード決済（トークン方式）</span>
                            <span className="payment-option-sub">一括払い無料 ／ カード番号・CVV非保持トークン決済</span>
                          </span>
                        </span>
                        <span className="card-brands-row">
                          {CARD_BRANDS.map((b) => (
                            <span key={b} className={`brand-chip ${cardMeta.brand === b ? "active" : ""}`}>{b}</span>
                          ))}
                        </span>
                      </label>

                      {paymentMethod === "credit_card" && (
                        <div className="payment-option-panel">
                          {usingVaultedCard ? (
                            <div style={{ paddingTop: "0.8rem" }}>
                              <div className="saved-card-box">
                                <div>
                                  <div className="eyebrow" style={{ color: "var(--accent-moss)" }}>VAULTED PAYMENT TOKEN</div>
                                  <div className="mono" style={{ fontWeight: 600, fontSize: "14px", marginTop: "0.2rem" }}>
                                    {savedCardBrand || "クレジットカード"} •••• •••• •••• {savedCardLast4}
                                  </div>
                                  <div style={{ fontSize: "12px", color: "var(--ink-secondary)", marginTop: "0.2rem" }}>
                                    名義：{cardName} ／ 有効期限：<span className="mono">{cardExp}</span> ／ {installments}
                                  </div>
                                </div>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCardFormExpanded(true)}>
                                  別のカードを使う
                                </button>
                              </div>
                              <div className="field" style={{ marginTop: "0.75rem", maxWidth: "260px" }}>
                                <label htmlFor="cc-csc-saved">
                                  セキュリティコード（{cardMeta.cscLength}桁） <span className="req-badge">必須</span>
                                </label>
                                <span id="cc-csc-saved-hint" className="field-hint">セキュリティコードは非保持のため都度ご入力ください</span>
                                <input
                                  id="cc-csc-saved"
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="cc-csc"
                                  enterKeyHint="done"
                                  maxLength={cardMeta.cscLength}
                                  placeholder={cardMeta.cscLength === 4 ? "1234" : "123"}
                                  aria-describedby="cc-csc-saved-hint"
                                  value={cardCsc}
                                  onChange={(e) => setCardCsc(e.target.value.replace(/\D/g, "").slice(0, cardMeta.cscLength))}
                                />
                              </div>
                            </div>
                          ) : !cardFormExpanded ? (
                            <div style={{ paddingTop: "0.75rem" }}>
                              <p style={{ margin: "0 0 0.75rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                                決済代行トークン方式により、カード番号およびセキュリティコード（CVV/CVC/CID）は当社データベースへ一切保存しません。
                              </p>
                              {user && savedProfileLocked && savedCardLast4 && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  style={{ marginBottom: "0.6rem", marginRight: "0.5rem" }}
                                  disabled={unlockingSaved}
                                  onClick={handleUnlockSavedProfile}
                                >
                                  {unlockingSaved
                                    ? "Google再認証中..."
                                    : `Google再認証して登録カード（${savedCardBrand || "カード"} 末尾${savedCardLast4}）を使う`}
                                </button>
                              )}
                              <button
                                type="button"
                                id="open-credit-card-input-btn"
                                className="btn btn-primary btn-block"
                                onClick={() => {
                                  setCardFormExpanded(true);
                                  setErrorMessage("");
                                }}
                              >
                                クレジットカード情報を入力する
                              </button>
                            </div>
                          ) : (
                            <div style={{ paddingTop: "0.85rem" }}>
                              <div className="form-grid">
                                <div className="field field-full">
                                  <label htmlFor="cc-number">カード番号 <span className="req-badge">必須</span></label>
                                  <span id="cc-number-hint" className="field-hint">
                                    16桁の半角数字（AMEX 15桁 / Diners 14桁）— 決済時のみ一時トークン化されます
                                  </span>
                                  <input
                                    id="cc-number"
                                    type="text"
                                    autoComplete="cc-number"
                                    inputMode="numeric"
                                    enterKeyHint="next"
                                    maxLength={19}
                                    required
                                    placeholder="4000 1234 5678 9012"
                                    aria-describedby="cc-number-hint"
                                    value={cardNumber}
                                    onChange={(e) => setCardNumber(formatCardNumberDisplay(e.target.value))}
                                  />
                                </div>

                                <div className="field field-full">
                                  <label htmlFor="cc-name">カード名義人 <span className="req-badge">必須</span></label>
                                  <span id="cc-name-hint" className="field-hint">ローマ字表記（例：TARO YAMADA）または全角カタカナ</span>
                                  <input
                                    id="cc-name"
                                    type="text"
                                    autoComplete="cc-name"
                                    enterKeyHint="next"
                                    required
                                    placeholder="TARO YAMADA"
                                    aria-describedby="cc-name-hint"
                                    value={cardName}
                                    onChange={(e) => setCardName(e.target.value)}
                                  />
                                </div>

                                <div className="field">
                                  <label htmlFor="cc-exp">有効期限（MM/YY） <span className="req-badge">必須</span></label>
                                  <span id="cc-exp-hint" className="field-hint">形式：月2桁/年2桁（例：08/29）</span>
                                  <input
                                    id="cc-exp"
                                    type="text"
                                    autoComplete="cc-exp"
                                    inputMode="numeric"
                                    enterKeyHint="next"
                                    maxLength={5}
                                    required
                                    placeholder="08/29"
                                    aria-describedby="cc-exp-hint"
                                    value={cardExp}
                                    onChange={(e) => setCardExp(formatCardExpiryDisplay(e.target.value))}
                                  />
                                </div>

                                <div className="field">
                                  <label htmlFor="cc-csc">
                                    セキュリティコード（{cardMeta.cscLength}桁） <span className="req-badge">必須</span>
                                  </label>
                                  <span id="cc-csc-hint" className="field-hint">
                                    {cardMeta.cscLength === 4 ? "AMEXカード表面の4桁" : "カード裏面の3桁"}（完全非保存）
                                  </span>
                                  <input
                                    id="cc-csc"
                                    type="text"
                                    autoComplete="cc-csc"
                                    inputMode="numeric"
                                    enterKeyHint="done"
                                    maxLength={cardMeta.cscLength}
                                    required
                                    placeholder={cardMeta.cscLength === 4 ? "1234" : "123"}
                                    aria-describedby="cc-csc-hint"
                                    value={cardCsc}
                                    onChange={(e) => setCardCsc(e.target.value.replace(/\D/g, "").slice(0, cardMeta.cscLength))}
                                  />
                                </div>

                                <div className="field field-full">
                                  <label htmlFor="cc-installments">お支払い回数</label>
                                  <select id="cc-installments" value={installments} onChange={(e) => setInstallments(e.target.value)}>
                                    <option value="一括払い">一括払い（手数料無料）</option>
                                    <option value="2回払い">2回払い</option>
                                    <option value="3回払い" disabled={total < 3000}>3回払い{total < 3000 ? "（¥3,000以上）" : ""}</option>
                                    <option value="6回払い" disabled={total < 3000}>6回払い{total < 3000 ? "（¥3,000以上）" : ""}</option>
                                    <option value="12回払い" disabled={total < 3000}>12回払い{total < 3000 ? "（¥3,000以上）" : ""}</option>
                                    <option value="リボ払い" disabled={total < 3000}>リボ払い{total < 3000 ? "（¥3,000以上）" : ""}</option>
                                  </select>
                                  {installmentPreview && (
                                    <span className="field-hint" style={{ color: "var(--ink-secondary)", marginTop: "0.25rem" }}>
                                      {installmentPreview}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 2. PayPay */}
                    <div className={`payment-option ${paymentMethod === "paypay" ? "selected" : ""}`}>
                      <label className="payment-option-header">
                        <span className="payment-option-left">
                          <input
                            type="radio"
                            name="payment_method"
                            value="paypay"
                            checked={paymentMethod === "paypay"}
                            onChange={() => handleSelectPaymentMethod("paypay")}
                          />
                          <span>
                            <span className="payment-option-title" style={{ display: "block" }}>PayPay（オンライン決済）</span>
                            <span className="payment-option-sub">手数料無料 ／ 確定後15分以内決済</span>
                          </span>
                        </span>
                        <span className="paypay-badge">PayPay</span>
                      </label>
                      {paymentMethod === "paypay" && (
                        <div className="payment-option-panel">
                          <p style={{ margin: "0.65rem 0", fontSize: "12px", color: "var(--ink-secondary)" }}>
                            PayPayアプリとの照合のため、ご登録携帯電話番号（070/080/090）をご入力ください。確定後15分以内に決済手続きを完了してください。
                          </p>
                          <div className="field">
                            <label htmlFor="paypay-phone">PayPay登録携帯電話番号 <span className="req-badge">必須</span></label>
                            <input
                              id="paypay-phone"
                              type="tel"
                              required
                              inputMode="tel"
                              enterKeyHint="done"
                              placeholder="090-1234-5678"
                              value={paypayPhone}
                              onChange={(e) => setPaypayPhone(e.target.value)}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3. Bank Transfer */}
                    <div className={`payment-option ${paymentMethod === "bank_transfer" ? "selected" : ""}`}>
                      <label className="payment-option-header">
                        <span className="payment-option-left">
                          <input
                            type="radio"
                            name="payment_method"
                            value="bank_transfer"
                            checked={paymentMethod === "bank_transfer"}
                            onChange={() => handleSelectPaymentMethod("bank_transfer")}
                          />
                          <span>
                            <span className="payment-option-title" style={{ display: "block" }}>銀行振込（前払い）</span>
                            <span className="payment-option-sub">
                              {COMPANY.bankTransfer.bankName} {COMPANY.bankTransfer.branchName}（店番{COMPANY.bankTransfer.branchCode}）
                            </span>
                          </span>
                        </span>
                        <span className="brand-chip">振込前払</span>
                      </label>
                      {paymentMethod === "bank_transfer" && (
                        <div className="payment-option-panel">
                          <div className="bank-info-box" style={{ marginTop: "0.75rem" }}>
                            <dl>
                              <dt>金融機関・支店</dt>
                              <dd>{COMPANY.bankTransfer.bankName}（{COMPANY.bankTransfer.bankCode}） {COMPANY.bankTransfer.branchName}（店番{COMPANY.bankTransfer.branchCode}）</dd>
                              <dt>口座番号・名義</dt>
                              <dd className="mono">{COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber} ／ {COMPANY.bankTransfer.accountHolderKana}</dd>
                              <dt>振込期限・名義指定</dt>
                              <dd>注文確定日から7日以降の営業日まで（依頼人名に「注文番号下6桁＋カナ」を推奨）</dd>
                            </dl>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ marginTop: "0.55rem" }}
                              onClick={() => {
                                navigator.clipboard?.writeText(
                                  `${COMPANY.bankTransfer.bankName} ${COMPANY.bankTransfer.branchName}(${COMPANY.bankTransfer.branchCode}) ${COMPANY.bankTransfer.accountType} ${COMPANY.bankTransfer.accountNumber} ${COMPANY.bankTransfer.accountHolderKana}`
                                );
                                setBankCopied(true);
                                window.setTimeout(() => setBankCopied(false), 2500);
                              }}
                            >
                              {bankCopied ? "口座情報をコピーしました ✓" : "振込先口座をコピー"}
                            </button>
                          </div>
                          <p style={{ margin: "0.55rem 0 0", fontSize: "11.5px", color: "var(--ink-secondary)", lineHeight: 1.6 }}>
                            ※振込手数料はお客様負担。当社名義（{COMPANY.bankTransfer.accountHolderKana}）以外の個人口座・別口座への振込案内は一切行っておりませんので振込詐欺にご注意ください。
                          </p>
                        </div>
                      )}
                    </div>

                    {/* 4. Konbini */}
                    <div className={`payment-option ${paymentMethod === "konbini" ? "selected" : ""}`}>
                      <label className="payment-option-header">
                        <span className="payment-option-left">
                          <input
                            type="radio"
                            name="payment_method"
                            value="konbini"
                            disabled={konbiniOverLimit}
                            checked={paymentMethod === "konbini"}
                            onChange={() => handleSelectPaymentMethod("konbini")}
                          />
                          <span>
                            <span className="payment-option-title" style={{ display: "block" }}>コンビニ支払い（前払い）</span>
                            <span className="payment-option-sub">
                              {konbiniOverLimit
                                ? "税込300,000円超過のためご利用いただけません"
                                : "決済手数料 ¥220（税込） ／ 上限 ¥300,000"}
                            </span>
                          </span>
                        </span>
                        <span className="brand-chip">+¥220</span>
                      </label>
                      {paymentMethod === "konbini" && !konbiniOverLimit && (
                        <div className="payment-option-panel">
                          <p style={{ margin: "0.65rem 0 0.4rem", fontSize: "12px", color: "var(--ink-secondary)" }}>
                            お支払い先のコンビニを選択してください（必須・支払期限は7日以降の営業日23:59）。
                          </p>
                          <div className="konbini-grid">
                            {KONBINI_STORES.map((store) => (
                              <label key={store} className={`konbini-choice ${konbiniStore === store ? "selected" : ""}`}>
                                <input
                                  type="radio"
                                  name="konbini_store"
                                  value={store}
                                  checked={konbiniStore === store}
                                  onChange={() => setKonbiniStore(store)}
                                  style={{ width: "auto" }}
                                />
                                <span>{store}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Opt-in Save Profile Checkbox (Authenticated Users Only) */}
                  {user && (
                    <label
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "0.55rem",
                        marginTop: "1rem",
                        padding: "0.75rem 0.9rem",
                        border: "1px solid var(--border-hairline)",
                        background: "var(--bg-paper)",
                        fontSize: "12.5px",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        id="checkout-save-profile"
                        type="checkbox"
                        checked={saveProfile}
                        onChange={(e) => setSaveProfile(e.target.checked)}
                        style={{ width: "auto", marginTop: "0.2rem" }}
                      />
                      <span>
                        <strong>今回のお届け先・決済トークン設定をGoogleアカウントへ保存する（任意）</strong>
                        <span style={{ display: "block", fontSize: "11.5px", color: "var(--ink-muted)" }}>
                          カード番号・CVVは一切保存せず、決済代行トークン（末尾4桁参照）のみ保持します。次回呼び出し時はGoogle再認証が必要です。
                        </span>
                      </span>
                    </label>
                  )}

                  {errorMessage && (
                    <div className="alert-box error" role="alert" aria-live="assertive" style={{ marginTop: "1rem" }}>
                      {errorMessage}
                    </div>
                  )}

                  <div style={{ marginTop: "1.25rem", display: "flex", justifyContent: "space-between", gap: "0.75rem" }}>
                    <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
                      戻る
                    </button>
                    <button type="submit" id="checkout-to-review-btn" className="btn btn-primary">
                      ご注文内容の最終確認へ進む
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: Final Review & Legal Consent */}
              {step === 3 && (
                <form id="checkout-step3-form" onSubmit={handleFinalSubmit} className="checkout-card" noValidate>
                  <h3>ご注文内容の最終確認</h3>
                  <p style={{ fontSize: "12.5px", color: "var(--ink-secondary)", margin: "0 0 1rem" }}>
                    下記のお届け先・お支払い方法・金額明細をご確認のうえ、「注文を確定する」を押してください。
                  </p>

                  <div className="review-confirm-box">
                    <div className="review-confirm-head">
                      <strong>1. お届け先・配送日時</strong>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(1)}>修正する</button>
                    </div>
                    <div style={{ fontSize: "13px", lineHeight: 1.7 }}>
                      {name}（{kana}）様 ／ {phone} ／ {email}
                      <br />
                      〒{postalCode} {prefecture}{addressLine1}{addressLine2 ? ` ${addressLine2}` : ""}
                      <br />
                      配送希望：{deliveryDate || `指定なし（${shippingForecast.arrivalRangeLabel}）`} ／ {deliveryTime}
                      {giftWrapping && <> ／ ギフト：{giftStyle}（+¥550）{giftMessage ? `「${giftMessage}」` : ""}</>}
                    </div>
                  </div>

                  <div className="review-confirm-box" style={{ marginTop: "0.75rem" }}>
                    <div className="review-confirm-head">
                      <strong>2. お支払い方法・割引・ポイント</strong>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(2)}>修正する</button>
                    </div>
                    <div style={{ fontSize: "13px", lineHeight: 1.7 }}>
                      決済方法：{paymentMethodLabel}
                      <br />
                      クーポン：{appliedCoupon?.valid ? `${appliedCoupon.code}（−${formatYen(appliedCoupon.discount)}）` : "なし"}
                      {" ／ "}利用ポイント：{effectivePointsUsed > 0 ? `${effectivePointsUsed} pt（−${formatYen(effectivePointsUsed)}）` : "なし"}
                      {user && <> ／ アカウント保存：{saveProfile ? "保存する（CVV除く）" : "今回限り（保存しない）"}</>}
                    </div>
                  </div>

                  {/* Legal Consent with New-Tab Links */}
                  <div style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid var(--border-hairline)" }}>
                    <label style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem", fontSize: "12.5px", lineHeight: 1.65, cursor: "pointer" }}>
                      <input
                        id="checkout-agree-terms"
                        type="checkbox"
                        checked={agreedTerms}
                        onChange={(e) => {
                          setAgreedTerms(e.target.checked);
                          if (errorMessage) setErrorMessage("");
                        }}
                        style={{ width: "auto", marginTop: "0.25rem" }}
                      />
                      <span>
                        <a href="/legal/terms" target="_blank" rel="noopener noreferrer" style={{ color: "var(--ec-link)", textDecoration: "underline" }}>
                          ご利用規約（新規タブ）
                        </a>
                        ・
                        <a href="/legal/tokushoho" target="_blank" rel="noopener noreferrer" style={{ color: "var(--ec-link)", textDecoration: "underline" }}>
                          特定商取引法に基づく表記（新規タブ）
                        </a>
                        ・
                        <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" style={{ color: "var(--ec-link)", textDecoration: "underline" }}>
                          プライバシーポリシー（新規タブ）
                        </a>
                        および返品・キャンセル条件に同意のうえ、有償契約として注文を確定します。
                      </span>
                    </label>
                  </div>

                  {errorMessage && (
                    <div className="alert-box error" role="alert" style={{ marginTop: "1rem" }}>
                      {errorMessage}
                    </div>
                  )}

                  <div style={{ marginTop: "1.25rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                    <button
                      type="submit"
                      id="checkout-confirm-order-btn"
                      className="btn btn-primary btn-block"
                      disabled={submitting || !agreedTerms}
                    >
                      {submitting
                        ? "決済・注文処理を実行しています..."
                        : `注文を確定する（${formatYen(total)} 税込）`}
                    </button>
                    {!agreedTerms && (
                      <p style={{ margin: 0, fontSize: "11.5px", color: "var(--ink-secondary)", textAlign: "center" }}>
                        ※上の同意チェックボックスにチェックを入れると注文確定ボタンが有効になります。
                      </p>
                    )}
                  </div>
                </form>
              )}
            </div>

            {/* RIGHT COLUMN: Sticky Order Summary & Coupon */}
            <aside className="checkout-card checkout-summary-sticky" aria-label="ご注文内容の確認">
              <h3>ご注文内容（{items.reduce((s, i) => s + i.quantity, 0)}点）</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem", marginBottom: "1rem" }}>
                {items.map((item) => (
                  <div key={item.variantCode} style={{ display: "grid", gridTemplateColumns: "52px minmax(0, 1fr)", gap: "0.65rem", fontSize: "12.5px" }}>
                    <img
                      src={item.imageUrl}
                      alt=""
                      style={{ width: "52px", height: "52px", objectFit: "contain", background: "#fff", border: "1px solid var(--border-hairline)" }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, lineHeight: 1.35 }}>{item.name}</div>
                      <div style={{ color: "var(--ink-muted)", fontSize: "11.5px" }}>
                        {item.variantLabel} ／ {formatYen(item.price)} × {item.quantity}
                      </div>
                      <div className="mono" style={{ fontWeight: 700 }}>{formatYen(item.price * item.quantity)}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ padding: "0.85rem 0", borderTop: "1px solid var(--border-hairline)", borderBottom: "1px solid var(--border-hairline)", marginBottom: "1rem" }}>
                <label htmlFor="co-coupon" style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "0.45rem" }}>
                  クーポン選択・コード入力
                </label>

                {effectiveFirstEligible && (
                  <div className="first-coupon-card" style={{ padding: "0.55rem 0.65rem", marginBottom: "0.55rem" }}>
                    <div style={{ fontSize: "11.5px" }}>
                      <strong style={{ color: "var(--accent-moss)", display: "block" }}>初回限定 150円OFF</strong>
                      <span>初めてのご注文にそのまま適用可</span>
                    </div>
                    {appliedCoupon?.code === "FIRST150" ? (
                      <span className="points-chip">適用中</span>
                    ) : (
                      <button type="button" id="co-apply-first150-btn" className="btn btn-accent btn-sm" onClick={() => handleApplyCoupon("FIRST150")}>
                        選択する
                      </button>
                    )}
                  </div>
                )}

                {acquiredCoupons.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "0.45rem" }}>
                    {acquiredCoupons.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: "11px", padding: "0.3rem 0.55rem" }}
                        disabled={appliedCoupon?.code === c}
                        onClick={() => handleApplyCoupon(c)}
                      >
                        {appliedCoupon?.code === c ? `適用中：${c}` : `${c}を適用`}
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ display: "flex", gap: "0.4rem" }}>
                  <input
                    id="co-coupon"
                    type="text"
                    placeholder="クーポンコードを入力"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value);
                      if (couponMsg) setCouponMsg("");
                    }}
                    style={{ flex: 1, minWidth: 0, border: "1px solid var(--border-strong)", padding: "0.45rem 0.6rem", fontSize: "12.5px" }}
                  />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleApplyCoupon(couponInput)}>
                    適用
                  </button>
                </div>
                {couponMsg && (
                  <p style={{ fontSize: "11.5px", margin: "0.35rem 0 0", color: appliedCoupon?.valid ? "var(--accent-moss)" : "var(--accent-clay)" }}>
                    {couponMsg}
                  </p>
                )}
              </div>

              <div className="summary-lines">
                <div className="summary-line">
                  <span>商品小計（税込）</span>
                  <span className="mono">{formatYen(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="summary-line discount">
                    <span>クーポン割引（{appliedCoupon?.code}）</span>
                    <span className="mono">−{formatYen(discount)}</span>
                  </div>
                )}
                {effectivePointsUsed > 0 && (
                  <div className="summary-line discount">
                    <span>ポイント利用</span>
                    <span className="mono">−{formatYen(effectivePointsUsed)}</span>
                  </div>
                )}
                <div className="summary-line">
                  <span>配送料（{shippingCalc.isRemoteIsland ? "沖縄・離島" : prefecture}）</span>
                  <span className="mono">{shippingFee === 0 ? "無料" : formatYen(shippingFee)}</span>
                </div>
                {giftFee > 0 && (
                  <div className="summary-line">
                    <span>ギフト梱包料</span>
                    <span className="mono">{formatYen(giftFee)}</span>
                  </div>
                )}
                {paymentFee > 0 && (
                  <div className="summary-line">
                    <span>コンビニ決済手数料</span>
                    <span className="mono">{formatYen(paymentFee)}</span>
                  </div>
                )}
                <div className="summary-line total">
                  <span>ご請求合計（税込）</span>
                  <span className="mono">{formatYen(total)}</span>
                </div>
                <div className="summary-line" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                  <span>内 消費税（10%）</span>
                  <span className="mono">{formatYen(taxIncluded)}</span>
                </div>
                <div className="summary-line" style={{ fontSize: "12px", color: "var(--accent-moss)", fontWeight: 700 }}>
                  <span>獲得予定ポイント（50円=1pt）</span>
                  <span className="mono">+{pointsEarned.toLocaleString("ja-JP")} pt</span>
                </div>
              </div>

              <div style={{ marginTop: "1rem", paddingTop: "0.85rem", borderTop: "1px solid var(--bg-stone)", fontSize: "11.5px", color: "var(--ink-muted)", lineHeight: 1.7 }}>
                <div>運営：{COMPANY.legalName}</div>
                <div>適格請求書登録番号：<span className="mono">{COMPANY.invoiceNumber}</span></div>
                <div>サポート：TEL {COMPANY.contact.supportPhone}（平日10〜18時）</div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </dialog>
  );
}
