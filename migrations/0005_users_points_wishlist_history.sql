-- Mono FIELD Migration 0005:
-- Google OAuth Users, Sessions, Wishlist (Heart), Browsing History, Points (50円=1pt),
-- First-Order Coupon tracking, Rich Product Engineering Details, and Stock Calibration (<100 display rule)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  picture TEXT,
  points INTEGER NOT NULL DEFAULT 0,
  first_coupon_used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_login_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS wishlist (
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS browsing_history (
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  viewed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_browsing_user_date ON browsing_history(user_id, viewed_at DESC);

CREATE TABLE IF NOT EXISTS point_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  order_number TEXT,
  points_delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_point_tx_user ON point_transactions(user_id, id DESC);

ALTER TABLE orders ADD COLUMN user_id TEXT;
ALTER TABLE orders ADD COLUMN points_earned INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);

ALTER TABLE products ADD COLUMN features_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE products ADD COLUMN included_json TEXT NOT NULL DEFAULT '[]';

-- Calibrate realistic stocks (MF-01 >= 100 so hidden; MF-02..MF-05 < 100 so displayed)
-- and add rich commercial engineering descriptions & box contents.

UPDATE products SET
  stock = 124,
  variants_json = '[{"code":"MF01-OBK","label":"オブシディアンブラック","hex":"#1A1A18","stock":82},{"code":"MF01-SLG","label":"スレートグレー","hex":"#4B4F54","stock":42}]',
  features_json = '[
    {"title":"1680Dバリスティックナイロン × 裏面PU二重防水層","detail":"耐摩耗・耐引裂性に優れる1680デニールの高密度コーデュラバリスティックナイロンを採用。裏面には耐水圧1,500mm相当のポリウレタンコーティングを施し、YKK AquaGuard止水ファスナーと相まって急な降雨からデジタル機材を守ります。"},
    {"title":"体幹密着型3Dエルゴノミクス・パターン","detail":"バッグ上部に傾斜を設けた立体裁断と、38mm幅シートベルト織りストラップにより、自転車移動や早歩き時にも重心がぶれにくく、肩への局所的な荷重集中を軽減します。"},
    {"title":"ドイツFIDLOCK社製 V-Buckle マグネット着脱","detail":"近づけるだけで機械的にロックされ、片手で上方向へスライドするだけで瞬時に解除できるV-Buckleを採用。誤開放を防ぐ機械式爪構造と耐荷重約70kgの信頼性を備えています。"},
    {"title":"3層ゾーニング収納と11インチ緩衝スリーブ","detail":"独立起毛タブレットスリーブ（最大255×185mm対応）、小物用メッシュオーガナイザー×3、背面セキュリティポケットを配置し、移動中でも迷わずアクセスできます。"}
  ]',
  included_json = '["MF-01 本体","着脱式キークリップストラップ","シリアル番号付き2年間品質保証書","お手入れガイドカード"]'
WHERE id = 'mf-01';

UPDATE products SET
  stock = 68,
  variants_json = '[{"code":"MF02-RTN","label":"ローチタン・ブラスト","hex":"#7C7A74","stock":46},{"code":"MF02-MCH","label":"マットチャコール","hex":"#2E2E2C","stock":22}]',
  features_json = '[
    {"title":"JIS1種 純チタン極薄深絞り成形（重量198g）","detail":"新潟県燕市の金属塑性加工技術により、純度99.5%以上のJIS1種純チタンを0.4mm厚クラスまで精密に深絞り成形。同容量ステンレスボトル比で約30%の軽量化を実現しました。"},
    {"title":"飲料の香りを損なわない金属イオン非溶出特性","detail":"チタン表面に自然形成される緻密な酸化皮膜により、ステンレス特有の鉄臭・金属味が移りにくく、浅煎りスペシャルティコーヒーや玉露・煎茶の繊細な香りを保ちます。"},
    {"title":"SUS304無垢削り出し精密ローレットキャップ","detail":"NC旋盤で無垢ステンレス材から削り出したキャップ外周に0.8mmピッチの綾目ローレット加工を施工。冬場のグローブ着用時や濡れた指先でも確実に開閉できます。"},
    {"title":"分解洗浄しやすい単一パッキン構造と部品永続供給","detail":"複雑な飲み口機構を排し、本体・キャップ・食品衛生法適合シリコーンパッキン1点のみの構成。替えパッキンは1個単位で公式サポートより常時購入いただけます。"}
  ]',
  included_json = '["MF-02 チタニウム・サーマルボトル本体（480ml）","予備シリコーンパッキン × 1","2年間品質保証書","取扱説明書・お手入れカード"]'
WHERE id = 'mf-02';

UPDATE products SET
  stock = 19,
  variants_json = '[{"code":"MF03-ABK","label":"アルマイトブラック","hex":"#1F1F1D","stock":12},{"code":"MF03-CSV","label":"クリアシルバー","hex":"#B9B9B3","stock":7}]',
  features_json = '[
    {"title":"A6061-T6 無垢アルミ塊からの5軸CNC一体削り出し","detail":"航空機構造材にも用いられるA6061-T6アルミニウムの厚さ25mm無垢プレートから、長野県諏訪市の精密工場にて公差±0.05mm水準で1点ずつ総削り出し加工を行っています。"},
    {"title":"685gの自重による揺るぎない設置安定性","detail":"溶接や貼り合わせのないモノコック塊構造による685gの適度な質量が、万年筆や鍵を片手で取り出す際のズレを防ぎ、デスク上に静かな重心を築きます。"},
    {"title":"硬質アルマイト被膜 × ガラスビーズブラスト","detail":"切削後に微細ガラスビーズで表面を整え、膜厚15μm以上の硬質アルマイト処理を実施。指紋や日常の小傷を抑え、光を柔らかく吸収するマット質感に仕上げました。"},
    {"title":"指先で取り出しやすい内壁R曲面とウルトラスエード底面","detail":"すべてのポケット内隅にR6mmの緩やかな曲面を設計し、クリップやSDカードもスムーズに掬い出せます。底面全面には天板保護用の高密度ウルトラスエードを貼付しています。"}
  ]',
  included_json = '["MF-03 CNCアルミ・デスクオーガナイザー本体","専用マイクロファイバークロス","保護緩衝化粧箱","2年間品質保証書"]'
WHERE id = 'mf-03';

UPDATE products SET
  stock = 42,
  variants_json = '[{"code":"MF04-MBK","label":"マットブラック","hex":"#181817","stock":29},{"code":"MF04-STG","label":"ストーングレー","hex":"#6C6A64","stock":13}]',
  features_json = '[
    {"title":"2000K陽炎ゆらぎから2700K温白色までの無段階調光","detail":"CNCアルミ削り出しのロータリーダイヤルを回すことで、15lmの微光キャンドル色（2000K・自然なゆらぎ制御付）から読書・食卓に適した260lm（2700K）まで連続調光が可能です。"},
    {"title":"直視眩しさを抑える独自光学導光ロッド設計","detail":"LED光源を台座内部に格納し、高透過アクリル導光ロッドと耐熱ホウケイ酸ガラスグローブを介して周囲へ柔らかく拡散。卓上で目が疲れにくい配光を実現しました。"},
    {"title":"5000mAh内蔵バッテリー・最大54時間連続点灯（PSE適合）","detail":"USB Type-C充電対応で、最小光量時は最大54時間、最大光量時でも約6.5時間点灯。電気用品安全法（PSE）適合製品であり、将来の有償バッテリー交換にも対応します。"},
    {"title":"IPX4生活防滴と自立・吊り下げ両用アルミハンドル","detail":"屋外キャンプやベランダでの夜露・小雨に耐えるIPX4防滴構造。520gの低重心設計により風に倒れにくく、削り出しハンドルでランタンハンガーへの吊り下げも可能です。"}
  ]',
  included_json = '["MF-04 KAGEROU 本体","USB Type-C 編組充電ケーブル（1.2m）","クッション内蔵専用収納ポーチ","取扱説明書 兼 2年間品質保証書（PSE適合表示）"]'
WHERE id = 'mf-04';

UPDATE products SET
  stock = 8,
  variants_json = '[{"code":"MF05-CSL-S","label":"チャコールスレート / S","hex":"#34383D","stock":2},{"code":"MF05-CSL-M","label":"チャコールスレート / M","hex":"#34383D","stock":2},{"code":"MF05-CSL-L","label":"チャコールスレート / L","hex":"#34383D","stock":2},{"code":"MF05-OBK-M","label":"オブシディアン / M","hex":"#191918","stock":1},{"code":"MF05-OBK-L","label":"オブシディアン / L","hex":"#191918","stock":1}]',
  features_json = '[
    {"title":"石川県かほく市製 3層防水透湿マイクロリップストップ","detail":"耐水圧25,000mm・透湿度20,000g/m²・24h（JIS L 1092 / L 1099 B-1法）を達成しながら、ハードシェル特有の硬さと衣擦れ音を抑えたマット仕上げの国産3層テキスタイルを採用。"},
    {"title":"13mm極細フルシームシーリング × YKK AquaGuard止水ジップ","detail":"全縫製ラインの裏面に13mm幅の極細シームテープを熱圧着し、縫い目からの浸水を遮断。フロントは座った際に裾の張り出しを抑えるダブルジッパー仕様です。"},
    {"title":"都市とフィールドを両立する立体パターンと収納式フード","detail":"ジャケットやニットの上からも収まる建築的なシルエットに設計しつつ、肘と肩のダーツ構造で腕上げ時の裾ずり上がりを軽減。急な雨には襟内収納フードを展開できます。"},
    {"title":"脇下ピットジップベンチレーションと4ポケット配置","detail":"電車内や登坂時の熱気を素早く逃がす両脇ベンチレーションを装備。バックパックのストラップと干渉しにくい胸の縦型止水ポケット×2と腰ポケット×2を備えています。"}
  ]',
  included_json = '["MF-05 3レイヤー・フィールドシェルジャケット本体","リペア用共布シームパッチ","洗濯・撥水メンテナンスガイド","2年間シーム保証書"]'
WHERE id = 'mf-05';
