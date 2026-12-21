import { buildTitleBigrams, jaccardSimilarity, normalizeNewsText } from "./news-preprocessor";

export type CountryKey =
  | "US"
  | "CN"
  | "JP"
  | "EU"
  | "UK"
  | "IN"
  | "RU"
  | "KR"
  | "TW"
  | "ME"
  | "ASEAN"
  | "NA"
  | "LATAM"
  | "AF"
  | "OC"
  | "CA";

export const COUNTRY_KEYS: readonly CountryKey[] = [
  "US",
  "CN",
  "JP",
  "EU",
  "UK",
  "IN",
  "RU",
  "KR",
  "TW",
  "ME",
  "ASEAN",
  "NA",
  "LATAM",
  "AF",
  "OC",
  "CA",
] as const;

export const AFRICA_FEED_NOTICE =
  "아프리카 권역은 단일 대표 주가지수 대신 남아공 랜드 환율(USD/ZAR)과 금·원유 등 핵심 원자재 지표를 기준으로 표시합니다.";

export const CENTRAL_ASIA_FEED_NOTICE =
  "중앙아시아 권역은 실시간 대표 주가지수 피드가 제한되어 카자흐스탄 텡게 환율(USD/KZT)과 원유·금 지표를 기준으로 표시합니다.";

export const MIDDLE_EAST_FEED_NOTICE =
  "중동·OPEC+ 권역은 단일 주가지수 대신 브렌트유·WTI 원유·금 등 글로벌 에너지·안전자산 지표를 기준으로 표시합니다.";

export const RUSSIA_FEED_NOTICE =
  "서방 금융 제재로 실시간 지수 피드가 제한되어 루블 환율과 에너지 지표를 기준으로 표시합니다.";

export type GeopoliticsNewsCategory = "policy" | "leader" | "economy";

export type GeopoliticsMarketSnapshot = {
  country: CountryKey;
  countryName: string;
  flag: string;
  indexName: string;
  indexValue: number | null;
  indexChangeRate: number | null;
  secondaryIndexName?: string | null;
  secondaryIndexValue?: number | null;
  secondaryIndexChangeRate?: number | null;
  currency: string;
  fxLabel: string;
  fxValue: number | null;
  fxChangeRate?: number | null;
  extraIndicatorLabel?: string;
  extraIndicatorValue?: number | null;
  extraIndicatorUnit?: string;
  extraIndicatorChangeRate?: number | null;
  feedNotice?: string;
  asOf: string;
  source: string;
};

export type GeopoliticsNewsItem = {
  title: string;
  link: string;
  pubDate: string;
  source: string;
  category: GeopoliticsNewsCategory;
  language: "ko" | "en";
};

export type GeopoliticsBriefingSource = {
  title: string;
  source: string;
  link: string;
  pubDate?: string;
  category?: GeopoliticsNewsCategory;
};

export type GeopoliticsBriefing = {
  country: CountryKey;
  countryName: string;
  flag: string;
  headline: string;
  overview: string;
  economicPolicies: string[];
  leaderAndCentralBank: string[];
  politicalIssues: string[];
  marketImpact: string;
  sources: GeopoliticsBriefingSource[];
  snapshot: GeopoliticsMarketSnapshot;
  generatedAt: string;
  source: "ai" | "rule";
};

export type GeopoliticsCountryMeta = {
  key: CountryKey;
  nameKo: string;
  nameEn: string;
  flag: string;
  indexName: string;
  indexTicker: string | null;
  secondaryIndexName?: string;
  secondaryIndexTicker?: string | null;
  currency: string;
  fxLabel: string;
  fxTicker: string | null;
  eximCode?: "USD" | "CNH" | "JPY" | "EUR" | "GBP";
  extraIndicatorLabel?: string;
  extraIndicatorTicker?: string | null;
  extraIndicatorUnit?: string;
  centralBank: string;
  leaderTitle: string;
};

export const GEOPOLITICS_COUNTRY_META: Record<CountryKey, GeopoliticsCountryMeta> = {
  US: {
    key: "US",
    nameKo: "미국",
    nameEn: "United States",
    flag: "🇺🇸",
    indexName: "S&P 500",
    indexTicker: "^GSPC",
    secondaryIndexName: "나스닥",
    secondaryIndexTicker: "^IXIC",
    currency: "USD",
    fxLabel: "USD/KRW",
    fxTicker: "KRW=X",
    eximCode: "USD",
    extraIndicatorLabel: "미 10년물 국채",
    extraIndicatorTicker: "^TNX",
    extraIndicatorUnit: "%",
    centralBank: "연준(Fed)",
    leaderTitle: "백악관·대통령",
  },
  CN: {
    key: "CN",
    nameKo: "중국",
    nameEn: "China",
    flag: "🇨🇳",
    indexName: "상해종합",
    indexTicker: "000001.SS",
    secondaryIndexName: "심천종합",
    secondaryIndexTicker: "399001.SZ",
    currency: "CNY",
    fxLabel: "CNH/KRW",
    fxTicker: "CNY=X",
    eximCode: "CNH",
    centralBank: "인민은행(PBOC)",
    leaderTitle: "국가주석·국무원",
  },
  JP: {
    key: "JP",
    nameKo: "일본",
    nameEn: "Japan",
    flag: "🇯🇵",
    indexName: "니케이 225",
    indexTicker: "^N225",
    currency: "JPY",
    fxLabel: "JPY(100)/KRW",
    fxTicker: "JPY=X",
    eximCode: "JPY",
    centralBank: "일본은행(BOJ)",
    leaderTitle: "총리·내각",
  },
  EU: {
    key: "EU",
    nameKo: "유럽연합",
    nameEn: "European Union",
    flag: "🇪🇺",
    indexName: "Euro Stoxx 50",
    indexTicker: "^STOXX50E",
    currency: "EUR",
    fxLabel: "EUR/USD",
    fxTicker: "EURUSD=X",
    eximCode: "EUR",
    centralBank: "유럽중앙은행(ECB)",
    leaderTitle: "EU 집행위·정상",
  },
  UK: {
    key: "UK",
    nameKo: "영국",
    nameEn: "United Kingdom",
    flag: "🇬🇧",
    indexName: "FTSE 100",
    indexTicker: "^FTSE",
    currency: "GBP",
    fxLabel: "GBP/USD",
    fxTicker: "GBPUSD=X",
    eximCode: "GBP",
    centralBank: "영란은행(BOE)",
    leaderTitle: "총리·다우닝가",
  },
  IN: {
    key: "IN",
    nameKo: "인도",
    nameEn: "India",
    flag: "🇮🇳",
    indexName: "Nifty 50",
    indexTicker: "^NSEI",
    currency: "INR",
    fxLabel: "INR/USD",
    fxTicker: "INR=X",
    centralBank: "인도중앙은행(RBI)",
    leaderTitle: "총리·내각",
  },
  RU: {
    key: "RU",
    nameKo: "러시아",
    nameEn: "Russia",
    flag: "🇷🇺",
    indexName: "MOEX 러시아",
    indexTicker: null,
    currency: "RUB",
    fxLabel: "USD/RUB",
    fxTicker: "RUB=X",
    extraIndicatorLabel: "브렌트유",
    extraIndicatorTicker: "BZ=F",
    extraIndicatorUnit: "USD",
    centralBank: "러시아중앙은행(CBR)",
    leaderTitle: "크렘린·대통령",
  },
  KR: {
    key: "KR",
    nameKo: "한국",
    nameEn: "South Korea",
    flag: "🇰🇷",
    indexName: "코스피",
    indexTicker: "^KS11",
    secondaryIndexName: "코스닥",
    secondaryIndexTicker: "^KQ11",
    currency: "KRW",
    fxLabel: "USD/KRW",
    fxTicker: "KRW=X",
    eximCode: "USD",
    centralBank: "한국은행(BOK)",
    leaderTitle: "정부·국회",
  },
  TW: {
    key: "TW",
    nameKo: "대만",
    nameEn: "Taiwan",
    flag: "🇹🇼",
    indexName: "가권지수",
    indexTicker: "^TWII",
    currency: "TWD",
    fxLabel: "USD/TWD",
    fxTicker: "TWD=X",
    centralBank: "대만중앙은행(CBC)",
    leaderTitle: "총통·행정부",
  },
  ME: {
    key: "ME",
    nameKo: "중동·OPEC+",
    nameEn: "Middle East & OPEC+",
    flag: "🛢️",
    indexName: "OPEC+·에너지 지표",
    indexTicker: null,
    currency: "USD",
    fxLabel: "브렌트유",
    fxTicker: "BZ=F",
    extraIndicatorLabel: "WTI 원유",
    extraIndicatorTicker: "CL=F",
    extraIndicatorUnit: "USD",
    centralBank: "OPEC+·주요 산유국",
    leaderTitle: "산유국·OPEC+ 장관회의",
  },
  ASEAN: {
    key: "ASEAN",
    nameKo: "아세안",
    nameEn: "ASEAN",
    flag: "🌏",
    indexName: "싱가포르 STI",
    indexTicker: "^STI",
    currency: "SGD",
    fxLabel: "USD/SGD",
    fxTicker: "SGD=X",
    extraIndicatorLabel: "USD/VND",
    extraIndicatorTicker: "VND=X",
    extraIndicatorUnit: "VND",
    centralBank: "아세안 주요 중앙은행",
    leaderTitle: "아세안 정상회의·각국 정부",
  },
  NA: {
    key: "NA",
    nameKo: "북미·USMCA",
    nameEn: "North America (USMCA)",
    flag: "🌎",
    indexName: "캐나다 TSX",
    indexTicker: "^GSPTSE",
    currency: "CAD",
    fxLabel: "USD/CAD",
    fxTicker: "USDCAD=X",
    extraIndicatorLabel: "USD/MXN",
    extraIndicatorTicker: "MXN=X",
    extraIndicatorUnit: "MXN",
    centralBank: "캐나다은행(BOC)·Banxico",
    leaderTitle: "USMCA·캐나다·멕시코 정부",
  },
  LATAM: {
    key: "LATAM",
    nameKo: "중남미",
    nameEn: "Latin America",
    flag: "🇧🇷",
    indexName: "브라질 보베스파",
    indexTicker: "^BVSP",
    currency: "BRL",
    fxLabel: "USD/BRL",
    fxTicker: "BRL=X",
    extraIndicatorLabel: "구리 선물",
    extraIndicatorTicker: "HG=F",
    extraIndicatorUnit: "USD",
    centralBank: "브라질중앙은행(BCB)",
    leaderTitle: "중남미 주요국 정상",
  },
  AF: {
    key: "AF",
    nameKo: "아프리카",
    nameEn: "Africa",
    flag: "🌍",
    indexName: "아프리카 자원·FX 지표",
    indexTicker: null,
    currency: "ZAR",
    fxLabel: "USD/ZAR",
    fxTicker: "ZAR=X",
    extraIndicatorLabel: "금(Gold)",
    extraIndicatorTicker: "GC=F",
    extraIndicatorUnit: "USD",
    centralBank: "남아공중앙은행(SARB)·역내 중앙은행",
    leaderTitle: "아프리카연합(AU)·주요국 정상",
  },
  OC: {
    key: "OC",
    nameKo: "오세아니아",
    nameEn: "Oceania",
    flag: "🇦🇺",
    indexName: "호주 ASX 200",
    indexTicker: "^AXJO",
    currency: "AUD",
    fxLabel: "AUD/USD",
    fxTicker: "AUDUSD=X",
    extraIndicatorLabel: "구리 선물",
    extraIndicatorTicker: "HG=F",
    extraIndicatorUnit: "USD",
    centralBank: "호주중앙은행(RBA)·RBNZ",
    leaderTitle: "호주·뉴질랜드 정부",
  },
  CA: {
    key: "CA",
    nameKo: "중앙아시아",
    nameEn: "Central Asia",
    flag: "🏔️",
    indexName: "중앙아시아 자원·FX 지표",
    indexTicker: null,
    currency: "KZT",
    fxLabel: "USD/KZT",
    fxTicker: "KZT=X",
    extraIndicatorLabel: "브렌트유",
    extraIndicatorTicker: "BZ=F",
    extraIndicatorUnit: "USD",
    centralBank: "카자흐스탄·우즈베키스탄 중앙은행",
    leaderTitle: "중앙아시아 주요국 정부",
  },
};

export function normalizeCountryKey(input: string | null | undefined): CountryKey | null {
  if (!input || typeof input !== "string") return null;
  const upper = input.trim().toUpperCase();
  if ((COUNTRY_KEYS as readonly string[]).includes(upper)) {
    return upper as CountryKey;
  }
  return null;
}

export function buildRussiaMarketSnapshot(params: {
  rubFxValue: number | null;
  rubFxChangeRate?: number | null;
  brentPrice: number | null;
  brentChangeRate?: number | null;
  naturalGasPrice?: number | null;
  naturalGasChangeRate?: number | null;
  asOf?: string;
}): GeopoliticsMarketSnapshot {
  const meta = GEOPOLITICS_COUNTRY_META.RU;
  const brent = params.brentPrice;
  const ng = params.naturalGasPrice ?? null;

  return {
    country: "RU",
    countryName: meta.nameKo,
    flag: meta.flag,
    indexName: meta.indexName,
    // 서방 금융 제재로 IMOEX 실시간 지수 미제공 — 임의 수치를 절대 생성하지 않고 null 유지
    indexValue: null,
    indexChangeRate: null,
    secondaryIndexName: ng !== null ? "천연가스(Henry Hub)" : null,
    secondaryIndexValue: ng,
    secondaryIndexChangeRate: params.naturalGasChangeRate ?? null,
    currency: meta.currency,
    fxLabel: meta.fxLabel,
    fxValue: params.rubFxValue,
    fxChangeRate: params.rubFxChangeRate ?? null,
    extraIndicatorLabel: "브렌트유",
    extraIndicatorValue: brent,
    extraIndicatorUnit: brent !== null ? "USD" : undefined,
    extraIndicatorChangeRate: params.brentChangeRate ?? null,
    feedNotice: RUSSIA_FEED_NOTICE,
    asOf: params.asOf ?? new Date().toISOString(),
    source: "Yahoo Finance (FX · 에너지 지표)",
  };
}

export function buildMiddleEastMarketSnapshot(params: {
  brentPrice: number | null;
  brentChangeRate?: number | null;
  wtiPrice: number | null;
  wtiChangeRate?: number | null;
  goldPrice?: number | null;
  goldChangeRate?: number | null;
  asOf?: string;
}): GeopoliticsMarketSnapshot {
  const meta = GEOPOLITICS_COUNTRY_META.ME;
  const gold = params.goldPrice ?? null;
  return {
    country: "ME",
    countryName: meta.nameKo,
    flag: meta.flag,
    indexName: meta.indexName,
    indexValue: null,
    indexChangeRate: null,
    secondaryIndexName: gold !== null ? "금(Gold)" : null,
    secondaryIndexValue: gold,
    secondaryIndexChangeRate: params.goldChangeRate ?? null,
    currency: meta.currency,
    fxLabel: meta.fxLabel,
    fxValue: params.brentPrice,
    fxChangeRate: params.brentChangeRate ?? null,
    extraIndicatorLabel: "WTI 원유",
    extraIndicatorValue: params.wtiPrice,
    extraIndicatorUnit: params.wtiPrice !== null ? "USD" : undefined,
    extraIndicatorChangeRate: params.wtiChangeRate ?? null,
    feedNotice: MIDDLE_EAST_FEED_NOTICE,
    asOf: params.asOf ?? new Date().toISOString(),
    source: "Yahoo Finance (원유 · 안전자산 지표)",
  };
}

export function buildAfricaMarketSnapshot(params: {
  zarFxValue: number | null;
  zarFxChangeRate?: number | null;
  goldPrice: number | null;
  goldChangeRate?: number | null;
  brentPrice?: number | null;
  brentChangeRate?: number | null;
  asOf?: string;
}): GeopoliticsMarketSnapshot {
  const meta = GEOPOLITICS_COUNTRY_META.AF;
  const brent = params.brentPrice ?? null;
  return {
    country: "AF",
    countryName: meta.nameKo,
    flag: meta.flag,
    indexName: meta.indexName,
    indexValue: null,
    indexChangeRate: null,
    secondaryIndexName: brent !== null ? "브렌트유" : null,
    secondaryIndexValue: brent,
    secondaryIndexChangeRate: params.brentChangeRate ?? null,
    currency: meta.currency,
    fxLabel: meta.fxLabel,
    fxValue: params.zarFxValue,
    fxChangeRate: params.zarFxChangeRate ?? null,
    extraIndicatorLabel: "금(Gold)",
    extraIndicatorValue: params.goldPrice,
    extraIndicatorUnit: params.goldPrice !== null ? "USD" : undefined,
    extraIndicatorChangeRate: params.goldChangeRate ?? null,
    feedNotice: AFRICA_FEED_NOTICE,
    asOf: params.asOf ?? new Date().toISOString(),
    source: "Yahoo Finance (FX · 원자재 지표)",
  };
}

export function buildCentralAsiaMarketSnapshot(params: {
  kztFxValue: number | null;
  kztFxChangeRate?: number | null;
  brentPrice: number | null;
  brentChangeRate?: number | null;
  goldPrice?: number | null;
  goldChangeRate?: number | null;
  asOf?: string;
}): GeopoliticsMarketSnapshot {
  const meta = GEOPOLITICS_COUNTRY_META.CA;
  const gold = params.goldPrice ?? null;
  return {
    country: "CA",
    countryName: meta.nameKo,
    flag: meta.flag,
    indexName: meta.indexName,
    indexValue: null,
    indexChangeRate: null,
    secondaryIndexName: gold !== null ? "금(Gold)" : null,
    secondaryIndexValue: gold,
    secondaryIndexChangeRate: params.goldChangeRate ?? null,
    currency: meta.currency,
    fxLabel: meta.fxLabel,
    fxValue: params.kztFxValue,
    fxChangeRate: params.kztFxChangeRate ?? null,
    extraIndicatorLabel: "브렌트유",
    extraIndicatorValue: params.brentPrice,
    extraIndicatorUnit: params.brentPrice !== null ? "USD" : undefined,
    extraIndicatorChangeRate: params.brentChangeRate ?? null,
    feedNotice: CENTRAL_ASIA_FEED_NOTICE,
    asOf: params.asOf ?? new Date().toISOString(),
    source: "Yahoo Finance (FX · 에너지 지표)",
  };
}

function decodeHtmlAndCdata(value: string): string {
  const withoutCdata = value
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  return normalizeNewsText(withoutCdata);
}

function readTagText(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeHtmlAndCdata(match[1]) : "";
}

export function parseGoogleNewsRssItems(
  xml: string,
  category: GeopoliticsNewsCategory,
  language: "ko" | "en",
  limit = 8,
): GeopoliticsNewsItem[] {
  if (!xml || !xml.trim()) return [];
  const matches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const items: GeopoliticsNewsItem[] = [];

  for (const block of matches) {
    const rawTitle = readTagText(block, "title");
    const link = readTagText(block, "link");
    const pubDate = readTagText(block, "pubDate") || new Date().toISOString();
    const rawSource = readTagText(block, "source");

    if (!rawTitle || !link) continue;

    // Google News <title> 끝에 " - 언론사명"이 중복 표기된 경우 언론사명을 보존하고 제목만 정리
    let source = rawSource;
    let title = rawTitle;
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(source.length + 3)).trim();
    } else if (!source) {
      const dashIdx = rawTitle.lastIndexOf(" - ");
      if (dashIdx > 8) {
        title = rawTitle.slice(0, dashIdx).trim();
        source = rawTitle.slice(dashIdx + 3).trim();
      }
    }

    if (!title) continue;

    items.push({
      title,
      link,
      pubDate,
      source: source || (language === "en" ? "Global News" : "국내 언론"),
      category,
      language,
    });

    if (items.length >= limit) break;
  }

  return items;
}

function normalizeTitleForDedupe(title: string): string {
  return normalizeNewsText(title)
    .toLowerCase()
    .replace(/[\[\]()'"“”‘’.,!?:;·\-–—/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseTimestamp(pubDate: string): number {
  const ms = Date.parse(pubDate);
  return Number.isFinite(ms) ? ms : 0;
}

const DEFAULT_MAX_AGE_DAYS = 28;
const DEFAULT_SIMILARITY_THRESHOLD = 0.55;
const DEFAULT_MIN_RECENT_COUNT = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type DedupeGeopoliticsOptions = {
  nowMs?: number;
  maxAgeDays?: number;
  similarityThreshold?: number;
  minRecentCount?: number;
};

function clusterUniqueGeopoliticsNews(
  sortedItems: GeopoliticsNewsItem[],
  similarityThreshold: number,
): GeopoliticsNewsItem[] {
  const seenKeys = new Set<string>();
  const acceptedBigrams: Array<Set<string>> = [];
  const result: GeopoliticsNewsItem[] = [];

  for (const item of sortedItems) {
    const key = normalizeTitleForDedupe(item.title);
    if (!key || seenKeys.has(key)) continue;

    const bigrams = buildTitleBigrams(item.title);
    const isNearDuplicate = acceptedBigrams.some(
      (prev) => jaccardSimilarity(bigrams, prev) >= similarityThreshold,
    );
    if (isNearDuplicate) continue;

    seenKeys.add(key);
    acceptedBigrams.push(bigrams);
    result.push(item);
  }

  return result;
}

export function dedupeGeopoliticsNews(
  items: GeopoliticsNewsItem[],
  limit = 15,
  options: DedupeGeopoliticsOptions = {},
): GeopoliticsNewsItem[] {
  const safeLimit = Math.max(1, limit);
  const nowMs = options.nowMs ?? Date.now();
  const maxAgeDays = options.maxAgeDays ?? DEFAULT_MAX_AGE_DAYS;
  const similarityThreshold = options.similarityThreshold ?? DEFAULT_SIMILARITY_THRESHOLD;
  const minRecentCount = options.minRecentCount ?? DEFAULT_MIN_RECENT_COUNT;

  const sorted = [...items].sort((a, b) => parseTimestamp(b.pubDate) - parseTimestamp(a.pubDate));
  const cutoffMs = nowMs - maxAgeDays * DAY_MS;

  const recentItems = sorted.filter((item) => parseTimestamp(item.pubDate) >= cutoffMs);
  const recentClustered = clusterUniqueGeopoliticsNews(recentItems, similarityThreshold);

  if (recentClustered.length >= Math.min(minRecentCount, safeLimit)) {
    return recentClustered.slice(0, safeLimit);
  }

  // 유효 기간 내 기사가 너무 적으면 브리핑 공백 방지를 위해 전체 최신순 클러스터 결과로 안전 폴백
  return clusterUniqueGeopoliticsNews(sorted, similarityThreshold).slice(0, safeLimit);
}
