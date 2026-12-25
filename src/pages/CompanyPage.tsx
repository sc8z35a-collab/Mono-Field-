import { COMPANY } from "../data/companyAndLegal";

interface CompanyPageProps {
  onNavigate: (path: string) => void;
}

export function CompanyPage({ onNavigate }: CompanyPageProps) {
  return (
    <div className="container" style={{ paddingBottom: "4.5rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>
          オンラインストア
        </button>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
          会社概要・運営体制
        </span>
      </nav>

      <header style={{ marginBottom: "2.5rem" }}>
        <div className="eyebrow">CORPORATE PROFILE — ONLINE EC RETAILER</div>
        <h1 className="section-title" style={{ fontSize: "clamp(1.7rem, 2.8vw, 2.35rem)" }}>
          会社概要・運営体制
        </h1>
        <p style={{ maxWidth: "70ch", color: "var(--ink-secondary)", fontSize: "14.5px", lineHeight: 1.9 }}>
          株式会社Mono FIELDは、2023年に東京・渋谷区で設立されたオンライン専門のセレクトEC企業です。オーディオ・GaN充電器・次世代半固体モバイルバッテリー・記録メディア・シングルボードコンピュータから日々のキッチン・生活雑貨まで、全35品目の定番製品を国内検品・法令適合確認のうえ適正価格でお届けしています。
        </p>
      </header>

      {/* Dual Office & Fulfillment Overview Cards */}
      <section className="desk-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", marginBottom: "3rem" }}>
        <div className="desk-card">
          <div className="eyebrow">TOKYO HEADQUARTERS</div>
          <h2 style={{ margin: "0.3rem 0 0.6rem", fontSize: "18px" }}>渋谷本社・オペレーションオフィス</h2>
          <p style={{ margin: "0 0 0.8rem", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
            商品企画・仕入交渉・実機品質評価・ECサイト運営および自社オペレーターによるカスタマーサポートの統括拠点です。
          </p>
          <div style={{ fontSize: "13px", lineHeight: 1.85, color: "var(--ink-secondary)" }}>
            <div><strong>所在地：</strong>{COMPANY.hq.postal} {COMPANY.hq.address}</div>
            <div><strong>アクセス：</strong>{COMPANY.hq.access}</div>
            <div><strong>代表・CS電話：</strong><span className="mono">{COMPANY.contact.supportPhone}</span>（{COMPANY.contact.supportHours}）</div>
          </div>
        </div>

        <div className="desk-card">
          <div className="eyebrow">FULFILLMENT &amp; QC CENTER</div>
          <h2 style={{ margin: "0.3rem 0 0.6rem", fontSize: "18px" }}>{COMPANY.fulfillment.name}</h2>
          <p style={{ margin: "0 0 0.8rem", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
            全35品目の在庫保管、入荷時のPSE・技適表示検品、平日14時締切の当日出荷、および返品・交換品の検査を一元管理しています。
          </p>
          <div style={{ fontSize: "13px", lineHeight: 1.85, color: "var(--ink-secondary)" }}>
            <div><strong>所在地：</strong>{COMPANY.fulfillment.postal} {COMPANY.fulfillment.address}</div>
            <div><strong>配送提携：</strong>ヤマト運輸 宅急便（全国発送・税込3,000円以上送料無料）</div>
            <div><strong>返品・法人窓口：</strong><span className="mono">{COMPANY.contact.corporatePhone}</span> ／ {COMPANY.contact.corporateEmail}</div>
          </div>
        </div>
      </section>

      {/* Official Corporate Overview Table */}
      <section style={{ marginBottom: "3.25rem" }} aria-labelledby="corp-overview-heading">
        <h2 id="corp-overview-heading" style={{ fontSize: "18px", fontWeight: 600, marginBottom: "1rem" }}>
          会社概要
        </h2>
        <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="corp-overview-heading">
          <table className="data-table">
            <tbody>
              <tr>
                <th>商号</th>
                <td>{COMPANY.legalName}（英語表記：{COMPANY.englishName}）</td>
              </tr>
              <tr>
                <th>法人番号</th>
                <td className="mono">{COMPANY.corporateNumber}</td>
              </tr>
              <tr>
                <th>適格請求書発行事業者登録番号</th>
                <td className="mono">{COMPANY.invoiceNumber}</td>
              </tr>
              <tr>
                <th>設立</th>
                <td>{COMPANY.founded}</td>
              </tr>
              <tr>
                <th>資本金</th>
                <td>{COMPANY.capital}</td>
              </tr>
              <tr>
                <th>決算期</th>
                <td>毎年 {COMPANY.fiscalYearEnd}</td>
              </tr>
              <tr>
                <th>代表者</th>
                <td>{COMPANY.ceo}</td>
              </tr>
              <tr>
                <th>従業員数</th>
                <td>{COMPANY.employees}</td>
              </tr>
              <tr>
                <th>事業内容</th>
                <td>
                  <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                    <li>家電・オーディオ・電源機器・PC周辺機器・記録メディアおよび生活日用品のオンライン小売（総合セレクトEC「Mono FIELD」の企画・運営）</li>
                    <li>国内外メーカーおよび専門ブランド（MIZUNO、TBell、Phece / PHECE、NOZIA、ADRAC、MOMEN、MZIT / MIZT、Raspberry Pi、CLOKEN、AMIGLES、MIDOT、SHERA 等）の正規仕入・輸入販売</li>
                    <li>電気用品安全法（PSE）・電波法（技適）適合確認、出荷前品質検品および1年間国内店舗保証サポートの運営</li>
                    <li>法人・教育機関・オフィス向けIT周辺機器および日用品備品の大口調達・適格請求書対応販売</li>
                  </ul>
                </td>
              </tr>
              <tr>
                <th>本社所在地</th>
                <td>
                  {COMPANY.hq.postal} {COMPANY.hq.address}
                  <div style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>{COMPANY.hq.access}</div>
                </td>
              </tr>
              <tr>
                <th>物流・検品・返品拠点</th>
                <td>
                  {COMPANY.fulfillment.name}
                  <br />
                  {COMPANY.fulfillment.postal} {COMPANY.fulfillment.address}
                  <div style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>{COMPANY.fulfillment.note}</div>
                </td>
              </tr>
              <tr>
                <th>連絡先窓口</th>
                <td>
                  カスタマーサポート直通：<span className="mono">{COMPANY.contact.supportPhone}</span>（{COMPANY.contact.supportHours}）
                  <br />
                  法人調達・卸売・取材窓口：<span className="mono">{COMPANY.contact.corporatePhone}</span> ／ {COMPANY.contact.corporateEmail}
                  <br />
                  カスタマーサポートメール：{COMPANY.contact.supportEmail}
                </td>
              </tr>
              <tr>
                <th>お振込指定口座（銀行振込）</th>
                <td>
                  {COMPANY.bankTransfer.bankName}（金融機関コード：<span className="mono">{COMPANY.bankTransfer.bankCode}</span>）{" "}
                  {COMPANY.bankTransfer.branchName}（支店コード：<span className="mono">{COMPANY.bankTransfer.branchCode}</span>）
                  <br />
                  口座種別・番号：<span className="mono">{COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber}</span>
                  <br />
                  口座名義：{COMPANY.bankTransfer.accountHolderKana}（{COMPANY.bankTransfer.accountHolderFull}）
                </td>
              </tr>
              <tr>
                <th>主要取引銀行</th>
                <td>{COMPANY.banks.join(" ／ ")}</td>
              </tr>
              <tr>
                <th>許認可・安全届出</th>
                <td>電気用品安全法（PSE）輸入事業届出済（関東経済産業局） ／ 無線機器取扱における電波法技術基準適合証明（技適）確認体制運用</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Leadership */}
      <section style={{ marginBottom: "3.25rem" }}>
        <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "0.4rem" }}>経営陣・ガバナンス体制</h2>
        <p style={{ fontSize: "13.5px", color: "var(--ink-muted)", margin: 0 }}>
          ECマーチャンダイジング・国内物流品質保証・消費者法務それぞれの専門領域を持つ経営メンバーが運営を担っています。
        </p>
        <div className="exec-grid">
          {COMPANY.executives.map((ex) => (
            <div key={ex.name} className="exec-card">
              <div className="exec-role">{ex.role}</div>
              <div className="exec-name">{ex.name}</div>
              <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.75 }}>
                {ex.bio}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Authorized Brand Portfolio */}
      <section style={{ marginBottom: "3.25rem" }}>
        <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "1rem" }}>主要取扱ブランド・カテゴリー構成</h2>
        <div className="craft-grid">
          {COMPANY.authorizedBrands.map((b) => (
            <div key={b.group} className="craft-card">
              <span className="craft-region">{b.group}</span>
              <h3>{b.brands}</h3>
              <p>{b.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Corporate History */}
      <section style={{ marginBottom: "2.5rem" }}>
        <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "0.75rem" }}>沿革</h2>
        <ol className="timeline-list">
          {COMPANY.timeline.map((t) => (
            <li key={t.date}>
              <div className="timeline-date">{t.date}</div>
              <div style={{ fontSize: "13.8px", color: "var(--ink-secondary)", marginTop: "0.2rem" }}>
                {t.event}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
        <button type="button" className="btn btn-primary" onClick={() => onNavigate("/")}>
          オンラインストアを見る
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/legal/tokushoho")}>
          特定商取引法に基づく表記
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/support")}>
          サポート窓口・お問い合わせ
        </button>
      </div>
    </div>
  );
}
