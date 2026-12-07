import YahooFinance from "yahoo-finance2";
import { fetchUsIndicesKis } from "./kis";
import { MarketIndex } from "./types";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

// Yahoo Finance는 각 거래소의 대표지수를 같은 형식으로 제공한다. 중국은 상해·심천을 함께
// 보여줘 본토 시장의 양 축을 구분하고, 대만은 가권(TAIEX)을 사용한다.
const ASIA_INDEXES: Array<{
  name: Extract<
    MarketIndex["name"],
    | "니케이225"
    | "상해종합"
    | "심천종합"
    | "대만가권"
    | "스트레이츠타임스"
    | "베트남VN30"
    | "자카르타종합"
    | "SET지수"
    | "KLCI"
  >;
  ticker: string;
}> = [
  { name: "니케이225", ticker: "^N225" },
  { name: "상해종합", ticker: "000001.SS" },
  { name: "심천종합", ticker: "399001.SZ" },
  { name: "대만가권", ticker: "^TWII" },
  { name: "스트레이츠타임스", ticker: "^STI" },
  { name: "베트남VN30", ticker: "E1VFVN30.VN" },
  { name: "자카르타종합", ticker: "^JKSE" },
  { name: "SET지수", ticker: "^SET.BK" },
  { name: "KLCI", ticker: "^KLSE" },
];

const US_INDEXES: Array<{
  name: Extract<MarketIndex["name"], "S&P500" | "나스닥" | "다우존스">;
  ticker: string;
}> = [
  { name: "S&P500", ticker: "^GSPC" },
  { name: "나스닥", ticker: "^IXIC" },
  { name: "다우존스", ticker: "^DJI" },
];

const EUROPE_INDEXES: Array<{
  name: Extract<MarketIndex["name"], "유로스톡스50" | "영국FTSE" | "독일DAX" | "프랑스CAC">;
  ticker: string;
}> = [
  { name: "유로스톡스50", ticker: "^STOXX50E" },
  { name: "영국FTSE", ticker: "^FTSE" },
  { name: "독일DAX", ticker: "^GDAXI" },
  { name: "프랑스CAC", ticker: "^FCHI" },
];

const REQUEST_TIMEOUT_MS = 4_500;
const CACHE_TTL_MS = 3 * 60_000;
const STALE_TTL_MS = 15 * 60_000;

type CacheEntry = {
  data: MarketIndex[];
  expiresAt: number;
  staleUntil: number;
};

let cache: CacheEntry | null = null;
let inFlight: Promise<MarketIndex[]> | null = null;
let usCache: CacheEntry | null = null;
let usInFlight: Promise<MarketIndex[]> | null = null;
let europeCache: CacheEntry | null = null;
let europeInFlight: Promise<MarketIndex[]> | null = null;

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`${label} 조회 시간 초과`)), REQUEST_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

function numberOrNull(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function fetchIndex({ name, ticker }: { name: MarketIndex["name"]; ticker: string }): Promise<MarketIndex | null> {
  const quote = await withTimeout(yahooFinance.quote(ticker), `${name} 시세`);
  const close = numberOrNull(quote.regularMarketPrice);
  const reportedChangeRate = numberOrNull(quote.regularMarketChangePercent);
  const previousClose = numberOrNull(quote.regularMarketPreviousClose);
  const changeRate = reportedChangeRate ?? (close !== null && previousClose && previousClose > 0
    ? ((close - previousClose) / previousClose) * 100
    : null);

  // 휴장 중인 지수는 직전 종가가 올 수 있지만, 가격이나 비교 기준이 없으면 의미 있는 카드가
  // 아니므로 생략한다. 다른 시장의 응답에는 영향을 주지 않는다.
  if (close === null || close <= 0 || changeRate === null) return null;
  return {
    name,
    close,
    changeRate,
    asOf: quote.regularMarketTime ? new Date(quote.regularMarketTime).toISOString() : undefined,
    source: "Yahoo",
  };
}

async function fetchAsiaIndicesUncached(): Promise<MarketIndex[]> {
  const settled = await Promise.allSettled(ASIA_INDEXES.map(fetchIndex));
  return settled.flatMap((result, index) => {
    if (result.status === "fulfilled") return result.value ? [result.value] : [];
    console.warn(`[overseas-indices] ${ASIA_INDEXES[index].name} 조회 실패:`, result.reason instanceof Error ? result.reason.message : result.reason);
    return [];
  });
}

/**
 * 일본·중국·대만 대표지수를 병렬 조회한다. 새로고침 중 공급자가 지연되거나 실패하면
 * 최근 정상 스냅샷을 최대 15분간 사용해 홈의 국내 지수 카드까지 비는 일을 막는다.
 */
export async function fetchAsiaIndices(): Promise<MarketIndex[]> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;
  if (inFlight) return inFlight;

  const previous = cache;
  inFlight = fetchAsiaIndicesUncached()
    .then((data) => {
      if (data.length === 0) {
        if (previous && previous.staleUntil > Date.now()) return previous.data;
        return [];
      }
      cache = { data, expiresAt: Date.now() + CACHE_TTL_MS, staleUntil: Date.now() + STALE_TTL_MS };
      return data;
    })
    .catch((error) => {
      console.warn("[overseas-indices] 아시아 지수 조회 실패:", error instanceof Error ? error.message : error);
      if (previous && previous.staleUntil > Date.now()) return previous.data;
      return [];
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

const DOMESTIC_YAHOO_INDEXES: Array<{ name: "코스피" | "코스닥"; ticker: string }> = [
  { name: "코스피", ticker: "^KS11" },
  { name: "코스닥", ticker: "^KQ11" },
];

/**
 * KIS/KRX 국내지수 조회가 부분 실패(예: KRX 코스피 401로 코스닥만 반환)했을 때
 * Yahoo Finance(^KS11, ^KQ11)로 누락된 국내 지수를 즉시 보완한다.
 */
export async function fetchDomesticIndicesYahooFallback(
  missingNames: Array<"코스피" | "코스닥"> = ["코스피", "코스닥"],
): Promise<MarketIndex[]> {
  const targets = DOMESTIC_YAHOO_INDEXES.filter((entry) => missingNames.includes(entry.name));
  if (targets.length === 0) return [];
  const settled = await Promise.allSettled(targets.map(fetchIndex));
  return settled.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
}

async function fetchUsIndicesUncached(): Promise<MarketIndex[]> {
  // 1순위: KIS 공식 해외지수 TR(FHKST03030200), 누락·실패 지수만 Yahoo Finance 폴백
  const kisResults = await withTimeout(fetchUsIndicesKis(), "KIS 미국지수").catch(() => [] as MarketIndex[]);
  const byName = new Map<MarketIndex["name"], MarketIndex>();
  for (const item of kisResults) {
    if (item.close !== null && item.close > 0 && item.changeRate !== null) {
      byName.set(item.name, item);
    }
  }

  const missing = US_INDEXES.filter((entry) => !byName.has(entry.name));
  if (missing.length > 0) {
    const settled = await Promise.allSettled(missing.map(fetchIndex));
    for (let i = 0; i < settled.length; i += 1) {
      const r = settled[i];
      if (r.status === "fulfilled" && r.value) {
        byName.set(r.value.name, r.value);
      } else if (r.status === "rejected") {
        console.warn(
          `[overseas-indices] ${missing[i].name} Yahoo 폴백 실패:`,
          r.reason instanceof Error ? r.reason.message : r.reason,
        );
      }
    }
  }

  return US_INDEXES.map((entry) => byName.get(entry.name)).filter((item): item is MarketIndex => Boolean(item));
}

/**
 * 미국 3대 지수(S&P500 · 나스닥 · 다우존스)를 KIS 우선 + Yahoo Finance 폴백으로 조회한다.
 * 3분 캐시 · 15분 stale 폴백을 적용해 외부 장애 시에도 홈 지수 응답이 끊기지 않게 한다.
 */
export async function fetchUsIndices(): Promise<MarketIndex[]> {
  if (usCache && usCache.expiresAt > Date.now()) return usCache.data;
  if (usInFlight) return usInFlight;

  const previous = usCache;
  usInFlight = fetchUsIndicesUncached()
    .then((data) => {
      if (data.length === 0) {
        if (previous && previous.staleUntil > Date.now()) return previous.data;
        return [];
      }
      usCache = { data, expiresAt: Date.now() + CACHE_TTL_MS, staleUntil: Date.now() + STALE_TTL_MS };
      return data;
    })
    .catch((error) => {
      console.warn("[overseas-indices] 미국 지수 조회 실패:", error instanceof Error ? error.message : error);
      if (previous && previous.staleUntil > Date.now()) return previous.data;
      return [];
    })
    .finally(() => {
      usInFlight = null;
    });
  return usInFlight;
}

async function fetchEuropeIndicesUncached(): Promise<MarketIndex[]> {
  const settled = await Promise.allSettled(EUROPE_INDEXES.map(fetchIndex));
  return settled.flatMap((result, index) => {
    if (result.status === "fulfilled") return result.value ? [result.value] : [];
    console.warn(
      `[overseas-indices] ${EUROPE_INDEXES[index].name} 조회 실패:`,
      result.reason instanceof Error ? result.reason.message : result.reason,
    );
    return [];
  });
}

/**
 * 유럽 4대 지수(Euro Stoxx 50 · FTSE 100 · DAX · CAC 40)를 Yahoo Finance로 병렬 조회한다.
 * 3분 캐시 · 15분 stale 폴백을 적용해 외부 장애 시에도 홈 지수 응답이 끊기지 않게 한다.
 */
export async function fetchEuropeIndices(): Promise<MarketIndex[]> {
  if (europeCache && europeCache.expiresAt > Date.now()) return europeCache.data;
  if (europeInFlight) return europeInFlight;

  const previous = europeCache;
  europeInFlight = fetchEuropeIndicesUncached()
    .then((data) => {
      if (data.length === 0) {
        if (previous && previous.staleUntil > Date.now()) return previous.data;
        return [];
      }
      europeCache = { data, expiresAt: Date.now() + CACHE_TTL_MS, staleUntil: Date.now() + STALE_TTL_MS };
      return data;
    })
    .catch((error) => {
      console.warn("[overseas-indices] 유럽 지수 조회 실패:", error instanceof Error ? error.message : error);
      if (previous && previous.staleUntil > Date.now()) return previous.data;
      return [];
    })
    .finally(() => {
      europeInFlight = null;
    });
  return europeInFlight;
}
