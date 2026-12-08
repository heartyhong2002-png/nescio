import type { Market, MarketIndex, Stock } from "./types";

/**
 * 네이버 금융 모바일 실시간 시세 API 클라이언트.
 *
 * 한국거래소(KRX) Open API(bydd_trd)는 당일 거래가 완전히 마감되고 정산된 저녁에야
 * 데이터가 들어오는 치명적인 시차(Lag)가 있습니다.
 * 따라서 "상장 당일 09:00 ~ 15:30 장중"에는 KRX Open API로는 신규 상장 주식의 시세를 전혀 알 수 없습니다.
 *
 * 본 헬퍼는 별도의 API 키 인증 없이도 6자리 종목코드(티커)만으로
 * 상장 당일 장중 실시간 체결가, 등락률, 종목명을 밀리초 단위로 안전하게 조회합니다.
 */

export type NaverStockPrice = {
  price: number;
  changeRate: number;
  name?: string;
  market?: string;
};

export async function fetchNaverStockPrice(ticker: string): Promise<NaverStockPrice | null> {
  if (!ticker || typeof ticker !== "string") return null;

  try {
    const res = await fetch(`https://m.stock.naver.com/api/stock/${encodeURIComponent(ticker)}/basic`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
      },
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const json = await res.json();

    const rawClose = json.closePrice?.replace(/,/g, "");
    const price = Number(rawClose);
    if (!Number.isFinite(price) || price <= 0) return null;

    const rawRatio = json.fluctuationsRatio?.replace(/,/g, "");
    let changeRate = Number(rawRatio);
    if (!Number.isFinite(changeRate)) changeRate = 0;

    // 네이버 compareToPreviousPrice code:
    // "1": 상한, "2": 상승, "3": 보합, "4": 하한, "5": 하락
    const compareCode = json.compareToPreviousPrice?.code;
    if ((compareCode === "4" || compareCode === "5") && changeRate > 0) {
      changeRate = -changeRate;
    }

    return {
      price,
      changeRate,
      name: json.stockName,
      market: json.stockExchangeName,
    };
  } catch {
    // 네트워크 타임아웃 등 예외 시 조용히 null 반환
    return null;
  }
}

type NaverAcItem = {
  code?: string;
  reutersCode?: string;
  name?: string;
  typeCode?: string;
  nationCode?: string;
};

const NAVER_AC_CACHE = new Map<string, { items: Stock[]; expiresAt: number }>();
const NAVER_OVERSEAS_AC_CACHE = new Map<string, { items: Stock[]; expiresAt: number }>();
const NAVER_AC_RAW_CACHE = new Map<string, { items: NaverAcItem[]; expiresAt: number }>();
const NAVER_AC_IN_FLIGHT = new Map<string, Promise<NaverAcItem[]>>();
const NAVER_AC_CACHE_TTL_MS = 3 * 60_000;

function mapNaverMarket(typeCode: string | undefined, name: string): Market {
  const upper = (typeCode ?? "").toUpperCase();
  if (upper === "KOSDAQ") return "KOSDAQ";
  if (upper === "KONEX") return "KONEX";
  if (upper === "ETF" || /^(?:KODEX|TIGER|KBSTAR|RISE|ACE|SOL|ARIRANG|PLUS|HANARO|KOSEF|KIWOOM|TIMEFOLIO)\b/i.test(name)) {
    return "ETF";
  }
  if (upper === "ETN" || /\bETN\b/i.test(name)) return "ETN";
  return "KOSPI";
}

export function mapNaverAutocompleteItems(items: NaverAcItem[]): Stock[] {
  const seen = new Set<string>();
  const result: Stock[] = [];
  for (const item of items) {
    if (item.nationCode && item.nationCode !== "KOR") continue;
    const ticker = (item.code ?? "").trim().toUpperCase();
    const name = (item.name ?? "").trim();
    if (!ticker || !name || !/^[0-9A-Z]{6}$/.test(ticker)) continue;
    if (seen.has(ticker)) continue;
    seen.add(ticker);
    result.push({
      ticker,
      name,
      market: mapNaverMarket(item.typeCode, name),
    });
  }
  return result;
}

/**
 * 네이버 증권 자동완성 API 기반 국내 전 종목(KOSPI·KOSDAQ·KONEX·ETF·ETN) 실시간 검색.
 * KRX Open API에서 특정 시장(예: KOSDAQ)이 401 미승인 상태여도 모든 국내 상장사를 0.1초 내에 검색한다.
 */
type NaverIndexPayload = {
  closePrice?: string;
  fluctuationsRatio?: string;
  compareToPreviousPrice?: { code?: string };
  localTradedAt?: string;
};

export function parseNaverIndexResponse(
  name: "코스피" | "코스닥",
  json: NaverIndexPayload | null | undefined,
): MarketIndex | null {
  if (!json) return null;
  const close = Number(String(json.closePrice ?? "").replace(/,/g, ""));
  if (!Number.isFinite(close) || close <= 0) return null;

  const rawRatio = Number(String(json.fluctuationsRatio ?? "").replace(/,/g, ""));
  let changeRate = Number.isFinite(rawRatio) ? rawRatio : 0;
  const compareCode = json.compareToPreviousPrice?.code;
  if (compareCode === "3") {
    changeRate = 0;
  } else if ((compareCode === "4" || compareCode === "5") && changeRate > 0) {
    changeRate = -changeRate;
  }

  return {
    name,
    close,
    changeRate,
    asOf: typeof json.localTradedAt === "string" && json.localTradedAt ? json.localTradedAt : new Date().toISOString(),
    source: "Naver",
  };
}

const NAVER_DOMESTIC_INDEXES: Array<{ name: "코스피" | "코스닥"; code: "KOSPI" | "KOSDAQ" }> = [
  { name: "코스피", code: "KOSPI" },
  { name: "코스닥", code: "KOSDAQ" },
];

export async function fetchNaverDomesticIndices(): Promise<MarketIndex[]> {
  const settled = await Promise.allSettled(
    NAVER_DOMESTIC_INDEXES.map(async ({ name, code }) => {
      const res = await fetch(`https://m.stock.naver.com/api/index/${code}/basic`, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "application/json, text/plain, */*",
        },
        signal: AbortSignal.timeout(3_500),
        cache: "no-store",
      });
      if (!res.ok) return null;
      const json = (await res.json()) as NaverIndexPayload;
      return parseNaverIndexResponse(name, json);
    }),
  );

  return settled.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
}

async function fetchNaverAutocompleteRaw(query: string): Promise<NaverAcItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = trimmed.toLowerCase();
  const hit = NAVER_AC_RAW_CACHE.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.items;

  const existing = NAVER_AC_IN_FLIGHT.get(cacheKey);
  if (existing) return existing;

  const task = fetch(
    `https://ac.stock.naver.com/ac?q=${encodeURIComponent(trimmed)}&target=stock,etf`,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
      },
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    },
  )
    .then(async (res) => {
      if (!res.ok) return [] as NaverAcItem[];
      const json = (await res.json()) as { items?: NaverAcItem[] };
      const items = Array.isArray(json.items) ? json.items : [];
      NAVER_AC_RAW_CACHE.set(cacheKey, { items, expiresAt: Date.now() + NAVER_AC_CACHE_TTL_MS });
      return items;
    })
    .catch(() => [] as NaverAcItem[])
    .finally(() => {
      NAVER_AC_IN_FLIGHT.delete(cacheKey);
    });

  NAVER_AC_IN_FLIGHT.set(cacheKey, task);
  return task;
}

function mapNaverOverseasTickerAndMarket(item: NaverAcItem): { ticker: string; market: Market } | null {
  const nation = (item.nationCode ?? "").toUpperCase();
  const typeCode = (item.typeCode ?? "").toUpperCase();
  const rawCode = (item.code ?? "").trim().toUpperCase();
  const reuters = (item.reutersCode ?? "").trim().toUpperCase();
  const name = (item.name ?? "").trim();

  if (nation === "KOR" || !name || !rawCode) return null;

  if (nation === "USA" || typeCode === "NASDAQ" || typeCode === "NYSE" || typeCode === "AMEX") {
    const market: Market | null =
      typeCode === "NASDAQ" ? "NASDAQ" : typeCode === "NYSE" ? "NYSE" : typeCode === "AMEX" ? "AMEX" : null;
    if (!market) return null;
    const ticker = rawCode.replace(/\s+/g, ".");
    if (!/^[A-Z]{1,5}(\.[A-Z])?$/.test(ticker)) return null;
    return { ticker, market };
  }

  if (nation === "JPN" || typeCode === "TOKYO") {
    const ticker = reuters.endsWith(".T") ? reuters : /^\d{4,5}[A-Z]?$/.test(rawCode) ? `${rawCode}.T` : "";
    return ticker ? { ticker, market: "TSE" } : null;
  }

  if (nation === "CHN" || typeCode === "SHANGHAI" || typeCode === "SHENZHEN") {
    if (typeCode === "SHANGHAI" || reuters.endsWith(".SS")) {
      const ticker = reuters.endsWith(".SS") ? reuters : /^\d{6}$/.test(rawCode) ? `${rawCode}.SS` : "";
      return ticker ? { ticker, market: "SSE" } : null;
    }
    if (typeCode === "SHENZHEN" || reuters.endsWith(".SZ")) {
      const ticker = reuters.endsWith(".SZ") ? reuters : /^\d{6}$/.test(rawCode) ? `${rawCode}.SZ` : "";
      return ticker ? { ticker, market: "SZSE" } : null;
    }
  }

  if (nation === "HKG" || typeCode === "HONG_KONG") {
    // 홍콩 이중상장 위안화(CNY) 카운터(8xxxx.HK)는 기본 HKD 종목과 중복되므로 제외한다.
    if (/\(CNY\)/i.test(name)) return null;
    const candidate = reuters.endsWith(".HK") ? reuters : /^\d{4,5}$/.test(rawCode) ? `${rawCode.replace(/^0(?=\d{4}$)/, "")}.HK` : "";
    if (!candidate || /^8\d{4}\.HK$/.test(candidate)) return null;
    return { ticker: candidate, market: "HKEX" };
  }

  if (nation === "TWN" || typeCode === "TAIWAN") {
    const ticker =
      reuters.endsWith(".TW") || reuters.endsWith(".TWO")
        ? reuters
        : /^\d{4}$/.test(rawCode)
          ? `${rawCode}.TW`
          : "";
    return ticker ? { ticker, market: "TWSE" } : null;
  }

  if (nation === "VNM" || typeCode === "HOCHIMINH" || typeCode === "HANOI") {
    const base = reuters.replace(/\.(HM|HN|VN)$/i, "") || rawCode;
    if (!/^[A-Z0-9]{2,10}$/.test(base)) return null;
    return { ticker: `${base}.VN`, market: "HOSE" };
  }

  return null;
}

export function mapNaverOverseasAutocompleteItems(items: NaverAcItem[]): Stock[] {
  const seen = new Set<string>();
  const result: Stock[] = [];
  for (const item of items) {
    const mapped = mapNaverOverseasTickerAndMarket(item);
    const name = (item.name ?? "").trim();
    if (!mapped || !name || seen.has(mapped.ticker)) continue;
    seen.add(mapped.ticker);
    result.push({
      ticker: mapped.ticker,
      name,
      market: mapped.market,
    });
  }
  return result;
}

export async function searchDomesticStocksNaver(query: string, extraQueries: string[] = []): Promise<Stock[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const normalizedExtras = extraQueries.map((q) => q.trim()).filter(Boolean).slice(0, 3);
  const cacheKey = `${trimmed.toLowerCase()}|${normalizedExtras.map((q) => q.toLowerCase()).join(",")}`;
  const hit = NAVER_AC_CACHE.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.items;

  const queries = [trimmed, ...normalizedExtras.filter((q) => q.toLowerCase() !== trimmed.toLowerCase())];
  const rawBatches = await Promise.all(queries.map((q) => fetchNaverAutocompleteRaw(q)));
  const mapped = mapNaverAutocompleteItems(rawBatches.flat());
  NAVER_AC_CACHE.set(cacheKey, { items: mapped, expiresAt: Date.now() + NAVER_AC_CACHE_TTL_MS });
  return mapped;
}

export async function searchOverseasStocksNaver(query: string): Promise<Stock[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = trimmed.toLowerCase();
  const hit = NAVER_OVERSEAS_AC_CACHE.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.items;

  const rawItems = await fetchNaverAutocompleteRaw(trimmed);
  const mapped = mapNaverOverseasAutocompleteItems(rawItems);
  NAVER_OVERSEAS_AC_CACHE.set(cacheKey, { items: mapped, expiresAt: Date.now() + NAVER_AC_CACHE_TTL_MS });
  return mapped;
}
