import { FormEvent, MouseEvent, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { subscribeNewsletter, unsubscribeNewsletterApi } from "../lib/api";
import { isValidClientEmail } from "../lib/format";

interface FooterProps {
  onNavigate: (path: string) => void;
  onOpenCookieSettings: () => void;
  onCouponAcquired: (code: string, message: string) => void;
}

export function Footer({ onNavigate, onOpenCookieSettings, onCouponAcquired }: FooterProps) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [unsubMode, setUnsubMode] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "info" | "err"; text: string } | null>(null);

  const handleLink = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setStatusMsg({ type: "err", text: "メールアドレスを入力してください。" });
      return;
    }
    if (!isValidClientEmail(trimmed)) {
      setStatusMsg({ type: "err", text: "有効なメールアドレス形式（例：you@example.jp）で入力してください。" });
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);
    try {
      if (unsubMode) {
        const res = await unsubscribeNewsletterApi(trimmed);
        setStatusMsg({ type: "ok", text: res.message });
        setEmail("");
      } else {
        const res = await subscribeNewsletter(trimmed);
        if (res.alreadySubscribed) {
          setStatusMsg({ type: "info", text: res.message });
        } else {
          setStatusMsg({ type: "ok", text: res.message });
          if (res.couponCode) {
            onCouponAcquired(res.couponCode, "ニュースレター登録特典 3%OFFクーポンを取得しました。");
          }
        }
        setEmail("");
      }
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "処理に失敗しました。",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="site-footer no-print" role="contentinfo">
      <div className="ec-footer-backtop">
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          ページトップへ戻る ▲
        </button>
      </div>
      <div className="container">
        <div className="footer-grid">
          <div className="footer-col">
            <div className="ec-brand" style={{ marginBottom: "0.85rem" }}>
              <span className="ec-brand-badge" aria-hidden="true">MF</span>
              <span className="ec-brand-text">
                <strong>Mono FIELD</strong>
                <small>株式会社Mono FIELD 公式通販</small>
              </span>
            </div>
            <p style={{ fontSize: "12.5px", color: "#D1D5DB", margin: "0 0 0.85rem", lineHeight: 1.8 }}>
              {COMPANY.legalName}（{COMPANY.englishName}）
              <br />
              {COMPANY.hq.postal} {COMPANY.hq.address}
              <br />
              法人番号：<span className="mono">{COMPANY.corporateNumber}</span>
              <br />
              適格請求書発行事業者登録番号：<span className="mono">{COMPANY.invoiceNumber}</span>
            </p>
            <p style={{ fontSize: "12px", color: "#E5E7EB", margin: "0 0 0.2rem" }}>
              カスタマーサポート（自社専任オペレーター直通）
            </p>
            <p className="mono" style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.25rem", color: "#FFFFFF" }}>
              <a
                href={`tel:${COMPANY.contact.supportPhone.replace(/-/g, "")}`}
                style={{ color: "#FFFFFF", textDecoration: "underline" }}
              >
                {COMPANY.contact.supportPhone}
              </a>
            </p>
            <p style={{ fontSize: "11.5px", color: "#CBD5E1", margin: "0 0 1.1rem", lineHeight: 1.65 }}>
              {COMPANY.contact.supportHours}
              <br />
              メール：
              <a
                href={`mailto:${COMPANY.contact.supportEmail}`}
                style={{ color: "#E2E8F0", textDecoration: "underline" }}
              >
                {COMPANY.contact.supportEmail}
              </a>
              <br />
              FAX（聴覚・発話に困難がある方）：<span className="mono">03-6412-8849</span>（24時間受付）
            </p>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
                <p style={{ fontSize: "12.5px", color: "#FFFFFF", margin: 0, fontWeight: 700 }}>
                  {unsubMode ? "ニュースレター配信停止" : "ニュースレター登録（初回3%OFF特典）"}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setUnsubMode((v) => !v);
                    setStatusMsg(null);
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#93C5FD",
                    textDecoration: "underline",
                    fontSize: "11.5px",
                    padding: 0,
                    cursor: "pointer",
                  }}
                >
                  {unsubMode ? "新規登録へ戻る" : "配信停止はこちら"}
                </button>
              </div>
              <p id="footer-newsletter-hint" style={{ fontSize: "11px", color: "#CBD5E1", margin: "0 0 0.45rem", lineHeight: 1.55 }}>
                {unsubMode
                  ? "登録済みのメールアドレスを入力すると配信を停止します。"
                  : "週1回程度、新商品・製品安全情報・会員特典をお届けします（いつでも配信停止可）。"}
              </p>
              <form className="footer-newsletter-form" onSubmit={handleSubmit} noValidate>
                <label htmlFor="footer-newsletter-email" className="visually-hidden">メールアドレス</label>
                <input
                  id="footer-newsletter-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.jp"
                  aria-invalid={statusMsg?.type === "err"}
                  aria-describedby={statusMsg ? "footer-newsletter-status" : "footer-newsletter-hint"}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (statusMsg?.type === "err") setStatusMsg(null);
                  }}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                  {submitting ? "送信中" : unsubMode ? "停止" : "登録"}
                </button>
              </form>
              <p style={{ fontSize: "11px", color: "#CBD5E1", margin: "0.35rem 0 0" }}>
                登録により{" "}
                <a
                  href="/legal/privacy"
                  onClick={(e) => handleLink(e, "/legal/privacy")}
                  style={{ color: "#93C5FD", textDecoration: "underline" }}
                >
                  プライバシーポリシー
                </a>{" "}
                に同意したものとみなします。
              </p>
              {statusMsg && (
                <p
                  id="footer-newsletter-status"
                  role={statusMsg.type === "err" ? "alert" : "status"}
                  style={{
                    fontSize: "12px",
                    marginTop: "0.45rem",
                    color:
                      statusMsg.type === "ok"
                        ? "#8FE0B4"
                        : statusMsg.type === "info"
                          ? "#FDE68A"
                          : "#FCA5A5",
                  }}
                >
                  {statusMsg.text}
                </p>
              )}
            </div>
          </div>

          <div className="footer-col">
            <h3>ショッピング・ランキング</h3>
            <ul className="footer-links">
              <li><a href="/" onClick={(e) => handleLink(e, "/")}>全商品ラインナップ（全45製品）</a></li>
              <li><a href="/ranking" onClick={(e) => handleLink(e, "/ranking")}>売上ランキング（総合・カテゴリー別）</a></li>
              <li><a href="/products/tbell-hx-100a" onClick={(e) => handleLink(e, "/products/tbell-hx-100a")}>TBell HX 100A ワイヤレスヘッドホン</a></li>
              <li><a href="/products/shera-ad01-electric-airduster" onClick={(e) => handleLink(e, "/products/shera-ad01-electric-airduster")}>SHERA AD-01 充電式電動エアダスター</a></li>
              <li><a href="/products/midot-3in1-25w-stand" onClick={(e) => handleLink(e, "/products/midot-3in1-25w-stand")}>MIDOT 3in1 25W ワイヤレス充電スタンド</a></li>
              <li><a href="/muse" onClick={(e) => handleLink(e, "/muse")}>Museモード・低トークンMCPサーバー</a></li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>お客様サポート・ご利用ガイド</h3>
            <ul className="footer-links">
              <li><a href="/account" onClick={(e) => handleLink(e, "/account")}>マイページ（Googleログイン・保存情報管理）</a></li>
              <li><a href="/orders" onClick={(e) => handleLink(e, "/orders")}>ご注文照会・追跡・キャンセル・返品申請</a></li>
              <li><a href="/support" onClick={(e) => handleLink(e, "/support")}>ヘルプセンター・よくある質問（FAQ）</a></li>
              <li><a href="/legal/shipping" onClick={(e) => handleLink(e, "/legal/shipping")}>ご利用ガイド（配送・決済・クーポン）</a></li>
              <li><a href="/legal/returns" onClick={(e) => handleLink(e, "/legal/returns")}>返品・交換・返金・1年間店舗保証</a></li>
              <li><a href="/company" onClick={(e) => handleLink(e, "/company")}>会社概要・運営組織・法令遵守</a></li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>コンプライアンス・法務・セキュリティ</h3>
            <ul className="footer-links">
              <li><a href="/compliance/safety" onClick={(e) => handleLink(e, "/compliance/safety")}>製品安全への取り組み（PSE・技適・リコール照会）</a></li>
              <li><a href="/compliance/board" onClick={(e) => handleLink(e, "/compliance/board")}>社外掲示板（公開ご意見・改善ボード）</a></li>
              <li><a href="/legal/tokushoho" onClick={(e) => handleLink(e, "/legal/tokushoho")}>特定商取引法に基づく表記</a></li>
              <li><a href="/legal/terms" onClick={(e) => handleLink(e, "/legal/terms")}>ご利用規約</a></li>
              <li><a href="/legal/privacy" onClick={(e) => handleLink(e, "/legal/privacy")}>プライバシーポリシー</a></li>
              <li><a href="/legal/security" onClick={(e) => handleLink(e, "/legal/security")}>情報セキュリティ基本方針</a></li>
              <li><a href="/legal/accessibility" onClick={(e) => handleLink(e, "/legal/accessibility")}>ウェブアクセシビリティ方針</a></li>
              <li><button type="button" onClick={onOpenCookieSettings}>Cookie設定の管理</button></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <div>
            決済対応：VISA / Mastercard / JCB / AMEX / Diners / PayPay / 銀行振込（三菱UFJ銀行 渋谷明治通支店） / コンビニ決済
          </div>
          <div className="mono">
            &copy; 2023–2026 {COMPANY.englishName} All Rights Reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}
