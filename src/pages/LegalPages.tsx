import { COMPANY } from "../data/companyAndLegal";

export type LegalSlug = "tokushoho" | "terms" | "privacy" | "returns" | "shipping";

interface LegalPagesProps {
  slug: LegalSlug;
  onNavigate: (path: string) => void;
}

const LEGAL_NAV: Array<{ slug: LegalSlug; path: string; label: string }> = [
  { slug: "tokushoho", path: "/legal/tokushoho", label: "特定商取引法に基づく表記" },
  { slug: "terms", path: "/legal/terms", label: "ご利用規約" },
  { slug: "privacy", path: "/legal/privacy", label: "プライバシーポリシー" },
  { slug: "returns", path: "/legal/returns", label: "返品・交換・1年間店舗保証" },
  { slug: "shipping", path: "/legal/shipping", label: "配送・送料・お支払いガイド" },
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
          <h2>LEGAL &amp; POLICIES</h2>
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
              onClick={() => onNavigate("/company")}
              style={{ marginTop: "0.5rem", borderTop: "1px solid var(--border-hairline)", paddingTop: "0.75rem" }}
            >
              会社概要・拠点一覧 →
            </button>
          </div>
        </aside>

        <article className="legal-article">
          {slug === "tokushoho" && <TokushohoContent />}
          {slug === "terms" && <TermsContent />}
          {slug === "privacy" && <PrivacyContent />}
          {slug === "returns" && <ReturnsContent />}
          {slug === "shipping" && <ShippingContent />}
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
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：2026年12月1日</div>

      <p>
        特定商取引に関する法律（第11条・通信販売についての広告）に基づき、オンラインストア「Mono FIELD」における取引条件を以下の通り表記いたします。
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
              <th>本社所在地</th>
              <td>
                {COMPANY.hq.postal} {COMPANY.hq.address}
                <div style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
                  ※商品の返送・初期不良交換品の送付先は下記「千葉湾岸フルフィルメント＆検品センター」となります。
                </div>
              </td>
            </tr>
            <tr>
              <th>物流・検品・返品受付拠点</th>
              <td>
                {COMPANY.fulfillment.name}
                <br />
                {COMPANY.fulfillment.postal} {COMPANY.fulfillment.address}
              </td>
            </tr>
            <tr>
              <th>電話番号（お問い合わせ専用）</th>
              <td>
                <strong className="mono">{COMPANY.contact.supportPhone}</strong>
                <br />
                受付時間：{COMPANY.contact.supportHours}
                <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                  ※セキュリティ保護のため、お電話での新規ご注文および決済情報の聞き取りは承っておりません。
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
                各商品詳細ページに消費税（10%）を含めた総額表示にて記載しております。常時値引き販売は実施しておりません（所定条件を満たすクーポンのみ適用可能）。
              </td>
            </tr>
            <tr>
              <th>商品代金以外の必要料金</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li>
                    <strong>配送料：</strong>全国一律 660円（税込）、沖縄県および一部離島 1,320円（税込）。1回のご注文の商品小計が 3,000円（税込）以上の場合、全国送料無料。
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
                  <li>クレジットカード決済（VISA / Mastercard / JCB / American Express / Diners Club：一括・分割・リボ対応）</li>
                  <li>PayPay（オンライン決済）</li>
                  <li>
                    銀行振込（前払い）
                    <div style={{ marginTop: "0.35rem", padding: "0.6rem 0.75rem", background: "var(--bg-paper)", border: "1px solid var(--border-hairline)", fontSize: "12.5px" }}>
                      振込先：{COMPANY.bankTransfer.bankName}（コード：{COMPANY.bankTransfer.bankCode}）{" "}
                      {COMPANY.bankTransfer.branchName}（店番：{COMPANY.bankTransfer.branchCode}）
                      <br />
                      {COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber} ／ 口座名義：{COMPANY.bankTransfer.accountHolderKana}（{COMPANY.bankTransfer.accountHolderFull}）
                    </div>
                  </li>
                  <li>コンビニ支払い（前払い：セブン-イレブン / ローソン / ファミリーマート / ミニストップ / セイコーマート）</li>
                </ol>
              </td>
            </tr>
            <tr>
              <th>お支払い時期・期限</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li><strong>クレジットカード / PayPay：</strong>ご注文確定時に即時決済処理が行われます。引き落とし日は各カード会社・決済事業者の規定に準じます。</li>
                  <li><strong>銀行振込 / コンビニ支払い（前払い）：</strong>ご注文確定日を含め7日以内にお支払いください。期限までにご入金が確認できない場合、ご注文は自動的にキャンセルとなります。</li>
                </ul>
              </td>
            </tr>
            <tr>
              <th>商品の引渡時期</th>
              <td>
                クレジットカード・PayPay決済は、平日14:00までのご注文完了分を当日出荷、14:00以降および土日祝日のご注文は翌営業日に出荷いたします。銀行振込・コンビニ支払いは、ご入金確認後1〜2営業日以内に千葉湾岸フルフィルメント＆検品センターよりヤマト運輸宅急便にて出荷いたします。通常、出荷日より1〜4日でお届けいたします（天候・交通事情・離島を除く）。
              </td>
            </tr>
            <tr>
              <th>販売数量の制限</th>
              <td>
                1回のご注文につき1商品あたり1〜5個までの購入上限を設けております。転売・営利目的での大量購入と判断されるご注文（同一世帯・同一住所への短期間での複数回注文等）については、当社判断によりご注文をお断りまたはキャンセルさせていただく場合があります。
              </td>
            </tr>
            <tr>
              <th>返品・交換・キャンセルおよび契約不適合（不良品）について</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li>
                    <strong>発送前のキャンセル：</strong>出荷手配前（決済完了後、当日13:30まで）に限り、お電話またはお問い合わせフォームよりキャンセルを承ります。出荷手配後のキャンセルはお受けできません。
                  </li>
                  <li>
                    <strong>お客様都合による返品・交換：</strong>商品到着後30日以内で、未開封・未使用かつ外箱および付属品がすべて揃っている場合に限り承ります（乾電池・スポンジ・爪楊枝・割り箸等の衛生消耗品および開封済み記録メディア・SDカード類を除く）。返送料および返金時の振込手数料はお客様ご負担となります。
                  </li>
                  <li>
                    <strong>初期不良・誤配送・輸送破損（契約不適合）：</strong>商品到着後14日以内にサポート窓口までご連絡ください。返送料・再送料ともに当社負担にて、速やかに良品交換またはお支払い済代金の全額返金を行います。
                  </li>
                </ul>
              </td>
            </tr>
            <tr>
              <th>クーリング・オフに関する記載</th>
              <td>
                通信販売には、特定商取引法上の法定クーリング・オフ制度は適用されません。ただし当社では、安心してご検討いただけるよう上記の独自「30日間未使用品返品対応」を設けております。
              </td>
            </tr>
            <tr>
              <th>電気用品安全法（PSE）・電波法（技適）表示</th>
              <td>
                当店取扱いのモバイルバッテリー・AC充電器等の特定電気用品および特定電気用品以外の電気用品は、電気用品安全法（PSE）の技術基準適合確認を完了しております。またBluetoothオーディオ・GPSトラッカー・Raspberry Pi・無線キーボード等の特定無線設備は、電波法に基づく技術基準適合証明（技適マーク）取得済みの国内流通品を取り扱っております。届出事業者名：{COMPANY.legalName}。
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
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：2026年12月1日</div>

      <p>
        本ご利用規約（以下「本規約」といいます）は、{COMPANY.legalName}（以下「当社」といいます）が運営する公式オンラインストア「Mono FIELD」（以下「本サービス」といいます）の利用条件を定めるものです。本サービスをご利用になるお客様（以下「利用者」といいます）は、本規約の内容に同意のうえご利用ください。
      </p>

      <h2>第1条（適用範囲）</h2>
      <p>
        本規約は、利用者と当社との間の本サービスの利用に関わる一切の関係に適用されます。当社が本サービス上に掲載する「特定商取引法に基づく表記」「プライバシーポリシー」「返品・交換・1年間店舗保証ポリシー」その他の個別規定は、本規約の一部を構成するものとします。
      </p>

      <h2>第2条（売買契約の成立時期および所有権移転）</h2>
      <ol>
        <li>利用者が本サービス所定の手続により商品の購入を申し込み、当社が注文受付完了画面の表示および注文確認通知を発信した時点で、利用者と当社との間に当該商品の売買契約が成立するものとします。</li>
        <li>前項にかかわらず、銀行振込またはコンビニ支払い（前払い）をご選択いただいた場合において、注文確定日を含め7日以内に所定の入金が確認できないときは、当社は催告なく売買契約を解除できるものとします。</li>
        <li>商品の所有権および危険負担は、配送業者が利用者の指定したお届け先に商品を引き渡した時点をもって、当社から利用者へ移転するものとします。</li>
      </ol>

      <h2>第3条（価格、決済、ポイントおよびクーポン）</h2>
      <ol>
        <li>商品価格は消費税（10%）を含めた総額表示とします。1回のご注文における購入数量は1商品につき1〜5個までとします。当社は、仕入環境の変化等により事前予告なく商品価格または配送料を改定することがありますが、改定前に成立した売買契約には影響しません。</li>
        <li>利用者は、クレジットカード決済、PayPay、銀行振込またはコンビニ支払いのうち、本サービスが指定する方法により商品代金、配送料（税込3,000円未満のご注文時）および所定の手数料を支払うものとします。ログインを行わないゲスト購入も可能です。</li>
        <li>商品代金（税込・クーポン適用後）50円につき1ポイントのMono FIELDポイントを付与します。Googleアカウントでログインしてご購入いただいた場合、ポイントは当該アカウントに自動加算され、閲覧履歴・購入履歴・欲しいものリストとあわせてマイページ上で管理されます。</li>
        <li>当社が発行するクーポン（初回注文1回限り150円割引クーポン、商品小計6,000円以上対象の1,000円割引クーポン、ニュースレター登録特典3%割引クーポン等）は、所定の条件を満たす場合のみ利用可能であり、原則として複数クーポンの併用、現金化、および注文確定後の事後適用はできません。</li>
      </ol>

      <h2>第4条（契約不適合責任および返品・交換）</h2>
      <p>
        引き渡された商品に種類、品質または数量に関して契約の内容に適合しない点（初期不良・輸送破損・誤配送等）がある場合、利用者は商品到着後14日以内に当社サポート窓口へ通知するものとし、当社は当社の送料負担にて良品交換または代金返還により履行の追完を行います。お客様都合による返品・交換の条件は、特定商取引法に基づく表記および返品・保証ポリシーの定めに従います。
      </p>

      <h2>第5条（禁止事項および転売の禁止）</h2>
      <p>利用者は、本サービスの利用にあたり、以下の行為をしてはなりません。</p>
      <ul>
        <li>法令または公序良俗に違反する行為、犯罪行為に関連する行為（GPSトラッカー等の違法な追跡利用を含む）</li>
        <li>虚偽の氏名・住所・連絡先を用いて注文または問い合わせを行う行為</li>
        <li>不正な決済手段の利用、または他者名義のクレジットカード等を無断使用する行為</li>
        <li>営利・転売を目的とした購入、または自動購入ツール（ボット等）を用いて在庫を占有する行為</li>
        <li>本サービスのサーバー・ネットワーク機能に過度な負荷をかける行為、不正アクセス行為</li>
        <li>当社または取扱ブランド・第三者の知的財産権、肖像権、プライバシー、名誉その他の権利を侵害する行為</li>
      </ul>

      <h2>第6条（知的財産権）</h2>
      <p>
        本サービスに掲載される商品写真、説明文章、ロゴマーク、仕様図表およびプログラム等に関する著作権、商標権その他一切の知的財産権は、当社または各ブランド・正当な権利者に帰属します。私的使用の範囲を超えて無断で複製、転載、改変または商用利用することはできません。
      </p>

      <h2>第7条（免責事項および損害賠償の範囲）</h2>
      <ol>
        <li>当社は、天災地変、輸送機関の事故、通信回線の障害その他当社の責めに帰すことのできない事由により生じた配送遅延または利用不能について責任を負いません。</li>
        <li>記録メディア（SDカード、microSDカード、BD-R等）および電子機器の使用に際して生じた保存データの消失・破損について、当社はデータ復旧の責を負わないものとします。重要なデータはお客様ご自身で複数媒体へバックアップのうえご使用ください。</li>
        <li>本サービスの利用に関して当社の債務不履行または不法行為により利用者に損害が生じた場合、当社に故意または重大な過失がある場合を除き、当社が賠償する責任の範囲は、当該損害の直接の原因となった取引において利用者が当社に支払った商品代金相当額を上限とします（消費者契約法その他の強行法規により免責が制限される場合を除きます）。</li>
      </ol>

      <h2>第8条（反社会的勢力の排除）</h2>
      <p>
        利用者は、自らが暴力団、暴力団員、暴力団関係企業、総会屋その他これらに準ずる反社会的勢力に該当しないこと、および将来にわたっても該当しないことを表明し保証するものとします。違反が判明した場合、当社は何らの催告なく取引の解除および利用停止を行うことができます。
      </p>

      <h2>第9条（本規約の変更）</h2>
      <p>
        当社は、民法第548条の4の定めに従い、利用者の一般の利益に適合する場合、または契約目的に反せず変更の必要性および内容の相当性が認められる場合には、本規約を変更できるものとします。変更後の規約および効力発生時期は、本サービス上での掲示その他適切な方法により事前に周知いたします。
      </p>

      <h2>第10条（準拠法および専属的合意管轄）</h2>
      <p>
        本規約の解釈および適用にあたっては日本法を準拠法とします。本サービスに関して当社と利用者との間で紛争が生じた場合には、訴額に応じ東京地方裁判所または東京簡易裁判所を第一審の専属的合意管轄裁判所とします。
      </p>
    </>
  );
}

function PrivacyContent() {
  return (
    <>
      <div className="eyebrow">PRIVACY POLICY</div>
      <h1>プライバシーポリシー（個人情報保護方針）</h1>
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：2026年12月1日</div>

      <p>
        {COMPANY.legalName}（住所：{COMPANY.hq.postal} {COMPANY.hq.address}、代表者：{COMPANY.ceo}。以下「当社」といいます）は、個人情報の保護に関する法律（個人情報保護法）および関係法令・ガイドラインを遵守し、お客様の個人情報を適切に取り扱うため、以下の通りプライバシーポリシーを定めます。
      </p>

      <h2>1. 取得する個人情報</h2>
      <ul>
        <li>ご注文・配送に関する情報：氏名、フリガナ、郵便番号、住所、電話番号、メールアドレス、お届け先情報、購入履歴</li>
        <li>Googleアカウント連携情報（ログイン利用者のみ）：Google識別子、メールアドレス、表示名、プロフィール画像URL、閲覧履歴、欲しいものリスト、保有ポイント残高</li>
        <li>決済に関する情報：選択された決済方法、マスク化されたカード下4桁・決済承認コード、銀行振込確認情報、コンビニ決済照合情報</li>
        <li>お問い合わせ・保証対応に関する情報：ご相談内容、注文番号、製品型番、ご連絡先</li>
        <li>アクセス・利用情報：Cookie情報、端末情報、アクセスログ（IPアドレス、ブラウザ種別、閲覧日時）</li>
      </ul>

      <h2>2. クレジットカード情報の非保持化について</h2>
      <p>
        お客様が入力されたクレジットカード番号およびセキュリティコードは、TLS 1.3により暗号化通信され、決済承認処理のみに一時利用されます。当社データベースおよびログには、生のクレジットカード番号およびセキュリティコードを一切保存（保持）いたしません。注文履歴および領収書には、照合用の下4桁および承認番号のみを保持します。
      </p>

      <h2>3. 個人情報の利用目的</h2>
      <ol>
        <li>ご注文商品の受注処理、決済確認、梱包・出荷および配送業務の遂行</li>
        <li>適格請求書（インボイス）・領収書の発行および会計・税務処理</li>
        <li>Googleアカウント連携マイページにおける閲覧履歴・購入履歴・欲しいものリスト・ポイント残高の提供</li>
        <li>お問い合わせへの回答、返品・交換対応および1年間国内店舗保証の提供</li>
        <li>不正注文・不正アクセス・なりすまし防止およびセキュリティ維持</li>
        <li>ニュースレター登録者に対する新着商品・再入荷・会員特典（3%OFFクーポン等）のご案内（配信停止はいつでも可能）</li>
      </ol>

      <h2>4. 第三者提供および業務委託</h2>
      <p>
        当社は、法令に基づく場合または人の生命・身体・財産の保護に必要な場合を除き、お客様の事前同意なく個人データを第三者へ提供いたしません。なお、商品配送（ヤマト運輸株式会社等）、決済処理、認証処理およびクラウドインフラ運用のため、業務遂行に必要な範囲で個人データの取扱いを外部委託する場合があります。委託先に対しては、秘密保持契約の締結および適切な安全管理措置の監督を行います。
      </p>

      <h2>5. 外国にあるクラウド基盤の利用に関する情報提供</h2>
      <p>
        本サービスの高速配信・可用性確保およびGoogleアカウント認証のため、米国Cloudflare, Inc.（エッジネットワークおよびアジア太平洋リージョンD1データベース）および米国Google LLC（Firebase Authentication / Googleサインイン認証基盤）を利用しています。両社はSOC 2 Type II、ISO/IEC 27001等の国際セキュリティ認証を取得しており、個人情報保護委員会が公表する外国制度情報に基づき適切な安全管理措置が講じられています。
      </p>

      <h2>6. 安全管理措置</h2>
      <ul>
        <li><strong>組織的安全管理措置：</strong>個人情報保護管理者（{COMPANY.privacyOfficer}）を設置し、アクセス権限管理およびインシデント対応手順を整備しています。</li>
        <li><strong>人的安全管理措置：</strong>全従業員および業務委託スタッフに対し、秘密保持誓約および年次情報セキュリティ研修を実施しています。</li>
        <li><strong>物理的安全管理措置：</strong>渋谷本社オフィスおよび千葉湾岸フルフィルメントセンターにおける入退室管理、施錠保管および書類の溶解・裁断廃棄を徹底しています。</li>
        <li><strong>技術的安全管理措置：</strong>全ページ常時HTTPS（TLS 1.3）暗号化、署名済みIDトークン検証、HttpOnlyセッションCookie制御、最小権限のデータベースアクセス制御を適用しています。</li>
      </ul>

      <h2>7. 保有個人データの開示・訂正・利用停止等の請求手続</h2>
      <p>
        お客様ご本人または正当な代理人から、当社が保有する個人データの利用目的の通知、開示（第三者提供記録の開示を含む）、内容の訂正・追加・削除、利用停止・消去をご請求いただいた場合、ご本人確認のうえ法令に基づき速やかに対応いたします。
      </p>

      <h2>8. 個人情報に関するお問い合わせ窓口</h2>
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
      <div className="eyebrow">RETURNS, EXCHANGES &amp; 1-YEAR WARRANTY</div>
      <h1>返品・交換・1年間店舗保証ポリシー</h1>
      <div className="legal-updated">最終改定日：2026年12月1日</div>

      <h2>1. 30日間 未開封・未使用品の返品・交換</h2>
      <p>
        商品到着後30日以内で、未開封・未使用かつ化粧箱・緩衝材・付属品・取扱説明書がすべて揃っている場合に限り、お客様都合での返品・交換を承っております。
      </p>
      <ul>
        <li>衛生消耗品（乾電池、キッチンスポンジ、爪楊枝、割り箸）および一度開封された記録メディア（BD-R・SDカード・microSDカード）や直接肌に触れるヘアブラシ・タオル類は、初期不良を除きお客様都合の返品をお受けいたしかねます。</li>
        <li>お客様都合での返品・交換にかかる往復送料および返金時の振込手数料は、お客様ご負担となります。</li>
        <li>返送品の検品完了後、5営業日以内にクレジットカード決済取消またはご指定口座への銀行振込にてご返金いたします。</li>
      </ul>

      <h2>2. 初期不良・輸送破損・誤配送への対応（到着後14日以内）</h2>
      <p>
        出荷前検品には万全を期しておりますが、万一お届けした商品に初期不良・動作異常・破損・数量違いがございました場合は、商品到着後14日以内にカスタマーサポート（<span className="mono">{COMPANY.contact.supportPhone}</span> ／ {COMPANY.contact.supportEmail}）までご連絡ください。往復送料当社負担にて直ちに良品交換または全額返金いたします。
      </p>

      <h2>3. 電気機器・オーディオ・PC周辺機器の1年間国内店舗保証</h2>
      <p>
        当店でお買い上げいただいた電気製品・オーディオ機器・電源製品・PC周辺機器には、お買い上げ日より1年間の国内店舗保証を付帯しています。取扱説明書に沿った正常な使用範囲での自然故障が生じた場合、無償で良品交換または修理にて対応いたします。
      </p>
      <ul>
        <li><strong>オーディオ対象例：</strong>TBell HX 100A / HT-210A、ADRAC GK8 II、MOMEN MPS-200 / CM-200</li>
        <li><strong>電源・バッテリー対象例：</strong>Phece PB100-SS、PHECE 50W充電器、MIDOT 120W充電器 / 20000mAhモバイルバッテリー、MIZUNO MB-5000</li>
        <li><strong>PC周辺機器・電子機器対象例：</strong>Raspberry Pi 4 8GB、AMIGLES 無線キーボード、CLOKEN 温湿度計、MIZUNO USBハブ / GPSトラッカー</li>
        <li><strong>対象外：</strong>落下・水没・分解改造・非適合電源使用による破損、バッテリーの経年劣化、消耗品・日用雑貨・記録メディアのデータ消失。</li>
      </ul>

      <h2>4. 返送・検品窓口（事前連絡制）</h2>
      <div className="bank-info-box">
        <dl>
          <dt>送付先名称</dt>
          <dd>{COMPANY.fulfillment.name} 返品・交換検品係</dd>
          <dt>住所</dt>
          <dd>{COMPANY.fulfillment.postal} {COMPANY.fulfillment.address}</dd>
          <dt>事前連絡窓口</dt>
          <dd className="mono">{COMPANY.contact.supportPhone} ／ {COMPANY.contact.supportEmail}</dd>
        </dl>
      </div>
    </>
  );
}

function ShippingContent() {
  return (
    <>
      <div className="eyebrow">SHIPPING, PAYMENT &amp; SECURITY GUIDE</div>
      <h1>配送・送料・お支払い方法ガイド</h1>
      <div className="legal-updated">最終改定日：2026年12月1日</div>

      <h2>1. 配送業者・送料・お届け日数</h2>
      <p>
        すべてのご注文は、{COMPANY.fulfillment.name}（千葉県市川市）よりヤマト運輸「宅急便」にて出荷いたします。1回のご注文の商品小計が <strong>3,000円（税込）以上の場合、沖縄県・離島を含む全国送料無料</strong>です。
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

      <h2>2. 当日出荷の締切時間</h2>
      <p>
        クレジットカード決済およびPayPay決済において、<strong>平日（月〜金）14:00</strong>までにご注文が確定した分は当日出荷いたします。14:00以降および土日祝日・年末年始のご注文は翌営業日の出荷となります。銀行振込・コンビニ支払いは、ご入金確認後1〜2営業日以内の出荷となります。
      </p>

      <h2>3. ご利用いただけるお支払い方法（全4種）</h2>
      <ol>
        <li>
          <strong>クレジットカード決済（手数料無料）：</strong>VISA / Mastercard / JCB / American Express / Diners Club。一括・2回・3回・6回・12回・リボ払いに対応。TLS 1.3暗号化・非保持化処理。
        </li>
        <li>
          <strong>PayPayオンライン決済（手数料無料）：</strong>PayPay残高・PayPayクレジットにて即時決済いただけます。
        </li>
        <li>
          <strong>銀行振込（前払い／振込手数料お客様ご負担）：</strong>ご注文確定日より7日以内に下記の当社指定口座へお振込みください。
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
          <strong>コンビニ支払い（前払い／決済手数料 一律 ¥220 税込）：</strong>セブン-イレブン、ローソン、ファミリーマート、ミニストップ、セイコーマート各店舗にてご注文日より7日以内にお支払いいただけます。
        </li>
      </ol>

      <h2>4. 適格請求書（インボイス）・領収書の発行</h2>
      <p>
        当社は適格請求書発行事業者（登録番号：<span className="mono">{COMPANY.invoiceNumber}</span>）です。ご注文完了画面、マイページの購入履歴、および「ご注文照会」ページより、登録番号・消費税額（10%）を明記した適格簡易請求書兼領収書をいつでも印刷・PDF保存いただけます。
      </p>
    </>
  );
}
