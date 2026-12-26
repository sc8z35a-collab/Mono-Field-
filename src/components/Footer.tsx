import { FormEvent, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { subscribeNewsletter } from "../lib/api";

interface FooterProps {
  onNavigate: (path: string) => void;
  onOpenCookieSettings: () => void;
  onCouponAcquired: (code: string, message: string) => void;
}

export function Footer({ onNavigate, onOpenCookieSettings, onCouponAcquired }: FooterProps) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await subscribeNewsletter(email.trim());
      setStatusMsg({ type: "ok", text: res.message });
      onCouponAcquired(res.couponCode, "ニュースレター登録特典 3%OFFクーポン「MEMBER3」を取得しました。");
      setEmail("");
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "登録に失敗しました。",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="site-footer no-print">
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
            <p style={{ fontSize: "12.5px", color: "#CCCCCC", margin: "0 0 0.85rem", lineHeight: 1.8 }}>
              {COMPANY.legalName}（{COMPANY.englishName}）
              <br />
              {COMPANY.hq.postal} {COMPANY.hq.address}
              <br />
              適格請求書発行事業者登録番号：<span className="mono">{COMPANY.invoiceNumber}</span>
            </p>
            <p style={{ fontSize: "12px", color: "#DDDDDD", margin: "0 0 0.25rem" }}>
              カスタマーサポート（自社専任オペレーター直通）
            </p>
            <p className="mono" style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.2rem", color: "#FFFFFF" }}>
              {COMPANY.contact.supportPhone}
            </p>
            <p style={{ fontSize: "11.5px", color: "#BBBBBB", margin: "0 0 1.15rem" }}>
              {COMPANY.contact.supportHours} ／ {COMPANY.contact.supportEmail}
            </p>

            <div>
              <p style={{ fontSize: "12.5px", color: "#FFFFFF", margin: "0 0 0.2rem", fontWeight: 700 }}>
                ニュースレター登録（3%OFF クーポン進呈）
              </p>
              <form className="footer-newsletter-form" onSubmit={handleSubscribe}>
                <label htmlFor="footer-newsletter-email" className="visually-hidden">メールアドレス</label>
                <input
                  id="footer-newsletter-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                  {submitting ? "送信中" : "登録"}
                </button>
              </form>
              {statusMsg && (
                <p style={{ fontSize: "12px", marginTop: "0.45rem", color: statusMsg.type === "ok" ? "#8FE0B4" : "#FFB3A7" }}>
                  {statusMsg.text}
                </p>
              )}
            </div>
          </div>

          <div className="footer-col">
            <h3>ショッピング・ランキング</h3>
            <ul className="footer-links">
              <li><button type="button" onClick={() => onNavigate("/")}>全商品ラインナップ</button></li>
              <li><button type="button" onClick={() => onNavigate("/ranking")}>売上ランキング（総合・カテゴリー別）</button></li>
              <li><button type="button" onClick={() => onNavigate("/products/tbell-hx-100a")}>TBell HX 100A ワイヤレスヘッドホン</button></li>
              <li><button type="button" onClick={() => onNavigate("/products/shera-ad01-electric-airduster")}>SHERA 電動エアダスター</button></li>
              <li><button type="button" onClick={() => onNavigate("/products/midot-3in1-25w-stand")}>MIDOT 3in1充電スタンド</button></li>
              <li><button type="button" onClick={() => onNavigate("/muse")}>Museモード・低トークンMCPサーバー</button></li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>お客様サポート・ご利用ガイド</h3>
            <ul className="footer-links">
              <li><button type="button" onClick={() => onNavigate("/account")}>マイページ（Googleログイン・自動入力管理）</button></li>
              <li><button type="button" onClick={() => onNavigate("/orders")}>ご注文照会・追跡・キャンセル・返品申請</button></li>
              <li><button type="button" onClick={() => onNavigate("/support")}>ヘルプセンター・よくある質問（FAQ）</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/shipping")}>ご利用ガイド（配送・決済・クーポン）</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/returns")}>返品・交換・返金・1年間店舗保証</button></li>
              <li><button type="button" onClick={() => onNavigate("/company")}>会社概要・運営組織・法令遵守</button></li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>コンプライアンス・法務・セキュリティ</h3>
            <ul className="footer-links">
              <li><button type="button" onClick={() => onNavigate("/compliance/safety")}>製品安全への取り組み（PSE・技適・リコール照会）</button></li>
              <li><button type="button" onClick={() => onNavigate("/compliance/board")}>社外掲示板（公開ご意見・改善ボード）</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/tokushoho")}>特定商取引法に基づく表記</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/terms")}>ご利用規約（全14条）</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/privacy")}>プライバシーポリシー（個人情報保護方針）</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/security")}>情報セキュリティ基本方針</button></li>
              <li><button type="button" onClick={onOpenCookieSettings}>Cookie設定の管理</button></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <div>
            決済対応：VISA / Mastercard / JCB / AMEX / Diners / PayPay / 銀行振込（三菱UFJ銀行） / コンビニ決済
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => onNavigate("/admin")}
              style={{ background: "none", border: "none", color: "#9ba6b2", fontSize: "11.5px", textDecoration: "underline", padding: 0 }}
            >
              運営管理コンソール
            </button>
            <span className="mono">
              &copy; 2023–2026 {COMPANY.englishName} All Rights Reserved.
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
