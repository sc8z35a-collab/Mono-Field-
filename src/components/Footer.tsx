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
      <div className="container">
        <div className="footer-grid">
          <div className="footer-col">
            <div className="brand-mark" style={{ color: "#F7F6F2", marginBottom: "1rem" }}>
              <span className="brand-mark-glyph" aria-hidden="true" style={{ background: "#F7F6F2" }}>
                <span style={{ background: "#161614" }} />
                <span style={{ background: "#161614" }} />
                <span style={{ background: "#78756C" }} />
              </span>
              <span>Mono FIELD</span>
            </div>
            <p style={{ fontSize: "13px", color: "var(--ink-on-dark-muted)", margin: "0 0 0.9rem", lineHeight: 1.8 }}>
              {COMPANY.legalName}（{COMPANY.englishName}）
              <br />
              {COMPANY.hq.postal} {COMPANY.hq.address}
              <br />
              適格請求書発行事業者登録番号：<span className="mono">{COMPANY.invoiceNumber}</span>
            </p>
            <p style={{ fontSize: "12.5px", color: "rgba(247,246,242,0.85)", margin: "0 0 0.35rem" }}>
              カスタマーサポート（渋谷本社オペレーター直通）
            </p>
            <p className="mono" style={{ fontSize: "16px", fontWeight: 600, margin: "0 0 0.25rem", color: "#FFFFFF" }}>
              {COMPANY.contact.supportPhone}
            </p>
            <p style={{ fontSize: "11.5px", color: "var(--ink-on-dark-muted)", margin: "0 0 1.25rem" }}>
              {COMPANY.contact.supportHours} ／ {COMPANY.contact.supportEmail}
            </p>

            <div>
              <p style={{ fontSize: "12.5px", color: "#F7F6F2", margin: "0 0 0.25rem", fontWeight: 500 }}>
                ニュースレター登録（3%OFF クーポン進呈）
              </p>
              <p style={{ fontSize: "11.5px", color: "var(--ink-on-dark-muted)", margin: 0 }}>
                新着アイテム・再入荷・会員限定クーポン情報をお届けします。
              </p>
              <form className="footer-newsletter-form" onSubmit={handleSubscribe}>
                <label htmlFor="footer-newsletter-email" className="visually-hidden">
                  メールアドレス
                </label>
                <input
                  id="footer-newsletter-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button type="submit" className="btn btn-secondary btn-sm" disabled={submitting}>
                  {submitting ? "送信中" : "登録"}
                </button>
              </form>
              {statusMsg && (
                <p
                  style={{
                    fontSize: "12px",
                    marginTop: "0.55rem",
                    color: statusMsg.type === "ok" ? "#A7D7C0" : "#F3A897",
                  }}
                >
                  {statusMsg.text}
                </p>
              )}
            </div>
          </div>

          <div className="footer-col">
            <h3>STORE &amp; PICKUPS</h3>
            <ul className="footer-links">
              <li><button type="button" onClick={() => onNavigate("/")}>全商品一覧（35品目）</button></li>
              <li><button type="button" onClick={() => onNavigate("/products/p07-hx100a")}>TBell HX 100A ワイヤレスヘッドホン</button></li>
              <li><button type="button" onClick={() => onNavigate("/products/p08-phece10000")}>Phece 半固体電池10000mAh</button></li>
              <li><button type="button" onClick={() => onNavigate("/products/p18-raspi4-8gb")}>Raspberry Pi 4 8GB</button></li>
              <li><button type="button" onClick={() => onNavigate("/products/p22-midot-120w")}>MIDOT 120W 3ポートGaN充電器</button></li>
              <li><button type="button" onClick={() => onNavigate("/products/p30-shera-kscissors")}>SHERA 分解洗浄キッチンバサミ</button></li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>CUSTOMER SUPPORT</h3>
            <ul className="footer-links">
              <li><button type="button" onClick={() => onNavigate("/account")}>マイページ（Googleログイン・ポイント）</button></li>
              <li><button type="button" onClick={() => onNavigate("/orders")}>ご注文照会・適格領収書発行</button></li>
              <li><button type="button" onClick={() => onNavigate("/support")}>ヘルプセンター・よくある質問（FAQ）</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/shipping")}>配送・送料・お支払い方法ガイド</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/returns")}>返品・交換・1年間店舗保証</button></li>
              <li><button type="button" onClick={() => onNavigate("/company")}>会社概要・物流検品拠点</button></li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>LEGAL &amp; COMPLIANCE</h3>
            <ul className="footer-links">
              <li><button type="button" onClick={() => onNavigate("/legal/tokushoho")}>特定商取引法に基づく表記</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/terms")}>ご利用規約</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/privacy")}>プライバシーポリシー（個人情報保護方針）</button></li>
              <li><button type="button" onClick={() => onNavigate("/legal/returns")}>契約不適合・保証規定</button></li>
              <li><button type="button" onClick={onOpenCookieSettings}>Cookie設定の管理</button></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <div>
            <span>決済対応：VISA / Mastercard / JCB / AMEX / Diners / PayPay / 銀行振込（三菱UFJ銀行） / コンビニ決済</span>
          </div>
          <div className="mono">
            &copy; 2023–2026 {COMPANY.englishName} All Rights Reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}
