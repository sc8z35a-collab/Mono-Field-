import fs from "node:fs";
import path from "node:path";

function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sqlEscape(val) {
  if (val === null || val === undefined) return "NULL";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function buildImages(folder) {
  return [
    { url: `/images/products/${folder}/01.webp`, label: "メイン" },
    { url: `/images/products/${folder}/02.webp`, label: "スペック" },
    { url: `/images/products/${folder}/03.webp`, label: "特長・利点" },
    { url: `/images/products/${folder}/04.webp`, label: "外観写真" },
  ];
}

// Realistic initial sales counts for all 45 products (updated live on every order!)
const EXISTING_SALES_COUNTS = {
  "p01-battery": 1248,
  "p02-tumbler": 584,
  "p03-pencil": 642,
  "p04-usbhub": 731,
  "p05-mb5000": 815,
  "p06-usbc": 1164,
  "p07-hx100a": 926,
  "p08-phece10000": 1092,
  "p09-gps": 286,
  "p10-ht210a": 348,
  "p11-nozia50": 695,
  "p12-nozia100": 241,
  "p13-gk8ii": 1318,
  "p14-speaker": 612,
  "p15-mic": 489,
  "p16-mzit-sd128": 516,
  "p17-mizt-msd512": 884,
  "p18-raspi4-8gb": 1142,
  "p19-phece-50w": 667,
  "p20-cloken-thermo": 412,
  "p21-amigles-kb": 374,
  "p22-midot-120w": 968,
  "p23-midot-20000": 728,
  "p24-shera-brush": 538,
  "p25-shera-hanger": 654,
  "p26-shera-sponge": 1412,
  "p27-shera-sharpener": 318,
  "p28-shera-sticky": 594,
  "p29-shera-vase": 224,
  "p30-shera-kscissors": 842,
  "p31-shera-towel": 912,
  "p32-shera-wallet": 296,
  "p33-shera-fscissors": 194,
  "p34-shera-toothpick": 688,
  "p35-shera-chopsticks": 625,
};

// 10 NEW PRODUCTS FROM 商品画像3.zip (Exact prices & image-verified specs)
const BATCH3_PRODUCTS = [
  {
    id: "p36-shera-airduster",
    sku: "SH-AD01",
    brand: "SHERA",
    name: "SHERA 電動エアダスター",
    englishName: "SHERA CORDLESS ELECTRIC AIR DUSTER 100,000RPM (SH-AD01)",
    category: "PC周辺機器・記録メディア",
    price: 3980,
    releaseDate: "2025-09-18",
    stock: 34,
    salesCount: 794,
    folder: "p36-shera-airduster",
    reviewCount: 48,
    ratingWeights: [3, 6, 13, 35, 43],
    isFeatured: 1,
    shortDescription: "最大約100,000rpm・最大風速約35m/s・3段階風量切替・6,000mAh内蔵バッテリー搭載のUSB-C充電式電動エアダスター（SH-AD01）。",
    description: "使い捨てのガス式エアダスターに代わる、繰り返し使えるSHERAのハイパワー電動エアダスター（型番：SH-AD01）です。最大約100,000rpmのブラシレスモーターにより最大風速約35m/sの強力な風を生み出し、キーボードの隙間、PCケース内部のホコリ、カメラ機材、窓サッシや車内清掃まで一気に吹き飛ばします。6,000mAhバッテリー内蔵で約15〜30分の連続使用に対応し、3種の付属ノズルを用途に応じて付け替えられます。",
    designNote: "ガス缶のように逆さ噴射で冷媒液が出たり缶ゴミが増えたりする不満を解消。約320gの握りやすいガンタイプ形状とUSB-C充電でデスク常備に最適な1台に仕上げています。",
    variants: [{ code: "SHAD01-BK", label: "マットブラック × シアン（SH-AD01 / ノズル3種付）", hex: "#1C242B", stock: 34 }],
    specs: [
      { label: "ブランド / 型番", value: "SHERA / SH-AD01" },
      { label: "風量調整", value: "3段階切替" },
      { label: "最大風速", value: "約35m/s" },
      { label: "モーター回転数", value: "最大約100,000rpm" },
      { label: "バッテリー容量 / 連続使用", value: "6,000mAh / 約15〜30分（モードによる）" },
      { label: "充電端子 / 質量", value: "USB Type-C / 約320g" },
      { label: "付属品", value: "交換ノズル × 3種 / USB-C充電ケーブル" },
    ],
    care: [
      "人・ペットの顔や目に向けて絶対に噴射しないでください。",
      "動作中は背面吸気口を手や布で塞がないようご注意ください。",
      "連続強風使用後にモーター部が温かくなった場合は数分休ませてからご使用ください。",
    ],
    features: [
      { title: "最大約100,000rpm・風速約35m/sの本格ブロワー性能", detail: "一般的なガス式エアダスターを上回る直進風力で、PCファンやヒートシンクの奥に溜まった細かなホコリも確実に除去します。" },
      { title: "6,000mAh大容量セル＆USB-C充電で缶ゴミゼロ", detail: "ガス缶を買い足すコストと廃棄の手間をなくし、3段階の風量切替で繊細なカメラレンズ周辺から洗車後の水滴飛ばしまで対応します。" },
      { title: "用途別の3種ノズル付属＆約320gの軽量設計", detail: "細口・ブラシ付きなど3種のノズルを差し替えるだけで、デスク周り・車内・サッシ清掃まで幅広くこなせます。" },
    ],
    included: ["SHERA 電動エアダスター（SH-AD01）本体", "専用アタッチメントノズル × 3種", "USB Type-C充電ケーブル", "取扱説明書兼1年保証書"],
    reviewSeeds: {
      positives: [
        "ガス缶を年に何本も買っていましたが、これに変えて大正解。弱でも十分強く、強（3段階目）はキーボードのゴミが一瞬で吹き飛びます。",
        "逆さにしても液漏れしないので、自作PCの内部清掃や車のシート隙間の掃除が劇的にラクになりました。",
        "320gで軽く、グリップの握り心地が良いです。USB-Cで手軽に充電できるのも助かります。",
        "ブラシ付きノズルが優秀で、エアコンフィルターや窓サッシのホコリ掃除にも大活躍しています。",
      ],
      mixed: [
        "10万回転だけあって最大風量（レベル3）の動作音はドライヤー並みに大きめです。夜間はレベル1で使っています。",
        "レベル3で連続使用すると15分ほどで電池が減りますが、通常のPC掃除なら1回2〜3分なので充電頻度は低いです。",
      ],
      negatives: [
        "ノズルや本体をまとめて入れられる収納巾着が最初から付いていればもっと嬉しかったです。",
      ],
    },
  },
  {
    id: "p37-midot-3in1",
    sku: "MD-3IN1-25W",
    brand: "MIDOT",
    name: "MIDOT 3in1充電スタンド",
    englishName: "MIDOT 3-IN-1 MAGNETIC WIRELESS CHARGING STAND 25W (MD-3IN1-25W)",
    category: "電源・バッテリー",
    price: 4980,
    releaseDate: "2025-10-25",
    stock: 26,
    salesCount: 742,
    folder: "p37-midot-3in1",
    reviewCount: 35,
    ratingWeights: [3, 6, 14, 36, 41],
    isFeatured: 1,
    shortDescription: "スマホ（最大15W）・スマートウォッチ（最大5W）・イヤホン（最大5W）の3台同時充電対応。アルミ合金×シリコン製3in1スタンド（MD-3IN1-25W）。",
    description: "デスクやベッドサイドで散らかりがちな充電ケーブルを1本に集約できる、MIDOTのマグネット式3in1ワイヤレス充電スタンド（型番：MD-3IN1-25W）です。合計最大25W出力により、マグネット対応スマートフォン（最大15W）、スマートウォッチ（最大5W）、ワイヤレスイヤホン（最大5W）を同時にスマート充電可能。高剛性アルミ合金アームと傷防止シリコンベースを採用し、約320gの低重心で片手着脱も安定します。",
    designNote: "インテリアを損なわないホワイト×シルバーのアルミ筐体に仕上げ、スマホを横向きに装着したスタンバイ表示（卓上時計モード）にも対応する角度を設計しました。",
    variants: [{ code: "MD3IN125W-WH", label: "ホワイト × シルバーアルミ（最大25W）", hex: "#E8EAEF", stock: 26 }],
    specs: [
      { label: "ブランド / 型番", value: "MIDOT / MD-3IN1-25W" },
      { label: "合計最大出力", value: "最大25W" },
      { label: "各出力内訳", value: "スマホ：最大15W ／ スマートウォッチ：最大5W ／ イヤホン：最大5W" },
      { label: "入力 / 推奨充電器", value: "USB Type-C / 30W以上のPD充電器を推奨" },
      { label: "素材", value: "アルミ合金・シリコン" },
      { label: "外形寸法 / 質量", value: "約 160 × 110 × 135 mm / 約320g" },
    ],
    care: [
      "3台同時フル出力で使用する場合は、30W以上のUSB PD充電器（PHECE 50W / MIDOT 120W等）をご使用ください。",
      "マグネット非対応の厚手スマホケースや金属プレート装着時は正常に吸着・充電できない場合があります。",
    ],
    features: [
      { title: "スマホ・ウォッチ・イヤホンをケーブル1本で3台同時充電", detail: "毎晩の充電作業を置くだけ・貼るだけに簡素化し、寝室やワークデスクの配線を美しく整理します。" },
      { title: "片手で外してもズレにくい約320gアルミ合金ベース", detail: "底面の滑り止めシリコンと適度な自重により、マグネットからスマホを外す際のストレスを軽減しています。" },
      { title: "縦置き・横置き両対応のマグネットフローティング構造", detail: "Web会議や動画視聴、就寝中のスタンバイ時計表示にも使いやすい見やすい角度設計です。" },
    ],
    included: ["MIDOT MD-3IN1-25W 充電スタンド本体", "USB Type-C給電ケーブル", "取扱説明書兼1年保証書（※AC充電器別売）"],
    reviewSeeds: {
      positives: [
        "枕元のケーブル3本が1本にまとまり、見た目が一気にホテルライクになりました。アルミの質感も4,980円とは思えません。",
        "磁力がちょうど良く、スマホを横向きに貼ってスタンバイ時計モードにする使い方が最高です。",
        "約320gの重みがあるのでスマホを片手で外してもスタンドごと持ち上がりにくいのが高評価です。",
        "30W以上のPD充電器と組み合わせたら3台同時でも安定して翌朝には全部100%になっていました。",
      ],
      mixed: [
        "ACアダプタ本体は別売（30W以上推奨）なので、手持ちの古い5W充電器だと電力不足で点滅します。",
        "折りたたみ式ではない据え置きスタンドなので、出張持ち運び用ではなく自宅デスク・寝室常設向きです。",
      ],
      negatives: [
        "ケースがマグネット非対応の分厚い手帳型だとくっつかないため、MagSafe対応ケースに買い替えました。",
      ],
    },
  },
  {
    id: "p38-cloken-co2",
    sku: "CL-CM01",
    brand: "CLOKEN",
    name: "CLOKEN CO2モニター",
    englishName: "CLOKEN NDIR CO2 & THERMO-HYGROMETER MONITOR (CM-01)",
    category: "PC周辺機器・記録メディア",
    price: 5980,
    releaseDate: "2025-11-20",
    stock: 22,
    salesCount: 468,
    folder: "p38-cloken-co2",
    reviewCount: 27,
    ratingWeights: [3, 6, 13, 37, 41],
    isFeatured: 0,
    shortDescription: "本格NDIR方式センサー搭載CO2モニター（CM-01）。CO2（400〜5000ppm）・温度（±0.3℃）・湿度（±3%RH）同時表示・USB-C充電で約30日連続稼働。",
    description: "在宅ワークの書斎や会議室、寝室の換気タイミングを数値で正確に把握できる、CLOKENのNDIR方式CO2モニター（型番：CM-01）です。安価な換算式（TVOC）センサーではなく、二酸化炭素分子を赤外線で直接計測する本格NDIR方式を採用（測定範囲400〜5000ppm・精度±50ppm±5%）。温度（±0.3℃）と湿度（±3%RH）も高コントラスト画面に同時表示し、USB Type-C充電で約30日間のコードレス稼働が可能です。",
    designNote: "冬場の暖房中や集中作業中に起こりがちな「CO2上昇による眠気・集中力低下」を見える化するため、NDIRセンサー精度と約30日のバッテリー持ちを両立しました。",
    variants: [{ code: "CLCM01-WH", label: "ホワイト（NDIR方式 / 温湿度同時表示）", hex: "#F2F3F5", stock: 22 }],
    specs: [
      { label: "ブランド / 型番", value: "CLOKEN / CM-01" },
      { label: "CO2測定方式 / 範囲", value: "NDIR方式（非分散赤外線吸収法）/ 400〜5000 ppm" },
      { label: "CO2測定精度", value: "±50 ppm ±5%" },
      { label: "温度測定範囲 / 精度", value: "-10〜50℃ / ±0.3℃" },
      { label: "湿度測定範囲 / 精度", value: "10〜99% RH / ±3% RH" },
      { label: "電源 / 連続使用", value: "USB Type-C充電式 / 最大約30日" },
      { label: "外形寸法 / 質量", value: "約 98 × 82 × 32 mm / 約145g" },
    ],
    care: [
      "初回使用時や精度維持のため、屋外または十分換気された窓際で自動キャリブレーションを行ってください。",
      "息を直接センサーへ吹きかけると一時的に極端な高値が表示されるためお避けください。",
    ],
    features: [
      { title: "信頼性の高い本格NDIR方式CO2センサー", detail: "アルコールや調理煙に誤反応しやすい簡易センサーと異なり、CO2濃度そのものを的確に検知して換気の目安を教えてくれます。" },
      { title: "USB-C充電で約30日動くコードレス運用", detail: "常時給電ケーブルが必須なモデルと違い、約30日のバッテリー駆動によりデスク上や寝室の好きな場所へすっきり設置できます。" },
      { title: "CO2・温度（±0.3℃）・湿度（±3%RH）を一目で把握", detail: "黒背景×白文字の高コントラストLCDで離れた位置からも読み取りやすく、空調と換気の両方を1台で管理できます。" },
    ],
    included: ["CLOKEN CM-01 CO2モニター本体", "USB Type-C充電ケーブル", "日本語取扱説明書兼1年保証書"],
    reviewSeeds: {
      positives: [
        "ちゃんとNDIR方式なので、窓を開けると数分で450ppm前後まで素直に下がり、閉め切って作業すると1200ppm超まで上がる挙動が非常に正確です。",
        "コードレスで約30日持つのが本当に便利！電源ケーブルを這わせずにモニター下にポンと置いています。",
        "午後になると異常に眠くなる原因が書斎のCO2濃度（1800ppm超）だったと分かり、換気習慣がついて仕事の効率が上がりました。",
        "温湿度計もCLOKENの高精度センサー（±0.3℃）なので、1台でデスクの環境計が完結しました。",
      ],
      mixed: [
        "CO2の数値をリアルタイムに秒単位で追うのではなく省電力のため一定間隔で更新される仕様です（約30日バッテリーとの両立）。",
        "価格5,980円は温湿度計単体より高めですが、本物のNDIR方式CO2センサー搭載機としてはむしろ割安だと思います。",
      ],
      negatives: [
        "スマホアプリ連携やグラフ記録機能はないスタンドアロン型です。シンプルに画面で確認したい人向けですね。",
      ],
    },
  },
  {
    id: "p39-amigles-mouse",
    sku: "AM-VM61",
    brand: "AMIGLES",
    name: "AMIGLES 縦型エルゴノミクスマウス",
    englishName: "AMIGLES 57° VERTICAL ERGONOMIC WIRELESS MOUSE (AM-VM61)",
    category: "PC周辺機器・記録メディア",
    price: 4980,
    releaseDate: "2025-12-10",
    stock: 25,
    salesCount: 548,
    folder: "p39-amigles-mouse",
    reviewCount: 31,
    ratingWeights: [4, 7, 15, 36, 38],
    isFeatured: 0,
    shortDescription: "手首のねじれを軽減する57°エルゴノミクス傾斜角・Bluetooth 6.1・5段階DPI（800〜4000）・6ボタン・最大約4か月駆動の約95g軽量縦型マウス（AM-VM61）。",
    description: "長時間のPC作業による手首や前腕の疲労を軽減するために設計された、AMIGLESの縦型エルゴノミクス無線マウス（型番：AM-VM61）です。握手するような自然な角度を保つ57°の傾斜設計により、前腕の骨のねじれを抑制。Bluetooth 6.1の安定した無線接続、5段階DPI切替（800〜4000）、進む／戻るを含む6ボタン、500mAh充電池による最大約4か月のロングスタミナを約95gの軽量筐体に収めています。",
    designNote: "大きすぎ・重すぎになりがちな縦型マウスを日本人の手にも収まりやすい約95gの軽量フォルムに調整し、AMIGLES無線キーボードと統一感のあるブラック×オレンジアクセントで仕上げました。",
    variants: [{ code: "AMVM61-BK", label: "マットブラック × オレンジ（57°傾斜 / 95g）", hex: "#242629", stock: 25 }],
    specs: [
      { label: "ブランド / 型番", value: "AMIGLES / AM-VM61" },
      { label: "接続方式", value: "Bluetooth 6.1" },
      { label: "エルゴ傾斜角", value: "57°" },
      { label: "DPI設定", value: "800 / 1200 / 1600 / 2400 / 4000（5段階切替）" },
      { label: "ボタン数", value: "6ボタン（左右・ホイール・DPI・進む・戻る）" },
      { label: "バッテリー / 連続使用", value: "500mAh（USB-C充電）/ 最大約4か月" },
      { label: "重量 / 対応OS", value: "約95g / Windows・macOS・iPadOS" },
    ],
    care: [
      "左手用ではなく右手専用のエルゴノミクス形状です。",
      "底面の光学センサー部にホコリが付着した場合は乾いた綿棒等で優しく取り除いてください。",
    ],
    features: [
      { title: "前腕の負担を抑える人間工学57°傾斜角", detail: "手のひらを下向きに捻り続ける通常マウスと異なり、自然な握手角度で操作できるため長時間のデスクワークでも疲れにくくなります。" },
      { title: "約95gの軽快さと5段階DPI（最大4000）", detail: "4Kワイドモニターでも手首を大きく動かさず快適にカーソル移動できる最大4000DPIに対応しています。" },
      { title: "Bluetooth 6.1 × 最大約4か月ロングバッテリー", detail: "USBポートを塞がずWindows・Mac・iPadへすっきり接続でき、USB-C充電1回で最長約4か月稼働します。" },
    ],
    included: ["AMIGLES AM-VM61 縦型マウス本体", "USB Type-C充電ケーブル", "日本語取扱説明書兼1年保証書"],
    reviewSeeds: {
      positives: [
        "1日8時間以上PC作業をしていて手首が痛くなり始めていたのですが、この57°縦型マウスにして1週間で明らかに楽になりました。",
        "他社の縦型マウスは大きくて重いものが多いですが、95gと軽くて自分の手にもぴったり収まります。",
        "黒ボディにオレンジのラインとホイールがカッコいい。AMIGLESの無線キーボードと揃えて使っています。",
        "Bluetooth 6.1のおかげか復帰が速く、バッテリーも本当に何ヶ月も減る気配がありません。",
      ],
      mixed: [
        "普通のマウスから初めて縦型に変える場合、最初の2〜3日は細かいポインタ合わせに少し慣れがいります（1週間で完全に慣れました）。",
        "右手専用デザインなので左利きの方には合いません。",
      ],
      negatives: [
        "Mac標準設定だとサイドの「進む・戻る」ボタンがアプリによって効かない場合があり、汎用ユーティリティで割り当てました。",
      ],
    },
  },
  {
    id: "p40-phece-magbank",
    sku: "PH-MG50",
    brand: "PHECE",
    name: "PHECE 薄型マグネット式モバイルバッテリー",
    englishName: "PHECE ULTRA-SLIM 8.5mm MAGNETIC POWER BANK 5000mAh",
    category: "電源・バッテリー",
    price: 3980,
    releaseDate: "2025-11-08",
    stock: 38,
    salesCount: 1036,
    folder: "p40-phece-magbank",
    reviewCount: 56,
    ratingWeights: [3, 6, 14, 35, 42],
    isFeatured: 1,
    shortDescription: "わずか厚さ8.5mm・重さ約118gの超薄型マグネット式5000mAhモバイルバッテリー。ワイヤレス最大15W・USB-C最大20W出力対応。",
    description: "スマートフォンの背面にピタッと貼り付けたまま違和感なく片手操作できる、厚さわずか8.5mm・質量約118gのPHECE超薄型マグネット式モバイルバッテリーです。実用的な5000mAh容量を備え、ケーブルレスで最大15Wのワイヤレス充電に対応するほか、急ぎの場面ではUSB Type-Cポートから最大20Wの有線PD急速充電（入力も最大18W対応）も可能。パールホワイト×メタリックパープルの洗練された薄型筐体です。",
    designNote: "「マグネット式バッテリーは分厚くて重い」という常識を覆す8.5mmの極薄ボディを追求し、カメラレンズに干渉しにくい約102×66mmサイズにまとめました。",
    variants: [{ code: "PHMG50-PW", label: "パールホワイト × パープル（8.5mm / 5000mAh）", hex: "#ECEAF3", stock: 38 }],
    specs: [
      { label: "ブランド / 型番", value: "PHECE / PH-MG50" },
      { label: "バッテリー容量", value: "5000mAh" },
      { label: "厚さ / 外形寸法", value: "8.5mm / 約 102 × 66 × 8.5 mm" },
      { label: "質量", value: "約118g" },
      { label: "ワイヤレス出力", value: "最大15W（マグネット吸着対応）" },
      { label: "USB-C出力 / 入力", value: "出力：最大20W PD ／ 入力：最大18W" },
      { label: "安全規格", value: "PSE適合・異物検知/温度制御保護" },
    ],
    care: [
      "マグネット吸着充電はMagSafe対応機種またはマグネット対応ケース装着時に最大性能を発揮します。",
      "ワイヤレス充電時は本体とスマホの間に交通系ICカードやクレジットカードを挟まないでください。",
    ],
    features: [
      { title: "驚異の薄さ8.5mm・約118gでスマホと一体化", detail: "貼り付けたままポケットに収まり、通話や写真撮影を妨げにくい約102×66×8.5mmの極薄プロファイルです。" },
      { title: "ワイヤレス最大15W × USB-C有線最大20Wの2WAY充電", detail: "普段はケーブル不要のマグネット充電、急いで回復したいときはUSB-C 20W急速充電とシーンに合わせて使い分けられます。" },
      { title: "洗練されたパールホワイト＆LED残量インジケーター", detail: "指紋が目立ちにくい上品なパール調仕上げに、残量がひと目で分かるLEDランプを備えています。" },
    ],
    included: ["PHECE 薄型マグネット式モバイルバッテリー本体", "USB-C充電ケーブル", "取扱説明書兼1年保証書"],
    reviewSeeds: {
      positives: [
        "8.5mmの薄さは本当に革命的です！iPhoneの背面に貼ったまま持ってもまったく邪魔にならず、ケーブルを持ち歩くことがなくなりました。",
        "パールホワイトにパープルのフレームラインがめちゃくちゃ綺麗。118gで軽くて見た目も最高です。",
        "急ぎのときはUSB-Cケーブルを挿せば最大20Wで急速充電できるので、ワイヤレスと有線のいいとこ取りができます。",
        "磁力がしっかりしていて、カバンの中で揺れてもスマホから外れて充電が止まることがありません。",
      ],
      mixed: [
        "ワイヤレス充電は有線より変換ロスがあるため、5000mAhで大型スマホを0%から100%満タンまでは届かず約65〜75%分の回復になります（仕様上妥当）。",
        "ワイヤレスで連続充電すると少し温かくなりますが、この薄型クラスとしては標準的な範囲内です。",
      ],
      negatives: [
        "厚手の非マグネットケースの上からだと磁力が弱くなるので、MagSafe対応ケースとの併用が必須です。",
      ],
    },
  },
  {
    id: "p41-tbell-bone",
    sku: "TB-BC300",
    brand: "TBell",
    name: "TBell 骨伝導イヤホン",
    englishName: "TBell OPEN-EAR BONE CONDUCTION HEADSET (BC-300)",
    category: "オーディオ",
    price: 7980,
    releaseDate: "2025-08-22",
    stock: 21,
    salesCount: 684,
    folder: "p41-tbell-bone",
    reviewCount: 42,
    ratingWeights: [3, 6, 14, 36, 41],
    isFeatured: 1,
    shortDescription: "耳を塞がず周囲の音が聞こえる約26g超軽量骨伝導イヤホン（BC-300）。Bluetooth 5.3・約12時間連続再生・IPX5防水・通話マイク内蔵。",
    description: "ランニング・サイクリング・ウォーキング中や在宅ワークのWeb会議でも、耳を塞がずに音楽と周囲の環境音を同時に聞き取れるTBellの骨伝導ワイヤレスイヤホン（型番：BC-300）です。約26gの軽やかな装着感とIPX5防汗・防滴設計により激しい運動時にもズレにくく快適。Bluetooth 5.3、約12時間の連続再生、汎用性の高いUSB Type-C充電（約2時間）、クリアな通話用内蔵マイクを備えています。",
    designNote: "独自専用ケーブルではなく一般的なUSB Type-C充電を採用し、出張先やジムでも充電ケーブル忘れのストレスを解消。耳への圧迫感を抑えたしなやかなフレーム設計です。",
    variants: [{ code: "TBBC300-NV", label: "ディープネイビー × ライム（約26g / IPX5）", hex: "#1B2E4B", stock: 21 }],
    specs: [
      { label: "ブランド / 型番", value: "TBell / BC-300" },
      { label: "方式", value: "骨伝導オープンイヤー方式" },
      { label: "接続規格", value: "Bluetooth 5.3" },
      { label: "連続再生時間", value: "最大約12時間" },
      { label: "充電端子 / 充電時間", value: "USB Type-C / 約2時間" },
      { label: "防水性能 / 質量", value: "IPX5 / 約26g" },
      { label: "通話マイク / 認証", value: "内蔵 / 技適マーク取得済" },
    ],
    care: [
      "IPX5防滴対応ですが、水泳・入浴・水中での使用には対応しておりません。",
      "汗をかいた後は軽く湿らせた柔らかい布で拭き取り、充電端子の水分を乾かしてから充電してください。",
    ],
    features: [
      { title: "耳穴を塞がない安全・清潔なオープンイヤー設計", detail: "屋外ランニング時の車や自転車の接近音、自宅でのインターホンや家族の声も自然に聞き取れ、長時間の装用でも耳道が蒸れません。" },
      { title: "約26gの軽快フィット × 約12時間ロング再生", detail: "眼鏡やサングラスと干渉しにくいスリムなネックバンド構造で、1日分のテレワーク会議もフルマラソンも余裕でこなします。" },
      { title: "専用ケーブル不要のUSB Type-C急速充電", detail: "スマホと同じUSB Type-Cケーブルで約2時間で満充電できるため、日常の取り回しが非常にスムーズです。" },
    ],
    included: ["TBell BC-300 骨伝導イヤホン本体", "USB Type-C充電ケーブル", "日本語取扱説明書兼1年保証書"],
    reviewSeeds: {
      positives: [
        "26gと本当に軽く、1時間ランニングしてもズレません。後ろから来る自転車の音もしっかり聞こえて安心感が全然違います。",
        "独自マグネット充電ではなく普通のUSB Type-Cで充電できるのが最高！ケーブルが増えずに済みました。",
        "在宅ワークのオンライン会議用に大活躍。耳の穴が痛くならず、宅配便のチャイムにもすぐ気づけます。",
        "7,980円で約12時間持ち、人の声（ポッドキャストやラジオ）がとても聞き取りやすい明瞭なチューニングです。",
      ],
      mixed: [
        "骨伝導の構造上、カナル型イヤホンのような重低音のズンズン響く迫力はありません。ながら聴き・通話・ラン用として割り切れば最高です。",
        "静かな電車内で音量を70%以上に上げるとさすがに多少音漏れするので、公共交通機関では中音量以下で使っています。",
      ],
      negatives: [
        "ネックバンド後部が硬めなので、背もたれの高い椅子に頭を預けて寝転ぶ使い方には向きません。",
      ],
    },
  },
  {
    id: "p42-shera-pouch",
    sku: "SH-TP30",
    brand: "SHERA",
    name: "SHERA 圧縮トラベルポーチ",
    englishName: "SHERA COMPRESSION TRAVEL PACKING CUBE 8L (SH-TP30)",
    category: "生活雑貨・文具",
    price: 1980,
    releaseDate: "2025-07-04",
    stock: 64,
    salesCount: 618,
    folder: "p42-shera-pouch",
    reviewCount: 39,
    ratingWeights: [3, 5, 14, 37, 41],
    isFeatured: 0,
    shortDescription: "ファスナーを閉じるだけで高さ約12cm→約8cmへ圧縮できる容量約8Lトラベルポーチ（SH-TP30）。リップストップナイロン・メッシュ窓・約180g。",
    description: "出張や旅行のスーツケース・バックパックの容量を大幅に節約できる、SHERAの圧縮ファスナー付きトラベルポーチ（型番：SH-TP30）です。衣類を入れて外周の圧縮ファスナーを閉めるだけで、かさばる厚みを約12cmから約8cmへすっきりコンパクト化。引裂強度に優れるリップストップナイロン素材（約180g）に、中身が一目でわかるメッシュ窓と持ち運び用ハンドルを備えています。",
    designNote: "吸引ポンプや掃除機が不要なファスナー圧縮方式を採用。シワになりにくい立体ボックス形状と落ち着いたカーキベージュ配色で男女問わず長く使える仕様にしました。",
    variants: [{ code: "SHTP30-KH", label: "カーキベージュ × ブラウン（約8L / 180g）", hex: "#B5A284", stock: 64 }],
    specs: [
      { label: "ブランド / 型番", value: "SHERA / SH-TP30" },
      { label: "通常サイズ / 圧縮後", value: "約 W32 × D22 × H12 cm ／ 圧縮後 約H8cm" },
      { label: "容量 / 質量", value: "約8L / 約180g" },
      { label: "素材", value: "高耐久リップストップナイロン" },
      { label: "仕様", value: "外周圧縮ファスナー / 通気メッシュ窓 / 持ち手付き" },
    ],
    care: [
      "圧縮ファスナーを閉める際は、内側の衣類生地を噛み込まないよう指で押さえながらゆっくり閉じてください。",
      "汚れた場合は中性洗剤を薄めた布で拭き取り、陰干ししてください（洗濯機・乾燥機不可）。",
    ],
    features: [
      { title: "ポンプ不要で高さ12cm→8cmに簡単圧縮", detail: "外周の専用ジッパーを一周閉めるだけで衣類の空気を押し出し、機内持ち込みキャリーやリュックの空きスペースを生み出します。" },
      { title: "軽くて裂けにくいリップストップナイロン（約180g）", detail: "格子状に補強糸を織り込んだリップストップ生地により、強く圧縮した際のテンションにも耐える堅牢性を確保。" },
      { title: "中身が見えるメッシュ窓＆ハンドル付き", detail: "複数のポーチを使い分けても外から入っている衣類がすぐ判別でき、ホテルのクローゼットへそのまま持ち出せます。" },
    ],
    included: ["SHERA 圧縮トラベルポーチ（SH-TP30）本体"],
    reviewSeeds: {
      positives: [
        "2泊3日の出張のシャツ・インナー・靴下が全部すっきり収まり、ファスナーを閉じると見事にペタンコになって感動しました。",
        "リップストップナイロンの生地がしっかりしていて、少しパンパンに詰めて圧縮してもジッパーが頼もしいです。",
        "メッシュ窓があるので中身を開けずに確認できるのが便利。カーキベージュの色味もおしゃれで2個買い足しました。",
        "1,980円と手頃なのに持ち手まで付いていて、温泉宿やジムの着替え入れとしても大活躍しています。",
      ],
      mixed: [
        "掃除機で吸う真空パックほどの極限圧縮ではありませんが、衣類がシワになりにくく旅先でも簡単に戻せるのが利点です。",
        "冬用の分厚いセーターだと1〜2着でいっぱいになります。薄手のインナーやTシャツ類に一番向いています。",
      ],
      negatives: [
        "急いで圧縮ファスナーを閉めたときに中のTシャツを1回噛んでしまいました。指で奥へ押し込みながら閉めるとスムーズです。",
      ],
    },
  },
  {
    id: "p43-shera-trashbin",
    sku: "SH-TB30",
    brand: "SHERA",
    name: "SHERA センサー式自動開閉ゴミ箱",
    englishName: "SHERA 30L STAINLESS MOTION-SENSOR TRASH CAN (SH-TB30)",
    category: "生活雑貨・文具",
    price: 5980,
    releaseDate: "2026-01-12",
    stock: 15,
    salesCount: 492,
    folder: "p43-shera-trashbin",
    reviewCount: 24,
    ratingWeights: [4, 7, 14, 35, 40],
    isFeatured: 1,
    shortDescription: "手をかざすだけで約0.5秒自動オープン・約5秒後自動クローズ。容量30L・ヘアラインステンレス製・USB Type-C充電式（SH-TB30）。",
    description: "料理中で手が汚れているときでも触れずに衛生的にゴミを捨てられる、SHERAの30Lセンサー式自動開閉ゴミ箱です。上部センサーが約15〜25cmの距離で手の動きを検知し、約0.5秒でスムーズにフタを開放、約5秒後に静かに自動クローズします。乾電池の交換が不要なUSB Type-C充電式を採用し、リビングにもキッチンにも映える指紋が目立ちにくいヘアラインステンレスボディに仕上げました。",
    designNote: "横幅約28cmのスリム設計でキッチンの隙間にもすっきり収まり、フタ付き密閉性で生ゴミのニオイ漏れを抑えます。",
    variants: [{ code: "SHTB30-SS", label: "ヘアラインステンレス（30L / USB-C充電式）", hex: "#B9BDC2", stock: 15 }],
    specs: [
      { label: "ブランド / 型番", value: "SHERA / SH-TB30" },
      { label: "容量", value: "30L（市販45Lゴミ袋にも対応）" },
      { label: "外形寸法 / 質量", value: "約 W28 × D38 × H62 cm / 約3.2kg" },
      { label: "本体素材", value: "ステンレススチール / フタ部 ABS樹脂" },
      { label: "電源", value: "USB Type-C充電式" },
      { label: "センサー検知距離 / 動作", value: "約15〜25cm ／ 約0.5秒で自動開閉・約5秒後に自動クローズ" },
    ],
    care: [
      "フタ上部には電子基板・モーターが内蔵されているため、フタ部の水洗いは絶対に避け、固く絞った布で拭いてください。",
      "カウンター下に設置する場合は、フタ全開時の高さ余裕とセンサー誤反応防止のため上部クリアランスを確保してください。",
    ],
    features: [
      { title: "約0.5秒レスポンスの非接触センサー開閉", detail: "生肉や野菜くずを扱う調理中でもフタに触れず捨てられ、約5秒後に自動で閉まるため衛生的かつニオイを抑えます。" },
      { title: "電池代ゼロのUSB Type-C充電式", detail: "単1・単3電池を何本も消費する従来型と異なり、USB-C充電で経済的に使い続けられます。" },
      { title: "生活感を出さないヘアラインステンレス30L", detail: "キッチンやワークスペースに馴染む端正な金属質感と、ゴミ袋のフチが外からはみ出しにくいインナー構造を採用しています。" },
    ],
    included: ["SHERA センサー式自動開閉ゴミ箱（30L）本体", "ゴミ袋固定リング", "USB Type-C充電ケーブル", "日本語取扱説明書兼1年保証書"],
    reviewSeeds: {
      positives: [
        "料理中に汚れた手でゴミ箱に触らなくてよくなり、キッチンの快適さが激変しました。0.5秒でスッと開く反応が気持ちいいです。",
        "ステンレスのヘアライン仕上げが高級感たっぷりで5,980円には見えません。袋が外から見えない構造も良いです。",
        "電池式ではなくUSB-C充電式なのが本当にありがたい。モバイルバッテリーを繋いでそのまま充電できて便利です。",
        "幅28cmとスリムなので冷蔵庫と食器棚の隙間にちょうどよく収まりました。",
      ],
      mixed: [
        "キッチンカウンターの下にギリギリで入れると天板に反応して開いてしまうため、上部に25cm以上余裕のある場所へ移動しました。",
        "容量30Lですが市販の45Lゴミ袋を少し折り返して付けるとちょうどよく使えます。",
      ],
      negatives: [
        "すぐ横を頻繁に通る動線に置くと、たまに腰や手に反応して開くことがあるので、設置向きを90度変えて解決しました。",
      ],
    },
  },
  {
    id: "p44-shera-lantern",
    sku: "SH-LT10",
    brand: "SHERA",
    name: "SHERA LEDランタン兼モバイルバッテリー",
    englishName: "SHERA 1000LM LED LANTERN & 10000mAh POWER BANK (SH-LT10)",
    category: "電源・バッテリー",
    price: 3980,
    releaseDate: "2025-06-28",
    stock: 42,
    salesCount: 876,
    folder: "p44-shera-lantern",
    reviewCount: 46,
    ratingWeights: [3, 5, 13, 35, 44],
    isFeatured: 1,
    shortDescription: "最大1000ルーメン・電球色/昼白色切替・3段階調光・最大100時間連続点灯・10000mAhモバイルバッテリー出力（USB-C/USB-A）・IPX4防水の防災＆アウトドア定番機（SH-LT10）。",
    description: "キャンプやベランダ時間はもちろん、停電時の防災備蓄としても圧倒的な安心感を発揮するSHERAのLEDランタン兼モバイルバッテリー（型番：SH-LT10）です。最大1000ルーメンの明るい光量と3段階調光、温かみのある電球色・視認性の高い昼白色の光色切替に対応。内蔵10000mAhバッテリーにより弱モード最大100時間の連続点灯が可能なうえ、USB-CおよびUSB-Aポートからスマートフォンへの給電も行えます。IPX4防水・約280g・金属ハンドル付き。",
    designNote: "非常時にも確実に使えるよう、10000mAh大容量セル・最大100時間点灯・スマホ充電出力・IPX4防滴の4要素を約280gのコンパクトボディに凝縮しました。",
    variants: [{ code: "SHLT10-FG", label: "フォレストグリーン（1000lm / 10000mAh）", hex: "#234330", stock: 42 }],
    specs: [
      { label: "ブランド / 型番", value: "SHERA / SH-LT10" },
      { label: "最大明るさ / 調光", value: "最大1000ルーメン / 3段階調光" },
      { label: "光色", value: "電球色・昼白色 切替対応" },
      { label: "バッテリー容量 / 点灯時間", value: "10000mAh / 最大100時間連続点灯（弱モード時）" },
      { label: "出力端子（給電）", value: "USB Type-C / USB-A（モバイルバッテリー機能）" },
      { label: "防水性能 / 質量", value: "IPX4 / 約280g" },
      { label: "安全規格", value: "PSE適合" },
    ],
    care: [
      "最大1000ルーメン点灯時は非常に明るいため、光源を至近距離で直視しないでください。",
      "防災備蓄として保管する場合は、半年に一度バッテリー残量を確認し補充電してください。",
    ],
    features: [
      { title: "最大1000ルーメン＆電球色／昼白色の2光色切替", detail: "テント内や食卓でリラックスしたいときは電球色、作業や停電時の室内照明には昼白色とシーンに応じて切り替えられます。" },
      { title: "10000mAh大容量セルでスマホ充電も最大100時間点灯も両立", detail: "停電時や連泊キャンプで照明とスマホ電源の両方を1台で担える頼もしいフェーズフリー設計です。" },
      { title: "IPX4生活防水・約280g＆吊り下げ可能なステンレスハンドル", detail: "急な夜露や小雨でも安心のIPX4仕様。卓上置きでもランタンフック吊り下げでも使えます。" },
    ],
    included: ["SHERA LEDランタン兼モバイルバッテリー（SH-LT10）本体", "USB Type-C充電ケーブル", "日本語取扱説明書兼1年保証書"],
    reviewSeeds: {
      positives: [
        "防災リュック用とキャンプ用を兼ねて2台購入しました。最大1000ルーメンは本当に明るく、リビング全体が余裕で照らせます。",
        "電球色の色味がすごく優しく、夜のベランダやキャンプサイトで雰囲気が良いです。スマホも充電できるので荷物が減りました。",
        "10000mAh積んでいるのに280gと軽く、フォレストグリーンの質感と金属ハンドルが安っぽくなくて気に入っています。",
        "弱モードだと最大100時間持つので、週末の2泊キャンプなら1回の充電でまったく電池切れの心配がありませんでした。",
      ],
      mixed: [
        "最大光量（1000lm）で使い続けると数時間でバッテリー消費が早まりますが、実用上は中〜弱で十分明るいです。",
        "USB端子部分のゴムカバーが少しきつめですが、IPX4防水をしっかり守るためと思えば納得です。",
      ],
      negatives: [
        "無段階調光ではなく3段階切替なので、極微光（常夜灯レベル）がもう1段あると寝室用にもさらに良かったと思います。",
      ],
    },
  },
  {
    id: "p45-shera-kettle",
    sku: "SH-FK08",
    brand: "SHERA",
    name: "SHERA 折りたたみ電気ケトル",
    englishName: "SHERA FOLDABLE SILICONE ELECTRIC KETTLE 0.8L (SH-FK08)",
    category: "キッチン・テーブルウェア",
    price: 3480,
    releaseDate: "2025-10-08",
    stock: 29,
    salesCount: 512,
    folder: "p45-shera-kettle",
    reviewCount: 28,
    ratingWeights: [4, 7, 15, 36, 38],
    isFeatured: 0,
    shortDescription: "高さ175mm→約90mmに折りたためる容量0.8L電気ケトル（SH-FK08）。AC100-240V海外対応・600W・食品用シリコン＆ステンレス底・約560g。",
    description: "旅行・出張・車中泊・一人暮らしの省スペース収納に大活躍する、SHERAの折りたたみ式電気ケトル（型番：SH-FK08）です。使用時はたっぷり沸かせる0.8Lサイズ（高さ約175mm）、収納時は蛇腹の食品用シリコン胴体を押し下げるだけで高さ約90mmまでコンパクトに折りたためます。AC100〜240V（50/60Hz）のマルチ電圧対応で海外旅行でも変圧器不要、600Wの控えめ消費電力によりポータブル電源やホテル客室コンセントでも安心して使えます。",
    designNote: "ホテルの備え付けケトルに抵抗がある方や、赤ちゃんのミルク用お湯・旅先のカップ麺・コーヒーを楽しみたい方向けに、食品用シリコン×ステンレス底の衛生的な構造を採用しました。",
    variants: [{ code: "SHFK08-TC", label: "テラコッタ × アイボリー（0.8L / 海外対応）", hex: "#B95A3A", stock: 29 }],
    specs: [
      { label: "ブランド / 型番", value: "SHERA / SH-FK08" },
      { label: "容量 / 消費電力", value: "0.8L / 600W" },
      { label: "対応電源", value: "AC 100-240V 50/60Hz（海外対応）" },
      { label: "使用時サイズ / 折りたたみ時", value: "約 W165 × D130 × H175 mm ／ 折りたたみ時 高さ約90mm" },
      { label: "質量 / コード長", value: "約560g / 約0.8m" },
      { label: "材質 / 適合", value: "食品用シリコン・ステンレス・ABS樹脂 / PSE適合" },
    ],
    care: [
      "初回使用前に水を入れて2〜3回沸騰・すすぎを行うとシリコン特有のにおいが軽減されます。",
      "空焚きを避け、必ず水を最低目盛以上入れてから電源スイッチをONにしてください。",
      "海外で使用する際は渡航先のコンセント形状に合った変換プラグをご用意ください。",
    ],
    features: [
      { title: "高さ約90mmにぺたんこ収納できる食品用シリコン筐体", detail: "スーツケースやキャンプボックスの隙間にすっきり収まる折りたたみ機構で、旅先でもいつでも自分専用のお湯を沸かせます。" },
      { title: "AC 100–240V対応＆600W省電力設計", detail: "変圧器なしで海外旅行に携行でき、車中泊用ポータブル電源や出力制限のあるキャンプ場電源サイトでもブレーカーが落ちにくい600W仕様です。" },
      { title: "衛生的なステンレス底面＆テラコッタの温かなデザイン", detail: "お湯が接する底面ヒータープレートは手入れしやすいステンレス製で、テーブルに置いても愛着の湧くテラコッタ配色です。" },
    ],
    included: ["SHERA 折りたたみ電気ケトル（SH-FK08）本体", "日本語取扱説明書兼1年保証書"],
    reviewSeeds: {
      positives: [
        "海外出張が多くホテルの備え付けポットを使いたくないので購入。AC100-240V対応で高さ9cmに畳めるのが最高に便利です。",
        "600Wなのでキャンプのポータブル電源でも問題なくお湯が沸かせました。テラコッタ×アイボリーの見た目も可愛い！",
        "0.8Lあるので夫婦2人分のコーヒーとカップスープが一気に作れます。560gと軽いのも嬉しい。",
        "最初に2回お湯を沸かして捨てたらシリコンの匂いもほとんど気にならなくなりました。",
      ],
      mixed: [
        "消費電力600Wのため、自宅の1200Wケトルと比べると満水（0.8L）沸騰までに6〜7分ほどかかります。2人分（400ml）なら約3〜4分で実用的です。",
        "電源コードが約0.8mとやや短めなので、コンセントから離れたテーブルでは延長コードを使っています。",
      ],
      negatives: [
        "初回開封時だけシリコンの匂いが少しあったので、旅行へ持って行く前に自宅で数回煮沸洗浄しておくことをおすすめします。",
      ],
    },
  },
];

const AUTHORS = [
  "K.T.", "M.S.", "高橋 健太", "はるか", "y_nakamura", "佐藤 誠", "あやの", "R.W.",
  "鈴木 拓也", "まさと", "H.O.", "伊藤 美咲", "kenji_92", "渡辺 亮", "なおこ", "T.Y.",
  "山本 浩二", "ゆみ", "shun_t", "中村 陽子", "A.K.", "小林 大輔", "みほ", "D.M.",
  "加藤 剛", "りょう", "S.I.", "吉田 恵美", "tomo_k", "山田 直樹", "さおり", "N.H.",
  "佐々木 翼", "かずき", "E.F.", "山口 智子", "hiro_84", "松本 悠", "ちひろ", "Y.A.",
  "井上 健", "たかし", "J.N.", "木村 茜", "megu_o", "林 慎太郎", "あきら", "C.T.",
  "清水 彩", "だいすけ", "R.S.", "森田 隆", "yuka_m", "阿部 達也", "かなこ", "F.K.",
];

const METAS = [
  "東京都・30代", "神奈川県・40代", "大阪府・30代", "愛知県・20代", "埼玉県・40代",
  "千葉県・30代", "福岡県・50代", "兵庫県・30代", "北海道・40代", "京都府・20代",
  "宮城県・30代", "静岡県・40代", "広島県・30代", "東京都・20代", "東京都・50代",
  "神奈川県・30代", "大阪府・40代", "長野県・30代", "新潟県・40代", "岡山県・40代",
];

const TITLES = {
  5: ["期待以上の使いやすさでした", "買って本当に大満足です", "リピート・買い足ししました", "細部まで実用的な作りです", "毎日快適に活躍しています", "価格以上の完成度です"],
  4: ["おおむね満足、実用性十分です", "普段使いにちょうど良いバランス", "少し気になる点はあるが良品です", "総合的に買って正解でした", "堅実な作りで安心感があります"],
  3: ["可もなく不可もなく標準的です", "用途が合えば便利だと思います", "良い点と惜しい点が半々", "価格相応の仕上がりだと感じました"],
  2: ["自分の環境には少し合いませんでした", "使い勝手で少し気になる点あり", "惜しい部分が目立ちました"],
  1: ["確認不足もあり合わなかったです", "改善を希望します"],
};

const OPENERS = {
  5: ["", "以前から気になっていて購入しました。", "到着も早く翌日には使い始められました。", "買い替えでこちらを選択。"],
  4: ["", "仕様を見てコスパが良さそうなので注文しました。", "使い始めて数週間経った感想です。", "他製品と比較してこちらにしました。"],
  3: ["", "しばらく試してみた率直な感想です。", "悪くはないのですが正直なところ、"],
  2: ["", "期待して購入しましたが、", "数日使ってみたところ、"],
  1: ["", "残念ながら自分の用途には合いませんでした。"],
};

const CLOSERS = {
  5: ["総合的に満足度が高く、おすすめできる製品です。", "梱包も丁寧で安心して買い物できました。", "このまま長く活躍してくれそうです。", ""],
  4: ["細かい改善余地はありますが、この価格帯なら十分納得できます。", "トータルでは満足しているのでこのまま愛用します。", ""],
  3: ["価格を考えれば妥当なラインなので星3にしました。", "用途を絞れば普通に使える製品です。", ""],
  2: ["事前にもう少し利用シーンを確認しておけばよかったです。", "サブ用途として使おうと思います。"],
  1: ["購入前にご自身の環境との相性を確認されることをおすすめします。"],
};

function pickWeightedStar(rng, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < 5; i++) {
    r -= weights[i];
    if (r <= 0) return i + 1;
  }
  return 5;
}

function generateReviewDate(rng, releaseDateStr, idx, total) {
  const start = new Date(`${releaseDateStr}T00:00:00Z`).getTime() + 4 * 86400 * 1000;
  const end = new Date("2026-12-23T00:00:00Z").getTime();
  const span = Math.max(86400 * 1000, end - start);
  const baseFrac = (idx + 0.15 + rng() * 0.7) / total;
  const d = new Date(Math.min(end, Math.max(start, start + Math.floor(span * baseFrac))));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

const lines = [
  "-- Mono FIELD Migration 0010:",
  "-- 1. Add sales_count for live Sales Ranking",
  "-- 2. Create user_saved_checkout for Google-authenticated auto-save & prefill",
  "-- 3. Add 10 new products from 商品画像3.zip (p36..p45) + authentic post-launch reviews",
  "",
  "ALTER TABLE products ADD COLUMN sales_count INTEGER NOT NULL DEFAULT 0;",
  "",
  `CREATE TABLE IF NOT EXISTS user_saved_checkout (
  user_id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_kana TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  postal_code TEXT NOT NULL DEFAULT '',
  prefecture TEXT NOT NULL DEFAULT '東京都',
  address_line1 TEXT NOT NULL DEFAULT '',
  address_line2 TEXT NOT NULL DEFAULT '',
  delivery_time TEXT NOT NULL DEFAULT '指定なし（最短お届け）',
  payment_method TEXT NOT NULL DEFAULT 'credit_card',
  card_number TEXT NOT NULL DEFAULT '',
  card_name TEXT NOT NULL DEFAULT '',
  card_exp TEXT NOT NULL DEFAULT '',
  card_csc TEXT NOT NULL DEFAULT '',
  card_installments TEXT NOT NULL DEFAULT '一括払い',
  paypay_phone TEXT NOT NULL DEFAULT '',
  konbini_store TEXT NOT NULL DEFAULT 'セブン-イレブン',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);`,
  "",
];

// Update existing 35 products with realistic initial sales_count
for (const [id, cnt] of Object.entries(EXISTING_SALES_COUNTS)) {
  lines.push(`UPDATE products SET sales_count = ${cnt} WHERE id = ${sqlEscape(id)};`);
}
lines.push("");

// Insert 10 new products (sort_order 36..45)
BATCH3_PRODUCTS.forEach((p, idx) => {
  const images = buildImages(p.folder);
  lines.push(`INSERT INTO products (
  id, sku, brand, name, english_name, category, price, release_date, stock, sales_count,
  image_url, images_json, short_description, description, design_note,
  variants_json, specs_json, care_json, features_json, included_json,
  is_featured, sort_order
) VALUES (
  ${sqlEscape(p.id)}, ${sqlEscape(p.sku)}, ${sqlEscape(p.brand)}, ${sqlEscape(p.name)}, ${sqlEscape(p.englishName)},
  ${sqlEscape(p.category)}, ${p.price}, ${sqlEscape(p.releaseDate)}, ${p.stock}, ${p.salesCount},
  ${sqlEscape(images[0].url)}, ${sqlEscape(JSON.stringify(images))}, ${sqlEscape(p.shortDescription)},
  ${sqlEscape(p.description)}, ${sqlEscape(p.designNote)},
  ${sqlEscape(JSON.stringify(p.variants))}, ${sqlEscape(JSON.stringify(p.specs))}, ${sqlEscape(JSON.stringify(p.care))},
  ${sqlEscape(JSON.stringify(p.features))}, ${sqlEscape(JSON.stringify(p.included))},
  ${p.isFeatured}, ${36 + idx}
);`);
});

// Generate authentic reviews for p36..p45
const newReviews = [];
BATCH3_PRODUCTS.forEach((p, idx) => {
  const rng = createRng(20261226 + (36 + idx) * 9137);
  for (let i = 0; i < p.reviewCount; i++) {
    const rating = pickWeightedStar(rng, p.ratingWeights);
    const authorName = AUTHORS[Math.floor(rng() * AUTHORS.length)];
    const authorMeta = METAS[Math.floor(rng() * METAS.length)];
    const createdAt = generateReviewDate(rng, p.releaseDate, i, p.reviewCount);
    const title = TITLES[rating][Math.floor(rng() * TITLES[rating].length)];
    const opener = OPENERS[rating][Math.floor(rng() * OPENERS[rating].length)];
    const closer = CLOSERS[rating][Math.floor(rng() * CLOSERS[rating].length)];
    const { positives: pos, mixed: mix, negatives: neg } = p.reviewSeeds;
    const parts = [];
    if (opener) parts.push(opener);
    if (rating === 5) {
      const p1 = pos[i % pos.length];
      const p2 = pos[(i + 1 + Math.floor(rng() * Math.max(1, pos.length - 1))) % pos.length];
      parts.push(p1);
      if (p2 !== p1 && rng() > 0.35) parts.push(p2);
    } else if (rating === 4) {
      parts.push(pos[i % pos.length]);
      if (mix.length && rng() > 0.25) parts.push(mix[i % mix.length]);
    } else if (rating === 3) {
      if (pos.length && rng() > 0.4) parts.push(pos[i % pos.length]);
      parts.push(mix[i % mix.length]);
    } else if (rating === 2) {
      parts.push(mix[i % mix.length]);
      if (neg.length) parts.push(neg[i % neg.length]);
    } else {
      parts.push(neg[i % neg.length]);
      if (mix.length && rng() > 0.4) parts.push(mix[i % mix.length]);
    }
    if (closer) parts.push(closer);
    const body = parts.join(" ").replace(/\s+/g, " ").trim();
    const verified = rng() > 0.14 ? 1 : 0;
    const helpful = rating <= 2 ? Math.floor(rng() * 14) + 1 : rating === 3 ? Math.floor(rng() * 10) : Math.floor(rng() * 18);
    newReviews.push(
      `(${sqlEscape(p.id)}, ${sqlEscape(authorName)}, ${sqlEscape(authorMeta)}, ${sqlEscape(p.variants[0].label)}, ${rating}, ${sqlEscape(title)}, ${sqlEscape(body)}, ${verified}, ${helpful}, ${sqlEscape(createdAt)})`
    );
  }
});

lines.push("");
for (let i = 0; i < newReviews.length; i += 25) {
  lines.push(
    `INSERT INTO reviews (product_id, author_name, author_meta, variant_purchased, rating, title, body, verified_purchase, helpful_count, created_at) VALUES\n${newReviews.slice(i, i + 25).join(",\n")};`
  );
  lines.push("");
}

const outPath = path.join(process.cwd(), "migrations/0010_batch3_sales_and_saved_checkout.sql");
fs.writeFileSync(outPath, lines.join("\n") + "\n", "utf8");
console.log(`Generated ${outPath}: +${BATCH3_PRODUCTS.length} products, +${newReviews.length} reviews.`);
