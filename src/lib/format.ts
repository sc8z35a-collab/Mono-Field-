import type { Product, ProductVariant } from "../types";

export function formatYen(amount: number): string {
  return `¥${Math.round(amount).toLocaleString("ja-JP")}`;
}

/**
 * Formats ISO date string (YYYY-MM-DD or ISO timestamp) in JST to Japanese full date: YYYY年M月D日
 */
export function formatJapaneseDate(iso: string): string {
  if (!iso) return "";
  const dateOnly = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    return `${Number(dateOnly[1])}年${Number(dateOnly[2])}月${Number(dateOnly[3])}日`;
  }
  const ts = Date.parse(iso);
  if (Number.isFinite(ts)) {
    const jst = new Date(ts + 9 * 60 * 60 * 1000);
    return `${jst.getUTCFullYear()}年${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日`;
  }
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${Number(match[1])}年${Number(match[2])}月${Number(match[3])}日`;
}

/**
 * Formats ISO timestamp consistently in JST: YYYY年M月D日 HH:MM (JST)
 */
export function formatJapaneseDateTime(iso: string): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (Number.isFinite(ts) && iso.includes("T")) {
    const jst = new Date(ts + 9 * 60 * 60 * 1000);
    const hh = String(jst.getUTCHours()).padStart(2, "0");
    const mm = String(jst.getUTCMinutes()).padStart(2, "0");
    return `${jst.getUTCFullYear()}年${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日 ${hh}:${mm}`;
  }
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return formatJapaneseDate(iso);
  return `${Number(match[1])}年${Number(match[2])}月${Number(match[3])}日 ${match[4]}:${match[5]}`;
}

export function getClientCardMeta(raw: string): { brand: string; expectedLengths: number[]; cscLength: number } {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return { brand: "", expectedLengths: [14, 15, 16], cscLength: 3 };
  if (/^3[47]/.test(digits)) return { brand: "AMEX", expectedLengths: [15], cscLength: 4 };
  if (/^(30[0-5]|36|38|39)/.test(digits)) return { brand: "Diners", expectedLengths: [14, 16], cscLength: 3 };
  if (/^35/.test(digits)) return { brand: "JCB", expectedLengths: [16], cscLength: 3 };
  if (/^4/.test(digits)) return { brand: "VISA", expectedLengths: [16], cscLength: 3 };
  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(digits)) {
    return { brand: "Mastercard", expectedLengths: [16], cscLength: 3 };
  }
  return { brand: "", expectedLengths: [14, 15, 16], cscLength: 3 };
}

export function detectClientCardBrand(raw: string): string {
  return getClientCardMeta(raw).brand;
}

export function formatCardNumberDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 16);
  const meta = getClientCardMeta(digits);
  if (meta.brand === "AMEX") {
    const a = digits.slice(0, 4);
    const b = digits.slice(4, 10);
    const c = digits.slice(10, 15);
    return [a, b, c].filter(Boolean).join(" ");
  }
  if (meta.brand === "Diners" && digits.length <= 14) {
    const a = digits.slice(0, 4);
    const b = digits.slice(4, 10);
    const c = digits.slice(10, 14);
    return [a, b, c].filter(Boolean).join(" ");
  }
  const groups = digits.match(/.{1,4}/g);
  return groups ? groups.join(" ") : "";
}

export function formatCardExpiryDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function formatPostalCodeDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 7);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)}-${digits.slice(3)}`;
}

export function isValidClientLuhn(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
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

export function isValidClientEmail(raw: string): boolean {
  if (!raw || raw !== raw.trim() || raw.length > 120) return false;
  if (/[^\x21-\x7E]/.test(raw)) return false;
  const parts = raw.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  if (!domain || domain.length > 253 || !domain.includes(".") || domain.includes("..")) return false;
  const labels = domain.split(".");
  if (labels.some((l) => !l || l.length > 63 || l.startsWith("-") || l.endsWith("-") || !/^[A-Za-z0-9-]+$/.test(l))) {
    return false;
  }
  return /^[A-Za-z]{2,24}$/.test(labels[labels.length - 1]);
}

export function isValidClientPhone(raw: string): boolean {
  const cleaned = raw.trim();
  if (!cleaned || cleaned.length > 16 || cleaned.startsWith("+") || !/^[0-9-]+$/.test(cleaned)) return false;
  if (cleaned.startsWith("-") || cleaned.endsWith("-") || cleaned.includes("--")) return false;
  const digits = cleaned.replace(/-/g, "");
  return (
    /^0[789]0\d{8}$/.test(digits) ||
    /^050\d{8}$/.test(digits) ||
    /^0800\d{7}$/.test(digits) ||
    /^0[1-9]\d{8}$/.test(digits)
  );
}

export function isValidClientMobilePhone(raw: string): boolean {
  if (!isValidClientPhone(raw)) return false;
  return /^0[789]0\d{8}$/.test(raw.trim().replace(/-/g, ""));
}

export function isValidClientCardholder(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 2 || s.length > 60) return false;
  return /^[A-Za-z][A-Za-z\s.\-']+$/.test(s) || /^[ァ-ヶー\s　]+$/.test(s);
}

export function validateClientCardExpiry(raw: string): string | null {
  const m = raw.trim().match(/^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/);
  if (!m) return "有効期限は MM/YY 形式（例：08/29）で入力してください。";
  const mm = Number(m[1]);
  const fullYear = 2000 + Number(m[2]);
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const nowY = jst.getUTCFullYear();
  const nowM = jst.getUTCMonth() + 1;
  if (fullYear < nowY || (fullYear === nowY && mm < nowM)) {
    return "有効期限が切れているカードはご利用いただけません。";
  }
  if (fullYear > nowY + 15) return "有効期限の年が正しくありません。";
  return null;
}

export const JAPAN_PREFECTURES = [
  "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
  "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
  "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県",
  "岐阜県", "静岡県", "愛知県", "三重県",
  "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県",
  "鳥取県", "島根県", "岡山県", "広島県", "山口県",
  "徳島県", "香川県", "愛媛県", "高知県",
  "福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県",
] as const;

const POSTAL_PREFIX_TO_PREFS: Record<string, string[]> = {
  "00": ["北海道"], "04": ["北海道"], "05": ["北海道"], "06": ["北海道"], "07": ["北海道"], "08": ["北海道"], "09": ["北海道"],
  "01": ["秋田県"], "02": ["岩手県"], "03": ["青森県"],
  "10": ["東京都"], "11": ["東京都"], "12": ["東京都"], "13": ["東京都"], "14": ["東京都"], "15": ["東京都"], "16": ["東京都"], "17": ["東京都"], "18": ["東京都"], "19": ["東京都", "神奈川県"], "20": ["東京都"],
  "21": ["神奈川県"], "22": ["神奈川県"], "23": ["神奈川県"], "24": ["神奈川県"], "25": ["神奈川県"],
  "26": ["千葉県"], "27": ["千葉県"], "28": ["千葉県"], "29": ["千葉県"],
  "30": ["茨城県"], "31": ["茨城県"], "32": ["栃木県"],
  "33": ["埼玉県"], "34": ["埼玉県"], "35": ["埼玉県"], "36": ["埼玉県"], "37": ["群馬県"],
  "38": ["長野県"], "39": ["長野県"], "40": ["山梨県"],
  "41": ["静岡県"], "42": ["静岡県"], "43": ["静岡県"],
  "44": ["愛知県"], "45": ["愛知県"], "46": ["愛知県"], "47": ["愛知県"], "48": ["愛知県"], "49": ["愛知県", "三重県"],
  "50": ["岐阜県"], "51": ["三重県"], "52": ["滋賀県"],
  "53": ["大阪府"], "54": ["大阪府"], "55": ["大阪府"], "56": ["大阪府", "兵庫県"], "57": ["大阪府"], "58": ["大阪府"], "59": ["大阪府"],
  "60": ["京都府"], "61": ["京都府", "大阪府"], "62": ["京都府"], "63": ["奈良県"], "64": ["和歌山県", "三重県"],
  "65": ["兵庫県"], "66": ["兵庫県"], "67": ["兵庫県"], "68": ["鳥取県", "島根県"], "69": ["島根県"],
  "70": ["岡山県"], "71": ["岡山県"], "72": ["広島県"], "73": ["広島県"], "74": ["山口県"], "75": ["山口県"],
  "76": ["香川県"], "77": ["徳島県"], "78": ["高知県"], "79": ["愛媛県"],
  "80": ["福岡県"], "81": ["福岡県", "長崎県"], "82": ["福岡県"], "83": ["福岡県", "佐賀県"], "84": ["佐賀県", "長崎県"],
  "85": ["長崎県"], "86": ["熊本県"], "87": ["大分県", "福岡県"], "88": ["宮崎県"], "89": ["鹿児島県"],
  "90": ["沖縄県"], "91": ["福井県"], "92": ["石川県"], "93": ["富山県"], "94": ["新潟県"], "95": ["新潟県"],
  "96": ["福島県"], "97": ["福島県"], "98": ["宮城県"], "99": ["山形県"],
};

export function checkClientPostalPrefectureMatch(postalCode: string, prefecture: string): {
  matched: boolean;
  expected?: string[];
} {
  const digits = postalCode.replace(/\D/g, "");
  if (digits.length !== 7 || !prefecture) return { matched: true };
  const expected = POSTAL_PREFIX_TO_PREFS[digits.slice(0, 2)];
  if (!expected) return { matched: true };
  return { matched: expected.includes(prefecture), expected };
}

const REMOTE_ISLAND_PREFIXES = [
  "900", "901", "902", "903", "904", "905", "906", "907",
  "10001", "10002", "10003", "10004", "10005", "10006", "10011", "10012", "10014", "10015", "10016", "10017", "10021", "10022",
  "04314", "09701", "09702", "09703", "09704",
  "952", "684", "685",
  "8115", "817", "853", "8574", "8594", "8595",
  "8913", "8914", "8915", "8916", "8917", "8918", "8919", "894",
  "7614",
];

export function isClientRemoteIsland(prefecture: string, postalCode?: string): boolean {
  if (prefecture === "沖縄県") return true;
  const digits = (postalCode || "").replace(/\D/g, "");
  if (digits.length === 7) {
    return REMOTE_ISLAND_PREFIXES.some((p) => digits.startsWith(p));
  }
  return false;
}

export const FREE_SHIPPING_THRESHOLD = 3000;
export const STANDARD_SHIPPING_FEE = 660;
export const REMOTE_ISLAND_SHIPPING_FEE = 1320;
export const KONBINI_PAYMENT_FEE = 220;
export const GIFT_WRAPPING_FEE = 550;

export function calculateClientShippingFee(
  discountedProductSubtotal: number,
  prefecture = "東京都",
  postalCode = ""
): { fee: number; isRemoteIsland: boolean; shortfall: number } {
  const isRemoteIsland = isClientRemoteIsland(prefecture, postalCode);
  if (discountedProductSubtotal <= 0 || discountedProductSubtotal >= FREE_SHIPPING_THRESHOLD) {
    return { fee: 0, isRemoteIsland, shortfall: 0 };
  }
  return {
    fee: isRemoteIsland ? REMOTE_ISLAND_SHIPPING_FEE : STANDARD_SHIPPING_FEE,
    isRemoteIsland,
    shortfall: Math.max(0, FREE_SHIPPING_THRESHOLD - discountedProductSubtotal),
  };
}

export const DELIVERY_TIME_SLOTS = [
  "指定なし（最短お届け）",
  "午前中（8:00〜12:00）",
  "14:00〜16:00",
  "16:00〜18:00",
  "18:00〜20:00",
  "19:00〜21:00",
] as const;

export const KONBINI_STORES = [
  "セブン-イレブン",
  "ローソン",
  "ファミリーマート",
  "ミニストップ",
  "セイコーマート",
] as const;

export const GIFT_STYLES = [
  "簡易ギフト包装（ネイビーリボン）",
  "ギフトボックス（のし対応）",
  "ギフトボックス＋メッセージカード",
] as const;

export function getProductPath(product: { id: string; slug?: string }): string {
  return `/products/${product.slug || product.id}`;
}

export function getEffectiveVariant(
  product: Pick<Product, "price" | "stock" | "variants">,
  variantCode?: string
): ProductVariant | undefined {
  if (!product.variants || product.variants.length === 0) return undefined;
  return product.variants.find((v) => v.code === variantCode) || product.variants[0];
}

export function getEffectiveVariantPrice(
  product: Pick<Product, "price" | "stock" | "variants">,
  variantCode?: string
): number {
  const v = getEffectiveVariant(product, variantCode);
  return typeof v?.price === "number" ? v.price : product.price;
}

export function getEffectiveVariantStock(
  product: Pick<Product, "price" | "stock" | "variants">,
  variantCode?: string
): number {
  const v = getEffectiveVariant(product, variantCode);
  return typeof v?.stock === "number" ? v.stock : product.stock;
}

export interface StockDisplayInfo {
  label: string;
  tone: "ok" | "low" | "critical" | "out";
}

export function getStockDisplay(stock: number): StockDisplayInfo {
  const n = Math.max(0, Math.floor(stock));
  if (n === 0) return { label: "SOLD OUT（在庫切れ）", tone: "out" };
  if (n < 20) return { label: `残りわずか（残${n}点）`, tone: "critical" };
  if (n < 100) return { label: `残り${n}点`, tone: "low" };
  return { label: "在庫あり", tone: "ok" };
}

export function computeBalancedPercentages(distribution: Record<number, number>): Record<number, number> {
  const stars = [5, 4, 3, 2, 1];
  const counts = stars.map((s) => Math.max(0, Number(distribution[s] || 0)));
  const total = counts.reduce((sum, c) => sum + c, 0);
  if (total === 0) {
    return { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  }
  const exact = counts.map((c) => (c / total) * 100);
  const floors = exact.map((v) => Math.floor(v));
  const remainder = 100 - floors.reduce((sum, v) => sum + v, 0);
  const order = exact.map((v, i) => ({ i, frac: v - floors[i] })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainder && k < order.length; k++) {
    floors[order[k].i] += 1;
  }
  const result: Record<number, number> = {};
  stars.forEach((s, i) => {
    result[s] = floors[i];
  });
  return result;
}

const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

const YEAR_END_CLOSURE_MMDD = new Set(["12-29", "12-30", "12-31", "01-01", "01-02", "01-03"]);

const HOLIDAY_MMDD = new Set([
  "01-01", "01-02", "01-03",
  "02-11", "02-23", "03-20", "04-29",
  "05-03", "05-04", "05-05", "05-06",
  "08-11", "09-21", "09-22", "09-23",
  "11-03", "11-23", "12-29", "12-30", "12-31",
]);

function toJstDateParts(ms: number) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const dow = d.getUTCDay();
  const hour = d.getUTCHours();
  const mm = String(m).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return {
    y,
    m,
    day,
    dow,
    hour,
    iso: `${y}-${mm}-${dd}`,
    mmdd: `${mm}-${dd}`,
    label: `${m}月${day}日(${WEEKDAYS_JA[dow]})`,
  };
}

function isWarehouseBusinessDay(p: ReturnType<typeof toJstDateParts>): boolean {
  if (p.dow === 0 || p.dow === 6) return false;
  if (HOLIDAY_MMDD.has(p.mmdd)) return false;
  return true;
}

export interface ShippingForecast {
  todayIso: string;
  todayLabel: string;
  isSameDayEligible: boolean;
  shipDateIso: string;
  shipDateLabel: string;
  shipHeadline: string;
  shipDetail: string;
  cancelDeadlineLabel: string;
  arrivalRangeLabel: string;
  minDeliveryDateIso: string;
  maxDeliveryDateIso: string;
  isRemoteIsland: boolean;
  yearEndNotice: string | null;
}

export function getJstShippingForecast(prefecture = "東京都", postalCode = ""): ShippingForecast {
  const nowMs = Date.now();
  const today = toJstDateParts(nowMs);
  const todayIsBusiness = isWarehouseBusinessDay(today);
  const isSameDayEligible = todayIsBusiness && today.hour < 14;

  let shipOffset = isSameDayEligible ? 0 : 1;
  let shipParts = toJstDateParts(nowMs + shipOffset * 86400 * 1000);
  while (!isWarehouseBusinessDay(shipParts) && shipOffset < 16) {
    shipOffset += 1;
    shipParts = toJstDateParts(nowMs + shipOffset * 86400 * 1000);
  }

  const isRemoteIsland = isClientRemoteIsland(prefecture, postalCode);
  const isFar =
    prefecture === "北海道" ||
    ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県"].includes(prefecture);
  const transitMin = isRemoteIsland ? 2 : isFar ? 2 : 1;
  const transitMax = isRemoteIsland ? 4 : isFar ? 3 : 2;

  let arrStartOffset = shipOffset + transitMin;
  let arrivalStart = toJstDateParts(nowMs + arrStartOffset * 86400 * 1000);
  while (YEAR_END_CLOSURE_MMDD.has(arrivalStart.mmdd) && arrStartOffset < 22) {
    arrStartOffset += 1;
    arrivalStart = toJstDateParts(nowMs + arrStartOffset * 86400 * 1000);
  }
  let arrEndOffset = Math.max(arrStartOffset + 1, shipOffset + transitMax);
  let arrivalEnd = toJstDateParts(nowMs + arrEndOffset * 86400 * 1000);
  while (YEAR_END_CLOSURE_MMDD.has(arrivalEnd.mmdd) && arrEndOffset < 24) {
    arrEndOffset += 1;
    arrivalEnd = toJstDateParts(nowMs + arrEndOffset * 86400 * 1000);
  }

  let minDelivOffset = shipOffset + (isRemoteIsland ? 3 : 2);
  let minDelivery = toJstDateParts(nowMs + minDelivOffset * 86400 * 1000);
  while (YEAR_END_CLOSURE_MMDD.has(minDelivery.mmdd) && minDelivOffset < 24) {
    minDelivOffset += 1;
    minDelivery = toJstDateParts(nowMs + minDelivOffset * 86400 * 1000);
  }
  const maxDelivery = toJstDateParts(nowMs + 35 * 86400 * 1000);

  let shipHeadline = `${shipParts.label} 出荷予定`;
  let shipDetail = "";
  if (isSameDayEligible) {
    shipHeadline = `本日 ${shipParts.label} 当日出荷対象`;
    shipDetail = "本日 14:00 までの決済完了で当日出荷（ヤマト運輸宅急便）。14:00以降は翌営業日出荷となります。";
  } else if (YEAR_END_CLOSURE_MMDD.has(today.mmdd)) {
    shipDetail = `年末年始休業（12月29日〜1月3日）に伴い、最短 ${shipParts.label} より順次出荷いたします。`;
  } else if (!todayIsBusiness) {
    shipDetail = `土日祝日は倉庫出荷休業日のため、翌営業日の ${shipParts.label} に出荷いたします（土日・祝日の出荷は行っておりません）。`;
  } else {
    shipDetail = `本日の当日出荷締切（営業日14:00）を過ぎているため、翌営業日の ${shipParts.label} に出荷いたします。`;
  }

  const cancelDeadlineLabel = `${shipParts.label} 14:00 までオンライン発送前キャンセル可`;

  const isLateDec = today.mmdd >= "12-20" || today.mmdd <= "01-03";
  const yearEndNotice = isLateDec
    ? "年末年始の出荷案内：12月28日(月) 14:00までの決済確定分は年内出荷、12月29日(火)〜1月3日(日)は倉庫・電話窓口休業、1月4日(月)より順次出荷いたします（配送希望日指定は1月4日以降）。"
    : null;

  return {
    todayIso: today.iso,
    todayLabel: today.label,
    isSameDayEligible,
    shipDateIso: shipParts.iso,
    shipDateLabel: shipParts.label,
    shipHeadline,
    shipDetail,
    cancelDeadlineLabel,
    arrivalRangeLabel: `${arrivalStart.label}〜${arrivalEnd.label} お届け目安${isRemoteIsland ? "（沖縄・離島）" : ""}`,
    minDeliveryDateIso: minDelivery.iso,
    maxDeliveryDateIso: maxDelivery.iso,
    isRemoteIsland,
    yearEndNotice,
  };
}

export function validateClientDeliveryDate(rawDate: string, prefecture = "東京都", postalCode = ""): string | null {
  const s = rawDate.trim();
  if (!s) return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "配送希望日は YYYY-MM-DD 形式で入力してください。";
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== d) {
    return "存在しない日付が指定されています。";
  }
  const forecast = getJstShippingForecast(prefecture, postalCode);
  if (s < forecast.todayIso) {
    return "過去の日付は配送希望日に指定できません。";
  }
  const mmdd = `${m[2]}-${m[3]}`;
  if (YEAR_END_CLOSURE_MMDD.has(mmdd)) {
    return "年末年始休業期間（12月29日〜1月3日）は配送希望日に指定できません。1月4日以降をご選択ください。";
  }
  if (s < forecast.minDeliveryDateIso) {
    return `配送希望日は最短 ${forecast.minDeliveryDateIso} 以降の日付をご指定ください。`;
  }
  if (s > forecast.maxDeliveryDateIso) {
    return `配送希望日は ${forecast.maxDeliveryDateIso} 以内の日付をご指定ください。`;
  }
  return null;
}

export function clearCheckoutDraft(): void {
  try {
    sessionStorage.removeItem("monofield_checkout_draft_v2");
    sessionStorage.removeItem("monofield_checkout_draft_v1");
  } catch {
    // ignore
  }
}
