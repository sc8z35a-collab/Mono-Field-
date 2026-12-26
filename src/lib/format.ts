export function formatYen(amount: number): string {
  return `¥${Math.round(amount).toLocaleString("ja-JP")}`;
}

/**
 * Formats ISO date string (YYYY-MM-DD or ISO timestamp) to Japanese full date: YYYY年M月D日
 */
export function formatJapaneseDate(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return `${year}年${month}月${day}日`;
}

export function formatJapaneseDateTime(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return formatJapaneseDate(iso);
  return `${Number(match[1])}年${Number(match[2])}月${Number(match[3])}日 ${match[4]}:${match[5]}`;
}

export function formatCardNumberDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 16);
  const groups = digits.match(/.{1,4}/g);
  return groups ? groups.join(" ") : "";
}

export function formatCardExpiryDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function detectClientCardBrand(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (/^4/.test(digits)) return "VISA";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^35(2[89]|[3-8])/.test(digits)) return "JCB";
  if (/^3[47]/.test(digits)) return "AMEX";
  if (/^(30[0-5]|36|38)/.test(digits)) return "Diners";
  return "";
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

export function getProductPath(product: { id: string; slug?: string }): string {
  return `/products/${product.slug || product.id}`;
}

const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

// National holidays + Year-End/New-Year warehouse closure (12/30 - 01/03)
const HOLIDAY_MMDD = new Set([
  "01-01", "01-02", "01-03",
  "02-11", "02-23", "03-20", "04-29",
  "05-03", "05-04", "05-05", "05-06",
  "08-11", "09-21", "09-22", "09-23",
  "11-03", "11-23", "12-30", "12-31",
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
  todayLabel: string;
  isSameDayEligible: boolean;
  shipDateIso: string;
  shipDateLabel: string;
  shipHeadline: string;
  shipDetail: string;
  arrivalRangeLabel: string;
  minDeliveryDateIso: string;
  maxDeliveryDateIso: string;
  yearEndNotice: string | null;
}

export function getJstShippingForecast(prefecture?: string): ShippingForecast {
  const nowMs = Date.now();
  const today = toJstDateParts(nowMs);
  const todayIsBusiness = isWarehouseBusinessDay(today);
  const isSameDayEligible = todayIsBusiness && today.hour < 14;

  let shipOffset = isSameDayEligible ? 0 : 1;
  let shipParts = toJstDateParts(nowMs + shipOffset * 86400 * 1000);
  while (!isWarehouseBusinessDay(shipParts) && shipOffset < 14) {
    shipOffset += 1;
    shipParts = toJstDateParts(nowMs + shipOffset * 86400 * 1000);
  }

  const isRemoteArea = Boolean(
    prefecture && (prefecture.includes("沖縄") || prefecture.includes("北海道") || prefecture.includes("鹿児島"))
  );
  const transitMin = isRemoteArea ? 2 : 1;
  const transitMax = prefecture?.includes("沖縄") ? 4 : 2;
  const arrivalStart = toJstDateParts(nowMs + (shipOffset + transitMin) * 86400 * 1000);
  const arrivalEnd = toJstDateParts(nowMs + (shipOffset + transitMax) * 86400 * 1000);

  // Delivery date picker earliest selectable date: shipDate + 2 days (never a same-day/Sunday impossibility)
  const minDelivery = toJstDateParts(nowMs + (shipOffset + 2) * 86400 * 1000);
  const maxDelivery = toJstDateParts(nowMs + 35 * 86400 * 1000);

  let shipHeadline = `${shipParts.label} 出荷予定`;
  let shipDetail = "";
  if (isSameDayEligible) {
    shipHeadline = `本日 ${shipParts.label} 当日出荷対象`;
    shipDetail = "本日 14:00 までの決済完了で当日出荷（ヤマト運輸宅急便）。14:00以降は翌営業日出荷となります。";
  } else if (today.mmdd >= "12-29" || today.mmdd <= "01-03") {
    shipDetail = `年末年始休業（12月30日〜1月3日）に伴い、最短 ${shipParts.label} より順次出荷いたします。`;
  } else if (!todayIsBusiness) {
    shipDetail = `土日祝日は倉庫出荷休業日のため、翌営業日の ${shipParts.label} に出荷いたします（日曜・祝日の出荷は行っておりません）。`;
  } else {
    shipDetail = `本日の当日出荷締切（平日14:00）を過ぎているため、翌営業日の ${shipParts.label} に出荷いたします。`;
  }

  const isLateDec = today.mmdd >= "12-20" || today.mmdd <= "01-03";
  const yearEndNotice = isLateDec
    ? "年末年始の出荷案内：12月29日(火) 14:00までの決済確定分は年内出荷、12月30日(水)〜1月3日(日)は倉庫・電話窓口休業、1月4日(月)より順次出荷いたします。"
    : null;

  return {
    todayLabel: today.label,
    isSameDayEligible,
    shipDateIso: shipParts.iso,
    shipDateLabel: shipParts.label,
    shipHeadline,
    shipDetail,
    arrivalRangeLabel: `${arrivalStart.label}〜${arrivalEnd.label} お届け予定`,
    minDeliveryDateIso: minDelivery.iso,
    maxDeliveryDateIso: maxDelivery.iso,
    yearEndNotice,
  };
}
