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
