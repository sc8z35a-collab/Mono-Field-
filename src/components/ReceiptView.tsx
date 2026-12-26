import { COMPANY } from "../data/companyAndLegal";
import { formatJapaneseDate, formatJapaneseDateTime, formatYen } from "../lib/format";
import type { OrderRecord } from "../types";

interface ReceiptViewProps {
  order: OrderRecord;
  showPrintButton?: boolean;
}

export function ReceiptView({ order, showPrintButton = true }: ReceiptViewProps) {
  const pd = order.paymentDetail;

  return (
    <div className="receipt-sheet printable-receipt">
      <div className="receipt-header">
        <div>
          <div className="eyebrow">QUALIFIED INVOICE &amp; ORDER SUMMARY</div>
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

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.75rem",
          padding: "0.85rem 1rem",
          background: order.status === "paid" ? "var(--accent-moss-soft)" : "var(--accent-amber-soft)",
          border: "1px solid var(--border-hairline)",
          marginBottom: "1.25rem",
        }}
      >
        <div>
          <span style={{ fontSize: "11.5px", color: "var(--ink-muted)", display: "block" }}>現在のステータス</span>
          <strong style={{ fontSize: "14px" }}>{order.statusLabel}</strong>
        </div>
        <div style={{ textAlign: "right" }}>
          <span style={{ fontSize: "11.5px", color: "var(--ink-muted)", display: "block" }}>お支払い合計（税込）</span>
          <strong className="mono" style={{ fontSize: "20px" }}>{formatYen(order.total)}</strong>
        </div>
      </div>

      {/* Payment-specific detailed instructions / confirmation */}
      <div className="bank-info-box" style={{ marginBottom: "1.35rem" }}>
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
            <dt>決済ステータス</dt>
            <dd style={{ color: "var(--accent-moss)" }}>決済承認済（平日14時までのご注文は当日出荷いたします）</dd>
          </dl>
        )}

        {order.paymentMethod === "paypay" && (
          <dl>
            <dt>PayPay決済番号</dt>
            <dd className="mono">{String(pd.transactionId || "")}</dd>
            <dt>決済区分</dt>
            <dd>{String(pd.accountHint || "PayPayオンライン決済")}</dd>
            <dt>決済ステータス</dt>
            <dd style={{ color: "var(--accent-moss)" }}>決済完了（発送準備に進んでおります）</dd>
          </dl>
        )}

        {order.paymentMethod === "bank_transfer" && (
          <>
            <p style={{ margin: "0 0 0.75rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
              下記のお振込先口座へ、<strong className="mono">{formatJapaneseDate(String(pd.dueDate || ""))}</strong> までにお振込みをお願いいたします。ご入金確認後、1〜2営業日以内に発送いたします（振込手数料はお客様ご負担となります）。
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
              <strong>{String(pd.storeName)}</strong> 店頭レジまたはマルチメディア端末にて、<strong className="mono">{formatJapaneseDate(String(pd.dueDate || ""))}</strong> までにお支払いください。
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
      <div className="form-grid" style={{ marginBottom: "1.35rem", fontSize: "13px" }}>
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
            配送業者：ヤマト運輸 宅急便
            <br />
            希望お届け日：{order.delivery.date ? formatJapaneseDate(order.delivery.date) : "指定なし（最短出荷）"}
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
                    {item.variantLabel}（{item.variantCode}）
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
        <div className="summary-line" style={{ fontSize: "12px", color: "var(--accent-moss)", fontWeight: 600 }}>
          <span>付与ポイント（50円につき1pt）</span>
          <span className="mono">+{order.pointsEarned.toLocaleString("ja-JP")} pt</span>
        </div>
      </div>

      {/* Official Dispatched Emails (2 emails sent to checkout-registered customer.email) */}
      {order.emails && order.emails.length > 0 && (
        <div className="no-print" style={{ marginTop: "1.5rem", borderTop: "1px solid var(--border-hairline)", paddingTop: "1.2rem" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", marginBottom: "0.7rem" }}>
            <div>
              <div className="eyebrow" style={{ color: "var(--accent-moss)" }}>OFFICIAL MONO FIELD EMAILS DISPATCHED (2通)</div>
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
              <details key={em.id || idx} open={idx === 0}>
                <summary>
                  <span>
                    {idx === 0 ? "【1通目：詳細明細書・注文確認・ガイドライン】" : "【2通目：返品・交換・返金・1年間保証のご案内】"}{" "}
                    {em.subject}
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
        <div className="no-print" style={{ marginTop: "1.5rem", display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
            適格請求書・領収書を印刷 / PDF保存
          </button>
        </div>
      )}
    </div>
  );
}
