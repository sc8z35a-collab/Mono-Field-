import { FormEvent, useEffect, useMemo, useState } from "react";
import { COMPANY, FAQ_CATEGORIES } from "../data/companyAndLegal";
import { submitInquiry } from "../lib/api";
import { isValidClientEmail, isValidClientPhone } from "../lib/format";
import type { AuthUser, SavedCheckoutProfile } from "../types";

interface SupportPageProps {
  user?: AuthUser | null;
  savedCheckout?: SavedCheckoutProfile | null;
  onNavigate: (path: string) => void;
}

const INQUIRY_CATEGORIES = [
  "ご注文・配送について",
  "キャンセル・返品・交換・1年保証",
  "商品仕様・適合規格（PSE/技適等）",
  "お支払い・領収書（インボイス）",
  "Googleアカウント・マイページ・ポイント",
  "製品安全・不具合のご報告",
  "法人調達・大口お見積り",
  "個人情報開示・削除・その他",
] as const;

const CATEGORY_GUIDANCE: Record<string, string> = {
  "ご注文・配送について":
    "ご注文番号をご入力いただくと、WMS出荷状況・ヤマト運輸追跡番号・到着予定を迅速に確認できます。営業日14:00までの決済完了で当日出荷（土日祝・年末年始12/29〜1/3除く）。",
  "キャンセル・返品・交換・1年保証":
    "発送前キャンセル（営業日14:00締切）および初期不良14日・未開封30日返品・1年間国内店舗保証のRMA申請は、ご注文照会ページからも24時間オンライン受付可能です。",
  "商品仕様・適合規格（PSE/技適等）":
    "対象商品の型番・SKU、確認されたい項目（PSE届出・技適番号・対応OS・充電出力・食品衛生法適合など）をお知らせください。",
  "お支払い・領収書（インボイス）":
    "適格請求書（インボイス・登録番号 T5011001154829）は決済確定後、ご注文照会またはマイページより宛名・但し書き指定のうえ即時発行いただけます。",
  "Googleアカウント・マイページ・ポイント":
    "ポイント（50円＝1pt・100pt以上1pt単位利用可・有効期限最終付与日より1年）や保存済みプロフィール・退会・データエクスポートについてご案内します。",
  "製品安全・不具合のご報告":
    "異常発熱・発煙・バッテリー膨張・破損等の緊急時は直ちにご使用を中止し、24時間受付の安全窓口（safety@monofield.jp）または製品安全ページより速やかにご連絡ください。",
  "法人調達・大口お見積り":
    "同一商品6点以上・法人一括導入のお見積書・請求書払いのご相談を承ります。ご希望商品・数量・納品予定時期をご記入ください。",
  "個人情報開示・削除・その他":
    "個人情報保護法に基づく開示・訂正・利用停止・削除請求は、ご本人確認のうえ法令に基づき速やかに対応いたします（管理責任者：佐伯 健一）。",
};

const HELP_TOPICS = [
  {
    code: "01 / SHIPPING & CANCEL",
    title: "送料・当日出荷・発送前キャンセル",
    desc: "割引後商品代金が税込3,000円以上で沖縄・離島含め全国送料無料。営業日14:00までの決済完了で当日出荷、発送前キャンセルも営業日14:00までオンライン受付。",
    actionLabel: "配送・ご利用ガイドを見る",
    path: "/legal/shipping",
  },
  {
    code: "02 / PAYMENT & INVOICE",
    title: "4種決済・ポイント・適格領収書",
    desc: "クレカ・PayPay・銀行振込（三菱UFJ 渋谷明治通支店 店番470）・コンビニ払い対応。50円＝1pt還元（100pt〜利用可）、インボイス領収書即時発行。",
    actionLabel: "ご注文照会・領収書へ",
    path: "/orders",
  },
  {
    code: "03 / RANKING & COUPONS",
    title: "売上ランキング・クーポン利用条件",
    desc: "初回注文150円OFF（1回限り）・税込6,000円以上で1,000円OFF・メルマガ/会員3%OFF（端数切捨・上限¥3,000）。人気商品の比較はこちら。",
    actionLabel: "売上ランキングを見る",
    path: "/ranking",
  },
  {
    code: "04 / RETURNS & WARRANTY",
    title: "初期不良14日・未開封返品30日・1年保証",
    desc: "初期不良・破損は到着日含む14日以内（当社着払い）。未開封品は到着日含む30日以内（お客様元払い）。電気製品は到着日起算1年間国内店舗保証。",
    actionLabel: "返品・保証規定を見る",
    path: "/legal/returns",
  },
  {
    code: "05 / PRODUCT SAFETY",
    title: "製品安全・PSE/技適・緊急報告",
    desc: "電気用品安全法・電波法・食品衛生法の適合確認、注意喚起・リコール情報の公開、および24時間受付の製品安全不具合報告フォームをご用意しています。",
    actionLabel: "製品安全への取り組みを見る",
    path: "/compliance/safety",
  },
  {
    code: "06 / LEGAL & PRIVACY",
    title: "特定商取引法・利用規約・個人情報保護",
    desc: `適格請求書登録番号 ${COMPANY.invoiceNumber}（法人番号 ${COMPANY.corporateNumber}）。特定商取引法表記・消費者契約法準拠の規約・アクセシビリティ方針を公開。`,
    actionLabel: "特定商取引法表記を見る",
    path: "/legal/tokushoho",
  },
];

const YEAR_END_MMDD = new Set(["12-29", "12-30", "12-31", "01-01", "01-02", "01-03"]);

function getOperatorStatus(): { open: boolean; label: string; nextReplyText: string } {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const day = jst.getUTCDay();
  const hour = jst.getUTCHours();
  const mmdd = `${String(jst.getUTCMonth() + 1).padStart(2, "0")}-${String(jst.getUTCDate()).padStart(2, "0")}`;
  const isYearEnd = YEAR_END_MMDD.has(mmdd);
  const isWeekday = day >= 1 && day <= 5 && !isYearEnd;
  const isOpen = isWeekday && hour >= 10 && hour < 18;
  return {
    open: isOpen,
    label: isYearEnd
      ? "年末年始休業中（12/29〜1/3・フォーム・安全窓口メールは24時間受付）"
      : isOpen
        ? "現在オペレーター電話窓口 受付中（平日10:00〜18:00）"
        : "現在電話営業時間外（お問い合わせフォームは24時間受付）",
    nextReplyText: isYearEnd
      ? "年末年始休業明け（1月4日）より順次ご返信いたします（製品安全緊急連絡は24時間監視）"
      : "24時間受付・原則 翌営業日（1営業日以内）に専任オペレーターよりご返信いたします",
  };
}

export function SupportPage({ user, savedCheckout, onNavigate }: SupportPageProps) {
  const [category, setCategory] = useState<string>(INQUIRY_CATEGORIES[0]);
  const [orderNumber, setOrderNumber] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [privacyAgreed, setPrivacyAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ ticketNumber: string; message: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [expandAllFaq, setExpandAllFaq] = useState(false);
  const [faqSearch, setFaqSearch] = useState("");
  const [faqCategoryFilter, setFaqCategoryFilter] = useState("すべて");

  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      const qOrder = qs.get("order");
      const qEmail = qs.get("email");
      const qCat = qs.get("category");
      if (qOrder) {
        setOrderNumber(qOrder);
        window.setTimeout(() => {
          document.getElementById("support-form")?.scrollIntoView({ behavior: "smooth" });
        }, 120);
      }
      if (qEmail) setEmail(qEmail);
      if (qCat && (INQUIRY_CATEGORIES as readonly string[]).includes(qCat)) {
        setCategory(qCat);
      }
    } catch {
      // ignore
    }
  }, []);

  // Only prefill from unlocked (re-authenticated) savedCheckout; never leak locked/masked PII or retain after logout
  useEffect(() => {
    if (!user) {
      setName("");
      setEmail("");
      setPhone("");
      return;
    }
    if (savedCheckout && !savedCheckout.locked) {
      if (!name && savedCheckout.customerName) setName(savedCheckout.customerName);
      if (!email && savedCheckout.customerEmail) setEmail(savedCheckout.customerEmail);
      if (!phone && savedCheckout.customerPhone) setPhone(savedCheckout.customerPhone);
    }
  }, [savedCheckout, user]);

  const opStatus = useMemo(() => getOperatorStatus(), []);

  const searchTokens = useMemo(
    () =>
      faqSearch
        .trim()
        .toLowerCase()
        .split(/[\s\u3000]+/)
        .filter(Boolean),
    [faqSearch]
  );

  const filteredFaq = useMemo(() => {
    return FAQ_CATEGORIES.filter(
      (group) => faqCategoryFilter === "すべて" || group.category === faqCategoryFilter
    )
      .map((group) => ({
        ...group,
        items:
          searchTokens.length === 0
            ? group.items
            : group.items.filter((item) => {
                const hay = `${group.category} ${item.q} ${item.a}`.toLowerCase();
                return searchTokens.every((tok) => hay.includes(tok));
              }),
      }))
      .filter((g) => g.items.length > 0);
  }, [searchTokens, faqCategoryFilter]);

  const totalFaqHits = useMemo(
    () => filteredFaq.reduce((sum, g) => sum + g.items.length, 0),
    [filteredFaq]
  );

  const totalFaqAll = useMemo(
    () => FAQ_CATEGORIES.reduce((sum, g) => sum + g.items.length, 0),
    []
  );

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
    });
  };

  const validateSingleField = (fieldId: string, val: string): string => {
    const trimmed = val.trim();
    if (fieldId === "inq-name") {
      if (!trimmed) return "お名前を入力してください。";
      if (trimmed.length > 60) return "お名前は60文字以内で入力してください。";
    }
    if (fieldId === "inq-email") {
      if (!trimmed) return "メールアドレスを入力してください。";
      if (!isValidClientEmail(trimmed)) {
        return "有効な半角メールアドレス形式（例：taro@example.jp）で入力してください。";
      }
    }
    if (fieldId === "inq-phone" && trimmed) {
      if (!isValidClientPhone(trimmed)) {
        return "日本国内の電話番号（10〜11桁の半角数字・ハイフン可、例：090-1234-5678）で入力してください。";
      }
    }
    if (fieldId === "inq-order" && trimmed) {
      if (!/^MF-\d{8}-[A-Z0-9]{4,8}$/i.test(trimmed)) {
        return "ご注文番号は MF-YYYYMMDD-XXXX 形式でご入力ください（不明な場合は空欄のままで送信可能です）。";
      }
    }
    if (fieldId === "inq-message") {
      if (!trimmed) return "お問い合わせ内容を入力してください。";
      if (trimmed.length < 10) return "状況確認のため、お問い合わせ内容は10文字以上でご記入ください。";
      if (trimmed.length > 2000) return "お問い合わせ内容は2,000文字以内で入力してください。";
    }
    return "";
  };

  const setFieldError = (id: string, msg: string) => {
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (msg) next[id] = msg;
      else delete next[id];
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    const errs: Record<string, string> = {};
    const checks: Array<[string, string]> = [
      ["inq-name", name],
      ["inq-order", orderNumber],
      ["inq-email", email],
      ["inq-phone", phone],
      ["inq-message", message],
    ];
    for (const [fid, val] of checks) {
      const msg = validateSingleField(fid, val);
      if (msg) errs[fid] = msg;
    }
    if (!privacyAgreed) {
      errs["inq-consent"] = "個人情報の取扱い（プライバシーポリシー）への同意チェックが必要です。";
    }

    setFieldErrors(errs);
    const firstErrId = Object.keys(errs)[0];
    if (firstErrId) {
      document.getElementById(firstErrId)?.focus();
      return;
    }

    setSubmitting(true);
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
      setMessage("");
      setPrivacyAgreed(false);
      setFieldErrors({});
      if (!user) {
        setName("");
        setEmail("");
        setPhone("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "お問い合わせの送信に失敗しました。");
    } finally {
      setSubmitting(false);
    }
  };

  const cleanTelHref = `tel:${COMPANY.contact.supportPhone.replace(/[^0-9]/g, "")}`;
  const cleanCorpTelHref = `tel:${COMPANY.contact.corporatePhone.replace(/[^0-9]/g, "")}`;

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
          ヘルプセンター・お客様サポート
        </span>
      </nav>

      <header style={{ marginBottom: "2.25rem" }}>
        <div className="eyebrow">HELP CENTER &amp; CUSTOMER EXPERIENCE DESK</div>
        <h1 className="section-title" style={{ fontSize: "clamp(1.7rem, 2.8vw, 2.35rem)" }}>
          ヘルプセンター・お客様サポート
        </h1>
        <p style={{ maxWidth: "74ch", color: "var(--ink-secondary)", fontSize: "14px", lineHeight: 1.85 }}>
          Mono FIELDでは外部コールセンターに委託せず、自社カスタマーエクスペリエンス部（5名体制）の専任オペレーターがすべてのご相談に直接対応しております。商品仕様・適合規格（PSE / 技適 / 食品衛生法）のご確認から、配送・発送前キャンセル・返品・1年間国内店舗保証・適格領収書まで下記よりご案内いたします。
        </p>
      </header>

      {/* Help Center 6-Card Topic Directory */}
      <section aria-labelledby="help-topics-heading" style={{ marginBottom: "3rem" }}>
        <h2 id="help-topics-heading" className="visually-hidden">
          ヘルプトピック一覧
        </h2>
        <div className="help-topics-grid">
          {HELP_TOPICS.map((t) => (
            <div key={t.code} className="help-topic-card">
              <span className="eyebrow">{t.code}</span>
              <h3>{t.title}</h3>
              <p>{t.desc}</p>
              <a
                href={t.path}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault();
                  onNavigate(t.path);
                }}
                style={{
                  display: "inline-block",
                  marginTop: "0.75rem",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  color: "var(--ec-link)",
                  textDecoration: "underline",
                  textUnderlineOffset: "3px",
                }}
              >
                {t.actionLabel} →
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* Operator & Desk Disclosure Cards */}
      <section className="desk-grid" aria-label="お問い合わせ窓口一覧">
        <div className="desk-card">
          <span className="eyebrow">OPERATOR PHONE &amp; FAX DESK</span>
          <h2>お電話・FAX窓口（自社専任オペレーター直通）</h2>
          <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap", margin: "0.35rem 0" }}>
            <a
              href={cleanTelHref}
              className="desk-phone"
              style={{ margin: 0, color: "var(--ec-link)", textDecoration: "underline" }}
            >
              {COMPANY.contact.supportPhone}
            </a>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => handleCopy("phone", COMPANY.contact.supportPhone)}
            >
              {copiedKey === "phone" ? "コピー済" : "番号をコピー"}
            </button>
          </div>
          <div style={{ marginBottom: "0.45rem" }}>
            <span
              style={{
                display: "inline-block",
                fontSize: "11.5px",
                padding: "0.18rem 0.55rem",
                background: opStatus.open ? "var(--accent-moss-soft)" : "var(--bg-stone)",
                color: opStatus.open ? "var(--accent-moss)" : "var(--ink-secondary)",
                fontWeight: 600,
              }}
            >
              {opStatus.label}
            </span>
          </div>
          <p style={{ margin: "0 0 0.4rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
            電話受付：{COMPANY.contact.supportHours}
          </p>
          <p style={{ margin: "0 0 0.45rem", fontSize: "12px", color: "var(--ink-secondary)" }}>
            FAX窓口：<span className="mono">{COMPANY.contact.supportFax}</span>
          </p>
          <p style={{ margin: 0, fontSize: "11.5px", color: "var(--ink-muted)" }}>
            ※通話料はお客様ご負担となります。セキュリティ保護のため、お電話・FAXでのクレジットカード番号のお聞き取りは行っておりません。
          </p>
        </div>

        <div className="desk-card">
          <span className="eyebrow">EMAIL &amp; SPECIALIZED DESKS</span>
          <h2>メール・製品安全24時間窓口・法人窓口</h2>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", margin: "0.45rem 0 0.35rem" }}>
            <a
              href={`mailto:${COMPANY.contact.supportEmail}`}
              className="mono"
              style={{ fontSize: "15px", fontWeight: 700, color: "var(--ec-link)", textDecoration: "underline" }}
            >
              {COMPANY.contact.supportEmail}
            </a>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => handleCopy("email", COMPANY.contact.supportEmail)}
            >
              {copiedKey === "email" ? "コピー済" : "コピー"}
            </button>
          </div>
          <p style={{ margin: "0 0 0.45rem", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
            {opStatus.nextReplyText}
          </p>
          <div
            style={{
              fontSize: "12px",
              color: "var(--ink-secondary)",
              borderTop: "1px solid var(--bg-stone)",
              paddingTop: "0.55rem",
              lineHeight: 1.8,
            }}
          >
            <div>
              <strong>製品安全・緊急不具合（24時間監視）</strong>：
              <a
                href={`mailto:${COMPANY.contact.safetyEmail}`}
                className="mono"
                style={{ color: "var(--ec-red)", textDecoration: "underline", fontWeight: 600 }}
              >
                {COMPANY.contact.safetyEmail}
              </a>
            </div>
            <div>
              法人大口調達（6点〜）：
              <a href={cleanCorpTelHref} className="mono" style={{ textDecoration: "underline" }}>
                {COMPANY.contact.corporatePhone}
              </a>{" "}
              ／{" "}
              <a href={`mailto:${COMPANY.contact.corporateEmail}`} className="mono" style={{ textDecoration: "underline" }}>
                {COMPANY.contact.corporateEmail}
              </a>
            </div>
            <div>
              個人情報開示・相談窓口：
              <a href={`mailto:${COMPANY.contact.privacyEmail}`} className="mono" style={{ textDecoration: "underline" }}>
                {COMPANY.contact.privacyEmail}
              </a>{" "}
              （管理責任者：佐伯 健一）
            </div>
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
          <p style={{ margin: "0 0 0.6rem", fontSize: "11.5px", color: "var(--ink-muted)" }}>
            ※事前連絡（RMA受付番号の取得）なしの着払い返送はお受け取りできない場合がございます。
          </p>
          <a
            href="/orders"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              onNavigate("/orders");
            }}
            className="btn btn-secondary btn-sm"
          >
            ご注文照会からRMA申請する
          </a>
        </div>
      </section>

      {/* Transparent Comparison Matrix */}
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
            <span className="mono" style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 700 }}>
              STEP 01
            </span>
            <h3 style={{ margin: "0.25rem 0 0.4rem", fontSize: "15px" }}>事前申請・受付番号（RMA）の取得</h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
              ご注文照会ページまたは下記フォーム・お電話（
              <a href={cleanTelHref} className="mono" style={{ textDecoration: "underline" }}>
                {COMPANY.contact.supportPhone}
              </a>
              ）よりご注文番号と状況をご連絡ください。専用の返品受付番号（RMA）を発行いたします。
            </p>
          </div>
          <div className="desk-card">
            <span className="mono" style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 700 }}>
              STEP 02
            </span>
            <h3 style={{ margin: "0.25rem 0 0.4rem", fontSize: "15px" }}>返品・検品受付窓口へご発送</h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
              RMA番号を記載したメモを同梱のうえ、上記「返品・検品受付係」宛にご発送ください（初期不良・1年保証対象は着払い／未開封のお客様都合返品は元払い）。
            </p>
          </div>
          <div className="desk-card">
            <span className="mono" style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 700 }}>
              STEP 03
            </span>
            <h3 style={{ margin: "0.25rem 0 0.4rem", fontSize: "15px" }}>検品・良品交換またはご返金</h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
              商品到着後2営業日以内に検品結果をご連絡します。交換品は速やかに再出荷し（保証期間は残存期間または交換日から90日の長い方を適用）、返金は5営業日以内に決済取消または銀行振込で処理いたします。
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
            <p className="section-subtitle" aria-live="polite">
              {searchTokens.length > 0 || faqCategoryFilter !== "すべて"
                ? `一致するFAQ：${totalFaqHits} 件（全 ${totalFaqAll} 件中）`
                : `全 ${totalFaqAll} 件のよくあるご質問を掲載しています（複数語スペース区切りAND検索対応）`}
            </p>
          </div>
          <div className="toolbar-controls">
            <label htmlFor="faq-search-input" className="visually-hidden">
              FAQをキーワード検索
            </label>
            <input
              id="faq-search-input"
              type="search"
              className="toolbar-input"
              placeholder="例：送料 沖縄 / 領収書 / PSE / ポイント"
              value={faqSearch}
              onChange={(e) => setFaqSearch(e.target.value)}
            />
            {(faqSearch.trim() || faqCategoryFilter !== "すべて") && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setFaqSearch("");
                  setFaqCategoryFilter("すべて");
                }}
              >
                検索条件をクリア
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={totalFaqHits === 0}
              aria-expanded={totalFaqHits > 0 && expandAllFaq}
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
            すべて（{totalFaqAll}）
          </button>
          {FAQ_CATEGORIES.map((group) => (
            <button
              key={group.category}
              type="button"
              className="filter-pill"
              aria-pressed={faqCategoryFilter === group.category}
              onClick={() => setFaqCategoryFilter(group.category)}
            >
              {group.category.replace("について", "")}（{group.items.length}）
            </button>
          ))}
        </div>

        {totalFaqHits === 0 ? (
          <div className="checkout-card" style={{ color: "var(--ink-secondary)" }}>
            <p style={{ margin: "0 0 0.75rem", fontWeight: 600 }}>
              {faqCategoryFilter !== "すべて" && faqSearch.trim()
                ? `カテゴリー「${faqCategoryFilter}」内で「${faqSearch.trim()}」に一致するFAQは見つかりませんでした。`
                : `「${faqSearch.trim()}」に一致するFAQは見つかりませんでした。`}
            </p>
            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
              {faqCategoryFilter !== "すべて" && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setFaqCategoryFilter("すべて")}
                >
                  全カテゴリーから再検索する
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setFaqSearch("");
                  setFaqCategoryFilter("すべて");
                }}
              >
                すべてのFAQを表示
              </button>
              <a
                href="#support-form"
                className="btn btn-primary btn-sm"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById("support-form")?.scrollIntoView({ behavior: "smooth" });
                  document.getElementById("inq-message")?.focus();
                }}
              >
                お問い合わせフォームで質問する →
              </a>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
            {filteredFaq.map((group) => (
              <div key={group.category}>
                <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 0.65rem", color: "var(--ink-primary)" }}>
                  {group.category}（{group.items.length}件）
                </h3>
                <div className="accordion">
                  {group.items.map((item) => (
                    <details key={item.q} open={expandAllFaq || searchTokens.length > 0 || undefined}>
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
      <section id="support-form" aria-labelledby="contact-form-heading">
        <div className="checkout-card" style={{ maxWidth: "820px" }}>
          <div className="eyebrow">INQUIRY FORM</div>
          <h2 id="contact-form-heading" style={{ fontSize: "18px", marginTop: "0.25rem" }}>
            お問い合わせフォーム（24時間受付・原則 翌営業日までに返信）
          </h2>

          {receipt ? (
            <div className="alert-box success" role="status">
              <strong style={{ display: "block", marginBottom: "0.35rem" }}>
                お問い合わせ受付番号：<span className="mono">{receipt.ticketNumber}</span>
              </strong>
              <p style={{ margin: "0 0 0.5rem" }}>{receipt.message}</p>
              <p style={{ margin: "0 0 0.9rem", fontSize: "12.5px" }}>
                回答目安：{opStatus.nextReplyText}。ご返信が届かない場合は迷惑メールフォルダをご確認のうえ、受付番号を添えてお電話ください。
              </p>
              <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleCopy("ticket", receipt.ticketNumber)}
                >
                  {copiedKey === "ticket" ? "受付番号をコピーしました" : "受付番号をコピー"}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReceipt(null)}>
                  別のお問い合わせを作成する
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              {Object.keys(fieldErrors).length > 0 && (
                <div className="alert-box error" role="alert" style={{ marginBottom: "1rem" }}>
                  入力内容に未入力または形式不備があります（{Object.keys(fieldErrors).length}箇所）。赤字の項目をご確認ください。
                </div>
              )}

              <div className="form-grid">
                <div className="field field-full">
                  <label htmlFor="inq-category">
                    お問い合わせ種別 <span className="req-badge">必須</span>
                  </label>
                  <select id="inq-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                    {INQUIRY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  {CATEGORY_GUIDANCE[category] && (
                    <div
                      style={{
                        marginTop: "0.45rem",
                        padding: "0.55rem 0.75rem",
                        background: "var(--bg-stone)",
                        borderLeft: "3px solid var(--ec-link)",
                        fontSize: "12px",
                        color: "var(--ink-secondary)",
                        lineHeight: 1.65,
                      }}
                    >
                      {CATEGORY_GUIDANCE[category]}
                    </div>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="inq-name">
                    お名前 <span className="req-badge">必須</span>
                  </label>
                  <input
                    id="inq-name"
                    type="text"
                    required
                    maxLength={60}
                    autoComplete="name"
                    placeholder="山田 太郎"
                    aria-invalid={Boolean(fieldErrors["inq-name"])}
                    aria-describedby={fieldErrors["inq-name"] ? "inq-name-error" : undefined}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors["inq-name"]) {
                        setFieldError("inq-name", validateSingleField("inq-name", e.target.value));
                      }
                    }}
                    onBlur={(e) => setFieldError("inq-name", validateSingleField("inq-name", e.target.value))}
                  />
                  {fieldErrors["inq-name"] && (
                    <div id="inq-name-error" className="field-error visible" role="alert">
                      {fieldErrors["inq-name"]}
                    </div>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="inq-order">ご注文番号（お持ちの場合）</label>
                  <span id="inq-order-hint" className="field-hint">
                    例：MF-20261226-1234
                  </span>
                  <input
                    id="inq-order"
                    type="text"
                    placeholder="MF-20261226-XXXX"
                    aria-invalid={Boolean(fieldErrors["inq-order"])}
                    aria-describedby={fieldErrors["inq-order"] ? "inq-order-error" : "inq-order-hint"}
                    value={orderNumber}
                    onChange={(e) => {
                      setOrderNumber(e.target.value);
                      if (fieldErrors["inq-order"]) {
                        setFieldError("inq-order", validateSingleField("inq-order", e.target.value));
                      }
                    }}
                    onBlur={(e) => setFieldError("inq-order", validateSingleField("inq-order", e.target.value))}
                  />
                  {fieldErrors["inq-order"] && (
                    <div id="inq-order-error" className="field-error visible" role="alert">
                      {fieldErrors["inq-order"]}
                    </div>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="inq-email">
                    メールアドレス <span className="req-badge">必須</span>
                  </label>
                  <input
                    id="inq-email"
                    type="email"
                    required
                    maxLength={120}
                    autoComplete="email"
                    placeholder="taro@example.jp"
                    aria-invalid={Boolean(fieldErrors["inq-email"])}
                    aria-describedby={fieldErrors["inq-email"] ? "inq-email-error" : undefined}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors["inq-email"]) {
                        setFieldError("inq-email", validateSingleField("inq-email", e.target.value));
                      }
                    }}
                    onBlur={(e) => setFieldError("inq-email", validateSingleField("inq-email", e.target.value))}
                  />
                  {fieldErrors["inq-email"] && (
                    <div id="inq-email-error" className="field-error visible" role="alert">
                      {fieldErrors["inq-email"]}
                    </div>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="inq-phone">電話番号（任意・国内番号）</label>
                  <input
                    id="inq-phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="090-1234-5678"
                    aria-invalid={Boolean(fieldErrors["inq-phone"])}
                    aria-describedby={fieldErrors["inq-phone"] ? "inq-phone-error" : undefined}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (fieldErrors["inq-phone"]) {
                        setFieldError("inq-phone", validateSingleField("inq-phone", e.target.value));
                      }
                    }}
                    onBlur={(e) => setFieldError("inq-phone", validateSingleField("inq-phone", e.target.value))}
                  />
                  {fieldErrors["inq-phone"] && (
                    <div id="inq-phone-error" className="field-error visible" role="alert">
                      {fieldErrors["inq-phone"]}
                    </div>
                  )}
                </div>

                <div className="field field-full">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "0.5rem" }}>
                    <label htmlFor="inq-message">
                      お問い合わせ内容 <span className="req-badge">必須</span>
                    </label>
                    <span
                      className="mono"
                      style={{
                        fontSize: "11.5px",
                        color: message.length > 2000 ? "var(--ec-red)" : "var(--ink-muted)",
                      }}
                    >
                      {message.length.toLocaleString("ja-JP")} / 2,000文字
                    </span>
                  </div>
                  <span id="inq-msg-hint" className="field-hint">
                    商品名・型番や症状・ご希望内容をご記入いただくとスムーズにご案内できます（10〜2,000文字）
                  </span>
                  <textarea
                    id="inq-message"
                    required
                    maxLength={2000}
                    rows={6}
                    aria-invalid={Boolean(fieldErrors["inq-message"])}
                    aria-describedby={fieldErrors["inq-message"] ? "inq-msg-error" : "inq-msg-hint"}
                    placeholder="ご質問やご相談内容をご記入ください。"
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (fieldErrors["inq-message"]) {
                        setFieldError("inq-message", validateSingleField("inq-message", e.target.value));
                      }
                    }}
                    onBlur={(e) => setFieldError("inq-message", validateSingleField("inq-message", e.target.value))}
                  />
                  {fieldErrors["inq-message"] && (
                    <div id="inq-msg-error" className="field-error visible" role="alert">
                      {fieldErrors["inq-message"]}
                    </div>
                  )}
                </div>
              </div>

              <div
                style={{
                  marginTop: "1rem",
                  padding: "0.65rem 0.85rem",
                  background: "var(--accent-amber-soft)",
                  border: "1px solid #f0d59c",
                  fontSize: "12px",
                  color: "var(--ink-primary)",
                  lineHeight: 1.65,
                }}
              >
                <strong>個人情報・決済情報に関するご注意：</strong>
                クレジットカード番号、セキュリティコード（CVV）、パスワード、マイナンバー等の機微情報は本文へご記入にならないでください。
              </div>

              <div style={{ marginTop: "0.95rem" }}>
                <label
                  htmlFor="inq-consent"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "0.55rem",
                    fontSize: "13px",
                    lineHeight: 1.65,
                    cursor: "pointer",
                  }}
                >
                  <input
                    id="inq-consent"
                    type="checkbox"
                    checked={privacyAgreed}
                    aria-invalid={Boolean(fieldErrors["inq-consent"])}
                    aria-describedby={fieldErrors["inq-consent"] ? "inq-consent-error" : undefined}
                    onChange={(e) => {
                      setPrivacyAgreed(e.target.checked);
                      if (e.target.checked) setFieldError("inq-consent", "");
                    }}
                    style={{ marginTop: "0.2rem", width: "16px", height: "16px", flexShrink: 0 }}
                  />
                  <span>
                    当社の{" "}
                    <a
                      href="/legal/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: "var(--ec-link)", textDecoration: "underline", fontWeight: 600 }}
                    >
                      プライバシーポリシー（新しいタブで開く）
                    </a>{" "}
                    を確認のうえ、お問い合わせ対応のための個人情報取扱いに同意します。<span className="req-badge">必須</span>
                  </span>
                </label>
                {fieldErrors["inq-consent"] && (
                  <div id="inq-consent-error" className="field-error visible" role="alert">
                    {fieldErrors["inq-consent"]}
                  </div>
                )}
              </div>

              {error && (
                <div className="alert-box error" role="alert" style={{ marginTop: "1rem" }}>
                  {error}
                </div>
              )}

              <div style={{ marginTop: "1.15rem", display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "送信しています..." : "お問い合わせを送信する"}
                </button>
                <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                  送信後すぐに受付番号が発行されます
                </span>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
