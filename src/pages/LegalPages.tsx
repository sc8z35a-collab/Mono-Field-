import { MouseEvent } from "react";
import { COMPANY } from "../data/companyAndLegal";

export type LegalSlug =
  | "tokushoho"
  | "terms"
  | "privacy"
  | "returns"
  | "shipping"
  | "security"
  | "accessibility";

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
  { slug: "accessibility", path: "/legal/accessibility", label: "ウェブアクセシビリティ方針" },
];

export function LegalPages({ slug, onNavigate }: LegalPagesProps) {
  const currentMeta = LEGAL_NAV.find((n) => n.slug === slug) || LEGAL_NAV[0];

  const handleLink = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="container" style={{ paddingBottom: "4rem" }}>
      <nav className="breadcrumb no-print" aria-label="パンくずリスト">
        <a href="/" onClick={(e) => handleLink(e, "/")}>オンラインストア</a>
        <span aria-hidden="true">/</span>
        <span>法務・ご利用ガイド</span>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 600 }}>
          {currentMeta.label}
        </span>
      </nav>

      <div className="legal-layout">
        <aside className="legal-sidebar no-print" aria-label="法務・規約メニュー">
          <h2>LEGAL &amp; USER GUIDE</h2>
          <nav className="legal-nav-list" aria-label="法務ドキュメント一覧">
            {LEGAL_NAV.map((item) => (
              <a
                key={item.slug}
                href={item.path}
                className="legal-nav-btn"
                aria-current={item.slug === slug ? "page" : undefined}
                onClick={(e) => handleLink(e, item.path)}
              >
                {item.label}
              </a>
            ))}
            <a
              href="/compliance/safety"
              className="legal-nav-btn"
              onClick={(e) => handleLink(e, "/compliance/safety")}
              style={{ marginTop: "0.5rem", borderTop: "1px solid var(--border-hairline)", paddingTop: "0.75rem" }}
            >
              製品安全への取り組み →
            </a>
            <a href="/compliance/board" className="legal-nav-btn" onClick={(e) => handleLink(e, "/compliance/board")}>
              社外掲示板（公開ボード） →
            </a>
            <a href="/company" className="legal-nav-btn" onClick={(e) => handleLink(e, "/company")}>
              会社概要・運営体制 →
            </a>
            <a href="/support" className="legal-nav-btn" onClick={(e) => handleLink(e, "/support")}>
              ヘルプセンター・窓口 →
            </a>
          </nav>
        </aside>

        <article className="legal-article">
          {slug === "tokushoho" && <TokushohoContent />}
          {slug === "terms" && <TermsContent />}
          {slug === "privacy" && <PrivacyContent handleLink={handleLink} />}
          {slug === "returns" && <ReturnsContent />}
          {slug === "shipping" && <ShippingContent handleLink={handleLink} />}
          {slug === "security" && <SecurityPolicyContent />}
          {slug === "accessibility" && <AccessibilityContent handleLink={handleLink} />}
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
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：{COMPANY.revisionDate}</div>

      <p>
        特定商取引に関する法律（第11条）および関係法令に基づき、公式オンラインストア「Mono FIELD」における取引条件を以下の通り正確に表示いたします。
      </p>

      <div className="table-wrapper" tabIndex={0} role="region" aria-label="特定商取引法に基づく表記一覧">
        <table className="data-table">
          <tbody>
            <tr>
              <th scope="row">販売事業者名</th>
              <td>{COMPANY.legalName}（英語表記：{COMPANY.englishName}）</td>
            </tr>
            <tr>
              <th scope="row">運営統括責任者</th>
              <td>{COMPANY.ceo}</td>
            </tr>
            <tr>
              <th scope="row">本社所在地（登記本店）</th>
              <td>
                {COMPANY.hq.postal} {COMPANY.hq.address}
                <div style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                  ※オンライン専業のため店頭販売は行っておりません。返品・交換品の返送先は下記「返品・検品受付先」です。
                </div>
              </td>
            </tr>
            <tr>
              <th scope="row">返品・検品受付先</th>
              <td>
                {COMPANY.logisticsModel.returnsDeskName}
                <br />
                {COMPANY.logisticsModel.returnsPostal} {COMPANY.logisticsModel.returnsAddress}
                <div style={{ fontSize: "12px", color: "var(--ink-secondary)" }}>
                  ※ご返送前に必ずご注文照会ページまたはサポート窓口より返品受付番号（RMA）を取得してください。
                </div>
              </td>
            </tr>
            <tr>
              <th scope="row">電話番号・FAX</th>
              <td>
                電話：<a href={`tel:${COMPANY.contact.supportPhone.replace(/-/g, "")}`} className="mono">{COMPANY.contact.supportPhone}</a>（{COMPANY.contact.supportHours}）
                <br />
                FAX：<span className="mono">{COMPANY.contact.supportFax}</span>
                <div style={{ fontSize: "12px", color: "var(--ink-secondary)" }}>
                  ※セキュリティ保護のため、お電話での新規ご注文およびクレジットカード番号のお聞き取りは行っておりません。
                </div>
              </td>
            </tr>
            <tr>
              <th scope="row">メールアドレス・公式URL</th>
              <td className="mono">
                <a href={`mailto:${COMPANY.contact.supportEmail}`}>{COMPANY.contact.supportEmail}</a> ／ {COMPANY.contact.siteUrl}
                <div style={{ fontSize: "12px", color: "var(--ink-secondary)", fontFamily: "inherit", marginTop: "0.25rem" }}>
                  {COMPANY.domainNotice}
                </div>
              </td>
            </tr>
            <tr>
              <th scope="row">適格請求書発行事業者登録番号</th>
              <td className="mono">{COMPANY.invoiceNumber}（法人番号：{COMPANY.corporateNumber}）</td>
            </tr>
            <tr>
              <th scope="row">販売価格</th>
              <td>
                各商品詳細ページに消費税（10%）を含めた総額表示にて記載しております。根拠のない二重価格表示や常時値引きは行いません。
              </td>
            </tr>
            <tr>
              <th scope="row">商品代金以外の必要料金</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li>
                    <strong>配送料：</strong>クーポン・ポイント割引適用後の商品代金合計が <strong>3,000円（税込）以上の場合、沖縄県・離島を含め全国送料無料</strong>です。3,000円（税込）未満の場合、本州・北海道・四国・九州は一律 660円（税込）、沖縄県および離島（郵便番号判定を含む）は 1,320円（税込）です。
                  </li>
                  <li><strong>銀行振込手数料：</strong>ご利用金融機関所定の振込手数料（お客様負担）。</li>
                  <li><strong>コンビニ決済手数料：</strong>一律 220円（税込／上限税込300,000円）。</li>
                  <li><strong>有料ギフト梱包料：</strong>ご希望の場合のみ 550円（税込）。</li>
                </ul>
              </td>
            </tr>
            <tr>
              <th scope="row">お支払い方法</th>
              <td>
                <ol style={{ margin: 0 }}>
                  <li>クレジットカード決済（VISA / Mastercard / JCB / American Express［15桁・4桁CID］ / Diners Club［14桁］：一括・2/3/6/12回・リボ※3回以上およびリボは税込3,000円以上／決済手数料無料）</li>
                  <li>PayPayオンライン決済（決済手数料無料・確定後15分以内決済）</li>
                  <li>
                    銀行振込（前払い）
                    <div style={{ marginTop: "0.35rem", padding: "0.6rem 0.75rem", background: "var(--bg-paper)", border: "1px solid var(--border-hairline)", fontSize: "12.5px" }}>
                      {COMPANY.bankTransfer.bankName}（金融機関コード：{COMPANY.bankTransfer.bankCode}）{" "}
                      {COMPANY.bankTransfer.branchName}（店番：{COMPANY.bankTransfer.branchCode}）
                      <br />
                      {COMPANY.bankTransfer.accountType} {COMPANY.bankTransfer.accountNumber} ／ 名義：{COMPANY.bankTransfer.accountHolderKana}（{COMPANY.bankTransfer.accountHolderFull}）
                    </div>
                  </li>
                  <li>コンビニ支払い（前払い：主要5社／手数料 ¥220 税込／上限 ¥300,000）</li>
                </ol>
              </td>
            </tr>
            <tr>
              <th scope="row">お支払い時期・期限</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li><strong>クレジットカード / PayPay：</strong>ご注文確定時に即時決済処理。PayPayは確定後15分以内に決済手続きを完了してください。</li>
                  <li><strong>銀行振込 / コンビニ支払い：</strong>ご注文日から7日以降の営業日（土日祝・年末年始 12/29〜1/3を除く）を支払期限として確認メールへ明記します。期限超過時は自動キャンセルとなります。</li>
                </ul>
              </td>
            </tr>
            <tr>
              <th scope="row">商品の引渡時期・配送方法</th>
              <td>
                ヤマト運輸「宅急便」（日本国内限定）。クレジットカード・PayPayは<strong>営業日14:00</strong>までの確定分で当日出荷、銀行振込・コンビニ払いは営業日14:00までの入金確認で当日出荷、14:00以降・土日祝・年末年始（12月29日〜1月3日）は翌営業日出荷となります。
              </td>
            </tr>
            <tr>
              <th scope="row">販売数量の制限</th>
              <td>
                1注文につき1商品あたり合算1〜5個まで。法人・教育機関等での6点以上のご調達は法人窓口（<span className="mono">{COMPANY.contact.corporatePhone}</span>）にて承ります。
              </td>
            </tr>
            <tr>
              <th scope="row">キャンセル・返品・交換・1年間店舗保証</th>
              <td>
                <ul style={{ margin: 0 }}>
                  <li><strong>発送前キャンセル：</strong>出荷手配開始前（当日出荷対象は営業日14:00まで／営業時間外・休業日注文は翌営業日14:00まで）に限り、オンライン注文照会またはサポート窓口にて無償キャンセル可能。</li>
                  <li><strong>初期不良・輸送破損・誤配送：</strong>商品到着日を含む14日以内のご連絡により、当社着払い負担にて新品交換または全額返金。</li>
                  <li><strong>お客様都合の返品・交換：</strong>商品到着日を含む30日以内・未開封未使用・付属品完備品のみ（お客様元払い・初回送料および決済/ギフト手数料は返金対象外／衛生消耗品・開封済記録メディア・肌接触品を除く）。</li>
                  <li><strong>1年間国内店舗保証：</strong>電気機器・オーディオ・電源・PC周辺機器・計測機器について、商品到着日を起算日として1年間の自然故障を無償交換・修理対応（交換品は初回保証残存期間または交換日から90日の長い方を適用）。</li>
                </ul>
              </td>
            </tr>
            <tr>
              <th scope="row">クーリング・オフについて</th>
              <td>
                通信販売には特定商取引法上の法定クーリング・オフ制度の適用はありません。上記の独自「30日間未開封返品対応」をご利用ください。
              </td>
            </tr>
            <tr>
              <th scope="row">法令適合表示（PSE / 技適 / 食品衛生法）</th>
              <td>
                AC充電器・モバイルバッテリー・電気ケトル等は電気用品安全法（PSE）適合品（輸入事業届出：{COMPANY.legalName}／関東経済産業局）、無線機器は技適取得済品、食品接触用品は食品衛生法適合確認済品です。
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
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：{COMPANY.revisionDate}</div>

      <nav className="legal-toc" aria-label="ご利用規約 目次">
        <strong>目次：</strong>
        <a href="#sec-t1">第1条 適用</a>
        <a href="#sec-t3">第3条 契約成立</a>
        <a href="#sec-t4">第4条 価格・誤表示</a>
        <a href="#sec-t5">第5条 決済・任意保存</a>
        <a href="#sec-t6">第6条 ポイント・クーポン</a>
        <a href="#sec-t7">第7条 配送・キャンセル</a>
        <a href="#sec-t8">第8条 返品・1年保証</a>
        <a href="#sec-t12">第12条 責任範囲</a>
      </nav>

      <p>
        本ご利用規約（以下「本規約」）は、{COMPANY.legalName}（以下「当社」）が運営する公式オンラインストア「Mono FIELD」（以下「本サービス」）の利用条件を定めるものです。
      </p>

      <h2 id="sec-t1">第1条（適用範囲）</h2>
      <p>
        本規約は、利用者と当社との間の本サービスの利用に関わる一切の関係に適用されます。「特定商取引法に基づく表記」「プライバシーポリシー」「返品・交換・1年間店舗保証ポリシー」「ご利用ガイド」は本規約の一部を構成します。
      </p>

      <h2 id="sec-t2">第2条（ゲスト購入およびGoogleアカウント連携）</h2>
      <ol>
        <li>利用者はアカウント登録・ログインなしでゲストとして商品を購入できます。</li>
        <li>Googleアカウントでログインする場合、本人が正当に管理するアカウントを用い、共有端末利用時はログアウトを徹底してください。</li>
        <li>未成年者による購入には親権者等の法定代理人の同意が必要です。</li>
      </ol>

      <h2 id="sec-t3">第3条（売買契約の成立および所有権・危険負担）</h2>
      <ol>
        <li>利用者が注文手続を完了し、当社が注文完了画面を表示して注文番号を発行した時点で売買契約が成立します。</li>
        <li>銀行振込またはコンビニ支払いにおいて所定の支払期限までに入金が確認できない場合、当社は催告なく契約を解除し在庫確保を解除します。</li>
        <li>商品の所有権および危険負担は、配送業者が指定お届け先へ引き渡した時点で利用者へ移転します。</li>
      </ol>

      <h2 id="sec-t4">第4条（販売価格・数量制限・明白な価格誤表示への対応）</h2>
      <ol>
        <li>商品価格はすべて消費税（10%）込みの総額表示とします。価格・送料改定前に成立した契約には影響しません。</li>
        <li>1注文につき1商品あたり合算1〜5個を上限とします。6点以上の法人調達は法人窓口にて承ります。</li>
        <li>システム障害または明白な入力誤り等により社会通念上著しく不相当な誤価格が表示された場合、当社は民法の錯誤規定に基づき注文を取り消すことができ、速やかに通知のうえ受領済代金を全額返金いたします。</li>
      </ol>

      <h2 id="sec-t5">第5条（お支払い方法および決済代行トークンによる任意保存）</h2>
      <ol>
        <li>利用者はクレジットカード（決済代行トークン方式）、PayPay、銀行振込（三菱UFJ銀行 渋谷明治通支店［店番470］）、コンビニ支払いのいずれかにより代金を支払います。</li>
        <li>Googleログイン時にチェックアウト画面の保存オプションへ利用者が明示的に同意した場合に限り、次回入力補助のためお届け先・決済設定（決済代行トークン・カードブランド・下4桁・有効期限のみ。<strong>クレジットカード番号本体およびセキュリティコード CVV/CVC/CID は一切保存しません</strong>）を保存します。保存情報の表示・編集・削除・データ出力にはGoogle再認証（10分間有効）が必要です。</li>
      </ol>

      <h2 id="sec-t6">第6条（ポイントおよびクーポンの一般規定）</h2>
      <ol>
        <li>割引適用後の商品代金合計（税込・送料/手数料/ギフト料除外）50円につき1ポイントを付与します（端数切り捨て）。決済確定（クレジットカード・PayPay即時確定、銀行振込・コンビニ払いは入金確認後）により付与され、キャンセル・返金・チャージバック時は連動して取消または調整されます。</li>
        <li>ポイントは1pt＝1円として100pt以上1pt単位で利用でき、有効期限は最終付与日より1年間です。</li>
        <li>当社が発行する各種クーポンは所定の適用条件・有効期限・利用回数制限の範囲内で1注文につき1種のみ利用可能とし、併用・現金化・注文確定後の事後適用はできません。不正な複数アカウント・エイリアスによる初回割引の重複取得が判明した場合、割引を無効とします。</li>
      </ol>

      <h2 id="sec-t7">第7条（配送・引渡しおよび発送前キャンセル）</h2>
      <ol>
        <li>配送は日本国内限定です（海外発送・海外転送サービス利用後の保証適用は対象外）。</li>
        <li>出荷手配開始前（当日出荷対象は営業日14:00まで／営業時間外・休業日注文は翌営業日14:00まで）であれば無償キャンセルを承ります。</li>
        <li>長期不在（ヤマト運輸保管期限7日超過）や受取拒否により返戻された場合、往復実費をご負担いただく場合があります。</li>
      </ol>

      <h2 id="sec-t8">第8条（契約不適合・返品・交換および1年間国内店舗保証）</h2>
      <ol>
        <li>初期不良・輸送破損・誤配送は商品到着日を含む14日以内のご連絡により当社着払いにて交換または全額返金いたします。</li>
        <li>お客様都合返品（到着日含む30日以内・未開封）および1年間国内店舗保証（到着日起算）の詳細は「返品・交換・1年間店舗保証ポリシー」に定めます。</li>
      </ol>

      <h2 id="sec-t9">第9条（購入者レビュー・社外掲示板の投稿方針）</h2>
      <ol>
        <li>当社は評価の高低を理由にレビューを恣意的に削除・改変いたしません。</li>
        <li>法令違反、個人情報（メール・電話番号・住所・カード番号・注文番号等）、外部宣伝URL、誹謗中傷、重複連投、公式なりすましに該当する投稿は自動遮断・非公開または削除いたします。</li>
      </ol>

      <h2 id="sec-t10">第10条（禁止事項）</h2>
      <ul>
        <li>法令・公序良俗違反（GPSトラッカーの違法な無断追跡利用を含みます）</li>
        <li>虚偽情報での注文・問い合わせ、他者名義決済手段の不正利用・不正チャージバック</li>
        <li>営利転売目的の買い占め、ボット等による自動アクセス・負荷攻撃</li>
        <li>当社・取扱ブランド・第三者の知的財産権・名誉・プライバシー侵害</li>
      </ul>

      <h2 id="sec-t11">第11条（知的財産権）</h2>
      <p>
        本サービスの画像・文章・仕様表・ロゴ・プログラムの著作権・商標権は当社または正当な権利者に帰属します。無断転載・商用利用を禁止します。
      </p>

      <h2 id="sec-t12">第12条（不可抗力および損害賠償の範囲）</h2>
      <ol>
        <li>天災地変・輸送障害・通信障害等、当社の責めに帰さない事由による遅延・障害について当社は責任を負いません。</li>
        <li>記録メディア（SDカード・microSDカード・BD-R等）や電子機器に保存されたデータの消失・破損について当社はデータ復旧義務を負いません。</li>
        <li>当社の軽過失により損害が生じた場合、当該取引の支払代金相当額を上限として賠償責任を負います。ただし、<strong>当社に故意・重過失がある場合および消費者契約法その他の強行法規により制限が認められない場合は、この上限は適用されません。</strong></li>
      </ol>

      <h2 id="sec-t13">第13条（反社会的勢力の排除）</h2>
      <p>
        利用者は反社会的勢力に該当しないことを表明・保証し、違反が判明した場合、当社は催告なく契約解除・利用停止を行います。
      </p>

      <h2 id="sec-t14">第14条（規約変更・準拠法・管轄）</h2>
      <p>
        当社は民法第548条の4に基づき本規約を改定する場合、効力発生時期および内容を本サービス上で事前周知します。準拠法は日本法とし、東京地方裁判所または東京簡易裁判所を第一審の専属的合意管轄裁判所とします。
      </p>
    </>
  );
}

function PrivacyContent({ handleLink }: { handleLink: (e: MouseEvent<HTMLAnchorElement>, path: string) => void }) {
  return (
    <>
      <div className="eyebrow">PRIVACY POLICY</div>
      <h1>プライバシーポリシー（個人情報保護方針）</h1>
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：{COMPANY.revisionDate}</div>

      <nav className="legal-toc" aria-label="プライバシーポリシー 目次">
        <strong>目次：</strong>
        <a href="#sec-p1">1. 取得情報</a>
        <a href="#sec-p2">2. カード・CVV非保持</a>
        <a href="#sec-p4">4. 保有期間</a>
        <a href="#sec-p6">6. セッション・Cookie</a>
        <a href="#sec-p7">7. 開示・削除・退会手順</a>
      </nav>

      <p>
        {COMPANY.legalName}（{COMPANY.hq.postal} {COMPANY.hq.address}、代表者：{COMPANY.ceo}）は、個人情報保護法および関係ガイドラインに基づき個人情報を適切に取り扱います。
      </p>

      <h2 id="sec-p1">1. 取得する個人情報</h2>
      <ul>
        <li><strong>ご注文・配送情報：</strong>氏名、フリガナ、郵便番号、住所、電話番号、メールアドレス、配送日時・ギフト指定、購入履歴</li>
        <li><strong>Google認証情報（ログイン利用者のみ）：</strong>Google UID、氏名、メールアドレス、プロフィール画像（最小権限スコープのみ取得）</li>
        <li><strong>任意オプトイン保存情報（同意したログイン利用者のみ）：</strong>お届け先住所、決済代行トークン（カードブランド・下4桁・有効期限・名義人のみ。<strong>カード番号本体およびセキュリティコード CVV/CVC/CID は一切保存しません</strong>）</li>
        <li><strong>任意Cookie同意時の利用情報：</strong>閲覧履歴、検索履歴、匿名パフォーマンス計測データ</li>
      </ul>

      <h2 id="sec-p2">2. カード番号・セキュリティコード（CVV/CVC/CID）の完全非保持とトークン決済</h2>
      <ul>
        <li>ログイン有無にかかわらず、クレジットカード番号本体およびセキュリティコード（CVV/CVC/CID）は決済代行トークン化時のみメモリ上で一時検証し、当社サーバー・データベース・監査ログへ一切保存しません。</li>
        <li>保存済み個人・決済情報の全文表示・編集・削除・JSONエクスポート・退会手続きには、通常のログインとは別に<strong>Googleアカウントによるステップアップ再認証（10分間有効）</strong>を必須としています。</li>
        <li>チェックアウト時の住所・決済トークンの保存は明示的オプトイン制であり、マイページの「住所録・決済情報」から住所のみ・決済のみ・一括でいつでも削除できます。</li>
      </ul>

      <h2 id="sec-p3">3. 利用目的および第三者提供・越境移転</h2>
      <p>
        受注・配送（提携3PL倉庫・ヤマト運輸）、インボイス発行、キャンセル・返品・1年間保証対応、不正防止およびセキュリティ維持のために利用します。クラウド基盤として米国所在の Cloudflare, Inc.（エッジ配信・D1）および Google LLC（Firebase Authentication）を利用しており、両社のSOC 2 Type II / ISO 27001認証と個人情報保護法第28条に基づく安全管理措置を確認しています。
      </p>

      <h2 id="sec-p4">4. 個人情報の保有期間および削除基準</h2>
      <div className="table-wrapper" style={{ marginBottom: "1rem" }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>データ区分</th>
              <th>保有期間</th>
              <th>根拠・削除方法</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>ご注文履歴・適格請求書・決済台帳</td>
              <td>取引完了日から7年間</td>
              <td>法人税法・電子帳簿保存法に基づく法定保存期間（満了後に論理・物理消去）</td>
            </tr>
            <tr>
              <td>お問い合わせ・RMA・安全報告・開示請求記録</td>
              <td>対応完了から3年間</td>
              <td>保証・品質追跡および紛争予防のため</td>
            </tr>
            <tr>
              <td>保存済み住所・決済トークン・閲覧履歴・欲しいものリスト</td>
              <td>利用者による削除または退会まで</td>
              <td>マイページから即時個別削除・退会可能（退会時に即時消去）</td>
            </tr>
            <tr>
              <td>ログインセッション・MCPアクセストークン</td>
              <td>セッション最大7日（無操作24時間）／MCP read 90日・write 30日</td>
              <td>期限到来時自動失効、ログアウト／他端末失効／退会時に即時失効</td>
            </tr>
            <tr>
              <td>セキュリティ監査ログ（個人情報・カード情報マスキング済）</td>
              <td>3年間（不変記録）</td>
              <td>不正アクセス追跡および証跡保全のため（氏名・メール・カード番号・生IPは非記録）</td>
            </tr>
            <tr>
              <td>Cookie同意設定記録</td>
              <td>1年間</td>
              <td>ブラウザ削除またはフッター「Cookie設定」から変更可</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 id="sec-p5">5. 安全管理措置</h2>
      <p>
        {COMPANY.privacyOfficer}のもと、常時HTTPS（TLS 1.3）、CSP/HSTS/厳格CORS、HttpOnly/SameSiteセッションCookie（7日絶対期限・24時間無操作失効・端末別失効）、ステップアップ再認証、D1レート制限、PII非記録の不変監査ログ、ロール分離管理（RBAC）および全従業員18名の年次研修を実施しています。
      </p>

      <h2 id="sec-p6">6. ログアウト時のデータ消去およびCookie利用</h2>
      <p>
        ログアウト実行時にはサーバー側セッションの即時失効に加え、端末上の保存済み個人情報表示・カート・取得済みクーポン・ポイント表示・チェックアウト下書き・検索/閲覧キャッシュを複数タブ連動で直ちに消去します。Cookieは必須Cookieのほか、任意同意を得た場合のみ計測（90日）および閲覧・検索履歴（180日）を使用します。
      </p>

      <h2 id="sec-p7">7. 保有個人データの開示・訂正・削除・エクスポート・退会手続</h2>
      <ul>
        <li>
          <strong>オンライン即時手続・開示請求フォーム（Googleログイン会員）：</strong>
          <a href="/account?tab=privacy" onClick={(e) => handleLink(e, "/account?tab=privacy")}>マイページ「プライバシー・退会」</a>
          から、オンライン個人情報開示・訂正・削除請求（受付番号 <code>DSR-...</code> 即時発行）、保有データのJSONエクスポート、ログイン中端末の失効、Google連携解除およびアカウント退会を実行できます。
        </li>
        <li>
          <strong>書面・メールによる開示・訂正・削除請求（ゲスト購入者含む）：</strong>
          メール（<a href={`mailto:${COMPANY.contact.privacyEmail}`} className="mono">{COMPANY.contact.privacyEmail}</a>）または郵送（本社 個人情報相談窓口宛）にてご請求ください。ご本人確認のうえ、<strong>原則14営業日以内</strong>に回答いたします（手数料無料）。
        </li>
      </ul>

      <div className="bank-info-box">
        <dl>
          <dt>個人情報相談窓口</dt>
          <dd>{COMPANY.legalName} 個人情報相談窓口（{COMPANY.privacyOfficer}）</dd>
          <dt>郵送先</dt>
          <dd>{COMPANY.hq.postal} {COMPANY.hq.address}</dd>
          <dt>連絡先</dt>
          <dd className="mono">{COMPANY.contact.privacyEmail} ／ TEL {COMPANY.contact.supportPhone}（{COMPANY.contact.supportHours}）</dd>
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
      <div className="legal-updated">最終改定日：{COMPANY.revisionDate}</div>

      <p>
        Mono FIELDでは、発送前キャンセル、初期不良・破損時の当社着払い交換・全額返金、到着日含む30日間の未開封返品、および電気機器等の到着日起算1年間国内店舗保証を明確に定めています。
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
                <th scope="row">{row.caseType}</th>
                <td data-label="受付期限">{row.deadline}</td>
                <td data-label="送料負担">{row.shippingCost}</td>
                <td data-label="対応内容">{row.handling}</td>
                <td data-label="適用条件">{row.condition}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>1. 発送前キャンセル（営業日14:00締切・隙間なし）</h2>
      <p>
        出荷手配開始前（当日出荷対象は営業日14:00まで／営業時間外・土日祝・年末年始のご注文は翌営業日14:00まで）であれば、ご注文照会ページまたはサポート窓口より無償キャンセルを承ります。確保在庫（バリエーション別在庫含む）・利用ポイントを即時戻入し、獲得予定ポイントは0ptに取消します。
      </p>

      <h2>2. 初期不良・輸送破損・誤配送（到着日含む14日以内）</h2>
      <p>
        商品到着日（配送完了日）を含む14日以内にご注文照会ページまたはサポート窓口（<span className="mono">{COMPANY.contact.supportPhone}</span>）よりRMA番号を取得のうえ、ヤマト運輸着払いにてご返送ください。返送料・再送料ともに当社全額負担にて速やかに新品交換またはお支払い済代金（送料・手数料含む）を全額返金いたします。
      </p>

      <h2>3. お客様都合による未開封返品（到着日含む30日以内）</h2>
      <ul>
        <li>商品到着日を含む30日以内で、未開封・未使用かつ化粧箱・付属品完備の場合に限り承ります（対象商品・注文数量上限・クーポン/ポイント按分後の実支払額を自動判定のうえ受理）。</li>
        <li><strong>返金対象外費用：</strong>返送送料はお客様元払いとなり、初回発送送料・コンビニ決済手数料・ギフト梱包料は返金対象外（銀行振込返金時は振込手数料差引）となります。</li>
        <li><strong>対象外商品（初期不良除く）：</strong>衛生消耗品（乾電池・スポンジ・爪楊枝・割り箸・鉛筆）、開封済イヤホン/ヘッドホン/ヘアブラシ/タオル、開封済記録メディア（BD-R・SD・microSD）。</li>
      </ul>

      <h2>4. 1年間国内店舗保証（商品到着日起算）</h2>
      <p>
        電気機器・オーディオ・電源・バッテリー・PC周辺機器・計測機器の正常使用における自然故障を、<strong>商品到着日（配送完了日）を起算日として1年間</strong>、当社着払い負担にて無償交換または修理いたします。保証交換品の保証期間は「初回保証の残存期間」または「交換日から90日間」の長い方を適用します（消耗品・日用雑貨・記録データ消失・落下/水没/改造・海外転送後の故障は対象外）。
      </p>

      <h2>5. 返送・検品受付先（事前RMA必須）</h2>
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

function ShippingContent({ handleLink }: { handleLink: (e: MouseEvent<HTMLAnchorElement>, path: string) => void }) {
  return (
    <>
      <div className="eyebrow">SHOPPING, SHIPPING, PAYMENT &amp; BENEFITS GUIDE</div>
      <h1>ご利用ガイド（配送・送料・お支払い・クーポン・ポイント）</h1>
      <div className="legal-updated">最終改定日：{COMPANY.revisionDate}</div>

      <h2>1. 配送料および全国送料無料条件</h2>
      <p>
        ヤマト運輸「宅急便」（日本国内限定）でお届けします。クーポン・ポイント割引適用後の商品代金合計が <strong>3,000円（税込）以上の場合、沖縄県・離島を含め全国送料無料</strong>です。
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
                <th scope="row">{row.area}</th>
                <td data-label="配送方法">{row.carrier}</td>
                <td data-label="通常送料" className="mono">{row.fee}</td>
                <td data-label="送料無料条件">{row.freeOver}</td>
                <td data-label="お届け目安">{row.days}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>2. 出荷締切・年末年始休業・発送前キャンセル</h2>
      <ul>
        <li><strong>当日出荷締切：</strong>営業日（平日）<strong>14:00</strong>までの決済確定・入金確認で当日出荷いたします。</li>
        <li><strong>休業日：</strong>土日祝日および年末年始休業（12月29日〜1月3日）。休業中のご注文は翌営業日（1月4日以降）に順次出荷いたします。</li>
        <li><strong>発送前キャンセル：</strong>当日出荷対象は営業日14:00まで、営業時間外・休業日注文は翌営業日14:00までオンライン注文照会ページまたは電話窓口にて無償受付します。</li>
      </ul>

      <h2>3. ポイント制度とクーポン</h2>
      <ul>
        <li><strong>ポイント付与：</strong>割引後商品代金合計（税込・送料/手数料/ギフト料除外）50円につき1pt付与（端数切捨）。決済確定時に付与され、キャンセル・返金時は連動取消。</li>
        <li><strong>ポイント利用・期限：</strong>1pt＝¥1として<strong>100pt以上・1pt単位</strong>でチェックアウト時に利用可能。有効期限は最終ポイント付与日より1年間。</li>
        <li><strong>クーポン：</strong>初回注文限定150円OFF（同一アカウント・正規化メール1回限り）、税込6,000円以上1,000円OFF（有効期限2027年3月31日）、ニュースレター会員3%OFF（上限3,000円）を1注文につき1種まで利用できます。</li>
      </ul>

      <p>
        ご注文後の配送追跡・領収書発行・RMA申請は{" "}
        <a href="/orders" onClick={(e) => handleLink(e, "/orders")}>ご注文照会ページ</a> または{" "}
        <a href="/account" onClick={(e) => handleLink(e, "/account")}>マイページ</a> より行えます。
      </p>
    </>
  );
}

function SecurityPolicyContent() {
  return (
    <>
      <div className="eyebrow">INFORMATION SECURITY &amp; INCIDENT RESPONSE POLICY</div>
      <h1>情報セキュリティ基本方針・脆弱性および障害対応体制</h1>
      <div className="legal-updated">制定日：2024年4月1日 ／ 最終改定日：{COMPANY.revisionDate}</div>

      <p>
        {COMPANY.legalName}は、お客様および取引先の情報資産をサイバー攻撃・漏えい・改ざん・システム障害から保護するため、技術的・組織的セキュリティ対策および初動対応体制（CSIRT）を継続的に運用しています。
      </p>

      <h2>1. 通信・認証・アクセス制御</h2>
      <ul>
        <li>全通信の常時HTTPS（TLS 1.3）暗号化、HSTS・CSP・X-Frame-Options・Permissions-Policy、厳格な同一オリジンCORSおよびCSRF検証</li>
        <li>セッションの有効期限管理（最大7日間・無操作24時間で自動失効）、端末別失効、全端末ログアウト、および保存済み個人・決済情報に対するGoogleステップアップ再認証（10分間有効）</li>
        <li>運営管理コンソールの一般顧客導線からの完全分離、環境シークレット未設定時フェイルクローズ、およびロールベース権限分離（<code>super_admin</code> / <code>operations</code> / <code>compliance</code>）</li>
        <li>リモートMCP（v2.5.0）における全操作Bearer認証必須化および <code>read</code> / <code>write</code> スコープ分離</li>
      </ul>

      <h2>2. 決済・データ保全・バックアップおよび復旧検証</h2>
      <ul>
        <li>クレジットカード番号本体およびセキュリティコード（CVV/CVC/CID）の完全非保持（決済代行トークン方式）</li>
        <li>冪等キー＋リクエストハッシュ検証による二重課金防止、商品・バリエーション単位の原子的在庫引当、および個人情報・カード情報を自動マスキングした不変監査ログ（<code>audit_logs</code>）</li>
        <li>Cloudflare D1 Time Travel（30日間ポイントインタイム復旧）および定期論理スナップショットによるバックアップ体制（目標復旧時間 RTO 1時間以内／目標復旧時点 RPO 5分以内）を維持し、リストア検証スクリプトにより実データ整合性（テーブル件数・SHA-256ハッシュ一致）を定期確認しています。</li>
      </ul>

      <h2>3. 脆弱性報告・インシデント連絡先および初動対応手順（CSIRT）</h2>
      <div className="bank-info-box" style={{ marginBottom: "1rem" }}>
        <dl>
          <dt>脆弱性報告窓口（CSIRT）</dt>
          <dd className="mono">
            <a href="mailto:security@monofield.jp">security@monofield.jp</a>（<a href="/.well-known/security.txt" target="_blank" rel="noreferrer">/.well-known/security.txt</a> 公開）
          </dd>
          <dt>障害・セキュリティ事象 緊急連絡先</dt>
          <dd className="mono">
            <a href="mailto:incident@monofield.jp">incident@monofield.jp</a> ／ TEL {COMPANY.contact.supportPhone}（平日 10:00〜18:00）
          </dd>
          <dt>統括責任者</dt>
          <dd>{COMPANY.privacyOfficer}（ECシステム・デザイン部および経営管理部にてCSIRT編成）</dd>
        </dl>
      </div>
      <ol>
        <li><strong>初動検知・トリアージ（15分以内）：</strong>監視アラートまたは外部報告を受領後、重大度（P0 緊急〜P3 低）を判定しインシデント責任者（COO・ECシステム責任者）を招集します。</li>
        <li><strong>封じ込め・一次保全（1時間以内）：</strong>該当セッション・MCPトークン・管理権限の一斉失効、WAF/レート制限強化、影響範囲のD1監査ログ保全および必要に応じた決済・APIの一時遮断を実施します。</li>
        <li><strong>原因究明・復旧・再発防止（24時間以内）：</strong>D1 Time Travel／検証済みバックアップからの復旧およびパッチ適用を行い、サービス正常性を検証します。</li>
        <li><strong>関係機関報告・お客様通知（個人情報漏えい時は72時間以内速報）：</strong>個人情報保護委員会への法令に基づく速報（概ね3〜5日以内・重大事案は72時間以内目標）および確報（30日以内／不正目的は60日以内）を行うとともに、対象のお客様へ公式メールおよび社外掲示板にて速やかに事実関係と保護手順をご案内します。</li>
      </ol>
    </>
  );
}

function AccessibilityContent({ handleLink }: { handleLink: (e: MouseEvent<HTMLAnchorElement>, path: string) => void }) {
  return (
    <>
      <div className="eyebrow">WEB ACCESSIBILITY STATEMENT</div>
      <h1>ウェブアクセシビリティ方針</h1>
      <div className="legal-updated">制定日：{COMPANY.revisionDate} ／ 最終点検日：{COMPANY.revisionDate}</div>

      <p>
        {COMPANY.legalName}は、年齢・身体機能・利用環境にかかわらず、すべてのお客様が公式オンラインストア「Mono FIELD」を安全かつ快適に利用できるよう、日本産業規格 <strong>JIS X 8341-3:2016</strong> および <strong>WCAG 2.1 レベルAA</strong> 準拠を目標としたアクセシビリティの維持・向上に取り組んでいます。
      </p>

      <h2>1. 対象範囲と目標適合レベル</h2>
      <ul>
        <li><strong>対象範囲：</strong>公式オンラインストア（https://mono-field.pages.dev 配下の全ページおよびMuseモード）</li>
        <li><strong>目標適合レベル：</strong>JIS X 8341-3:2016 / WCAG 2.1 適合レベルAA 準拠</li>
      </ul>

      <h2>2. 主な実装・配慮項目</h2>
      <ul>
        <li><strong>キーボード操作とフォーカス可視化：</strong>スキップリンクの配置、全インタラクティブ要素への明確な高コントラストフォーカス枠（3px）、Escキーによるダイアログ終了、ギャラリーの矢印キー操作</li>
        <li><strong>セマンティック構造と支援技術対応：</strong>ランドマーク（banner / navigation / main / contentinfo）、適切な見出し階層（h1〜h3）、<code>aria-live</code> による状態通知、フォームエラーの <code>aria-invalid</code> / <code>aria-describedby</code> 関連付け</li>
        <li><strong>視認性とコントラスト：</strong>本文・補助テキストの4.5:1以上のコントラスト比確保、リンクの下線区別、システムフォントによる読みやすい文字設計、44px以上のタップ領域確保</li>
        <li><strong>超軽量テキスト中心UI（Museモード）：</strong>画像非自動読込・単純テーブル構造による低負荷操作環境（/?muse=1）の提供</li>
      </ul>

      <h2>3. 代替お問い合わせ・ご注文サポート窓口</h2>
      <p>
        画面読み上げや電話でのご連絡が難しいお客様のために、24時間受付のメール窓口およびFAX代替窓口を設けております。商品の仕様確認、ご注文手続きの補助、配送・返品のお問い合わせまで専任スタッフが丁寧に対応いたします。
      </p>
      <div className="bank-info-box">
        <dl>
          <dt>メール窓口（24時間受付）</dt>
          <dd className="mono"><a href={`mailto:${COMPANY.contact.supportEmail}`}>{COMPANY.contact.supportEmail}</a></dd>
          <dt>FAX代替窓口（24時間受付）</dt>
          <dd className="mono">{COMPANY.contact.supportFax}</dd>
          <dt>お電話窓口（平日10:00〜18:00）</dt>
          <dd className="mono"><a href={`tel:${COMPANY.contact.supportPhone.replace(/-/g, "")}`}>{COMPANY.contact.supportPhone}</a></dd>
          <dt>オンラインフォーム</dt>
          <dd><a href="/support" onClick={(e) => handleLink(e, "/support")}>ヘルプセンター・お問い合わせフォームへ</a></dd>
        </dl>
      </div>
    </>
  );
}
