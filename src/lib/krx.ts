import { serverEnv } from "./server-env";
import { Market, MarketIndex, Stock } from "./types";

type KrxRow = {
  ISU_CD?: string;
  ISU_NM?: string;
  TDD_CLSPRC?: string;
  FLUC_RT?: string;
  MKTCAP?: string;
  TDD_OPNPRC?: string;
  TDD_HGPRC?: string;
  TDD_LWPRC?: string;
  ACC_TRDVOL?: string;
};

const KRX_BASE_URL = "https://data-dbg.krx.co.kr/svc/apis";
// 시장/상품 유형별로 서비스 카테고리가 나뉜다: 일반 주식(KOSPI/KOSDAQ/KONEX)·신주인수권증권은
// "sto"(증권상품), ETF/ETN은 "etp"(상장지수상품). KONEX·신주인수권증권 경로는 KRX 공식 문서가
// 로그인 뒤에만 보여서 기존 sto/{코드}_bydd_trd 명명 규칙으로 추정했다 — 실제로 다르면 아래
// safe 래퍼가 그 시장만 조용히 건너뛰므로 나머지 시장은 영향 없다.
const MARKET_SVC_PATH: Partial<Record<Market, string>> = {
  KOSPI: "sto/stk_bydd_trd",
  KOSDAQ: "sto/ksq_bydd_trd",
  KONEX: "sto/knx_bydd_trd",
  ETF: "etp/etf_bydd_trd",
  ETN: "etp/etn_bydd_trd",
  WARRANT: "sto/sw_bydd_trd",
};

function dateString(offset: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

const MARKET_ROWS_CACHE = new Map<Market, { rows: KrxRow[]; expiresAt: number }>();
const MARKET_ROWS_INFLIGHT = new Map<Market, Promise<KrxRow[]>>();
const MARKET_ROWS_TTL_MS = 5 * 60_000;

async function fetchRows(market: Market, basDd: string, key: string): Promise<KrxRow[]> {
  const svcPath = MARKET_SVC_PATH[market];
  if (!svcPath) return [];
  const response = await fetch(
    `${KRX_BASE_URL}/${svcPath}?AUTH_KEY=${encodeURIComponent(key)}&basDd=${basDd}`,
    { cache: "no-store", signal: AbortSignal.timeout(4500) },
  );
  if (!response.ok) throw new Error(`KRX ${market} 종목 API 오류 (${response.status})`);
  return ((await response.json()).OutBlock_1 ?? []) as KrxRow[];
}

/** Finds the most recent trading day (within the last 8 days) with data for a market, and returns its rows. */
export async function fetchLatestMarketRows(market: Market, key: string): Promise<KrxRow[]> {
  for (let offset = 0; offset < 8; offset += 1) {
    const rows = await fetchRows(market, dateString(offset), key);
    if (rows.length > 0) return rows;
  }
  return [];
}

// KRX Open API는 서비스(시장/상품 유형)별로 별도 승인이 필요하다. 아직 승인 안 됐거나 경로 추정이
// 틀린 시장의 호출은 401/404로 실패하는데, 그 한 시장 실패 때문에 다른 시장 조회까지 통째로
// 죽으면 안 되니 조용히 건너뛴다. 5분 TTL 캐시와 in-flight 중복 제거로 반복 호출 지연을 방지한다.
async function fetchLatestMarketRowsSafe(market: Market, key: string): Promise<KrxRow[]> {
  const cached = MARKET_ROWS_CACHE.get(market);
  if (cached && cached.expiresAt > Date.now()) return cached.rows;
  const inflight = MARKET_ROWS_INFLIGHT.get(market);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const rows = await fetchLatestMarketRows(market, key);
      MARKET_ROWS_CACHE.set(market, { rows, expiresAt: Date.now() + MARKET_ROWS_TTL_MS });
      return rows;
    } catch (error) {
      console.warn(`[krx] ${market} 조회 실패, 건너뜀:`, error instanceof Error ? error.message : error);
      MARKET_ROWS_CACHE.set(market, { rows: [], expiresAt: Date.now() + 60_000 });
      return [];
    } finally {
      MARKET_ROWS_INFLIGHT.delete(market);
    }
  })();

  MARKET_ROWS_INFLIGHT.set(market, promise);
  return promise;
}

export async function listMarketStocks(market: Market, key: string): Promise<Stock[]> {
  const rows = await fetchLatestMarketRows(market, key);
  return rows
    .filter((row) => row.ISU_CD && row.ISU_NM)
    .map((row) => ({ ticker: row.ISU_CD!, name: row.ISU_NM!, market }));
}

function rowToPrice(row: KrxRow | undefined) {
  if (!row) return { close: null, changeRate: null, marketCap: null };
  return {
    close: Number(String(row.TDD_CLSPRC).replaceAll(",", "")),
    // ETF/ETN/신주인수권증권 응답에는 FLUC_RT/MKTCAP 필드가 없을 수 있어 방어적으로 처리한다.
    changeRate: row.FLUC_RT ? Number(String(row.FLUC_RT).replaceAll(",", "")) : null,
    marketCap: row.MKTCAP ? Number(String(row.MKTCAP).replaceAll(",", "")) : null,
  };
}

// 일반 종목(KOSPI/KOSDAQ)이 대다수라 먼저 찾고, 못 찾았을 때만 나머지 시장을 순서대로 조회해
// 불필요한 지연을 줄인다.
const MARKETS_BY_LOOKUP_PRIORITY: Market[] = ["KOSPI", "KOSDAQ", "KONEX", "ETF", "ETN", "WARRANT"];

/** Looks up the latest close/changeRate for a single ticker, trying every market. */
export async function getPriceForTicker(ticker: string) {
  const key = serverEnv("KRX_AUTH_KEY");
  if (!key || !ticker) return { close: null, changeRate: null, marketCap: null };
  for (const market of MARKETS_BY_LOOKUP_PRIORITY) {
    const rows = await fetchLatestMarketRowsSafe(market, key);
    const row = rows.find((item) => item.ISU_CD === ticker);
    if (row) return rowToPrice(row);
  }
  return { close: null, changeRate: null, marketCap: null };
}

/** Batched lookup for multiple tickers — fetches each market's snapshot once, not once per ticker. */
export async function getPricesForTickers(tickers: string[]) {
  const key = serverEnv("KRX_AUTH_KEY");
  const result = new Map<string, { close: number | null; changeRate: number | null; marketCap: number | null }>();
  if (!key || tickers.length === 0) return result;

  const wanted = new Set(tickers);
  const rowsByMarket = await Promise.all(
    MARKETS_BY_LOOKUP_PRIORITY.map((market) => fetchLatestMarketRowsSafe(market, key)),
  );
  for (const row of rowsByMarket.flat()) {
    if (row.ISU_CD && wanted.has(row.ISU_CD)) result.set(row.ISU_CD, rowToPrice(row));
  }
  return result;
}

export type PricePoint = {
  date: string;
  close: number;
  open?: number;
  high?: number;
  low?: number;
  volume?: number;
};

async function resolveMarket(ticker: string, key: string): Promise<Market | null> {
  for (const market of MARKETS_BY_LOOKUP_PRIORITY) {
    const rows = await fetchLatestMarketRowsSafe(market, key);
    if (rows.some((row) => row.ISU_CD === ticker)) return market;
  }
  return null;
}

/** Weekday-only calendar dates for the last `calendarDays` days (oldest first), skipping Sat/Sun to cut wasted KRX calls. */
function weekdayDates(calendarDays: number): string[] {
  const dates: string[] = [];
  for (let offset = 0; offset < calendarDays; offset += 1) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - offset);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) dates.push(date.toISOString().slice(0, 10).replaceAll("-", ""));
  }
  return dates.reverse();
}

const HISTORY_CONCURRENCY = 8;

/**
 * Builds a close-price history by calling the single-day `stk_bydd_trd` snapshot once per weekday
 * in range (this KRX key isn't authorized for a proper date-range endpoint — see HANDOFF.md).
 * Requests run in small parallel batches; still O(calendarDays) KRX calls, so the "1년" range is slow.
 */
export async function fetchPriceHistory(ticker: string, calendarDays: number): Promise<PricePoint[]> {
  const key = serverEnv("KRX_AUTH_KEY");
  if (!key || !ticker) return [];

  const market = await resolveMarket(ticker, key);
  if (!market) return [];

  const dates = weekdayDates(calendarDays);
  const points: PricePoint[] = [];
  for (let i = 0; i < dates.length; i += HISTORY_CONCURRENCY) {
    const batch = dates.slice(i, i + HISTORY_CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (basDd) => {
        const rows = await fetchRows(market, basDd, key);
        return { basDd, row: rows.find((row) => row.ISU_CD === ticker) };
      }),
    );
    for (const { basDd, row } of results) {
      if (row?.TDD_CLSPRC) {
        const parseNum = (v?: string) => (v ? Number(String(v).replaceAll(",", "")) : undefined);
        points.push({
          date: basDd,
          close: Number(String(row.TDD_CLSPRC).replaceAll(",", "")),
          open: parseNum(row.TDD_OPNPRC),
          high: parseNum(row.TDD_HGPRC),
          low: parseNum(row.TDD_LWPRC),
          volume: parseNum(row.ACC_TRDVOL),
        });
      }
    }
  }

  points.sort((a, b) => a.date.localeCompare(b.date));
  return points;
}


// ---------------------------------------------------------------------------
// 코스피/코스닥 대표지수 — 개별 종목이 아니라 시장 전체 시세.
// KRX Open API의 지수 시세 서비스(idx/kospi_dd_trd, idx/kosdaq_dd_trd)를 쓴다.
// 응답 필드명은 개발 환경(이 세션)에서 직접 호출해 확인하지 못했고 KRX 공식 문서와
// 기존 sto/*_bydd_trd 응답의 명명 규칙(TDD_CLSPRC/FLUC_RT 등)을 근거로 추정했다 —
// 필드명이 실제와 다르면 아래에서 row는 찾아도 숫자가 안 나와 조용히 카드가 빈 채로
// 넘어간다(에러로 화면이 깨지진 않는다). 한 번 실행해서 안 뜨면 이 함수의 필드명만 고치면 된다.
type KrxIndexRow = {
  IDX_NM?: string;
  CLSPRC_IDX?: string;
  FLUC_RT?: string;
};

const INDEX_SVC_PATH: Record<"KOSPI" | "KOSDAQ", string> = {
  KOSPI: "idx/kospi_dd_trd",
  KOSDAQ: "idx/kosdaq_dd_trd",
};

// KOSPI/KOSDAQ 시리즈 응답에는 "코스피 200"처럼 하위 지수도 같이 들어있어서
// 대표지수(딱 "코스피"/"코스닥")만 골라내야 한다.
const HEADLINE_INDEX_NAME: Record<"KOSPI" | "KOSDAQ", "코스피" | "코스닥"> = {
  KOSPI: "코스피",
  KOSDAQ: "코스닥",
};

async function fetchIndexRows(series: "KOSPI" | "KOSDAQ", basDd: string, key: string): Promise<KrxIndexRow[]> {
  const response = await fetch(
    `${KRX_BASE_URL}/${INDEX_SVC_PATH[series]}?AUTH_KEY=${encodeURIComponent(key)}&basDd=${basDd}`,
    { cache: "no-store", signal: AbortSignal.timeout(3_000) },
  );
  if (!response.ok) throw new Error(`KRX ${series} 지수 API 오류 (${response.status})`);
  return ((await response.json()).OutBlock_1 ?? []) as KrxIndexRow[];
}

/** 코스피 또는 코스닥 대표지수의 최근 종가·등락률. 못 찾으면 null(화면에서 조용히 숨김). */
export async function getMarketIndex(series: "KOSPI" | "KOSDAQ"): Promise<MarketIndex | null> {
  const key = serverEnv("KRX_AUTH_KEY");
  if (!key) return null;
  try {
    for (let offset = 0; offset < 8; offset += 1) {
      const rows = await fetchIndexRows(series, dateString(offset), key);
      const row = rows.find((item) => item.IDX_NM === HEADLINE_INDEX_NAME[series]);
      if (row?.CLSPRC_IDX) {
        return {
          name: HEADLINE_INDEX_NAME[series],
          close: Number(String(row.CLSPRC_IDX).replaceAll(",", "")),
          changeRate: row.FLUC_RT ? Number(String(row.FLUC_RT).replaceAll(",", "")) : null,
          asOf: dateString(offset),
          source: "KRX",
        };
      }
      if (rows.length > 0) break; // 그날 데이터는 있는데 못 찾은 거면 필드명이 틀린 것 — 더 뒤져봐야 소용없다.
    }
  } catch (error) {
    console.warn(`[krx] ${series} 지수 조회 실패:`, error instanceof Error ? error.message : error);
  }
  return null;
}

export async function getMarketIndices(): Promise<MarketIndex[]> {
  const [kospi, kosdaq] = await Promise.all([getMarketIndex("KOSPI"), getMarketIndex("KOSDAQ")]);
  return [kospi, kosdaq].filter((value): value is MarketIndex => value !== null);
}
