import { useEffect, useRef, useState } from "react";
import type { CartItem, CouponResult } from "../types";
import { validateCoupon } from "../lib/api";
import { formatYen } from "../lib/format";

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  appliedCoupon: CouponResult | null;
  acquiredCoupons: string[];
  firstCouponEligible: boolean;
  onClose: () => void;
  onUpdateQty: (variantCode: string, delta: number) => void;
  onRemove: (variantCode: string) => void;
  onApplyCoupon: (coupon: CouponResult | null) => void;
  onProceedToCheckout: () => void;
}

const FREE_SHIPPING_THRESHOLD = 3000;
const MAX_QTY = 5;

export function CartDrawer({
  open,
  items,
  appliedCoupon,
  acquiredCoupons,
  firstCouponEligible,
  onClose,
  onUpdateQty,
  onRemove,
  onApplyCoupon,
  onProceedToCheckout,
}: CartDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
  const discount = appliedCoupon?.valid ? appliedCoupon.discount : 0;
  const estShipping = subtotal === 0 ? 0 : subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : 660;
  const estTotal = Math.max(0, subtotal - discount + estShipping);
  const estPoints = Math.floor(Math.max(0, subtotal - discount) / 50);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  useEffect(() => {
    // Clear stale coupon error whenever cart contents or subtotal change
    setCouponError("");
    if (!appliedCoupon?.code) return;
    if (subtotal === 0) {
      onApplyCoupon(null);
      return;
    }
    let cancelled = false;
    validateCoupon(appliedCoupon.code, subtotal).then((res) => {
      if (cancelled) return;
      if (res.valid) {
        if (res.discount !== appliedCoupon.discount) onApplyCoupon(res);
        setCouponError("");
      } else {
        onApplyCoupon(null);
        setCouponError(res.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [subtotal, items.length]);

  const handleApplyCode = async (codeToTry: string) => {
    const trimmed = codeToTry.trim().toUpperCase();
    if (!trimmed) return;
    setCheckingCoupon(true);
    setCouponError("");
    try {
      const res = await validateCoupon(trimmed, subtotal);
      if (res.valid) {
        onApplyCoupon(res);
        setCouponInput(trimmed);
        setCouponError("");
      } else {
        setCouponError(res.message);
      }
    } catch {
      setCouponError("クーポンの確認中にエラーが発生しました。");
    } finally {
      setCheckingCoupon(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="cart-drawer-dialog"
      className="drawer-dialog"
      aria-labelledby="cart-drawer-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id="cart-drawer-title" className="dialog-title">
          ショッピングカート（{items.reduce((s, i) => s + i.quantity, 0)}点）
        </h1>
        <button type="button" className="dialog-close-btn" onClick={onClose} aria-label="カートを閉じる">
          ×
        </button>
      </div>

      <div className="dialog-body">
        {items.length === 0 ? (
          <div style={{ padding: "3rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
            <p style={{ marginBottom: "1.25rem" }}>現在カートに商品は入っていません。</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              オンラインストアへ戻る
            </button>
          </div>
        ) : (
          <>
            <div className="free-shipping-bar">
              {remainingForFree === 0 ? (
                <strong style={{ color: "var(--accent-moss)" }}>
                  国内送料無料（税込3,000円以上）が適用されています
                </strong>
              ) : (
                <span>
                  あと <strong className="mono">{formatYen(remainingForFree)}</strong> の追加で国内送料無料
                </span>
              )}
              <div className="free-shipping-track" aria-hidden="true">
                <div className="free-shipping-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            <div>
              {items.map((item) => (
                <div key={item.variantCode} className="cart-item-row">
                  <img src={item.imageUrl} alt={item.name} className="cart-item-thumb" />
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                      <strong style={{ fontSize: "13.5px", lineHeight: 1.4 }}>{item.name}</strong>
                      <span className="mono" style={{ fontSize: "13.5px", fontWeight: 600 }}>
                        {formatYen(item.price * item.quantity)}
                      </span>
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "0.15rem" }}>
                      {item.variantLabel}（{item.variantCode}）
                    </div>
                    <div className="cart-item-actions">
                      <div className="mini-stepper" role="group" aria-label={`${item.name} の数量変更（1〜5個）`}>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.variantCode, -1)}
                          aria-label="数量を1減らす"
                        >
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          disabled={item.quantity >= MAX_QTY}
                          onClick={() => onUpdateQty(item.variantCode, 1)}
                          aria-label="数量を1増やす（最大5個）"
                        >
                          ＋
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(item.variantCode)}
                        style={{
                          background: "none",
                          border: "none",
                          fontSize: "12px",
                          color: "var(--ink-muted)",
                          textDecoration: "underline",
                        }}
                      >
                        削除
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: "1.25rem", paddingTop: "1rem", paddingBottom: "0.75rem", borderTop: "1px solid var(--border-hairline)" }}>
              <label
                htmlFor="cart-coupon-input"
                style={{ display: "block", fontSize: "12.5px", fontWeight: 600, marginBottom: "0.5rem" }}
              >
                クーポンの選択・入力（1注文につき1種）
              </label>

              {/* Automatic selectable First-Order ¥150 OFF one-time coupon (ONLY if strictly eligible) */}
              {firstCouponEligible && (
                <div className="first-coupon-card">
                  <div>
                    <strong style={{ color: "var(--accent-moss)", display: "block" }}>
                      初回ご注文限定 150円OFF（1回限り）
                    </strong>
                    <span style={{ fontSize: "11.5px", color: "var(--ink-secondary)" }}>
                      コード：FIRST150（初回購入時に自動選択可能）
                    </span>
                  </div>
                  {appliedCoupon?.code === "FIRST150" ? (
                    <span className="points-chip">適用中</span>
                  ) : (
                    <button
                      type="button"
                      id="cart-apply-first150-btn"
                      className="btn btn-accent btn-sm"
                      onClick={() => handleApplyCode("FIRST150")}
                    >
                      選択して適用
                    </button>
                  )}
                </div>
              )}

              {acquiredCoupons.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.55rem" }}>
                  {acquiredCoupons.map((code) => (
                    <button
                      key={code}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleApplyCode(code)}
                      style={{ fontSize: "11.5px" }}
                      disabled={appliedCoupon?.code === code}
                    >
                      {appliedCoupon?.code === code ? `適用中：${code}` : `取得済み「${code}」を適用`}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", gap: "0.5rem" }}>
                <input
                  id="cart-coupon-input"
                  type="text"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value);
                    if (couponError) setCouponError("");
                  }}
                  placeholder={firstCouponEligible ? "FIRST150 / MF1000 / MEMBER3" : "MF1000 / MEMBER3"}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: "1px solid var(--border-strong)",
                    padding: "0.5rem 0.7rem",
                    fontSize: "13px",
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={checkingCoupon}
                  onClick={() => handleApplyCode(couponInput)}
                >
                  適用
                </button>
              </div>
              {couponError && (
                <div className="cart-coupon-error" role="alert">
                  {couponError}
                </div>
              )}
              {appliedCoupon?.valid && (
                <div
                  style={{
                    marginTop: "0.5rem",
                    padding: "0.55rem 0.75rem",
                    background: "var(--accent-moss-soft)",
                    color: "var(--accent-moss)",
                    fontSize: "12px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  <span>
                    {appliedCoupon.code}：{appliedCoupon.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyCoupon(null);
                      setCouponInput("");
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "inherit",
                      textDecoration: "underline",
                      fontSize: "11.5px",
                    }}
                  >
                    解除
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {items.length > 0 && (
        <div className="dialog-footer">
          <div className="summary-lines" style={{ marginBottom: "1rem" }}>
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
              <span>配送料（税込3,000円以上無料）</span>
              <span className="mono">{estShipping === 0 ? "無料" : formatYen(estShipping)}</span>
            </div>
            <div className="summary-line total">
              <span>お支払い予定合計（税込）</span>
              <span className="mono">{formatYen(estTotal)}</span>
            </div>
            <div className="summary-line" style={{ fontSize: "12px", color: "var(--accent-moss)" }}>
              <span>獲得予定ポイント（50円につき1pt）</span>
              <span className="mono" style={{ fontWeight: 600 }}>+{estPoints.toLocaleString("ja-JP")} pt</span>
            </div>
          </div>

          <button
            type="button"
            id="cart-proceed-checkout-btn"
            className="btn btn-primary btn-block"
            onClick={onProceedToCheckout}
          >
            ご購入手続きへ進む（ログイン不要）
          </button>
          <p style={{ fontSize: "11px", color: "var(--ink-muted)", textAlign: "center", margin: "0.55rem 0 0" }}>
            クレジットカード・PayPay・銀行振込・コンビニ支払い対応
          </p>
        </div>
      )}
    </dialog>
  );
}
