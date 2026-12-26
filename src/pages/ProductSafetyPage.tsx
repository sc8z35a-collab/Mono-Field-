import { FormEvent, useEffect, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { fetchSafetyNotices, submitSafetyReport } from "../lib/api";
import { formatJapaneseDate } from "../lib/format";
import type { AuthUser, SafetyNotice, SavedCheckoutProfile } from "../types";

interface ProductSafetyPageProps {
  user: AuthUser | null;
  savedCheckout: SavedCheckoutProfile | null;
  onNavigate: (path: string) => void;
}

const SAFETY_CATEGORIES = ["すべて", "リコール・回収", "法令適合確認", "安全使用啓発", "自主品質点検"];

const SYMPTOM_TYPES = [
  "異常発熱・異臭",
  "バッテリー膨張・液漏れ",
  "発煙・異音・スパーク",
  "破損・鋭利部・部品脱落",
  "PSE / 技適 / 品質表示の確認",
  "その他安全上の懸念",
];

export function ProductSafetyPage({ user, savedCheckout, onNavigate }: ProductSafetyPageProps) {
  const [notices, setNotices] = useState<SafetyNotice[]>([]);
  const [recallCount, setRecallCount] = useState(0);
  const [reportCount, setReportCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("すべて");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Safety Incident Report Form (auto-fills from Google-linked savedCheckout when logged in!)
  const [productName, setProductName] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [symptomType, setSymptomType] = useState(SYMPTOM_TYPES[0]);
  const [reporterName, setReporterName] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [reporterPhone, setReporterPhone] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState("");
  const [receipt, setReceipt] = useState<{ reportNumber: string; message: string } | null>(null);

  useEffect(() => {
    if (savedCheckout) {
      if (!reporterName && savedCheckout.customerName) setReporterName(savedCheckout.customerName);
      if (!reporterEmail && savedCheckout.customerEmail) setReporterEmail(savedCheckout.customerEmail);
      if (!reporterPhone && savedCheckout.customerPhone) setReporterPhone(savedCheckout.customerPhone);
    } else if (user) {
      if (!reporterName && user.name) setReporterName(user.name);
      if (!reporterEmail && user.email) setReporterEmail(user.email);
    }
  }, [savedCheckout, user]);

  const loadNotices = async (cat = category, q = query) => {
    setLoading(true);
    try {
      const res = await fetchSafetyNotices({ category: cat, q });
      setNotices(res.notices);
      setRecallCount(res.recallCount);
      setReportCount(res.reportCount);
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotices(category, query);
  }, [category]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    loadNotices(category, query);
  };

  const handleReportSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) {
      e.currentTarget.reportValidity();
      return;
    }
    setSubmitting(true);
    setSubmitErr("");
    try {
      const res = await submitSafetyReport({
        productName: productName.trim(),
        orderNumber: orderNumber.trim() || undefined,
        symptomType,
        reporterName: reporterName.trim(),
        reporterEmail: reporterEmail.trim(),
        reporterPhone: reporterPhone.trim() || undefined,
        details: details.trim(),
      });
      setReceipt({ reportNumber: res.reportNumber, message: res.message });
      setProductName("");
      setOrderNumber("");
      setDetails("");
      setReportCount((c) => c + 1);
    } catch (err) {
      setSubmitErr(err instanceof Error ? err.message : "送信に失敗しました。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ paddingBottom: "4rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>オンラインストア</button>
        <span aria-hidden="true">/</span>
        <span>コンプライアンス</span>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 700 }}>
          製品安全への取り組み
        </span>
      </nav>

      <header className="ec-panel" style={{ marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "1rem", alignItems: "flex-start" }}>
          <div>
            <div className="eyebrow">COMPLIANCE — PRODUCT SAFETY &amp; STATUTORY QUALITY</div>
            <h1 className="section-title" style={{ marginTop: "0.2rem" }}>製品安全への取り組み・安全点検公開データベース</h1>
            <p style={{ maxWidth: "74ch", margin: "0.45rem 0 0", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
              株式会社Mono FIELDは、品質管理・法令確認室を中心として電気用品安全法（PSE）・電波法（技適）・食品衛生法・消費生活用製品安全法の遵守を徹底しています。入荷ロット検査記録、安全使用啓発、リコール確認状況の公開および製品安全報告窓口を本ページにて常時稼働しています。
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("/compliance/board")}>
              社外掲示板を見る
            </button>
            <a href="#safety-report-form" className="btn btn-primary btn-sm">
              製品安全・異常を報告する
            </a>
          </div>
        </div>

        {/* Live Safety KPI Strip */}
        <div className="safety-kpi-grid" style={{ marginTop: "1.25rem" }}>
          <div className="safety-kpi-card ok">
            <span className="safety-kpi-label">現在のリコール・自主回収件数</span>
            <strong className="mono safety-kpi-val">{recallCount} 件</strong>
            <span className="safety-kpi-sub">創業（2023年4月）以来 重大製品事故 0件</span>
          </div>
          <div className="safety-kpi-card">
            <span className="safety-kpi-label">公開中の安全確認・啓発情報</span>
            <strong className="mono safety-kpi-val">{notices.length} 件</strong>
            <span className="safety-kpi-sub">PSE・技適・食品衛生法・温度負荷試験記録</span>
          </div>
          <div className="safety-kpi-card">
            <span className="safety-kpi-label">電気用品安全法（PSE）届出</span>
            <strong style={{ fontSize: "15px", color: "var(--ink-primary)" }}>関東経済産業局 届出済</strong>
            <span className="safety-kpi-sub">届出事業者名：{COMPANY.legalName}</span>
          </div>
          <div className="safety-kpi-card">
            <span className="safety-kpi-label">安全報告オンライン受付件数</span>
            <strong className="mono safety-kpi-val">{reportCount} 件</strong>
            <span className="safety-kpi-sub">24時間受付・緊急時は即営業日優先対応</span>
          </div>
        </div>
      </header>

      {/* 4-Law Compliance Verification Table */}
      <section className="ec-panel" style={{ marginBottom: "1.5rem" }} aria-labelledby="safety-laws-heading">
        <h2 id="safety-laws-heading" style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.85rem" }}>
          関係法令ごとの出荷前・入荷ロット安全確認体制
        </h2>
        <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="safety-laws-heading">
          <table className="data-table responsive-stack">
            <thead>
              <tr>
                <th style={{ width: "22%" }}>法令・安全規格</th>
                <th style={{ width: "33%" }}>対象カテゴリー</th>
                <th>具体的な確認プロセス</th>
              </tr>
            </thead>
            <tbody>
              {COMPANY.safetyCompliance.map((row) => (
                <tr key={row.law}>
                  <th>{row.law}</th>
                  <td data-label="対象カテゴリー">{row.target}</td>
                  <td data-label="確認プロセス">{row.verification}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Searchable Safety Bulletins & Recall Database (D1 Backed) */}
      <section className="ec-panel" style={{ marginBottom: "1.5rem" }} aria-labelledby="safety-db-heading">
        <div className="section-header" style={{ marginBottom: "1rem" }}>
          <div>
            <h2 id="safety-db-heading" style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>
              製品安全・自主点検・リコール情報一覧（リアルタイム照会）
            </h2>
            <p style={{ margin: "0.25rem 0 0", fontSize: "12.5px", color: "var(--ink-muted)" }}>
              各項目をクリックすると詳細な試験条件・安全使用手順・対応窓口を確認できます。
            </p>
          </div>
          <form onSubmit={handleSearch} style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <label htmlFor="safety-search" className="visually-hidden">安全情報を検索</label>
            <input
              id="safety-search"
              type="search"
              className="toolbar-input"
              placeholder="製品名・PSE・バッテリー・ケトル..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary btn-sm">検索</button>
          </form>
        </div>

        <div className="filter-pills" role="group" aria-label="製品安全カテゴリー絞り込み" style={{ marginBottom: "1.1rem" }}>
          {SAFETY_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className="filter-pill"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>

        {loading ? (
          <p style={{ padding: "1.5rem 0", textAlign: "center", color: "var(--ink-muted)" }}>安全情報を読み込んでいます...</p>
        ) : notices.length === 0 ? (
          <p style={{ padding: "1.5rem 0", textAlign: "center", color: "var(--ink-muted)" }}>
            条件に一致する安全情報は見つかりませんでした。
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {notices.map((n) => {
              const isOpen = expandedId === n.id;
              return (
                <article key={n.id} className="safety-notice-card">
                  <div className="safety-notice-head">
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.45rem" }}>
                      <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>{n.id}</span>
                      <span className={`ec-badge ${n.severity === "recall" ? "danger" : n.severity === "advisory" ? "warn" : "ok"}`}>
                        {n.category}
                      </span>
                      <span className="ec-badge neutral">{n.status}</span>
                    </div>
                    <time className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                      公開日：{formatJapaneseDate(n.publishedAt)}
                    </time>
                  </div>
                  <h3 style={{ margin: "0.45rem 0 0.35rem", fontSize: "15px", fontWeight: 700 }}>{n.title}</h3>
                  <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginBottom: "0.4rem" }}>
                    <strong>対象製品：</strong>{n.targetProducts}
                  </div>
                  <p style={{ margin: 0, fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.7 }}>
                    {n.summary}
                  </p>
                  {isOpen && (
                    <div className="safety-notice-detail">
                      <strong>詳細記録・注意事項：</strong>
                      <p style={{ margin: "0.35rem 0 0" }}>{n.details}</p>
                    </div>
                  )}
                  <div style={{ marginTop: "0.55rem" }}>
                    <button
                      type="button"
                      className="link-btn"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedId(isOpen ? null : n.id)}
                    >
                      {isOpen ? "詳細を閉じる ▲" : "詳細な点検記録・注意事項を読む ▼"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Safety Incident Reporting Form (D1 Backed) */}
      <section id="safety-report-form" className="ec-panel" aria-labelledby="safety-report-heading">
        <div className="eyebrow">PRODUCT SAFETY INCIDENT DESK</div>
        <h2 id="safety-report-heading" style={{ fontSize: "17px", fontWeight: 700, margin: "0.2rem 0 0.4rem" }}>
          製品安全・異常発熱・破損 優先報告フォーム
        </h2>
        <p style={{ margin: "0 0 1rem", fontSize: "13px", color: "var(--ink-secondary)" }}>
          ご使用中の製品に異常発熱・バッテリー膨張・異臭・破損・表示不備など安全上の懸念が生じた場合は、直ちにご使用を中止のうえ本フォームまたは優先電話窓口（<span className="mono">{COMPANY.contact.supportPhone}</span>）よりご報告ください。
        </p>

        {receipt ? (
          <div className="alert-box success" role="status">
            <strong style={{ display: "block", marginBottom: "0.35rem" }}>
              製品安全報告 受付番号：<span className="mono">{receipt.reportNumber}</span>
            </strong>
            <p style={{ margin: "0 0 0.75rem" }}>{receipt.message}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReceipt(null)}>
              別の報告を送信する
            </button>
          </div>
        ) : (
          <form onSubmit={handleReportSubmit}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="saf-prod">対象製品名・型番 <span className="req-badge">必須</span></label>
                <input
                  id="saf-prod"
                  type="text"
                  required
                  placeholder="例：MIDOT 120W充電器（MD-GAN120）"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saf-symptom">事象の区分 <span className="req-badge">必須</span></label>
                <select id="saf-symptom" value={symptomType} onChange={(e) => setSymptomType(e.target.value)}>
                  {SYMPTOM_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="saf-order">ご注文番号（お持ちの場合）</label>
                <input
                  id="saf-order"
                  type="text"
                  placeholder="MF-20261226-XXXX"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saf-name">ご報告者様お名前 <span className="req-badge">必須</span></label>
                <input
                  id="saf-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saf-email">ご連絡先メールアドレス <span className="req-badge">必須</span></label>
                <input
                  id="saf-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={reporterEmail}
                  onChange={(e) => setReporterEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saf-phone">お電話番号（任意・緊急確認用）</label>
                <input
                  id="saf-phone"
                  type="tel"
                  autoComplete="tel"
                  value={reporterPhone}
                  onChange={(e) => setReporterPhone(e.target.value)}
                />
              </div>
              <div className="field field-full">
                <label htmlFor="saf-details">状況・発生時の使用環境 <span className="req-badge">必須</span></label>
                <textarea
                  id="saf-details"
                  required
                  placeholder="いつ、どのような使用状況で異常が発生したか詳しくご記入ください。"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                />
              </div>
            </div>
            {submitErr && <div className="alert-box error" style={{ marginTop: "0.85rem" }}>{submitErr}</div>}
            <div style={{ marginTop: "1rem" }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "送信しています..." : "製品安全報告を送信する"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
