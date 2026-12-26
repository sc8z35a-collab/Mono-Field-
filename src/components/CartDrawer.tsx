import { MouseEvent, useEffect, useRef, useState } from "react";
import { validateCoupon } from "../lib/api";
import {
  FREE_SHIPPING_THRESHOLD,
  formatYen,
  getEffectiveVariantStock,
  getProductPath,
} from "../lib/format";
import type { AuthUser, CartItem, CouponResult, Product, ProductVariant } from "../types";

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  allProducts: Product[];
  user: AuthUser | null;
  lastRemovedItem?: CartItem | null;
  appliedCoupon: CouponResult | null;
  acquiredCoupons: string[];
  firstCouponEligible: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onUpdateQty: (variantCode: string, delta: number) => void;
  onSetQty?: (variantCode: string, exactQty: number) => void;
  onChangeVariant?: (oldVariantCode: string, product: Product, nextVariant: ProductVariant) => void;
  onRemove: (variantCode: string) => void;
  onUndoRemove?: () => void;
  onApplyCoupon: (coupon: CouponResult | null) => void;
  onProceedToCheckout: () => void;
}

const MAX_QTY = 5;

export function CartDrawer({
  open,
  items,
  allProducts,
  user,
  lastRemovedItem,
  appliedCoupon,
  acquiredCoupons,
  firstCouponEligible,
  onClose,
  onNavigate,
  onUpdateQty,
  onSetQty,
  onChangeVariant,
  onRemove,
  onUndoRemove,
  onApplyCoupon,
  onProceedToCheckout,
}: CartDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState("");
  const [couponNotice, setCouponNotice] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const discount = appliedCoupon?.valid ? appliedCoupon.discount : 0;
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD - discountedSubtotal);
  const progressPct = Math.min(100, Math.round((discountedSubtotal / FREE_SHIPPING_THRESHOLD) * 100));
  const estShipping = subtotal === 0 ? 0 : discountedSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : 660;
  const estTotal = Math.max(0, discountedSubtotal + estShipping);
  const estTax = Math.floor((estTotal * 10) / 110);
  const estPoints = Math.floor(discountedSubtotal / 50);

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
    setCouponError("");
    if (!appliedCoupon?.code) return;
    if (subtotal === 0) {
      onApplyCoupon(null);
      return;
    }
    let cancelled = false;
    validateCoupon(appliedCoupon.code, subtotal, user?.email).then((res) => {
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
  }, [subtotal, items.length, user?.email]);

  const handleApplyCode = async (codeToTry: string) => {
    const trimmed = codeToTry.trim().toUpperCase();
    if (!trimmed) {
      setCouponError("クーポンコードを入力してください。");
      setCouponNotice("");
      return;
    }
    setCheckingCoupon(true);
    setCouponError("");
    setCouponNotice("");
    try {
      const res = await validateCoupon(trimmed, subtotal, user?.email);
      if (res.valid) {
        if (appliedCoupon?.valid && appliedCoupon.code !== res.code && res.discount < appliedCoupon.discount) {
          const ok = window.confirm(
            `現在適用中の「${appliedCoupon.code}（−${formatYen(appliedCoupon.discount)}）」より割引額が小さい「${res.code}（−${formatYen(res.discount)}）」へ切り替えますか？`
          );
          if (!ok) return;
        }
        onApplyCoupon(res);
        setCouponInput(trimmed);
        setCouponError("");
        if (res.bestAlternative && res.bestAlternative.discount > res.discount) {
          setCouponNotice(
            `ヒント：現在のご注文額では「${res.bestAlternative.code}（−${formatYen(res.bestAlternative.discount)}）」の方がお得です。`
          );
        }
      } else {
        setCouponError(res.message);
      }
    } catch {
      setCouponError("クーポンの確認中にエラーが発生しました。");
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleItemLink = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onClose();
    onNavigate(path);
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
        <h2 id="cart-drawer-title" className="dialog-title">
          ショッピングカート（{items.reduce((s, i) => s + i.quantity, 0)}点）
        </h2>
        <button type="button" className="dialog-close-btn" onClick={onClose} aria-label="ショッピングカートを閉じる">
          ×
        </button>
      </div>

      <div className="dialog-body">
        {lastRemovedItem && onUndoRemove && (
          <div className="cart-undo-bar" role="status">
            <span>「{lastRemovedItem.name}」をカートから削除しました。</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onUndoRemove}>
              元に戻す
            </button>
          </div>
        )}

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
                  全国送料無料（沖縄・離島含む／割引後税込3,000円以上）が適用されます
                </strong>
              ) : (
                <span>
                  あと <strong className="mono">{formatYen(remainingForFree)}</strong>（割引後商品小計）の追加で全国送料無料
                </span>
              )}
              <div className="free-shipping-track" aria-hidden="true">
                <div className="free-shipping-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <div style={{ fontSize: "11px", color: "var(--ink-muted)", marginTop: "0.25rem" }}>
                ※3,000円未満の送料：本州・北海道・四国・九州 ¥660 ／ 沖縄県・離島 ¥1,320
              </div>
            </div>

            <div>
              {items.map((item) => {
                const prod = allProducts.find((p) => p.id === item.productId);
                const stock = prod ? getEffectiveVariantStock(prod, item.variantCode) : 100;
                const itemUrl = getProductPath({ id: item.productId, slug: item.slug });
                return (
                  <div key={item.variantCode} className="cart-item-row">
                    <a href={itemUrl} onClick={(e) => handleItemLink(e, itemUrl)} aria-label={`${item.name} の商品詳細を見る`}>
                      <img src={item.imageUrl} alt="" className="cart-item-thumb" />
                    </a>
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                        <a
                          href={itemUrl}
                          onClick={(e) => handleItemLink(e, itemUrl)}
                          style={{ fontSize: "13.5px", lineHeight: 1.4, fontWeight: 700, color: "var(--ink-primary)", textDecoration: "underline" }}
                        >
                          {item.name}
                        </a>
                        <span className="mono" style={{ fontSize: "13.5px", fontWeight: 700, whiteSpace: "nowrap" }}>
                          {formatYen(item.price * item.quantity)}
                        </span>
                      </div>
                      <div style={{ fontSize: "11.5px", color: "var(--ink-muted)", marginTop: "0.2rem" }}>
                        単価 <span className="mono">{formatYen(item.price)}</span>（税込） ／ {item.variantLabel}（{item.variantCode}）
                      </div>
                      {prod && prod.variants.length > 1 && onChangeVariant && (
                        <div style={{ marginTop: "0.35rem" }}>
                          <label className="visually-hidden" htmlFor={`cart-var-${item.variantCode}`}>
                            {item.name} のバリエーション変更
                          </label>
                          <select
                            id={`cart-var-${item.variantCode}`}
                            value={item.variantCode}
                            onChange={(e) => {
                              const nextV = prod.variants.find((v) => v.code === e.target.value);
                              if (nextV) onChangeVariant(item.variantCode, prod, nextV);
                            }}
                            style={{ fontSize: "11.5px", padding: "0.2rem 0.45rem", border: "1px solid var(--border-strong)", background: "#fff" }}
                          >
                            {prod.variants.map((v) => (
                              <option key={v.code} value={v.code}>
                                {v.label}（{formatYen(typeof v.price === "number" ? v.price : prod.price)}）
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {stock > 0 && stock < 20 && (
                        <div style={{ fontSize: "11.5px", color: "#b12704", fontWeight: 600, marginTop: "0.2rem" }}>
                          残りわずか（残{stock}点）
                        </div>
                      )}
                      <div className="cart-item-actions">
                        <div className="mini-stepper" role="group" aria-label={`${item.name}（${item.variantLabel}）の数量変更`}>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.variantCode, -1)}
                            aria-label={
                              item.quantity === 1
                                ? `${item.name}（${item.variantLabel}）をカートから削除`
                                : `${item.name}（${item.variantLabel}）の数量を1減らす`
                            }
                          >
                            −
                          </button>
                          <input
                            type="number"
                            className="mini-stepper-input mono"
                            min={1}
                            max={MAX_QTY}
                            inputMode="numeric"
                            aria-label={`${item.name}（${item.variantLabel}）の数量`}
                            value={item.quantity}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (Number.isFinite(val) && val >= 1 && onSetQty) {
                                onSetQty(item.variantCode, val);
                              }
                            }}
                          />
                          <button
                            type="button"
                            disabled={item.quantity >= MAX_QTY}
                            onClick={() => onUpdateQty(item.variantCode, 1)}
                            aria-label={`${item.name}（${item.variantLabel}）の数量を1増やす`}
                          >
                            ＋
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemove(item.variantCode)}
                          aria-label={`${item.name}（${item.variantLabel}）をカートから削除`}
                          style={{
                            background: "none",
                            border: "none",
                            fontSize: "12px",
                            color: "var(--ink-secondary)",
                            textDecoration: "underline",
                            cursor: "pointer",
                          }}
                        >
                          削除
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: "1.25rem", paddingTop: "1rem", paddingBottom: "1rem", borderTop: "1px solid var(--border-hairline)" }}>
              <label
                htmlFor="cart-coupon-input"
                style={{ display: "block", fontSize: "12.5px", fontWeight: 700, marginBottom: "0.5rem" }}
              >
                クーポンの選択・入力（1注文につき1種・併用不可）
              </label>

              {firstCouponEligible && (
                <div className="first-coupon-card">
                  <div>
                    <strong style={{ color: "var(--accent-moss)", display: "block" }}>
                      初回ご注文限定 150円OFF（お一人様1回限り）
                    </strong>
                    <span style={{ fontSize: "11.5px", color: "var(--ink-secondary)" }}>
                      初めてのご注文にそのまま適用できます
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
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyCode(couponInput);
                    }
                  }}
                  placeholder="クーポンコードを入力"
                  aria-invalid={Boolean(couponError)}
                  aria-describedby={couponError ? "cart-coupon-err" : undefined}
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
                  {checkingCoupon ? "確認中" : "適用"}
                </button>
              </div>
              {couponError && (
                <div id="cart-coupon-err" className="cart-coupon-error" role="alert">
                  {couponError}
                </div>
              )}
              {couponNotice && (
                <div style={{ fontSize: "11.5px", color: "#1d4ed8", marginTop: "0.4rem" }} role="status">
                  {couponNotice}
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
                    {appliedCoupon.code}：{appliedCoupon.label}（−{formatYen(appliedCoupon.discount)}）
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyCoupon(null);
                      setCouponInput("");
                      setCouponNotice("");
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "inherit",
                      textDecoration: "underline",
                      fontSize: "11.5px",
                      cursor: "pointer",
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
          <div className="summary-lines" style={{ marginBottom: "0.9rem" }}>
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
              <span>配送料目安（割引後¥3,000以上全国無料）</span>
              <span className="mono">{estShipping === 0 ? "無料" : formatYen(estShipping)}</span>
            </div>
            <div className="summary-line total">
              <span>お支払い予定合計（税込）</span>
              <span className="mono">{formatYen(estTotal)}</span>
            </div>
            <div className="summary-line" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
              <span>内 消費税等（10%）</span>
              <span className="mono">{formatYen(estTax)}</span>
            </div>
            <div className="summary-line" style={{ fontSize: "12px", color: "var(--accent-moss)" }}>
              <span>獲得予定ポイント（50円=1pt）</span>
              <span className="mono" style={{ fontWeight: 700 }}>+{estPoints.toLocaleString("ja-JP")} pt</span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <button
              type="button"
              id="cart-proceed-checkout-btn"
              className="btn btn-primary btn-block"
              onClick={onProceedToCheckout}
            >
              {user ? "ご購入手続きへ進む" : "ご購入手続きへ進む（ログイン不要）"}
            </button>
            <button type="button" className="btn btn-secondary btn-block btn-sm" onClick={onClose}>
              買い物を続ける
            </button>
          </div>
          <p style={{ fontSize: "11px", color: "var(--ink-muted)", textAlign: "center", margin: "0.5rem 0 0" }}>
            クレジットカード・PayPay・銀行振込・コンビニ支払い対応
          </p>
        </div>
      )}
    </dialog>
  );
}
