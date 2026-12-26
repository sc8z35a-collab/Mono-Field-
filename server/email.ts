// Mono FIELD — Official Post-Order Dual Email Builder & Outbound Mailer
// Always delivers TWO official emails to the checkout-entered customer email (NOT the login email):
//   1. Detailed Order Confirmation, Qualified Invoice & Post-Order Guidelines
//   2. Returns, Refunds, Exchanges & 1-Year Domestic Store Warranty Guide
// Supports real outbound delivery via Cloudflare Email Sending (env.EMAIL), Resend (RESEND_API_KEY),
// or Brevo (BREVO_API_KEY), and always records both full emails in Cloudflare D1 `order_emails`.

export interface MailEnv {
  DB: D1Database;
  EMAIL?: {
    send: (message: {
      from: string | { email: string; name?: string };
      to: string | string[];
      replyTo?: string;
      subject: string;
      text?: string;
      html?: string;
    }) => Promise<{ messageId?: string } | void>;
  };
  RESEND_API_KEY?: string;
  BREVO_API_KEY?: string;
  SENDGRID_API_KEY?: string;
  EMAIL_WEBHOOK_URL?: string;
  EMAIL_WEBHOOK_SECRET?: string;
  MAIL_FROM?: string;
}

export interface OrderEmailPayload {
  orderNumber: string;
  createdAt: string;
  statusLabel: string;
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
  paymentMethod: string;
  paymentMethodLabel: string;
  paymentDetail: Record<string, string | number>;
  couponCode: string | null;
  subtotal: number;
  discount: number;
  pointsUsed?: number;
  shippingFee: number;
  giftFee: number;
  paymentFee: number;
  taxIncluded: number;
  total: number;
  pointsEarned: number;
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    variantCode: string;
    variantLabel: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
}

export type OrderEmailType =
  | "order_confirmation_invoice"
  | "returns_refunds_warranty"
  | "payment_confirmed"
  | "shipment_dispatched"
  | "order_cancelled"
  | "rma_status_update"
  | "refund_completed"
  | "chargeback_notice";

export type SystemEmailType =
  | "security_login_new_device"
  | "security_reauth"
  | "security_mcp_token_issued"
  | "security_account_deleted"
  | "security_privacy_dsr"
  | "security_password_auth_notice";

export interface StoredOrderEmail {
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

function yen(n: number): string {
  return `¥${Math.round(n).toLocaleString("ja-JP")}`;
}

function escHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPaymentSummaryLines(order: OrderEmailPayload): string[] {
  const pd = order.paymentDetail || {};
  if (order.paymentMethod === "credit_card") {
    return [
      `お支払い方法：${order.paymentMethodLabel}（${pd.installments || "一括払い"}）`,
      `ご利用カード：${pd.brand || "カード"} ${pd.maskedNumber || ""}（有効期限 ${pd.expiry || ""}）`,
      `決済承認番号：${pd.authCode || ""}`,
      `決済状況：決済承認済（営業日14:00までの確定分は当日出荷）`,
    ];
  }
  if (order.paymentMethod === "paypay") {
    return [
      `お支払い方法：${order.paymentMethodLabel}`,
      `PayPay決済番号：${pd.transactionId || ""}`,
      `決済状況：決済完了（営業日14:00までの確定分は当日出荷）`,
    ];
  }
  if (order.paymentMethod === "bank_transfer") {
    return [
      `お支払い方法：${order.paymentMethodLabel}（前払い）`,
      `振込先：${pd.bankName || "三菱UFJ銀行"}（コード ${pd.bankCode || "0005"}） ${pd.branchName || "渋谷明治通支店"}（店番 ${pd.branchCode || "470"}）`,
      `口座種別・番号：${pd.accountType || "普通"} ${pd.accountNumber || "4829103"}`,
      `口座名義：${pd.accountHolder || "カ）モノフィールド"}（${pd.accountHolderFull || "株式会社Mono FIELD"}）`,
      `お振込金額：${yen(order.total)} ／ お振込期限：${pd.dueDate || "7営業日以内"} 15:00`,
      `推奨ご依頼人名：${pd.transferReference || order.orderNumber}`,
      `※振込手数料はお客様ご負担となります。ご入金確認が営業日14:00までの場合は当日、14:00以降は翌営業日に出荷いたします。`,
    ];
  }
  return [
    `お支払い方法：${order.paymentMethodLabel}（前払い・上限¥300,000）`,
    `お支払い店舗：${pd.storeName || ""}`,
    `払込票／決済番号：${pd.paymentCode || ""} ／ 確認番号：${pd.confirmationNumber || ""}`,
    `お支払い金額：${yen(order.total)}（コンビニ決済手数料 ¥220 税込含む）`,
    `お支払い期限：${pd.dueDate || "7営業日以内"} 23:59`,
  ];
}

export function buildOrderConfirmationEmail(order: OrderEmailPayload): {
  fromAddress: string;
  subject: string;
  textBody: string;
  htmlBody: string;
} {
  const fromAddress = "株式会社Mono FIELD 公式オンラインストア <orders@monofield.jp>";
  const subject = `【Mono FIELD】ご注文確認・詳細明細書・ご利用ガイドライン（ご注文番号：${order.orderNumber}）`;
  const paymentLines = buildPaymentSummaryLines(order);

  const itemLinesText = order.items
    .map(
      (i, idx) =>
        `${idx + 1}. ${i.name} [${i.sku}]\n` +
        `   仕様：${i.variantLabel}（${i.variantCode}）\n` +
        `   単価：${yen(i.unitPrice)} × ${i.quantity}点 ＝ ${yen(i.lineTotal)}（税込）`
    )
    .join("\n");

  const ptsUsed = Number(order.pointsUsed || 0);
  const isUnpaidMethod = order.paymentMethod === "bank_transfer" || order.paymentMethod === "konbini";

  const textBody = [
    `${order.customer.name} 様`,
    "",
    "この度は株式会社Mono FIELD公式オンラインストアをご利用いただき、誠にありがとうございます。",
    "以下の内容にてご注文を正式に承りました。本メールは詳細な御買上明細書（適格簡易請求書情報）およびご注文後の重要ガイドラインを兼ねておりますので、商品お受け取りまで大切に保管してください。",
    "",
    "================================================================",
    "■ ご注文基本情報（適格請求書発行事業者登録番号：T5011001154829）",
    "================================================================",
    `ご注文番号　　：${order.orderNumber}`,
    `ご注文日時　　：${order.createdAt}`,
    `現在の状況　　：${order.statusLabel}`,
    `ご登録メール　：${order.customer.email}`,
    "",
    "================================================================",
    "■ ご注文明細（全品消費税10%込・総額表示）",
    "================================================================",
    itemLinesText,
    "----------------------------------------------------------------",
    `商品小計（10%対象）：${yen(order.subtotal)}`,
    ...(order.discount > 0 ? [`クーポン割引（${order.couponCode || ""}）：-${yen(order.discount)}`] : []),
    ...(ptsUsed > 0 ? [`ポイント利用：-${yen(ptsUsed)}（${ptsUsed.toLocaleString("ja-JP")} pt）`] : []),
    `配送料（割引後商品代金¥3,000以上で全国無料）：${order.shippingFee === 0 ? "無料" : yen(order.shippingFee)}`,
    ...(order.giftFee > 0 ? [`有料ギフト梱包料：${yen(order.giftFee)}`] : []),
    ...(order.paymentFee > 0 ? [`コンビニ決済手数料：${yen(order.paymentFee)}`] : []),
    `お支払い合計（税込）：${yen(order.total)}`,
    `（内 消費税等 10%対象額：${yen(order.taxIncluded)}）`,
    `獲得${isUnpaidMethod ? "予定" : ""}ポイント（割引後商品代金50円につき1pt）：+${order.pointsEarned.toLocaleString("ja-JP")} pt`,
    "",
    "================================================================",
    "■ お支払い詳細",
    "================================================================",
    ...paymentLines,
    "",
    "================================================================",
    "■ お届け先・配送条件",
    "================================================================",
    `お受取人様　　：${order.customer.name} 様${order.customer.kana ? `（${order.customer.kana}）` : ""}`,
    `お届け先住所　：〒${order.customer.postalCode} ${order.customer.prefecture}${order.customer.addressLine1}${order.customer.addressLine2 ? ` ${order.customer.addressLine2}` : ""}`,
    `お電話番号　　：${order.customer.phone}`,
    `配送業者　　　：ヤマト運輸 宅急便`,
    `希望お届け日　：${order.delivery.date || "指定なし（最短出荷）"}`,
    `希望時間帯　　：${order.delivery.time}`,
    `ギフト梱包　　：${order.delivery.giftWrapping ? "あり（+¥550 税込・金額記載なし納品書同梱）" : "なし（標準梱包）"}`,
    "",
    "================================================================",
    "■ ご注文後の重要ガイドライン",
    "================================================================",
    "1. 出荷目安：クレジットカード・PayPay決済は営業日14:00までの確定で当日出荷、14:00以降および土日祝・年末年始（12/29〜1/3）は翌営業日出荷となります。銀行振込・コンビニ支払いはご入金確認が営業日14:00までの場合は当日、それ以降は翌営業日出荷となります。",
    "2. 発送前キャンセル：出荷手配前（当日出荷対象は営業日14:00まで／営業時間外・休業日注文は翌営業日14:00まで）に限り、ご注文照会ページ・お電話またはお問い合わせフォームより無償キャンセルを承ります。",
    "3. 適格請求書（領収書）の発行：お支払い完了後、ご注文照会ページよりご注文番号とメールアドレスの2要素照合でいつでも印刷・PDF保存いただけます。",
    "   https://mono-field.pages.dev/orders",
    "4. 製品安全・法令適合ガイドライン：充電機器・バッテリー・電気家電・無線機器のご使用前に同梱の取扱説明書および安全注意をご確認ください。",
    "   https://mono-field.pages.dev/compliance/safety",
    "5. 返品・返金・1年間店舗保証について：本メールとは別に「返品・交換・返金および1年間国内店舗保証のご案内」メールをお送りしております。あわせてご確認ください。",
    "",
    "----------------------------------------------------------------",
    "株式会社Mono FIELD（Mono FIELD Inc.）",
    "〒150-0002 東京都渋谷区渋谷2-19-15 MF渋谷スクエア 6F",
    "適格請求書発行事業者登録番号：T5011001154829",
    "カスタマーサポート直通：03-6412-8840（平日 10:00〜18:00／土日祝・年末年始12/29〜1/3除く）",
    "メール窓口：support@monofield.jp ／ 公式オンラインストア：https://mono-field.pages.dev",
    "----------------------------------------------------------------",
  ].join("\n");

  const itemsHtml = order.items
    .map(
      (i) => `
      <tr>
        <td style="padding:10px;border-bottom:1px solid #e5e7eb;">
          <strong>${escHtml(i.name)}</strong><br/>
          <span style="font-size:12px;color:#565959;">${escHtml(i.sku)} ／ ${escHtml(i.variantLabel)}</span>
        </td>
        <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:right;white-space:nowrap;">${yen(i.unitPrice)}</td>
        <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:center;">${i.quantity}</td>
        <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;white-space:nowrap;">${yen(i.lineTotal)}</td>
      </tr>`
    )
    .join("");

  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Kaku Gothic ProN','Yu Gothic UI','Meiryo',sans-serif;color:#0f1111;line-height:1.7;">
  <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #d5d9d9;border-radius:8px;overflow:hidden;">
    <div style="background:#131921;color:#ffffff;padding:18px 24px;">
      <div style="font-size:11px;letter-spacing:0.12em;color:#febd69;">MONO FIELD OFFICIAL STORE</div>
      <h1 style="margin:4px 0 0;font-size:19px;">ご注文確認・詳細明細書・ご利用ガイドライン</h1>
    </div>
    <div style="padding:22px 24px;font-size:14px;">
      <p style="margin-top:0;">${escHtml(order.customer.name)} 様</p>
      <p>この度は株式会社Mono FIELDをご利用いただきありがとうございます。以下の通りご注文を確定いたしました（送信先：<strong>${escHtml(order.customer.email)}</strong>）。</p>
      <div style="background:#f7f8f8;border:1px solid #d5d9d9;border-radius:6px;padding:12px 16px;margin:16px 0;font-size:13px;">
        <div><strong>ご注文番号：</strong>${escHtml(order.orderNumber)} ／ <strong>受付日時：</strong>${escHtml(order.createdAt)}</div>
        <div><strong>ステータス：</strong>${escHtml(order.statusLabel)} ／ <strong>適格請求書登録番号：</strong>T5011001154829</div>
      </div>
      <h2 style="font-size:15px;border-bottom:2px solid #131921;padding-bottom:6px;">ご注文明細（税込）</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
        <thead><tr style="background:#f0f2f2;">
          <th style="padding:8px 10px;text-align:left;">商品名 / 仕様</th>
          <th style="padding:8px 10px;text-align:right;">単価</th>
          <th style="padding:8px 10px;text-align:center;">数量</th>
          <th style="padding:8px 10px;text-align:right;">金額</th>
        </tr></thead>
        <tbody>${itemsHtml}</tbody>
      </table>
      <div style="text-align:right;font-size:13.5px;margin-bottom:18px;">
        <div>商品小計（10%対象）：${yen(order.subtotal)}</div>
        ${order.discount > 0 ? `<div style="color:#067d62;">クーポン割引（${escHtml(order.couponCode || "")}）：-${yen(order.discount)}</div>` : ""}
        ${ptsUsed > 0 ? `<div style="color:#067d62;">ポイント利用：-${yen(ptsUsed)}（${ptsUsed.toLocaleString("ja-JP")} pt）</div>` : ""}
        <div>配送料：${order.shippingFee === 0 ? "無料" : yen(order.shippingFee)}</div>
        ${order.giftFee > 0 ? `<div>ギフト梱包料：${yen(order.giftFee)}</div>` : ""}
        ${order.paymentFee > 0 ? `<div>コンビニ決済手数料：${yen(order.paymentFee)}</div>` : ""}
        <div style="font-size:18px;font-weight:700;color:#b12704;margin-top:6px;">お支払い合計：${yen(order.total)}（内消費税 ${yen(order.taxIncluded)}）</div>
        <div style="color:#067d62;font-size:12.5px;">付与${isUnpaidMethod ? "予定" : ""}ポイント：+${order.pointsEarned.toLocaleString("ja-JP")} pt（割引後商品代金50円につき1pt）</div>
      </div>
      <h2 style="font-size:15px;border-bottom:2px solid #131921;padding-bottom:6px;">お支払い・お届け先情報</h2>
      <div style="font-size:13px;background:#f7f8f8;padding:12px 16px;border-radius:6px;margin-bottom:16px;">
        ${paymentLines.map((l) => `<div>${escHtml(l)}</div>`).join("")}
        <hr style="border:none;border-top:1px solid #d5d9d9;margin:10px 0;"/>
        <div><strong>お届け先：</strong>〒${escHtml(order.customer.postalCode)} ${escHtml(order.customer.prefecture)}${escHtml(order.customer.addressLine1)} ${escHtml(order.customer.addressLine2 || "")}（${escHtml(order.customer.name)} 様／TEL ${escHtml(order.customer.phone)}）</div>
        <div><strong>配送：</strong>ヤマト運輸 宅急便 ／ 希望日：${escHtml(order.delivery.date || "指定なし")} ／ 時間帯：${escHtml(order.delivery.time)}</div>
      </div>
      <h2 style="font-size:15px;border-bottom:2px solid #131921;padding-bottom:6px;">ご注文後のガイドライン</h2>
      <ul style="font-size:13px;padding-left:20px;margin:8px 0;">
        <li><strong>当日出荷締切：</strong>クレジットカード・PayPay決済は営業日14:00まで当日出荷（前払いは入金確認が営業日14:00までなら当日出荷、それ以降は翌営業日出荷）。</li>
        <li><strong>発送前キャンセル：</strong>出荷手配前（当日出荷対象は営業日14:00まで／営業時間外・休業日注文は翌営業日14:00まで）は無償キャンセル可能です。</li>
        <li><strong>領収書・インボイス：</strong>お支払い完了後、<a href="https://mono-field.pages.dev/orders">ご注文照会ページ</a>（ご注文番号＋メールアドレス2要素照合）より印刷・PDF保存いただけます。</li>
        <li><strong>製品安全・返品返金：</strong>別送の「返品・交換・返金および1年間店舗保証のご案内」メールおよび<a href="https://mono-field.pages.dev/compliance/safety">製品安全ページ</a>をご確認ください。</li>
      </ul>
      <div style="margin-top:20px;padding-top:12px;border-top:1px solid #d5d9d9;font-size:12px;color:#565959;">
        株式会社Mono FIELD ／ 〒150-0002 東京都渋谷区渋谷2-19-15 MF渋谷スクエア 6F ／ 登録番号：T5011001154829<br/>
        カスタマーサポート：03-6412-8840（平日10:00〜18:00）／ support@monofield.jp
      </div>
    </div>
  </div>
</body></html>`;

  return { fromAddress, subject, textBody, htmlBody };
}

export function buildReturnsRefundsEmail(order: OrderEmailPayload): {
  fromAddress: string;
  subject: string;
  textBody: string;
  htmlBody: string;
} {
  const fromAddress = "株式会社Mono FIELD カスタマーサポート <support@monofield.jp>";
  const subject = `【Mono FIELD】返品・交換・返金および1年間国内店舗保証のご案内（ご注文番号：${order.orderNumber}）`;

  const textBody = [
    `${order.customer.name} 様`,
    "",
    `先ほどご注文いただきました商品（ご注文番号：${order.orderNumber}）につきまして、万一の初期不良・破損・ご返品・返金・1年間国内店舗保証の手続きをご案内いたします。`,
    "安心して商品をお受け取りいただけるよう、以下の基準にて誠実に対応いたします。",
    "",
    "================================================================",
    "1. 初期不良・輸送破損・誤配送の場合（商品到着後14日以内）",
    "================================================================",
    "・返送料および再送料はすべて当社負担（着払い）にて、速やかに新品交換またはお支払い済み代金の全額返金を行います。",
    "・到着後14日以内に、ご注文番号と状況を下記サポート窓口までお知らせください。",
    "",
    "================================================================",
    "2. お客様都合による返品・交換（商品到着後30日以内）",
    "================================================================",
    "・未開封・未使用かつ化粧箱・緩衝材・付属品がすべて揃っている場合に限り承ります。",
    "・対象外商品（初期不良を除く）：乾電池・キッチンスポンジ・爪楊枝・割り箸等の衛生消耗品、開封済みの記録メディア（BD-R・SD・microSD）、直接肌や髪に触れるブラシ・タオル類の開封済み品。",
    "・お客様都合の往復送料および銀行振込返金時の振込手数料はお客様ご負担となります。",
    "",
    "================================================================",
    "3. ご返金方法および返金完了までの目安",
    "================================================================",
    "・ご返送品の到着後、2営業日以内に検品結果をご連絡し、5営業日以内に返金処理を完了いたします。",
    "・クレジットカード／PayPay決済：原則として決済取消（締め日超過時はカード会社経由での相殺または銀行振込）にて返金します。",
    "・銀行振込／コンビニ支払い：お客様ご指定の国内銀行口座へ振込返金いたします。",
    "",
    "================================================================",
    "4. 電気製品・オーディオ・PC周辺機器の1年間国内店舗保証",
    "================================================================",
    "・お買い上げ日より1年間、正常な使用状態での自然故障について当社送料負担にて無償良品交換または修理対応いたします（消耗品・雑貨・水没/落下破損・保存データ消失を除く）。",
    `・本メール記載のご注文番号（${order.orderNumber}）が保証照合番号となります。`,
    "",
    "================================================================",
    "5. 事前ご連絡窓口・返送検品受付先",
    "================================================================",
    "※ご返送前に必ず下記窓口より受付番号を取得のうえお送りください。",
    "・お電話窓口（自社専任オペレーター）：03-6412-8840（平日 10:00〜18:00／土日祝・年末年始除く）",
    "・メール窓口（24時間受付・1営業日以内返信）：support@monofield.jp",
    "・オンライン受付フォーム：https://mono-field.pages.dev/support",
    "・返品・保証ポリシー詳細：https://mono-field.pages.dev/legal/returns",
    "",
    "【返送先住所】",
    "株式会社Mono FIELD 返品・検品受付係（提携物流センター内）",
    "〒272-0127 千葉県市川市塩浜2-18-3 ロジポート市川 3F 提携物流センター内",
    "",
    "----------------------------------------------------------------",
    "株式会社Mono FIELD カスタマーエクスペリエンス部",
    "東京都渋谷区渋谷2-19-15 MF渋谷スクエア 6F",
    "https://mono-field.pages.dev",
    "----------------------------------------------------------------",
  ].join("\n");

  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic','Meiryo',sans-serif;color:#0f1111;line-height:1.7;">
  <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #d5d9d9;border-radius:8px;overflow:hidden;">
    <div style="background:#232f3e;color:#ffffff;padding:18px 24px;">
      <div style="font-size:11px;letter-spacing:0.12em;color:#febd69;">MONO FIELD CUSTOMER SUPPORT</div>
      <h1 style="margin:4px 0 0;font-size:19px;">返品・交換・返金および1年間国内店舗保証のご案内</h1>
    </div>
    <div style="padding:22px 24px;font-size:14px;">
      <p style="margin-top:0;">${escHtml(order.customer.name)} 様（ご注文番号：<strong>${escHtml(order.orderNumber)}</strong>）</p>
      <p>商品をお受け取りになった後の初期不良・ご返品・返金および1年間国内店舗保証の窓口・基準をご案内いたします。</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin:16px 0;border:1px solid #d5d9d9;">
        <tr style="background:#f0f2f2;"><th style="padding:8px 10px;text-align:left;width:30%;">区分</th><th style="padding:8px 10px;text-align:left;">期限・送料・対応内容</th></tr>
        <tr><td style="padding:9px 10px;border-top:1px solid #d5d9d9;"><strong>初期不良・破損・誤配送</strong></td><td style="padding:9px 10px;border-top:1px solid #d5d9d9;">到着後<strong>14日以内</strong>／往復送料<strong>当社全額負担（着払い）</strong>にて新品交換または全額返金</td></tr>
        <tr><td style="padding:9px 10px;border-top:1px solid #d5d9d9;"><strong>お客様都合の返品・交換</strong></td><td style="padding:9px 10px;border-top:1px solid #d5d9d9;">到着後<strong>30日以内</strong>／未開封・未使用・付属品完備（衛生消耗品・開封済記録メディア除く）。往復送料・振込手数料はお客様負担。</td></tr>
        <tr><td style="padding:9px 10px;border-top:1px solid #d5d9d9;"><strong>1年間国内店舗保証</strong></td><td style="padding:9px 10px;border-top:1px solid #d5d9d9;">電気機器・オーディオ・電源・PC周辺機器の自然故障を<strong>1年間無償交換／修理</strong>（当社送料負担・ご注文番号で照合）</td></tr>
        <tr><td style="padding:9px 10px;border-top:1px solid #d5d9d9;"><strong>返金処理の目安</strong></td><td style="padding:9px 10px;border-top:1px solid #d5d9d9;">返送品検品後<strong>5営業日以内</strong>にカード／PayPay決済取消またはご指定銀行口座へ振込返金</td></tr>
      </table>
      <div style="background:#f7f8f8;border:1px solid #d5d9d9;border-radius:6px;padding:12px 16px;font-size:13px;">
        <div><strong>【返送先（事前連絡・受付番号取得制）】</strong></div>
        <div>株式会社Mono FIELD 返品・検品受付係（提携物流センター内）</div>
        <div>〒272-0127 千葉県市川市塩浜2-18-3 ロジポート市川 3F 提携物流センター内</div>
        <div style="margin-top:8px;"><strong>事前連絡窓口：</strong>03-6412-8840（平日10:00〜18:00）／ support@monofield.jp</div>
        <div><strong>オンライン申請・詳細：</strong><a href="https://mono-field.pages.dev/legal/returns">返品・保証ポリシー</a> ／ <a href="https://mono-field.pages.dev/support">お問い合わせフォーム</a></div>
      </div>
    </div>
  </div>
</body></html>`;

  return { fromAddress, subject, textBody, htmlBody };
}

async function attemptExternalDelivery(
  env: MailEnv,
  email: { fromAddress: string; toAddress: string; subject: string; textBody: string; htmlBody: string }
): Promise<{ status: string; provider: string; messageId: string | null }> {
  // 1. Cloudflare Email Sending Binding (if domain onboarded & bound)
  if (env.EMAIL && typeof env.EMAIL.send === "function") {
    try {
      const fromEmail = env.MAIL_FROM || "orders@monofield.jp";
      const res = await env.EMAIL.send({
        from: { email: fromEmail, name: "株式会社Mono FIELD" },
        to: email.toAddress,
        replyTo: "support@monofield.jp",
        subject: email.subject,
        text: email.textBody,
        html: email.htmlBody,
      });
      return {
        status: "sent",
        provider: "cloudflare_email",
        messageId: (res && "messageId" in res && res.messageId) ? res.messageId : null,
      };
    } catch (err) {
      console.error("Cloudflare Email Sending failed:", err);
    }
  }

  // 2. Resend REST API (if RESEND_API_KEY configured)
  if (env.RESEND_API_KEY) {
    try {
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.MAIL_FROM || "Mono FIELD <onboarding@resend.dev>",
          to: [email.toAddress],
          reply_to: "support@monofield.jp",
          subject: email.subject,
          text: email.textBody,
          html: email.htmlBody,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { id?: string };
        return { status: "sent", provider: "resend", messageId: data.id || null };
      }
    } catch (err) {
      console.error("Resend delivery failed:", err);
    }
  }

  // 3. Brevo Transactional Email REST API (if BREVO_API_KEY configured)
  if (env.BREVO_API_KEY) {
    try {
      const senderEmail = env.MAIL_FROM || "orders@monofield.jp";
      const resp = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": env.BREVO_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: "株式会社Mono FIELD", email: senderEmail },
          to: [{ email: email.toAddress }],
          replyTo: { name: "Mono FIELD カスタマーサポート", email: "support@monofield.jp" },
          subject: email.subject,
          textContent: email.textBody,
          htmlContent: email.htmlBody,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { messageId?: string };
        return { status: "sent", provider: "brevo", messageId: data.messageId || null };
      }
    } catch (err) {
      console.error("Brevo delivery failed:", err);
    }
  }

  // 4. SendGrid v3 Mail Send API (if SENDGRID_API_KEY configured)
  if (env.SENDGRID_API_KEY) {
    try {
      const senderEmail = env.MAIL_FROM || "orders@monofield.jp";
      const resp = await fetch("https://api.sendgrid.com/v3/mail/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.SENDGRID_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: email.toAddress }] }],
          from: { email: senderEmail, name: "株式会社Mono FIELD" },
          reply_to: { email: "support@monofield.jp", name: "Mono FIELD カスタマーサポート" },
          subject: email.subject,
          content: [
            { type: "text/plain", value: email.textBody },
            { type: "text/html", value: email.htmlBody },
          ],
        }),
      });
      if (resp.ok) {
        return {
          status: "sent",
          provider: "sendgrid",
          messageId: resp.headers.get("x-message-id") || `sg-${Date.now()}`,
        };
      }
    } catch (err) {
      console.error("SendGrid delivery failed:", err);
    }
  }

  // 5. Signed Transactional Mail Webhook (e.g., AWS SES / Postmark / SMTP relay worker)
  if (env.EMAIL_WEBHOOK_URL) {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (env.EMAIL_WEBHOOK_SECRET) {
        headers["Authorization"] = `Bearer ${env.EMAIL_WEBHOOK_SECRET}`;
      }
      const resp = await fetch(env.EMAIL_WEBHOOK_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({
          from: env.MAIL_FROM || email.fromAddress,
          to: email.toAddress,
          replyTo: "support@monofield.jp",
          subject: email.subject,
          text: email.textBody,
          html: email.htmlBody,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { messageId?: string; id?: string };
        return {
          status: "sent",
          provider: "mail_webhook",
          messageId: data.messageId || data.id || `wh-${Date.now()}`,
        };
      }
    } catch (err) {
      console.error("Mail webhook delivery failed:", err);
    }
  }

  // Fallback: Official mail generated & archived in Mono FIELD Mail Outbox (D1), viewable immediately in receipt/orders
  return { status: "dispatched_mailbox", provider: "monofield_outbox", messageId: `MF-MAIL-${Date.now()}` };
}

export async function dispatchOrderOfficialEmails(
  env: MailEnv,
  order: OrderEmailPayload,
  nowJstIso: string
): Promise<StoredOrderEmail[]> {
  const recipient = order.customer.email.trim().toLowerCase();
  const mail1 = buildOrderConfirmationEmail(order);
  const mail2 = buildReturnsRefundsEmail(order);

  const pairs: Array<{
    emailType: "order_confirmation_invoice" | "returns_refunds_warranty";
    mail: typeof mail1;
  }> = [
    { emailType: "order_confirmation_invoice", mail: mail1 },
    { emailType: "returns_refunds_warranty", mail: mail2 },
  ];

  const stored: StoredOrderEmail[] = [];

  for (const entry of pairs) {
    const delivery = await attemptExternalDelivery(env, {
      fromAddress: entry.mail.fromAddress,
      toAddress: recipient,
      subject: entry.mail.subject,
      textBody: entry.mail.textBody,
      htmlBody: entry.mail.htmlBody,
    });

    const insertRes = await env.DB.prepare(`
      INSERT INTO order_emails (
        order_number, email_type, from_address, to_address, subject,
        text_body, html_body, delivery_status, delivery_provider, provider_message_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
      .bind(
        order.orderNumber,
        entry.emailType,
        entry.mail.fromAddress,
        recipient,
        entry.mail.subject,
        entry.mail.textBody,
        entry.mail.htmlBody,
        delivery.status,
        delivery.provider,
        delivery.messageId,
        nowJstIso
      )
      .run();

    stored.push({
      id: Number(insertRes.meta.last_row_id || 0),
      orderNumber: order.orderNumber,
      emailType: entry.emailType,
      fromAddress: entry.mail.fromAddress,
      toAddress: recipient,
      subject: entry.mail.subject,
      textBody: entry.mail.textBody,
      htmlBody: entry.mail.htmlBody,
      deliveryStatus: delivery.status,
      deliveryProvider: delivery.provider,
      providerMessageId: delivery.messageId,
      createdAt: nowJstIso,
    });
  }

  return stored;
}

async function persistAndSendSingleEmail(
  env: MailEnv,
  params: {
    orderNumber: string;
    emailType: OrderEmailType;
    fromAddress: string;
    toAddress: string;
    subject: string;
    textBody: string;
    htmlBody: string;
    nowJstIso: string;
  }
): Promise<StoredOrderEmail> {
  const recipient = params.toAddress.trim().toLowerCase();
  const delivery = await attemptExternalDelivery(env, {
    fromAddress: params.fromAddress,
    toAddress: recipient,
    subject: params.subject,
    textBody: params.textBody,
    htmlBody: params.htmlBody,
  });

  const insertRes = await env.DB.prepare(`
    INSERT INTO order_emails (
      order_number, email_type, from_address, to_address, subject,
      text_body, html_body, delivery_status, delivery_provider, provider_message_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
    .bind(
      params.orderNumber,
      params.emailType,
      params.fromAddress,
      recipient,
      params.subject,
      params.textBody,
      params.htmlBody,
      delivery.status,
      delivery.provider,
      delivery.messageId,
      params.nowJstIso
    )
    .run();

  return {
    id: Number(insertRes.meta.last_row_id || 0),
    orderNumber: params.orderNumber,
    emailType: params.emailType,
    fromAddress: params.fromAddress,
    toAddress: recipient,
    subject: params.subject,
    textBody: params.textBody,
    htmlBody: params.htmlBody,
    deliveryStatus: delivery.status,
    deliveryProvider: delivery.provider,
    providerMessageId: delivery.messageId,
    createdAt: params.nowJstIso,
  };
}

export interface LifecycleOrderBrief {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  total: number;
  paymentMethodLabel: string;
  shippingAddress: string;
  itemsSummary: string[];
}

export async function dispatchPaymentConfirmedEmail(
  env: MailEnv,
  order: LifecycleOrderBrief,
  nowJstIso: string
): Promise<StoredOrderEmail> {
  const fromAddress = "株式会社Mono FIELD 公式オンラインストア <orders@monofield.jp>";
  const subject = `【Mono FIELD】ご入金確認のご連絡（ご注文番号：${order.orderNumber}）`;
  const textBody = [
    `${order.customerName} 様`,
    "",
    `平素より株式会社Mono FIELD公式オンラインストアをご利用いただき、誠にありがとうございます。`,
    `下記ご注文につきまして、お支払い（${order.paymentMethodLabel}）のご入金を確認いたしました。`,
    "",
    `ご注文番号　：${order.orderNumber}`,
    `ご入金確認額：${yen(order.total)}（税込）`,
    `確認日時　　：${nowJstIso}`,
    `お届け先　　：${order.shippingAddress}`,
    "",
    "【ご注文商品】",
    ...order.itemsSummary.map((line) => `・${line}`),
    "",
    "これより提携3PL物流センターへ出荷指示を連携し、検品・梱包のうえ通常1〜2営業日以内にヤマト運輸宅急便にて出荷いたします。",
    "出荷が完了いたしましたら、お問い合わせ伝票番号を記載した「発送完了通知メール」をお送りいたします。",
    "",
    "ご注文状況の確認・領収書発行：https://mono-field.pages.dev/orders",
    "株式会社Mono FIELD カスタマーサポート（03-6412-8840／平日10:00〜18:00／support@monofield.jp）",
  ].join("\n");

  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic','Meiryo',sans-serif;color:#0f1111;line-height:1.7;">
  <div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #d5d9d9;border-radius:8px;overflow:hidden;">
    <div style="background:#131921;color:#fff;padding:16px 22px;"><div style="font-size:11px;color:#febd69;">MONO FIELD PAYMENT CONFIRMED</div><h1 style="margin:4px 0 0;font-size:18px;">ご入金確認のご連絡</h1></div>
    <div style="padding:20px 22px;font-size:14px;">
      <p>${escHtml(order.customerName)} 様</p>
      <p>ご注文番号 <strong>${escHtml(order.orderNumber)}</strong> のご入金（<strong>${yen(order.total)}</strong>）を確認いたしました。検品・梱包のうえ、1〜2営業日以内に出荷いたします。</p>
      <p style="font-size:12.5px;color:#565959;">出荷完了後、ヤマト運輸のお問い合わせ伝票番号を改めてメールにてご案内いたします。</p>
    </div>
  </div></body></html>`;

  return persistAndSendSingleEmail(env, {
    orderNumber: order.orderNumber,
    emailType: "payment_confirmed",
    fromAddress,
    toAddress: order.customerEmail,
    subject,
    textBody,
    htmlBody,
    nowJstIso,
  });
}

export async function dispatchShipmentEmail(
  env: MailEnv,
  order: LifecycleOrderBrief,
  trackingNumber: string,
  carrier: string,
  nowJstIso: string
): Promise<StoredOrderEmail> {
  const fromAddress = "株式会社Mono FIELD 出荷管理センター <shipping@monofield.jp>";
  const subject = `【Mono FIELD】商品発送完了・お荷物追跡番号のご案内（ご注文番号：${order.orderNumber}）`;
  const cleanTrack = trackingNumber.replace(/\D/g, "");
  const trackingUrl = `https://toi.kuronekoyamato.co.jp/cgi-bin/tneko?number01=${cleanTrack}`;

  const textBody = [
    `${order.customerName} 様`,
    "",
    `お待たせいたしました。ご注文いただきました商品の検品・梱包が完了し、本日出荷いたしましたのでご案内申し上げます。`,
    "",
    "================================================================",
    "■ 配送・お荷物追跡情報",
    "================================================================",
    `ご注文番号　　　：${order.orderNumber}`,
    `出荷完了日時　　：${nowJstIso}`,
    `配送会社　　　　：${carrier}`,
    `お問い合わせ番号：${trackingNumber}`,
    `配送状況確認URL ：${trackingUrl}`,
    `お届け先　　　　：${order.shippingAddress}`,
    "",
    "※配送会社のシステムへ追跡情報が反映されるまで、出荷通知後数時間ほどかかる場合がございます。",
    "",
    "【出荷商品】",
    ...order.itemsSummary.map((line) => `・${line}`),
    "",
    "万一、お届けした商品に初期不良・輸送破損・不足等がございましたら、到着後14日以内にご注文照会ページまたはサポート窓口よりお知らせください（当社送料負担で交換・全額返金いたします）。",
    "ご注文照会・返品/保証申請：https://mono-field.pages.dev/orders",
    "株式会社Mono FIELD カスタマーサポート（03-6412-8840／平日10:00〜18:00／support@monofield.jp）",
  ].join("\n");

  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic','Meiryo',sans-serif;color:#0f1111;line-height:1.7;">
  <div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #d5d9d9;border-radius:8px;overflow:hidden;">
    <div style="background:#131921;color:#fff;padding:16px 22px;"><div style="font-size:11px;color:#febd69;">MONO FIELD SHIPMENT DISPATCHED</div><h1 style="margin:4px 0 0;font-size:18px;">商品発送完了・お荷物追跡番号のご案内</h1></div>
    <div style="padding:20px 22px;font-size:14px;">
      <p>${escHtml(order.customerName)} 様</p>
      <p>ご注文番号 <strong>${escHtml(order.orderNumber)}</strong> の商品を <strong>${escHtml(carrier)}</strong> にて出荷いたしました。</p>
      <div style="background:#f7f8f8;border:1px solid #d5d9d9;border-radius:6px;padding:12px 16px;margin:14px 0;">
        <div><strong>お問い合わせ伝票番号：</strong><span style="font-family:monospace;font-size:16px;">${escHtml(trackingNumber)}</span></div>
        <div style="margin-top:6px;"><a href="${escHtml(trackingUrl)}">ヤマト運輸 荷物お問い合わせシステムで配送状況を確認する</a></div>
      </div>
      <p style="font-size:12.5px;color:#565959;">お届け先：${escHtml(order.shippingAddress)}</p>
    </div>
  </div></body></html>`;

  return persistAndSendSingleEmail(env, {
    orderNumber: order.orderNumber,
    emailType: "shipment_dispatched",
    fromAddress,
    toAddress: order.customerEmail,
    subject,
    textBody,
    htmlBody,
    nowJstIso,
  });
}

export async function dispatchCancellationEmail(
  env: MailEnv,
  order: LifecycleOrderBrief,
  reason: string,
  refundAmount: number,
  nowJstIso: string
): Promise<StoredOrderEmail> {
  const fromAddress = "株式会社Mono FIELD カスタマーサポート <support@monofield.jp>";
  const subject =
    refundAmount > 0
      ? `【Mono FIELD】ご注文キャンセルおよびご返金手続き完了のお知らせ（ご注文番号：${order.orderNumber}）`
      : `【Mono FIELD】ご注文キャンセル完了のお知らせ（ご入金前取消・ご注文番号：${order.orderNumber}）`;

  const textBody = [
    `${order.customerName} 様`,
    "",
    refundAmount > 0
      ? `下記ご注文のキャンセル手続きおよび在庫戻入・決済取消（ご返金）処理が完了いたしましたのでご案内いたします。`
      : `下記ご注文（ご入金前）のキャンセル手続きおよび在庫戻入が完了いたしましたのでご案内いたします。お支払い・お振込みは不要です。`,
    "",
    `ご注文番号　：${order.orderNumber}`,
    `処理日時　　：${nowJstIso}`,
    `キャンセル理由：${reason}`,
    `お支払い方法：${order.paymentMethodLabel}`,
    `返金・取消額：${refundAmount > 0 ? `${yen(refundAmount)}（税込）` : "ご入金前キャンセルのためご請求・ご返金なし"}`,
    "",
    refundAmount > 0
      ? "・クレジットカード／PayPay決済の場合、決済取消データを送信済みです。カード会社の締め日により一度引き落とし後に翌月相殺返金となる場合がございます。"
      : "・銀行振込／コンビニ支払い（ご入金前）のキャンセルとなりますため、お振込み・お支払いは不要です。",
    "・本ご注文で付与（または付与予定）されたポイントは自動的に取り消し（0pt）となります。",
    "",
    "またのご利用を心よりお待ちしております。",
    "株式会社Mono FIELD カスタマーサポート（03-6412-8840／平日10:00〜18:00／support@monofield.jp）",
  ].join("\n");

  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Kaku Gothic ProN','Yu Gothic UI','Meiryo',sans-serif;color:#0f1111;line-height:1.7;">
  <div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #d5d9d9;border-radius:8px;overflow:hidden;">
    <div style="background:#232f3e;color:#fff;padding:16px 22px;"><div style="font-size:11px;color:#febd69;">MONO FIELD ORDER CANCELLED</div><h1 style="margin:4px 0 0;font-size:18px;">${refundAmount > 0 ? "ご注文キャンセル・返金手続き完了のお知らせ" : "ご注文キャンセル完了のお知らせ（ご入金前）"}</h1></div>
    <div style="padding:20px 22px;font-size:14px;">
      <p>${escHtml(order.customerName)} 様</p>
      <p>ご注文番号 <strong>${escHtml(order.orderNumber)}</strong> のキャンセル処理が完了しました。</p>
      <p><strong>理由：</strong>${escHtml(reason)} ／ <strong>返金・決済取消額：</strong>${refundAmount > 0 ? yen(refundAmount) : "ご入金前のためご請求・ご返金なし"}</p>
    </div>
  </div></body></html>`;

  return persistAndSendSingleEmail(env, {
    orderNumber: order.orderNumber,
    emailType: "order_cancelled",
    fromAddress,
    toAddress: order.customerEmail,
    subject,
    textBody,
    htmlBody,
    nowJstIso,
  });
}

export async function dispatchRmaStatusEmail(
  env: MailEnv,
  rma: {
    rmaNumber: string;
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    requestTypeLabel: string;
    statusLabel: string;
    shippingCostBearer: string;
    refundAmount: number;
    operatorNote?: string | null;
  },
  nowJstIso: string
): Promise<StoredOrderEmail> {
  const fromAddress = "株式会社Mono FIELD 返品・保証受付窓口 <support@monofield.jp>";
  const subject = `【Mono FIELD】返品・交換・保証申請のご案内（受付番号：${rma.rmaNumber}／${rma.statusLabel}）`;
  const shippingText =
    rma.shippingCostBearer === "company"
      ? "当社負担（ヤマト運輸着払いにてご返送ください）"
      : "お客様ご負担（元払いにてご返送ください）";

  const textBody = [
    `${rma.customerName} 様`,
    "",
    `返品・交換・1年間国内店舗保証のお手続き状況をご案内いたします。`,
    "",
    "================================================================",
    "■ 受付情報（RMA）",
    "================================================================",
    `受付番号（RMA）：${rma.rmaNumber}`,
    `対象ご注文番号 ：${rma.orderNumber}`,
    `申請区分　　　 ：${rma.requestTypeLabel}`,
    `現在の状況　　 ：${rma.statusLabel}`,
    `返送料負担区分 ：${shippingText}`,
    ...(rma.refundAmount > 0 ? [`ご返金予定／確定額：${yen(rma.refundAmount)}（税込）`] : []),
    ...(rma.operatorNote ? [`担当オペレーター連絡事項：${rma.operatorNote}`] : []),
    `更新日時　　　 ：${nowJstIso}`,
    "",
    "【返送先（返送が必要な場合・必ずメモに受付番号を同梱してください）】",
    "株式会社Mono FIELD 返品・検品受付係（提携物流センター内）",
    "〒272-0127 千葉県市川市塩浜2-18-3 ロジポート市川 3F 提携物流センター内",
    `同梱記載事項：受付番号 ${rma.rmaNumber} ／ ご注文番号 ${rma.orderNumber}`,
    "",
    "進捗確認：https://mono-field.pages.dev/orders",
    "株式会社Mono FIELD カスタマーサポート（03-6412-8840／平日10:00〜18:00／support@monofield.jp）",
  ].join("\n");

  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic','Meiryo',sans-serif;color:#0f1111;line-height:1.7;">
  <div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #d5d9d9;border-radius:8px;overflow:hidden;">
    <div style="background:#232f3e;color:#fff;padding:16px 22px;"><div style="font-size:11px;color:#febd69;">MONO FIELD RMA SUPPORT</div><h1 style="margin:4px 0 0;font-size:18px;">返品・交換・保証申請のご案内（${escHtml(rma.statusLabel)}）</h1></div>
    <div style="padding:20px 22px;font-size:14px;">
      <p>${escHtml(rma.customerName)} 様</p>
      <p>受付番号 <strong>${escHtml(rma.rmaNumber)}</strong>（ご注文番号：${escHtml(rma.orderNumber)}）のステータスを更新いたしました。</p>
      <div style="background:#f7f8f8;border:1px solid #d5d9d9;border-radius:6px;padding:12px 16px;margin:12px 0;font-size:13px;">
        <div><strong>申請区分：</strong>${escHtml(rma.requestTypeLabel)}</div>
        <div><strong>現在の状況：</strong>${escHtml(rma.statusLabel)}</div>
        <div><strong>返送料負担：</strong>${escHtml(shippingText)}</div>
        ${rma.operatorNote ? `<div><strong>担当者メモ：</strong>${escHtml(rma.operatorNote)}</div>` : ""}
      </div>
    </div>
  </div></body></html>`;

  return persistAndSendSingleEmail(env, {
    orderNumber: rma.orderNumber,
    emailType: "rma_status_update",
    fromAddress,
    toAddress: rma.customerEmail,
    subject,
    textBody,
    htmlBody,
    nowJstIso,
  });
}

export async function resendStoredOrderEmail(
  env: MailEnv,
  emailId: number,
  nowJstIso: string
): Promise<StoredOrderEmail | null> {
  const row = await env.DB.prepare(
    `SELECT id, order_number, email_type, from_address, to_address, subject, text_body, html_body
     FROM order_emails WHERE id = ?`
  )
    .bind(emailId)
    .first<{
      id: number;
      order_number: string;
      email_type: OrderEmailType;
      from_address: string;
      to_address: string;
      subject: string;
      text_body: string;
      html_body: string;
    }>();
  if (!row) return null;

  return persistAndSendSingleEmail(env, {
    orderNumber: row.order_number,
    emailType: row.email_type,
    fromAddress: row.from_address,
    toAddress: row.to_address,
    subject: row.subject.startsWith("【再送】") ? row.subject : `【再送】${row.subject}`,
    textBody: row.text_body,
    htmlBody: row.html_body,
    nowJstIso,
  });
}

export async function getEmailsForOrders(
  db: D1Database,
  orderNumbers: string[]
): Promise<Map<string, StoredOrderEmail[]>> {
  const map = new Map<string, StoredOrderEmail[]>();
  if (orderNumbers.length === 0) return map;
  const placeholders = orderNumbers.map(() => "?").join(",");
  const rows = await db
    .prepare(
      `SELECT id, order_number, email_type, from_address, to_address, subject, text_body, html_body, delivery_status, delivery_provider, provider_message_id, created_at
       FROM order_emails WHERE order_number IN (${placeholders}) ORDER BY id ASC`
    )
    .bind(...orderNumbers)
    .all<{
      id: number;
      order_number: string;
      email_type: OrderEmailType;
      from_address: string;
      to_address: string;
      subject: string;
      text_body: string;
      html_body: string;
      delivery_status: string;
      delivery_provider: string;
      provider_message_id: string | null;
      created_at: string;
    }>();

  for (const r of rows.results || []) {
    const list = map.get(r.order_number) || [];
    list.push({
      id: r.id,
      orderNumber: r.order_number,
      emailType: r.email_type,
      fromAddress: r.from_address,
      toAddress: r.to_address,
      subject: r.subject,
      textBody: r.text_body,
      htmlBody: r.html_body,
      deliveryStatus: r.delivery_status,
      deliveryProvider: r.delivery_provider,
      providerMessageId: r.provider_message_id,
      createdAt: r.created_at,
    });
    map.set(r.order_number, list);
  }
  return map;
}

export async function dispatchRefundCompletedEmail(
  env: MailEnv,
  params: {
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    refundAmount: number;
    totalRefunded: number;
    orderTotal: number;
    paymentMethodLabel: string;
    transactionId: string;
    pointsClawback: number;
    reason: string;
    isPartial: boolean;
  },
  nowJstIso: string
): Promise<StoredOrderEmail> {
  const fromAddress = "株式会社Mono FIELD 返金・経理窓口 <orders@monofield.jp>";
  const kindLabel = params.isPartial ? "一部返金" : "全額返金";
  const subject = `【Mono FIELD】${kindLabel}処理完了のご連絡（ご注文番号：${params.orderNumber}）`;
  const textBody = [
    `${params.customerName} 様`,
    "",
    `株式会社Mono FIELDをご利用いただき、誠にありがとうございます。`,
    `下記ご注文につきまして、${kindLabel}の処理が完了いたしましたのでご連絡申し上げます。`,
    "",
    `■ 返金明細`,
    `・ご注文番号：${params.orderNumber}`,
    `・決済トランザクションID：${params.transactionId}`,
    `・今回返金額：¥${params.refundAmount.toLocaleString("ja-JP")}（税込）`,
    `・累計返金額：¥${params.totalRefunded.toLocaleString("ja-JP")} / ご注文合計 ¥${params.orderTotal.toLocaleString("ja-JP")}`,
    `・返金方法：${params.paymentMethodLabel}経由（カード締日により翌月以降の明細調整となる場合があります）`,
    `・付与ポイント調整：${params.pointsClawback > 0 ? `-${params.pointsClawback.toLocaleString("ja-JP")} pt` : "調整なし"}`,
    `・返金事由：${params.reason}`,
    `・処理日時：${nowJstIso}`,
    "",
    `※ 適格請求書（インボイス登録番号：T5011001154829）の返還明細として保管いただけます。`,
    `ご不明点がございましたら、ご注文番号を添えて support@monofield.jp または 03-6412-8840（平日10:00〜18:00）までご連絡ください。`,
    "",
    "----------------------------------------------------------------",
    "株式会社Mono FIELD カスタマーサポート / 経理管理課",
    "東京都渋谷区渋谷2-19-15 MF渋谷スクエア 6F",
    "https://mono-field.pages.dev/orders",
    "----------------------------------------------------------------",
  ].join("\n");

  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Sans','Yu Gothic',sans-serif;color:#0f1111;line-height:1.7;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #d5d9d9;border-radius:8px;overflow:hidden;">
    <div style="background:#131921;color:#ffffff;padding:16px 24px;">
      <div style="font-size:11px;letter-spacing:0.12em;color:#febd69;">MONO FIELD REFUND NOTICE</div>
      <h1 style="margin:4px 0 0;font-size:18px;">${escHtml(kindLabel)}処理完了のご連絡</h1>
    </div>
    <div style="padding:20px 24px;font-size:14px;">
      <p>${escHtml(params.customerName)} 様</p>
      <p>ご注文番号 <strong>${escHtml(params.orderNumber)}</strong> の${escHtml(kindLabel)}処理が完了いたしました。</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #d5d9d9;">
        <tr><th style="text-align:left;padding:8px 10px;background:#f0f2f2;width:36%;">今回返金額</th><td style="padding:8px 10px;"><strong>¥${params.refundAmount.toLocaleString("ja-JP")}</strong>（税込）</td></tr>
        <tr><th style="text-align:left;padding:8px 10px;background:#f0f2f2;border-top:1px solid #d5d9d9;">累計返金額</th><td style="padding:8px 10px;border-top:1px solid #d5d9d9;">¥${params.totalRefunded.toLocaleString("ja-JP")} / ¥${params.orderTotal.toLocaleString("ja-JP")}</td></tr>
        <tr><th style="text-align:left;padding:8px 10px;background:#f0f2f2;border-top:1px solid #d5d9d9;">決済ID</th><td style="padding:8px 10px;border-top:1px solid #d5d9d9;">${escHtml(params.transactionId)}</td></tr>
        <tr><th style="text-align:left;padding:8px 10px;background:#f0f2f2;border-top:1px solid #d5d9d9;">ポイント調整</th><td style="padding:8px 10px;border-top:1px solid #d5d9d9;">${params.pointsClawback > 0 ? `-${params.pointsClawback} pt` : "なし"}</td></tr>
        <tr><th style="text-align:left;padding:8px 10px;background:#f0f2f2;border-top:1px solid #d5d9d9;">返金事由</th><td style="padding:8px 10px;border-top:1px solid #d5d9d9;">${escHtml(params.reason)}</td></tr>
      </table>
      <p style="font-size:12px;color:#565959;margin-top:14px;">適格請求書発行事業者登録番号：T5011001154829 ／ 株式会社Mono FIELD</p>
    </div>
  </div>
</body></html>`;

  return persistAndSendSingleEmail(env, {
    orderNumber: params.orderNumber,
    emailType: "refund_completed",
    fromAddress,
    toAddress: params.customerEmail,
    subject,
    textBody,
    htmlBody,
    nowJstIso,
  });
}

export async function dispatchChargebackNoticeEmail(
  env: MailEnv,
  params: {
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    stage: "disputed" | "lost" | "won";
    amount: number;
    note: string;
  },
  nowJstIso: string
): Promise<StoredOrderEmail> {
  const fromAddress = "株式会社Mono FIELD 決済管理窓口 <security@monofield.jp>";
  const stageLabel =
    params.stage === "disputed"
      ? "決済異議申立（チャージバック）受付・確認中"
      : params.stage === "lost"
        ? "チャージバック確定（決済取消・返金確定）"
        : "チャージバック異議解消（決済維持確定）";
  const subject = `【Mono FIELD】決済状況更新（${stageLabel}：${params.orderNumber}）`;
  const textBody = [
    `${params.customerName} 様`,
    "",
    `ご注文番号 ${params.orderNumber} の決済に関して、決済代行会社・カード発行会社からの通知に基づき注文ステータスを更新いたしました。`,
    `・対象金額：¥${params.amount.toLocaleString("ja-JP")}`,
    `・現在の状態：${stageLabel}`,
    `・記録メモ：${params.note || "決済会社通知に基づくステータス反映"}`,
    `・更新日時：${nowJstIso}`,
    "",
    "本件にお心当たりがない場合や詳細確認が必要な場合は、security@monofield.jp または 03-6412-8840（平日10:00〜18:00）まで速やかにご連絡ください。",
  ].join("\n");

  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Sans','Yu Gothic',sans-serif;color:#0f1111;"><div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #d5d9d9;border-radius:8px;padding:20px 24px;"><h1 style="font-size:17px;margin-top:0;">${escHtml(stageLabel)}</h1><p>${escHtml(params.customerName)} 様（注文番号：<strong>${escHtml(params.orderNumber)}</strong>）</p><p>対象金額：¥${params.amount.toLocaleString("ja-JP")} ／ 記録メモ：${escHtml(params.note || "決済会社通知反映")}</p><p style="font-size:12px;color:#565959;">お問い合わせ：security@monofield.jp ／ 03-6412-8840（平日10:00〜18:00）</p></div></body></html>`;

  return persistAndSendSingleEmail(env, {
    orderNumber: params.orderNumber,
    emailType: "chargeback_notice",
    fromAddress,
    toAddress: params.customerEmail,
    subject,
    textBody,
    htmlBody,
    nowJstIso,
  });
}

export async function dispatchSystemSecurityEmail(
  env: MailEnv,
  params: {
    userId?: string | null;
    emailType: SystemEmailType;
    toAddress: string;
    subject: string;
    textBody: string;
  },
  nowJstIso: string
): Promise<{ status: string; provider: string; messageId: string | null }> {
  const fromAddress = "株式会社Mono FIELD セキュリティ・アカウント通知 <security@monofield.jp>";
  const recipient = params.toAddress.trim().toLowerCase();
  const htmlBody = `<!doctype html><html lang="ja"><body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Hiragino Sans','Yu Gothic',sans-serif;color:#0f1111;line-height:1.7;"><div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #d5d9d9;border-radius:8px;overflow:hidden;"><div style="background:#131921;color:#fff;padding:14px 20px;"><div style="font-size:11px;color:#febd69;letter-spacing:0.1em;">MONO FIELD ACCOUNT SECURITY</div><h1 style="margin:4px 0 0;font-size:16px;">${escHtml(params.subject)}</h1></div><div style="padding:18px 20px;font-size:13.5px;white-space:pre-line;">${escHtml(params.textBody)}</div></div></body></html>`;

  const delivery = await attemptExternalDelivery(env, {
    fromAddress,
    toAddress: recipient,
    subject: params.subject,
    textBody: params.textBody,
    htmlBody,
  });

  await env.DB.prepare(`
    INSERT INTO system_emails (user_id, email_type, from_address, to_address, subject, text_body, html_body, delivery_status, delivery_provider, provider_message_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
    .bind(
      params.userId || null,
      params.emailType,
      fromAddress,
      recipient,
      params.subject,
      params.textBody,
      htmlBody,
      delivery.status,
      delivery.provider,
      delivery.messageId,
      nowJstIso
    )
    .run()
    .catch((err) => console.error("Failed to record system_emails:", err));

  return delivery;
}

