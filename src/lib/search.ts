// Mono FIELD — Client-side Japanese Normalized Search Engine & Search History

import type { ProductSummary } from "../types";

export function normalizeJaText(raw: string): string {
  const s = raw.normalize("NFKC").toLowerCase();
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

export function scoreProductSearch(p: ProductSummary, rawQuery: string): number {
  const trimmed = rawQuery.trim();
  if (!trimmed) return 1;
  const strippedNoise = trimmed.replace(/[・\-_/.,!?'"()（）\[\]【】\s\u3000]/g, "");
  if (!strippedNoise) return 0;

  const normQuery = normalizeJaText(trimmed);
  const tokens = normQuery.split(/[\s\u3000]+/).filter(Boolean);
  if (tokens.length === 0) return 1;

  const name = normalizeJaText(p.name);
  const en = normalizeJaText(p.englishName || "");
  const sku = normalizeJaText(p.sku);
  const skuCompact = sku.replace(/[-\s]/g, "");
  const id = normalizeJaText(p.id);
  const slug = normalizeJaText(p.slug || "");
  const brand = normalizeJaText(p.brand || "");
  const cat = normalizeJaText(p.category);
  const shortDesc = normalizeJaText(p.shortDescription || "");
  const variants = normalizeJaText((p.variants || []).map((v) => `${v.code} ${v.label} ${v.color || ""}`).join(" "));
  const brandPlusName = `${brand}${name}`.replace(/\s+/g, "");
  const fullCompact = `${brand}${name}${en}${variants}`.replace(/[\s\-・()（）]/g, "");

  let totalScore = 0;
  let positiveTerms = 0;

  for (const tok of tokens) {
    const rangeMatch = tok.match(/^(\d+)\.\.(\d+)$/);
    if (rangeMatch) {
      const lo = Number(rangeMatch[1]);
      const hi = Number(rangeMatch[2]);
      if (p.price < lo || p.price > hi) return 0;
      totalScore += 10;
      continue;
    }
    const leMatch = tok.match(/^(?:<=(\d+)|(\d+)円?以下)$/);
    if (leMatch) {
      const cap = Number(leMatch[1] || leMatch[2]);
      if (p.price > cap) return 0;
      totalScore += 10;
      continue;
    }
    const geMatch = tok.match(/^(?:>=(\d+)|(\d+)円?以上)$/);
    if (geMatch) {
      const floor = Number(geMatch[1] || geMatch[2]);
      if (p.price < floor) return 0;
      totalScore += 10;
      continue;
    }
    if (tok.startsWith("-") && tok.length >= 2) {
      const excl = tok.slice(1);
      if (name.includes(excl) || brand.includes(excl) || cat.includes(excl) || variants.includes(excl)) {
        return 0;
      }
      continue;
    }
    if (!tok.replace(/[・\-_/.,!?]/g, "")) continue;
    positiveTerms += 1;

    const tokNoChoon = tok.replace(/ー/g, "");
    const baseAlts = SEARCH_SYNONYMS[tok] || SEARCH_SYNONYMS[tokNoChoon] || [tok];
    const alts = Array.from(new Set(baseAlts.map((x) => normalizeJaText(x))));
    const tokCompact = tok.replace(/[-\s・]/g, "");

    const isMicTerm = tok === "マイク" || tok === "mic";
    const isCardTerm = tok === "カード" || tok === "card";
    const isEarphoneTerm =
      tok === "イヤホン" || tok === "earphone" || tok === "earphones" || tok === "イヤフォン" || tok === "イアホン";

    let tokenBest = 0;
    for (const candidate of alts) {
      const candCompact = candidate.replace(/[-\s・]/g, "");
      if (sku === candidate || (tokCompact.length >= 4 && skuCompact === tokCompact)) {
        tokenBest = Math.max(tokenBest, 140);
      } else if (sku.includes(candidate) || (tokCompact.length >= 4 && skuCompact.includes(tokCompact))) {
        tokenBest = Math.max(tokenBest, 105);
      }

      if (isMicTerm) {
        const nameClean = name.replace(/マイクロ/g, "");
        if (nameClean.includes("マイク") || name.includes(candidate)) {
          tokenBest = Math.max(tokenBest, 95);
        }
        continue;
      }

      if (isCardTerm) {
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
      if (shortDesc.includes(candidate)) {
        tokenBest = Math.max(tokenBest, isEarphoneTerm ? 8 : 20);
      }
    }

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
        const hay = `${name} ${variants} ${cat}`;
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

    if (tokenBest === 0) return 0;
    totalScore += tokenBest;
  }

  if (
    positiveTerms === 1 &&
    (normQuery === "イヤホン" || normQuery === "earphone" || normQuery === "earphones" || normQuery === "イヤフォン") &&
    totalScore < 40
  ) {
    return 0;
  }

  return totalScore > 0 ? totalScore : positiveTerms === 0 ? 1 : 0;
}

export function computeRecommendationScore(p: ProductSummary): number {
  const inStockBonus = p.stock > 0 ? 500 : -1000;
  const featuredBonus = p.isFeatured ? 45 : 0;
  const ratingScore = p.avgRating * 80;
  const salesScore = Math.sqrt(Math.max(0, p.salesCount || 0)) * 18;
  const reviewConfidence = Math.min(40, p.reviewCount) * 1.5;
  return inStockBonus + featuredBonus + ratingScore + salesScore + reviewConfidence;
}

const SEARCH_HISTORY_KEY = "monofield_search_history_v1";

export function loadSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function saveSearchHistoryTerm(term: string): string[] {
  const clean = term.trim();
  if (!clean) return loadSearchHistory();
  const prev = loadSearchHistory().filter((t) => t.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...prev].slice(0, 8);
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearSearchHistory(): void {
  try {
    localStorage.removeItem(SEARCH_HISTORY_KEY);
  } catch {
    // ignore
  }
}
