import { FormEvent, useEffect, useMemo, useState } from "react";
import { COMPANY, FAQ_CATEGORIES } from "../data/companyAndLegal";
import { submitInquiry } from "../lib/api";
import type { AuthUser, SavedCheckoutProfile } from "../types";

interface SupportPageProps {
  user?: AuthUser | null;
  savedCheckout?: SavedCheckoutProfile | null;
  onNavigate: (path: string) => void;
}

const INQUIRY_CATEGORIES = [
  "ご注文・発送状況・発送前キャンセルのご連絡",
  "返品・交換・初期不良・輸送破損のご相談",
  "1年間国内店舗保証・動作不良・付属品について",
  "商品仕様・法令適合（PSE / 技適 / 食品衛生法）・互換性について",
  "お支払い（クレカ・PayPay・銀行振込・コンビニ）・ポイント・適格領収書について",
  "Googleログイン・保存済み住所/決済情報・マイページについて",
  "法人大口調達（6点以上）・見積書・卸売・取材のご依頼",
  "個人情報の開示・訂正・削除請求・その他のお問い合わせ",
];

const HELP_TOPICS = [
  {
    code: "01 / SHIPPING & CANCEL",
    title: "送料・当日出荷・発送前キャンセル",
    desc: "税込3,000円以上で全国送料無料。平日14時迄の決済完了で当日出荷（出荷前キャンセルは平日13:30迄）。",
    actionLabel: "配送・ご利用ガイドを見る",
    path: "/legal/shipping",
  },
  {
    code: "02 / PAYMENT & INVOICE",
    title: "4種決済・ポイント・適格領収書",
    desc: "クレカ・PayPay・銀行振込（三菱UFJ）・コンビニ払い対応。50円＝1pt還元、インボイス領収書即時発行。",
    actionLabel: "ご注文照会・領収書へ",
    path: "/orders",
  },
  {
    code: "03 / RANKING & COUPONS",
    title: "売上ランキング・クーポン利用条件",
    desc: "初回注文150円OFF（1回限り）・税込6,000円以上で1,000円OFF・メルマガ3%OFF。人気商品比較はこちら。",
    actionLabel: "売上ランキングを見る",
    path: "/ranking",
  },
  {
    code: "04 / RETURNS & WARRANTY",
    title: "初期不良14日・未使用返品30日・1年保証",
    desc: "初期不良・破損は当社全額負担で交換・返金。未開封品は30日間返品対応、電気製品は1年間国内店舗保証。",
    actionLabel: "返品・保証規定を見る",
    path: "/legal/returns",
  },
  {
    code: "05 / GOOGLE ACCOUNT",
    title: "Googleログイン・住所/カード自動保存",
    desc: "ログインなしでも購入可。Googleログインなら住所・決済情報・履歴・欲しいものリストを自動連携（削除可）。",
    actionLabel: "マイページを開く",
    path: "/account",
  },
  {
    code: "06 / LEGAL & PRIVACY",
    title: "特定商取引法・利用規約・個人情報保護",
    desc: "適格請求書登録番号 T8011001154829。特定商取引法表記・消費者契約法準拠の規約・会社概要を公開。",
    actionLabel: "特定商取引法表記を見る",
    path: "/legal/tokushoho",
  },
];

function getOperatorStatus(): { open: boolean; label: string } {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const day = jst.getUTCDay();
  const hour = jst.getUTCHours();
  const isWeekday = day >= 1 && day <= 5;
  const isOpen = isWeekday && hour >= 10 && hour < 18;
  return {
    open: isOpen,
    label: isOpen ? "現在オペレーター電話窓口 受付中" : "現在営業時間外（お問い合わせフォームは24時間受付）",
  };
}

export function SupportPage({ user, savedCheckout, onNavigate }: SupportPageProps) {
  const [category, setCategory] = useState(INQUIRY_CATEGORIES[0]);
  const [orderNumber, setOrderNumber] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ ticketNumber: string; message: string } | null>(null);
  const [expandAllFaq, setExpandAllFaq] = useState(false);
  const [faqSearch, setFaqSearch] = useState("");
  const [faqCategoryFilter, setFaqCategoryFilter] = useState("すべて");

  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      const qOrder = qs.get("order");
      const qEmail = qs.get("email");
      if (qOrder) {
        setOrderNumber(qOrder);
        window.setTimeout(() => {
          document.getElementById("support-form")?.scrollIntoView({ behavior: "smooth" });
        }, 120);
      }
      if (qEmail) setEmail(qEmail);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (savedCheckout) {
      if (!name && savedCheckout.customerName) setName(savedCheckout.customerName);
      if (!email && savedCheckout.customerEmail) setEmail(savedCheckout.customerEmail);
      if (!phone && savedCheckout.customerPhone) setPhone(savedCheckout.customerPhone);
    } else if (user) {
      if (!name && user.name) setName(user.name);
      if (!email && user.email) setEmail(user.email);
    }
  }, [savedCheckout, user]);

  const opStatus = useMemo(() => getOperatorStatus(), []);

  const filteredFaq = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    return FAQ_CATEGORIES.filter(
      (group) => faqCategoryFilter === "すべて" || group.category === faqCategoryFilter
    )
      .map((group) => ({
        ...group,
        items: !q
          ? group.items
          : group.items.filter(
              (item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q)
            ),
      }))
      .filter((g) => g.items.length > 0);
  }, [faqSearch, faqCategoryFilter]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity();
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await submitInquiry({
        category,
        orderNumber: orderNumber.trim() || undefined,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        message: message.trim(),
      });
      setReceipt({ ticketNumber: res.ticketNumber, message: res.message });
      setOrderNumber("");
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "お問い合わせの送信に失敗しました。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ paddingBottom: "4.5rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>
          オンラインストア
        </button>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
          ヘルプセンター・お客様サポート
        </span>
      </nav>

      <header style={{ marginBottom: "2.25rem" }}>
        <div className="eyebrow">HELP CENTER &amp; CUSTOMER EXPERIENCE DESK</div>
        <h1 className="section-title" style={{ fontSize: "clamp(1.7rem, 2.8vw, 2.35rem)" }}>
          ヘルプセンター・お客様サポート
        </h1>
        <p style={{ maxWidth: "70ch", color: "var(--ink-secondary)", fontSize: "14px", lineHeight: 1.85 }}>
          Mono FIELDでは外部コールセンターに丸投げせず、自社カスタマーエクスペリエンス部の専任オペレーターがすべてのご相談に直接対応しております。商品仕様・対応規格のご確認から、配送・キャンセル・返品・1年間国内店舗保証・適格領収書まで下記よりご案内いたします。
        </p>
      </header>

      {/* Help Center 6-Card Topic Directory */}
      <section aria-label="ヘルプカテゴリ一覧" style={{ marginBottom: "3rem" }}>
        <div className="help-topics-grid">
          {HELP_TOPICS.map((t) => (
            <div key={t.code} className="help-topic-card">
              <span className="eyebrow">{t.code}</span>
              <h3>{t.title}</h3>
              <p>{t.desc}</p>
              <button
                type="button"
                onClick={() => onNavigate(t.path)}
                style={{
                  marginTop: "0.75rem",
                  background: "none",
                  border: "none",
                  padding: 0,
                  fontSize: "12.5px",
                  fontWeight: 600,
                  textDecoration: "underline",
                  textUnderlineOffset: "3px",
                }}
              >
                {t.actionLabel} →
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Operator & Desk Disclosure Cards */}
      <section className="desk-grid" aria-label="お問い合わせ窓口一覧">
        <div className="desk-card">
          <span className="eyebrow">OPERATOR PHONE DESK</span>
          <h2>お電話窓口（自社専任オペレーター直通）</h2>
          <div className="desk-phone">{COMPANY.contact.supportPhone}</div>
          <div style={{ marginBottom: "0.45rem" }}>
            <span
              style={{
                display: "inline-block",
                fontSize: "11.5px",
                padding: "0.16rem 0.55rem",
                background: opStatus.open ? "var(--accent-moss-soft)" : "var(--bg-stone)",
                color: opStatus.open ? "var(--accent-moss)" : "var(--ink-secondary)",
                fontWeight: 600,
              }}
            >
              {opStatus.label}
            </span>
          </div>
          <p style={{ margin: "0 0 0.45rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
            受付時間：{COMPANY.contact.supportHours}
          </p>
          <p style={{ margin: 0, fontSize: "11.5px", color: "var(--ink-muted)" }}>
            ※通話料はお客様ご負担となります。セキュリティ保護のため、お電話での新規ご注文受付およびクレジットカード番号のお聞き取りは行っておりません。
          </p>
        </div>

        <div className="desk-card">
          <span className="eyebrow">EMAIL &amp; SPECIALIZED DESKS</span>
          <h2>メール・法人大口調達・個人情報窓口</h2>
          <div className="mono" style={{ fontSize: "15px", fontWeight: 600, margin: "0.55rem 0 0.35rem" }}>
            {COMPANY.contact.supportEmail}
          </div>
          <p style={{ margin: "0 0 0.45rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
            24時間受付・原則 1営業日以内に担当オペレーターよりご返信いたします。
          </p>
          <div style={{ fontSize: "12px", color: "var(--ink-muted)", borderTop: "1px solid var(--bg-stone)", paddingTop: "0.55rem", lineHeight: 1.75 }}>
            法人・6点以上大口調達・見積依頼：<span className="mono">{COMPANY.contact.corporatePhone}</span> ／ <span className="mono">{COMPANY.contact.corporateEmail}</span>
            <br />
            個人情報開示・相談窓口：<span className="mono">{COMPANY.contact.privacyEmail}</span>（管理責任者：佐伯 健一）
          </div>
        </div>

        <div className="desk-card">
          <span className="eyebrow">RETURNS &amp; INSPECTION RECEPTION</span>
          <h2>返品・初期不良・1年間保証 返送先</h2>
          <p style={{ margin: "0.45rem 0", fontSize: "13px", fontWeight: 600 }}>
            {COMPANY.logisticsModel.returnsDeskName}
          </p>
          <p style={{ margin: "0 0 0.45rem", fontSize: "12.5px", color: "var(--ink-secondary)", lineHeight: 1.7 }}>
            {COMPANY.logisticsModel.returnsPostal}
            <br />
            {COMPANY.logisticsModel.returnsAddress}
          </p>
          <p style={{ margin: 0, fontSize: "11.5px", color: "var(--ink-muted)" }}>
            ※事前連絡なしの着払い返送はお受け取りできない場合がございます。必ず事前に受付番号を取得のうえご発送ください。
          </p>
        </div>
      </section>

      {/* Transparent Comparison Matrix: Cancel vs DOA vs 1-Year Warranty vs Unused Return */}
      <section style={{ marginBottom: "3.25rem" }} aria-labelledby="return-matrix-heading">
        <div className="eyebrow">CLEAR POLICY MATRIX</div>
        <h2 id="return-matrix-heading" className="section-title" style={{ marginBottom: "0.9rem" }}>
          キャンセル・返品・交換・1年間店舗保証の対応早見表
        </h2>
        <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="return-matrix-heading">
          <table className="data-table responsive-stack">
            <thead>
              <tr>
                <th>区分</th>
                <th>受付期限</th>
                <th>送料負担</th>
                <th>対応内容</th>
                <th>適用条件・備考</th>
              </tr>
            </thead>
            <tbody>
              {COMPANY.returnComparisonTable.map((row) => (
                <tr key={row.caseType}>
                  <th>{row.caseType}</th>
                  <td data-label="受付期限">{row.deadline}</td>
                  <td data-label="送料負担">{row.shippingCost}</td>
                  <td data-label="対応内容">{row.handling}</td>
                  <td data-label="適用条件・備考">{row.condition}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Step-by-Step Return & Warranty Process */}
      <section style={{ marginBottom: "3.25rem" }} aria-labelledby="repair-flow-heading">
        <div className="eyebrow">RETURN &amp; WARRANTY FLOW</div>
        <h2 id="repair-flow-heading" className="section-title" style={{ marginBottom: "1rem" }}>
          返品・初期不良交換・1年間保証のお手続き手順
        </h2>
        <div className="desk-grid" style={{ marginBottom: 0 }}>
          <div className="desk-card">
            <span className="mono" style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 600 }}>STEP 01</span>
            <h3 style={{ margin: "0.25rem 0 0.4rem", fontSize: "15px" }}>事前ご連絡・受付番号の発行</h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
              ご注文番号と症状・ご希望内容を下記フォームまたはお電話（<span className="mono">{COMPANY.contact.supportPhone}</span>）にてお知らせください。原則1営業日以内に専用の受付番号をご案内します。
            </p>
          </div>
          <div className="desk-card">
            <span className="mono" style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 600 }}>STEP 02</span>
            <h3 style={{ margin: "0.25rem 0 0.4rem", fontSize: "15px" }}>返品・検品受付窓口へご発送</h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
              ご案内した受付番号をメモにご記入のうえ同梱し、上記「返品・検品受付係」宛にご発送ください（初期不良・1年間保証対象は着払い／お客様都合返品は元払い）。
            </p>
          </div>
          <div className="desk-card">
            <span className="mono" style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 600 }}>STEP 03</span>
            <h3 style={{ margin: "0.25rem 0 0.4rem", fontSize: "15px" }}>検品・良品交換またはご返金</h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
              到着後2営業日以内に検品・動作確認結果をご連絡いたします。交換品は速やかに再出荷し、返金の場合は5営業日以内に決済取消または銀行振込にて処理いたします。
            </p>
          </div>
        </div>
      </section>

      {/* Searchable & Category-Filterable FAQ Section */}
      <section style={{ marginBottom: "3.5rem" }} aria-labelledby="faq-main-heading">
        <div className="section-header" style={{ marginBottom: "1rem" }}>
          <div>
            <div className="eyebrow">FREQUENTLY ASKED QUESTIONS</div>
            <h2 id="faq-main-heading" className="section-title">
              よくあるご質問（FAQ検索）
            </h2>
          </div>
          <div className="toolbar-controls">
            <label htmlFor="faq-search-input" className="visually-hidden">
              FAQをキーワード検索
            </label>
            <input
              id="faq-search-input"
              type="search"
              className="toolbar-input"
              placeholder="送料、カード自動保存、PSE、返品、領収書..."
              value={faqSearch}
              onChange={(e) => setFaqSearch(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-expanded={expandAllFaq}
              onClick={() => setExpandAllFaq((prev) => !prev)}
            >
              {expandAllFaq ? "すべて閉じる" : "すべて開く"}
            </button>
          </div>
        </div>

        <div className="filter-pills" role="group" aria-label="FAQカテゴリー絞り込み" style={{ marginBottom: "1.4rem" }}>
          <button
            type="button"
            className="filter-pill"
            aria-pressed={faqCategoryFilter === "すべて"}
            onClick={() => setFaqCategoryFilter("すべて")}
          >
            すべて
          </button>
          {FAQ_CATEGORIES.map((group) => (
            <button
              key={group.category}
              type="button"
              className="filter-pill"
              aria-pressed={faqCategoryFilter === group.category}
              onClick={() => setFaqCategoryFilter(group.category)}
            >
              {group.category.replace("について", "")}
            </button>
          ))}
        </div>

        {filteredFaq.length === 0 ? (
          <div className="checkout-card" style={{ color: "var(--ink-muted)" }}>
            「{faqSearch}」に一致するFAQが見つかりませんでした。下記お問い合わせフォームよりお気軽にご質問ください。
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
            {filteredFaq.map((group) => (
              <div key={group.category}>
                <h3 style={{ fontSize: "14px", fontWeight: 600, margin: "0 0 0.65rem", color: "var(--ink-secondary)" }}>
                  {group.category}
                </h3>
                <div className="accordion">
                  {group.items.map((item) => (
                    <details key={item.q} open={expandAllFaq || Boolean(faqSearch.trim()) || undefined}>
                      <summary>{item.q}</summary>
                      <div className="accordion-body">
                        <p style={{ margin: 0 }}>{item.a}</p>
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Inquiry Form backed by Cloudflare D1 */}
      <section aria-labelledby="contact-form-heading">
        <div className="checkout-card" style={{ maxWidth: "780px" }}>
          <div className="eyebrow">INQUIRY FORM</div>
          <h2 id="contact-form-heading" style={{ fontSize: "18px", marginTop: "0.25rem" }}>
            お問い合わせフォーム（24時間受付・1営業日以内返信目安）
          </h2>

          {receipt ? (
            <div className="alert-box success" role="status">
              <strong style={{ display: "block", marginBottom: "0.35rem" }}>
                お問い合わせ受付番号：<span className="mono">{receipt.ticketNumber}</span>
              </strong>
              <p style={{ margin: "0 0 0.85rem" }}>{receipt.message}</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReceipt(null)}>
                別のお問い合わせを作成する
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="form-grid">
                <div className="field field-full">
                  <label htmlFor="inq-category">
                    お問い合わせ種別 <span className="req-badge">必須</span>
                  </label>
                  <select
                    id="inq-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {INQUIRY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="inq-name">
                    お名前 <span className="req-badge">必須</span>
                  </label>
                  <input
                    id="inq-name"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="山田 太郎"
                    data-error="inq-name-error"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <div id="inq-name-error" className="field-error">お名前を入力してください。</div>
                </div>

                <div className="field">
                  <label htmlFor="inq-order">ご注文番号（お持ちの場合）</label>
                  <span id="inq-order-hint" className="field-hint">例：MF-20261225-1234</span>
                  <input
                    id="inq-order"
                    type="text"
                    placeholder="MF-20261225-XXXX"
                    aria-describedby="inq-order-hint"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="inq-email">
                    メールアドレス <span className="req-badge">必須</span>
                  </label>
                  <input
                    id="inq-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="taro@example.jp"
                    data-error="inq-email-error"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <div id="inq-email-error" className="field-error">有効なメールアドレスを入力してください。</div>
                </div>

                <div className="field">
                  <label htmlFor="inq-phone">電話番号（任意）</label>
                  <input
                    id="inq-phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="090-1234-5678"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="field field-full">
                  <label htmlFor="inq-message">
                    お問い合わせ内容 <span className="req-badge">必須</span>
                  </label>
                  <span id="inq-msg-hint" className="field-hint">商品名・型番や状況の詳細をご記入いただくとスムーズにご案内できます</span>
                  <textarea
                    id="inq-message"
                    required
                    aria-describedby="inq-msg-hint"
                    data-error="inq-msg-error"
                    placeholder="ご質問やご相談内容をご記入ください。"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                  <div id="inq-msg-error" className="field-error">お問い合わせ内容を入力してください。</div>
                </div>
              </div>

              {error && (
                <div className="alert-box error" style={{ marginTop: "1rem" }}>
                  {error}
                </div>
              )}

              <p style={{ fontSize: "12px", color: "var(--ink-muted)", margin: "1rem 0" }}>
                ご入力いただいた個人情報は、当社の{" "}
                <button
                  type="button"
                  onClick={() => onNavigate("/legal/privacy")}
                  style={{ background: "none", border: "none", padding: 0, textDecoration: "underline" }}
                >
                  プライバシーポリシー
                </button>{" "}
                に基づきお問い合わせ対応およびサポート品質向上のためにのみ利用いたします。
              </p>

              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "送信しています..." : "お問い合わせを送信する"}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
