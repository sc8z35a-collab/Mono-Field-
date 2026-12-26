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
        <div className="eyebrow">CORPORATE PROFILE &amp; GOVERNANCE</div>
        <h1 className="section-title" style={{ fontSize: "clamp(1.7rem, 2.8vw, 2.35rem)" }}>
          会社概要・運営体制
        </h1>
        <p style={{ maxWidth: "72ch", color: "var(--ink-secondary)", fontSize: "14.5px", lineHeight: 1.9 }}>
          株式会社Mono FIELDは、2023年4月に設立されたオンライン専門のセレクトEC企業です。オーディオ・電源機器・PC周辺機器・記録メディアから生活家電・キッチン用品・日用雑貨まで、自社による実機確認と国内法令適合確認を通過した定番製品のみを厳選し、適正価格と一貫した自社サポート体制でお届けしています。
        </p>
      </header>

      {/* Operational Structure Overview */}
      <section className="desk-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", marginBottom: "3rem" }}>
        <div className="desk-card">
          <div className="eyebrow">HEADQUARTERS &amp; OPERATIONS</div>
          <h2 style={{ margin: "0.3rem 0 0.6rem", fontSize: "18px" }}>本社オフィス・統括部門</h2>
          <p style={{ margin: "0 0 0.85rem", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
            商品企画・仕入交渉、PSE・技適・食品衛生法の法令適合確認、ECシステム運用、および自社カスタマーエクスペリエンス部門の統括オフィスです。
          </p>
          <div style={{ fontSize: "13px", lineHeight: 1.85, color: "var(--ink-secondary)" }}>
            <div><strong>本社所在地：</strong>{COMPANY.hq.postal} {COMPANY.hq.address}</div>
            <div><strong>アクセス：</strong>{COMPANY.hq.access}</div>
            <div><strong>サポート電話：</strong><span className="mono">{COMPANY.contact.supportPhone}</span>（{COMPANY.contact.supportHours}）</div>
          </div>
        </div>

        <div className="desk-card">
          <div className="eyebrow">3PL FULFILLMENT &amp; RETURNS DESK</div>
          <h2 style={{ margin: "0.3rem 0 0.6rem", fontSize: "18px" }}>提携物流WMS連携・返品検品受付体制</h2>
          <p style={{ margin: "0 0 0.85rem", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
            {COMPANY.logisticsModel.summary}
          </p>
          <div style={{ fontSize: "13px", lineHeight: 1.85, color: "var(--ink-secondary)" }}>
            <div><strong>返品・検品受付先：</strong>{COMPANY.logisticsModel.returnsDeskName}</div>
            <div><strong>返送先住所：</strong>{COMPANY.logisticsModel.returnsPostal} {COMPANY.logisticsModel.returnsAddress}</div>
            <div><strong>法人・卸売窓口：</strong><span className="mono">{COMPANY.contact.corporatePhone}</span> ／ {COMPANY.contact.corporateEmail}</div>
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
                <th>設立年月日</th>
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
                <th>代表者・運営統括責任者</th>
                <td>{COMPANY.ceo}</td>
              </tr>
              <tr>
                <th>個人情報保護管理者</th>
                <td>{COMPANY.privacyOfficer}</td>
              </tr>
              <tr>
                <th>従業員数</th>
                <td>{COMPANY.employees}</td>
              </tr>
              <tr>
                <th>事業内容</th>
                <td>
                  <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                    <li>家電・オーディオ・電源機器・PC周辺機器・記録メディア・生活家電およびキッチン・日用雑貨のオンライン小売（公式ストア「Mono FIELD」の運営）</li>
                    <li>国内外メーカーおよび正規代理店からの仕入・輸入販売ならびに国内仕様適合確認</li>
                    <li>電気用品安全法（PSE）・電波法（技適）・食品衛生法に関する安全適合管理および1年間国内店舗保証の運営</li>
                    <li>法人・教育機関・オフィス向けIT周辺機器および日用品備品の大口調達・適格請求書対応販売</li>
                  </ul>
                </td>
              </tr>
              <tr>
                <th>本社所在地（登記本店）</th>
                <td>
                  {COMPANY.hq.postal} {COMPANY.hq.address}
                  <div style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>{COMPANY.hq.access}</div>
                </td>
              </tr>
              <tr>
                <th>返品・交換・保証検品 受付先</th>
                <td>
                  {COMPANY.logisticsModel.returnsDeskName}
                  <br />
                  {COMPANY.logisticsModel.returnsPostal} {COMPANY.logisticsModel.returnsAddress}
                  <div style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>{COMPANY.logisticsModel.returnsNote}</div>
                </td>
              </tr>
              <tr>
                <th>お問い合わせ窓口</th>
                <td>
                  カスタマーサポート直通：<span className="mono">{COMPANY.contact.supportPhone}</span>（{COMPANY.contact.supportHours}）
                  <br />
                  カスタマーサポートメール：<span className="mono">{COMPANY.contact.supportEmail}</span>
                  <br />
                  法人大口調達・卸売・取材窓口：<span className="mono">{COMPANY.contact.corporatePhone}</span> ／ <span className="mono">{COMPANY.contact.corporateEmail}</span>
                  <br />
                  個人情報相談窓口：<span className="mono">{COMPANY.contact.privacyEmail}</span>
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
                <th>届出・法令適合体制</th>
                <td>
                  電気用品安全法（PSE）輸入事業届出済（関東経済産業局）
                  <br />
                  電波法 技術基準適合証明（技適）確認運用 ／ 食品衛生法 器具・容器包装適合確認運用
                </td>
              </tr>
              <tr>
                <th>外部専門顧問</th>
                <td>
                  {COMPANY.advisors.map((adv) => (
                    <div key={adv.role}>
                      <strong>{adv.role}：</strong>{adv.name}（{adv.area}）
                    </div>
                  ))}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 5-Department Organization Structure (Sums cleanly to 18 staff) */}
      <section style={{ marginBottom: "3.25rem" }} aria-labelledby="org-structure-heading">
        <div className="eyebrow">ORGANIZATION STRUCTURE</div>
        <h2 id="org-structure-heading" style={{ fontSize: "18px", fontWeight: 600, margin: "0.2rem 0 0.45rem" }}>
          部門別 運営組織体制（計18名）
        </h2>
        <p style={{ fontSize: "13.5px", color: "var(--ink-muted)", margin: "0 0 1.25rem" }}>
          商品選定・法令確認・EC開発・カスタマーサポートを自社内の5部門で完結し、物流倉庫業務は専門の提携3PL事業者とWMS連携することで、少人数でも安定した出荷品質と迅速な顧客対応を実現しています。
        </p>
        <div className="org-grid">
          {COMPANY.departments.map((dept) => (
            <div key={dept.name} className="org-card">
              <div className="org-card-head">
                <h3>{dept.name}</h3>
                <span className="mono org-headcount">{dept.headcount}</span>
              </div>
              <p>{dept.scope}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Statutory Safety & Quality Compliance Matrix */}
      <section style={{ marginBottom: "3.25rem" }} aria-labelledby="safety-compliance-heading">
        <div className="eyebrow">PRODUCT SAFETY &amp; STATUTORY COMPLIANCE</div>
        <h2 id="safety-compliance-heading" style={{ fontSize: "18px", fontWeight: 600, margin: "0.2rem 0 0.45rem" }}>
          製品安全・関係法令の適合確認体制
        </h2>
        <p style={{ fontSize: "13.5px", color: "var(--ink-muted)", margin: "0 0 1rem" }}>
          品質管理・法令確認室では、カテゴリーごとに関係法令の適合証憑および現物表示を確認したうえで出品・入荷検品を行っています。
        </p>
        <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="safety-compliance-heading">
          <table className="data-table responsive-stack">
            <thead>
              <tr>
                <th style={{ width: "22%" }}>対象法令・規格</th>
                <th style={{ width: "33%" }}>主な対象商品カテゴリー</th>
                <th>当社の確認・運用基準</th>
              </tr>
            </thead>
            <tbody>
              {COMPANY.safetyCompliance.map((row) => (
                <tr key={row.law}>
                  <th>{row.law}</th>
                  <td data-label="主な対象商品">{row.target}</td>
                  <td data-label="確認・運用基準">{row.verification}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Consumer Protection & Governance */}
      <section style={{ marginBottom: "3.25rem" }} aria-labelledby="governance-heading">
        <div className="eyebrow">CONSUMER PROTECTION &amp; FAIR COMMERCE</div>
        <h2 id="governance-heading" style={{ fontSize: "18px", fontWeight: 600, margin: "0.2rem 0 1rem" }}>
          消費者保護・コンプライアンス基本方針
        </h2>
        <div className="compliance-grid">
          {COMPANY.governancePolicies.map((pol) => (
            <div key={pol.title} className="craft-card">
              <h3>{pol.title}</h3>
              <p>{pol.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Leadership */}
      <section style={{ marginBottom: "3.25rem" }}>
        <div className="eyebrow">LEADERSHIP &amp; AUDIT</div>
        <h2 style={{ fontSize: "18px", fontWeight: 600, margin: "0.2rem 0 0.4rem" }}>役員・監査体制</h2>
        <p style={{ fontSize: "13.5px", color: "var(--ink-muted)", margin: 0 }}>
          ECマーチャンダイジング・品質保証・消費者法務それぞれの実務経験を持つ役員および弁護士監査役が健全なストア運営を監督しています。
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
        <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/compliance/safety")}>
          製品安全への取り組み
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/compliance/board")}>
          社外掲示板（公開ボード）
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/ranking")}>
          売上ランキングを見る
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/legal/tokushoho")}>
          特定商取引法に基づく表記
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onNavigate("/support")}>
          ヘルプ・お問い合わせ窓口
        </button>
      </div>
    </div>
  );
}
