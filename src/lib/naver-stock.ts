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
  name?: string;
  typeCode?: string;
  nationCode?: string;
};

const NAVER_AC_CACHE = new Map<string, { items: Stock[]; expiresAt: number }>();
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

export async function searchDomesticStocksNaver(query: string): Promise<Stock[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = trimmed.toLowerCase();
  const hit = NAVER_AC_CACHE.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.items;

  try {
    const res = await fetch(
      `https://ac.stock.naver.com/ac?q=${encodeURIComponent(trimmed)}&target=stock`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "application/json, text/plain, */*",
        },
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { items?: NaverAcItem[] };
    const mapped = mapNaverAutocompleteItems(Array.isArray(json.items) ? json.items : []);
    NAVER_AC_CACHE.set(cacheKey, { items: mapped, expiresAt: Date.now() + NAVER_AC_CACHE_TTL_MS });
    return mapped;
  } catch {
    return [];
  }
}
