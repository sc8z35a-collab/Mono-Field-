// Mono FIELD — Shared Strict Validation, Japanese Search Engine, Shipping & Calendar Rules (Server)

import { CLOSED_MMDD, getJstNow, isBusinessDayJst } from "./security";

export const VALID_PREFECTURES = new Set<string>([
  "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
  "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
  "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県",
  "岐阜県", "静岡県", "愛知県", "三重県",
  "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県",
  "鳥取県", "島根県", "岡山県", "広島県", "山口県",
  "徳島県", "香川県", "愛媛県", "高知県",
  "福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県",
]);

export const VALID_CATEGORIES = [
  "オーディオ",
  "電源・バッテリー",
  "PC周辺機器・記録メディア",
  "生活家電・計測機器",
  "キッチン・テーブルウェア",
  "生活雑貨・文具",
] as const;

export const VALID_BRANDS = [
  "ADRAC",
  "AMIGLES",
  "CLOKEN",
  "MIDOT",
  "MIZUNO",
  "MOMEN",
  "MZIT",
  "Mono FIELD Select",
  "NOZIA",
  "PHECE",
  "Raspberry Pi",
  "SHERA",
  "TBell",
] as const;

export const VALID_DELIVERY_TIMES = new Set<string>([
  "指定なし（最短お届け）",
  "午前中（8:00〜12:00）",
  "14:00〜16:00",
  "16:00〜18:00",
  "18:00〜20:00",
  "19:00〜21:00",
]);

export const VALID_INSTALLMENTS = new Set<string>([
  "一括払い",
  "2回払い",
  "3回払い",
  "6回払い",
  "12回払い",
  "リボ払い",
]);

export const VALID_KONBINI_STORES = new Set<string>([
  "セブン-イレブン",
  "ローソン",
  "ファミリーマート",
  "ミニストップ",
  "セイコーマート",
]);

export const VALID_BOARD_CATEGORIES = new Set<string>([
  "製品安全・品質報告",
  "製品安全・仕様確認",
  "配送・お支払い・返品",
  "アカウント・サイト機能",
  "サービス改善要望",
  "取扱商品リクエスト",
  "ご利用相談・情報共有",
  "法人導入・まとめ買い",
]);

export const VALID_SAFETY_SYMPTOMS = new Set<string>([
  "異常発熱・発煙・異臭",
  "バッテリー膨張・液漏れ",
  "充電不良・電源異常・感電のおそれ",
  "破損・鋭利部・けがのおそれ",
  "PSE・技適・法令表示の確認",
  "その他安全に関するご報告",
]);

export const VALID_INQUIRY_CATEGORIES = new Set<string>([
  "ご注文・配送について",
  "キャンセル・返品・交換・1年保証",
  "商品仕様・適合規格（PSE/技適等）",
  "お支払い・領収書（インボイス）",
  "Googleアカウント・マイページ・ポイント",
  "製品安全・不具合のご報告",
  "法人調達・大口お見積り",
  "個人情報開示・削除・その他",
]);

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "guerrillamail.com",
  "10minutemail.com",
  "yopmail.com",
  "trashmail.com",
  "sharklasers.com",
  "throwawaymail.com",
  "dispostable.com",
  "getnada.com",
]);

/**
 * Strict ASCII RFC-style email validation:
 * Rejects leading/trailing/internal spaces, non-ASCII/IDN domains, local part > 64 chars,
 * consecutive dots, and known disposable email domains.
 */
export function isValidEmail(raw: string, options?: { rejectDisposable?: boolean }): boolean {
  if (typeof raw !== "string") return false;
  if (raw !== raw.trim()) return false; // Reject surrounding whitespace explicitly
  if (!raw || raw.length > 120) return false;
  if (/[^\x21-\x7E]/.test(raw)) return false; // ASCII printable only (no spaces, no IDN/fullwidth)
  const parts = raw.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return false;
  }
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  if (!domain || domain.length > 253 || !domain.includes(".") || domain.includes("..")) return false;
  const labels = domain.split(".");
  if (labels.some((l) => !l || l.length > 63 || l.startsWith("-") || l.endsWith("-") || !/^[A-Za-z0-9-]+$/.test(l))) {
    return false;
  }
  const tld = labels[labels.length - 1];
  if (!/^[A-Za-z]{2,24}$/.test(tld)) return false;
  if (options?.rejectDisposable && DISPOSABLE_EMAIL_DOMAINS.has(domain.toLowerCase())) {
    return false;
  }
  return true;
}

/**
 * Canonicalize email for one-time coupon abuse prevention (e.g., FIRST150):
 * Lowercases, strips +alias tags, and removes dots on gmail.com / googlemail.com.
 */
export function canonicalizeEmail(raw: string): string {
  const s = raw.trim().toLowerCase();
  const at = s.indexOf("@");
  if (at <= 0) return s;
  let local = s.slice(0, at);
  let domain = s.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  const plus = local.indexOf("+");
  if (plus > 0) local = local.slice(0, plus);
  if (domain === "gmail.com") {
    local = local.replace(/\./g, "");
  }
  return `${local}@${domain}`;
}

/**
 * Strict domestic Japanese phone validation (rejects +81 international format and non-domestic strings).
 */
export function isValidJapanesePhone(raw: string): boolean {
  if (typeof raw !== "string") return false;
  const cleaned = raw.trim();
  if (!cleaned || cleaned.length > 16) return false;
  if (cleaned.startsWith("+") || !/^[0-9-]+$/.test(cleaned)) return false;
  if (cleaned.startsWith("-") || cleaned.endsWith("-") || cleaned.includes("--")) return false;
  const digits = cleaned.replace(/-/g, "");
  // Mobile (070/080/090 = 11 digits), IP phone (050 = 11 digits), FreeDial (0120/0800), Landline (0X... = 10 digits)
  if (/^0[789]0\d{8}$/.test(digits)) return true;
  if (/^050\d{8}$/.test(digits)) return true;
  if (/^0800\d{7}$/.test(digits)) return true;
  if (/^0[1-9]\d{8}$/.test(digits)) return true;
  return false;
}

export function isValidJapaneseMobilePhone(raw: string): boolean {
  if (!isValidJapanesePhone(raw)) return false;
  const digits = raw.trim().replace(/-/g, "");
  return /^0[789]0\d{8}$/.test(digits);
}

export function isValidPostalCode(raw: string): boolean {
  if (typeof raw !== "string") return false;
  const s = raw.trim().replace(/^〒/, "");
  return /^\d{3}-?\d{4}$/.test(s);
}

export function normalizePostalCode(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 7) return raw.trim();
  return `${digits.slice(0, 3)}-${digits.slice(3)}`;
}

// First-2-digit postal code prefixes mapped to prefecture(s) for mismatch detection
const POSTAL_PREFIX_TO_PREFS: Record<string, string[]> = {
  "00": ["北海道"], "04": ["北海道"], "05": ["北海道"], "06": ["北海道"], "07": ["北海道"], "08": ["北海道"], "09": ["北海道"],
  "01": ["秋田県"], "02": ["岩手県"], "03": ["青森県"],
  "10": ["東京都"], "11": ["東京都"], "12": ["東京都"], "13": ["東京都"], "14": ["東京都"], "15": ["東京都"], "16": ["東京都"], "17": ["東京都"], "18": ["東京都"], "19": ["東京都", "神奈川県"], "20": ["東京都"],
  "21": ["神奈川県"], "22": ["神奈川県"], "23": ["神奈川県"], "24": ["神奈川県"], "25": ["神奈川県"],
  "26": ["千葉県"], "27": ["千葉県"], "28": ["千葉県"], "29": ["千葉県"],
  "30": ["茨城県"], "31": ["茨城県"],
  "32": ["栃木県"],
  "33": ["埼玉県"], "34": ["埼玉県"], "35": ["埼玉県"], "36": ["埼玉県"],
  "37": ["群馬県"],
  "38": ["長野県"], "39": ["長野県"],
  "40": ["山梨県"],
  "41": ["静岡県"], "42": ["静岡県"], "43": ["静岡県"],
  "44": ["愛知県"], "45": ["愛知県"], "46": ["愛知県"], "47": ["愛知県"], "48": ["愛知県"], "49": ["愛知県", "三重県"],
  "50": ["岐阜県"],
  "51": ["三重県"],
  "52": ["滋賀県"],
  "53": ["大阪府"], "54": ["大阪府"], "55": ["大阪府"], "56": ["大阪府", "兵庫県"], "57": ["大阪府"], "58": ["大阪府"], "59": ["大阪府"],
  "60": ["京都府"], "61": ["京都府", "大阪府"], "62": ["京都府"],
  "63": ["奈良県"],
  "64": ["和歌山県", "三重県"],
  "65": ["兵庫県"], "66": ["兵庫県"], "67": ["兵庫県"],
  "68": ["鳥取県", "島根県"],
  "69": ["島根県"],
  "70": ["岡山県"], "71": ["岡山県"],
  "72": ["広島県"], "73": ["広島県"],
  "74": ["山口県"], "75": ["山口県"],
  "76": ["香川県"],
  "77": ["徳島県"],
  "78": ["高知県"],
  "79": ["愛媛県"],
  "80": ["福岡県"], "81": ["福岡県", "長崎県"], "82": ["福岡県"], "83": ["福岡県", "佐賀県"],
  "84": ["佐賀県", "長崎県"],
  "85": ["長崎県"],
  "86": ["熊本県"],
  "87": ["大分県", "福岡県"],
  "88": ["宮崎県"],
  "89": ["鹿児島県"],
  "90": ["沖縄県"],
  "91": ["福井県"],
  "92": ["石川県"],
  "93": ["富山県"],
  "94": ["新潟県"], "95": ["新潟県"],
  "96": ["福島県"], "97": ["福島県"],
  "98": ["宮城県"],
  "99": ["山形県"],
};

export function checkPostalPrefectureMatch(postalCode: string, prefecture: string): boolean {
  const digits = postalCode.replace(/\D/g, "");
  if (digits.length !== 7 || !prefecture) return true;
  const expected = POSTAL_PREFIX_TO_PREFS[digits.slice(0, 2)];
  if (!expected) return true;
  return expected.includes(prefecture);
}

// Japanese Remote Islands + Okinawa postal prefixes (Yamato remote island surcharge zones)
const REMOTE_ISLAND_PREFIXES = [
  "900", "901", "902", "903", "904", "905", "906", "907", // Okinawa
  "10001", "10002", "10003", "10004", "10005", "10006", "10011", "10012", "10014", "10015", "10016", "10017", "10021", "10022", // Tokyo Izu/Ogasawara islands
  "04314", "09701", "09702", "09703", "09704", // Hokkaido Okushiri/Rishiri/Rebun
  "952", // Niigata Sado
  "684", "685", // Shimane Oki
  "8115", "817", "853", "8574", "8594", "8595", // Nagasaki Iki/Tsushima/Goto
  "8913", "8914", "8915", "8916", "8917", "8918", "8919", "894", // Kagoshima Tanegashima/Yakushima/Amami
  "7614", // Kagawa Shodoshima
];

export function isRemoteIslandShipping(prefecture: string, postalCode?: string): boolean {
  if (prefecture === "沖縄県") return true;
  const digits = (postalCode || "").replace(/\D/g, "");
  if (digits.length === 7) {
    for (const p of REMOTE_ISLAND_PREFIXES) {
      if (digits.startsWith(p)) return true;
    }
  }
  return false;
}

export const FREE_SHIPPING_THRESHOLD = 3000;
export const STANDARD_SHIPPING_FEE = 660;
export const REMOTE_ISLAND_SHIPPING_FEE = 1320;

export function calculateShippingFee(
  discountedProductSubtotal: number,
  prefecture: string,
  postalCode?: string
): { fee: number; isRemoteIsland: boolean; freeThreshold: number } {
  const isRemote = isRemoteIslandShipping(prefecture, postalCode);
  if (discountedProductSubtotal >= FREE_SHIPPING_THRESHOLD) {
    return { fee: 0, isRemoteIsland: isRemote, freeThreshold: FREE_SHIPPING_THRESHOLD };
  }
  return {
    fee: isRemote ? REMOTE_ISLAND_SHIPPING_FEE : STANDARD_SHIPPING_FEE,
    isRemoteIsland: isRemote,
    freeThreshold: FREE_SHIPPING_THRESHOLD,
  };
}

export function hasEmojiOrControl(raw: string): boolean {
  // Rejects control chars and pictographic emojis
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(raw)) return true;
  if (/\p{Extended_Pictographic}/u.test(raw)) return true;
  return false;
}

export function isValidCustomerName(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 1 || s.length > 60) return false;
  if (hasEmojiOrControl(s)) return false;
  if (!/[\p{L}\p{N}]/u.test(s)) return false;
  return true;
}

export function isValidCustomerKana(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true; // Optional when omitted
  if (s.length > 80) return false;
  if (hasEmojiOrControl(s)) return false;
  // Accept Katakana, Hiragana, middle dot, long vowel, spaces (reject Latin letters/digits/emoji)
  return /^[ァ-ヶぁ-んー・\s　]+$/.test(s);
}

/**
 * Standard Luhn mod-10 checksum validation for credit card numbers.
 */
export function isValidLuhn(digits: string): boolean {
  if (!/^\d{14,16}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(digits: string): { brand: string; expectedLengths: number[]; cscLength: number } {
  if (/^3[47]/.test(digits)) {
    return { brand: "American Express", expectedLengths: [15], cscLength: 4 };
  }
  if (/^(30[0-5]|36|38|39)/.test(digits)) {
    return { brand: "Diners Club", expectedLengths: [14, 16], cscLength: 3 };
  }
  if (/^35/.test(digits)) {
    return { brand: "JCB", expectedLengths: [16], cscLength: 3 };
  }
  if (/^4/.test(digits)) {
    return { brand: "VISA", expectedLengths: [16], cscLength: 3 };
  }
  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(digits)) {
    return { brand: "Mastercard", expectedLengths: [16], cscLength: 3 };
  }
  return { brand: "クレジットカード", expectedLengths: [14, 15, 16], cscLength: 3 };
}

export function isValidCardholderName(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 2 || s.length > 60) return false;
  if (hasEmojiOrControl(s)) return false;
  // ASCII uppercase/lowercase letters + spaces/hyphen/dot OR Katakana (reject Hiragana)
  return /^[A-Za-z][A-Za-z\s.\-']+$/.test(s) || /^[ァ-ヶー\s　]+$/.test(s);
}

export function validateCardExpiry(raw: string): { ok: boolean; normalized?: string; reason?: string } {
  if (typeof raw !== "string") {
    return { ok: false, reason: "有効期限は MM/YY 形式（例：08/29）で入力してください。" };
  }
  const match = raw.trim().match(/^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/);
  if (!match) {
    return { ok: false, reason: "有効期限は MM/YY 形式（例：08/29）で正しく入力してください。" };
  }
  const mm = Number(match[1]);
  const yy = Number(match[2]);
  const fullYear = 2000 + yy;
  const now = getJstNow(0);
  if (fullYear < now.year || (fullYear === now.year && mm < now.month)) {
    return { ok: false, reason: "有効期限が切れているカードはご利用いただけません。" };
  }
  if (fullYear > now.year + 15) {
    return { ok: false, reason: "有効期限の年が正しくありません。" };
  }
  return { ok: true, normalized: `${match[1]}/${match[2]}` };
}

/**
 * Computes exact next shipping date, earliest selectable delivery date, max selectable date,
 * delivery range, and cancel deadline (unified 14:00 business-day cutoff with zero gap).
 */
export function getShippingScheduleJst(prefecture = "東京都", postalCode = ""): {
  shipIso: string;
  minDeliveryIso: string;
  maxDeliveryIso: string;
  deliveryRangeLabel: string;
  cancelDeadlineIso: string;
  leadDaysMin: number;
  leadDaysMax: number;
  isRemoteIsland: boolean;
} {
  const now = getJstNow(0);
  const nowHour = Number(now.isoTimestamp.slice(11, 13));
  const sameDay = isBusinessDayJst(0) && nowHour < 14;
  let shipOffset = sameDay ? 0 : 1;
  while (!isBusinessDayJst(shipOffset) && shipOffset < 16) {
    shipOffset += 1;
  }
  const shipDate = getJstNow(shipOffset);
  const isRemote = isRemoteIslandShipping(prefecture, postalCode);
  const isFar = prefecture === "北海道" || ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県"].includes(prefecture);
  const leadMin = isRemote ? 2 : isFar ? 2 : 1;
  const leadMax = isRemote ? 4 : isFar ? 3 : 2;

  let minOff = shipOffset + leadMin;
  while (CLOSED_MMDD.has(getJstNow(minOff).mmdd) && minOff < 22) minOff += 1;
  let maxOff = Math.max(minOff + 1, shipOffset + leadMax);
  while (CLOSED_MMDD.has(getJstNow(maxOff).mmdd) && maxOff < 24) maxOff += 1;

  const minD = getJstNow(minOff);
  const maxD = getJstNow(maxOff);
  const deliveryRangeLabel =
    minD.isoDate === maxD.isoDate
      ? `${minD.year}年${minD.month}月${minD.day}日`
      : `${minD.year}年${minD.month}月${minD.day}日〜${maxD.month}月${maxD.day}日`;

  return {
    shipIso: shipDate.isoDate,
    minDeliveryIso: minD.isoDate,
    maxDeliveryIso: getJstNow(35).isoDate,
    deliveryRangeLabel,
    cancelDeadlineIso: `${shipDate.isoDate}T14:00:00+09:00`,
    leadDaysMin: leadMin,
    leadDaysMax: leadMax,
    isRemoteIsland: isRemote,
  };
}

export function getEarliestSelectableDeliveryDateJst(prefecture = "東京都", postalCode = ""): {
  minIso: string;
  maxIso: string;
} {
  const s = getShippingScheduleJst(prefecture, postalCode);
  return { minIso: s.minDeliveryIso, maxIso: s.maxDeliveryIso };
}

export function validateDeliveryDate(
  rawDate: string,
  prefecture = "東京都",
  postalCode = ""
): { ok: boolean; reason?: string } {
  const s = rawDate.trim();
  if (!s) return { ok: true };
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { ok: false, reason: "配送希望日は YYYY-MM-DD 形式で指定してください。" };
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== m || check.getUTCDate() !== d) {
    return { ok: false, reason: "存在しない日付が指定されています。" };
  }
  const todayIso = getJstNow(0).isoDate;
  if (s < todayIso) {
    return { ok: false, reason: "過去の日付は配送希望日に指定できません。" };
  }
  const mmdd = `${match[2]}-${match[3]}`;
  if (mmdd >= "12-29" || mmdd <= "01-03") {
    return {
      ok: false,
      reason: "年末年始休業期間（12月29日〜1月3日）は配送希望日に指定できません。1月4日以降をご選択ください。",
    };
  }
  const { minIso, maxIso } = getEarliestSelectableDeliveryDateJst(prefecture, postalCode);
  if (s < minIso) {
    return {
      ok: false,
      reason: `配送希望日はお届け地域に応じた最短日（${minIso}）以降をご指定ください。`,
    };
  }
  if (s > maxIso) {
    return {
      ok: false,
      reason: `配送希望日は ${maxIso} 以内の日付をご指定ください。`,
    };
  }
  return { ok: true };
}

/**
 * High-entropy order / RMA / inquiry / safety report ID generator (>40 bits entropy + check char).
 */
const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function computeCheckChar(payload: string): string {
  let acc = 0;
  for (let i = 0; i < payload.length; i++) {
    acc = (acc * 31 + payload.charCodeAt(i)) % ID_ALPHABET.length;
  }
  return ID_ALPHABET[acc];
}

export function generateHighEntropyCode(prefix: "MF" | "RMA" | "INQ" | "SFR" | "DSR"): string {
  const compact = getJstNow(0).compact;
  const bytes = new Uint8Array(7);
  crypto.getRandomValues(bytes);
  let body = "";
  for (let i = 0; i < 7; i++) {
    body += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  const check = computeCheckChar(`${prefix}-${compact}-${body}`);
  return `${prefix}-${compact}-${body}${check}`;
}

export function isValidOrderNumberFormat(raw: string): boolean {
  const s = raw.trim().toUpperCase();
  // Accept both new high-entropy 8-char alphanumeric+check orders AND legacy 4-digit orders already stored in D1
  if (/^MF-\d{8}-[2-9A-HJ-NP-Z]{8}$/.test(s)) {
    const core = s.slice(0, -1);
    const check = s.slice(-1);
    return computeCheckChar(core) === check;
  }
  if (/^MF-\d{8}-\d{4}$/.test(s)) return true;
  return false;
}

export function isValidRmaNumberFormat(raw: string): boolean {
  const s = raw.trim().toUpperCase();
  return /^RMA-\d{8}-[2-9A-HJ-NP-Z]{8}$/.test(s) || /^RMA-\d{8}-\d{4}$/.test(s);
}

/**
 * GS1 JAN-13 / EAN-13 check digit validator.
 */
export function validateJan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += (code.charCodeAt(i) - 48) * (i % 2 === 0 ? 1 : 3);
  }
  return (10 - (sum % 10)) % 10 === code.charCodeAt(12) - 48;
}

/**
 * Japan National Tax Agency 13-digit Corporate Number (法人番号) mod-9 check digit validator.
 */
export function validateCorporateNumberJp(num: string): boolean {
  if (!/^\d{13}$/.test(num)) return false;
  const check = num.charCodeAt(0) - 48;
  const body = num.slice(1);
  let sum = 0;
  for (let n = 1; n <= 12; n++) {
    const p = body.charCodeAt(12 - n) - 48;
    const q = n % 2 === 1 ? 1 : 2;
    sum += p * q;
  }
  return 9 - (sum % 9) === check;
}

/**
 * Detect official impersonation in public reviews / board posts / replies.
 */
export function isOfficialImpersonation(name: string, role?: string): boolean {
  const combined = `${name || ""} ${role || ""}`.normalize("NFKC").toLowerCase();
  const blockedTerms = [
    "公式",
    "mono field",
    "monofield",
    "モノフィールド",
    "運営",
    "事務局",
    "管理者",
    "スタッフ",
    "カスタマーサポート",
    "サポート担当",
    "代表取締",
    "社長",
    "店長",
    "official",
    "admin",
    "moderator",
    "staff",
    "support",
    "購入確認済",
    "認証済",
  ];
  return blockedTerms.some((term) => combined.includes(term));
}

/**
 * Detect PII, card numbers, private order/RMA numbers, or prohibited external URLs in public posts.
 */
export function detectPublicPiiLeakage(
  text: string,
  options?: { blockExternalUrls?: boolean; contextLabel?: string }
): string | null {
  const label = options?.contextLabel || "公開投稿";
  const normalized = text.normalize("NFKC");

  if (options?.blockExternalUrls !== false) {
    if (/https?:\/\/|www\.[a-z0-9-]+/i.test(normalized)) {
      return `${label}に外部URL・リンクを記載することはできません。`;
    }
  }
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(normalized)) {
    return `個人情報保護のため、${label}にメールアドレスを記載しないでください。`;
  }
  if (/(?:\+?81|0)\d{1,4}[-\s]?\d{2,4}[-\s]?\d{3,4}/.test(normalized)) {
    return `個人情報保護のため、${label}に電話番号を記載しないでください。`;
  }
  if (/(?:\d[-\s]?){14,16}/.test(normalized)) {
    const matches = normalized.match(/(?:\d[-\s]?){14,16}/g) || [];
    for (const m of matches) {
      const digits = m.replace(/\D/g, "");
      if (digits.length >= 14 && digits.length <= 16) {
        return `セキュリティ保護のため、${label}にクレジットカード番号や口座番号等の長い数列を記載しないでください。`;
      }
    }
  }
  if (/\b(?:MF|RMA|INQ|SFR|DSR)-\d{8}-[A-Z0-9]{4,8}\b/i.test(normalized)) {
    return `個人情報保護のため、${label}にご注文番号・受付番号を記載しないでください（お問い合わせ窓口をご利用ください）。`;
  }
  if (/〒\s*\d{3}-\d{4}/.test(normalized)) {
    return `個人情報保護のため、${label}に郵便番号・ご住所を記載しないでください。`;
  }
  return null;
}

/**
 * Detect external URLs, email addresses, card numbers, order IDs, or phone numbers in public review submissions.
 */
export function detectReviewProhibitedContent(text: string): string | null {
  return detectPublicPiiLeakage(text, { blockExternalUrls: true, contextLabel: "レビュー本文" });
}

// =====================================================================
// Full Japanese Normalization + Synonym / Reading + Operator Search
// =====================================================================

export function normalizeJaText(raw: string): string {
  // NFKC converts fullwidth ASCII & halfwidth Katakana -> standard forms
  let s = raw.normalize("NFKC").toLowerCase();
  // Convert Hiragana (\u3041-\u3096) to Katakana (\u30A1-\u30F6) for unified kana matching
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0x3041 && code <= 0x3096) {
      out += String.fromCharCode(code + 0x60);
    } else {
      out += s[i];
    }
  }
  return out;
}

// Synonym dictionary (all keys already normalized via normalizeJaText)
const SEARCH_SYNONYMS: Record<string, string[]> = {
  earphone: ["イヤホン", "ワイヤレスイヤホン", "骨伝導イヤホン"],
  earphones: ["イヤホン", "ワイヤレスイヤホン", "骨伝導イヤホン"],
  earbud: ["イヤホン", "完全ワイヤレスイヤホン"],
  earbuds: ["イヤホン", "完全ワイヤレスイヤホン"],
  イヤホン: ["イヤホン", "earphone"],
  イヤフォン: ["イヤホン", "earphone"],
  イアホン: ["イヤホン", "earphone"],
  headphone: ["ヘッドホン", "ワイヤレスヘッドホン"],
  headphones: ["ヘッドホン", "ワイヤレスヘッドホン"],
  ヘッドフォン: ["ヘッドホン"],
  speaker: ["スピーカー"],
  スピーカ: ["スピーカー"],
  mic: ["コンデンサーマイク", "マイク"],
  microphone: ["コンデンサーマイク", "マイク"],
  マイク: ["コンデンサーマイク", "usbコンデンサーマイク"],
  battery: ["バッテリー", "モバイルバッテリー", "乾電池", "半固体電池"],
  powerbank: ["モバイルバッテリー", "半固体電池"],
  モババ: ["モバイルバッテリー"],
  モバイ: ["モバイルバッテリー"],
  charger: ["充電器", "充電スタンド", "gan"],
  充電: ["充電器", "充電スタンド", "モバイルバッテリー", "充電式"],
  cable: ["ケーブル", "type-c"],
  "usb-c": ["type-c", "usb-c", "usb 3.0 type-c"],
  usbc: ["type-c", "usb-c"],
  typec: ["type-c", "usb-c"],
  hub: ["ハブ", "usbハブ"],
  keyboard: ["キーボード", "無線キーボード"],
  mouse: ["マウス", "エルゴノミクスマウス"],
  lantern: ["ランタン", "ledランタン"],
  提灯: ["ランタン", "ledランタン"],
  チョウチン: ["ランタン", "ledランタン"],
  ライト: ["ランタン", "ledランタン"],
  kettle: ["ケトル", "電気ケトル"],
  ヤカン: ["ケトル", "電気ケトル"],
  薬缶: ["ケトル", "電気ケトル"],
  tumbler: ["タンブラー"],
  水筒: ["タンブラー"],
  スイトウ: ["タンブラー"],
  ボトル: ["タンブラー", "ボトル"],
  ゴミ箱: ["ゴミ箱", "ダストボックス"],
  ゴミバコ: ["ゴミ箱", "ダストボックス"],
  ダストボックス: ["ゴミ箱"],
  ハサミ: ["バサミ", "ハサミ", "キッチンバサミ", "果物バサミ"],
  バサミ: ["バサミ", "ハサミ"],
  鋏: ["バサミ", "ハサミ"],
  ラズパイ: ["raspberry pi", "raspi"],
  ラズベリーパイ: ["raspberry pi"],
  ブルーレイ: ["bd-r", "ブルーレイ"],
  bluray: ["bd-r"],
  "blu-ray": ["bd-r"],
  カード: ["sdカード", "sdxc", "microsd", "カード"],
  sdカード: ["sdxc", "sdカード", "microsd"],
  wallet: ["財布"],
  サイフ: ["財布"],
  towel: ["タオル"],
  sponge: ["スポンジ"],
  vase: ["花瓶", "フラワーベース"],
  カビン: ["花瓶", "フラワーベース"],
  scissors: ["バサミ", "ハサミ"],
  ブルートゥース: ["bluetooth"],
  ブルーツース: ["bluetooth"],
  mizt: ["mzit", "mizt"],
  mzit: ["mzit", "mizt"],
  phece: ["phece"],
  ホウチョウトギ: ["包丁研ぎ", "シャープナー"],
  シャープナー: ["包丁研ぎ"],
  エンピツ: ["鉛筆"],
  デンチ: ["乾電池", "電池"],
  ワリバシ: ["割り箸"],
  ツマヨウジ: ["爪楊枝"],
  フセン: ["付箋"],
};

export function normalizeBrandAlias(raw: string): string {
  const s = normalizeJaText(raw).trim();
  if (s === "mizt" || s === "mzit") return "mzit";
  if (s === "phece") return "phece";
  if (s === "mono field" || s === "monofield" || s === "mono field select") return "mono field select";
  return s;
}

export interface SearchableProductFields {
  id: string;
  slug?: string;
  sku: string;
  brand?: string;
  name: string;
  englishName?: string;
  category: string;
  price?: number;
  shortDescription?: string;
  specsText?: string;
  variantsText?: string;
}

/**
 * Multi-word AND search with:
 * - NFKC + Hiragana/Katakana + long-vowel normalization
 * - Price operators (<=3000, >=1000, 3000円以下, 1000..5000) & exclusion (-word)
 * - Hyphen-insensitive SKU/alias matching
 * - Compound word & brand+name concatenation matching
 * - Token-boundary protection preventing false hits (e.g. マイク vs マイクロSD, カード vs 財布)
 */
export function scoreProductSearch(p: SearchableProductFields, rawQuery: string): number {
  const trimmed = rawQuery.trim();
  if (!trimmed) return 1;
  // Reject punctuation-only / noise 1-char symbol queries (e.g. "・", "-", "/")
  const strippedNoise = trimmed.replace(/[・\-_/.,!?'"()（）\[\]【】\s\u3000]/g, "");
  if (!strippedNoise) return 0;

  const normQuery = normalizeJaText(trimmed);
  const rawTokens = normQuery.split(/[\s\u3000]+/).filter(Boolean);
  if (rawTokens.length === 0) return 1;

  const name = normalizeJaText(p.name);
  const en = normalizeJaText(p.englishName || "");
  const sku = normalizeJaText(p.sku);
  const skuCompact = sku.replace(/[-\s]/g, "");
  const id = normalizeJaText(p.id);
  const slug = normalizeJaText(p.slug || "");
  const brand = normalizeJaText(p.brand || "");
  const cat = normalizeJaText(p.category);
  const shortDesc = normalizeJaText(p.shortDescription || "");
  const specs = normalizeJaText(p.specsText || "");
  const variants = normalizeJaText(p.variantsText || "");
  const brandPlusName = `${brand}${name}`.replace(/\s+/g, "");
  const fullCompact = `${brand}${name}${en}${variants}`.replace(/[\s\-・()（）]/g, "");

  let totalScore = 0;
  let positiveTerms = 0;

  for (const tok of rawTokens) {
    // Price operators
    const rangeMatch = tok.match(/^(\d+)\.\.(\d+)$/);
    if (rangeMatch) {
      const lo = Number(rangeMatch[1]);
      const hi = Number(rangeMatch[2]);
      if (typeof p.price === "number" && (p.price < lo || p.price > hi)) return 0;
      totalScore += 10;
      continue;
    }
    const leMatch = tok.match(/^(?:<=(\d+)|(\d+)円?以下)$/);
    if (leMatch) {
      const cap = Number(leMatch[1] || leMatch[2]);
      if (typeof p.price === "number" && p.price > cap) return 0;
      totalScore += 10;
      continue;
    }
    const geMatch = tok.match(/^(?:>=(\d+)|(\d+)円?以上)$/);
    if (geMatch) {
      const floor = Number(geMatch[1] || geMatch[2]);
      if (typeof p.price === "number" && p.price < floor) return 0;
      totalScore += 10;
      continue;
    }

    // Exclusion operator (-word)
    if (tok.startsWith("-") && tok.length >= 2) {
      const excl = tok.slice(1);
      if (name.includes(excl) || brand.includes(excl) || cat.includes(excl) || variants.includes(excl)) {
        return 0;
      }
      continue;
    }

    // Skip standalone punctuation
    if (!tok.replace(/[・\-_/.,!?]/g, "")) continue;
    positiveTerms += 1;

    // Expand synonyms + long-vowel stripped form
    const tokNoChoon = tok.replace(/ー/g, "");
    const baseAlts = SEARCH_SYNONYMS[tok] || SEARCH_SYNONYMS[tokNoChoon] || [tok];
    const alts = Array.from(new Set(baseAlts.map((x) => normalizeJaText(x))));
    const tokCompact = tok.replace(/[-\s・]/g, "");

    // False-positive boundary guards for short ambiguous terms
    const isMicTerm = tok === "マイク" || tok === "mic";
    const isCardTerm = tok === "カード" || tok === "card";
    const isEarphoneTerm = tok === "イヤホン" || tok === "earphone" || tok === "earphones" || tok === "イヤフォン" || tok === "イアホン";

    let tokenBest = 0;

    for (const candidate of alts) {
      const candCompact = candidate.replace(/[-\s・]/g, "");
      if (sku === candidate || (tokCompact.length >= 4 && skuCompact === tokCompact)) {
        tokenBest = Math.max(tokenBest, 140);
      } else if (sku.includes(candidate) || (tokCompact.length >= 4 && skuCompact.includes(tokCompact))) {
        tokenBest = Math.max(tokenBest, 105);
      }

      if (isMicTerm) {
        // Match real microphone / mic-capable products, NOT "マイクロSD" / "マイクロファイバー" / "マイクロギザ"
        const nameClean = name.replace(/マイクロ/g, "");
        if (nameClean.includes("マイク") || name.includes(candidate)) {
          tokenBest = Math.max(tokenBest, 95);
        }
        const specsClean = specs.replace(/マイクロ/g, "");
        if (specsClean.includes("マイク")) {
          tokenBest = Math.max(tokenBest, 35);
        }
        continue;
      }

      if (isCardTerm) {
        // Match SD/microSD/card reader products cleanly, avoid wallet "カードポケット" drowning real cards
        if (name.includes("カード") || name.includes("sdxc") || name.includes("microsd")) {
          tokenBest = Math.max(tokenBest, 95);
        } else if (variants.includes("カードリーダー")) {
          tokenBest = Math.max(tokenBest, 60);
        }
        continue;
      }

      if (name.includes(candidate)) {
        tokenBest = Math.max(tokenBest, isEarphoneTerm ? 110 : 85);
      }
      if (en.includes(candidate)) {
        tokenBest = Math.max(tokenBest, 70);
      }
      if (brand === candidate || brand.includes(candidate)) {
        tokenBest = Math.max(tokenBest, 65);
      }
      if (variants.includes(candidate)) {
        tokenBest = Math.max(tokenBest, 60);
      }
      if (id.includes(candidate) || slug.includes(candidate)) {
        tokenBest = Math.max(tokenBest, 55);
      }
      if (candCompact.length >= 4 && (brandPlusName.includes(candCompact) || fullCompact.includes(candCompact))) {
        tokenBest = Math.max(tokenBest, 65);
      }
      if (cat.includes(candidate)) {
        tokenBest = Math.max(tokenBest, 45);
      }
      if (specs.includes(candidate)) {
        tokenBest = Math.max(tokenBest, isEarphoneTerm ? 10 : 35);
      }
      if (shortDesc.includes(candidate)) {
        tokenBest = Math.max(tokenBest, isEarphoneTerm ? 8 : 20);
      }
    }

    // Compound Japanese word split fallback (e.g., "Bluetoothスピーカー" -> ["bluetooth", "スピーカー"], "折りたたみケトル" -> ["折りたたみ", "ケトル"])
    if (tokenBest === 0 && tok.length >= 4) {
      const subParts = tok
        .replace(/([a-z0-9]+)([^\x00-\x7F]+)/g, "$1 $2")
        .replace(/([^\x00-\x7F]+)([a-z0-9]+)/g, "$1 $2")
        .split(/\s+/)
        .filter((s) => s.length >= 2);
      if (subParts.length >= 2) {
        const subScore = scoreProductSearch(p, subParts.join(" "));
        if (subScore > 0) tokenBest = Math.min(75, Math.floor(subScore / subParts.length));
      } else if (tok.length >= 5) {
        // Try splitting Japanese compound like "折りたたみケトル" -> check if first 3+ chars and last 2+ chars both match
        const hay = `${name} ${variants} ${cat} ${specs}`;
        for (let cut = 2; cut <= tok.length - 2; cut++) {
          const left = tok.slice(0, cut);
          const right = tok.slice(cut);
          const rAlts = SEARCH_SYNONYMS[right] || [right];
          if (hay.includes(left) && rAlts.some((ra) => hay.includes(normalizeJaText(ra)))) {
            tokenBest = 58;
            break;
          }
        }
      }
    }

    if (tokenBest === 0) return 0; // Strict AND across all words
    totalScore += tokenBest;
  }

  // Filter out weak accessory-only matches when searching explicitly for "イヤホン"
  if (
    positiveTerms === 1 &&
    (normQuery === "イヤホン" || normQuery === "earphone" || normQuery === "earphones" || normQuery === "イヤフォン") &&
    totalScore < 40
  ) {
    return 0;
  }

  return totalScore > 0 ? totalScore : positiveTerms === 0 ? 1 : 0;
}

export function computeRecommendationScore(p: {
  salesCount: number;
  avgRating: number;
  reviewCount: number;
  stock: number;
  isFeatured?: boolean;
}): number {
  const inStockBonus = p.stock > 0 ? 500 : -1000;
  const featuredBonus = p.isFeatured ? 45 : 0;
  const ratingScore = p.avgRating * 80;
  const salesScore = Math.sqrt(Math.max(0, p.salesCount)) * 18;
  const reviewConfidence = Math.min(40, p.reviewCount) * 1.5;
  return inStockBonus + featuredBonus + ratingScore + salesScore + reviewConfidence;
}

/**
 * Check if a product is a consumable / non-electronics item ineligible for 1-year electronics warranty.
 */
export function isConsumableOrHygieneProduct(productId: string, category: string): boolean {
  const consumableIds = new Set([
    "p01-battery",
    "p03-pencil",
    "p11-nozia50",
    "p12-nozia100",
    "p24-shera-brush",
    "p26-shera-sponge",
    "p28-shera-sticky",
    "p31-shera-towel",
    "p34-shera-toothpick",
    "p35-shera-chopsticks",
  ]);
  return consumableIds.has(productId) || category === "生活雑貨・文具" && consumableIds.has(productId);
}
