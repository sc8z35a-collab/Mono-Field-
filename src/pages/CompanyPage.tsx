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
          会社概要・青葉台ショールーム
        </span>
      </nav>

      <header style={{ marginBottom: "2.5rem" }}>
        <div className="eyebrow">CORPORATE PROFILE</div>
        <h1 className="section-title" style={{ fontSize: "clamp(1.7rem, 2.8vw, 2.35rem)" }}>
          会社概要・運営体制
        </h1>
        <p style={{ maxWidth: "68ch", color: "var(--ink-secondary)", fontSize: "14.5px", lineHeight: 1.9 }}>
          株式会社Mono FIELDは、2023年に東京・目黒区青葉台で創業したハードウェアおよびライフスタイルプロダクト企業です。国内各地の専門工場と直接パートナーシップを結び、流行に消費されない定番の道具を適正価格で届け、修理しながら長く使い続けられる仕組みを構築しています。
        </p>
      </header>

      {/* Showroom Photo & Details */}
      <section className="showroom-split" style={{ marginBottom: "3.25rem" }}>
        <div className="showroom-split-img">
          <img
            src="/images/atelier-studio.jpg"
            alt="株式会社Mono FIELD 青葉台デザインスタジオおよび直営ショールーム"
          />
        </div>
        <div className="showroom-split-content">
          <div className="eyebrow">HEADQUARTERS &amp; SHOWROOM</div>
          <h2 style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: "22px", fontWeight: 500 }}>
            {COMPANY.showroom.name}
          </h2>
          <p style={{ margin: 0, fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.85 }}>
            1階は一般のお客様向けショールーム、4階はプロダクト設計・品質検証・カスタマーサポート部門のオフィスとして機能しています。店頭では全5製品のお試し・サイズ試着のほか、修理品のお持ち込み受付も承ります。
          </p>
          <div style={{ fontSize: "13px", lineHeight: 1.85, color: "var(--ink-secondary)" }}>
            <div><strong>住所：</strong>{COMPANY.showroom.postal} {COMPANY.showroom.address}</div>
            <div><strong>最寄駅：</strong>{COMPANY.hq.access}</div>
            <div><strong>営業時間：</strong>{COMPANY.showroom.hours}</div>
            <div><strong>代表電話：</strong><span className="mono">{COMPANY.contact.supportPhone}</span></div>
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
                    <li>バッグ・金属製日用品・照明器具・アウトドアウェア等の企画、工業設計および製造販売</li>
                    <li>公式オンラインストア「Mono FIELD」および直営ショールーム「AOBADAI STUDIO」の運営</li>
                    <li>自社製品の2年間品質保証、消耗パーツ供給および有償リペア事業の運営</li>
                    <li>法人・建築設計事務所向けプロダクト導入および別注企画</li>
                  </ul>
                </td>
              </tr>
              <tr>
                <th>本社・デザインスタジオ</th>
                <td>
                  {COMPANY.hq.postal} {COMPANY.hq.address}
                  <div style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>{COMPANY.hq.access}</div>
                </td>
              </tr>
              <tr>
                <th>直営ショールーム</th>
                <td>
                  {COMPANY.showroom.name}（{COMPANY.showroom.postal} {COMPANY.showroom.address}）
                  <div style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>{COMPANY.showroom.hours}</div>
                </td>
              </tr>
              <tr>
                <th>物流・リペア拠点</th>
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
                  法人・取材・卸売窓口：<span className="mono">{COMPANY.contact.corporatePhone}</span> ／ {COMPANY.contact.pressEmail}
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
                <td>電気用品安全法（PSE）製造・輸入事業届出済（関東経済産業局）</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Leadership */}
      <section style={{ marginBottom: "3.25rem" }}>
        <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "0.4rem" }}>経営陣・ガバナンス体制</h2>
        <p style={{ fontSize: "13.5px", color: "var(--ink-muted)", margin: 0 }}>
          工業設計・国内サプライチェーン・消費者法務それぞれの専門領域を持つメンバーが運営を担っています。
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

      {/* Domestic Manufacturing Partners */}
      <section style={{ marginBottom: "3.25rem" }}>
        <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "1rem" }}>国内主要協力工場・産地パートナー</h2>
        <div className="craft-grid">
          {COMPANY.partners.map((p) => (
            <div key={p.region} className="craft-card">
              <span className="craft-region">{p.region}</span>
              <h3>{p.craft}</h3>
              <p>{p.detail}</p>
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
