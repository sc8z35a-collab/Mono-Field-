import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import {
  checkFirstOrderEligibility,
  createOrder,
  fetchSavedCheckoutApi,
  saveCheckoutProfileApi,
  validateCoupon,
} from "../lib/api";
import {
  DELIVERY_TIME_SLOTS,
  JAPAN_PREFECTURES,
  KONBINI_STORES,
  detectClientCardBrand,
  formatCardExpiryDisplay,
  formatCardNumberDisplay,
  formatYen,
  getJstShippingForecast,
} from "../lib/format";
import type {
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
  appliedCoupon: CouponResult | null;
  acquiredCoupons: string[];
  firstCouponEligible: boolean;
  user: { name: string; email: string } | null;
  savedCheckout: SavedCheckoutProfile | null;
  onClose: () => void;
  onApplyCoupon: (coupon: CouponResult | null) => void;
  onOrderComplete: (order: OrderRecord) => void;
  onSavedCheckoutChanged?: (profile: SavedCheckoutProfile | null) => void;
  onNavigateLegal: (path: string) => void;
}

const CARD_BRANDS = ["VISA", "Mastercard", "JCB", "AMEX", "Diners"] as const;

export function CheckoutDialog({
  open,
  items,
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

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Customer & shipping fields
  const [name, setName] = useState("");
  const [kana, setKana] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [prefecture, setPrefecture] = useState("東京都");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryTime, setDeliveryTime] = useState<string>(DELIVERY_TIME_SLOTS[0]);
  const [giftWrapping, setGiftWrapping] = useState(false);

  // Payment fields
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credit_card");
  const [cardFormExpanded, setCardFormExpanded] = useState(false);
  const [hasServerSavedCard, setHasServerSavedCard] = useState(false);
  const [hasServerSavedAddress, setHasServerSavedAddress] = useState(false);
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardExp, setCardExp] = useState("");
  const [cardCsc, setCardCsc] = useState("");
  const [installments, setInstallments] = useState("一括払い");
  const [paypayPhone, setPaypayPhone] = useState("");
  const [konbiniStore, setKonbiniStore] = useState<string>(KONBINI_STORES[0]);
  const [agreedTerms, setAgreedTerms] = useState(false);

  // Coupon inside checkout + live email eligibility sync
  const [couponInput, setCouponInput] = useState(appliedCoupon?.code || "");
  const [couponMsg, setCouponMsg] = useState("");
  const [emailFirstEligible, setEmailFirstEligible] = useState<boolean>(firstCouponEligible);

  // Idempotency key & submission state
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);

  const effectiveFirstEligible = firstCouponEligible && emailFirstEligible;
  const shippingForecast = useMemo(() => getJstShippingForecast(prefecture), [prefecture]);

  useEffect(() => {
    setEmailFirstEligible(firstCouponEligible);
  }, [firstCouponEligible]);

  useEffect(() => {
    const trimmed = email.trim();
    if (!open || !trimmed || !trimmed.includes("@")) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      checkFirstOrderEligibility(trimmed).then((ok) => {
        if (cancelled) return;
        setEmailFirstEligible(ok);
        if (!ok && appliedCoupon?.code === "FIRST150") {
          onApplyCoupon(null);
          setCouponMsg("ご入力のメールアドレスには過去のご注文履歴があるため、初回限定クーポン（FIRST150）を解除しました。");
        }
      });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [email, open]);

  const applySavedProfile = (profile: SavedCheckoutProfile | null, fallbackUser: { name: string; email: string } | null) => {
    if (profile) {
      setName(profile.customerName || fallbackUser?.name || "");
      setKana(profile.customerKana || "");
      setEmail(profile.customerEmail || fallbackUser?.email || "");
      setPhone(profile.customerPhone || "");
      setPostalCode(profile.postalCode || "");
      setPrefecture(profile.prefecture || "東京都");
      setAddressLine1(profile.addressLine1 || "");
      setAddressLine2(profile.addressLine2 || "");
      setDeliveryTime(profile.deliveryTime || DELIVERY_TIME_SLOTS[0]);
      setPaymentMethod(profile.paymentMethod || "credit_card");

      const formattedCard = profile.cardNumber ? formatCardNumberDisplay(profile.cardNumber) : "";
      setCardNumber(formattedCard);
      setCardName(profile.cardName || "");
      setCardExp(profile.cardExp || "");
      setCardCsc(profile.cardCsc || "");
      setInstallments(profile.cardInstallments || "一括払い");
      setPaypayPhone(profile.paypayPhone || "");
      setKonbiniStore(profile.konbiniStore || KONBINI_STORES[0]);

      const cardComplete = Boolean(
        profile.cardNumber &&
          profile.cardNumber.replace(/\D/g, "").length >= 14 &&
          profile.cardExp &&
          profile.cardCsc &&
          profile.cardName
      );
      const addrComplete = Boolean(
        profile.customerName && profile.postalCode && profile.addressLine1 && profile.customerPhone
      );
      setHasServerSavedCard(cardComplete);
      setHasServerSavedAddress(addrComplete);
      setCardFormExpanded(false);
    } else {
      setHasServerSavedCard(false);
      setHasServerSavedAddress(false);
      setCardFormExpanded(false);
      if (fallbackUser) {
        setName((prev) => prev || fallbackUser.name);
        setEmail((prev) => prev || fallbackUser.email);
      }
    }
  };

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setStep(1);
      setErrorMessage("");
      setCouponMsg("");
      setCompletedOrder(null);
      setCouponInput(appliedCoupon?.code || "");
      setIdempotencyKey(`idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
      if (user) {
        applySavedProfile(savedCheckout, user);
        fetchSavedCheckoutApi()
          .then((latest) => {
            if (latest) applySavedProfile(latest, user);
          })
          .catch(() => {});
      } else {
        setHasServerSavedCard(false);
        setHasServerSavedAddress(false);
        setCardFormExpanded(false);
      }
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, user, savedCheckout]);

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discount = appliedCoupon?.valid ? appliedCoupon.discount : 0;
  const isOkinawa = prefecture.includes("沖縄");
  const shippingFee = subtotal >= 3000 ? 0 : isOkinawa ? 1320 : 660;
  const giftFee = giftWrapping ? 550 : 0;
  const paymentFee = paymentMethod === "konbini" ? 220 : 0;
  const total = Math.max(0, subtotal - discount + shippingFee + giftFee + paymentFee);
  const taxIncluded = Math.floor((total * 10) / 110);
  const pointsEarned = Math.floor(Math.max(0, subtotal - discount) / 50);
  const detectedBrand = detectClientCardBrand(cardNumber);
  const cardDigitsOnly = cardNumber.replace(/\D/g, "");
  const cardReady =
    cardDigitsOnly.length >= 14 &&
    cardDigitsOnly.length <= 16 &&
    /^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExp.trim()) &&
    /^\d{3}$/.test(cardCsc.trim()) &&
    Boolean(cardName.trim());

  const handleStep1Submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage("");
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity();
      return;
    }
    if (user) {
      saveCheckoutProfileApi({
        customerName: name.trim(),
        customerKana: kana.trim(),
        customerEmail: email.trim().toLowerCase(),
        customerPhone: phone.trim(),
        postalCode: postalCode.trim(),
        prefecture,
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim(),
        deliveryTime,
      })
        .then((res) => {
          if (res.savedCheckout && onSavedCheckoutChanged) {
            onSavedCheckoutChanged(res.savedCheckout);
          }
        })
        .catch(() => {});
    }
    setStep(2);
    // If logged in with a saved card, keep it immediately ready without re-entry;
    // otherwise present the credit card input button first.
    setCardFormExpanded(false);
  };

  const handleApplyCoupon = async (codeRaw: string) => {
    const code = codeRaw.trim().toUpperCase();
    if (!code) return;
    setCouponMsg("");
    const res = await validateCoupon(code, subtotal, email);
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
    setErrorMessage("");

    if (paymentMethod === "credit_card" && !cardFormExpanded && !(hasServerSavedCard && cardReady)) {
      setCardFormExpanded(true);
      setErrorMessage("クレジットカード情報を入力してください。");
      return;
    }

    if (paymentMethod === "credit_card") {
      const digits = cardNumber.replace(/\D/g, "");
      if (digits.length < 14 || digits.length > 16) {
        setCardFormExpanded(true);
        setErrorMessage("カード番号は14〜16桁の半角数字で入力してください（通常16桁・AMEXは15桁）。");
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExp.trim())) {
        setCardFormExpanded(true);
        setErrorMessage("有効期限は MM/YY 形式（例：08/29）で正しく入力してください。");
        return;
      }
      if (!/^\d{3}$/.test(cardCsc.trim())) {
        setCardFormExpanded(true);
        setErrorMessage("セキュリティコードは3桁の半角数字で入力してください。");
        return;
      }
      if (!cardName.trim()) {
        setCardFormExpanded(true);
        setErrorMessage("カード名義人を入力してください。");
        return;
      }
    }

    if (!agreedTerms) {
      setErrorMessage("ご利用規約・特定商取引法に基づく表記・プライバシーポリシーへの同意が必要です。");
      return;
    }

    setSubmitting(true);
    try {
      if (paymentMethod === "credit_card" || paymentMethod === "paypay") {
        await new Promise((r) => setTimeout(r, 450));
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
          postalCode: postalCode.trim(),
          prefecture,
          addressLine1: addressLine1.trim(),
          addressLine2: addressLine2.trim(),
        },
        delivery: {
          date: deliveryDate,
          time: deliveryTime,
          giftWrapping,
        },
        couponCode: appliedCoupon?.valid && appliedCoupon.code ? appliedCoupon.code : undefined,
        payment: {
          method: paymentMethod,
          cardNumber: paymentMethod === "credit_card" ? cardNumber : undefined,
          cardName: paymentMethod === "credit_card" ? cardName : undefined,
          cardExp: paymentMethod === "credit_card" ? cardExp : undefined,
          cardCsc: paymentMethod === "credit_card" ? cardCsc : undefined,
          installments: paymentMethod === "credit_card" ? installments : undefined,
          paypayPhone: paymentMethod === "paypay" ? paypayPhone : undefined,
          konbiniStore: paymentMethod === "konbini" ? konbiniStore : undefined,
        },
      });

      if (!user) {
        setCardNumber("");
        setCardExp("");
        setCardCsc("");
      }
      setCompletedOrder(order);
      setStep(3);
      onOrderComplete(order);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "注文の確定に失敗しました。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="checkout-modal-dialog"
      className="modal-dialog"
      aria-labelledby="checkout-modal-title"
      onClose={onClose}
      {...({ closedby: "closerequest" } as Record<string, string>)}
    >
      <div className="dialog-header no-print">
        <h1 id="checkout-modal-title" className="dialog-title">
          {step === 1 && "ご購入手続き — 1. お届け先・配送指定"}
          {step === 2 && "ご購入手続き — 2. お支払い方法・注文確定"}
          {step === 3 && "ご注文が完了しました"}
        </h1>
        <button type="button" className="dialog-close-btn" onClick={onClose} aria-label="ご購入手続きを閉じる">
          ×
        </button>
      </div>

      <div className="checkout-steps-bar no-print" aria-label="ご購入ステップ">
        <div className={`checkout-step-item ${step === 1 ? "active" : "done"}`}>1. お届け先・配送</div>
        <div className={`checkout-step-item ${step === 2 ? "active" : step > 2 ? "done" : ""}`}>
          2. お支払い・確定
        </div>
        <div className={`checkout-step-item ${step === 3 ? "active" : ""}`}>3. ご注文完了・領収書</div>
      </div>

      <div className="dialog-body">
        {step === 3 && completedOrder ? (
          <div>
            <div className="alert-box success no-print" style={{ marginBottom: "1.25rem" }}>
              ご注文を承りました。確認通知を <strong>{completedOrder.customer.email}</strong> 宛にお送りいたしました。ご注文番号（
              <strong className="mono">{completedOrder.orderNumber}</strong>
              ）は「ご注文照会」ページでもいつでもご確認いただけます。
              {user && (
                <div style={{ marginTop: "0.4rem", fontSize: "12.5px" }}>
                  ※今回ご入力いただいたお届け先・お支払い情報はGoogleアカウント（{user.email}）へ自動保存されました。次回から再入力不要でスムーズにご注文いただけます（マイページからいつでも変更・削除できます）。
                </div>
              )}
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
            {/* LEFT COLUMN: Form Steps */}
            <div>
              {step === 1 && (
                <form id="checkout-step1-form" onSubmit={handleStep1Submit} className="checkout-card" noValidate={false}>
                  <h2>お客様情報・お届け先</h2>

                  {user && (
                    <div
                      className="alert-box success"
                      style={{ marginBottom: "1.1rem", fontSize: "12.5px", lineHeight: 1.7 }}
                    >
                      {hasServerSavedAddress ? (
                        <>
                          <strong>Googleアカウント保存情報を自動入力しました</strong>（{user.email}）
                          <br />
                          お届け先およびお支払い情報はサーバーへ自動保存されています。このまま次へ進むか、必要に応じて修正してください。
                        </>
                      ) : (
                        <>
                          <strong>Googleアカウント連携中（{user.email}）</strong>
                          <br />
                          今回ご入力いただいたお届け先・お支払い情報（クレジットカード含む）はサーバーへ全自動保存され、次回から再入力不要になります。
                        </>
                      )}
                    </div>
                  )}

                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="co-name">
                        お名前 <span className="req-badge">必須</span>
                      </label>
                      <span id="co-name-hint" className="field-hint">フルネームでご入力ください</span>
                      <input
                        id="co-name"
                        name="name"
                        type="text"
                        required
                        autoComplete="name"
                        enterKeyHint="next"
                        placeholder="山田 太郎"
                        aria-describedby="co-name-hint"
                        data-error="co-name-error"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                      <div id="co-name-error" className="field-error">お名前を入力してください。</div>
                    </div>

                    <div className="field">
                      <label htmlFor="co-kana">
                        フリガナ <span className="req-badge">必須</span>
                      </label>
                      <span id="co-kana-hint" className="field-hint">全角カタカナ（振込名義照合にも使用）</span>
                      <input
                        id="co-kana"
                        name="kana"
                        type="text"
                        required
                        enterKeyHint="next"
                        placeholder="ヤマダ タロウ"
                        aria-describedby="co-kana-hint"
                        data-error="co-kana-error"
                        value={kana}
                        onChange={(e) => setKana(e.target.value)}
                      />
                      <div id="co-kana-error" className="field-error">フリガナを入力してください。</div>
                    </div>

                    <div className="field">
                      <label htmlFor="co-email">
                        メールアドレス（購入時登録メール） <span className="req-badge">必須</span>
                      </label>
                      <span id="co-email-hint" className="field-hint">
                        ログイン用ではなく、こちら宛に「詳細明細書・ガイドライン」と「返品・返金案内」の2通が届きます
                      </span>
                      <input
                        id="co-email"
                        name="email"
                        type="email"
                        required
                        autoComplete="email"
                        enterKeyHint="next"
                        placeholder="taro@example.jp"
                        aria-describedby="co-email-hint"
                        data-error="co-email-error"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <div id="co-email-error" className="field-error">有効なメールアドレスを入力してください。</div>
                    </div>

                    <div className="field">
                      <label htmlFor="co-phone">
                        電話番号 <span className="req-badge">必須</span>
                      </label>
                      <span id="co-phone-hint" className="field-hint">配送連絡用（ハイフン可・半角数字）</span>
                      <input
                        id="co-phone"
                        name="tel"
                        type="tel"
                        required
                        autoComplete="tel"
                        inputMode="tel"
                        enterKeyHint="next"
                        placeholder="090-1234-5678"
                        aria-describedby="co-phone-hint"
                        data-error="co-phone-error"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                      <div id="co-phone-error" className="field-error">電話番号を入力してください。</div>
                    </div>

                    <div className="field">
                      <label htmlFor="co-postal">
                        郵便番号 <span className="req-badge">必須</span>
                      </label>
                      <span id="co-postal-hint" className="field-hint">形式：150-0002（7桁）</span>
                      <input
                        id="co-postal"
                        name="postal-code"
                        type="text"
                        required
                        autoComplete="shipping postal-code"
                        inputMode="numeric"
                        pattern="[0-9]{3}-?[0-9]{4}"
                        placeholder="150-0002"
                        aria-describedby="co-postal-hint"
                        data-error="co-postal-error"
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                      />
                      <div id="co-postal-error" className="field-error">7桁の郵便番号を入力してください（例：150-0002）。</div>
                    </div>

                    <div className="field">
                      <label htmlFor="co-pref">
                        都道府県 <span className="req-badge">必須</span>
                      </label>
                      <span id="co-pref-hint" className="field-hint">沖縄県・離島は通常送料が異なります（¥3,000以上で無料）</span>
                      <select
                        id="co-pref"
                        name="address-level1"
                        required
                        autoComplete="shipping address-level1"
                        aria-describedby="co-pref-hint"
                        value={prefecture}
                        onChange={(e) => setPrefecture(e.target.value)}
                      >
                        {JAPAN_PREFECTURES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field field-full">
                      <label htmlFor="co-addr1">
                        市区町村・番地 <span className="req-badge">必須</span>
                      </label>
                      <span id="co-addr1-hint" className="field-hint">例：渋谷区神宮前3-12-5</span>
                      <input
                        id="co-addr1"
                        name="address-line1"
                        type="text"
                        required
                        autoComplete="shipping address-line1"
                        enterKeyHint="next"
                        placeholder="渋谷区神宮前3-12-5"
                        aria-describedby="co-addr1-hint"
                        data-error="co-addr1-error"
                        value={addressLine1}
                        onChange={(e) => setAddressLine1(e.target.value)}
                      />
                      <div id="co-addr1-error" className="field-error">市区町村・番地を入力してください。</div>
                    </div>

                    <div className="field field-full">
                      <label htmlFor="co-addr2">建物名・部屋番号（任意）</label>
                      <span id="co-addr2-hint" className="field-hint">マンション名・号室など</span>
                      <input
                        id="co-addr2"
                        name="address-line2"
                        type="text"
                        autoComplete="shipping address-line2"
                        enterKeyHint="next"
                        placeholder="パークサイド神宮前 302"
                        aria-describedby="co-addr2-hint"
                        value={addressLine2}
                        onChange={(e) => setAddressLine2(e.target.value)}
                      />
                    </div>
                  </div>

                  <h2 style={{ marginTop: "1.6rem" }}>配送日時・ギフトオプション</h2>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="co-date">お届け希望日（任意）</label>
                      <span id="co-date-hint" className="field-hint">
                        未指定時は最短 {shippingForecast.shipDateLabel} 出荷（{shippingForecast.arrivalRangeLabel}）
                      </span>
                      <input
                        id="co-date"
                        type="date"
                        min={shippingForecast.minDeliveryDateIso}
                        max={shippingForecast.maxDeliveryDateIso}
                        aria-describedby="co-date-hint"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="co-time">お届け希望時間帯</label>
                      <span id="co-time-hint" className="field-hint">ヤマト運輸 宅急便にてお届け</span>
                      <select
                        id="co-time"
                        aria-describedby="co-time-hint"
                        value={deliveryTime}
                        onChange={(e) => setDeliveryTime(e.target.value)}
                      >
                        {DELIVERY_TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field field-full">
                      <label
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: "0.6rem",
                          padding: "0.8rem 0.95rem",
                          border: "1px solid var(--border-hairline)",
                          background: "var(--bg-paper)",
                          cursor: "pointer",
                        }}
                      >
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
                  </div>

                  <div style={{ marginTop: "1.5rem", display: "flex", justifyContent: "flex-end" }}>
                    <button type="submit" id="checkout-to-payment-btn" className="btn btn-primary">
                      お支払い方法の選択・決済入力へ進む
                    </button>
                  </div>
                </form>
              )}

              {step === 2 && (
                <form id="checkout-step2-form" onSubmit={handleFinalSubmit} className="checkout-card" noValidate>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                    <h2 style={{ margin: 0, borderBottom: "none", paddingBottom: 0 }}>お支払い方法を選択</h2>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(1)}>
                      お届け先を修正
                    </button>
                  </div>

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
                            onChange={() => setPaymentMethod("credit_card")}
                          />
                          <span>
                            <span className="payment-option-title" style={{ display: "block" }}>
                              クレジットカード決済
                            </span>
                            <span className="payment-option-sub">決済手数料 無料 ／ 即時承認・当日出荷対象</span>
                          </span>
                        </span>
                        <span className="card-brands-row">
                          {CARD_BRANDS.map((b) => (
                            <span key={b} className={`brand-chip ${detectedBrand === b ? "active" : ""}`}>
                              {b}
                            </span>
                          ))}
                        </span>
                      </label>

                      {paymentMethod === "credit_card" && (
                        <div className="payment-option-panel">
                          {hasServerSavedCard && cardReady && !cardFormExpanded ? (
                            <div style={{ paddingTop: "0.8rem" }}>
                              <div className="saved-card-box">
                                <div>
                                  <div className="eyebrow" style={{ color: "var(--accent-moss)" }}>
                                    GOOGLE ACCOUNT SAVED CARD — 再入力不要
                                  </div>
                                  <div className="mono" style={{ fontWeight: 600, fontSize: "14px", marginTop: "0.2rem" }}>
                                    {detectedBrand || "クレジットカード"} •••• •••• •••• {cardDigitsOnly.slice(-4)}
                                  </div>
                                  <div style={{ fontSize: "12px", color: "var(--ink-secondary)", marginTop: "0.2rem" }}>
                                    名義：{cardName} ／ 有効期限：<span className="mono">{cardExp}</span> ／ {installments} ／ CSC入力済
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setCardFormExpanded(true)}
                                >
                                  カード情報を変更
                                </button>
                              </div>
                              <p style={{ margin: "0.55rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
                                ※サーバー保存済みのカード情報が自動適用されています。規約同意のうえそのまま「注文を確定する」を押せます。
                              </p>
                            </div>
                          ) : !cardFormExpanded ? (
                            <div style={{ paddingTop: "0.75rem" }}>
                              <p style={{ margin: "0 0 0.85rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                                {user
                                  ? "TLS 1.3暗号化通信で決済を承ります。Googleアカウントでログイン中のため、ご入力いただいたカード情報は次回再入力不要となるようアカウント領域へ自動保存されます（マイページからいつでも削除可能）。"
                                  : "TLS 1.3暗号化通信で決済を承ります。ゲスト購入では入力されたカード番号をサーバーへ保持いたしません。"}
                              </p>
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
                              {user && (
                                <p style={{ margin: "0 0 0.8rem", fontSize: "12px", color: "var(--accent-moss)" }}>
                                  ※入力内容は注文確定時にGoogleアカウントへ自動保存され、次回から再入力不要になります。
                                </p>
                              )}
                              <div className="form-grid">
                                <div className="field field-full">
                                  <label htmlFor="cc-number">
                                    カード番号 <span className="req-badge">必須</span>
                                  </label>
                                  <span id="cc-number-hint" className="field-hint">
                                    16桁の半角数字（AMEXは15桁／ハイフン不要・スペース可）
                                  </span>
                                  <input
                                    id="cc-number"
                                    name="cc-number"
                                    type="text"
                                    autoComplete="cc-number"
                                    inputMode="numeric"
                                    maxLength={19}
                                    required
                                    enterKeyHint="next"
                                    placeholder="4000 1234 5678 9012"
                                    aria-describedby="cc-number-hint"
                                    data-error="cc-number-error"
                                    value={cardNumber}
                                    onChange={(e) => setCardNumber(formatCardNumberDisplay(e.target.value))}
                                  />
                                  <div id="cc-number-error" className="field-error">
                                    カード番号は14〜16桁の半角数字で入力してください。
                                  </div>
                                </div>

                                <div className="field field-full">
                                  <label htmlFor="cc-name">
                                    カード名義人 <span className="req-badge">必須</span>
                                  </label>
                                  <span id="cc-name-hint" className="field-hint">
                                    カード券面のローマ字表記（例：TARO YAMADA）
                                  </span>
                                  <input
                                    id="cc-name"
                                    name="cc-name"
                                    type="text"
                                    autoComplete="cc-name"
                                    required
                                    enterKeyHint="next"
                                    placeholder="TARO YAMADA"
                                    aria-describedby="cc-name-hint"
                                    data-error="cc-name-error"
                                    value={cardName}
                                    onChange={(e) => setCardName(e.target.value)}
                                  />
                                  <div id="cc-name-error" className="field-error">カード名義人を入力してください。</div>
                                </div>

                                <div className="field">
                                  <label htmlFor="cc-exp">
                                    有効期限（月/年） <span className="req-badge">必須</span>
                                  </label>
                                  <span id="cc-exp-hint" className="field-hint">
                                    形式：MM/YY（例：08/29）
                                  </span>
                                  <input
                                    id="cc-exp"
                                    name="cc-exp"
                                    type="text"
                                    autoComplete="cc-exp"
                                    inputMode="numeric"
                                    maxLength={5}
                                    pattern="(0[1-9]|1[0-2])/[0-9]{2}"
                                    required
                                    enterKeyHint="next"
                                    placeholder="08/29"
                                    aria-describedby="cc-exp-hint"
                                    data-error="cc-exp-error"
                                    value={cardExp}
                                    onChange={(e) => setCardExp(formatCardExpiryDisplay(e.target.value))}
                                  />
                                  <div id="cc-exp-error" className="field-error">
                                    MM/YY形式（月は01〜12）で入力してください。
                                  </div>
                                </div>

                                <div className="field">
                                  <label htmlFor="cc-csc">
                                    セキュリティコード（3桁） <span className="req-badge">必須</span>
                                  </label>
                                  <span id="cc-csc-hint" className="field-hint">
                                    カード裏面の3桁の半角数字
                                  </span>
                                  <input
                                    id="cc-csc"
                                    name="cc-csc"
                                    type="text"
                                    autoComplete="cc-csc"
                                    inputMode="numeric"
                                    maxLength={3}
                                    pattern="[0-9]{3}"
                                    required
                                    enterKeyHint="done"
                                    placeholder="123"
                                    aria-describedby="cc-csc-hint"
                                    data-error="cc-csc-error"
                                    value={cardCsc}
                                    onChange={(e) => setCardCsc(e.target.value.replace(/\D/g, "").slice(0, 3))}
                                  />
                                  <div id="cc-csc-error" className="field-error">
                                    3桁の半角数字で入力してください。
                                  </div>
                                </div>

                                <div className="field field-full">
                                  <label htmlFor="cc-installments">お支払い回数</label>
                                  <select
                                    id="cc-installments"
                                    value={installments}
                                    onChange={(e) => setInstallments(e.target.value)}
                                  >
                                    <option value="一括払い">一括払い（手数料無料）</option>
                                    <option value="2回払い">2回払い</option>
                                    <option value="3回払い">3回払い</option>
                                    <option value="6回払い">6回払い</option>
                                    <option value="12回払い">12回払い</option>
                                    <option value="リボ払い">リボ払い</option>
                                  </select>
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
                            onChange={() => setPaymentMethod("paypay")}
                          />
                          <span>
                            <span className="payment-option-title" style={{ display: "block" }}>
                              PayPay（オンライン決済）
                            </span>
                            <span className="payment-option-sub">決済手数料 無料 ／ PayPay残高・クレジット対応</span>
                          </span>
                        </span>
                        <span className="paypay-badge">PayPay</span>
                      </label>

                      {paymentMethod === "paypay" && (
                        <div className="payment-option-panel">
                          <p style={{ margin: "0.7rem 0 0.75rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                            「注文を確定する」を押すとPayPayオンライン決済の承認処理を実行し、即座に決済番号を発行します。
                          </p>
                          <div className="field">
                            <label htmlFor="paypay-phone">PayPay登録携帯電話番号（任意・連携確認用）</label>
                            <span id="paypay-phone-hint" className="field-hint">未入力でもPayPay決済として進められます</span>
                            <input
                              id="paypay-phone"
                              type="tel"
                              inputMode="tel"
                              placeholder="090-1234-5678"
                              aria-describedby="paypay-phone-hint"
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
                            onChange={() => setPaymentMethod("bank_transfer")}
                          />
                          <span>
                            <span className="payment-option-title" style={{ display: "block" }}>
                              銀行振込（前払い）
                            </span>
                            <span className="payment-option-sub">
                              {COMPANY.bankTransfer.bankName} {COMPANY.bankTransfer.branchName} ／ ご注文後7日以内
                            </span>
                          </span>
                        </span>
                        <span className="brand-chip">振込前払</span>
                      </label>

                      {paymentMethod === "bank_transfer" && (
                        <div className="payment-option-panel">
                          <div className="bank-info-box" style={{ marginTop: "0.75rem" }}>
                            <dl>
                              <dt>金融機関名</dt>
                              <dd>{COMPANY.bankTransfer.bankName}（コード：{COMPANY.bankTransfer.bankCode}）</dd>
                              <dt>支店名</dt>
                              <dd>{COMPANY.bankTransfer.branchName}（店番：{COMPANY.bankTransfer.branchCode}）</dd>
                              <dt>口座種別・番号</dt>
                              <dd className="mono">{COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber}</dd>
                              <dt>口座名義</dt>
                              <dd>{COMPANY.bankTransfer.accountHolderKana}（{COMPANY.bankTransfer.accountHolderFull}）</dd>
                              <dt>お振込期限</dt>
                              <dd>ご注文確定日より7日以内</dd>
                            </dl>
                          </div>
                          <p style={{ margin: "0.65rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
                            ※振込手数料はお客様ご負担となります。ご入金確認後、1〜2営業日以内に発送いたします。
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
                            checked={paymentMethod === "konbini"}
                            onChange={() => setPaymentMethod("konbini")}
                          />
                          <span>
                            <span className="payment-option-title" style={{ display: "block" }}>
                              コンビニ支払い（前払い）
                            </span>
                            <span className="payment-option-sub">
                              決済手数料 ¥220（税込） ／ ご注文後7日以内に店頭でお支払い
                            </span>
                          </span>
                        </span>
                        <span className="brand-chip">+¥220</span>
                      </label>

                      {paymentMethod === "konbini" && (
                        <div className="payment-option-panel">
                          <p style={{ margin: "0.7rem 0 0.25rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                            お支払い先のコンビニエンスストアを選択してください。注文確定後に払込票番号を発行します。
                          </p>
                          <div className="konbini-grid">
                            {KONBINI_STORES.map((store) => (
                              <label
                                key={store}
                                className={`konbini-choice ${konbiniStore === store ? "selected" : ""}`}
                              >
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

                  {/* Legal Consent */}
                  <div style={{ marginTop: "1.35rem", paddingTop: "1.1rem", borderTop: "1px solid var(--border-hairline)" }}>
                    <label
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "0.6rem",
                        fontSize: "12.5px",
                        lineHeight: 1.65,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        id="checkout-agree-terms"
                        type="checkbox"
                        checked={agreedTerms}
                        onChange={(e) => setAgreedTerms(e.target.checked)}
                        style={{ width: "auto", marginTop: "0.25rem" }}
                      />
                      <span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateLegal("/legal/terms");
                          }}
                          style={{ background: "none", border: "none", padding: 0, textDecoration: "underline" }}
                        >
                          ご利用規約
                        </button>
                        ・
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateLegal("/legal/tokushoho");
                          }}
                          style={{ background: "none", border: "none", padding: 0, textDecoration: "underline" }}
                        >
                          特定商取引法に基づく表記
                        </button>
                        ・
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateLegal("/legal/privacy");
                          }}
                          style={{ background: "none", border: "none", padding: 0, textDecoration: "underline" }}
                        >
                          プライバシーポリシー
                        </button>
                        に同意のうえ注文を確定します。
                      </span>
                    </label>
                  </div>

                  {errorMessage && (
                    <div className="alert-box error" role="alert" style={{ marginTop: "1rem" }}>
                      {errorMessage}
                    </div>
                  )}

                  <div style={{ marginTop: "1.25rem" }}>
                    <button
                      type="submit"
                      id="checkout-confirm-order-btn"
                      className="btn btn-primary btn-block"
                      disabled={submitting}
                    >
                      {submitting
                        ? "決済・注文処理を実行しています..."
                        : `注文を確定する（${formatYen(total)} 税込）`}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* RIGHT COLUMN: Order Summary & Coupon */}
            <aside className="checkout-card" aria-label="ご注文内容の確認">
              <h3>ご注文内容（{items.reduce((s, i) => s + i.quantity, 0)}点）</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "1rem" }}>
                {items.map((item) => (
                  <div
                    key={item.variantCode}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "52px minmax(0, 1fr)",
                      gap: "0.65rem",
                      fontSize: "12.5px",
                    }}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      style={{
                        width: "52px",
                        height: "52px",
                        objectFit: "contain",
                        background: "#fff",
                        border: "1px solid var(--border-hairline)",
                      }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, lineHeight: 1.35 }}>{item.name}</div>
                      <div style={{ color: "var(--ink-muted)", fontSize: "11.5px" }}>
                        {item.variantLabel} × {item.quantity}
                      </div>
                      <div className="mono" style={{ fontWeight: 600 }}>
                        {formatYen(item.price * item.quantity)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ padding: "0.85rem 0", borderTop: "1px solid var(--border-hairline)", borderBottom: "1px solid var(--border-hairline)", marginBottom: "1rem" }}>
                <label htmlFor="co-coupon" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "0.45rem" }}>
                  クーポン選択・コード入力
                </label>

                {effectiveFirstEligible && (
                  <div className="first-coupon-card" style={{ padding: "0.55rem 0.65rem", marginBottom: "0.55rem" }}>
                    <div style={{ fontSize: "11.5px" }}>
                      <strong style={{ color: "var(--accent-moss)", display: "block" }}>
                        初回限定 150円OFF（1回限り）
                      </strong>
                      <span>コード：FIRST150</span>
                    </div>
                    {appliedCoupon?.code === "FIRST150" ? (
                      <span className="points-chip">適用中</span>
                    ) : (
                      <button
                        type="button"
                        id="co-apply-first150-btn"
                        className="btn btn-accent btn-sm"
                        style={{ fontSize: "11px", padding: "0.3rem 0.6rem" }}
                        onClick={() => handleApplyCoupon("FIRST150")}
                      >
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
                    placeholder={effectiveFirstEligible ? "FIRST150 / MF1000 / MEMBER3" : "MF1000 / MEMBER3"}
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value);
                      if (couponMsg) setCouponMsg("");
                    }}
                    style={{ flex: 1, minWidth: 0, border: "1px solid var(--border-strong)", padding: "0.45rem 0.6rem", fontSize: "12.5px" }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleApplyCoupon(couponInput)}
                  >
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
                <div className="summary-line">
                  <span>配送料（{prefecture}・3,000円以上無料）</span>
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
                <div className="summary-line" style={{ fontSize: "12px", color: "var(--accent-moss)", fontWeight: 600 }}>
                  <span>今回獲得予定ポイント（50円=1pt）</span>
                  <span className="mono">+{pointsEarned.toLocaleString("ja-JP")} pt</span>
                </div>
              </div>

              <div style={{ marginTop: "1.1rem", paddingTop: "0.85rem", borderTop: "1px solid var(--bg-stone)", fontSize: "11.5px", color: "var(--ink-muted)", lineHeight: 1.7 }}>
                <div>運営：{COMPANY.legalName}</div>
                <div>適格請求書登録番号：{COMPANY.invoiceNumber}</div>
                <div>お困りの際：TEL {COMPANY.contact.supportPhone}（平日10〜18時）</div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </dialog>
  );
}
