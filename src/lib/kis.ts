import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { serverEnv } from "./server-env";
import { PricePoint } from "./krx";
import {
  mapKisDailyPriceRows,
  mapKisNewsRows,
  mapKisPriceDetailToPrice,
  mapKisPriceDetailToValuation,
  mapKisRightsRows,
  resolveKisOverseasParams,
  type KisOverseasRightItem,
} from "./kis-overseas-helpers";
import { MarketIndex, NewsItem, Price, Valuation } from "./types";

/**
 * 한국투자증권(KIS) Open API 클라이언트.
 *
 * KRX Open API 키는 일별 스냅샷 엔드포인트만 허용돼서(HANDOFF 참고) 분봉·기간별 차트나
 * PER/PBR 같은 밸류에이션 지표를 못 가져온다. KIS는 공식 인증 API로 이 둘을 모두 제공한다.
 *  - 분봉:        /uapi/domestic-stock/v1/quotations/inquire-time-itemchartprice (FHKST03010200)
 *  - 기간별 시세:  /uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice (FHKST03010100)
 *  - 현재가·지표:  /uapi/domestic-stock/v1/quotations/inquire-price (FHKST01010100)
 */

const KIS_BASE_URL = serverEnv("KIS_BASE_URL") || "https://openapi.koreainvestment.com:9443";

// 토큰은 24시간 유효하고 발급은 "1분당 1회"로 제한된다. 프로세스 메모리 + 파일 + 추가 안전장치로 캐시한다.
// Vercel 등 서버리스에서는 배포 파일시스템이 읽기 전용이라 process.cwd()에는 절대 못 쓴다
// (쓰기는 항상 조용히 실패해서 캐시가 없는 것처럼 동작했다) — 유일하게 쓰기 가능한 os.tmpdir()를 쓴다.
const TOKEN_CACHE_PATH = path.join(os.tmpdir(), "nescio-kis-token-cache.json");

type TokenCache = { appKey: string; accessToken: string; expiresAt: number };

let memoryToken: TokenCache | null = null;
let inFlight: Promise<string> | null = null;
let lastIssuedAt = 0; // 마지막 토큰 발급 시각 — 1분 이내 재발급을 막는다
const MIN_ISSUE_GAP_MS = 60_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function readTokenFile(appKey: string): TokenCache | null {
  try {
    const cache = JSON.parse(fs.readFileSync(TOKEN_CACHE_PATH, "utf8")) as TokenCache;
    if (cache.appKey === appKey && cache.accessToken && Date.now() < cache.expiresAt) return cache;
  } catch {
    /* 캐시 없음/손상 — 새로 발급 */
  }
  return null;
}

function writeTokenFile(cache: TokenCache) {
  try {
    fs.writeFileSync(TOKEN_CACHE_PATH, JSON.stringify(cache), "utf8");
  } catch {
    /* 읽기 전용 FS(예: 서버리스)면 메모리 캐시로만 동작 */
  }
}

async function issueToken(appKey: string, appSecret: string): Promise<string> {
  const cached = readTokenFile(appKey);
  if (cached) {
    memoryToken = cached;
    return cached.accessToken;
  }

  // KIS는 토큰 발급을 "1분당 1회"로 제한한다. 직전 발급으로부터 1분이 안 지났으면 남은 시간만큼 기다린다.
  const sinceLastIssue = Date.now() - lastIssuedAt;
  if (lastIssuedAt > 0 && sinceLastIssue < MIN_ISSUE_GAP_MS) {
    await sleep(MIN_ISSUE_GAP_MS - sinceLastIssue + Math.floor(Math.random() * 1000));
  }

  const response = await fetch(`${KIS_BASE_URL}/oauth2/tokenP`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grant_type: "client_credentials", appkey: appKey, appsecret: appSecret }),
    cache: "no-store",
  });
  const data = (await response.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!response.ok || !data.access_token) {
    const error = new Error(
      `KIS 토큰 발급 오류 (${response.status}): ${data.error_description ?? "알 수 없는 오류"}`,
    ) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }

  const cache: TokenCache = {
    appKey,
    accessToken: data.access_token,
    // 만료 5분 전에 갱신
    expiresAt: Date.now() + (data.expires_in ?? 86400) * 1000 - 5 * 60 * 1000,
  };
  memoryToken = cache;
  lastIssuedAt = Date.now();
  writeTokenFile(cache);
  return cache.accessToken;
}

async function accessToken(): Promise<string> {
  const appKey = serverEnv("KIS_APP_KEY");
  const appSecret = serverEnv("KIS_APP_SECRET");
  if (!appKey || !appSecret) throw new Error("KIS_APP_KEY와 KIS_APP_SECRET을 .env에 설정하세요.");

  if (memoryToken && memoryToken.appKey === appKey && Date.now() < memoryToken.expiresAt) {
    return memoryToken.accessToken;
  }
  // 동시 요청이 토큰을 각자 발급하지 않도록 직렬화한다.
  if (!inFlight) {
    inFlight = issueToken(appKey, appSecret).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

type KisRow = Record<string, string>;
type KisResponse = {
  rt_cd: string;
  msg1?: string;
  output?: KisRow | KisRow[];
  output1?: KisRow | KisRow[];
  output2?: KisRow[];
  outblock1?: KisRow[];
};

function asRows(value: KisRow | KisRow[] | undefined): KisRow[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

// KIS는 appkey 단위로 "초당 거래건수"를 빡빡하게 제한한다(EGW00201). 모든 호출을 최소 간격으로 직렬화한다.
// 서버리스(Vercel)에서는 인스턴스마다 이 큐가 따로 돌아서 합산 트래픽이 순간적으로 몰릴 수 있으니
// 간격을 넉넉히 잡고, 실제 초과가 나면 kisGet에서 지수 백오프로 재시도한다.
const MIN_CALL_GAP_MS = 360;
let lastCallAt = 0;
let callQueue: Promise<unknown> = Promise.resolve();

function throttle<T>(task: () => Promise<T>): Promise<T> {
  const run = callQueue.then(async () => {
    // 약간의 지터를 섞어 여러 인스턴스가 같은 박자로 KIS를 때리는 상황을 흩뜨린다.
    const wait = lastCallAt + MIN_CALL_GAP_MS - Date.now() + Math.floor(Math.random() * 60);
    if (wait > 0) await sleep(wait);
    lastCallAt = Date.now();
    return task();
  });
  callQueue = run.catch(() => {});
  return run;
}

async function kisGetOnce(apiPath: string, trId: string, params: Record<string, string>): Promise<KisResponse> {
  const appKey = serverEnv("KIS_APP_KEY")!;
  const appSecret = serverEnv("KIS_APP_SECRET")!;
  const token = await accessToken();
  const url = `${KIS_BASE_URL}${apiPath}?${new URLSearchParams(params).toString()}`;

  const response = await fetch(url, {
    headers: {
      authorization: `Bearer ${token}`,
      appkey: appKey,
      appsecret: appSecret,
      tr_id: trId,
      custtype: "P",
      "content-type": "application/json; charset=utf-8",
    },
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({}))) as KisResponse & { msg_cd?: string };
  if (!response.ok || data.rt_cd !== "0") {
    const error = new Error(`KIS API 오류 (${response.status}): ${data.msg1 ?? apiPath}`) as Error & {
      code?: string;
      status?: number;
    };
    error.code = data.msg_cd;
    error.status = response.status;
    throw error;
  }
  return data;
}

// 일시적인 장애로 보고 재시도해야 하는 경우:
//  - EGW00201: 초당 거래건수 초과   - EGW00133: 토큰 발급 제한
//  - HTTP 429 / 5xx: KIS 게이트웨이 순간 오류
//  - HTTP 403(토큰 발급 "1분당 1회" 제한): 서버리스에서는 라우트마다 별도 인스턴스라 토큰 캐시가
//    공유되지 않는다 — 같은 페이지가 동시에 여러 KIS 라우트를 부르면 서로 다른 인스턴스가 동시에
//    토큰을 새로 발급받으려다 이 제한에 걸릴 수 있으니, 이 경우도 일시적 오류로 보고 재시도한다.
function isRetryable(error: unknown): boolean {
  const { code, status } = (error ?? {}) as { code?: string; status?: number };
  if (code === "EGW00201" || code === "EGW00133") return true;
  return status === 429 || status === 403 || (typeof status === "number" && status >= 500);
}

// API 라우트가 클라이언트에게 "지금은 실패했지만 잠시 후 다시 부르면 될 수도 있다"고 알려줄 때 쓰는
// 메시지 기반 판정. kisGet의 isRetryable과 같은 패턴이지만, Error 객체가 아니라 이미 문자열로
// 직렬화된 메시지(예: 캐시 레이어를 통과한 뒤)에도 쓸 수 있게 별도로 둔다.
export function isRetryableKisMessage(message: string): boolean {
  return /EGW00201|EGW00133|429|50\d|초당 거래건수|토큰 발급|1분당/.test(message);
}

async function kisGet(apiPath: string, trId: string, params: Record<string, string>): Promise<KisResponse> {
  const MAX_ATTEMPTS = 5;
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      return await throttle(() => kisGetOnce(apiPath, trId, params));
    } catch (error) {
      lastError = error;
      if (!isRetryable(error) || attempt === MAX_ATTEMPTS - 1) break;
      // 지수 백오프 + 지터: 0.6s, 1.2s, 2.4s, 4.8s (+최대 0.4s)
      const backoff = 600 * 2 ** attempt + Math.floor(Math.random() * 400);
      await sleep(backoff);
    }
  }
  throw lastError;
}

function toNumber(value: string | undefined): number | null {
  if (value === undefined) return null;
  const cleaned = value.replace(/,/g, "").trim();
  if (cleaned === "" || cleaned === "-") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function yyyymmdd(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

// ---------------------------------------------------------------------------
// 분봉 (오늘)
// ---------------------------------------------------------------------------

/** 하루치 1분봉을 09:00~15:30 구간에 대해 120분 단위 앵커 4번으로 모은다 (호출당 최대 120건). */
async function fetchIntradayForDate(ticker: string, date: string): Promise<PricePoint[]> {
  const anchors = ["110000", "130000", "150000", "153000"];
  // 한 앵커가 레이트리밋 등으로 끝내 실패해도 나머지 구간이라도 그리는 게 낫다.
  // 전부 실패했을 때만 에러를 던져 상위(폴백/재시도)로 넘긴다.
  const settled = await Promise.allSettled(
    anchors.map((hour) =>
      kisGet("/uapi/domestic-stock/v1/quotations/inquire-time-dailychartprice", "FHKST03010230", {
        FID_COND_MRKT_DIV_CODE: "J",
        FID_INPUT_ISCD: ticker,
        FID_INPUT_HOUR_1: hour,
        FID_INPUT_DATE_1: date,
        FID_PW_DATA_INCU_YN: "Y",
        FID_FAKE_TICK_INCU_YN: "N",
      }).then((data) => data.output2 ?? []),
    ),
  );

  const ok = settled.filter((r): r is PromiseFulfilledResult<KisRow[]> => r.status === "fulfilled");
  if (ok.length === 0) {
    throw settled.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason ?? new Error("분봉 조회 실패");
  }

  const byTime = new Map<string, { close: number; open?: number; high?: number; low?: number; volume?: number }>();
  for (const row of ok.flatMap((r) => r.value)) {
    const hour = row.stck_cntg_hour; // HHMMSS
    const close = toNumber(row.stck_prpr);
    if (!hour || close === null) continue;
    const key = hour.slice(0, 4); // "HHMM"
    if (!byTime.has(key)) {
      byTime.set(key, {
        close,
        open: toNumber(row.stck_oprc) ?? close,
        high: toNumber(row.stck_hgpr) ?? close,
        low: toNumber(row.stck_lwpr) ?? close,
        volume: toNumber(row.cntg_vol) ?? 0,
      });
    }
  }

  return [...byTime.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([time, data]) => ({ date: time, ...data }));
}

/**
 * 가장 최근 거래일의 1분봉을 반환한다.
 * inquire-time-dailychartprice는 과거 분봉(최대 1년 보관)도 주므로, 오늘 데이터가 없으면
 * (휴장일/장 시작 전) 최대 5일 뒤로 물러나며 직전 거래일 분봉을 찾는다.
 */
export async function fetchIntradayHistory(ticker: string): Promise<PricePoint[]> {
  for (let back = 0; back < 5; back += 1) {
    const day = new Date();
    day.setUTCDate(day.getUTCDate() - back);
    if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue; // 주말 스킵
    const points = await fetchIntradayForDate(ticker, yyyymmdd(day));
    if (points.length > 0) return points;
  }
  return [];
}

// ---------------------------------------------------------------------------
// 현재가 (홈 카드 LiveSparkline이 몇 초 간격으로 폴링하는 용도)
// ---------------------------------------------------------------------------

const DOMESTIC_INDEX_CODES: Array<{ name: "코스피" | "코스닥"; code: string }> = [
  { name: "코스피", code: "0001" },
  { name: "코스닥", code: "1001" },
];

/**
 * 홈의 시장 브리핑에 쓰는 국내 대표지수 현재가.
 * KRX 일별 API는 장중에 전 거래일 종가만 주므로, KIS 국내업종 현재지수를 우선 사용한다.
 */
export async function fetchDomesticIndices(): Promise<MarketIndex[]> {
  const asOf = new Date().toISOString();
  const rows = await Promise.all(
    DOMESTIC_INDEX_CODES.map(async ({ name, code }) => {
      const data = await kisGet(
        "/uapi/domestic-stock/v1/quotations/inquire-index-price",
        "FHPUP02100000",
        {
          FID_COND_MRKT_DIV_CODE: "U",
          FID_INPUT_ISCD: code,
        },
      );
      const out = asRows(data.output)[0];
      const close = toNumber(out?.bstp_nmix_prpr);
      const changeRate = toNumber(out?.bstp_nmix_prdy_ctrt);
      if (close === null || changeRate === null) {
        throw new Error(`KIS ${name} 현재지수 응답에 필수 값이 없습니다.`);
      }
      return { name, close, changeRate, asOf, source: "KIS" as const };
    }),
  );
  return rows;
}

export type CurrentPrice = {
  price: number;
  /** 전일 대비율(%). prdy_ctrt — 이 파일의 다른 changeRate 필드들과 같은 부호 규약. */
  changeRate: number;
};

// FHKST01010100(현재가 시세)은 이 파일 맨 위 주석에 경로만 적혀 있고 아직 아무 함수도
// 쓰지 않던 엔드포인트다. 필드명(stck_prpr/prdy_ctrt)은 KIS 공식 문서 기준으로 적었고,
// 이 코드를 만든 세션은 조직 네트워크 정책상 KIS API를 직접 호출해 검증하지 못했다 —
// 다른 kis.ts 함수들과 달리 실행 로그로 확인된 필드가 아니다. 처음 켰을 때 값이 계속
// null로 나오면 이 함수부터 의심해서, row 전체를 한 번 콘솔에 찍어 실제 키로 맞춰달라.
export async function fetchCurrentPrice(ticker: string): Promise<CurrentPrice | null> {
  const data = await kisGet("/uapi/domestic-stock/v1/quotations/inquire-price", "FHKST01010100", {
    FID_COND_MRKT_DIV_CODE: "J",
    FID_INPUT_ISCD: ticker,
  });
  const row = asRows(data.output)[0];
  const price = toNumber(row?.stck_prpr);
  const changeRate = toNumber(row?.prdy_ctrt);
  if (price === null || changeRate === null) return null;
  return { price, changeRate };
}

/**
 * 관심종목 카드 배치 조회. 종목 하나가 실패해도(레이트리밋 등) 나머지 카드는 계속
 * 값을 받아야 하므로 allSettled로 모으고, 실패한 티커는 결과 맵에서 조용히 빠진다
 * (그 카드는 LiveSparkline 없이 기존 정적 표시로 남는다).
 */
export async function fetchCurrentPrices(tickers: string[]): Promise<Map<string, CurrentPrice>> {
  const result = new Map<string, CurrentPrice>();
  const settled = await Promise.allSettled(tickers.map((ticker) => fetchCurrentPrice(ticker)));
  tickers.forEach((ticker, i) => {
    const outcome = settled[i];
    if (outcome.status === "fulfilled" && outcome.value) result.set(ticker, outcome.value);
  });
  return result;
}

// ---------------------------------------------------------------------------
// 기간별 시세 (일/주/월)
// ---------------------------------------------------------------------------

const RANGE_CONFIG: Record<string, { periodDivCode: "D" | "W" | "M"; calendarDays: number }> = {
  "1주": { periodDivCode: "D", calendarDays: 10 },
  "1개월": { periodDivCode: "D", calendarDays: 35 },
  // 1년: 일봉은 호출당 100건 제한이라 주봉(약 52건)으로 받는다.
  "1년": { periodDivCode: "W", calendarDays: 380 },
};

export async function fetchDailyHistory(ticker: string, range: string): Promise<PricePoint[]> {
  const config = RANGE_CONFIG[range];
  if (!config) return [];

  const end = new Date();
  const start = new Date();
  start.setUTCDate(start.getUTCDate() - config.calendarDays);

  const data = await kisGet(
    "/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice",
    "FHKST03010100",
    {
      FID_COND_MRKT_DIV_CODE: "J",
      FID_INPUT_ISCD: ticker,
      FID_INPUT_DATE_1: yyyymmdd(start),
      FID_INPUT_DATE_2: yyyymmdd(end),
      FID_PERIOD_DIV_CODE: config.periodDivCode,
      FID_ORG_ADJ_PRC: "0", // 수정주가
    },
  );

  const points: PricePoint[] = [];
  for (const row of data.output2 ?? []) {
    const close = toNumber(row.stck_clpr);
    if (close === null || !row.stck_bsop_date) continue;
    points.push({
      date: row.stck_bsop_date,
      close,
      open: toNumber(row.stck_oprc) ?? close,
      high: toNumber(row.stck_hgpr) ?? close,
      low: toNumber(row.stck_lwpr) ?? close,
      volume: toNumber(row.acml_vol) ?? 0,
    });
  }
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

// 같은 종목을 여러 사용자가 조회할 때 KIS 호출을 아끼고 응답을 빠르게 하기 위한 짧은 인메모리 캐시.
//  - 진행 중인 요청(promise)을 공유해 동시 호출이 KIS를 중복으로 때리지 않게 한다
//    (한 종목 페이지가 데스크톱/모바일 레이아웃을 둘 다 마운트하면 요청이 두 번 온다).
//  - 마지막으로 성공한 값을 lastGood에 보관해, 갱신이 레이트리밋으로 실패하면
//    잠깐(STALE_TTL) 그 값을 대신 돌려준다 — 차트가 통째로 비는 것보다 낫다.
type CacheEntry<T = unknown> = { value?: T; promise?: Promise<T>; expiresAt: number; lastGood?: T };
const responseCache = new Map<string, CacheEntry>();
const STALE_TTL_MS = 20_000;

async function cached<T>(key: string, ttlMs: number, produce: () => Promise<T>): Promise<T> {
  const hit = responseCache.get(key) as CacheEntry<T> | undefined;
  if (hit) {
    if (hit.value !== undefined && Date.now() < hit.expiresAt) return hit.value;
    if (hit.promise) return hit.promise; // 진행 중인 요청에 합류
  }
  const lastGood = hit?.lastGood ?? hit?.value;

  const promise = produce()
    .then((value) => {
      responseCache.set(key, { value, expiresAt: Date.now() + ttlMs, lastGood: value });
      return value;
    })
    .catch((error: unknown) => {
      if (lastGood !== undefined) {
        // 직전 성공값으로 잠깐 버틴다. STALE_TTL 동안은 재시도하지 않아 KIS 부담도 던다.
        responseCache.set(key, { value: lastGood, expiresAt: Date.now() + STALE_TTL_MS, lastGood });
        return lastGood;
      }
      responseCache.delete(key);
      throw error;
    });

  responseCache.set(key, { promise, expiresAt: Date.now() + ttlMs, lastGood });
  return promise;
}

export async function fetchKisPriceHistory(ticker: string, range: string): Promise<PricePoint[]> {
  return cached(`history:${ticker}:${range}`, 60_000, () =>
    range === "1일" ? fetchIntradayHistory(ticker) : fetchDailyHistory(ticker, range),
  );
}

// ---------------------------------------------------------------------------
// 밸류에이션 지표 (PER/PBR/EPS/BPS/시가총액/배당수익률)
// ---------------------------------------------------------------------------

export type KisRiskSnapshot = {
  creditBalanceRate: number | null; // 전체 융자 잔고 비율 (%)
  programNetBuyQty: number | null; // 프로그램 순매수 수량 (주)
  turnoverRate: number | null; // 거래량 회전율 (%)
  shortSellingAllowed: boolean | null; // 공매도 가능 여부
  marketWarning: string; // "정상" | "투자주의" | "투자경고" | "투자위험" | "단기과열"
};

function fetchInquirePriceOutput(ticker: string): Promise<KisRow> {
  return cached(`inquire-price:${ticker}`, 3 * 60_000, async () => {
    const data = await kisGet("/uapi/domestic-stock/v1/quotations/inquire-price", "FHKST01010100", {
      FID_COND_MRKT_DIV_CODE: "J",
      FID_INPUT_ISCD: ticker,
    });
    return asRows(data.output)[0] ?? {};
  });
}

export async function fetchKisRiskSnapshot(ticker: string): Promise<KisRiskSnapshot | null> {
  const appKey = serverEnv("KIS_APP_KEY");
  const appSecret = serverEnv("KIS_APP_SECRET");
  if (!appKey || !appSecret) return null;

  try {
    const output = await fetchInquirePriceOutput(ticker);
    const warnCode = output.mrkt_warn_cls_code;
    const isShortOver = output.short_over_yn === "Y";
    const isCaution = output.invt_caful_yn === "Y";
    let marketWarning = "정상";
    if (warnCode === "03") marketWarning = "투자위험";
    else if (warnCode === "02") marketWarning = "투자경고";
    else if (warnCode === "01" || isCaution) marketWarning = "투자주의";
    else if (isShortOver) marketWarning = "단기과열";

    return {
      creditBalanceRate: toNumber(output.whol_loan_rmnd_rate),
      programNetBuyQty: toNumber(output.pgtr_ntby_qty),
      turnoverRate: toNumber(output.vol_tnrt),
      shortSellingAllowed: output.ssts_yn ? output.ssts_yn === "Y" : null,
      marketWarning,
    };
  } catch {
    return null;
  }
}

export function fetchValuation(ticker: string): Promise<Valuation> {
  return cached(`valuation:${ticker}`, 10 * 60_000, () => fetchValuationUncached(ticker));
}

async function fetchValuationUncached(ticker: string): Promise<Valuation> {
  const output = await fetchInquirePriceOutput(ticker);

  // 존재하지 않는 종목이어도 KIS는 rt_cd 0에 값만 0/빈칸으로 준다 — 0은 "데이터 없음"으로 취급.
  const positive = (value: number | null) => (value !== null && value > 0 ? value : null);
  const htsAvls = positive(toNumber(output.hts_avls)); // 억 원 단위
  const price = positive(toNumber(output.stck_prpr));

  return {
    per: positive(toNumber(output.per)),
    pbr: positive(toNumber(output.pbr)),
    eps: positive(toNumber(output.eps)),
    bps: positive(toNumber(output.bps)),
    marketCap: htsAvls !== null ? htsAvls * 1e8 : null,
    dividendYield: await fetchDividendYield(ticker, price).catch(() => null),
  };
}

/**
 * 배당수익률(= 최근 1년간 지급된 주당 현금배당금 합계 / 현재가). inquire-price에는 배당 정보가
 * 없어서 예탁원 배당일정(ksdinfo/dividend)에서 최근 배당 내역을 받아 직접 계산한다.
 * - KIS가 주는 "배당률"은 액면가 기준이라 쓰지 않고 시가 기준 수익률로 환산한다.
 * - 지급일(divi_pay_dt)이 최근 12개월인 건만 합산 → 금액 미확정(0원, 지급일 공백) 예고 행은 제외.
 */
async function fetchDividendYield(ticker: string, price: number | null): Promise<number | null> {
  if (!price) return null;

  const end = new Date();
  const start = new Date();
  start.setUTCDate(start.getUTCDate() - 500); // 기준일(record date)은 지급일보다 1~3개월 앞서므로 넉넉히

  const data = await kisGet("/uapi/domestic-stock/v1/ksdinfo/dividend", "HHKDB669102C0", {
    CTS: "",
    GB1: "0", // 배당 전체(결산+중간+분기)
    F_DT: yyyymmdd(start),
    T_DT: yyyymmdd(end),
    SHT_CD: ticker,
    HIGH_GB: "",
  });

  const twelveMonthsAgo = Date.now() - 365 * 24 * 60 * 60 * 1000;
  const paidWithinYear = (payDate: string | undefined) => {
    const digits = (payDate ?? "").replace(/\D/g, ""); // "2026/06/30" -> "20260630"
    if (digits.length !== 8) return false;
    const time = Date.parse(`${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`);
    return Number.isFinite(time) && time >= twelveMonthsAgo;
  };

  const annualDividendPerShare = asRows(data.output1)
    .filter((row) => row.sht_cd === ticker && paidWithinYear(row.divi_pay_dt))
    .reduce((sum, row) => sum + (toNumber(row.per_sto_divi_amt) ?? 0), 0);

  if (annualDividendPerShare <= 0) return null;
  return (annualDividendPerShare / price) * 100;
}

// ---------------------------------------------------------------------------
// 해외지수 (홈 화면 "주요 지수" 카드에 니케이/상해/심천/항셍 추가용)
// ---------------------------------------------------------------------------

/**
 * 해외지수분봉조회[v1_해외주식-031] — 분봉 API지만 output1에 현재가/전일종가/전일대비율이
 * 같이 온다(KIS 공식 예제 examples_llm/overseas_stock/inquire_time_indexchartprice 참고).
 * 분봉 시계열(output2)은 안 쓰고 현재가 스냅샷(output1)만 뽑아 쓴다.
 *
 * ⚠️ 지수 코드(OVERSEAS_INDEX_CODES)는 KIS 공식 문서/예제에 지수별 코드 목록이 없어서
 * (예제엔 S&P500="SPX"만 나옴) 업계에서 흔히 쓰는 표기(N225/HSI/SHCOMP/SZCOMP)로 추정해
 * 넣었다 — 이 세션은 조직 네트워크 정책상 KIS API를 직접 호출해 검증하지 못했다. 코드가
 * 틀리면 그 지수만 조용히 빠지거나(err) 엉뚱한 종목명으로 나올 수 있으니, 화면에 처음
 * 띄워보고 니케이/상해/심천/항셍 값이 실제 지수와 맞는지, 아예 안 뜨는 건 없는지 꼭 확인해서
 * 필요하면 아래 코드를 실측값으로 바꿔야 한다.
 */
const OVERSEAS_INDEX_CODES: { name: MarketIndex["name"]; code: string }[] = [
  { name: "니케이225", code: "N225" },
  { name: "상해종합", code: "SHCOMP" },
  { name: "심천종합", code: "SZCOMP" },
  { name: "항셍지수", code: "HSI" },
];

async function fetchOverseasIndex(name: MarketIndex["name"], code: string): Promise<MarketIndex | null> {
  try {
    const data = await kisGet("/uapi/overseas-price/v1/quotations/inquire-time-indexchartprice", "FHKST03030200", {
      FID_COND_MRKT_DIV_CODE: "N",
      FID_INPUT_ISCD: code,
      FID_HOUR_CLS_CODE: "0",
      FID_PW_DATA_INCU_YN: "N", // 현재가 스냅샷만 필요 — 분봉 과거분까지는 안 받는다.
    });
    const row = asRows(data.output1)[0];
    const close = toNumber(row?.ovrs_nmix_prpr);
    const changeRate = toNumber(row?.prdy_ctrt);
    if (close === null || changeRate === null) return null;
    return { name, close, changeRate };
  } catch (error) {
    console.warn(`[kis] 해외지수(${name}/${code}) 조회 실패, 건너뜀:`, error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * 임시 디버그용 — fetchOverseasIndex와 똑같이 호출하되 파싱 없이 KIS가 실제로 보낸
 * output1/output2를 그대로 반환한다. 지수 코드(OVERSEAS_INDEX_CODES)와 필드명
 * (ovrs_nmix_prpr/prdy_ctrt)이 둘 다 미검증 추정치라, close/changeRate가 0으로 깨질 때
 * 실제 KIS 응답이 어떻게 생겼는지 봐야 어느 쪽이 틀렸는지 알 수 있다. 원인 확인되면
 * 이 함수와 /api/market-indices의 ?debug=1 분기는 지워도 된다.
 */
export async function fetchOverseasIndicesDebug(): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};
  for (const { name, code } of OVERSEAS_INDEX_CODES) {
    try {
      const data = await kisGet("/uapi/overseas-price/v1/quotations/inquire-time-indexchartprice", "FHKST03030200", {
        FID_COND_MRKT_DIV_CODE: "N",
        FID_INPUT_ISCD: code,
        FID_HOUR_CLS_CODE: "0",
        FID_PW_DATA_INCU_YN: "N",
      });
      result[`${name}(${code})`] = { output1: data.output1, output2FirstRow: data.output2?.[0] ?? null };
    } catch (error) {
      result[`${name}(${code})`] = { error: error instanceof Error ? error.message : String(error) };
    }
  }
  return result;
}

/** 니케이225·상해종합·심천종합·항셍지수를 한 번에 조회. 실패한 지수는 조용히 빠진다. */
export async function fetchOverseasIndices(): Promise<MarketIndex[]> {
  const appKey = serverEnv("KIS_APP_KEY");
  const appSecret = serverEnv("KIS_APP_SECRET");
  if (!appKey || !appSecret) return []; // 키 없으면 국내 지수만 보여주고 조용히 생략.

  const settled = await Promise.allSettled(
    OVERSEAS_INDEX_CODES.map(({ name, code }) => fetchOverseasIndex(name, code)),
  );
  return settled
    .filter((r): r is PromiseFulfilledResult<MarketIndex | null> => r.status === "fulfilled")
    .map((r) => r.value)
    .filter((index): index is MarketIndex => index !== null);
}

// ---------------------------------------------------------------------------
// 미국 3대 지수(FHKST03030200) 및 미국 주식 현재가상세(HHDFS76200200)
// ---------------------------------------------------------------------------

const US_INDEX_CODES: Array<{ name: Extract<MarketIndex["name"], "S&P500" | "나스닥" | "다우존스">; code: string }> = [
  { name: "S&P500", code: "SPX" },
  { name: "나스닥", code: "COMP" },
  { name: "다우존스", code: "DJI" },
];

/**
 * KIS 공식 해외지수 TR(FHKST03030200)로 미국 3대 지수(S&P500·나스닥·다우존스)를 조회한다.
 * 키가 없거나 일부 지수가 0/오류를 반환하면 해당 지수는 생략하여 상위에서 Yahoo 폴백하도록 한다.
 */
export async function fetchUsIndicesKis(): Promise<MarketIndex[]> {
  const appKey = serverEnv("KIS_APP_KEY");
  const appSecret = serverEnv("KIS_APP_SECRET");
  if (!appKey || !appSecret) return [];

  const settled = await Promise.allSettled(
    US_INDEX_CODES.map(async ({ name, code }): Promise<MarketIndex | null> => {
      try {
        const data = await kisGet("/uapi/overseas-price/v1/quotations/inquire-time-indexchartprice", "FHKST03030200", {
          FID_COND_MRKT_DIV_CODE: "N",
          FID_INPUT_ISCD: code,
          FID_HOUR_CLS_CODE: "0",
          FID_PW_DATA_INCU_YN: "N",
        });
        const row = asRows(data.output1)[0];
        const close = toNumber(row?.ovrs_nmix_prpr);
        const changeRate = toNumber(row?.prdy_ctrt);
        if (close === null || close <= 0 || changeRate === null) return null;
        return {
          name,
          close,
          changeRate,
          asOf: new Date().toISOString(),
          source: "KIS",
        };
      } catch (error) {
        console.warn(`[kis] 미국지수(${name}/${code}) 조회 실패:`, error instanceof Error ? error.message : error);
        return null;
      }
    }),
  );

  return settled
    .filter((r): r is PromiseFulfilledResult<MarketIndex | null> => r.status === "fulfilled")
    .map((r) => r.value)
    .filter((idx): idx is MarketIndex => idx !== null);
}

export function hasKisCredentials(): boolean {
  return Boolean(serverEnv("KIS_APP_KEY") && serverEnv("KIS_APP_SECRET"));
}

const OVERSEAS_DETAIL_CACHE = new Map<string, { raw: KisRow; expiresAt: number }>();
const OVERSEAS_CHART_CACHE = new Map<string, { points: PricePoint[]; expiresAt: number }>();
const OVERSEAS_NEWS_CACHE = new Map<string, { items: NewsItem[]; expiresAt: number }>();
const OVERSEAS_RIGHTS_CACHE = new Map<string, { items: KisOverseasRightItem[]; expiresAt: number }>();

const OVERSEAS_DETAIL_TTL_MS = 90_000;
const OVERSEAS_CHART_TTL_MS = 3 * 60_000;
const OVERSEAS_NEWS_TTL_MS = 15 * 60_000;
const OVERSEAS_RIGHTS_TTL_MS = 6 * 60 * 60_000;

async function fetchOverseasPriceDetailRawKis(
  ticker: string,
  preferredMarket?: string | null,
): Promise<{ raw: KisRow; currency: Price["currency"] } | null> {
  if (!hasKisCredentials()) return null;
  const resolved = resolveKisOverseasParams(ticker, preferredMarket);
  if (!resolved) return null;

  const cacheKey = `${ticker.trim().toUpperCase()}:${preferredMarket ?? ""}`;
  const cached = OVERSEAS_DETAIL_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { raw: cached.raw, currency: resolved.currency };
  }

  for (const excd of resolved.excdOrder) {
    for (const symb of resolved.symbOrder) {
      try {
        const data = await kisGet("/uapi/overseas-price/v1/quotations/price-detail", "HHDFS76200200", {
          AUTH: "",
          EXCD: excd,
          SYMB: symb,
        });
        const out = Array.isArray(data.output) ? data.output[0] : data.output;
        if (out && toNumber(out.last) !== null && (toNumber(out.last) ?? 0) > 0) {
          OVERSEAS_DETAIL_CACHE.set(cacheKey, { raw: out, expiresAt: Date.now() + OVERSEAS_DETAIL_TTL_MS });
          return { raw: out, currency: resolved.currency };
        }
      } catch {
        // 다음 거래소/심볼 후보 시도
      }
    }
  }
  return null;
}

/**
 * KIS 해외주식 현재가상세(HHDFS76200200)로 지원 5개국(미국·일본·홍콩·중국·베트남) 시세를 조회한다.
 * 미지원 권역(유럽·대만·아세안 일부)이나 키 미설정 시 null을 반환해 Yahoo로 무중단 폴백한다.
 */
export async function fetchOverseasStockPriceKis(
  ticker: string,
  preferredMarket?: string | null,
): Promise<Price | null> {
  const res = await fetchOverseasPriceDetailRawKis(ticker, preferredMarket);
  if (!res) return null;
  return mapKisPriceDetailToPrice(res.raw, res.currency ?? "USD");
}

/** 하위 호환용 별칭 (미국 3대 거래소 외 지원 해외시장 포함) */
export async function fetchUsStockPriceKis(
  ticker: string,
  preferredMarket?: "NASDAQ" | "NYSE" | "AMEX" | null,
): Promise<Price | null> {
  return fetchOverseasStockPriceKis(ticker, preferredMarket);
}

/**
 * KIS 해외주식 현재가상세(HHDFS76200200)에서 PER/PBR/EPS/BPS/시가총액을 추출한다.
 */
export async function fetchOverseasValuationKis(
  ticker: string,
  preferredMarket?: string | null,
): Promise<Valuation | null> {
  const res = await fetchOverseasPriceDetailRawKis(ticker, preferredMarket);
  if (!res) return null;
  return mapKisPriceDetailToValuation(res.raw);
}

function kstOffsetYmd(daysAgo: number): string {
  const d = new Date(Date.now() + 9 * 60 * 60 * 1000 - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

function kstFutureYmd(daysAhead: number): string {
  const d = new Date(Date.now() + 9 * 60 * 60 * 1000 + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

/**
 * KIS 해외주식 기간별시세(HHDFS76240000)로 일봉 차트(1주·1개월·1년)를 조회한다.
 */
export async function fetchOverseasDailyChartKis(
  ticker: string,
  range: string,
  preferredMarket?: string | null,
): Promise<PricePoint[] | null> {
  if (!hasKisCredentials()) return null;
  const days = range === "1주" ? 10 : range === "1개월" ? 35 : range === "1년" ? 365 : 0;
  if (days <= 0) return null;

  const resolved = resolveKisOverseasParams(ticker, preferredMarket);
  if (!resolved) return null;

  const cacheKey = `${ticker.trim().toUpperCase()}:${range}`;
  const cached = OVERSEAS_CHART_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.points;
  }

  const cutoffYmd = kstOffsetYmd(days);
  const gubn = range === "1년" ? "1" : "0"; // 1년은 주봉, 1주/1개월은 일봉

  for (const excd of resolved.excdOrder) {
    for (const symb of resolved.symbOrder) {
      try {
        const data = await kisGet("/uapi/overseas-price/v1/quotations/dailyprice", "HHDFS76240000", {
          AUTH: "",
          EXCD: excd,
          SYMB: symb,
          GUBN: gubn,
          BYMD: "",
          MODP: "1",
        });
        const rows = Array.isArray(data.output2) ? data.output2 : [];
        const points = mapKisDailyPriceRows(rows, cutoffYmd);
        if (points.length > 0) {
          OVERSEAS_CHART_CACHE.set(cacheKey, { points, expiresAt: Date.now() + OVERSEAS_CHART_TTL_MS });
          return points;
        }
      } catch {
        // 다음 거래소/심볼 후보 시도
      }
    }
  }
  return null;
}

/**
 * KIS 해외뉴스종합(HHPSTH60100C1) + 해외속보(FHKST01011801)로 한국어 해외 종목 뉴스·속보를 조회한다.
 */
export async function fetchOverseasNewsKis(
  ticker: string,
  preferredMarket?: string | null,
  limit = 8,
): Promise<NewsItem[]> {
  if (!hasKisCredentials()) return [];
  const resolved = resolveKisOverseasParams(ticker, preferredMarket);
  if (!resolved) return [];

  const cacheKey = `${ticker.trim().toUpperCase()}:${limit}`;
  const cached = OVERSEAS_NEWS_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const excd = resolved.excdOrder[0];
  const symb = resolved.symbOrder[0];

  const [newsRes, brkRes] = await Promise.allSettled([
    kisGet("/uapi/overseas-price/v1/quotations/news-title", "HHPSTH60100C1", {
      INFO_GB: "",
      CLASS_CD: "",
      NATION_CD: resolved.ncod,
      EXCHANGE_CD: excd,
      SYMB: symb,
      DATA_DT: "",
      DATA_TM: "",
      CTS: "",
    }),
    kisGet("/uapi/overseas-price/v1/quotations/brknews-title", "FHKST01011801", {
      FID_NEWS_OFER_ENTP_CODE: "0",
      FID_COND_SCR_DIV_CODE: "11801",
      FID_COND_MRKT_CLS_CODE: "",
      FID_INPUT_ISCD: symb,
      FID_TITL_CNTT: "",
      FID_INPUT_DATE_1: "",
      FID_INPUT_HOUR_1: "",
      FID_RANK_SORT_CLS_CODE: "",
      FID_INPUT_SRNO: "",
    }),
  ]);

  const newsRows = newsRes.status === "fulfilled" && Array.isArray(newsRes.value.outblock1) ? newsRes.value.outblock1 : [];
  const brkRows = brkRes.status === "fulfilled" ? asRows(brkRes.value.output) : [];
  const items = mapKisNewsRows(newsRows, brkRows, limit);

  OVERSEAS_NEWS_CACHE.set(cacheKey, { items, expiresAt: Date.now() + OVERSEAS_NEWS_TTL_MS });
  return items;
}

/**
 * KIS 해외주식 권리종합(HHDFS78330900)으로 향후 배당락·권리락·분할·증자 일정을 조회한다.
 */
export async function fetchOverseasRightsKis(
  ticker: string,
  preferredMarket?: string | null,
): Promise<KisOverseasRightItem[]> {
  if (!hasKisCredentials()) return [];
  const resolved = resolveKisOverseasParams(ticker, preferredMarket);
  if (!resolved) return [];

  const cacheKey = ticker.trim().toUpperCase();
  const cached = OVERSEAS_RIGHTS_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const stYmd = kstOffsetYmd(7);
  const edYmd = kstFutureYmd(120);

  for (const symb of resolved.symbOrder) {
    try {
      const data = await kisGet("/uapi/overseas-price/v1/quotations/rights-by-ice", "HHDFS78330900", {
        NCOD: resolved.ncod,
        SYMB: symb,
        ST_YMD: stYmd,
        ED_YMD: edYmd,
      });
      const rows = asRows(data.output1);
      const items = mapKisRightsRows(rows);
      OVERSEAS_RIGHTS_CACHE.set(cacheKey, { items, expiresAt: Date.now() + OVERSEAS_RIGHTS_TTL_MS });
      return items;
    } catch {
      // 다음 심볼 후보 또는 빈 배열 반환
    }
  }
  return [];
}
