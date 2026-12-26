import { FormEvent, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { cancelOrderApi, submitReturnRequestApi } from "../lib/api";
import {
  formatJapaneseDate,
  formatJapaneseDateTime,
  formatYen,
  getJstShippingForecast,
} from "../lib/format";
import type { OrderEmailType, OrderRecord } from "../types";

interface ReceiptViewProps {
  order: OrderRecord;
  showPrintButton?: boolean;
  onOrderUpdated?: (updated: OrderRecord) => void;
  onNavigate?: (path: string) => void;
}

const EMAIL_TYPE_LABELS: Record<OrderEmailType, string> = {
  order_confirmation_invoice: "詳細明細書・注文確認・ガイドライン",
  returns_refunds_warranty: "返品・交換・返金・1年間保証のご案内",
  payment_confirmed: "ご入金確認のご連絡",
  shipment_dispatched: "発送完了・お荷物追跡番号のご案内",
  order_cancelled: "キャンセル・返金手続き完了のお知らせ",
  rma_status_update: "返品・交換・保証申請（RMA）のご案内",
};

const STEPPER_STAGES = [
  { key: "received", label: "注文受付" },
  { key: "paid", label: "決済・入金確認" },
  { key: "preparing", label: "検品・梱包" },
  { key: "shipped", label: "発送完了" },
  { key: "delivered", label: "配達完了" },
] as const;

function getStageIndex(status: string): number {
  if (status.startsWith("awaiting_")) return 0;
  if (status === "paid") return 1;
  if (status === "preparing") return 2;
  if (status === "shipped") return 3;
  if (status === "delivered" || status === "return_requested" || status === "refunded") return 4;
  return -1;
}

export function ReceiptView({
  order: initialOrder,
  showPrintButton = true,
  onOrderUpdated,
  onNavigate,
}: ReceiptViewProps) {
  const [order, setOrder] = useState<OrderRecord>(initialOrder);
  // Keep local state in sync when parent passes a fresh order prop
  if (
    initialOrder.orderNumber !== order.orderNumber ||
    initialOrder.updatedAt !== order.updatedAt ||
    initialOrder.status !== order.status
  ) {
    setOrder(initialOrder);
  }

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("注文内容（商品・数量・お支払い方法）を変更するため");
  const [cancelBusy, setCancelBusy] = useState(false);

  const [rmaOpen, setRmaOpen] = useState(false);
  const [rmaType, setRmaType] = useState<
    "defect_exchange" | "defect_refund" | "customer_return" | "warranty_1yr"
  >("defect_exchange");
  const [rmaDetail, setRmaDetail] = useState("");
  const [rmaBusy, setRmaBusy] = useState(false);

  const [actionMsg, setActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const pd = order.paymentDetail || {};
  const stageIdx = getStageIndex(order.status);
  const isCancelled = order.status === "cancelled";
  const isRefunded = order.status === "refunded";
  const isCancellable = [
    "awaiting_payment",
    "awaiting_bank_transfer",
    "awaiting_konbini",
    "paid",
  ].includes(order.status);
  const isRmaEligible = !isCancelled && !order.status.startsWith("awaiting_");
  const shippingForecast = getJstShippingForecast(order.customer.prefecture);

  const handleConfirmCancel = async (e: FormEvent) => {
    e.preventDefault();
    setCancelBusy(true);
    setActionMsg(null);
    try {
      const res = await cancelOrderApi(order.orderNumber, {
        email: order.customer.email,
        reason: cancelReason,
      });
      setOrder(res.order);
      setCancelOpen(false);
      setActionMsg({ type: "success", text: res.message });
      onOrderUpdated?.(res.order);
    } catch (err) {
      setActionMsg({
        type: "error",
        text: err instanceof Error ? err.message : "キャンセル処理に失敗しました。",
      });
    } finally {
      setCancelBusy(false);
    }
  };

  const handleSubmitRma = async (e: FormEvent) => {
    e.preventDefault();
    setRmaBusy(true);
    setActionMsg(null);
    try {
      const res = await submitReturnRequestApi(order.orderNumber, {
        email: order.customer.email,
        requestType: rmaType,
        reasonDetail: rmaDetail.trim(),
      });
      setOrder(res.order);
      setRmaOpen(false);
      setRmaDetail("");
      setActionMsg({ type: "success", text: res.message });
      onOrderUpdated?.(res.order);
    } catch (err) {
      setActionMsg({
        type: "error",
        text: err instanceof Error ? err.message : "返品・交換・保証申請に失敗しました。",
      });
    } finally {
      setRmaBusy(false);
    }
  };

  const trackingDigits = (order.trackingNumber || "").replace(/\D/g, "");
  const yamatoTrackUrl = trackingDigits
    ? `https://toi.kuronekoyamato.co.jp/cgi-bin/tneko?number01=${trackingDigits}`
    : "";

  const statusBg = isCancelled || isRefunded
    ? "#fef2f2"
    : order.status === "delivered" || order.status === "shipped"
      ? "var(--accent-moss-soft)"
      : order.status.startsWith("awaiting_")
        ? "var(--accent-amber-soft)"
        : "#eef6ff";

  return (
    <div className="receipt-sheet printable-receipt">
      <div className="receipt-header">
        <div>
          <div className="eyebrow">QUALIFIED INVOICE &amp; ORDER FULFILLMENT</div>
          <h2 style={{ margin: "0.2rem 0 0", fontSize: "20px", fontWeight: 600 }}>
            ご注文確認書 兼 適格簡易請求書（領収書）
          </h2>
          <p style={{ margin: "0.3rem 0 0", fontSize: "12.5px", color: "var(--ink-muted)" }}>
            ご注文番号：<strong className="mono" style={{ color: "var(--ink-primary)" }}>{order.orderNumber}</strong>
            {" ／ "}
            受付日時：<span className="mono">{formatJapaneseDateTime(order.createdAt)}</span>
          </p>
        </div>

        <div style={{ textAlign: "right", fontSize: "12px", lineHeight: 1.7 }}>
          <strong style={{ fontSize: "13.5px" }}>{COMPANY.legalName}</strong>
          <div>{COMPANY.hq.postal} {COMPANY.hq.address}</div>
          <div>登録番号：<span className="mono">{COMPANY.invoiceNumber}</span></div>
          <div>TEL：<span className="mono">{COMPANY.contact.supportPhone}</span></div>
        </div>
      </div>

      {/* Status Header Banner */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.75rem",
          padding: "0.85rem 1rem",
          background: statusBg,
          border: "1px solid var(--border-hairline)",
          marginBottom: "1rem",
        }}
      >
        <div>
          <span style={{ fontSize: "11.5px", color: "var(--ink-muted)", display: "block" }}>現在の処理ステータス</span>
          <strong style={{ fontSize: "14.5px", color: isCancelled ? "#b12704" : "var(--ink-primary)" }}>
            {order.statusLabel}
          </strong>
          {order.cancelledAt && (
            <div style={{ fontSize: "12px", color: "#b12704", marginTop: "0.2rem" }}>
              キャンセル日時：{formatJapaneseDateTime(order.cancelledAt)}
              {order.cancelReason ? `（理由：${order.cancelReason}）` : ""}
            </div>
          )}
        </div>
        <div style={{ textAlign: "right" }}>
          <span style={{ fontSize: "11.5px", color: "var(--ink-muted)", display: "block" }}>お支払い合計（税込）</span>
          <strong className="mono" style={{ fontSize: "20px" }}>{formatYen(order.total)}</strong>
          {Number(order.refundedAmount || 0) > 0 && (
            <div className="mono" style={{ fontSize: "12px", color: "#b12704", fontWeight: 600 }}>
              返金・取消済：{formatYen(Number(order.refundedAmount))}
            </div>
          )}
        </div>
      </div>

      {/* Commercial 5-Step Fulfillment Progress Stepper */}
      {!isCancelled && (
        <div className="order-stepper no-print" aria-label="出荷・配送進捗ステータス">
          {STEPPER_STAGES.map((st, idx) => {
            const isDone = stageIdx > idx;
            const isActive = stageIdx === idx;
            return (
              <div
                key={st.key}
                className={`order-step ${isDone ? "done" : ""} ${isActive ? "active" : ""}`}
              >
                <div className="order-step-dot">{isDone ? "✓" : idx + 1}</div>
                <div className="order-step-label">{st.label}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tracking Box (when shipped / delivered) */}
      {order.trackingNumber && (
        <div className="tracking-box no-print">
          <div>
            <div style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 700 }}>
              配送・お荷物追跡情報（{order.carrier || "ヤマト運輸 宅急便"}）
            </div>
            <div style={{ fontSize: "13.5px", marginTop: "0.2rem" }}>
              お問い合わせ伝票番号：<strong className="mono" style={{ fontSize: "15px" }}>{order.trackingNumber}</strong>
            </div>
            <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "0.2rem" }}>
              {order.shippedAt && <>出荷完了：{formatJapaneseDateTime(order.shippedAt)}</>}
              {order.deliveredAt && <> ／ 配達完了：{formatJapaneseDateTime(order.deliveredAt)}</>}
            </div>
          </div>
          {yamatoTrackUrl && (
            <a
              href={yamatoTrackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              ヤマト運輸で配送状況を確認 &rsaquo;
            </a>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {actionMsg && (
        <div className={`alert-box ${actionMsg.type} no-print`} style={{ marginBottom: "1rem" }}>
          {actionMsg.text}
        </div>
      )}

      {/* Payment-specific detailed instructions / confirmation */}
      <div className="bank-info-box" style={{ marginBottom: "1.25rem" }}>
        <div style={{ fontWeight: 600, marginBottom: "0.55rem", fontSize: "13.5px" }}>
          お支払い方法：{order.paymentMethodLabel}
        </div>

        {order.paymentMethod === "credit_card" && (
          <dl>
            <dt>ご利用カード</dt>
            <dd className="mono">
              {String(pd.brand || "")} {String(pd.maskedNumber || "")}（有効期限 {String(pd.expiry || "")}）
            </dd>
            <dt>お支払い区分</dt>
            <dd>{String(pd.installments || "一括払い")}</dd>
            <dt>決済承認番号</dt>
            <dd className="mono">{String(pd.authCode || "")}</dd>
            <dt>決済・出荷見込み</dt>
            <dd style={{ color: isCancelled ? "#b12704" : "var(--accent-moss)" }}>
              {isCancelled
                ? "決済取消済（返金手続き完了）"
                : order.shippedAt
                  ? `決済確定済（${formatJapaneseDateTime(order.shippedAt)} 出荷完了）`
                  : `決済承認済（${shippingForecast.shipHeadline}／${shippingForecast.arrivalRangeLabel}）`}
            </dd>
          </dl>
        )}

        {order.paymentMethod === "paypay" && (
          <dl>
            <dt>PayPay決済番号</dt>
            <dd className="mono">{String(pd.transactionId || "")}</dd>
            <dt>決済区分</dt>
            <dd>{String(pd.accountHint || "PayPayオンライン決済")}</dd>
            <dt>決済・出荷見込み</dt>
            <dd style={{ color: isCancelled ? "#b12704" : "var(--accent-moss)" }}>
              {isCancelled
                ? "PayPay決済取消済"
                : order.shippedAt
                  ? `決済完了（${formatJapaneseDateTime(order.shippedAt)} 出荷完了）`
                  : `決済完了（${shippingForecast.shipHeadline}／${shippingForecast.arrivalRangeLabel}）`}
            </dd>
          </dl>
        )}

        {order.paymentMethod === "bank_transfer" && (
          <>
            <p style={{ margin: "0 0 0.75rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
              {order.paymentStatus === "captured"
                ? "ご入金を確認いたしました。提携物流センターにて検品・梱包のうえ出荷手配を進めております。"
                : isCancelled
                  ? "キャンセル済みのため、お振込みは不要です。"
                  : (
                    <>
                      下記のお振込先口座へ、<strong className="mono">{formatJapaneseDate(String(pd.dueDate || ""))}</strong> までにお振込みをお願いいたします。ご入金確認後、1〜2営業日以内に出荷いたします（振込手数料はお客様ご負担となります）。
                    </>
                  )}
            </p>
            <dl>
              <dt>金融機関名</dt>
              <dd>{String(pd.bankName)}（金融機関コード：{String(pd.bankCode)}）</dd>
              <dt>支店名</dt>
              <dd>{String(pd.branchName)}（支店コード：{String(pd.branchCode)}）</dd>
              <dt>口座種別・番号</dt>
              <dd className="mono">{String(pd.accountType)} {String(pd.accountNumber)}</dd>
              <dt>口座名義</dt>
              <dd>{String(pd.accountHolder)}（{String(pd.accountHolderFull)}）</dd>
              <dt>お振込金額</dt>
              <dd className="mono">{formatYen(order.total)}</dd>
              <dt>推奨ご依頼人名</dt>
              <dd className="mono">{String(pd.transferReference)}</dd>
            </dl>
          </>
        )}

        {order.paymentMethod === "konbini" && (
          <>
            <p style={{ margin: "0 0 0.75rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
              {order.paymentStatus === "captured"
                ? "コンビニ店頭でのお支払いを確認いたしました。出荷手配を進めております。"
                : isCancelled
                  ? "キャンセル済みのため、店頭でのお支払いは不要です。"
                  : (
                    <>
                      <strong>{String(pd.storeName)}</strong> 店頭レジまたはマルチメディア端末にて、<strong className="mono">{formatJapaneseDate(String(pd.dueDate || ""))}</strong> までにお支払いください。
                    </>
                  )}
            </p>
            <dl>
              <dt>お支払い店舗</dt>
              <dd>{String(pd.storeName)}</dd>
              <dt>払込票 / 決済番号</dt>
              <dd className="mono" style={{ fontSize: "15px" }}>{String(pd.paymentCode)}</dd>
              <dt>確認番号</dt>
              <dd className="mono">{String(pd.confirmationNumber)}</dd>
              <dt>お支払い金額</dt>
              <dd className="mono">{formatYen(order.total)}（コンビニ決済手数料 ¥220 税込を含む）</dd>
              <dt>お支払い期限</dt>
              <dd className="mono">{formatJapaneseDate(String(pd.dueDate || ""))} 23:59</dd>
            </dl>
          </>
        )}
      </div>

      {/* Customer & Delivery Info */}
      <div className="form-grid" style={{ marginBottom: "1.25rem", fontSize: "13px" }}>
        <div style={{ border: "1px solid var(--border-hairline)", padding: "0.9rem 1rem" }}>
          <div style={{ fontSize: "11.5px", color: "var(--ink-muted)", marginBottom: "0.3rem" }}>お届け先・宛名</div>
          <strong>{order.customer.name} 様</strong>
          {order.customer.kana && (
            <span style={{ fontSize: "11.5px", color: "var(--ink-muted)", marginLeft: "0.45rem" }}>
              ({order.customer.kana})
            </span>
          )}
          <div style={{ marginTop: "0.35rem", color: "var(--ink-secondary)", lineHeight: 1.65 }}>
            〒{order.customer.postalCode}
            <br />
            {order.customer.prefecture}{order.customer.addressLine1}
            {order.customer.addressLine2 ? ` ${order.customer.addressLine2}` : ""}
            <br />
            TEL：{order.customer.phone} ／ {order.customer.email}
          </div>
        </div>

        <div style={{ border: "1px solid var(--border-hairline)", padding: "0.9rem 1rem" }}>
          <div style={{ fontSize: "11.5px", color: "var(--ink-muted)", marginBottom: "0.3rem" }}>配送条件</div>
          <div style={{ color: "var(--ink-secondary)", lineHeight: 1.75 }}>
            配送業者：{order.carrier || "ヤマト運輸 宅急便"}
            <br />
            希望お届け日：{order.delivery.date ? formatJapaneseDate(order.delivery.date) : `指定なし（最短 ${shippingForecast.shipDateLabel} 出荷予定）`}
            <br />
            希望時間帯：{order.delivery.time}
            <br />
            ギフト化粧箱：{order.delivery.giftWrapping ? "あり（オリジナル化粧箱 +¥550）" : "なし（標準梱包）"}
          </div>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="table-wrapper" style={{ marginBottom: "1.25rem" }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>商品名 / 仕様</th>
              <th>単価（税込）</th>
              <th>数量</th>
              <th style={{ textAlign: "right" }}>金額（税込）</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={`${item.productId}-${item.variantCode}`}>
                <td>
                  <strong>{item.name}</strong>
                  <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                    {item.sku} ／ {item.variantLabel}（{item.variantCode}）
                  </div>
                </td>
                <td className="mono">{formatYen(item.unitPrice)}</td>
                <td className="mono">{item.quantity}</td>
                <td className="mono" style={{ textAlign: "right", fontWeight: 600 }}>
                  {formatYen(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="summary-lines" style={{ maxWidth: "340px", marginLeft: "auto" }}>
        <div className="summary-line">
          <span>商品小計（10%対象）</span>
          <span className="mono">{formatYen(order.subtotal)}</span>
        </div>
        {order.discount > 0 && (
          <div className="summary-line discount">
            <span>クーポン割引（{order.couponCode}）</span>
            <span className="mono">−{formatYen(order.discount)}</span>
          </div>
        )}
        <div className="summary-line">
          <span>配送料</span>
          <span className="mono">{order.shippingFee === 0 ? "無料" : formatYen(order.shippingFee)}</span>
        </div>
        {order.giftFee > 0 && (
          <div className="summary-line">
            <span>ギフト化粧箱梱包料</span>
            <span className="mono">{formatYen(order.giftFee)}</span>
          </div>
        )}
        {order.paymentFee > 0 && (
          <div className="summary-line">
            <span>コンビニ決済手数料</span>
            <span className="mono">{formatYen(order.paymentFee)}</span>
          </div>
        )}
        <div className="summary-line total">
          <span>合計金額（税込）</span>
          <span className="mono">{formatYen(order.total)}</span>
        </div>
        <div className="summary-line" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
          <span>（内 消費税等 10%対象額）</span>
          <span className="mono">{formatYen(order.taxIncluded)}</span>
        </div>
        <div className="summary-line" style={{ fontSize: "12px", color: isCancelled ? "var(--ink-muted)" : "var(--accent-moss)", fontWeight: 600 }}>
          <span>{isCancelled ? "付与ポイント（キャンセルにより取消済）" : "付与ポイント（50円につき1pt）"}</span>
          <span className="mono">
            {isCancelled ? "0 pt" : `+${order.pointsEarned.toLocaleString("ja-JP")} pt`}
          </span>
        </div>
      </div>

      {/* Post-Order Customer Action Center: Cancel / RMA Return & Warranty / Support Inquiry */}
      <div className="post-order-actions no-print">
        <div style={{ fontSize: "12.5px", fontWeight: 700, marginBottom: "0.55rem" }}>
          ご注文後のお手続き・アフターサポート
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
          {isCancellable && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ borderColor: "#b12704", color: "#b12704" }}
              onClick={() => {
                setCancelOpen((v) => !v);
                setRmaOpen(false);
              }}
            >
              {cancelOpen ? "キャンセルフォームを閉じる" : "出荷前キャンセルを申請する"}
            </button>
          )}
          {isRmaEligible && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setRmaOpen((v) => !v);
                setCancelOpen(false);
              }}
            >
              {rmaOpen ? "返品・保証申請を閉じる" : "返品・交換・1年間保証を申請する（RMA）"}
            </button>
          )}
          {onNavigate && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                onNavigate(
                  `/support?order=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(order.customer.email)}`
                )
              }
            >
              この注文についてオペレーターへ問い合わせる &rsaquo;
            </button>
          )}
        </div>

        {/* Inline Self-Cancel Confirmation Panel */}
        {cancelOpen && isCancellable && (
          <form onSubmit={handleConfirmCancel} className="rma-box" style={{ marginTop: "0.85rem", borderColor: "#f0b4a8", background: "#fff8f6" }}>
            <h4 style={{ margin: "0 0 0.45rem", fontSize: "13.5px", color: "#b12704" }}>
              発送前キャンセル手続き（在庫戻入・即時決済取消／ご返金）
            </h4>
            <p style={{ margin: "0 0 0.65rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
              現在は出荷手配前のため、オンラインで即時キャンセルが可能です。実行すると確保在庫が戻入され、決済取消およびキャンセル完了メールが送信されます。
            </p>
            <div className="field" style={{ marginBottom: "0.75rem" }}>
              <label htmlFor={`cancel-reason-${order.orderNumber}`}>キャンセル理由</label>
              <select
                id={`cancel-reason-${order.orderNumber}`}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              >
                <option value="注文内容（商品・数量・お支払い方法）を変更するため">注文内容（商品・数量・お支払い方法）を変更するため</option>
                <option value="配送先住所や日時指定を修正するため">配送先住所や日時指定を修正するため</option>
                <option value="重複して注文してしまったため">重複して注文してしまったため</option>
                <option value="購入を見合わせるため">購入を見合わせるため</option>
              </select>
            </div>
            <div style={{ display: "flex", gap: "0.6rem" }}>
              <button type="submit" className="btn btn-sm" style={{ background: "#b12704", color: "#fff", border: "none" }} disabled={cancelBusy}>
                {cancelBusy ? "キャンセル処理中..." : "この注文をキャンセル確定する"}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCancelOpen(false)}>
                取り消す
              </button>
            </div>
          </form>
        )}

        {/* Inline RMA Return / Exchange / 1-Year Warranty Portal */}
        {rmaOpen && isRmaEligible && (
          <form onSubmit={handleSubmitRma} className="rma-box" style={{ marginTop: "0.85rem" }}>
            <h4 style={{ margin: "0 0 0.45rem", fontSize: "13.5px" }}>
              返品・交換・1年間国内店舗保証 オンライン受付（RMA発行）
            </h4>
            <p style={{ margin: "0 0 0.7rem", fontSize: "12px", color: "var(--ink-secondary)" }}>
              送信すると受付番号（RMA-YYYYMMDD-XXXX）が即時発行され、返送先・送料負担区分を明記した公式案内メールをご登録メール宛に送信します。
            </p>
            <div className="form-grid" style={{ gap: "0.75rem" }}>
              <div className="field field-full">
                <label htmlFor={`rma-type-${order.orderNumber}`}>申請区分</label>
                <select
                  id={`rma-type-${order.orderNumber}`}
                  value={rmaType}
                  onChange={(e) => setRmaType(e.target.value as typeof rmaType)}
                >
                  <option value="defect_exchange">初期不良・輸送破損による新品交換（到着後14日以内・当社送料負担）</option>
                  <option value="defect_refund">初期不良・輸送破損による全額返金（到着後14日以内・当社送料負担）</option>
                  <option value="customer_return">お客様都合による未開封・未使用品の返品（到着後30日以内・元払い）</option>
                  <option value="warranty_1yr">1年間国内店舗保証（自然故障の無償交換／修理・当社送料負担）</option>
                </select>
              </div>
              <div className="field field-full">
                <label htmlFor={`rma-detail-${order.orderNumber}`}>対象商品名・症状またはご理由の詳細</label>
                <textarea
                  id={`rma-detail-${order.orderNumber}`}
                  required
                  minLength={5}
                  rows={3}
                  placeholder="例：外箱の角が潰れており、電源を入れてもLEDが点灯しません。新品交換を希望します。"
                  value={rmaDetail}
                  onChange={(e) => setRmaDetail(e.target.value)}
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: "0.6rem", marginTop: "0.75rem" }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={rmaBusy}>
                {rmaBusy ? "受付番号を発行中..." : "RMA申請を送信する"}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRmaOpen(false)}>
                閉じる
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Existing RMA Requests & Linked Inquiries */}
      {order.returnRequests && order.returnRequests.length > 0 && (
        <div className="no-print" style={{ marginTop: "1rem" }}>
          <div style={{ fontSize: "12.5px", fontWeight: 700, marginBottom: "0.45rem" }}>
            受付済みの返品・交換・保証申請（RMA）
          </div>
          {order.returnRequests.map((r) => (
            <div key={r.rmaNumber} className="rma-box" style={{ marginBottom: "0.5rem" }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.4rem" }}>
                <strong className="mono">{r.rmaNumber}</strong>
                <span className="ec-badge ok">{r.statusLabel}</span>
              </div>
              <div style={{ fontSize: "12.5px", marginTop: "0.25rem" }}>{r.requestTypeLabel}</div>
              <div style={{ fontSize: "12px", color: "var(--ink-secondary)", marginTop: "0.2rem" }}>
                申請内容：{r.reasonDetail}
              </div>
              {r.operatorNote && (
                <div style={{ fontSize: "12px", color: "var(--accent-moss)", marginTop: "0.25rem", fontWeight: 600 }}>
                  担当オペレーター回答：{r.operatorNote}
                </div>
              )}
              <div style={{ fontSize: "11.5px", color: "var(--ink-muted)", marginTop: "0.2rem" }}>
                返送料：{r.shippingCostBearer === "company" ? "当社負担（着払い）" : "お客様負担（元払い）"} ／ 更新：{formatJapaneseDateTime(r.updatedAt)}
              </div>
            </div>
          ))}
        </div>
      )}

      {order.inquiries && order.inquiries.length > 0 && (
        <div className="no-print" style={{ marginTop: "1rem" }}>
          <div style={{ fontSize: "12.5px", fontWeight: 700, marginBottom: "0.45rem" }}>
            この注文に紐づくサポートお問い合わせ履歴
          </div>
          {order.inquiries.map((q) => (
            <div key={q.ticketNumber} className="rma-box" style={{ marginBottom: "0.45rem", background: "#f8fafc" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", fontSize: "12.5px" }}>
                <strong className="mono">{q.ticketNumber}（{q.category}）</strong>
                <span className="ec-badge">
                  {q.status === "resolved" ? "回答完了" : q.status === "in_progress" ? "担当確認中" : "受付済"}
                </span>
              </div>
              <div style={{ fontSize: "12px", color: "var(--ink-secondary)", marginTop: "0.2rem" }}>{q.message}</div>
            </div>
          ))}
        </div>
      )}

      {/* Payment Ledger Summary */}
      {order.transactions && order.transactions.length > 0 && (
        <div className="no-print" style={{ marginTop: "1rem" }}>
          <details>
            <summary style={{ fontSize: "12.5px", fontWeight: 600, cursor: "pointer", color: "var(--ink-secondary)" }}>
              決済・返金トランザクション履歴を表示（{order.transactions.length}件）
            </summary>
            <div className="table-wrapper" style={{ marginTop: "0.5rem" }}>
              <table className="data-table" style={{ fontSize: "12px" }}>
                <thead>
                  <tr>
                    <th>取引ID</th>
                    <th>種別</th>
                    <th>金額</th>
                    <th>状態</th>
                    <th>日時</th>
                  </tr>
                </thead>
                <tbody>
                  {order.transactions.map((t) => (
                    <tr key={t.transactionId}>
                      <td className="mono">{t.transactionId}</td>
                      <td>{t.txnType}</td>
                      <td className="mono">{formatYen(t.amount)}</td>
                      <td>{t.status}</td>
                      <td className="mono">{formatJapaneseDateTime(t.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}

      {/* Official Dispatched Lifecycle Emails */}
      {order.emails && order.emails.length > 0 && (
        <div className="no-print" style={{ marginTop: "1.4rem", borderTop: "1px solid var(--border-hairline)", paddingTop: "1.1rem" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", marginBottom: "0.7rem" }}>
            <div>
              <div className="eyebrow" style={{ color: "var(--accent-moss)" }}>
                OFFICIAL MONO FIELD EMAILS ({order.emails.length}通)
              </div>
              <strong style={{ fontSize: "14px" }}>
                購入時登録メール（<span className="mono">{order.customer.email}</span>）宛 送信済み公式メール
              </strong>
            </div>
            <span className="ec-badge ok">
              {order.emails.some((e) => e.deliveryStatus === "sent") ? "外部メール送信完了" : "公式メール発行済（控え閲覧可）"}
            </span>
          </div>
          <div className="accordion">
            {order.emails.map((em, idx) => (
              <details key={em.id || idx} open={idx === order.emails!.length - 1 && idx < 2}>
                <summary>
                  <span>
                    【{EMAIL_TYPE_LABELS[em.emailType] || em.emailType}】 {em.subject}
                  </span>
                </summary>
                <div className="accordion-body">
                  <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginBottom: "0.6rem", lineHeight: 1.7 }}>
                    <div><strong>差出人 (From)：</strong>{em.fromAddress}</div>
                    <div><strong>宛先 (To・購入時登録メール)：</strong><span className="mono">{em.toAddress}</span></div>
                    <div><strong>件名 (Subject)：</strong>{em.subject}</div>
                    <div><strong>発行日時：</strong><span className="mono">{formatJapaneseDateTime(em.createdAt)}</span></div>
                  </div>
                  <pre className="email-preview-pre">{em.textBody}</pre>
                </div>
              </details>
            ))}
          </div>
        </div>
      )}

      {showPrintButton && (
        <div className="no-print" style={{ marginTop: "1.4rem", display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
            適格請求書・領収書を印刷 / PDF保存
          </button>
        </div>
      )}
    </div>
  );
}
