import { COMPANY } from "../data/companyAndLegal";

export type LegalSlug = "tokushoho" | "terms" | "privacy" | "returns" | "shipping" | "security";

interface LegalPagesProps {
  slug: LegalSlug;
  onNavigate: (path: string) => void;
}

const LEGAL_NAV: Array<{ slug: LegalSlug; path: string; label: string }> = [
  { slug: "tokushoho", path: "/legal/tokushoho", label: "特定商取引法に基づく表記" },
  { slug: "terms", path: "/legal/terms", label: "ご利用規約（全14条）" },
  { slug: "privacy", path: "/legal/privacy", label: "プライバシーポリシー" },
  { slug: "returns", path: "/legal/returns", label: "返品・交換・1年間店舗保証" },
  { slug: "shipping", path: "/legal/shipping", label: "ご利用ガイド（配送・決済・特典）" },
  { slug: "security", path: "/legal/security", label: "情報セキュリティ基本方針" },
];

export function LegalPages({ slug, onNavigate }: LegalPagesProps) {
  const currentMeta = LEGAL_NAV.find((n) => n.slug === slug) || LEGAL_NAV[0];

  return (
    <div className="container">
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>
          オンラインストア
        </button>
        <span aria-hidden="true">/</span>
        <span>法務・ご利用ガイド</span>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
          {currentMeta.label}
        </span>
      </nav>

      <div className="legal-layout">
        <aside className="legal-sidebar" aria-label="法務・規約メニュー">
          <h2>LEGAL &amp; USER GUIDE</h2>
          <div className="legal-nav-list">
            {LEGAL_NAV.map((item) => (
              <button
                key={item.slug}
                type="button"
                className="legal-nav-btn"
                aria-current={item.slug === slug ? "page" : undefined}
                onClick={() => onNavigate(item.path)}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              className="legal-nav-btn"
              onClick={() => onNavigate("/compliance/safety")}
              style={{ marginTop: "0.5rem", borderTop: "1px solid var(--border-hairline)", paddingTop: "0.75rem" }}
            >
              製品安全への取り組み →
            </button>
            <button
              type="button"
              className="legal-nav-btn"
              onClick={() => onNavigate("/compliance/board")}
            >
              社外掲示板（公開ボード） →
            </button>
            <button
              type="button"
              className="legal-nav-btn"
              onClick={() => onNavigate("/company")}
            >
              会社概要・運営体制 →
            </button>
            <button
              type="button"
              className="legal-nav-btn"
              onClick={() => onNavigate("/support")}
            >
              ヘルプセンター・窓口 →
            </button>
          </div>
        </aside>

        <article className="legal-article">
          {slug === "tokushoho" && <TokushohoContent />}
          {slug === "terms" && <TermsContent />}
          {slug === "privacy" && <PrivacyContent onNavigate={onNavigate} />}
          {slug === "returns" && <ReturnsContent />}
          {slug === "shipping" && <ShippingContent onNavigate={onNavigate} />}
          {slug === "security" && <SecurityPolicyContent onNavigate={onNavigate} />}
        </article>
      </div>
    </div>
  );
}

function TokushohoContent() {
  return (
    <>
      <div className="eyebrow">ACT ON SPECIFIED COMMERCIAL TRANSACTIONS</div>
      <h1>特定商取引法に基づく表記</h1>
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：2026年12月20日</div>

      <p>
        特定商取引に関する法律（第11条・通信販売についての広告）および関係法令に基づき、公式オンラインストア「Mono FIELD」における取引条件を以下の通り正確に表示いたします。
      </p>

      <div className="table-wrapper" tabIndex={0} role="region" aria-label="特定商取引法に基づく表記一覧">
        <table className="data-table">
          <tbody>
            <tr>
              <th>販売事業者名</th>
              <td>{COMPANY.legalName}（英語表記：{COMPANY.englishName}）</td>
            </tr>
            <tr>
              <th>運営統括責任者</th>
              <td>{COMPANY.ceo}</td>
            </tr>
            <tr>
              <th>本社所在地（登記本店）</th>
              <td>
                {COMPANY.hq.postal} {COMPANY.hq.address}
                <div style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
                  ※オンライン専業のため店頭販売は行っておりません。返品・交換品の返送先は下記「返品・検品受付先」となります。
                </div>
              </td>
            </tr>
            <tr>
              <th>返品・検品受付先</th>
              <td>
                {COMPANY.logisticsModel.returnsDeskName}
                <br />
                {COMPANY.logisticsModel.returnsPostal} {COMPANY.logisticsModel.returnsAddress}
                <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                  ※ご返送前に必ずサポート窓口にて受付番号を取得のうえご発送ください。
                </div>
              </td>
            </tr>
            <tr>
              <th>電話番号（お問い合わせ専用）</th>
              <td>
                <strong className="mono">{COMPANY.contact.supportPhone}</strong>
                <br />
                受付時間：{COMPANY.contact.supportHours}
                <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                  ※通話料はお客様ご負担となります。セキュリティ保護のため、お電話での新規ご注文および決済情報の聞き取りは承っておりません。
                </div>
              </td>
            </tr>
            <tr>
              <th>メールアドレス</th>
              <td className="mono">{COMPANY.contact.supportEmail}</td>
            </tr>
            <tr>
              <th>販売URL</th>
              <td className="mono">{COMPANY.contact.siteUrl}</td>
            </tr>
            <tr>
              <th>適格請求書発行事業者登録番号</th>
              <td className="mono">{COMPANY.invoiceNumber}（法人番号：{COMPANY.corporateNumber}）</td>
            </tr>
            <tr>
              <th>販売価格</th>
              <td>
                各商品詳細ページに消費税（10%）を含めた総額表示にて記載しております。景品表示法を遵守し、根拠のない二重価格表示や常時値引き販売は一切行っておりません（所定の条件を満たすクーポンのみ適用可能）。
              </td>
            </tr>
            <tr>
              <th>商品代金以外の必要料金</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li>
                    <strong>配送料：</strong>全国一律 660円（税込）、沖縄県および一部離島 1,320円（税込）。1回のご注文の商品小計が <strong>3,000円（税込）以上の場合、全国送料無料</strong>。
                  </li>
                  <li>
                    <strong>銀行振込手数料：</strong>ご利用金融機関所定の振込手数料（お客様ご負担）。
                  </li>
                  <li>
                    <strong>コンビニ決済手数料：</strong>一律 220円（税込／お客様ご負担）。
                  </li>
                  <li>
                    <strong>有料ギフト梱包料：</strong>ご希望の場合のみ 550円（税込）。
                  </li>
                </ul>
              </td>
            </tr>
            <tr>
              <th>お支払い方法</th>
              <td>
                <ol style={{ margin: 0 }}>
                  <li>クレジットカード決済（VISA / Mastercard / JCB / American Express / Diners Club：一括・2回・3回・6回・12回・リボ対応／決済手数料無料）</li>
                  <li>PayPay（オンライン決済／決済手数料無料）</li>
                  <li>
                    銀行振込（前払い）
                    <div style={{ marginTop: "0.35rem", padding: "0.6rem 0.75rem", background: "var(--bg-paper)", border: "1px solid var(--border-hairline)", fontSize: "12.5px" }}>
                      振込先：{COMPANY.bankTransfer.bankName}（金融機関コード：{COMPANY.bankTransfer.bankCode}）{" "}
                      {COMPANY.bankTransfer.branchName}（支店コード：{COMPANY.bankTransfer.branchCode}）
                      <br />
                      {COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber} ／ 口座名義：{COMPANY.bankTransfer.accountHolderKana}（{COMPANY.bankTransfer.accountHolderFull}）
                    </div>
                  </li>
                  <li>コンビニ支払い（前払い：セブン-イレブン / ローソン / ファミリーマート / ミニストップ / セイコーマート／手数料 ¥220 税込）</li>
                </ol>
              </td>
            </tr>
            <tr>
              <th>お支払い時期・期限</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li><strong>クレジットカード / PayPay：</strong>ご注文確定時に即時決済処理が行われます。口座引き落とし日は各カード会社・決済事業者の規定に準じます。</li>
                  <li><strong>銀行振込 / コンビニ支払い（前払い）：</strong>ご注文確定日を含め7日以内にお支払いください。期限までにご入金が確認できない場合、ご注文は自動的にキャンセルとなります。</li>
                </ul>
              </td>
            </tr>
            <tr>
              <th>商品の引渡時期・配送方法</th>
              <td>
                ヤマト運輸「宅急便」にて全国へお届けいたします。クレジットカード・PayPay決済は平日14:00までのご注文完了分を当日出荷、14:00以降および土日祝日のご注文は翌営業日に出荷いたします。銀行振込・コンビニ支払いは、ご入金確認後1〜2営業日以内に出荷いたします。通常、出荷日より1〜4日でお届けいたします（天候・交通事情・離島を除く）。万一欠品や輸送障害により遅延が生じる場合は、速やかにご登録メールアドレスへご連絡いたします。
              </td>
            </tr>
            <tr>
              <th>販売数量の制限</th>
              <td>
                1回のご注文につき1商品あたり1〜5個までの購入上限を設けております。営利・転売目的と判断される大量購入（同一世帯・同一住所への短期間での反復注文等）については、当社判断によりご注文をお断りまたはキャンセルさせていただく場合があります。法人・教育機関等での6点以上の調達は法人窓口（<span className="mono">{COMPANY.contact.corporatePhone}</span>）にて承ります。
              </td>
            </tr>
            <tr>
              <th>申込みの撤回・キャンセル・返品・交換および契約不適合について</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li>
                    <strong>発送前キャンセル：</strong>出荷手配前（決済完了後、当日平日13:30まで）に限り、お電話またはお問い合わせフォームより無償キャンセルを承ります。出荷手配完了後のキャンセルはお受けできません。
                  </li>
                  <li>
                    <strong>初期不良・輸送破損・誤配送（契約不適合）：</strong>商品到着後14日以内にサポート窓口までご連絡ください。返送料・再送料ともに当社全額負担にて、速やかに新品交換またはお支払い済代金の全額返金を行います。
                  </li>
                  <li>
                    <strong>お客様都合による返品・交換：</strong>商品到着後30日以内で、未開封・未使用かつ外箱および付属品がすべて揃っている場合に限り承ります（乾電池・スポンジ・爪楊枝・割り箸等の衛生消耗品、開封済み記録メディア、直接肌に触れるブラシ・タオル類を除く）。往復送料および返金時の振込手数料はお客様ご負担となります。
                  </li>
                  <li>
                    <strong>1年間国内店舗保証：</strong>電気機器・オーディオ・電源・PC周辺機器（消耗品・雑貨・記録メディアを除く）には、お買い上げ日より1年間の国内店舗保証を付帯しています。
                  </li>
                </ul>
              </td>
            </tr>
            <tr>
              <th>クーリング・オフに関する記載</th>
              <td>
                通信販売には特定商取引法上の法定クーリング・オフ制度の適用はありません。ただし当社では、安心してご検討いただけるよう上記の独自「30日間未使用品返品対応」を設けております。
              </td>
            </tr>
            <tr>
              <th>法令適合表示（PSE / 技適 / 食品衛生法）</th>
              <td>
                当店取扱いのAC充電器・モバイルバッテリー・電気ケトル・充電式家電等は電気用品安全法（PSE）の技術基準適合確認を完了しております（輸入事業届出事業者：{COMPANY.legalName}／関東経済産業局）。無線機器は電波法に基づく技術基準適合証明（技適マーク）取得済みの国内流通品を取り扱っています。食器・調理器具・食品接触用品は食品衛生法の基準適合を確認しています。
              </td>
            </tr>
            <tr>
              <th>推奨動作環境</th>
              <td>
                Google Chrome / Safari / Microsoft Edge / Mozilla Firefox の各最新バージョン。JavaScriptおよびCookieを有効にしてご利用ください。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

function TermsContent() {
  return (
    <>
      <div className="eyebrow">TERMS OF SERVICE</div>
      <h1>ご利用規約</h1>
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：2026年12月20日</div>

      <p>
        本ご利用規約（以下「本規約」といいます）は、{COMPANY.legalName}（以下「当社」といいます）が運営する公式オンラインストア「Mono FIELD」（以下「本サービス」といいます）の提供条件および利用者と当社との間の権利義務関係を定めるものです。本サービスをご利用になるお客様（以下「利用者」といいます）は、本規約の内容をご確認のうえご利用ください。
      </p>

      <h2>第1条（適用範囲）</h2>
      <p>
        本規約は、利用者と当社との間の本サービスの利用に関わる一切の関係に適用されます。当社が本サービス上に掲載する「特定商取引法に基づく表記」「プライバシーポリシー」「返品・交換・1年間店舗保証ポリシー」「ご利用ガイド」その他の個別規定は、本規約の一部を構成するものとします。
      </p>

      <h2>第2条（利用資格およびGoogleアカウント連携）</h2>
      <ol>
        <li>利用者は、アカウント登録またはログインを行わずにゲストとして商品を購入することができます。</li>
        <li>Googleアカウントを用いて本サービスへログインする場合、利用者はご本人が正当に管理するアカウントを使用するものとし、ログイン状態の管理および共有端末利用後のログアウトについて適切に管理するものとします。</li>
        <li>未成年者が本サービスにおいて商品を購入する場合は、親権者その他の法定代理人の同意を得たうえで行うものとします。</li>
      </ol>

      <h2>第3条（売買契約の成立時期および所有権・危険負担の移転）</h2>
      <ol>
        <li>利用者が本サービス所定の手続により商品の購入を申し込み、当社が注文受付完了画面を表示し注文番号を発行した時点で、利用者と当社との間に当該商品の売買契約が成立するものとします。</li>
        <li>前項にかかわらず、銀行振込またはコンビニ支払い（前払い）をご選択いただいた場合において、注文確定日を含め7日以内に所定の入金が確認できないときは、当社は催告なく売買契約を解除できるものとします。</li>
        <li>商品の所有権および危険負担は、配送業者が利用者の指定したお届け先に商品を引き渡した時点をもって、当社から利用者へ移転するものとします。</li>
      </ol>

      <h2>第4条（販売価格・購入数量制限および誠実表示）</h2>
      <ol>
        <li>商品価格は消費税（10%）を含めた総額表示とします。仕入価格や物流費の変動等により事前予告なく価格または配送料を改定することがありますが、改定前に成立した売買契約には影響しません。</li>
        <li>1回のご注文における購入数量は1商品につき1〜5個までとします。法人・教育機関等での6点以上のご購入は別途法人窓口にて承ります。</li>
        <li>システム障害または明白な入力誤り等により、社会通念上著しく不相当な誤価格が表示された場合、当社は民法の錯誤に関する規定に基づき注文を取り消すことができるものとし、その場合は速やかに利用者へ通知のうえ受領済代金を全額返金いたします。</li>
      </ol>

      <h2>第5条（お支払い方法およびGoogleログイン時の入力情報自動保存）</h2>
      <ol>
        <li>利用者は、クレジットカード決済、PayPay、銀行振込（三菱UFJ銀行・前払い）またはコンビニ支払い（前払い）のうち、本サービスが指定する方法により商品代金、配送料および所定の手数料を支払うものとします。</li>
        <li>Googleアカウントでログインした状態でご購入された場合、次回以降の購入手続における再入力を省く目的で、入力されたお届け先情報および決済情報（クレジットカード情報等を含む）が認証済みご本人専用領域として当社サーバーへ自動保存されます。</li>
        <li>利用者は、マイページの「保存済み住所・決済情報」画面からいつでも保存内容を確認、変更または完全に削除することができます。</li>
      </ol>

      <h2>第6条（ポイントおよびクーポンの取扱い）</h2>
      <ol>
        <li>商品代金（税込・クーポン割引後、送料・手数料除く）50円につき1ポイントのMono FIELDポイントを付与します。Googleアカウントでログインして購入された場合、ポイントは当該アカウントへ自動加算されます。</li>
        <li>当社が発行するクーポン（初回注文1回限り150円OFFクーポン「FIRST150」、商品小計6,000円以上対象の1,000円OFFクーポン「MF1000」、ニュースレター登録特典3%OFFクーポン「MEMBER3」等）は、所定の条件を満たす場合のみ利用可能であり、1注文につき1種まで適用できます（他クーポン併用・現金化・注文確定後の事後適用不可）。</li>
      </ol>

      <h2>第7条（配送・引渡しおよび発送前キャンセル）</h2>
      <ol>
        <li>配送地域は日本国内に限ります。お届け日時の指定がある場合でも、天候・交通事情・災害・繁忙期等によりやむを得ず遅延が生じる場合があります。</li>
        <li>出荷手配前（決済完了後、当日平日13:30まで）であれば、サポート窓口へのご連絡により無償でキャンセルを承ります。出荷手配完了後のキャンセルはお受けできません。</li>
        <li>長期不在または受取拒否等により商品が当社返送窓口へ返戻された場合、再発送にかかる往復送料は利用者のご負担となります。</li>
      </ol>

      <h2>第8条（契約不適合責任・返品・交換および1年間国内店舗保証）</h2>
      <ol>
        <li>引き渡された商品に種類、品質または数量に関して契約の内容に適合しない点（初期不良・輸送破損・誤配送等）がある場合、利用者は商品到着後14日以内に当社サポート窓口へ通知するものとし、当社は往復送料当社負担にて良品交換または受領済代金の全額返金を行います。</li>
        <li>お客様都合による返品・交換（30日間未使用返品）および電気機器・オーディオ・PC周辺機器の1年間国内店舗保証の詳細条件は、別途定める「返品・交換・1年間店舗保証ポリシー」によります。</li>
      </ol>

      <h2>第9条（購入者レビューの投稿および掲載方針）</h2>
      <ol>
        <li>利用者は、実際に使用した感想や評価を誠実に投稿するものとします。当社は評価の高低を理由にレビューを恣意的に削除・改変いたしません。</li>
        <li>ただし、法令違反、第三者の個人情報・誹謗中傷、虚偽の宣伝・スパム、公序良俗に反する投稿については、事前の通知なく非公開または削除することがあります。</li>
      </ol>

      <h2>第10条（禁止事項および営利転売の禁止）</h2>
      <p>利用者は、本サービスの利用にあたり、以下の行為をしてはなりません。</p>
      <ul>
        <li>法令または公序良俗に違反する行為、犯罪行為に関連する行為（GPSトラッカー等の違法な位置追跡利用を含みます）</li>
        <li>虚偽の氏名・住所・連絡先を用いて注文、問い合わせまたはレビュー投稿を行う行為</li>
        <li>不正な決済手段の利用、または他者名義のクレジットカード・アカウントを無断使用する行為</li>
        <li>営利・転売を目的とした購入、または自動購入ツール（ボット等）を用いて在庫を占有する行為</li>
        <li>本サービスのサーバー・ネットワーク機能に過度な負荷をかける行為、不正アクセス・リバースエンジニアリング行為</li>
        <li>当社、取扱ブランドまたは第三者の知的財産権、プライバシー、名誉その他の権利を侵害する行為</li>
      </ul>

      <h2>第11条（知的財産権）</h2>
      <p>
        本サービスに掲載される商品写真、説明文章、仕様図表、ロゴマークおよびプログラム等に関する著作権、商標権その他一切の知的財産権は、当社または各ブランド・正当な権利者に帰属します。私的使用の範囲を超えて無断で複製、転載、改変または商用利用することはできません。
      </p>

      <h2>第12条（不可抗力および損害賠償の範囲）</h2>
      <ol>
        <li>当社は、天災地変、輸送機関の事故、通信回線の障害その他当社の責めに帰すことのできない事由により生じた配送遅延または利用不能について責任を負いません。</li>
        <li>記録メディア（SDカード、microSDカード、BD-R等）および電子機器の使用に際して生じた保存データの消失・破損について、当社はデータ復旧の責を負わないものとします。重要なデータはお客様ご自身で複数媒体へバックアップのうえご使用ください。</li>
        <li>本サービスの利用に関して当社の債務不履行または不法行為により利用者に損害が生じた場合、当社は、当社に軽過失があるときに限り、現実に生じた直接かつ通常の損害について当該取引において利用者が当社に支払った商品代金相当額を上限として賠償責任を負うものとします。ただし、<strong>当社に故意または重大な過失がある場合、ならびに消費者契約法その他の強行法規により免責または責任制限が認められない場合は、当該上限は適用されません。</strong></li>
      </ol>

      <h2>第13条（反社会的勢力の排除）</h2>
      <p>
        利用者は、自らが暴力団、暴力団員、暴力団関係企業、総会屋その他これらに準ずる反社会的勢力に該当しないこと、および将来にわたっても該当しないことを表明し保証するものとします。違反が判明した場合、当社は何らの催告なく売買契約の解除および利用停止を行うことができます。
      </p>

      <h2>第14条（本規約の変更・準拠法および専属的合意管轄）</h2>
      <ol>
        <li>当社は、民法第548条の4の定めに従い、利用者の一般の利益に適合する場合、または契約目的に反せず変更の必要性および内容の相当性が認められる場合には、本規約を変更できるものとします。変更後の規約および効力発生時期は、本サービス上での掲示その他適切な方法により事前に周知いたします。</li>
        <li>本規約の解釈および適用にあたっては日本法を準拠法とします。本サービスに関して当社と利用者との間で紛争が生じた場合には、訴額に応じ東京地方裁判所または東京簡易裁判所を第一審の専属的合意管轄裁判所とします。</li>
      </ol>
    </>
  );
}

function PrivacyContent({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <>
      <div className="eyebrow">PRIVACY POLICY</div>
      <h1>プライバシーポリシー（個人情報保護方針）</h1>
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：2026年12月20日</div>

      <p>
        {COMPANY.legalName}（住所：{COMPANY.hq.postal} {COMPANY.hq.address}、代表者：{COMPANY.ceo}。以下「当社」といいます）は、個人情報の保護に関する法律（個人情報保護法）および関係法令・ガイドラインを遵守し、お客様の個人情報を適切かつ透明性をもって取り扱うため、以下の通りプライバシーポリシーを定めます。
      </p>

      <h2>1. 取得する個人情報</h2>
      <ul>
        <li><strong>ご注文・配送に関する情報：</strong>氏名、フリガナ、郵便番号、都道府県・住所、電話番号、メールアドレス、お届け希望日時、ギフト指定、購入履歴</li>
        <li><strong>Googleアカウント連携情報（ログイン利用者のみ）：</strong>Google識別子（UID）、メールアドレス、表示名、プロフィール画像URL、閲覧履歴、欲しいものリスト、保有ポイント残高</li>
        <li><strong>自動保存される配送先・決済情報（Googleログイン利用者のみ）：</strong>次回購入時の入力省略機能のために保存されるお届け先情報、お支払い方法、およびクレジットカード入力情報（カード番号・名義人・有効期限・セキュリティコード・支払区分）、PayPay連絡先、コンビニ選択情報</li>
        <li><strong>決済記録・照合情報：</strong>注文に紐づく決済種別、マスク化されたカード下4桁・決済承認コード、銀行振込確認情報、コンビニ払込番号</li>
        <li><strong>お問い合わせ・保証対応に関する情報：</strong>ご相談内容、注文番号、製品型番、ご連絡先</li>
        <li><strong>アクセス・利用情報：</strong>Cookie情報、端末情報、アクセスログ（IPアドレス、ブラウザ種別、閲覧日時）</li>
      </ul>

      <h2>2. クレジットカード情報および配送先情報の保存に関する明確な区分</h2>
      <p>
        当社では、お客様の利便性と透明性を両立するため、ログイン状態に応じて以下の通り明確に区分して取り扱います。
      </p>
      <ul>
        <li>
          <strong>Googleアカウントでログインしてご利用いただく場合（自動保存機能）：</strong>
          ご購入時に入力いただいたお届け先情報および決済情報（クレジットカード情報を含みます）は、次回以降のご注文における再入力を不要とするため、TLS 1.3で暗号化された通信経路を通じて、ご本人のGoogleアカウントに紐づく認証済み専用領域（当社管理のCloudflare D1データベース）に自動保存されます。保存された情報は、{" "}
          <button
            type="button"
            onClick={() => onNavigate("/account")}
            style={{ background: "none", border: "none", padding: 0, textDecoration: "underline", fontWeight: 600 }}
          >
            マイページ（保存済み住所・決済情報）
          </button>{" "}
          からいつでも閲覧・変更・完全削除いただけます。
        </li>
        <li>
          <strong>ログインせずにご購入いただく場合（ゲスト購入）：</strong>
          ゲスト購入時に入力されたクレジットカード番号およびセキュリティコードは、決済承認処理のみに一時利用され、当社データベースおよびログには生のカード番号・セキュリティコードを一切保存いたしません。注文履歴および領収書には照合用のマスク済み下4桁および承認番号のみを保持します。
        </li>
      </ul>

      <h2>3. 個人情報の利用目的</h2>
      <ol>
        <li>ご注文商品の受注処理、決済確認、梱包・出荷および配送業務の遂行</li>
        <li>適格請求書（インボイス）・領収書の発行および会計・税務処理</li>
        <li>Googleアカウント連携マイページにおける閲覧履歴・購入履歴・欲しいものリスト・ポイント残高・保存済み住所/決済情報の提供および自動入力機能の提供</li>
        <li>お問い合わせへの回答、発送前キャンセル、返品・交換対応および1年間国内店舗保証の提供</li>
        <li>不正注文・不正アクセス・なりすまし・転売目的の大量購入防止およびセキュリティ維持</li>
        <li>ニュースレター登録者に対する新着商品・再入荷・会員特典（3%OFFクーポン等）のご案内（配信停止はいつでも可能）</li>
      </ol>

      <h2>4. 第三者提供および業務委託</h2>
      <p>
        当社は、法令に基づく場合または人の生命・身体・財産の保護に必要がある場合を除き、お客様の事前同意なく個人データを第三者へ提供いたしません。なお、商品保管・梱包・配送（提携3PL物流事業者およびヤマト運輸株式会社等）、決済処理、認証処理およびクラウドインフラ運用のため、利用目的の達成に必要な範囲内で個人データの取扱いを外部委託する場合があります。委託先に対しては、秘密保持契約の締結および適切な安全管理措置の監督を行います。
      </p>

      <h2>5. 外国にあるクラウド基盤の利用に関する情報提供</h2>
      <p>
        本サービスの高速配信・可用性確保およびGoogleアカウント認証のため、以下の外国（米国）に所在するクラウドサービス事業者の基盤を利用しています。両社はSOC 2 Type II、ISO/IEC 27001等の国際セキュリティ認証を取得しており、個人情報保護委員会が公表する米国（連邦法およびカリフォルニア州法）の制度情報に基づき、個人情報保護法第28条に準じた適切な安全管理措置が講じられています。
      </p>
      <ul>
        <li><strong>Cloudflare, Inc.（米国）：</strong>エッジ配信ネットワーク、サーバーレス実行環境、およびD1データベース基盤（アジア太平洋リージョン運用）</li>
        <li><strong>Google LLC（米国）：</strong>Firebase Authentication による Google アカウント認証基盤</li>
      </ul>

      <h2>6. 安全管理措置</h2>
      <ul>
        <li><strong>組織的安全管理措置：</strong>{COMPANY.privacyOfficer}を設置し、アクセス権限管理、定期棚卸しおよびインシデント対応手順を整備しています。</li>
        <li><strong>人的安全管理措置：</strong>全従業員（18名）および業務委託先に対し、秘密保持誓約および年次情報セキュリティ研修を実施しています。</li>
        <li><strong>物理的安全管理措置：</strong>本社オフィスにおける入退室管理、端末の暗号化・施錠保管、および紙媒体書類の溶解・裁断廃棄を徹底しています。</li>
        <li><strong>技術的安全管理措置：</strong>全ページ常時HTTPS（TLS 1.3）暗号化、署名済みIDトークン検証、HttpOnly・SameSite属性付きセッションCookie制御、最小権限データベースアクセス制御を適用しています。</li>
      </ul>

      <h2>7. Cookie等の利用について</h2>
      <p>
        本サービスでは、ショッピングカートの中身保持、ログインセッション維持、および利便性向上のためCookieおよびローカルストレージを使用しています。必須Cookie以外の設定は、画面最下部の「Cookie設定の管理」からいつでも変更いただけます。
      </p>

      <h2>8. 保有個人データの開示・訂正・削除・利用停止等の請求手続</h2>
      <p>
        お客様ご本人または正当な代理人から、当社が保有する個人データの利用目的の通知、開示（第三者提供記録の開示を含みます）、内容の訂正・追加・削除、利用停止・消去をご請求いただいた場合、ご本人確認のうえ法令に基づき原則10営業日以内に速やかに対応いたします（開示請求手数料は原則無料です）。なお、Googleアカウントに保存された住所・決済情報および閲覧履歴は、マイページからお客様ご自身で即時に削除いただけます。
      </p>

      <h2>9. 個人情報に関するお問い合わせ・苦情相談窓口</h2>
      <div className="bank-info-box">
        <dl>
          <dt>事業者・窓口</dt>
          <dd>{COMPANY.legalName} 個人情報相談窓口</dd>
          <dt>管理責任者</dt>
          <dd>{COMPANY.privacyOfficer}</dd>
          <dt>所在地</dt>
          <dd>{COMPANY.hq.postal} {COMPANY.hq.address}</dd>
          <dt>メールアドレス</dt>
          <dd className="mono">{COMPANY.contact.privacyEmail}</dd>
          <dt>電話番号</dt>
          <dd className="mono">{COMPANY.contact.supportPhone}（{COMPANY.contact.supportHours}）</dd>
        </dl>
      </div>
    </>
  );
}

function ReturnsContent() {
  return (
    <>
      <div className="eyebrow">RETURNS, CANCELLATIONS &amp; 1-YEAR WARRANTY</div>
      <h1>返品・交換・キャンセル・1年間店舗保証ポリシー</h1>
      <div className="legal-updated">最終改定日：2026年12月20日</div>

      <p>
        Mono FIELDでは、お客様に安心してお買い物いただけるよう、発送前キャンセル、初期不良・破損時の当社全額負担対応、30日間未使用品返品、および電気機器・オーディオ・PC周辺機器の1年間国内店舗保証を明確に規定しています。
      </p>

      <div className="table-wrapper" tabIndex={0} role="region" aria-label="返品・交換・保証条件の早見表" style={{ marginBottom: "1.5rem" }}>
        <table className="data-table responsive-stack">
          <caption>キャンセル・返品・交換・保証の対応一覧</caption>
          <thead>
            <tr>
              <th>区分</th>
              <th>受付期限</th>
              <th>送料負担</th>
              <th>対応内容</th>
              <th>適用条件</th>
            </tr>
          </thead>
          <tbody>
            {COMPANY.returnComparisonTable.map((row) => (
              <tr key={row.caseType}>
                <th>{row.caseType}</th>
                <td data-label="受付期限">{row.deadline}</td>
                <td data-label="送料負担">{row.shippingCost}</td>
                <td data-label="対応内容">{row.handling}</td>
                <td data-label="適用条件">{row.condition}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>1. 初期不良・輸送破損・誤配送への対応（到着後14日以内）</h2>
      <p>
        検品・梱包には万全を期しておりますが、万一お届けした商品に初期不良・動作異常・破損・部品欠品・数量違いがございました場合は、商品到着後14日以内にカスタマーサポート（<span className="mono">{COMPANY.contact.supportPhone}</span> ／ <span className="mono">{COMPANY.contact.supportEmail}</span>）までご連絡ください。返送料・再送料ともに当社全額負担（着払い）にて、直ちに新品交換またはお支払い済代金の全額返金を行います。
      </p>

      <h2>2. 30日間 未開封・未使用品の返品・交換（お客様都合）</h2>
      <p>
        商品到着後30日以内で、未開封・未使用かつ化粧箱・緩衝材・付属品・取扱説明書がすべて揃っている場合に限り、お客様都合での返品・交換を承っております。
      </p>
      <ul>
        <li><strong>対象外商品（初期不良を除く）：</strong>衛生消耗品（乾電池、キッチンスポンジ、竹爪楊枝、割り箸）、一度開封された記録メディア（BD-R・SDカード・microSDカード）、および直接肌・髪に触れる製品（ヘアブラシ・タオル類等）の開封済み品。</li>
        <li>お客様都合での返品・交換にかかる往復送料および銀行振込での返金時振込手数料は、お客様ご負担となります。</li>
        <li>返送品の検品完了後、5営業日以内にクレジットカード・PayPay決済の取消処理、またはご指定口座への銀行振込にてご返金いたします。</li>
      </ul>

      <h2>3. 電気機器・オーディオ・PC周辺機器の1年間国内店舗保証</h2>
      <p>
        当店でお買い上げいただいた電気製品・オーディオ機器・電源製品・PC周辺機器・計測器・生活家電には、お買い上げ日より1年間の国内店舗保証を付帯しています。取扱説明書に沿った正常な使用状態において自然故障が生じた場合、当社送料負担にて無償で新品交換または修理対応いたします（ご注文番号が保証登録を兼ねるため、紙の保証書を紛失された場合でも購入履歴から照合可能です）。
      </p>
      <ul>
        <li><strong>主な対象カテゴリー：</strong>オーディオ機器（ヘッドホン・イヤホン・骨伝導イヤホン・DAC・スピーカー・マイク）、電源・充電器・モバイルバッテリー（GaN充電器・3in1充電スタンド・半固体/マグネット/大容量バッテリー）、PC周辺機器・計測器（Raspberry Pi・キーボード・マウス・USBハブ・GPS・温湿度計・CO2モニター）、生活家電（電動エアダスター・センサーゴミ箱・LEDランタン・折りたたみ電気ケトル）。</li>
        <li><strong>保証対象外：</strong>落下・水没・分解改造・非適合電源使用による破損、充電池の経年劣化による容量低下、消耗品・日用雑貨・記録メディア内の保存データ消失。</li>
      </ul>

      <h2>4. 返送・検品受付窓口（事前連絡制）</h2>
      <div className="bank-info-box">
        <dl>
          <dt>送付先名称</dt>
          <dd>{COMPANY.logisticsModel.returnsDeskName}</dd>
          <dt>住所</dt>
          <dd>{COMPANY.logisticsModel.returnsPostal} {COMPANY.logisticsModel.returnsAddress}</dd>
          <dt>事前連絡窓口</dt>
          <dd className="mono">{COMPANY.contact.supportPhone} ／ {COMPANY.contact.supportEmail}</dd>
        </dl>
      </div>
    </>
  );
}

function ShippingContent({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <>
      <div className="eyebrow">SHOPPING, SHIPPING, PAYMENT &amp; BENEFITS GUIDE</div>
      <h1>ご利用ガイド（配送・送料・お支払い・クーポン・ポイント）</h1>
      <div className="legal-updated">最終改定日：2026年12月20日</div>

      <h2>1. ご注文の流れ（ゲスト購入・Googleログイン両対応）</h2>
      <ol>
        <li>商品ページまたは売上ランキングからご希望の商品を選び、仕様・購入数量（1〜5個）を選択して「カートに追加」または「今すぐ購入」を押します。</li>
        <li>アカウント登録なしでそのままご購入いただけます。Googleアカウントでログインしておくと、お届け先住所・決済情報（カード情報等）がサーバー側へ自動保存され、2回目以降は再入力不要でスムーズにご注文いただけます。</li>
        <li>お届け先・配送日時・クーポン適用・お支払い方法をご確認のうえ「注文を確定する」を押すと、ご注文番号および適格簡易請求書（領収書）が即時発行されます。</li>
      </ol>

      <h2>2. 配送業者・送料・お届け目安</h2>
      <p>
        すべてのご注文はヤマト運輸「宅急便」にて全国へお届けいたします。1回のご注文の商品小計が <strong>3,000円（税込）以上の場合、沖縄県・離島を含む全国送料無料</strong>です。
      </p>

      <div className="table-wrapper" tabIndex={0} role="region" aria-label="地域別配送料およびお届け日数一覧" style={{ marginBottom: "1.5rem" }}>
        <table className="data-table responsive-stack">
          <caption>ヤマト運輸 宅急便 配送料・お届け目安</caption>
          <thead>
            <tr>
              <th>お届けエリア</th>
              <th>配送方法</th>
              <th>通常送料（税込）</th>
              <th>送料無料条件</th>
              <th>出荷後のお届け目安</th>
            </tr>
          </thead>
          <tbody>
            {COMPANY.shippingTable.map((row) => (
              <tr key={row.area}>
                <th>{row.area}</th>
                <td data-label="配送方法">{row.carrier}</td>
                <td data-label="通常送料" className="mono">{row.fee}</td>
                <td data-label="送料無料条件">{row.freeOver}</td>
                <td data-label="お届け目安">{row.days}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>3. 当日出荷の締切時間・発送前キャンセル</h2>
      <ul>
        <li><strong>当日出荷締切：</strong>クレジットカード決済・PayPay決済において、<strong>平日（月〜金）14:00</strong>までにご注文が確定した分は当日出荷いたします。14:00以降および土日祝日・年末年始のご注文は翌営業日出荷となります。</li>
        <li><strong>前払い出荷目安：</strong>銀行振込・コンビニ支払いは、ご入金確認後1〜2営業日以内に出荷いたします。</li>
        <li><strong>発送前キャンセル：</strong>出荷手配前（当日平日 <strong>13:30</strong> まで）に限り、サポート窓口へご連絡いただければ無償でキャンセル可能です。</li>
      </ul>

      <h2>4. ご利用いただけるお支払い方法（全4種）</h2>
      <ol>
        <li>
          <strong>クレジットカード決済（手数料無料）：</strong>VISA / Mastercard / JCB / American Express / Diners Club。一括・2回・3回・6回・12回・リボ払いに対応。Googleアカウントでログインしてご購入いただくと次回以降の再入力を省略でき、マイページからいつでも変更・削除できます（非ログインのゲスト購入時はカード番号をサーバーに保持しません）。
        </li>
        <li>
          <strong>PayPayオンライン決済（手数料無料）：</strong>PayPay残高・PayPayクレジットにて即時決済いただけます。
        </li>
        <li>
          <strong>銀行振込（前払い／振込手数料お客様ご負担）：</strong>ご注文確定日を含め7日以内に下記の当社指定口座へお振込みください。
          <div className="bank-info-box" style={{ marginTop: "0.6rem", marginBottom: "0.6rem" }}>
            <dl>
              <dt>金融機関名</dt>
              <dd>{COMPANY.bankTransfer.bankName}（金融機関コード：{COMPANY.bankTransfer.bankCode}）</dd>
              <dt>支店名</dt>
              <dd>{COMPANY.bankTransfer.branchName}（支店コード：{COMPANY.bankTransfer.branchCode}）</dd>
              <dt>口座種別・番号</dt>
              <dd className="mono">{COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber}</dd>
              <dt>口座名義</dt>
              <dd>{COMPANY.bankTransfer.accountHolderKana}（{COMPANY.bankTransfer.accountHolderFull}）</dd>
            </dl>
          </div>
        </li>
        <li>
          <strong>コンビニ支払い（前払い／決済手数料 一律 ¥220 税込）：</strong>セブン-イレブン、ローソン、ファミリーマート、ミニストップ、セイコーマート各店舗にてご注文確定日を含め7日以内にお支払いいただけます。
        </li>
      </ol>

      <h2>5. クーポン・ポイント・在庫表示・適格領収書</h2>
      <div className="table-wrapper" tabIndex={0} role="region" aria-label="クーポン利用条件一覧" style={{ marginBottom: "1.25rem" }}>
        <table className="data-table responsive-stack">
          <caption>ご利用いただけるクーポン一覧（1注文につき1種まで）</caption>
          <thead>
            <tr>
              <th>クーポンコード</th>
              <th>割引内容</th>
              <th>適用条件</th>
              <th>取得・選択方法</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th className="mono">FIRST150</th>
              <td data-label="割引内容">150円 OFF</td>
              <td data-label="適用条件">初回ご注文限定（1回限り）</td>
              <td data-label="取得・選択方法">カート・決済画面の候補からワンクリック選択</td>
            </tr>
            <tr>
              <th className="mono">MF1000</th>
              <td data-label="割引内容">1,000円 OFF</td>
              <td data-label="適用条件">商品小計 税込 6,000円以上</td>
              <td data-label="取得・選択方法">ストア上部バーより取得、またはコード入力</td>
            </tr>
            <tr>
              <th className="mono">MEMBER3</th>
              <td data-label="割引内容">3% OFF</td>
              <td data-label="適用条件">ニュースレター登録特典</td>
              <td data-label="取得・選択方法">ページ最下部フッターより登録で即時発行</td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul>
        <li><strong>ポイント付与：</strong>クーポン割引後の税込商品代金 <strong>50円につき1ポイント</strong>を自動付与します（Googleログイン時はマイページ残高へ自動加算）。</li>
        <li><strong>在庫数表示：</strong>100点以上確保されている定番品は「在庫あり」と表示し、残り在庫が100点を下回った商品は正確な残り点数をリアルタイム表示しています。</li>
        <li>
          <strong>適格請求書（インボイス）・領収書：</strong>適格請求書発行事業者登録番号（<span className="mono">{COMPANY.invoiceNumber}</span>）および10%消費税額を明記した領収書を、注文完了画面・マイページ・{" "}
          <button
            type="button"
            onClick={() => onNavigate("/orders")}
            style={{ background: "none", border: "none", padding: 0, textDecoration: "underline", fontWeight: 600 }}
          >
            ご注文照会ページ
          </button>{" "}
          からいつでも印刷・PDF保存いただけます。
        </li>
      </ul>
    </>
  );
}

function SecurityPolicyContent({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <>
      <div className="eyebrow">INFORMATION SECURITY POLICY</div>
      <h1>情報セキュリティ基本方針</h1>
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：2026年12月25日</div>

      <p>
        {COMPANY.legalName}（以下「当社」といいます）は、公式オンラインストア「Mono FIELD」および関連する注文管理・会員連携サービスにおいてお預かりするお客様の個人情報・取引情報および当社の情報資産をあらゆる脅威から保護するため、以下の情報セキュリティ基本方針を定め、全役職員および業務委託先がこれを遵守いたします。
      </p>

      <h2>1. 情報セキュリティ管理体制</h2>
      <p>
        当社は代表取締役および情報セキュリティ管理責任者（CISO）を中心に情報セキュリティ委員会を設置し、法令・ガイドライン（個人情報保護法、不正アクセス禁止法、割賦販売法・クレジット取引セキュリティ対策協議会ガイドライン等）に基づくリスク評価および年次内部監査を継続的に実施しています。
      </p>

      <h2>2. 通信暗号化・Webアプリケーション防御</h2>
      <div className="table-wrapper" tabIndex={0} role="region" aria-label="技術的安全管理措置一覧">
        <table className="data-table">
          <tbody>
            <tr>
              <th>通信経路の暗号化</th>
              <td>全ページおよびAPIエンドポイントで常時HTTPS（TLS 1.3）および HSTS（HTTP Strict Transport Security）を強制し、盗聴・改ざんを防止しています。</td>
            </tr>
            <tr>
              <th>ブラウザ防御ヘッダー</th>
              <td>Content-Security-Policy（CSP）、X-Content-Type-Options、X-Frame-Options、Referrer-Policy、Permissions-Policy を全レスポンスに付与し、XSSやクリックジャッキングを抑止しています。</td>
            </tr>
            <tr>
              <th>CSRF・セッション保護</th>
              <td>状態変更を伴うリクエストに対して Origin / Sec-Fetch-Site 検証を実施し、認証セッションCookieには HttpOnly・Secure・SameSite 属性を厳格に適用しています。</td>
            </tr>
            <tr>
              <th>不正アクセス・レート制限</th>
              <td>注文確定・レビュー投稿・お問い合わせ・社外掲示板・管理ログイン等のエンドポイントにスライディングウィンドウ方式のレート制限を適用し、総当たり攻撃・自動スパム投稿を遮断しています。</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>3. 決済情報の保護および二重課金防止</h2>
      <ul>
        <li>クレジットカードのセキュリティコード（CVV/CVC）は決済認証時のみ一時処理し、当社データベースへ一切保存いたしません。</li>
        <li>全ての決済リクエストには冪等キー（Idempotency Key）を割り当て、通信再送による二重注文・二重課金を防止するとともに、決済取引台帳（承認・売上計上・取消・返金）を分離記録しています。</li>
        <li>在庫引当はデータベース上で原子的な条件付き更新（在庫数チェック付き引当）により実行し、同時注文による欠品・過剰受注を防止しています。</li>
      </ul>

      <h2>4. 権限管理・監査ログ</h2>
      <ul>
        <li>受注・出荷・在庫・返金・コンプライアンス対応を行う運営管理システムには、ロールベースアクセス制御（RBAC）および有効期限付きセッション管理を導入しています。</li>
        <li>注文ステータス変更、入金確認、出荷番号登録、在庫調整、返金処理、管理ログイン等の重要操作はすべて改ざん不可の操作監査ログに日時・担当者・対象リソースとともに記録・保全しています。</li>
      </ul>

      <h2>5. インシデント対応および脆弱性報告窓口</h2>
      <p>
        万一、情報漏えい・不正アクセス等のセキュリティインシデントが発生または疑われる場合には、直ちに影響範囲の隔離・原因究明・二次被害防止措置を講じ、関係法令に基づき個人情報保護委員会および対象のお客様へ速やかにご報告いたします。
      </p>
      <div className="bank-info-box">
        <strong>情報セキュリティ・脆弱性報告窓口（CSIRT）</strong>
        <div style={{ marginTop: "0.35rem", fontSize: "13px", lineHeight: 1.7 }}>
          <div>担当部署：{COMPANY.legalName} 情報セキュリティ推進室</div>
          <div>連絡先メール：<span className="mono">security@monofield.jp</span></div>
          <div>受付時間：24時間メール受付（重大インシデントは緊急対応チームが即時確認）</div>
        </div>
      </div>

      <p style={{ marginTop: "1rem" }}>
        個人情報の取扱い・開示請求については{" "}
        <button
          type="button"
          onClick={() => onNavigate("/legal/privacy")}
          style={{ background: "none", border: "none", padding: 0, textDecoration: "underline", fontWeight: 600 }}
        >
          プライバシーポリシー
        </button>{" "}
        をあわせてご確認ください。
      </p>
    </>
  );
}

