-- Mono FIELD Migration 0006: Full 35-Product EC Catalog Replacement
ALTER TABLE products ADD COLUMN brand TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN images_json TEXT NOT NULL DEFAULT '[]';

DELETE FROM wishlist;
DELETE FROM browsing_history;
DELETE FROM reviews;
DELETE FROM products;

INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p01-battery', 'MF-EL01', 'Mono FIELD Select', '乾電池8本', 'ALKALINE AA BATTERY 8-PACK (LR6 1.5V)',
  '電源・バッテリー', 598, '2024-04-12', 186,
  '/images/products/p01-battery/01.webp', '[{"url":"/images/products/p01-battery/01.webp","label":"メイン"}]', '日本製・水銀0使用の単3形アルカリ乾電池（LR6 1.5V）8本パック。リモコン・時計・防災備蓄まで幅広く対応。',
  '日常使いの家電製品から防災用ライトの備蓄まで安心して使える、国内工場生産の単3形アルカリ乾電池8本パックです。水銀0使用の環境配慮設計に加え、液漏れ防止構造と長期保存に耐える密閉シーリングを採用。リモコン・ワイヤレスマウス・温湿度計・LEDランタンなど幅広い機器で安定した1.5V出力を維持します。', '毎日使う消耗品だからこそ、価格を抑えつつも液漏れリスクの低い国内生産ロットを厳選して仕入れています。視認性の高いシンプルな外装で、防災リュックやデスク引き出しにもすっきり収まります。',
  '[{"code":"MFEL01-AA8","label":"単3形（AA / LR6）8本入り","hex":"#2A2B2E","stock":186}]', '[{"label":"製品タイプ","value":"アルカリ乾電池 単3形（AA / LR6）"},{"label":"公称電圧","value":"1.5V"},{"label":"入数","value":"8本入りパック"},{"label":"安全・環境仕様","value":"水銀0使用 / 液漏れ防止構造"},{"label":"推奨使用期限","value":"製造より5年（パッケージ底面に記載）"},{"label":"原産国","value":"日本（MADE IN JAPAN）"}]', '["新しい電池と使用済みの電池、異種の電池を混ぜて使用しないでください。","直射日光・高温多湿を避け、室温で保管してください。","長期間使用しない機器からは電池を取り外して保管してください。"]',
  '[{"title":"国内一貫生産による品質安定性","detail":"セルの封口精度と電圧バラつきを厳格に管理した日本製アルカリ乾電池。リモコンからモーター駆動機器まで安定した性能を発揮します。"},{"title":"防災備蓄にも適した長期保存設計","detail":"自己放電を抑える高純度材料を採用し、防災用品のローリングストック用途にも適しています。"},{"title":"水銀0使用の環境配慮仕様","detail":"水銀・カドミウム・鉛を使用しない設計で、お住まいの自治体ルールに沿って適切に廃棄できます。"}]', '["単3形アルカリ乾電池（LR6 1.5V）× 8本"]',
  0, 1
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p02-tumbler', 'MF-KT02', 'Mono FIELD Select', 'タンブラー', 'INSULATED MATTE TUMBLER WITH STRAW',
  'キッチン・テーブルウェア', 1480, '2024-06-18', 74,
  '/images/products/p02-tumbler/01.webp', '[{"url":"/images/products/p02-tumbler/01.webp","label":"メイン"}]', 'フタ・ストロー付きマットベージュ真空断熱タンブラー。結露しにくくデスクワークや車内ドリンクホルダーに最適。',
  '落ち着いたマットベージュ塗装を施した、蓋・リユーザブルストロー付きの真空断熱ステンレスタンブラーです。二重真空構造により冷たい飲み物を入れても外側が結露しにくく、書類やPCのそばに置いてもデスクを濡らしません。口当たりの良いスリムボディと着脱しやすいパッキン付きリッドで、在宅ワークからドライブまで毎日活躍します。', '指紋が付きにくいマットパウダー塗装と、インテリアになじむニュートラルなベージュトーンを採用。洗いやすさと保温・保冷力のバランスを重視しました。',
  '[{"code":"MFKT02-BG","label":"マットベージュ（蓋・ストロー付）","hex":"#D6CFC3","stock":74}]', '[{"label":"構造","value":"ステンレス真空二重断熱構造"},{"label":"カラー","value":"マットベージュ"},{"label":"容量（目安）","value":"約450ml"},{"label":"付属品","value":"パッキン付きクリアリッド / 専用ストロー"},{"label":"表面仕上げ","value":"マットパウダーコーティング"},{"label":"食洗機","value":"本体手洗い推奨（蓋・ストローは分解洗浄可）"}]', '["完全密閉構造ではないため、バッグ内に横倒しにして持ち運ばないでください。","塗装の劣化を防ぐため、研磨剤入りのスポンジや塩素系漂白剤は避けてください。","使用後はパッキンとストローを外して中性洗剤で洗浄し、十分に乾燥させてください。"]',
  '[{"title":"結露しにくい真空二重断熱構造","detail":"氷を入れたアイスコーヒーを数時間置いても水滴が垂れにくく、PCデスクや書類の横でも安心して使用できます。"},{"title":"ストロー飲み・直飲み両対応のクリアリッド","detail":"付属ストローを挿しても、外してそのまま口を付けても飲める実用的な蓋形状を採用しています。"},{"title":"手に馴染むマットベージュ塗装","detail":"ざらつきを抑えた微細マット仕上げで滑りにくく、飽きのこない落ち着いた質感に仕上げました。"}]', '["真空断熱タンブラー本体","パッキン付きクリアリッド","専用ストロー"]',
  0, 2
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p03-pencil', 'MZ-PN20', 'MIZUNO', '鉛筆20本入り', 'MIZUNO HEXAGONAL GRAPHITE PENCILS HB (20-PACK)',
  '生活雑貨・文具', 698, '2024-05-09', 142,
  '/images/products/p03-pencil/01.webp', '[{"url":"/images/products/p03-pencil/01.webp","label":"メイン"},{"url":"/images/products/p03-pencil/02.webp","label":"スペック"},{"url":"/images/products/p03-pencil/03.webp","label":"特長・利点"},{"url":"/images/products/p03-pencil/04.webp","label":"外観写真"}]', 'MIZUNOブランド刻印入り・芯硬度HBの六角軸鉛筆20本セット。全長約175mmで学習・事務・スケッチに最適。',
  '握りやすく机の上で転がりにくい六角軸を採用した、MIZUNOのHB鉛筆20本入りボックスセットです。全長約175mmの標準サイズで、芯の折れにくさと滑らかな筆記感を両立。マークシート試験や日々の学習、オフィスのメモ書き、ラフスケッチまで気兼ねなく使えるたっぷり20本入りです。', '軸木の削りやすさと芯の均一性を重視した実用モデル。主張を抑えた深みのある塗装にMIZUNOロゴを控えめに刻印し、大人から子どもまで使いやすい佇まいに仕上げています。',
  '[{"code":"MZPN20-HB","label":"芯硬度 HB / 六角軸 20本入り","hex":"#2F3D34","stock":142}]', '[{"label":"ブランド","value":"MIZUNO"},{"label":"芯硬度","value":"HB"},{"label":"本数","value":"20本入り"},{"label":"軸形状","value":"六角軸"},{"label":"長さ","value":"約175mm"},{"label":"仕様","value":"メーカー刻印「MIZUNO」入り・未削り"}]', '["強い落下衝撃は内部での芯折れの原因となるためお避けください。","手動・電動いずれの標準的な鉛筆削りにも対応しています。"]',
  '[{"title":"転がりにくく指に馴染む六角軸","detail":"長時間の筆記でも指先が疲れにくく、デスクから転がり落ちにくいスタンダードな六角断面を採用しています。"},{"title":"滑らかで定着の良いHB黒鉛芯","detail":"濃すぎず薄すぎないHB硬度で、ノート筆記・マークシート記入・事務作業までオールラウンドに対応します。"},{"title":"たっぷり使える20本入りボックス","detail":"1ダース（12本）より余裕のある20本構成で、家族での共有やまとめ買いにも便利です。"}]', '["MIZUNO 六角軸HB鉛筆 × 20本（紙箱入り）"]',
  0, 3
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p04-usbhub', 'MZ-UH40', 'MIZUNO', 'USBハブ', 'MIZUNO USB 3.0 4-PORT COMPACT HUB',
  'PC周辺機器・記録メディア', 1280, '2024-08-14', 63,
  '/images/products/p04-usbhub/01.webp', '[{"url":"/images/products/p04-usbhub/01.webp","label":"メイン"},{"url":"/images/products/p04-usbhub/02.webp","label":"スペック"},{"url":"/images/products/p04-usbhub/03.webp","label":"特長・利点"},{"url":"/images/products/p04-usbhub/04.webp","label":"外観写真"}]', 'MIZUNO USB3.0 4ポートハブ。最大5Gbps高速転送・USB-A接続・ケーブル長約30cmのスリム設計。',
  'パソコンのUSB-Aポート1口を4ポートへ手軽に拡張できる、MIZUNOのUSB3.0対応4ポートハブです。理論値最大5Gbpsの高速データ転送に対応し、USBメモリ・キーボード・マウス・有線ヘッドセットなどをまとめて接続可能。取り回ししやすい約30cmケーブルで、ノートPCでもデスクトップでも配線をすっきり保てます。', '軽量でかさばらないスリムボディと、ポート同士が干渉しにくいピッチ設計を採用。ドライバ不要のプラグ＆プレイでWindows / macOS問わず挿すだけで認識します。',
  '[{"code":"MZUH40-BK","label":"マットブラック（USB-A / 4ポート）","hex":"#222428","stock":63}]', '[{"label":"ブランド","value":"MIZUNO"},{"label":"ポート構成","value":"USB3.0 Type-A × 4ポート"},{"label":"最大データ転送速度","value":"最大5Gbps（USB3.0理論値）"},{"label":"ホスト接続端子","value":"USB-A"},{"label":"ケーブル長","value":"約30cm"},{"label":"電源方式 / 対応OS","value":"バスパワー駆動 / Windows・macOS・Linux"}]', '["バスパワー専用のため、消費電力の大きい外付けHDD複数台の同時接続にはセルフパワーハブをご利用ください。","プラグの抜き差しはケーブルを引っ張らずコネクタ部を持って行ってください。"]',
  '[{"title":"USB3.0 最大5Gbpsの高速データ転送","detail":"大容量の動画・写真データやバックアップファイルの転送もストレスなく行えるUSB3.0規格に4ポートすべてが対応しています。"},{"title":"ノートPCでも邪魔にならない30cmケーブル","detail":"短すぎず長すぎない約30cmのケーブル長により、PCスタンド使用時でもハブが宙に浮きにくく安定して設置できます。"},{"title":"ドライバ不要のプラグ＆プレイ","detail":"挿すだけですぐに認識される汎用設計。USB2.0/1.1機器との下位互換性も確保しています。"}]', '["MIZUNO USB3.0 4ポートハブ本体","クイックスタートガイド"]',
  0, 4
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p05-mb5000', 'MZ-MB5000', 'MIZUNO', 'モバイルバッテリー5000mAh', 'MIZUNO SLIM POWER BANK 5000mAh (MB-5000)',
  '電源・バッテリー', 1780, '2024-09-20', 82,
  '/images/products/p05-mb5000/01.webp', '[{"url":"/images/products/p05-mb5000/01.webp","label":"メイン"},{"url":"/images/products/p05-mb5000/02.webp","label":"スペック"},{"url":"/images/products/p05-mb5000/03.webp","label":"特長・利点"},{"url":"/images/products/p05-mb5000/04.webp","label":"外観写真"}]', '厚さ約10mm・重さ約98gの超薄型軽量ボディ。容量5000mAh・USB-C/USB-A両出力対応のMIZUNO MB-5000。',
  'ポケットやミニバッグに入れても重さをほとんど感じない、厚さ約10mm・質量約98gの超薄型モバイルバッテリー（型番：MB-5000）です。容量5000mAhで一般的なスマートフォンを約1回フル充電可能。入力はUSB-C（5V/2A）、出力はUSB-C（5V/2A）およびUSB-A（5V/2A）の2系統を備え、普段の通勤・通学のお守りとして最適です。', '「大容量すぎて結局持ち歩かなくなる」悩みを解消するため、100g未満・10mm厚の携帯性に特化。過充電・過放電・短絡保護回路を搭載し、日常携行での安全性を確保しています。',
  '[{"code":"MZMB5000-BK","label":"マットブラック（5000mAh / 98g）","hex":"#1E1F21","stock":82}]', '[{"label":"ブランド / 型番","value":"MIZUNO / MB-5000"},{"label":"バッテリー容量","value":"5000mAh（リチウムポリマー）"},{"label":"入力","value":"USB Type-C：5V / 2A"},{"label":"出力","value":"USB Type-C：5V / 2A ／ USB-A：5V / 2A"},{"label":"外形寸法","value":"約 W52 × D10 × H102 mm"},{"label":"質量","value":"約98g"},{"label":"安全保護・適合","value":"PSE適合 / 過充電・過放電・過電流・短絡保護"}]', '["夏場の車内や直射日光の当たる高温環境には放置しないでください。","長期間保管する場合はバッテリー残量50%前後で保管し、3〜6ヶ月に一度補充電を行ってください。"]',
  '[{"title":"約98g・薄さ10mmのポケットサイズ","detail":"スマートフォンと重ね持ちしても負担になりにくい約52×102×10mmのスリム筐体で、毎日の持ち運びが苦になりません。"},{"title":"USB-C＆USB-A デュアル出力ポート","detail":"最新のUSB-Cケーブルはもちろん、従来のUSB-Aケーブルやワイヤレスイヤホン充電にもそのまま対応できます。"},{"title":"多重安全保護回路搭載","detail":"過充電・過放電・過電流・ショートを防ぐ保護ICを内蔵し、国内電気用品安全法（PSE）基準に適合しています。"}]', '["MIZUNO MB-5000 本体","充電用USBケーブル（約25cm）","取扱説明書兼保証書"]',
  0, 5
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p06-usbc', 'MZ-C30-10B', 'MIZUNO', 'USB3.0 Type-Cケーブル', 'MIZUNO USB 3.0 TYPE-C CABLE 1.0m / 60W (MZ-C30-10B)',
  'PC周辺機器・記録メディア', 780, '2024-05-24', 165,
  '/images/products/p06-usbc/01.webp', '[{"url":"/images/products/p06-usbc/01.webp","label":"メイン"},{"url":"/images/products/p06-usbc/02.webp","label":"スペック"},{"url":"/images/products/p06-usbc/03.webp","label":"特長・利点"},{"url":"/images/products/p06-usbc/04.webp","label":"外観写真"}]', 'USB3.0（最大5Gbps）データ転送＆最大60W（20V/3A）PD急速充電対応。高耐久ナイロン編組 1.0m Type-Cケーブル。',
  '最大5GbpsのUSB3.0高速データ転送と、最大60W（20V/3A）のUSB Power Delivery急速充電を1本でこなす高耐久Type-C to Type-Cケーブル（型番：MZ-C30-10B）です。外皮には絡まりにくく断線に強い高密度ナイロン編組を採用。スマートフォン・タブレット・ノートPC・ポータブルSSD・ポータブルDACなど幅広い機器の接続に活躍します。', '充電専用USB2.0ケーブルと異なりUSB3.0高速通信ラインを備えているため、SSDのデータ転送から60W充電までケーブルを迷わず使い回せる仕様にしています。',
  '[{"code":"MZC30-10B","label":"ブラック 1.0m（USB3.0 / 60W）","hex":"#1B1C1E","stock":165}]', '[{"label":"ブランド / 型番","value":"MIZUNO / MZ-C30-10B"},{"label":"コネクタ形状","value":"USB Type-C（オス）— USB Type-C（オス）"},{"label":"転送規格 / 速度","value":"USB3.0（USB 3.2 Gen1）/ 最大5Gbps"},{"label":"最大給電出力","value":"最大60W（20V / 3A）USB PD対応"},{"label":"ケーブル長","value":"1.0m"},{"label":"被覆素材","value":"高耐久ナイロン編組"}]', '["コネクタ根元を鋭角に強く折り曲げた状態での使用はお避けください。","100W超の給電が必要な大型ゲーミングノートPCには別途eMarker搭載100W以上対応ケーブルをご使用ください。"]',
  '[{"title":"USB3.0（5Gbps）データ転送と60W PD両対応","detail":"充電だけでなく外付けSSDやカメラからの高速データ転送にも使えるため、デスク周りや持ち運びケーブルの本数を減らせます。"},{"title":"断線しにくく絡みにくいナイロン編組外皮","detail":"屈曲耐性に優れたナイロンメッシュと補強ブッシュにより、毎日の抜き差しやカバン内での収納にも耐える設計です。"},{"title":"扱いやすい1.0mレングス","detail":"デスク上の配線からモバイルバッテリー接続まで余りすぎず短すぎない標準1.0mサイズです。"}]', '["MIZUNO USB3.0 Type-Cケーブル 1.0m（MZ-C30-10B）× 1"]',
  0, 6
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p07-hx100a', 'TB-HX100A', 'TBell', 'TBell HX 100A', 'TBell HX 100A WIRELESS HEADPHONES (LDAC / 80H)',
  'オーディオ', 12800, '2025-02-14', 9,
  '/images/products/p07-hx100a/01.webp', '[{"url":"/images/products/p07-hx100a/01.webp","label":"メイン"},{"url":"/images/products/p07-hx100a/02.webp","label":"スペック"},{"url":"/images/products/p07-hx100a/03.webp","label":"特長・利点"},{"url":"/images/products/p07-hx100a/04.webp","label":"外観写真"}]', '25mm高解像度振動板・Bluetooth 6.1・LDACハイレゾ対応・大容量2100mAhで約80時間連続再生を誇るTBell旗艦ワイヤレスヘッドホン。',
  '長時間リスニングと高解像度サウンドを両立するために設計された、TBellのフラッグシップワイヤレスヘッドホン「HX 100A」です。応答性に優れる25mm精密振動板と最新Bluetooth 6.1チップ、さらにハイレゾ相当伝送を可能にするLDACコーデックに対応。大容量2100mAhバッテリーの搭載により最大約80時間の連続再生を実現し、充電の手間を気にせず音楽や作業に没頭できます。', '軽量なオンイヤー〜コンパクトハウジング構造と低反発イヤーパッドにより、眼鏡着用時でも側圧による疲れを抑制。中低域の量感とボーカルの抜けの良さをバランス良くチューニングしています。',
  '[{"code":"TBHX100A-BK","label":"マットブラック（LDAC / 約80時間再生）","hex":"#1B1B1D","stock":9}]', '[{"label":"ブランド / 型番","value":"TBell / HX 100A"},{"label":"ドライバーユニット","value":"25mm ダイナミック振動板"},{"label":"Bluetooth規格","value":"Bluetooth 6.1"},{"label":"対応コーデック","value":"SBC / AAC / LDAC"},{"label":"内蔵バッテリー容量","value":"2100mAh"},{"label":"連続再生時間","value":"最大約80時間（音量・コーデックにより変動）"},{"label":"充電端子","value":"USB Type-C"},{"label":"認証","value":"技適マーク取得済（電波法技術基準適合）"}]', '["イヤーパッド表面の皮脂や汗は、使用後に乾いた柔らかい布で軽く拭き取ってください。","LDAC 990kbps接続時は通信環境により音切れが発生する場合があります。満員電車等では接続優先モードまたはAACをご使用ください。"]',
  '[{"title":"約80時間の圧倒的ロングバッテリー（2100mAh）","detail":"毎日2時間使っても約1ヶ月以上充電不要な2100mAh大容量セルを内蔵。長期出張や旅行でも充電ケーブルを気にせず携行できます。"},{"title":"LDACコーデック × Bluetooth 6.1 高音質伝送","detail":"SBC比約3倍の情報量を伝送できるLDACに対応し、25mm高応答ドライバーの繊細な倍音や立体的な定位を引き出します。"},{"title":"疲れにくい装着バランスと直感的な物理ボタン","detail":"誤操作しやすいタッチパネルではなく確実な物理ボタンを採用し、手元を見ずに音量・曲送り操作が可能です。"}]', '["TBell HX 100A ヘッドホン本体","USB Type-C 充電ケーブル","専用キャリングポーチ","取扱説明書兼1年保証書"]',
  1, 7
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p08-phece10000', 'PH-PB100-SS', 'Phece', 'Phece 半固体電池10000mAh', 'Phece SEMI-SOLID STATE POWER BANK 10000mAh (PB100-SS)',
  '電源・バッテリー', 3980, '2025-07-10', 36,
  '/images/products/p08-phece10000/01.webp', '[{"url":"/images/products/p08-phece10000/01.webp","label":"メイン"},{"url":"/images/products/p08-phece10000/02.webp","label":"スペック"},{"url":"/images/products/p08-phece10000/03.webp","label":"特長・利点"},{"url":"/images/products/p08-phece10000/04.webp","label":"外観写真"}]', '次世代・半固体電池セル採用の10000mAhモバイルバッテリー（PB100-SS）。高い熱安定性・最大22.5W急速出力・約195g。',
  '従来の液体電解質リチウムイオン電池と比べ、発火・膨張リスクを大幅に低減した次世代「半固体電池」セルを採用するPheceのモバイルバッテリー（型番：PB100-SS）です。実用性の高い10000mAh容量と最大22.5WのUSB-C / USB-A急速出力を備えながら、厚さ約16mm・質量約195gのスリムサイズを実現。日々の通勤から防災備蓄、航空機内への持ち込みまで高い安心感を提供します。', '近年のモバイルバッテリー発火事故への不安に応えるため、安全性とサイクル寿命を重視した半固体電解質セル採用モデルを主力として選定しました。',
  '[{"code":"PHPB100SS-SL","label":"マットグレー / 半固体電池 10000mAh","hex":"#5A5D63","stock":36}]', '[{"label":"ブランド / 型番","value":"Phece / PB100-SS"},{"label":"電池種別","value":"半固体リチウム電池（高安全・長寿命設計）"},{"label":"容量","value":"10000mAh"},{"label":"入力","value":"USB Type-C：5V/2A・9V/2A"},{"label":"出力","value":"USB Type-C / USB-A（最大22.5W）"},{"label":"外形寸法 / 質量","value":"約 148 × 68.5 × 16 mm / 約195g"},{"label":"安全規格","value":"PSE適合・各種国際安全認証取得"}]', '["高い安全性を備えた半固体電池ですが、火気付近・極端な高温環境での放置や強い圧迫・分解は行わないでください。","航空機搭乗時は預け入れ手荷物に入れず、機内持ち込み手荷物として携行してください。"]',
  '[{"title":"膨張・熱暴走リスクを抑える次世代「半固体電池」","detail":"可燃性の液体電解質を大幅に削減した半固体構造により、高温時や衝撃時の熱安定性と長期サイクル耐性を高めています。"},{"title":"最大22.5W出力・USB-C＆USB-A対応","detail":"スマートフォンの急速充電に十分な最大22.5W出力に対応し、2ポート併用での同時充電も可能です。"},{"title":"10000mAhで約195g・薄さ16mm","detail":"安全性の高い半固体セルでありながら、一般的な10000mAhモデルと同等クラスの軽さと持ちやすさを維持しています。"}]', '["Phece PB100-SS 本体","USB-C to C 充電ケーブル（約30cm）","取扱説明書兼1年保証書"]',
  1, 8
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p09-gps', 'MZ-GPS01', 'MIZUNO', 'GPS追跡装置', 'MIZUNO 4G LTE COMPACT GPS TRACKER (MZ-GPS01)',
  'PC周辺機器・記録メディア', 5980, '2025-04-18', 28,
  '/images/products/p09-gps/01.webp', '[{"url":"/images/products/p09-gps/01.webp","label":"メイン"},{"url":"/images/products/p09-gps/02.webp","label":"スペック"},{"url":"/images/products/p09-gps/03.webp","label":"特長・利点"},{"url":"/images/products/p09-gps/04.webp","label":"外観写真"}]', 'GPS測位・4G LTE通信・大容量5000mAh（待受約30日）・IP67防水防塵・内蔵強力磁石で簡単設置の小型GPSトラッカー。',
  '車両・バイク・自転車・建設機材・業務用スーツケースなどの盗難対策や動態管理に活躍する、MIZUNOの小型GPSトラッカー（型番：MZ-GPS01）です。GPS測位と4G LTE通信によりリアルタイムな位置確認が可能。5000mAhの大容量バッテリーで待受約30日を実現し、IP67等級の防水防塵筐体と内蔵強力マグネットにより屋外の金属面にも工具不要で設置できます。', '防水性能（IP67）とマグネット固定力を重視し、雨天時の車両下部や屋外機材でも故障しにくいタフな密閉設計を採用しています。',
  '[{"code":"MZGPS01-BK","label":"ブラック（5000mAh / IP67 / 磁石内蔵）","hex":"#191A1C","stock":28}]', '[{"label":"ブランド / 型番","value":"MIZUNO / MZ-GPS01"},{"label":"測位方式 / 通信方式","value":"GPS測位 / 4G LTE通信"},{"label":"バッテリー容量 / 稼働目安","value":"5000mAh（待受最大約30日）"},{"label":"防水・防塵性能","value":"IP67"},{"label":"取付方法","value":"内蔵強力マグネット取付対応"},{"label":"外形寸法 / 質量","value":"約 80 × 50 × 20 mm / 約150g"},{"label":"適合・注意事項","value":"技適取得済 / 別途データ通信用nanoSIMをご用意ください"}]', '["正当な所有者管理・防犯・業務管理の目的にのみご使用ください（法令・プライバシーに反する利用は厳禁です）。","防水キャップをしっかり閉じた状態でご使用ください。"]',
  '[{"title":"内蔵強力マグネット＆IP67防水防塵","detail":"金属フレームへ工具なしで確実に吸着でき、雨天走行や粉塵環境でも動作するIP67密閉構造を採用しています。"},{"title":"5000mAhバッテリーによる最大約30日待受","detail":"頻繁な充電作業を減らす大容量バッテリーを内蔵し、移動検知時のみ送信する省電力モードにも対応します。"},{"title":"4G LTE通信対応で広域エリアをカバー","detail":"3G停波後も安心して運用できる4G LTE通信モジュールを搭載し、都市部から郊外まで安定した測位通知が可能です。"}]', '["MIZUNO MZ-GPS01 本体","USB充電ケーブル","日本語設定マニュアル兼保証書"]',
  0, 9
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p10-ht210a', 'TB-HT210A', 'TBell', 'TBell HT-210A', 'TBell HT-210A PORTABLE USB-C DAC (32bit/384kHz)',
  'オーディオ', 4480, '2025-05-22', 31,
  '/images/products/p10-ht210a/01.webp', '[{"url":"/images/products/p10-ht210a/01.webp","label":"メイン"},{"url":"/images/products/p10-ht210a/02.webp","label":"スペック"},{"url":"/images/products/p10-ht210a/03.webp","label":"特長・利点"},{"url":"/images/products/p10-ht210a/04.webp","label":"外観写真"}]', '最大32bit/384kHzハイレゾ対応・USB Type-C接続の超軽量18gポータブルDAC（3.5mmステレオミニ出力）。',
  'スマートフォンやノートPCのUSB Type-Cポートに挿すだけで、有線イヤホン・ヘッドホンの音質を大幅に引き上げるTBellのポータブルDAC（型番：HT-210A）です。最大32bit/384kHzのハイレゾPCM音源に対応し、PC内蔵ヘッドホン端子のホワイトノイズを抑えたクリアな定位と力強い駆動力を実現。約60×18×10mm・質量約18gのアルミ筐体で、Windows / macOS / iOS / Androidにドライバ不要で対応します。', '安価な変換アダプタと一線を画す低ノイズ設計と高剛性メタル筐体を採用。有線イヤホンのポテンシャルを手軽に引き出せるエントリー〜中級機として仕上げました。',
  '[{"code":"TBHT210A-GY","label":"ガンメタルグレー（3.5mm出力 / 18g）","hex":"#43464B","stock":31}]', '[{"label":"ブランド / 型番","value":"TBell / HT-210A"},{"label":"入力インターフェース","value":"USB Type-C"},{"label":"出力端子","value":"3.5mm ステレオミニジャック"},{"label":"最大対応フォーマット","value":"PCM 最大 32bit / 384kHz"},{"label":"対応OS","value":"Windows / macOS / iOS / Android"},{"label":"外形寸法 / 質量","value":"約 60 × 18 × 10 mm / 約18g"}]', '["接続直後は端末側の音量が最大になっていないかご確認のうえ再生を開始してください。","高出力再生時は本体アルミ筐体がわずかに温かくなりますが正常な放熱動作です。"]',
  '[{"title":"32bit / 384kHz ハイレゾ音源ネイティブ対応","detail":"Apple MusicロスレスやAmazon Music HDなどのハイレゾストリーミング音源を劣化なく3.5mm有線イヤホンへ出力します。"},{"title":"約18gアルミ削り出しシールド筐体","detail":"スマートフォンからの電磁ノイズ干渉を低減するアルミボディを採用し、無音時のサーッというホワイトノイズを徹底抑制。"},{"title":"マルチOS対応・ドライバレス設計","detail":"USB Type-C搭載のiPhone・Android・iPad・Windows・Macに挿すだけですぐに認識し、Web会議から音楽制作モニタリングまで活躍します。"}]', '["TBell HT-210A ポータブルDAC本体","取扱説明書兼1年保証書"]',
  0, 10
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p11-nozia50', 'NZ-BD50-25S', 'NOZIA', 'NOZIA BD-R 50GB 25枚入り', 'NOZIA BD-R DL 50GB 25-DISC SPINDLE (NZ-BD50-25S)',
  'PC周辺機器・記録メディア', 3980, '2024-07-05', 48,
  '/images/products/p11-nozia50/01.webp', '[{"url":"/images/products/p11-nozia50/01.webp","label":"メイン"},{"url":"/images/products/p11-nozia50/02.webp","label":"スペック"},{"url":"/images/products/p11-nozia50/03.webp","label":"特長・利点"},{"url":"/images/products/p11-nozia50/04.webp","label":"外観写真"}]', '日本製・片面2層50GB BD-R 25枚スピンドル（NZ-BD50-25S）。最大6倍速記録・インクジェットプリンタ対応ホワイトレーベル。',
  '大切なテレビ番組の長期アーカイブや大容量データバックアップに安心の、国内生産（MADE IN JAPAN）片面2層50GB BD-R 25枚スピンドルパック（型番：NZ-BD50-25S）です。最大6倍速記録に対応し、安定したエラーレート特性とハードコート保護層により長期保存に強い品質を実現。レーベル面はインクジェットプリンタ対応のつやなしホワイト仕様です。', '記録メディアは書き込み失敗や数年後の読み込み不能が最大のストレスとなるため、日本製ハードコート採用の信頼性重視ロットを取り扱っています。',
  '[{"code":"NZBD50-25S","label":"25枚スピンドル（50GB / 1-6倍速 / 日本製）","hex":"#E6EAEE","stock":48}]', '[{"label":"ブランド / 型番","value":"NOZIA / NZ-BD50-25S"},{"label":"規格 / 記憶容量","value":"BD-R DL（片面2層・1回録画/記録用）/ 50GB"},{"label":"入数 / ケース","value":"25枚入りスピンドルケース"},{"label":"対応倍速","value":"1〜6倍速"},{"label":"レーベル仕様","value":"インクジェットプリンタ対応（ホワイト・つやなし・ワイド印刷）"},{"label":"原産国","value":"日本（MADE IN JAPAN）"}]', '["記録面の指紋・ホコリは中心から外側へ向かって柔らかい不織布で優しく拭き取ってください。","直射日光や高温多湿を避け、スピンドルまたは専用ケースで立てて保管してください。"]',
  '[{"title":"安心のMADE IN JAPAN 品質管理","detail":"国内工場での厳格な記録膜形成・検査工程により、2層目切替時のエラーや焼き損じを極限まで低減しています。"},{"title":"片面2層50GB・最大6倍速高速記録","detail":"高画質なDR録画や4K動画素材のアーカイブも短時間でダビングできる6倍速仕様です。"},{"title":"文字が滲みにくいホワイトマットレーベル","detail":"インクジェット印刷でも油性ペン手書きでも視認性が高く、インデックス管理がしやすい表面仕上げです。"}]', '["NOZIA BD-R 50GB（NZ-BD50-25S）× 25枚スピンドル"]',
  0, 11
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p12-nozia100', 'NR-BR100V10P', 'NOZIA', 'NOZIA BD-R 100GB 10枚入り', 'NOZIA BD-R XL 100GB 10-DISC PACK (NR-BR100V10P)',
  'PC周辺機器・記録メディア', 5480, '2025-01-16', 23,
  '/images/products/p12-nozia100/01.webp', '[{"url":"/images/products/p12-nozia100/01.webp","label":"メイン"},{"url":"/images/products/p12-nozia100/02.webp","label":"スペック"},{"url":"/images/products/p12-nozia100/03.webp","label":"特長・利点"},{"url":"/images/products/p12-nozia100/04.webp","label":"外観写真"}]', '片面3層・大容量100GB（BD-R XL）10枚入りパック（NR-BR100V10P）。1〜4倍速対応・地デジ約12時間30分録画可能。',
  '4K放送番組の長尺録画や1クール分のドラマまとめ保存、RAW写真・動画プロジェクトのコールドバックアップに最適な、NOZIA片面3層100GB BD-R XL 10枚入りパック（型番：NR-BR100V10P）です。1〜4倍速記録に対応し、地デジ約12時間30分・BSデジタル約9時間30分を1枚に収録可能。ディスク交換の手間と収納スペースを大幅に削減します。', '片面3層BD-R XLはドライブ相性が出やすい繊細な規格だからこそ、記録層の安定性と低ジッター品質に定評のあるロットを選定しています。',
  '[{"code":"NRBR100V10P","label":"10枚入り（100GB 片面3層 / 1-4倍速）","hex":"#D6DCE4","stock":23}]', '[{"label":"ブランド / 型番","value":"NOZIA / NR-BR100V10P（NOZIA-BDR100V10）"},{"label":"規格 / 記憶容量","value":"BD-R XL（片面3層・1回録画/記録用）/ 100GB"},{"label":"入数","value":"10枚入り"},{"label":"対応倍速","value":"1〜4倍速"},{"label":"録画時間目安","value":"地上デジタル 約12時間30分 ／ BSデジタル 約9時間30分"},{"label":"対応機器","value":"BDXL規格対応ブルーレイレコーダー・PCドライブ"}]', '["ご使用のレコーダー・PCドライブが「BD-R XL（3層100GB）」規格に対応しているか事前にご確認ください。","3層ディスクは傷やホコリの影響を受けやすいため、取り扱い時はディスク外周のみを持ってください。"]',
  '[{"title":"1枚100GBの圧倒的アーカイブ容量","detail":"1クールの連ドラや長時間の音楽特番、大容量の動画編集素材をディスク1枚にすっきり集約できます。"},{"title":"安定した3層記録膜と1〜4倍速対応","detail":"高密度な3層構造でも層間フォーカス遷移が安定するよう調整されており、再生互換性を確保しています。"},{"title":"長期データ保管のコールドストレージに最適","detail":"HDDやSSDの故障リスクに備えたオフライン・追記不可アーカイブ媒体として信頼性高く運用できます。"}]', '["NOZIA BD-R XL 100GB（NR-BR100V10P）× 10枚入り"]',
  0, 12
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p13-gk8ii', 'AD-GK8II', 'ADRAC', 'ADRAC GK8 II', 'ADRAC GK8 II TRUE WIRELESS EARBUDS (IP68 / BT 6 / 36H)',
  'オーディオ', 5980, '2025-03-08', 44,
  '/images/products/p13-gk8ii/01.webp', '[{"url":"/images/products/p13-gk8ii/01.webp","label":"メイン"},{"url":"/images/products/p13-gk8ii/02.webp","label":"スペック"},{"url":"/images/products/p13-gk8ii/03.webp","label":"特長・利点"},{"url":"/images/products/p13-gk8ii/04.webp","label":"外観写真"}]', '10mm振動板・Bluetooth 6・IP68完全防水防塵・最大36時間再生・超低遅延モード搭載のADRAC GK8 II（ブラック）。',
  '日常の通勤・ランニングから動画視聴・スマホゲームまで全方位で使える、ADRACの第2世代完全ワイヤレスイヤホン「GK8 II」です。迫力とキレを両立する10mmダイナミック振動板に加え、最新Bluetooth 6通信と超低遅延モードを搭載。イヤホン本体は過酷な雨や汗にも耐えるIP68等級の防水防塵仕様で、900mAh充電ケース併用により最大約36時間の長時間再生が可能です。', 'スポーツ・雨天通勤でも故障しにくいIP68防水と、動画・音ゲー時の遅延を抑える低遅延モードをアンダー6,000円で両立した高バランスモデルです。',
  '[{"code":"ADGK8II-BK","label":"ブラック（IP68 / 超低遅延モード）","hex":"#141416","stock":44}]', '[{"label":"ブランド / 型番","value":"ADRAC / GK8 II"},{"label":"ドライバー","value":"10mm ダイナミック振動板"},{"label":"Bluetooth規格","value":"Bluetooth 6"},{"label":"対応コーデック","value":"SBC / AAC"},{"label":"防水・防塵性能","value":"IP68（イヤホン本体）"},{"label":"充電ケース容量 / 再生時間","value":"900mAh / 最大約36時間（ケース併用）"},{"label":"機能 / カラー","value":"超低遅延モード搭載 / BLACK"},{"label":"認証","value":"技適マーク取得済"}]', '["IP68防水はイヤホン本体のみ対象です（充電ケースは非防水のため水濡れにご注意ください）。","水洗い・発汗後は充電接点の水分を完全に拭き取ってからケースへ収納してください。"]',
  '[{"title":"IP68等級の最高水準防水・防塵性能","detail":"ゲリラ豪雨での帰宅やランニング時の大量の汗でも故障しにくく、使用後に軽く水洗いできるタフな設計です。"},{"title":"映像と音のズレを抑える超低遅延モード","detail":"ワンタップで切替できる超低遅延モードにより、YouTube視聴やリズムゲーム・FPSプレイでも違和感の少ない同期を実現。"},{"title":"900mAh大容量ケース × 最大36時間再生","detail":"ケース込み約36時間のタフなスタミナで、出張や旅行の間も充電切れの不安を大きく減らします。"}]', '["ADRAC GK8 II イヤホン本体（左右）","充電ケース（900mAh）","イヤーピース（S / M / L）","USB Type-C充電ケーブル","取扱説明書兼保証書"]',
  1, 13
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p14-speaker', 'MM-MPS200', 'MOMEN', 'MOMEN ポータブルスピーカー', 'MOMEN PORTABLE BLUETOOTH SPEAKER 20W (MPS-200)',
  'オーディオ', 6480, '2025-06-12', 27,
  '/images/products/p14-speaker/01.webp', '[{"url":"/images/products/p14-speaker/01.webp","label":"メイン"},{"url":"/images/products/p14-speaker/02.webp","label":"スペック"},{"url":"/images/products/p14-speaker/03.webp","label":"特長・利点"},{"url":"/images/products/p14-speaker/04.webp","label":"外観写真"}]', '生成りファブリック×ウォールナット調の上質な筐体。最大20W出力・Bluetooth 5.3・約18時間再生・IPX7防水のMPS-200。',
  'リビングや書斎のインテリアに自然に溶け込む、生成りファブリックとウォールナット調トリムを組み合わせたMOMENのポータブルBluetoothスピーカー（型番：MPS-200）です。コンパクトながら余裕ある20W出力とパッシブラジエーター設計により、小音量でも豊かな低音と温かみのある中音域を再生。IPX7防水と約18時間のロングバッテリーにより、キッチン・バスルーム・ベランダ・キャンプまで場所を選ばず音楽を楽しめます。', 'いかにもガジェット然とした黒いスピーカーではなく、木製家具や観葉植物の隣にそのまま置ける佇まいと、屋外でも気兼ねなく使えるIPX7防水性能を融合させています。',
  '[{"code":"MMMPS200-WN","label":"生成りファブリック × ウォールナット","hex":"#8B6F56","stock":27}]', '[{"label":"ブランド / 型番","value":"MOMEN / MPS-200"},{"label":"最大出力","value":"20W"},{"label":"Bluetooth規格","value":"Bluetooth 5.3"},{"label":"連続再生時間","value":"最大約18時間（中音量目安）"},{"label":"防水性能","value":"IPX7"},{"label":"充電端子","value":"USB Type-C"},{"label":"外形寸法 / 質量","value":"約 220 × 70 × 65 mm / 約680g"},{"label":"認証","value":"技適マーク取得済"}]', '["水場で使用する際は背面USB-C端子部の防水ゴムカバーをしっかり閉じてください。","布製グリルが濡れた場合は軽く振って水を切り、風通しの良い場所で自然乾燥させてください。"]',
  '[{"title":"家具に馴染む生成りファブリック×木調デザイン","detail":"リビングボードやダイニングテーブルに常設しても生活感を損なわない、温かみのある異素材コンビネーションを採用。"},{"title":"余裕のある20W出力とクリアな音場","detail":"BGMとしての小音量再生からアウトドアでの広がりのある再生まで歪みを抑えた自然なサウンドを奏でます。"},{"title":"IPX7防水 × 最大18時間バッテリー","detail":"キッチンでの料理中や急な雨のキャンプ場でも安心して使え、1回の充電で週末のアウトドアを丸ごとカバーします。"}]', '["MOMEN MPS-200 スピーカー本体","USB Type-C充電ケーブル","取扱説明書兼1年保証書"]',
  1, 14
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p15-mic', 'MM-CM200', 'MOMEN', 'MOMEN マイク', 'MOMEN USB CONDENSER MICROPHONE (CM-200)',
  'オーディオ', 4480, '2025-03-28', 34,
  '/images/products/p15-mic/01.webp', '[{"url":"/images/products/p15-mic/01.webp","label":"メイン"},{"url":"/images/products/p15-mic/02.webp","label":"スペック"},{"url":"/images/products/p15-mic/03.webp","label":"特長・利点"},{"url":"/images/products/p15-mic/04.webp","label":"外観写真"}]', '単一指向性（カーディオイド）・20Hz–20kHz・48kHz/16bit USB Type-C接続コンデンサーマイク（CM-200）。安定台座付き。',
  'Web会議・ゲーム通話・配信・ポッドキャスト収録の音声品質を一気に高める、MOMENのUSBコンデンサーマイク（型番：CM-200）です。正面の声を的確に捉えて背面の環境ノイズを抑える単一指向性（カーディオイド）カプセルを採用。φ120mmの安定感あるデスクスタンド一体型で、付属の2.0m USB Type-C to AケーブルをPCへ繋ぐだけでドライバ不要ですぐに使用できます。', 'マイクアームを別途買わなくてもデスク上にポンと置いてすぐ高音質収録を始められる実用性と、金属メッシュの堅牢な作りを重視しています。',
  '[{"code":"MMCM200-BK","label":"マットブラック（卓上スタンド一体型）","hex":"#202225","stock":34}]', '[{"label":"ブランド / 型番","value":"MOMEN / CM-200"},{"label":"マイク方式 / 指向性","value":"エレクトレットコンデンサー / 単一指向性（カーディオイド）"},{"label":"周波数特性 / 感度","value":"20Hz – 20kHz / -36dB"},{"label":"サンプリングレート","value":"48kHz / 16bit"},{"label":"接続端子","value":"USB Type-C（Type-C to A ケーブル 2.0m付属）"},{"label":"外形寸法 / 質量","value":"φ46 × H178 mm（台座 φ120mm） / 約420g"},{"label":"対応OS","value":"Windows 10以降 / macOS 11以降"}]', '["コンデンサーマイクは湿気に弱いため、多湿環境での保管はお避けください。","吹かれ音（ポップノイズ）が気になる場合はマイク正面から15〜20cm離して斜めに話すとクリアに収音できます。"]',
  '[{"title":"正面の声を明瞭に捉えるカーディオイド指向性","detail":"キーボードの打鍵音や背後の生活音を拾いにくく、会議相手や視聴者へクリアな声質を届けます。"},{"title":"約420gの低重心φ120mm卓上スタンド","detail":"デスク上のわずかな振動でも倒れにくく、省スペースで設置できる安定設計です。"},{"title":"USBプラグ＆プレイ＆2.0mロングケーブル","detail":"オーディオインターフェース不要でPCに直結可能。2.0mケーブルでデスクトップPC背面からの配線も余裕です。"}]', '["MOMEN CM-200 コンデンサーマイク本体（台座付き）","USB Type-C to Aケーブル（2.0m）","取扱説明書兼1年保証書"]',
  0, 15
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p16-mzit-sd128', 'MZ-SD128-U2', 'MZIT', 'MZIT SDカード128GB', 'MZIT SDXC UHS-II V30 128GB (200MB/s)',
  'PC周辺機器・記録メディア', 5480, '2025-08-05', 41,
  '/images/products/p16-mzit-sd128/01.webp', '[{"url":"/images/products/p16-mzit-sd128/01.webp","label":"メイン"},{"url":"/images/products/p16-mzit-sd128/02.webp","label":"スペック"},{"url":"/images/products/p16-mzit-sd128/03.webp","label":"特長・利点"},{"url":"/images/products/p16-mzit-sd128/04.webp","label":"外観写真"}]', 'UHS-II・V30対応 128GB SDXCカード。最大読込200MB/s・最大書込130MB/sで4K動画撮影やRAW連写に対応。',
  'ミラーレス一眼カメラでの4K動画撮影や高画素RAW連写、PCへの高速データ取り込みを支えるMZITの128GB SDXCカードです。UHS-IIインターフェースおよびビデオスピードクラスV30に対応し、最大読込200MB/s・最大書込130MB/sの高速転送を実現。撮影現場でのバッファ解放待ちやバックアップ時間を大幅に短縮します。', '高解像度カメラの撮影データ消失を防ぐため、温度耐性と連続書き込み安定性を重視したUHS-II規格カードを選定しました。',
  '[{"code":"MZSD128U2","label":"128GB（SDXC UHS-II / V30）","hex":"#283B54","stock":41}]', '[{"label":"ブランド","value":"MZIT"},{"label":"容量 / 規格","value":"128GB / SDXC UHS-II"},{"label":"ビデオスピードクラス","value":"V30（4K動画撮影対応）"},{"label":"最大読込速度","value":"200MB/s"},{"label":"最大書込速度","value":"130MB/s"},{"label":"互換性","value":"UHS-II対応機器（UHS-I機器でも下位互換動作）"}]', '["最大速度（200MB/s・130MB/s）を引き出すにはUHS-II対応カメラ・カードリーダーが必要です。","大切な撮影データは撮影後に必ずPCや外部ストレージへ二重バックアップしてください。"]',
  '[{"title":"最大読込200MB/s・書込130MB/sのUHS-II高速性能","detail":"連写後の書き込み待ち時間を短縮し、数百枚のRAW写真も短時間でPCへ取り込めます。"},{"title":"V30対応で4K高ビットレート動画も安定記録","detail":"最低保証書き込み速度30MB/sをクリアするV30準拠により、長尺の4K動画撮影でもコマ落ちを防ぎます。"},{"title":"UHS-I機器でも使える高い下位互換性","detail":"UHS-II非対応カメラやノートPC内蔵スロットでも標準速度でそのまま利用可能です。"}]', '["MZIT SDXCカード 128GB 本体","保護用クリアプラケース"]',
  0, 16
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p17-mizt-msd512', 'MZ-MSD512-U3', 'MIZT', 'MIZT マイクロSDカード512GB', 'MIZT microSDXC UHS-I U3 V30 512GB (100MB/s)',
  'PC周辺機器・記録メディア', 6480, '2025-08-05', 112,
  '/images/products/p17-mizt-msd512/01.webp', '[{"url":"/images/products/p17-mizt-msd512/01.webp","label":"メイン"},{"url":"/images/products/p17-mizt-msd512/02.webp","label":"スペック"},{"url":"/images/products/p17-mizt-msd512/03.webp","label":"特長・利点"},{"url":"/images/products/p17-mizt-msd512/04.webp","label":"外観写真"}]', '大容量512GB microSDXC（UHS-I / U3 / V30）。最大読込100MB/s・最大書込90MB/sで携帯ゲーム機・Android・Raspberry Piに最適。',
  '携帯ゲーム機のダウンロードソフト保存、アクションカメラの4K収録、Androidスマートフォンやタブレットの容量拡張、さらにはRaspberry PiのOSストレージまで幅広く対応するMIZT 512GB microSDXCカードです。UHS-I / U3 / V30規格に準拠し、最大読込100MB/s・最大書込90MB/sの安定した読み書きを実現しています。', '512GBクラスで発生しがちな書き込み速度の極端な低下を抑えるため、最大書込90MB/s・V30準拠の信頼性モデルを採用しています。',
  '[{"code":"MZMSD512U3","label":"512GB（microSDXC / U3 / V30）","hex":"#2A3A4A","stock":112}]', '[{"label":"ブランド","value":"MIZT"},{"label":"容量 / 規格","value":"512GB / microSDXC UHS-I"},{"label":"スピードクラス","value":"U3 / V30 / Class 10"},{"label":"最大読込速度","value":"100MB/s"},{"label":"最大書込速度","value":"90MB/s"},{"label":"主な用途","value":"ゲーム機・スマートフォン・アクションカメラ・Raspberry Pi・ドラレコ"}]', '["データの破損を防ぐため、機器の電源を切るか「安全な取り外し」操作を行ってからカードを抜き差ししてください。","microSDXC非対応の旧式機器（最大32GBまで対応の機器等）ではご利用いただけません。"]',
  '[{"title":"大容量512GBでゲームも4K動画も余裕保存","detail":"容量不足によるデータ削除の手間を減らし、長旅のアクションカメラ収録や大型ゲームタイトルをまとめて持ち歩けます。"},{"title":"書込最大90MB/s・U3/V30の高速レスポンス","detail":"読み込みだけでなく書き込み速度も高水準のため、大容量データの転送やゲームのインストール時間が短縮されます。"},{"title":"Raspberry PiやAndroid端末とも高相性","detail":"同ストア取扱いのRaspberry Pi 4 8GBのブート・ストレージ媒体としても快適にご利用いただけます。"}]', '["MIZT microSDXCカード 512GB 本体","SD変換アダプタ"]',
  0, 17
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p18-raspi4-8gb', 'RPI4-8GB', 'Raspberry Pi', 'Raspberry Pi 4 8GB', 'Raspberry Pi 4 Model B 8GB LPDDR4',
  'PC周辺機器・記録メディア', 10800, '2024-04-20', 7,
  '/images/products/p18-raspi4-8gb/01.webp', '[{"url":"/images/products/p18-raspi4-8gb/01.webp","label":"メイン"},{"url":"/images/products/p18-raspi4-8gb/02.webp","label":"スペック"},{"url":"/images/products/p18-raspi4-8gb/03.webp","label":"特長・利点"},{"url":"/images/products/p18-raspi4-8gb/04.webp","label":"外観写真"}]', '8GB LPDDR4メモリ・BCM2711 4コア1.8GHz・デュアル4K micro HDMI・Gigabit Ethernet・40ピンGPIO搭載の定番シングルボードPC。',
  'ホームサーバー構築、Dockerコンテナ運用、IoTプロトタイピング、電子工作・プログラミング学習まで幅広く支持される定番シングルボードコンピュータ「Raspberry Pi 4 Model B（8GBモデル）」です。Broadcom BCM2711クアッドコアCortex-A72（1.8GHz）と余裕の8GB LPDDR4メモリを搭載。Wi-Fi 802.11ac・Bluetooth 5.0・ギガビットEthernet・USB 3.0×2・デュアル4K出力micro HDMI・40ピンGPIOを備えています。', '国内技適取得済みの正規流通ボードを静電気防止袋・保護化粧箱にて出荷。電源アダプタやmicroSDカード（MIZT 512GB等）と組み合わせてすぐ開発を始められます。',
  '[{"code":"RPI4B-8GB","label":"Model B / 8GB RAM（本体ボード）","hex":"#2E6A4E","stock":7}]', '[{"label":"ブランド / モデル","value":"Raspberry Pi / Raspberry Pi 4 Model B"},{"label":"SoC / CPU","value":"Broadcom BCM2711 Quad-core Cortex-A72 (ARM v8) 64-bit 1.8GHz"},{"label":"メモリ","value":"8GB LPDDR4-3200 SDRAM"},{"label":"ネットワーク / 無線","value":"Gigabit Ethernet / IEEE 802.11ac Wi-Fi (2.4/5GHz) / Bluetooth 5.0"},{"label":"USB / 映像出力","value":"USB 3.0 × 2 / USB 2.0 × 2 / micro HDMI × 2（最大4K出力）"},{"label":"拡張 / 電源","value":"40ピンGPIOヘッダー / USB Type-C（5V/3A推奨）"},{"label":"認証","value":"技適マーク取得済（国内正規流通品）"}]', '["電源は5V/3A（15W以上）を安定供給できるUSB-C電源をご使用ください（電力不足は動作不安定の原因になります）。","連続高負荷運用時はヒートシンクまたは冷却ファン付きケースとの併用を強く推奨します。","静電気対策のうえ基板の端を持って取り扱ってください。"]',
  '[{"title":"余裕の8GBメモリでDocker・自宅サーバーも快適","detail":"Home Assistant、Pi-hole、NAS、軽量Webサーバーなど複数コンテナを同時稼働させてもメモリ不足に陥りにくい8GB版です。"},{"title":"豊富なI/Oと40ピンGPIOによる高い拡張性","detail":"USB 3.0×2ポートによる外付けSSD起動や、センサー・モーターを制御する40ピンGPIOで本格的な電子工作に対応。"},{"title":"デュアル4K micro HDMI＆ギガビット有線LAN","detail":"省電力デスクトップPC代替やデジタルサイネージ用途としても十分な映像・ネットワーク性能を備えます。"}]', '["Raspberry Pi 4 Model B 8GB 本体ボード","安全ガイド（正規パッケージ）"]',
  1, 18
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p19-phece-50w', 'PH-50W4C2A2', 'PHECE', 'PHECE 50W充電器4ポート', 'PHECE 50W 4-PORT GaN CHARGER (PH-50W4C2A2)',
  '電源・バッテリー', 2980, '2025-09-12', 52,
  '/images/products/p19-phece-50w/01.webp', '[{"url":"/images/products/p19-phece-50w/01.webp","label":"メイン"},{"url":"/images/products/p19-phece-50w/02.webp","label":"スペック"},{"url":"/images/products/p19-phece-50w/03.webp","label":"特長・利点"},{"url":"/images/products/p19-phece-50w/04.webp","label":"外観写真"}]', 'GaN採用・合計最大50W・USB-C×2（各最大25W PD）＋USB-A×2（最大18W）の4ポート超小型充電器（約49×41×29mm）。',
  'コンセント1口からスマートフォン・タブレット・ワイヤレスイヤホン・モバイルバッテリーなど最大4台を同時充電できる、PHECEの50W GaN充電器（型番：PH-50W4C2A2）です。次世代窒化ガリウム（GaN）半導体の採用により約49×41×29mmのコンパクトサイズを実現。USB-C×2ポート（各最大25W PD）とUSB-A×2ポート（最大18W）を備え、AC100–240V対応で海外出張・旅行にもそのまま携行できます。', '日常使いで最も需要の高い「スマホ2台＋イヤホン＋時計/バッテリー」を1台で無理なく賄える4ポート構成と、2,980円の導入しやすさを両立しました。',
  '[{"code":"PH50W4C2A2-WH","label":"マットホワイト（合計50W / 4ポート）","hex":"#F0EFEA","stock":52}]', '[{"label":"ブランド / 型番","value":"PHECE / PH-50W4C2A2"},{"label":"合計最大出力","value":"50W（GaN窒化ガリウム採用）"},{"label":"ポート構成","value":"USB Type-C × 2（各最大25W PD）＋ USB-A × 2（最大18W）"},{"label":"入力電源","value":"AC 100-240V 50/60Hz（海外対応）"},{"label":"外形寸法","value":"約 49 × 41 × 29 mm"},{"label":"安全規格","value":"PSE適合・過電流/過電圧/過熱保護"}]', '["複数ポート同時接続時は合計50Wの範囲内で各機器へ自動電力配分されます。","ノートPC（45W〜65W以上要求機種）の急速充電にはMIDOT 120W充電器をおすすめします。"]',
  '[{"title":"USB-C×2・USB-A×2の使い勝手抜群な4ポート","detail":"新旧ケーブルが混在するベッドサイドやホテルのデスクでも、変換なしで4台同時にすっきり充電できます。"},{"title":"GaN採用の約49×41×29mm省スペース設計","detail":"電源タップに挿しても隣のコンセント口と干渉しにくく、出張ポーチの隙間にも楽々収まります。"},{"title":"AC 100–240V グローバル電圧対応","detail":"国内はもちろん、変換プラグと組み合わせれば海外旅行先でも変圧器不要で使用できます。"}]', '["PHECE PH-50W4C2A2 充電器本体","取扱説明書兼1年保証書"]',
  0, 19
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p20-cloken-thermo', 'CL-TH01', 'CLOKEN', 'CLOKEN 高精度温湿度計', 'CLOKEN HIGH-PRECISION DIGITAL THERMO-HYGROMETER (TH-01)',
  'PC周辺機器・記録メディア', 1780, '2025-10-03', 61,
  '/images/products/p20-cloken-thermo/01.webp', '[{"url":"/images/products/p20-cloken-thermo/01.webp","label":"メイン"},{"url":"/images/products/p20-cloken-thermo/02.webp","label":"スペック"},{"url":"/images/products/p20-cloken-thermo/03.webp","label":"特長・利点"},{"url":"/images/products/p20-cloken-thermo/04.webp","label":"外観写真"}]', '温度精度±0.3℃・湿度精度±3%RHの高精度デジタル温湿度計（TH-01）。約W45×H70×D16mmのコンパクト見やすいLCD表示。',
  '室内の空調管理、乾燥・熱中症対策、観葉植物や楽器・カメラ防湿庫のコンディション確認に役立つCLOKENの高精度デジタル温湿度計（型番：TH-01）です。高精度センサーの搭載により温度±0.3℃・湿度±3%RHの高い測定精度を達成。約W45×H70×D16mm・約55gのミニマルな筐体にコントラストの高いデジタルLCDを備え、デスク上でも棚でも邪魔になりません。', '安価な温湿度計にありがちな個体差・表示ズレを抑えるため、温度±0.3℃・湿度±3%RHのキャリブレーション済みセンサー搭載モデルを選定しています。',
  '[{"code":"CLTH01-WH","label":"ホワイト（高精度デジタルLCD）","hex":"#F4F3EE","stock":61}]', '[{"label":"ブランド / 型番","value":"CLOKEN / TH-01"},{"label":"測定範囲","value":"温度：-10〜50℃ ／ 湿度：10〜99%RH"},{"label":"測定精度","value":"温度：±0.3℃ ／ 湿度：±3%RH"},{"label":"表示方式","value":"デジタルLCDディスプレイ"},{"label":"外形寸法 / 質量","value":"約 W45 × H70 × D16 mm / 約55g"},{"label":"電源","value":"単4形乾電池 × 2本（別売）"}]', '["正確な計測のため、エアコンの直風や直射日光が当たる場所を避けて設置してください。","単4形乾電池×2本は別売となります。あらかじめご用意ください。"]',
  '[{"title":"温度±0.3℃・湿度±3%RHの高精度計測","detail":"冬の加湿器運転の目安や夏のエアコン温度管理、ギター・カメラ機材の湿度管理にも信頼できる計測精度を実現。"},{"title":"視認性重視のミニマルLCDデザイン","detail":"余計な装飾を排したくっきり太字の液晶表示により、少し離れた位置からでも瞬時に温湿度を読み取れます。"},{"title":"約55gの省スペースコンパクト設計","detail":"本棚の隙間、ベッドサイド、赤ちゃんの寝室、防湿庫の中まで場所を選ばずすっきりと置けます。"}]', '["CLOKEN TH-01 本体","取扱説明書兼保証書（※単4電池×2本別売）"]',
  0, 20
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p21-amigles-kb', 'AM-KB61J-BK', 'AMIGLES', 'AMIGLES 無線キーボード', 'AMIGLES WIRELESS KEYBOARD JIS 109-KEY (AM-KB61J-BK)',
  'PC周辺機器・記録メディア', 4980, '2025-11-06', 29,
  '/images/products/p21-amigles-kb/01.webp', '[{"url":"/images/products/p21-amigles-kb/01.webp","label":"メイン"},{"url":"/images/products/p21-amigles-kb/02.webp","label":"スペック"},{"url":"/images/products/p21-amigles-kb/03.webp","label":"特長・利点"},{"url":"/images/products/p21-amigles-kb/04.webp","label":"外観写真"}]', '日本語配列109キー・Bluetooth 6.1・連続約60時間駆動・USB-C充電（約2.5時間）・薄型軽量420gの無線キーボード。',
  'テンキーを含む日本語109キー配列を幅約362mm・厚さ約16mmのコンパクトボディに凝縮した、AMIGLESの薄型ワイヤレスキーボード（型番：AM-KB61J-BK）です。最新Bluetooth 6.1による安定した無線接続と、内蔵リチウムイオン電池による約60時間の連続駆動を実現。約420gの軽量設計で、デスクでの表計算作業からカフェや会議室への持ち運びまで快適にこなします。', 'JIS日本語配列と省スペース性の両立を重視し、静音性の高いパンタグラフ調の軽快な打鍵感と約2.5時間のUSB-C充電対応を備えています。',
  '[{"code":"AMKB61J-BK","label":"ブラック（日本語109キー / BT 6.1）","hex":"#1C1D20","stock":29}]', '[{"label":"ブランド / 型番","value":"AMIGLES / AM-KB61J-BK"},{"label":"キー配列","value":"日本語配列（JIS 109キー）"},{"label":"接続方式","value":"Bluetooth 6.1"},{"label":"電源 / 稼働時間","value":"内蔵リチウムイオン電池 / 連続約60時間"},{"label":"充電時間 / 端子","value":"約2.5時間 / USB Type-C"},{"label":"外形寸法 / 質量","value":"約 362 × 138 × 16 mm / 約420g"},{"label":"カラー / 認証","value":"ブラック / 技適マーク取得済"}]', '["キーの隙間のホコリはエアダスター等で定期的に除去してください。","水分がかかると故障の原因となるため、飲料のこぼれにご注意ください。"]',
  '[{"title":"幅362mmに収めた日本語109キー配列","detail":"省スペースでありながら数字入力やファンクション操作も快適に行えるJIS配列を採用し、デスクのマウス可動域を広げます。"},{"title":"Bluetooth 6.1 安定接続＆約60時間スタミナ","detail":"スリープからの復帰もスムーズで、乾電池不要のUSB-C充電（約2.5時間）によりランニングコストを抑えます。"},{"title":"厚さ16mm・約420gのスリムデザイン","detail":"手首の角度が自然になりやすく、PCスリーブと一緒にバッグへ入れて持ち運ぶことも容易です。"}]', '["AMIGLES AM-KB61J-BK キーボード本体","USB Type-C充電ケーブル","日本語取扱説明書兼保証書"]',
  0, 21
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p22-midot-120w', 'MD-120W-3P', 'MIDOT', 'MIDOT 120W充電器', 'MIDOT 120W GaN 3-PORT FAST CHARGER',
  '電源・バッテリー', 5480, '2025-10-18', 14,
  '/images/products/p22-midot-120w/01.webp', '[{"url":"/images/products/p22-midot-120w/01.webp","label":"メイン"},{"url":"/images/products/p22-midot-120w/02.webp","label":"スペック"},{"url":"/images/products/p22-midot-120w/03.webp","label":"特長・利点"},{"url":"/images/products/p22-midot-120w/04.webp","label":"外観写真"}]', '合計最大120W・単ポート最大100W PD出力対応のGaN 3ポート充電器（USB-C×2＋USB-A×1）。ノートPC2台やスマホ同時急速充電に。',
  'ハイスペックノートPCからタブレット・スマートフォンまで3台同時にハイパワー急速充電できる、MIDOTの120W GaN充電器です。USB Type-C×2ポート（単ポート使用時最大100W）とUSB-A×1ポート（最大22.5W）の3ポート構成を採用。窒化ガリウム（GaN）技術による高効率・低発熱設計で、純正ACアダプタの代わりにデスクや出張カバンをこれ1台に集約できます。', '100W級ノートPCとスマートフォンを同時にフルスピード充電できる出力余裕（合計120W）を、5,480円の現実的な価格帯で実現したパワーユーザー向けモデルです。',
  '[{"code":"MD120W3P-BK","label":"マットブラック（合計120W / 3ポート）","hex":"#1B1C1F","stock":14}]', '[{"label":"ブランド","value":"MIDOT"},{"label":"合計最大出力","value":"120W（GaN窒化ガリウム採用）"},{"label":"USB-C出力（×2ポート）","value":"単ポート最大100W（USB PD対応）"},{"label":"USB-A出力（×1ポート）","value":"最大22.5W"},{"label":"同時充電","value":"最大3台同時充電対応（自動電力配分）"},{"label":"安全規格","value":"PSE適合・温度監視/過電流/短絡保護"}]', '["100W出力で充電する場合は、必ず100W（5A / eMarker内蔵）対応のUSB Type-Cケーブルをご使用ください。","高出力充電時は放熱のため布や布団の上での使用を避け、通気の良い場所でご使用ください。"]',
  '[{"title":"単ポート最大100W・合計120Wの圧巻パワー","detail":"MacBook Pro 14/16インチやWindowsワークステーション級のノートPCも純正アダプタ並みの速度で充電できます。"},{"title":"ノートPC＋スマホ＋周辺機器を3台同時充電","detail":"たとえばUSB-C1でノートPCを充電しながら、C2とUSB-Aでスマホとイヤホンを同時に急速充電できる余裕の電力配分。"},{"title":"GaN半導体による高効率・省スペース化","detail":"従来のシリコン充電器と比べて大幅な小型化を実現し、出張時の重い純正ACブロックを置き換えられます。"}]', '["MIDOT 120W 3ポートGaN充電器本体","取扱説明書兼1年保証書"]',
  1, 22
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p23-midot-20000', 'MD-PB200-90W', 'MIDOT', 'MIDOT 20000mAhモバイルバッテリー', 'MIDOT 20000mAh 90W HIGH-OUTPUT POWER BANK',
  '電源・バッテリー', 6480, '2025-11-14', 19,
  '/images/products/p23-midot-20000/01.webp', '[{"url":"/images/products/p23-midot-20000/01.webp","label":"メイン"},{"url":"/images/products/p23-midot-20000/02.webp","label":"スペック"},{"url":"/images/products/p23-midot-20000/03.webp","label":"特長・利点"},{"url":"/images/products/p23-midot-20000/04.webp","label":"外観写真"}]', 'ノートPCも急速充電できる最大90W出力・大容量20000mAh・入力最大65W急速充電対応・約345gのMIDOTモバイルバッテリー。',
  '電源のない新幹線・カフェ・屋外現場でもノートPCをフルスピード稼働させられる、MIDOTの20000mAh・最大90W出力モバイルバッテリーです。USB-CおよびUSB-Aポートを備え、最大90Wの高出力給電と最大65Wの本体急速充電に対応。20000mAhの大容量ながら質量約345gに抑え、落ち着いたオリーブグリーン系のタフなボディで仕事道具としても防災電源としても頼もしい1台です。', '65W入力対応により20000mAhの大容量でも本体満充電の待ち時間を大幅短縮。MIDOT 120W充電器との組み合わせで最強のモバイル電源環境を構築できます。',
  '[{"code":"MDPB200-OL","label":"オリーブグリーン（20000mAh / 最大90W）","hex":"#58604B","stock":19}]', '[{"label":"ブランド","value":"MIDOT"},{"label":"バッテリー容量","value":"20000mAh（約74Wh・機内持ち込み可）"},{"label":"最大出力","value":"最大90W（USB-C / USB-Aポート搭載）"},{"label":"本体入力","value":"USB Type-C 最大65W急速充電対応"},{"label":"質量","value":"約345g"},{"label":"カラー / 適合","value":"オリーブグリーン系 / PSE適合"}]', '["90W出力を使用する場合は100W対応USB Type-Cケーブルをご使用ください。","航空機搭乗時は必ず機内持ち込み手荷物としてお持ち込みください（100Wh未満のため持込可能）。"]',
  '[{"title":"ノートPCを駆動できる最大90Wハイパワー出力","detail":"スマートフォン約4回分の大容量に加え、MacBookやWindowsモバイルPCを外出先で急速充電できます。"},{"title":"最大65W入力で本体充電もスピーディ","detail":"大容量バッテリーの弱点である「本体充電の遅さ」を最大65W PD入力で解決し、短時間で再出動可能です。"},{"title":"約345gの堅牢オリーブグリーン筐体","detail":"20000mAh・90Wクラスとしては取り回しの良い約345g設計。傷が目立ちにくい落ち着いたカラーリングです。"}]', '["MIDOT 20000mAh モバイルバッテリー本体","高出力対応USB-Cケーブル","取扱説明書兼1年保証書"]',
  1, 23
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p24-shera-brush', 'SH-HB01', 'SHERA', 'SHERA ヘアブラシ', 'SHERA OVAL PADDLE HAIR BRUSH (SH-HB01)',
  '生活雑貨・文具', 1280, '2025-05-15', 71,
  '/images/products/p24-shera-brush/01.webp', '[{"url":"/images/products/p24-shera-brush/01.webp","label":"メイン"},{"url":"/images/products/p24-shera-brush/02.webp","label":"スペック"},{"url":"/images/products/p24-shera-brush/03.webp","label":"特長・利点"},{"url":"/images/products/p24-shera-brush/04.webp","label":"外観写真"}]', '天然ゴムクッション＆丸型ナイロンピンで頭皮を優しくほぐす、SHERAオーバルパドルヘアブラシ（SH-HB01）。約110g。',
  '毎日のブラッシングを心地よいスカルプケア時間に変える、SHERAのオーバルパドルヘアブラシ（型番：SH-HB01）です。しなやかに沈み込む天然ゴムクッションと先端が丸いナイロンピンが、絡まった髪を無理なくほどきながら頭皮を優しく刺激します。アイボリー×ローズゴールドの上品な配色と約110gの軽やかなバランスで、朝のスタイリングから夜のブラッシングまで快適に使えます。', 'クッション中央に空気穴を1つ設けることで、ブラッシング時の圧力を柔らかく逃がし、頭皮への負担を軽減する構造を採用しています。',
  '[{"code":"SHHB01-IV","label":"アイボリー × ローズゴールド（SH-HB01）","hex":"#EFEBE2","stock":71}]', '[{"label":"ブランド / 型番","value":"SHERA / SH-HB01"},{"label":"形状","value":"オーバルパドルタイプ"},{"label":"サイズ","value":"全長 約240 × 幅 約80 mm"},{"label":"質量","value":"約110g"},{"label":"素材","value":"本体：ABS樹脂 ／ クッション：天然ゴム ／ ピン：ナイロン丸型ピン"},{"label":"カラー","value":"アイボリー × ローズゴールド"}]', '["クッション面の小さな穴は空気抜きのための仕様です（ピンの抜けではありません）。","水洗い後は空気穴を下に向けて十分に水気を切り、陰干ししてください。ドライヤーの至近距離での熱風はお避けください。"]',
  '[{"title":"ほどよく沈む天然ゴムエアークッション","detail":"空気穴を備えた天然ゴムパッドが頭の丸みに沿って追従し、心地よい弾力でブラッシングできます。"},{"title":"髪を傷めにくい丸型先端ナイロンピン","detail":"ピン先の丸玉加工により頭皮を傷つけにくく、ロングヘアの絡まりもスムーズに整えます。"},{"title":"洗面台に映えるアイボリー×ローズゴールド","detail":"約110gの軽さと握りやすいカーブハンドルで、毎日のケアが楽しくなる上品な佇まいです。"}]', '["SHERA ヘアブラシ（SH-HB01）本体"]',
  0, 24
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p25-shera-hanger', 'SH-HG10', 'SHERA', 'SHERA ハンガー10本セット', 'SHERA BEECH WOOD HANGERS 10-PACK',
  '生活雑貨・文具', 1480, '2025-04-25', 56,
  '/images/products/p25-shera-hanger/01.webp', '[{"url":"/images/products/p25-shera-hanger/01.webp","label":"メイン"},{"url":"/images/products/p25-shera-hanger/02.webp","label":"スペック"},{"url":"/images/products/p25-shera-hanger/03.webp","label":"特長・利点"},{"url":"/images/products/p25-shera-hanger/04.webp","label":"外観写真"}]', '天然木（ブナ材）幅約42cm・厚さ約1.2cm・360度回転フック・耐荷重約5kg/本。ズボンバー付き木製ハンガー10本セット。',
  'クローゼットに美しい統一感をもたらす、天然ブナ材を使用したSHERAの木製ハンガー10本セットです。1本あたり耐荷重約5kgのしっかりした強度を持ちながら、厚さはわずか約1.2cmのスリム設計で収納本数を圧迫しません。360度回転するクロームフックとボトムス用バーを備え、シャツ・ジャケット・コート・スラックスまで幅広く対応します。', '無垢のブナ材に滑らかな面取り加工を施し、ニットやシャツの肩に跡が付きにくいカーブと、SHERAの控えめな焼印ロゴを配しています。',
  '[{"code":"SHHG10-NT","label":"ナチュラルブナ材（10本セット / 幅42cm）","hex":"#D4B087","stock":56}]', '[{"label":"ブランド","value":"SHERA"},{"label":"素材","value":"天然木（ブナ材） / スチールフック"},{"label":"サイズ / 厚さ","value":"幅 約42cm / 厚さ 約1.2cm"},{"label":"内容量","value":"10本セット"},{"label":"フック仕様","value":"360度回転式"},{"label":"耐荷重","value":"約5kg（1本あたり）"}]', '["天然木のため木目や色合いに若干の個体差があります。","濡れた洗濯物を干す用途には適しません（変色・反りの原因となるため乾燥済みの衣類にご使用ください）。"]',
  '[{"title":"耐荷重約5kgの堅牢な天然ブナ材","detail":"冬用の重いウールコートやスーツジャケットを掛けても歪みにくいブナ材を採用しています。"},{"title":"厚さ約1.2cmの省スペース設計","detail":"木製ハンガーの高級感を保ちながら厚みを抑えることで、クローゼットのハンガーパイプを効率良く使えます。"},{"title":"360度回転フック＆ボトムスバー付き","detail":"掛ける向きを選ばない回転フックと、スラックスやストールを一緒に掛けられるバー付きで実用性抜群です。"}]', '["SHERA 天然ブナ材木製ハンガー × 10本"]',
  0, 25
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p26-shera-sponge', 'SH-SP03', 'SHERA', 'SHERA スポンジ3個入り', 'SHERA 2-LAYER KITCHEN SPONGE 3-PACK',
  'キッチン・テーブルウェア', 398, '2024-06-01', 210,
  '/images/products/p26-shera-sponge/01.webp', '[{"url":"/images/products/p26-shera-sponge/01.webp","label":"メイン"},{"url":"/images/products/p26-shera-sponge/02.webp","label":"スペック"},{"url":"/images/products/p26-shera-sponge/03.webp","label":"特長・利点"},{"url":"/images/products/p26-shera-sponge/04.webp","label":"外観写真"}]', 'ポリウレタンフォーム×ナイロン不織布の2層キッチンスポンジ3個入り。約120×70×30mm・耐熱90℃・水切れ泡立ち良好。',
  '毎日の食器洗いを快適にする、SHERAの2層構造キッチンスポンジ3個入りパックです。少量の洗剤でも素早く泡立ち水切れに優れたポリウレタンフォーム層と、鍋やフライパンの焦げ・油汚れをしっかり落とすネイビーのナイロン不織布層を組み合わせました。約120×70×30mmの握りやすいサイズ感と清潔感のあるモノトーン寄りの配色で、シンク周りをすっきり保ちます。', 'すぐへたる安価なスポンジと異なり、適度なコシと通気性を維持するフォーム密度を選定。398円で送料無料ラインの買い足しにも最適な定番日用品です。',
  '[{"code":"SHSP03-NV","label":"ネイビー × アイボリー（3個入り）","hex":"#1C3A63","stock":210}]', '[{"label":"ブランド","value":"SHERA"},{"label":"内容量","value":"3個入り"},{"label":"サイズ（1個）","value":"約 120 × 70 × 30 mm"},{"label":"素材","value":"ポリウレタンフォーム / ナイロン不織布"},{"label":"用途","value":"食器・調理器具・シンク洗い"},{"label":"耐熱温度","value":"90℃"}]', '["テフロン加工フライパンや漆器・傷つきやすいガラスには柔らかいフォーム面をご使用ください。","使用後はよくすすいで水気を切り、風通しの良い場所で乾燥させてください。"]',
  '[{"title":"泡立ち・水切れ抜群の2層構造","detail":"目の粗さとコシのバランスを調整したウレタン層が豊かな泡を作り、すすぎ後の水切れもスピーディです。"},{"title":"汚れが目立ちにくくキッチンに馴染む配色","detail":"派手な蛍光色を避けたネイビー×アイボリーの落ち着いたカラーでシンクの景観を損ねません。"},{"title":"耐熱90℃＆長持ちする高耐久フォーム","detail":"お湯洗いにも耐える耐熱90℃仕様で、へたりにくく最後までしっかり使えます。"}]', '["SHERA キッチンスポンジ × 3個"]',
  0, 26
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p27-shera-sharpener', 'SH-KS01', 'SHERA', 'SHERA 包丁研ぎ機', 'SHERA 2-STAGE DIAMOND KNIFE SHARPENER (SH-KS01)',
  'キッチン・テーブルウェア', 2980, '2025-07-24', 33,
  '/images/products/p27-shera-sharpener/01.webp', '[{"url":"/images/products/p27-shera-sharpener/01.webp","label":"メイン"},{"url":"/images/products/p27-shera-sharpener/02.webp","label":"スペック"},{"url":"/images/products/p27-shera-sharpener/03.webp","label":"特長・利点"},{"url":"/images/products/p27-shera-sharpener/04.webp","label":"外観写真"}]', '手回し式・2段階ダイヤモンド砥石（荒研ぎ#400・仕上げ#1000）搭載の包丁研ぎ機（SH-KS01）。三徳・牛刀・ペティ両刃対応。',
  '砥石での角度合わせが難しい方でも、ガイドに沿って数回通すだけで鋭い切れ味を取り戻せるSHERAの手回し式2段階ダイヤモンド包丁研ぎ機（型番：SH-KS01）です。刃こぼれや鈍りを整える荒研ぎ（#400）と滑らかな刃先を作る仕上げ研ぎ（#1000）の2スロットを搭載。約420gの安定した重量と滑り止めベースにより、キッチンカウンター上で安全に研ぎ作業を行えます。', '簡易シャープナーにありがちな軽さによるブレを防ぐため、約420gのしっかりした重さと2段階ダイヤモンド砥石を採用しています。',
  '[{"code":"SHKS01-BK","label":"マットブラック（2段階ダイヤモンド砥石）","hex":"#232528","stock":33}]', '[{"label":"ブランド / 型番","value":"SHERA / SH-KS01"},{"label":"方式 / 砥石粒度","value":"手回し式・2段階ダイヤモンド砥石（荒研ぎ #400 / 仕上げ #1000）"},{"label":"対応包丁","value":"三徳包丁・牛刀・ペティナイフ（両刃・最大刃渡り210mm）"},{"label":"非対応包丁","value":"片刃（出刃・柳刃）・波刃（パン切り）・セラミック・チタン包丁"},{"label":"外形寸法 / 質量","value":"約 W190 × D55 × H60 mm / 約420g"}]', '["研ぎ終わった包丁は必ず洗剤で洗って金属粉を落としてから調理に使用してください。","本体の丸洗いは避け、研ぎカスを払い落として乾いた布で拭いて保管してください。"]',
  '[{"title":"荒研ぎ#400 × 仕上げ#1000の2段階ダイヤモンド砥石","detail":"切れ味が落ちた包丁を#400で素早く研ぎ起こし、#1000でトマトの皮もスッと入る滑らかな刃先へ整えます。"},{"title":"約420gの安定重量と最適角度ガイド","detail":"初心者でも一定の研ぎ角度を維持しやすく、手元がグラつきにくい安心設計です。"},{"title":"省スペースに収まるスリム形状","detail":"幅190×奥行55mmのスリムボディで、キッチンの引き出しにも無理なく収納できます。"}]', '["SHERA 包丁研ぎ機（SH-KS01）本体","日本語取扱説明書"]',
  0, 27
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p28-shera-sticky', 'SH-ST4C', 'SHERA', 'SHERA 付箋', 'SHERA FULL-ADHESIVE STICKY NOTES 4-COLOR SET',
  '生活雑貨・文具', 698, '2024-11-12', 134,
  '/images/products/p28-shera-sticky/01.webp', '[{"url":"/images/products/p28-shera-sticky/01.webp","label":"メイン"},{"url":"/images/products/p28-shera-sticky/02.webp","label":"スペック"},{"url":"/images/products/p28-shera-sticky/03.webp","label":"特長・利点"},{"url":"/images/products/p28-shera-sticky/04.webp","label":"外観写真"}]', '剥がれにくい「全面のり」タイプの上質紙付箋 4色セット（75×75mm・各50枚・計200枚）。くすみアースカラー4色。',
  'めくれ上がったり剥がれ落ちたりしにくい「全面のり」仕様を採用した、SHERAの75×75mm付箋4色セット（各色50枚・合計200枚）です。セージグリーン・ダスティブルー・テラコッタ・ウォームグレーの落ち着いたニュアンスカラー4色を揃え、ノートやPCモニターの縁、資料の仕分けに美しく調和。万年筆やボールペンでも裏抜けしにくい上質紙を使用しています。', '派手な蛍光色の付箋ではデスクや手帳が散らかって見えるという声に応え、視認性と静かな美しさを両立した4色パレットを厳選しました。',
  '[{"code":"SHST4C-200","label":"4色アソート（75×75mm / 計200枚）","hex":"#8DA18D","stock":134}]', '[{"label":"ブランド","value":"SHERA"},{"label":"サイズ","value":"75 × 75 mm"},{"label":"枚数","value":"各色50枚 × 4色（合計200枚）"},{"label":"カラー","value":"セージグリーン / ダスティブルー / テラコッタ / ウォームグレー"},{"label":"素材 / のり仕様","value":"上質紙 / 全面のりタイプ"},{"label":"用途","value":"メモ・目印・タスク管理・資料整理"}]', '["紙の表面や塗装面によっては強く貼ると剥がしにくい場合があります。目立たない場所で試してからご使用ください。","直射日光や湿気の多い場所での長期保管は粘着性能低下の原因になります。"]',
  '[{"title":"ピタッと密着して浮かない全面のり仕様","detail":"端がくるんと反り返りにくく、手帳の間やファイル表紙に貼ってもバッグ内で剥がれ落ちにくい設計です。"},{"title":"目に優しい4色のニュアンスアースカラー","detail":"色分けによる優先度管理がしやすい4色展開でありながら、デスク上に置いても上品な印象を保ちます。"},{"title":"書き心地の良い上質紙","detail":"鉛筆・油性ボールペン・水性ゲルインキいずれでもインクが弾かれにくく滑らかに書き込めます。"}]', '["SHERA 全面のり付箋 75×75mm（セージグリーン/ダスティブルー/テラコッタ/ウォームグレー 各50枚・計200枚）"]',
  0, 28
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p29-shera-vase', 'SH-VS22', 'SHERA', 'SHERA 花瓶', 'SHERA MATTE CERAMIC VASE (SH-VS22)',
  '生活雑貨・文具', 2480, '2026-01-19', 8,
  '/images/products/p29-shera-vase/01.webp', '[{"url":"/images/products/p29-shera-vase/01.webp","label":"メイン"},{"url":"/images/products/p29-shera-vase/02.webp","label":"スペック"},{"url":"/images/products/p29-shera-vase/03.webp","label":"特長・利点"},{"url":"/images/products/p29-shera-vase/04.webp","label":"外観写真"}]', '柔らかなマット釉の陶器花瓶（SH-VS22）。約直径12×高さ22cm・口径約6cm・質量約680g・内側防水釉で生花もドライフラワーも対応。',
  '土の温もりと柔らかなマット釉の表情を楽しめる、SHERAの陶器フラワーベース（型番：SH-VS22）です。約直径12×高さ22cm、口径約6cmの絶妙なすぼまり形状により、一輪の枝ものから小ぶりな季節の花束、ドライフラワーまで自然とバランス良く生けられます。内側には防水釉を施しており生花の水漏れを防ぎ、約680gの安定感ある自重で倒れにくい設計です。', '陶器ならではの微細な表情とサンドベージュのマット釉薬により、花を生けていない日もオブジェとして空間に静かな佇まいを添えます。',
  '[{"code":"SHVS22-SD","label":"サンドベージュ（マット釉 / 高さ22cm）","hex":"#D2C0A6","stock":8}]', '[{"label":"ブランド / 型番","value":"SHERA / SH-VS22"},{"label":"素材","value":"陶器"},{"label":"サイズ / 口径","value":"約 直径12 × 高さ22 cm ／ 口径 約6cm"},{"label":"質量","value":"約680g"},{"label":"仕上げ","value":"外側：マット釉 ／ 内側：防水釉"},{"label":"用途","value":"生花・枝もの・ドライフラワー"}]', '["陶器の特性上、釉薬の表情・色味・微細な貫入や鉄点には個体差があります。","底面の擦れ傷を防ぐため、繊細な無垢材家具の上ではコースター等の併用をおすすめします。"]',
  '[{"title":"生花も安心の内側防水釉コーティング","detail":"外側は素焼き風のマットな風合いを保ちつつ、内側に防水釉を焼成しているため長期間水を入れても染み出しにくい仕様です。"},{"title":"花が決まりやすい口径約6cmのティアドロップ形状","detail":"口がすぼまっているため、数本の花やユーカリの枝を挿すだけでも広がりすぎず美しく収まります。"},{"title":"680gの低重心で枝ものでも倒れにくい","detail":"重心が低く安定しているため、背の高い枝花を飾っても安心感があります。"}]', '["SHERA 陶器の花瓶（SH-VS22）本体（緩衝箱入り）"]',
  1, 29
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p30-shera-kscissors', 'SH-KS215', 'SHERA', 'SHERA キッチンバサミ', 'SHERA DETACHABLE STAINLESS KITCHEN SHEARS (SH-KS215)',
  'キッチン・テーブルウェア', 1680, '2025-02-07', 49,
  '/images/products/p30-shera-kscissors/01.webp', '[{"url":"/images/products/p30-shera-kscissors/01.webp","label":"メイン"},{"url":"/images/products/p30-shera-kscissors/02.webp","label":"スペック"},{"url":"/images/products/p30-shera-kscissors/03.webp","label":"特長・利点"},{"url":"/images/products/p30-shera-kscissors/04.webp","label":"外観写真"}]', '分解洗浄OK・栓抜き・殻割り機能付きステンレス製キッチンバサミ（SH-KS215）。全長約215mm・刃長約95mm・約125g。',
  '鶏肉の皮や厚みのある昆布、野菜の下ごしらえまで軽い力でスパッと切れるSHERAのステンレス製キッチンバサミ（型番：SH-KS215）です。左右の刃を簡単に取り外せる分解洗浄構造により、支点部分に溜まりがちな肉汁や汚れも隅々まで衛生的に洗えます。滑りにくいABS＋TPEグリップに栓抜き・殻割り機能も備えた実用本位の1本です。', '衛生管理が最重要なキッチンバサミだからこそ、工具不要で大きく開くだけで分解できる安全ジョイント構造と、濡れた手でも滑りにくいTPEグリップを採用しました。',
  '[{"code":"SHKS215-RD","label":"ワインレッド × ステンレス（SH-KS215）","hex":"#8B242B","stock":49}]', '[{"label":"ブランド / 型番","value":"SHERA / SH-KS215"},{"label":"全長 / 刃長","value":"全長 約215mm ／ 刃長 約95mm"},{"label":"質量","value":"約125g"},{"label":"刃部素材","value":"ステンレス鋼（マイクロギザ刃加工）"},{"label":"柄素材","value":"ABS樹脂・TPE（エラストマー）"},{"label":"機能","value":"分解洗浄可能 / 栓抜き / 殻割り"}]', '["分解して洗浄する際は刃先で指を切らないよう十分ご注意ください。","サビを防ぐため、使用後は塩分・水分を洗い流して乾燥させてから組み立てて保管してください。"]',
  '[{"title":"隅々まで洗えるワンタッチ分解洗浄構造","detail":"刃を大きく開くだけで2つに分解でき、生肉や魚を切った後もネジ周りに汚れを残さず清潔に保てます。"},{"title":"食材が逃げにくいステンレス刃＆約125gの安定感","detail":"刃長約95mmのしっかりしたブレードで、滑りやすい鶏皮や厚手の食材パックも軽く切り進めます。"},{"title":"栓抜き・殻割り一体型の握りやすいTPEハンドル","detail":"濡れた手や油のついた手でもしっかり力が伝わるソフトグリップ仕上げです。"}]', '["SHERA キッチンバサミ（SH-KS215）本体"]',
  0, 30
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p31-shera-towel', 'SH-MT05', 'SHERA', 'SHERA マイクロファイバータオル5枚入り', 'SHERA MICROFIBER FACE TOWELS 5-PACK (34x80cm)',
  '生活雑貨・文具', 1480, '2025-01-24', 118,
  '/images/products/p31-shera-towel/01.webp', '[{"url":"/images/products/p31-shera-towel/01.webp","label":"メイン"},{"url":"/images/products/p31-shera-towel/02.webp","label":"スペック"},{"url":"/images/products/p31-shera-towel/03.webp","label":"特長・利点"},{"url":"/images/products/p31-shera-towel/04.webp","label":"外観写真"}]', '高吸水・速乾マイクロファイバータオル5枚入り（約34×80cm・約90g/枚）。ブルーグレー系5色グラデーションセット。',
  '洗顔後や入浴後のヘアドライ、ジム・スポーツ・キッチン周りの拭き上げまでマルチに活躍するSHERAのマイクロファイバーフェイスタオル5枚セットです。ポリエステル80%・ナイロン20%の極細繊維が水分を素早く吸収し、部屋干しでも乾きやすい速乾性を発揮。ブルーグレー系5色のグラデーション配色で、家族や用途ごとの使い分けにも便利です。', '1枚あたり約90gの適度なボリュームと34×80cmの標準フェイスタオル規格により、薄すぎず乾きにくすぎない絶妙なデイリーユース設計を目指しました。',
  '[{"code":"SHMT05-BG","label":"ブルーグレー系5色（34×80cm / 5枚組）","hex":"#5C738A","stock":118}]', '[{"label":"ブランド","value":"SHERA"},{"label":"内容量","value":"5枚入り"},{"label":"サイズ（1枚）","value":"約 34 × 80 cm（フェイスタオル規格）"},{"label":"質量（1枚）","value":"約90g"},{"label":"素材","value":"ポリエステル80%・ナイロン20%"},{"label":"カラー","value":"ブルーグレー系5色セット"}]', '["吸水性を保つため、柔軟剤のご使用は控えるか少量に留めることをおすすめします。","使い始めは単独または同系色と一緒に水洗いしてからご使用ください。乾燥機の高温使用は繊維劣化の原因になります。"]',
  '[{"title":"素早い吸水力と部屋干しに強い速乾性","detail":"お風呂上がりの髪の水気を軽く押さえるだけで吸い取り、梅雨時や冬場の室内干しでも生乾き臭が出にくい速乾仕様です。"},{"title":"使い分けしやすいブルーグレー系5色組","detail":"アイスブルーからチャコール、オフホワイトまで落ち着いた5色セットで、洗面所の印象をすっきりと統一します。"},{"title":"1枚296円の優れたコストパフォーマンス","detail":"毎日気兼ねなく洗い替えられる5枚パックで、家庭用からジム・アウトドア携行まで幅広く活躍します。"}]', '["SHERA マイクロファイバータオル 34×80cm × 5枚（5色各1枚）"]',
  0, 31
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p32-shera-wallet', 'SH-WL02', 'SHERA', 'SHERA 財布', 'SHERA FULL-GRAIN LEATHER BIFOLD WALLET (SH-WL02)',
  '生活雑貨・文具', 4980, '2025-12-04', 17,
  '/images/products/p32-shera-wallet/01.webp', '[{"url":"/images/products/p32-shera-wallet/01.webp","label":"メイン"},{"url":"/images/products/p32-shera-wallet/02.webp","label":"スペック"},{"url":"/images/products/p32-shera-wallet/03.webp","label":"特長・利点"},{"url":"/images/products/p32-shera-wallet/04.webp","label":"外観写真"}]', 'フルグレイン牛革を使用した二つ折り財布（SH-WL02）。カード8枚・札入れ2室・小銭入れ1室・約85gのダークブラウン。',
  '使い込むほどに深い艶と味わいが育つ、フルグレインレザー（牛革）仕立てのSHERA二つ折り財布（型番：SH-WL02）です。約W110×H95×D20mm・質量約85gのジャケット内ポケットにもすっきり収まるコンパクト設計ながら、カードポケット8・仕切り付き札入れ2・マチ付き小銭入れ1をしっかり装備。ビジネスからカジュアルまで年齢を問わず持てるダークブラウンに仕上げています。', '合皮や過度な顔料コーティングを避け、革本来の銀面（フルグレイン）の質感と85gの軽やかな仕立てにこだわった定番ウォレットです。',
  '[{"code":"SHWL02-DBR","label":"ダークブラウン（フルグレイン牛革）","hex":"#4A3224","stock":17}]', '[{"label":"ブランド / 型番","value":"SHERA / SH-WL02"},{"label":"素材","value":"牛革（フルグレインレザー）"},{"label":"外形寸法","value":"約 W110 × H95 × D20 mm"},{"label":"質量","value":"約85g"},{"label":"収納構成","value":"カード入れ × 8 ／ 札入れ × 2 ／ 小銭入れ × 1"},{"label":"カラー","value":"ダークブラウン"}]', '["天然皮革のため、血筋・トラ・微細なシワなど一点ごとに風合いが異なります。","雨や水濡れの際は速やかに乾いた布で押さえるように拭き取り、風通しの良い日陰で乾かしてください。"]',
  '[{"title":"経年変化を楽しめるフルグレイン牛革","detail":"革表面の自然なシボを活かしたフルグレインレザーを採用し、使うほど手に馴染んで色艶が増していきます。"},{"title":"必要十分な収納力と約85gのスリム仕立て","detail":"カード8枚・2室の札入れ・小銭入れを備えながら、ポケットのシルエットを崩しにくい薄型バランスを実現。"},{"title":"ギフトにも選ばれる丁寧なコバ仕上げ","detail":"落ち着いたダークブラウンと端正なステッチワークにより、ビジネスシーンでも違和感なく使用できます。"}]', '["SHERA 二つ折り財布（SH-WL02）本体","保護不織布袋・化粧箱"]',
  1, 32
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p33-shera-fscissors', 'SH-FS120', 'SHERA', 'SHERA 果物バサミ', 'SHERA FRUIT & HERB SCISSORS (SH-FS120)',
  'キッチン・テーブルウェア', 980, '2026-02-10', 46,
  '/images/products/p33-shera-fscissors/01.webp', '[{"url":"/images/products/p33-shera-fscissors/01.webp","label":"メイン"},{"url":"/images/products/p33-shera-fscissors/02.webp","label":"スペック"},{"url":"/images/products/p33-shera-fscissors/03.webp","label":"特長・利点"},{"url":"/images/products/p33-shera-fscissors/04.webp","label":"外観写真"}]', '果房・果梗・ハーブの繊細なカットに特化したステンレス製フルーツシザー（SH-FS120）。全長約120mm・刃長約45mm・約52g。',
  'ぶどうの粒分けや房の切り分け、いちごのヘタ取り、ミニトマトやミント・バジルなどのフレッシュハーブ収穫・盛り付けに活躍するSHERAの果物バサミ（型番：SH-FS120）です。小回りの利く全長約120mm・刃長約45mm・重量約52gの軽量設計で、果肉を傷つけにくい細身のステンレス刃を採用。深いフォレストグリーンのABSハンドルが食卓やキッチンにさりげなく映えます。', '通常のキッチンバサミでは大きすぎて扱いにくい果物やハーブの繊細な作業を、指先の延長のような軽快さで行えるサイズに最適化しました。',
  '[{"code":"SHFS120-GR","label":"フォレストグリーン（全長120mm / 52g）","hex":"#284B36","stock":46}]', '[{"label":"ブランド / 型番","value":"SHERA / SH-FS120"},{"label":"全長 / 刃長","value":"全長 約120mm ／ 刃長 約45mm"},{"label":"重量","value":"約52g"},{"label":"刃部素材","value":"ステンレス鋼"},{"label":"柄素材","value":"ABS樹脂（フォレストグリーン）"},{"label":"用途","value":"果房・果梗・ハーブ・薬味の繊細なカット"}]', '["果汁の酸はサビの原因となるため、使用後は速やかに水洗いして水気を拭き取ってください。","太い木の枝や硬い種など、用途外の硬いものには使用しないでください。"]',
  '[{"title":"果肉を傷つけにくい細身45mmステンレス刃","detail":"シャインマスカットやデラウェアの房の奥にも刃先がスッと入り、粒を傷めずに綺麗に切り分けられます。"},{"title":"52gの軽快な取り回しとフォレストグリーン柄","detail":"テーブル上で果物を食べながら使っても仰々しくならないコンパクトな120mmサイズです。"},{"title":"ベランダ菜園のハーブ収穫にも最適","detail":"バジル・ローズマリー・大葉・小ねぎの収穫や料理の仕上げカットにも重宝します。"}]', '["SHERA 果物バサミ（SH-FS120）本体"]',
  0, 33
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p34-shera-toothpick', 'SH-TP200', 'SHERA', 'SHERA 爪楊枝200本セット', 'SHERA NATURAL BAMBOO TOOTHPICKS 200-PACK',
  'キッチン・テーブルウェア', 398, '2024-10-15', 240,
  '/images/products/p34-shera-toothpick/01.webp', '[{"url":"/images/products/p34-shera-toothpick/01.webp","label":"メイン"},{"url":"/images/products/p34-shera-toothpick/02.webp","label":"スペック"},{"url":"/images/products/p34-shera-toothpick/03.webp","label":"特長・利点"},{"url":"/images/products/p34-shera-toothpick/04.webp","label":"外観写真"}]', '日本製・天然竹素材のなめらかな爪楊枝200本セット。長さ約65mm・直径約2mm・残量がわかる窓付き紙箱入り。',
  'しなりが良く折れにくい天然竹を丁寧に削り出した、SHERAの爪楊枝200本セット（MADE IN JAPAN）です。長さ約65mm・直径約2mmの扱いやすいサイズで、ささくれを抑えた滑らかな先端仕上げを実現。食後のエチケットはもちろん、ピンチョスやお弁当の飾り付け、果物用ピックとしても安心して使えます。残量が一目でわかる上品な窓付き紙箱入りです。', '食卓にそのまま置いても生活感が出にくい和紙調の窓付き紙箱パッケージを採用。プラスチック容器を使わない環境配慮型の消耗品として企画しました。',
  '[{"code":"SHTP200-BM","label":"天然竹 200本セット（窓付き紙箱）","hex":"#E2CFA8","stock":240}]', '[{"label":"ブランド","value":"SHERA"},{"label":"内容量","value":"200本セット"},{"label":"素材","value":"天然竹"},{"label":"サイズ","value":"長さ 約65mm ／ 直径 約2mm"},{"label":"パッケージ","value":"紙箱（残量確認用窓付き）"},{"label":"用途 / 原産国","value":"食後・料理・果物用 ／ 日本（MADE IN JAPAN）"}]', '["先端が鋭利ですので、お子様の手の届かない場所に保管し、使用時は十分ご注意ください。","湿気の少ない清潔な場所で保管してください。"]',
  '[{"title":"折れにくくしなる天然竹素材（日本製）","detail":"白樺材と比べて繊維が緻密で折れにくい天然竹を採用し、調理の串留めや果物刺しでも快適に扱えます。"},{"title":"ささくれを抑えた滑らかな仕上げ","detail":"口元や食材に安心して使えるよう、先端から軸まで丁寧に研磨しています。"},{"title":"テーブルに映える窓付き紙箱パッケージ","detail":"残りの本数がひと目で確認でき、詰め替え容器に移さなくてもそのまま食卓で使えるデザインです。"}]', '["SHERA 天然竹爪楊枝 200本セット（窓付き紙箱入り）"]',
  0, 34
);
INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  'p35-shera-chopsticks', 'SH-CH50', 'SHERA', 'SHERA 割り箸50膳セット', 'SHERA INDIVIDUALLY WRAPPED BAMBOO CHOPSTICKS 50-PAIRS',
  'キッチン・テーブルウェア', 698, '2024-12-02', 178,
  '/images/products/p35-shera-chopsticks/01.webp', '[{"url":"/images/products/p35-shera-chopsticks/01.webp","label":"メイン"},{"url":"/images/products/p35-shera-chopsticks/02.webp","label":"スペック"},{"url":"/images/products/p35-shera-chopsticks/03.webp","label":"特長・利点"},{"url":"/images/products/p35-shera-chopsticks/04.webp","label":"外観写真"}]', '衛生的で来客・お弁当・防災備蓄にも便利な個包装・天然竹丸箸タイプ（全長約21cm）50膳セット。',
  '1膳ずつ清潔な紙帯で個包装された、SHERAの天然竹割り箸50膳セットです。全長約21cmの持ちやすい丸箸タイプを採用しており、一般的な安価な角箸のように割る際に斜めに裂けたりささくれが指に刺さったりしにくいのが特長。来客時のおもてなし、毎日のお弁当携行、ホームパーティー、さらには断水時の防災備蓄としても重宝します。', '丸箸仕上げの天然竹に、清潔感のあるネイビー×和紙調デザインの個包装を施し、来客時にも気持ちよくお出しできる品質に仕上げています。',
  '[{"code":"SHCH50-BM","label":"天然竹 丸箸 50膳（個包装 / 21cm）","hex":"#DFC89A","stock":178}]', '[{"label":"ブランド","value":"SHERA"},{"label":"内容量","value":"50膳セット（1膳ずつ個包装）"},{"label":"素材","value":"天然竹"},{"label":"全長","value":"約21cm"},{"label":"形状","value":"丸箸タイプ（割済み・ささくれ防止仕上げ）"},{"label":"用途","value":"使い捨て・来客用・お弁当・アウトドア・防災備蓄"}]', '["天然素材を使用しているため、湿気の多い場所での長期保管はお避けください。","電子レンジ・オーブン・直火での使用はお避けください。"]',
  '[{"title":"綺麗に扱える天然竹・丸箸仕上げ","detail":"角が丸く滑らかに面取りされた丸箸タイプで、口当たりが良くささくれによる不快感を大幅に減らしています。"},{"title":"衛生的で持ち運びやすい1膳ずつの個包装","detail":"お弁当バッグにそのまま1膳入れて持ち運べ、来客時やアウトドアでも清潔に配れます。"},{"title":"約21cmのちょうど良い標準レングス","detail":"麺類もしっかり掴みやすい強度と長さで、防災用の非常備蓄にも適した50膳パックです。"}]', '["SHERA 天然竹割り箸（個包装・21cm）× 50膳"]',
  0, 35
);
