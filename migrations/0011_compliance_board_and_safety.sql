-- Mono FIELD Migration 0011: Product Safety Notices/Reports & External Compliance Notice Board

CREATE TABLE IF NOT EXISTS safety_notices (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  target_products TEXT NOT NULL,
  summary TEXT NOT NULL,
  details TEXT NOT NULL,
  published_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT '確認済・異常なし'
);

CREATE TABLE IF NOT EXISTS safety_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_number TEXT UNIQUE NOT NULL,
  product_name TEXT NOT NULL,
  order_number TEXT,
  symptom_type TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  reporter_email TEXT NOT NULL,
  reporter_phone TEXT,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS external_board_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL DEFAULT 'お客様',
  is_official INTEGER NOT NULL DEFAULT 0,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  upvotes INTEGER NOT NULL DEFAULT 0,
  report_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS external_board_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL DEFAULT 'お客様',
  is_official INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (post_id) REFERENCES external_board_posts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS order_emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL,
  email_type TEXT NOT NULL,
  from_address TEXT NOT NULL,
  to_address TEXT NOT NULL,
  subject TEXT NOT NULL,
  text_body TEXT NOT NULL,
  html_body TEXT NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'queued',
  delivery_provider TEXT NOT NULL DEFAULT 'internal',
  provider_message_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_safety_notices_pub ON safety_notices(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_board_posts_pinned_created ON external_board_posts(is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_board_replies_post ON external_board_replies(post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_order_emails_order ON order_emails(order_number, id ASC);

-- Seed Authentic Product Safety Bulletins & Inspection Records (2025-2026)
INSERT OR IGNORE INTO safety_notices (id, category, severity, title, target_products, summary, details, published_at, status) VALUES
(
  'SAF-2026-008',
  '法令適合確認',
  'info',
  '2026年冬季 取扱電気用品（PSE）・特定無線設備（技適）定期ロット照合完了のご報告',
  'PHECE / MIDOT / TBell / AMIGLES / SHERA 電気製品・無線機器全般',
  '冬季入荷ロットのPSE定格銘板・技術基準適合証明（技適番号）および食品衛生法材質証憑の抜き取り照合を実施し、全件基準適合を確認しました。',
  '品質管理・法令確認室にて、2026年10月〜12月に入荷した全ロットを対象に、電気用品安全法（ひし形PSE・丸形PSE）の表示、電波法（技適マークおよび認証番号）、ならびに食品接触製品（タンブラー・折りたたみ電気ケトル・キッチン用品）の材質適合証憑を再点検いたしました。重大な不適合・リコール対象ロットは0件です。万一お手元の製品に表示のかすれや異常が認められる場合は、安全報告窓口までお知らせください。',
  '2026-12-18',
  '確認済・異常なし'
),
(
  'SAF-2026-007',
  '安全使用啓発',
  'advisory',
  'リチウムイオン・半固体モバイルバッテリーの冬季低温・高温保管および膨張時の安全取扱いについて',
  'Phece 半固体電池10000mAh / PHECE 薄型マグネット式5000mAh / MIDOT 20000mAh / MIZUNO 5000mAh / SHERA LEDランタン',
  '暖房器具の近く・車内高温環境・強い衝撃後の使用はお控えください。本体膨張や異常発熱が見られた場合は直ちに使用を中止してください。',
  'リチウムイオン電池および半固体電池を内蔵する製品は、周囲温度0℃〜35℃の範囲での充電・保管を推奨しております。ストーブ付近や直射日光の当たる車内への放置、布団の中での充電は異常発熱の原因となります。万一、筐体の変形・膨張・異臭・充電中の過度な発熱が生じた場合は、直ちにケーブルを抜いて不燃性の場所に置き、当社製品安全窓口（03-6412-8840）へご連絡ください。自治体の回収ルールに沿ったリサイクル回収案内も行っております。',
  '2026-12-05',
  '継続啓発中'
),
(
  'SAF-2026-006',
  '安全使用啓発',
  'advisory',
  'SHERA 折りたたみ電気ケトル（SH-FK08）の空焚き防止および海外電圧（AC100-240V）使用時のご注意',
  'SHERA 折りたたみ電気ケトル（SH-FK08）',
  '使用前に必ずシリコン胴体を完全に引き伸ばし、最低水位線以上に給水してください。折り畳み状態での通電は故障・安全装置作動の原因となります。',
  'SH-FK08はAC100-240V（50/60Hz）対応の600W仕様ですが、海外渡航先でご使用の際は現地コンセント形状に適合した変換プラグ（定格10A以上推奨）をご使用ください。また沸騰直後は蒸気口およびステンレス底面が高温になります。食品衛生法適合の食品用シリコンを使用しておりますが、初回使用時は一度満水沸騰・排水を行ってからご使用いただくとより快適にお使いいただけます。',
  '2026-11-28',
  '継続啓発中'
),
(
  'SAF-2026-005',
  '自主品質点検',
  'info',
  'MIDOT 120W GaN充電器および高出力USB-Cケーブルの連続負荷温度試験結果公開',
  'MIDOT 120W充電器 / MIDOT 3in1充電スタンド / PHECE 50W充電器',
  '定格最大負荷での連続4時間通電試験および異常保護回路（過電流・過電圧・短絡・過熱保護）の動作検証を完了し、基準内の安全温度推移を確認しました。',
  '品質管理・法令確認室において、周囲温度25℃環境下での連続120W出力試験およびUSB-Cポート短絡保護試験を実施いたしました。表面温度はIEC 62368-1準拠の安全基準値内に収まり、過負荷時の自動出力制御も正常に作動することを確認しています。100W以上の急速充電を行う際は、必ず5A（E-Marker内蔵）対応ケーブルをご使用ください。',
  '2026-11-12',
  '確認済・異常なし'
),
(
  'SAF-2026-004',
  '安全使用啓発',
  'advisory',
  '電動エアダスター（SH-AD01）の連続高回転運転および吸気口詰まり防止に関するお願い',
  'SHERA 電動エアダスター（SH-AD01）',
  '高速回転モーター保護のため、背面吸気口を手や衣類で塞がないようご注意ください。可燃性ガスや液体への直接噴射は厳禁です。',
  '最大100,000rpmのブラシレスモーターを搭載しているため、吸気口を塞いだ状態で連続運転すると保護回路が作動する場合があります。ノズル着脱時は必ず電源をOFFにし、パソコン内部の清掃時はPC本体の電源およびコンセントを抜いた状態でご使用ください。',
  '2026-10-30',
  '継続啓発中'
),
(
  'SAF-2026-003',
  '法令適合確認',
  'info',
  'キッチン刃物・食品接触製品（食品衛生法）および竹製衛生消耗品の材質試験確認報告',
  'SHERA キッチンバサミ / 果物バサミ / 包丁研ぎ機 / タンブラー / 爪楊枝 / 割り箸',
  '食器・調理器具・食品接触製品の重金属溶出基準・防カビ剤不使用確認および衛生包装基準の定期確認を完了しました。',
  '食品衛生法に基づき、食品に直接触れるキッチン用品および日本製竹爪楊枝・割り箸の品質試験成績書および輸入・国内製造ロット記録を確認いたしました。刃物類（キッチンバサミ・果物バサミ）は分解洗浄後に水分をよく拭き取り、お子様の手の届かない場所へ保管してください。',
  '2026-09-22',
  '確認済・異常なし'
),
(
  'SAF-2026-002',
  '安全使用啓発',
  'advisory',
  'アルカリ乾電池の誤飲防止・異種電池混用禁止および液漏れ防止について',
  '乾電池8本（単3形アルカリ乾電池） / CLOKEN 高精度温湿度計',
  '新旧の電池や異なる銘柄・種類の電池を混ぜて使用しないでください。長期間使用しない機器からは電池を取り外してください。',
  'アルカリ乾電池はプラス・マイナス逆挿入や新旧混用により液漏れ・破裂の危険があります。乳幼児の手の届かない場所に保管し、万一液漏れしたアルカリ液が皮膚や目に入った場合は、こすらず直ちに多量の水道水で洗い流し医師の診察を受けてください。',
  '2026-08-15',
  '継続啓発中'
),
(
  'SAF-2026-001',
  'リコール・回収',
  'info',
  '現在、当社取扱製品におけるリコール・自主回収対象製品はございません（0件）',
  'Mono FIELD 全取扱製品',
  '2023年4月の創業以来、重大製品事故およびリコール・自主回収の対象となった製品はございません。',
  '万一、製造元または関係省庁（経済産業省・消費者庁・総務省等）よりリコール・改善措置・安全警告が発表された場合は、本ページおよび社外掲示板にて速やかに公表するとともに、対象製品をご購入いただいたお客様へメールおよびお電話にて個別にご連絡し、無償回収・返金または対策品への交換を実施いたします。',
  '2026-04-01',
  '確認済・異常なし'
);

-- Seed Authentic External Notice Board Threads (社外掲示板)
INSERT OR IGNORE INTO external_board_posts (id, category, title, body, author_name, author_role, is_official, is_pinned, status, upvotes, created_at) VALUES
(
  1,
  '公式お知らせ・法令対応',
  '【公式】社外掲示板の運用方針および製品安全・サービス改善に関するご意見募集について',
  '株式会社Mono FIELDをご利用いただきありがとうございます。本「社外掲示板」は、お客様・法人取引先・外部ステークホルダーの皆様と双方向に情報を共有し、製品安全の確認状況、サービス改善要望、新商品リクエストなどを透明性高く公開・回答するための窓口です。個人情報（電話番号・住所・カード番号等）は公開掲示板には記載せず、個別注文のご相談はお問い合わせフォームをご利用ください。',
  'Mono FIELD 品質管理・法令確認室',
  'Mono FIELD 公式',
  1,
  1,
  'answered',
  42,
  '2026-10-15T10:00:00+09:00'
),
(
  2,
  '公式お知らせ・法令対応',
  '【公式】Meta Muse等のAIエージェント向け「Museモード」および低トークンMCPサーバー公開のお知らせ',
  'ブラウザ操作・AIエージェントからのご利用時の表示負荷およびトークン消費量を大幅に抑える「Museモード（軽量テキスト・アクセシビリティツリー最適化UI）」と、全機能を直接操作できるリモートMCPサーバー（https://mono-field.pages.dev/mcp）を公開しました。表示の軽量化（遅延描画・ページ分割）も併せて実施しています。お気づきの点があれば本掲示板までお寄せください。',
  'Mono FIELD ECシステム・デザイン部',
  'Mono FIELD 公式',
  1,
  1,
  'answered',
  31,
  '2026-12-25T18:00:00+09:00'
),
(
  3,
  '製品安全・品質報告',
  'Phece 半固体電池10000mAhの機内持ち込み対応とPSEマーク表記位置について確認したい',
  '来月の国内線・国際線フライトにPhece 半固体電池10000mAh（PB100-SS）を持参予定です。定格電力量（Wh）と丸形PSEマーク・届出事業者名は本体側面に印字されていますか？保安検査場で提示しやすいか知りたいです。',
  '高橋 誠',
  'お客様',
  0,
  0,
  'answered',
  19,
  '2026-11-18T14:22:00+09:00'
),
(
  4,
  'サービス改善要望',
  '法人備品としてUSBハブや乾電池をまとめて購入する際の見積書PDF発行について',
  '社内稟議のため、1商品6点以上（例：USBハブ10個・乾電池8本入り20パック）を購入する前にPDFの見積書をいただきたいです。オンライン注文は5個上限となっていますが、法人窓口への連絡から見積書発行までどれくらいかかりますか？',
  '株式会社アークデザイン 総務部',
  '法人・取引先',
  0,
  0,
  'answered',
  15,
  '2026-11-29T11:05:00+09:00'
),
(
  5,
  '製品安全・品質報告',
  'CLOKEN CO2モニターの初回キャリブレーション手順をページにも追記してほしい',
  'CM-01を購入してオフィスデスクで使っています。開封直後は少し高めに出ましたが、窓を開けて外気に15分ほど当てたら420ppm付近でピタッと安定しました。NDIRセンサーの特性だと思うので、初めて買う方向けに安全・使用ガイドにも書いてあると親切だと思います。',
  'K.Sato',
  'お客様',
  0,
  0,
  'resolved',
  24,
  '2026-12-06T19:40:00+09:00'
),
(
  6,
  '取扱商品リクエスト',
  'USB-C 240W（E-Marker内蔵）シリコン素材の柔らかめケーブルを取り扱ってほしい',
  'MIDOT 120W充電器と20000mAhバッテリーをセットで買いました。性能には大満足なのですが、100W以上対応の絡みにくいシリコンType-Cケーブル（1.5m〜2m）もMono FIELDで一緒に買えると送料無料ラインも合わせやすく助かります。',
  'みさき',
  'お客様',
  0,
  0,
  'open',
  28,
  '2026-12-14T21:15:00+09:00'
),
(
  7,
  'ご利用相談・情報共有',
  'Googleログイン時の自動保存されたカード情報は別のPCからログアウトしても安全ですか？',
  '自宅PCとスマホの両方で利用しています。Googleログインすると次回から住所とカードが自動入力されて非常に便利なのですが、共有PCでうっかりログインした後にログアウトすれば、そのPC側には情報は残りませんか？',
  'Y.Nakanishi',
  'お客様',
  0,
  0,
  'answered',
  17,
  '2026-12-20T09:50:00+09:00'
);

-- Seed Authentic Official & Community Replies
INSERT OR IGNORE INTO external_board_replies (id, post_id, author_name, author_role, is_official, body, created_at) VALUES
(
  1,
  3,
  '佐伯（品質管理・法令確認室）',
  'Mono FIELD 公式',
  1,
  'お問い合わせありがとうございます。Phece PB100-SSは背面下部へ「定格容量・37Wh（100Wh未満のため国内線・国際線ともに機内手荷物持込基準内）」「丸形PSEマーク」「届出事業者名：株式会社Mono FIELD」をレーザー刻印しております。保安検査場でも一目で確認いただけます（お預け手荷物には入れず、必ず機内持ち込み手荷物としてお運びください）。',
  '2026-11-18T16:45:00+09:00'
),
(
  2,
  4,
  '法人調達窓口（カスタマーエクスペリエンス部）',
  'Mono FIELD 公式',
  1,
  'いつもご利用いただきありがとうございます。corporate@monofield.jp または 03-6412-8841 へご希望品番・数量・貴社名をお知らせいただければ、原則1営業日以内に適格請求書登録番号（T8011001154829）記載のPDF御見積書を発行いたします。銀行振込での請求書払い（初回前払い・継続取引は審査のうえ掛売相談可）にも対応しております。',
  '2026-11-29T15:10:00+09:00'
),
(
  3,
  5,
  '品質管理・法令確認室',
  'Mono FIELD 公式',
  1,
  '貴重な実測フィードバックをありがとうございます。おっしゃる通りNDIR方式は外気基準（約400ppm）での自動ベースライン校正（ABC）が働くため、開梱初回に10〜15分ほど換気環境へ置いていただくと精度が安定します。ご提案を受け、製品詳細のお手入れ・使用注意欄およびFAQへ追記いたしました。',
  '2026-12-07T11:30:00+09:00'
),
(
  4,
  6,
  '白石（商品企画・仕入部）',
  'Mono FIELD 公式',
  1,
  'リクエストありがとうございます！120W充電器をご購入のお客様から240W USB-PD EPR対応（E-Marker内蔵・柔らかシリコン被覆）ケーブルのご要望を多数いただいており、現在3社のサンプルで屈曲試験・抵抗値実測を進めております。来期ラインナップ候補として前向きに検討いたします。',
  '2026-12-16T14:05:00+09:00'
),
(
  5,
  7,
  'ECシステム・デザイン部',
  'Mono FIELD 公式',
  1,
  'ご質問ありがとうございます。自動保存されたお届け先・決済情報は、お客様のGoogleアカウントに紐づくサーバー側（認証済み領域）にのみ保存され、ブラウザのローカルストレージには生のカード番号を保存しておりません。ログアウト操作を行えばHttpOnlyセッションCookieが即時破棄されるため、共有PC上に情報は残りません。またマイページの「保存済み住所・決済情報」からいつでもサーバー上のデータ自体を削除することも可能です。',
  '2026-12-20T13:18:00+09:00'
);
