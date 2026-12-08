import YahooFinance from "yahoo-finance2";
import type { PricePoint } from "./krx";
import type { Currency, Market, OverseasMarket, Price, Stock, Valuation } from "./types";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const REQUEST_TIMEOUT_MS = 5_500;
const QUOTE_CACHE_TTL_MS = 2 * 60_000;
const HISTORY_CACHE_TTL_MS = 60_000;
const VALUATION_CACHE_TTL_MS = 10 * 60_000;
const SEARCH_CACHE_TTL_MS = 5 * 60_000;
const STALE_TTL_MS = 10 * 60_000;

type CacheEntry<T = unknown> = {
  value?: T;
  promise?: Promise<T>;
  expiresAt: number;
  staleUntil: number;
  lastGood?: T;
};

const cacheStore = new Map<string, CacheEntry>();

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`${label} 조회 시간 초과`)), REQUEST_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

async function cached<T>(key: string, ttlMs: number, produce: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cacheStore.get(key) as CacheEntry<T> | undefined;
  if (hit) {
    if (hit.value !== undefined && now < hit.expiresAt) return hit.value;
    if (hit.promise) return hit.promise;
  }

  const lastGood = hit?.lastGood ?? hit?.value;
  const lastStaleUntil = hit?.staleUntil ?? 0;

  const promise = produce()
    .then((value) => {
      const doneAt = Date.now();
      cacheStore.set(key, {
        value,
        expiresAt: doneAt + ttlMs,
        staleUntil: doneAt + Math.max(ttlMs, STALE_TTL_MS),
        lastGood: value,
      });
      return value;
    })
    .catch((error: unknown) => {
      if (lastGood !== undefined && Date.now() < lastStaleUntil) {
        cacheStore.set(key, {
          value: lastGood,
          expiresAt: Date.now() + 30_000,
          staleUntil: lastStaleUntil,
          lastGood,
        });
        return lastGood;
      }
      cacheStore.delete(key);
      throw error;
    });

  cacheStore.set(key, {
    promise,
    expiresAt: now + ttlMs,
    staleUntil: lastStaleUntil,
    lastGood,
  });
  return promise;
}

// ---------------------------------------------------------------------------
// 티커 판별 / 시장·통화·타임존 추론 유틸
// ---------------------------------------------------------------------------

const OVERSEAS_SUFFIX_RULES: Array<{
  suffix: string;
  market: OverseasMarket;
  currency: Exclude<Currency, "KRW">;
  timeZone: string;
}> = [
  { suffix: ".TWO", market: "TWSE", currency: "TWD", timeZone: "Asia/Taipei" },
  { suffix: ".TW", market: "TWSE", currency: "TWD", timeZone: "Asia/Taipei" },
  { suffix: ".SS", market: "SSE", currency: "CNY", timeZone: "Asia/Shanghai" },
  { suffix: ".SZ", market: "SZSE", currency: "CNY", timeZone: "Asia/Shanghai" },
  { suffix: ".HK", market: "HKEX", currency: "HKD", timeZone: "Asia/Hong_Kong" },
  { suffix: ".T", market: "TSE", currency: "JPY", timeZone: "Asia/Tokyo" },
  { suffix: ".SI", market: "SGX", currency: "SGD", timeZone: "Asia/Singapore" },
  { suffix: ".VN", market: "HOSE", currency: "VND", timeZone: "Asia/Ho_Chi_Minh" },
  { suffix: ".JK", market: "IDX", currency: "IDR", timeZone: "Asia/Jakarta" },
  { suffix: ".BK", market: "SET", currency: "THB", timeZone: "Asia/Bangkok" },
  { suffix: ".KL", market: "BURSA", currency: "MYR", timeZone: "Asia/Kuala_Lumpur" },
  { suffix: ".L", market: "LSE", currency: "GBP", timeZone: "Europe/London" },
  { suffix: ".DE", market: "XETRA", currency: "EUR", timeZone: "Europe/Berlin" },
  { suffix: ".PA", market: "PAR", currency: "EUR", timeZone: "Europe/Paris" },
  { suffix: ".AS", market: "AMS", currency: "EUR", timeZone: "Europe/Amsterdam" },
  { suffix: ".SW", market: "SIX", currency: "CHF", timeZone: "Europe/Zurich" },
];

export function normalizeOverseasTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}

export function isDomesticTicker(ticker: string): boolean {
  const normalized = normalizeOverseasTicker(ticker);
  return /^\d{6}$/.test(normalized) || /^\d{4}[A-Z0-9]\d$/.test(normalized);
}

export function isUsTicker(ticker: string): boolean {
  const normalized = normalizeOverseasTicker(ticker);
  if (!normalized) return false;
  if (OVERSEAS_SUFFIX_RULES.some((rule) => normalized.endsWith(rule.suffix))) return false;
  return /^[A-Z]{1,5}(\.[A-Z])?$/.test(normalized);
}

export function isOverseasTicker(ticker: string): boolean {
  const normalized = normalizeOverseasTicker(ticker);
  if (!normalized) return false;
  if (OVERSEAS_SUFFIX_RULES.some((rule) => normalized.endsWith(rule.suffix))) return true;
  return isUsTicker(normalized);
}

/**
 * Yahoo Finance 호출용 심볼 변환:
 * - 미국 클래스 주식("BRK.B" -> "BRK-B", "BF.B" -> "BF-B")만 하이픈으로 변환
 * - 아시아 거래소 접미사("7203.T", "2330.TW" 등)는 그대로 유지
 */
export function toYahooTicker(ticker: string): string {
  const normalized = normalizeOverseasTicker(ticker);
  if (isUsTicker(normalized) && normalized.includes(".")) {
    return normalized.replace(".", "-");
  }
  return normalized;
}

/** Yahoo Finance 검색 심볼("BRK-B")을 Nescio 표준 미국 티커("BRK.B")로 복원 */
export function fromYahooTicker(symbol: string): string {
  const normalized = normalizeOverseasTicker(symbol);
  if (/^[A-Z]{1,5}-[A-Z]$/.test(normalized)) {
    return normalized.replace("-", ".");
  }
  return normalized;
}

export function inferMarketFromTicker(ticker: string): Market | null {
  const normalized = normalizeOverseasTicker(ticker);
  const matched = OVERSEAS_SUFFIX_RULES.find((rule) => normalized.endsWith(rule.suffix));
  if (matched) return matched.market;
  if (isUsTicker(normalized)) {
    const featured = FEATURED_BY_TICKER.get(normalized);
    return featured ? featured.market : "NASDAQ";
  }
  return null;
}

export function inferCurrencyFromTicker(ticker: string): Currency {
  const normalized = normalizeOverseasTicker(ticker);
  const matched = OVERSEAS_SUFFIX_RULES.find((rule) => normalized.endsWith(rule.suffix));
  if (matched) return matched.currency;
  if (isUsTicker(normalized)) return "USD";
  return "KRW";
}

function inferTimezoneFromTicker(ticker: string): string {
  const normalized = normalizeOverseasTicker(ticker);
  const matched = OVERSEAS_SUFFIX_RULES.find((rule) => normalized.endsWith(rule.suffix));
  if (matched) return matched.timeZone;
  if (isUsTicker(normalized)) return "America/New_York";
  return "Asia/Seoul";
}

const SUPPORTED_CURRENCIES = new Set<Currency>([
  "KRW",
  "USD",
  "JPY",
  "CNY",
  "HKD",
  "TWD",
  "SGD",
  "VND",
  "IDR",
  "THB",
  "MYR",
  "EUR",
  "GBP",
  "CHF",
]);

function isPenceCurrency(raw: unknown): boolean {
  return raw === "GBp" || raw === "GBX" || raw === "GBx";
}

function normalizeCurrencyAndFactor(
  raw: unknown,
  fallbackTicker: string,
): { currency: Currency; priceDivisor: number } {
  if (isPenceCurrency(raw)) {
    return { currency: "GBP", priceDivisor: 100 };
  }
  return {
    currency: toSupportedCurrency(typeof raw === "string" ? raw : undefined, fallbackTicker),
    priceDivisor: 1,
  };
}

function roundNormalizedPrice(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function toSupportedCurrency(raw: string | undefined, fallbackTicker: string): Currency {
  const upper = raw?.toUpperCase() as Currency | undefined;
  if (upper && SUPPORTED_CURRENCIES.has(upper)) {
    return upper;
  }
  return inferCurrencyFromTicker(fallbackTicker);
}

// ---------------------------------------------------------------------------
// 큐레이션 대표 종목 (일본 · 중국 상해/심천 · 홍콩 · 대만 35개)
// ---------------------------------------------------------------------------

export const ASIA_FEATURED_STOCKS: Stock[] = [
  // 일본 (TSE)
  { ticker: "7203.T", name: "도요타자동차 (Toyota)", market: "TSE" },
  { ticker: "6758.T", name: "소니그룹 (Sony)", market: "TSE" },
  { ticker: "7974.T", name: "닌텐도 (Nintendo)", market: "TSE" },
  { ticker: "8035.T", name: "도쿄일렉트론 (Tokyo Electron)", market: "TSE" },
  { ticker: "9984.T", name: "소프트뱅크그룹 (SoftBank)", market: "TSE" },
  { ticker: "6861.T", name: "키엔스 (Keyence)", market: "TSE" },
  { ticker: "8306.T", name: "미쓰비시UFJ (MUFG)", market: "TSE" },
  { ticker: "9983.T", name: "패스트리테일링 (유니클로)", market: "TSE" },
  { ticker: "6857.T", name: "어드반테스트 (Advantest)", market: "TSE" },
  { ticker: "6501.T", name: "히타치 (Hitachi)", market: "TSE" },

  // 중국 상해 (SSE)
  { ticker: "600519.SS", name: "귀주모태주 (마오타이)", market: "SSE" },
  { ticker: "601398.SS", name: "중국공상은행 (ICBC)", market: "SSE" },
  { ticker: "601318.SS", name: "중국평안보험 (Ping An)", market: "SSE" },
  { ticker: "600036.SS", name: "초상은행 (China Merchants Bank)", market: "SSE" },
  { ticker: "601899.SS", name: "자금광업 (Zijin Mining)", market: "SSE" },
  { ticker: "600900.SS", name: "장강전력 (Yangtze Power)", market: "SSE" },

  // 중국 심천 (SZSE)
  { ticker: "300750.SZ", name: "CATL (닝더스다이)", market: "SZSE" },
  { ticker: "002594.SZ", name: "BYD (비야디)", market: "SZSE" },
  { ticker: "000333.SZ", name: "메이디그룹 (Midea)", market: "SZSE" },
  { ticker: "000858.SZ", name: "오량액 (Wuliangye)", market: "SZSE" },
  { ticker: "300760.SZ", name: "마인드레이 (Mindray)", market: "SZSE" },

  // 홍콩 (HKEX)
  { ticker: "0700.HK", name: "텐센트 (Tencent)", market: "HKEX" },
  { ticker: "9988.HK", name: "알리바바 (Alibaba)", market: "HKEX" },
  { ticker: "1810.HK", name: "샤오미 (Xiaomi)", market: "HKEX" },
  { ticker: "1211.HK", name: "비야디 홍콩 (BYD HK)", market: "HKEX" },
  { ticker: "3690.HK", name: "메이투안 (Meituan)", market: "HKEX" },
  { ticker: "9618.HK", name: "징둥닷컴 (JD.com)", market: "HKEX" },
  { ticker: "0981.HK", name: "SMIC (중신국제)", market: "HKEX" },
  { ticker: "1299.HK", name: "AIA그룹 (AIA)", market: "HKEX" },

  // 대만 (TWSE)
  { ticker: "2330.TW", name: "TSMC (대만반도체)", market: "TWSE" },
  { ticker: "2317.TW", name: "폭스콘 (홍하이정밀)", market: "TWSE" },
  { ticker: "2454.TW", name: "미디어텍 (MediaTek)", market: "TWSE" },
  { ticker: "2308.TW", name: "델타전자 (Delta Electronics)", market: "TWSE" },
  { ticker: "2382.TW", name: "콴타컴퓨터 (Quanta)", market: "TWSE" },
  { ticker: "2303.TW", name: "UMC (연화전자)", market: "TWSE" },

  // 싱가포르 (SGX)
  { ticker: "D05.SI", name: "DBS그룹 (DBS Bank)", market: "SGX" },
  { ticker: "O39.SI", name: "OCBC은행 (OCBC)", market: "SGX" },
  { ticker: "U11.SI", name: "UOB은행 (UOB)", market: "SGX" },
  { ticker: "Z74.SI", name: "싱텔 (Singtel)", market: "SGX" },
  { ticker: "C6L.SI", name: "싱가포르항공 (SIA)", market: "SGX" },

  // 베트남 (HOSE)
  { ticker: "VIC.VN", name: "빈그룹 (Vingroup)", market: "HOSE" },
  { ticker: "FPT.VN", name: "FPT코퍼레이션 (FPT)", market: "HOSE" },
  { ticker: "VCB.VN", name: "비엣콤은행 (Vietcombank)", market: "HOSE" },
  { ticker: "HPG.VN", name: "호아팟그룹 (Hoa Phat)", market: "HOSE" },
  { ticker: "VNM.VN", name: "비나밀크 (Vinamilk)", market: "HOSE" },

  // 인도네시아 (IDX)
  { ticker: "BBCA.JK", name: "센트럴아시아은행 (BCA)", market: "IDX" },
  { ticker: "BBRI.JK", name: "라키앗은행 (BRI)", market: "IDX" },
  { ticker: "BMRI.JK", name: "만디리은행 (Bank Mandiri)", market: "IDX" },
  { ticker: "TLKM.JK", name: "텔콤 인도네시아 (Telkom)", market: "IDX" },

  // 태국 (SET)
  { ticker: "PTT.BK", name: "PTT (태국석유공사)", market: "SET" },
  { ticker: "CPALL.BK", name: "CP올 (CP ALL)", market: "SET" },
  { ticker: "AOT.BK", name: "태국공항공사 (AOT)", market: "SET" },
  { ticker: "ADVANC.BK", name: "어드밴스드인포 (AIS)", market: "SET" },

  // 말레이시아 (BURSA)
  { ticker: "1155.KL", name: "메이뱅크 (Maybank)", market: "BURSA" },
  { ticker: "1295.KL", name: "퍼블릭뱅크 (Public Bank)", market: "BURSA" },
  { ticker: "5347.KL", name: "테나가나시오날 (Tenaga)", market: "BURSA" },
];

// 미국 서학개미 대표주 및 핵심 ETF (NASDAQ · NYSE · AMEX)
export const US_FEATURED_STOCKS: Stock[] = [
  // 빅테크 · 반도체
  { ticker: "AAPL", name: "애플 (Apple)", market: "NASDAQ" },
  { ticker: "NVDA", name: "엔비디아 (NVIDIA)", market: "NASDAQ" },
  { ticker: "MSFT", name: "마이크로소프트 (Microsoft)", market: "NASDAQ" },
  { ticker: "GOOGL", name: "알파벳 A (Alphabet)", market: "NASDAQ" },
  { ticker: "AMZN", name: "아마존 (Amazon)", market: "NASDAQ" },
  { ticker: "META", name: "메타 (Meta Platforms)", market: "NASDAQ" },
  { ticker: "TSLA", name: "테슬라 (Tesla)", market: "NASDAQ" },
  { ticker: "AVGO", name: "브로드컴 (Broadcom)", market: "NASDAQ" },
  { ticker: "AMD", name: "AMD (Advanced Micro Devices)", market: "NASDAQ" },
  { ticker: "INTC", name: "인텔 (Intel)", market: "NASDAQ" },
  { ticker: "MU", name: "마이크론 (Micron)", market: "NASDAQ" },
  { ticker: "QCOM", name: "퀄컴 (Qualcomm)", market: "NASDAQ" },
  { ticker: "ARM", name: "ARM 홀딩스 (Arm Holdings)", market: "NASDAQ" },
  { ticker: "TSM", name: "TSMC ADR (Taiwan Semiconductor)", market: "NYSE" },
  // 소프트웨어 · 성장주
  { ticker: "PLTR", name: "팔란티어 (Palantir)", market: "NASDAQ" },
  { ticker: "NFLX", name: "넷플릭스 (Netflix)", market: "NASDAQ" },
  { ticker: "CRM", name: "세일즈포스 (Salesforce)", market: "NYSE" },
  { ticker: "ORCL", name: "오라클 (Oracle)", market: "NYSE" },
  { ticker: "SNOW", name: "스노우플레이크 (Snowflake)", market: "NYSE" },
  // 헬스케어 · 소비재 · 금융
  { ticker: "LLY", name: "일라이릴리 (Eli Lilly)", market: "NYSE" },
  { ticker: "BRK.B", name: "버크셔 해서웨이 B (Berkshire Hathaway)", market: "NYSE" },
  { ticker: "COST", name: "코스트코 (Costco)", market: "NASDAQ" },
  { ticker: "WMT", name: "월마트 (Walmart)", market: "NYSE" },
  { ticker: "KO", name: "코카콜라 (Coca-Cola)", market: "NYSE" },
  { ticker: "SBUX", name: "스타벅스 (Starbucks)", market: "NASDAQ" },
  { ticker: "JPM", name: "JP모건 (JPMorgan Chase)", market: "NYSE" },
  { ticker: "V", name: "비자 (Visa)", market: "NYSE" },
  // 대표 미국 ETF
  { ticker: "SPY", name: "SPDR S&P 500 ETF (SPY)", market: "AMEX" },
  { ticker: "QQQ", name: "Invesco QQQ Trust (QQQ)", market: "NASDAQ" },
  { ticker: "VOO", name: "Vanguard S&P 500 ETF (VOO)", market: "AMEX" },
  { ticker: "SCHD", name: "Schwab US Dividend ETF (SCHD)", market: "AMEX" },
  { ticker: "SOXX", name: "iShares Semiconductor ETF (SOXX)", market: "NASDAQ" },
  { ticker: "TLT", name: "iShares 20+ Year Treasury ETF (TLT)", market: "NASDAQ" },
];

// 유럽 5대 거래소 대표주 (영국 LSE · 독일 XETRA · 프랑스 PAR · 네덜란드 AMS · 스위스 SIX)
export const EU_FEATURED_STOCKS: Stock[] = [
  // 영국 (LSE, .L)
  { ticker: "AZN.L", name: "아스트라제네카 (AstraZeneca)", market: "LSE" },
  { ticker: "SHEL.L", name: "쉘 (Shell)", market: "LSE" },
  { ticker: "HSBA.L", name: "HSBC 홀딩스 (HSBC)", market: "LSE" },
  { ticker: "ULVR.L", name: "유니레버 (Unilever)", market: "LSE" },
  { ticker: "RIO.L", name: "리오틴토 (Rio Tinto)", market: "LSE" },
  // 독일 (XETRA, .DE)
  { ticker: "SAP.DE", name: "SAP (에스에이피)", market: "XETRA" },
  { ticker: "SIE.DE", name: "지멘스 (Siemens)", market: "XETRA" },
  { ticker: "MBG.DE", name: "메르세데스-벤츠 (Mercedes-Benz)", market: "XETRA" },
  { ticker: "ALV.DE", name: "알리안츠 (Allianz)", market: "XETRA" },
  { ticker: "DTE.DE", name: "도이체텔레콤 (Deutsche Telekom)", market: "XETRA" },
  // 프랑스 (PAR, .PA)
  { ticker: "MC.PA", name: "LVMH (루이비통 모에헤네시)", market: "PAR" },
  { ticker: "OR.PA", name: "로레알 (L'Oréal)", market: "PAR" },
  { ticker: "AIR.PA", name: "에어버스 (Airbus)", market: "PAR" },
  { ticker: "RMS.PA", name: "에르메스 (Hermès)", market: "PAR" },
  { ticker: "TTE.PA", name: "토탈에너지스 (TotalEnergies)", market: "PAR" },
  // 네덜란드 (AMS, .AS)
  { ticker: "ASML.AS", name: "ASML 홀딩 (ASML)", market: "AMS" },
  { ticker: "ADYEN.AS", name: "아디엔 (Adyen)", market: "AMS" },
  { ticker: "INGA.AS", name: "ING 그룹 (ING)", market: "AMS" },
  // 스위스 (SIX, .SW)
  { ticker: "NESN.SW", name: "네슬레 (Nestlé)", market: "SIX" },
  { ticker: "NOVN.SW", name: "노바티스 (Novartis)", market: "SIX" },
  { ticker: "ROG.SW", name: "로슈 (Roche)", market: "SIX" },
  { ticker: "UBSG.SW", name: "UBS 그룹 (UBS)", market: "SIX" },
];

export const OVERSEAS_FEATURED_STOCKS: Stock[] = [
  ...US_FEATURED_STOCKS,
  ...EU_FEATURED_STOCKS,
  ...ASIA_FEATURED_STOCKS,
];

const FEATURED_BY_TICKER = new Map<string, Stock>(
  OVERSEAS_FEATURED_STOCKS.map((stock) => [stock.ticker.toUpperCase(), stock]),
);

export function findFeaturedOverseasStock(ticker: string): Stock | null {
  return FEATURED_BY_TICKER.get(normalizeOverseasTicker(ticker)) ?? null;
}

// ---------------------------------------------------------------------------
// 수치 정규화 및 포맷 헬퍼 (테스트에서도 직접 검증)
// ---------------------------------------------------------------------------

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function positiveOrNull(value: unknown): number | null {
  const num = finiteOrNull(value);
  return num !== null && num > 0 ? num : null;
}

/**
 * Yahoo Finance 배당수익률 정규화 (% 단위 반환).
 * 실측 결과(7203.T, 600519.SS, 300750.SZ, 0700.HK, 2330.TW):
 *  - quote.dividendYield는 이미 % 값으로 반환됨 (예: 2.96, 1.51, 0.65).
 *  - quote.trailingAnnualDividendYield / summaryDetail.dividendYield는 소수(ratio)로 반환됨 (예: 0.0296 -> 2.96%).
 */
export function normalizeDividendYieldPercent(
  quoteDividendYield: unknown,
  ratioDividendYield?: unknown,
): number | null {
  const pct = positiveOrNull(quoteDividendYield);
  if (pct !== null) {
    return Math.round(pct * 100) / 100;
  }
  const ratio = positiveOrNull(ratioDividendYield);
  if (ratio !== null) {
    const converted = ratio <= 1 ? ratio * 100 : ratio;
    return Math.round(converted * 100) / 100;
  }
  return null;
}

export function normalizeOverseasQuoteToPrice(
  quote: Record<string, unknown> | null | undefined,
  ticker: string,
): Price {
  const { currency, priceDivisor } = normalizeCurrencyAndFactor(quote?.currency, ticker);
  const rawClose = positiveOrNull(quote?.regularMarketPrice);
  const close = rawClose !== null ? roundNormalizedPrice(rawClose / priceDivisor) : null;
  const reportedChange = finiteOrNull(quote?.regularMarketChangePercent);
  const rawPrevClose = positiveOrNull(quote?.regularMarketPreviousClose);
  const prevClose = rawPrevClose !== null ? rawPrevClose / priceDivisor : null;
  const changeRate =
    reportedChange ??
    (close !== null && prevClose !== null ? ((close - prevClose) / prevClose) * 100 : null);
  // 시가총액(marketCap)은 영국 종목(.L)도 이미 GBP 총액이므로 나누지 않는다.
  const marketCap = positiveOrNull(quote?.marketCap);

  return {
    close,
    changeRate,
    marketCap,
    currency,
    source: "Yahoo",
  };
}

function formatDateParts(date: Date, timeZone: string): { ymd: string; hm: string } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return {
    ymd: `${get("year")}${get("month")}${get("day")}`,
    hm: `${get("hour")}${get("minute")}`,
  };
}

export function normalizeOverseasChartQuotes(
  quotes: Array<{
    date?: Date | string | number | null;
    close?: number | null;
    open?: number | null;
    high?: number | null;
    low?: number | null;
    volume?: number | null;
  }>,
  range: string,
  ticker: string,
  rawCurrency?: string,
): PricePoint[] {
  const timeZone = inferTimezoneFromTicker(ticker);
  const { priceDivisor } = normalizeCurrencyAndFactor(rawCurrency, ticker);
  const validRows: Array<{
    ymd: string;
    hm: string;
    close: number;
    open: number;
    high: number;
    low: number;
    volume: number;
  }> = [];

  for (const row of quotes) {
    const rawClose = positiveOrNull(row.close);
    if (rawClose === null || row.date == null) continue;
    const dt = row.date instanceof Date ? row.date : new Date(row.date);
    if (Number.isNaN(dt.getTime())) continue;
    const close = roundNormalizedPrice(rawClose / priceDivisor);
    const rawOpen = positiveOrNull(row.open);
    const rawHigh = positiveOrNull(row.high);
    const rawLow = positiveOrNull(row.low);
    const { ymd, hm } = formatDateParts(dt, timeZone);
    validRows.push({
      ymd,
      hm,
      close,
      open: rawOpen !== null ? roundNormalizedPrice(rawOpen / priceDivisor) : close,
      high: rawHigh !== null ? roundNormalizedPrice(rawHigh / priceDivisor) : close,
      low: rawLow !== null ? roundNormalizedPrice(rawLow / priceDivisor) : close,
      volume: finiteOrNull(row.volume) && (row.volume as number) >= 0 ? (row.volume as number) : 0,
    });
  }

  if (validRows.length === 0) return [];

  if (range === "1일") {
    // 가장 최근 거래일(현지 날짜 기준) 분봉만 추려서 "HHMM" 형식으로 반환 (kis.ts와 동일 계약)
    const latestYmd = validRows[validRows.length - 1].ymd;
    const byTime = new Map<string, PricePoint>();
    for (const row of validRows) {
      if (row.ymd !== latestYmd) continue;
      byTime.set(row.hm, {
        date: row.hm,
        close: row.close,
        open: row.open,
        high: row.high,
        low: row.low,
        volume: row.volume,
      });
    }
    return [...byTime.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  // 일봉: 거래일("YYYYMMDD") 기준으로 중복 제거 후 오름차순 정렬
  const byDate = new Map<string, PricePoint>();
  for (const row of validRows) {
    byDate.set(row.ymd, {
      date: row.ymd,
      close: row.close,
      open: row.open,
      high: row.high,
      low: row.low,
      volume: row.volume,
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// 외부 조회 함수 (실시간 검색 / 시세 요약 / 차트 이력 / 밸류에이션)
// ---------------------------------------------------------------------------

const US_EXCHANGE_MAP: Record<string, "NASDAQ" | "NYSE" | "AMEX"> = {
  NMS: "NASDAQ",
  NGM: "NASDAQ",
  NCM: "NASDAQ",
  NAS: "NASDAQ",
  NYQ: "NYSE",
  NYS: "NYSE",
  ASE: "AMEX",
  PCX: "AMEX",
  BTS: "AMEX",
  AMS: "AMEX",
};

// 한글 검색어(띄어쓰기/별칭 포함)를 영문 Yahoo 검색어로 확장해 한국어 검색 누락을 막는다.
const KOREAN_OVERSEAS_ALIASES: ReadonlyArray<{ ko: string[]; yahoo: string }> = [
  { ko: ["구글", "알파벳"], yahoo: "Alphabet" },
  { ko: ["페북", "페이스북", "메타"], yahoo: "Meta Platforms" },
  { ko: ["마소", "마이크로소프트"], yahoo: "Microsoft" },
  { ko: ["애플"], yahoo: "Apple" },
  { ko: ["엔비", "엔비디아"], yahoo: "NVIDIA" },
  { ko: ["아마존"], yahoo: "Amazon" },
  { ko: ["테슬", "테슬라"], yahoo: "Tesla" },
  { ko: ["넷플", "넷플릭스"], yahoo: "Netflix" },
  { ko: ["브컴", "브로드컴"], yahoo: "Broadcom" },
  { ko: ["팔란", "팔란티어"], yahoo: "Palantir" },
  { ko: ["마이크론"], yahoo: "Micron" },
  { ko: ["인텔"], yahoo: "Intel" },
  { ko: ["퀄컴"], yahoo: "Qualcomm" },
  { ko: ["에이엠디", "암드"], yahoo: "AMD" },
  { ko: ["에이알엠"], yahoo: "ARM" },
  { ko: ["아이온큐"], yahoo: "IonQ" },
  { ko: ["슈퍼마이크로"], yahoo: "Super Micro Computer" },
  { ko: ["아스믈", "에이에스엠엘"], yahoo: "ASML" },
  { ko: ["버크셔", "버크셔해서웨이"], yahoo: "Berkshire Hathaway" },
  { ko: ["스벅", "스타벅스"], yahoo: "Starbucks" },
  { ko: ["코스트", "코스트코"], yahoo: "Costco" },
  { ko: ["일라이릴리"], yahoo: "Eli Lilly" },
  { ko: ["유나이티드헬스"], yahoo: "UnitedHealth" },
  { ko: ["노보노디스크"], yahoo: "Novo Nordisk" },
  { ko: ["화이자"], yahoo: "Pfizer" },
  { ko: ["모더나"], yahoo: "Moderna" },
  { ko: ["존슨앤존슨", "존슨앤드존슨"], yahoo: "Johnson & Johnson" },
  { ko: ["나이키"], yahoo: "Nike" },
  { ko: ["디즈니", "월트디즈니"], yahoo: "Walt Disney" },
  { ko: ["월마트"], yahoo: "Walmart" },
  { ko: ["코카콜라"], yahoo: "Coca-Cola" },
  { ko: ["펩시", "펩시코"], yahoo: "PepsiCo" },
  { ko: ["맥도날드"], yahoo: "McDonald" },
  { ko: ["리얼티인컴"], yahoo: "Realty Income" },
  { ko: ["비자"], yahoo: "Visa" },
  { ko: ["마스터카드"], yahoo: "Mastercard" },
  { ko: ["골드만삭스"], yahoo: "Goldman Sachs" },
  { ko: ["제이피모건", "jp모건"], yahoo: "JPMorgan Chase" },
  { ko: ["뱅크오브아메리카"], yahoo: "Bank of America" },
  { ko: ["록히드마틴"], yahoo: "Lockheed Martin" },
  { ko: ["보잉"], yahoo: "Boeing" },
  { ko: ["캐터필러"], yahoo: "Caterpillar" },
  { ko: ["엑슨모빌"], yahoo: "Exxon Mobil" },
  { ko: ["셰브론"], yahoo: "Chevron" },
  { ko: ["어도비"], yahoo: "Adobe" },
  { ko: ["세일즈포스"], yahoo: "Salesforce" },
  { ko: ["오라클"], yahoo: "Oracle" },
  { ko: ["스노우플레이크"], yahoo: "Snowflake" },
  { ko: ["크라우드스트라이크"], yahoo: "CrowdStrike" },
  { ko: ["우버"], yahoo: "Uber" },
  { ko: ["에어비앤비"], yahoo: "Airbnb" },
  { ko: ["스포티파이"], yahoo: "Spotify" },
  { ko: ["쇼피파이"], yahoo: "Shopify" },
  { ko: ["코인베이스"], yahoo: "Coinbase" },
  { ko: ["로블록스"], yahoo: "Roblox" },
  { ko: ["쿠팡"], yahoo: "Coupang" },
  { ko: ["리비안"], yahoo: "Rivian" },
  { ko: ["도요타", "토요타"], yahoo: "Toyota Motor" },
  { ko: ["혼다"], yahoo: "Honda Motor" },
  { ko: ["소니"], yahoo: "Sony Group" },
  { ko: ["닌텐도"], yahoo: "Nintendo" },
  { ko: ["유니클로", "패스트리테일링"], yahoo: "Fast Retailing" },
  { ko: ["도쿄일렉트론"], yahoo: "Tokyo Electron" },
  { ko: ["키엔스"], yahoo: "Keyence" },
  { ko: ["미쓰비시"], yahoo: "Mitsubishi UFJ" },
  { ko: ["마오타이", "귀주모태주"], yahoo: "Kweichow Moutai" },
  { ko: ["비야디"], yahoo: "BYD" },
  { ko: ["닝더스다이"], yahoo: "CATL" },
  { ko: ["텐센트"], yahoo: "Tencent" },
  { ko: ["알리바바"], yahoo: "Alibaba" },
  { ko: ["샤오미"], yahoo: "Xiaomi" },
  { ko: ["대만반도체", "티에스엠", "티에스엠씨"], yahoo: "TSMC" },
  { ko: ["소뱅", "소프트뱅크"], yahoo: "SoftBank" },
  { ko: ["폭스콘", "홍하이"], yahoo: "Hon Hai Precision" },
  { ko: ["싱가포르항공"], yahoo: "Singapore Airlines" },
  { ko: ["싱텔"], yahoo: "Singtel" },
  { ko: ["비나밀크"], yahoo: "Vinamilk" },
  { ko: ["빈그룹"], yahoo: "Vingroup" },
  { ko: ["태국석유"], yahoo: "PTT" },
  { ko: ["메이뱅크"], yahoo: "Maybank" },
  { ko: ["아스트라제네카"], yahoo: "AstraZeneca" },
  { ko: ["쉘", "로열더치쉘"], yahoo: "Shell" },
  { ko: ["유니레버"], yahoo: "Unilever" },
  { ko: ["에스에이피", "sap"], yahoo: "SAP" },
  { ko: ["지멘스"], yahoo: "Siemens" },
  { ko: ["벤츠", "메르세데스", "메르세데스벤츠"], yahoo: "Mercedes-Benz" },
  { ko: ["알리안츠"], yahoo: "Allianz" },
  { ko: ["루이비통", "루이뷔통", "lvmh"], yahoo: "LVMH" },
  { ko: ["로레알"], yahoo: "L'Oreal" },
  { ko: ["에어버스"], yahoo: "Airbus" },
  { ko: ["에르메스"], yahoo: "Hermes" },
  { ko: ["아디엔"], yahoo: "Adyen" },
  { ko: ["네슬레"], yahoo: "Nestle" },
  { ko: ["노바티스"], yahoo: "Novartis" },
  { ko: ["로슈"], yahoo: "Roche" },
];

function compactText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, "");
}

function hasHangul(value: string): boolean {
  return /[가-힣]/.test(value);
}

export function resolveKoreanOverseasAliasQueries(query: string): string[] {
  const compact = compactText(query);
  if (compact.length < 2) return [];
  const matches: string[] = [];
  for (const entry of KOREAN_OVERSEAS_ALIASES) {
    if (entry.ko.some((term) => compact.includes(term) || term.includes(compact))) {
      matches.push(entry.yahoo);
    }
  }
  return [...new Set(matches)].slice(0, 2);
}

/**
 * 한국어 별칭 + 네이버 해외 자동완성 + Yahoo Finance 실시간 검색 + 큐레이션 대표주를 결합한다.
 * 미국(NASDAQ/NYSE/AMEX) 및 아시아(일본·중국·홍콩·대만·동남아 5개국) EQUITY/ETF 종목을 반환한다.
 */
export async function searchOverseasStocks(query: string): Promise<Stock[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const lower = trimmed.toLowerCase();
  const compactQuery = compactText(trimmed);
  const aliasQueries = resolveKoreanOverseasAliasQueries(trimmed);

  const localMatches = OVERSEAS_FEATURED_STOCKS.filter((s) => {
    const compactName = compactText(s.name);
    const compactTicker = compactText(s.ticker);
    if (compactName.includes(compactQuery) || compactTicker.includes(compactQuery)) {
      return true;
    }
    return aliasQueries.some((en) => s.name.toLowerCase().includes(en.toLowerCase()));
  });

  return cached(`overseas-search:${lower}`, SEARCH_CACHE_TTL_MS, async () => {
    const merged = new Map<string, Stock>();
    for (const item of localMatches) {
      merged.set(item.ticker, item);
    }

    const yahooQuery = aliasQueries[0] ?? (!hasHangul(trimmed) ? trimmed : null);

    const [naverResult, yahooResult] = await Promise.allSettled([
      import("./naver-stock").then(({ searchOverseasStocksNaver }) => searchOverseasStocksNaver(trimmed)),
      yahooQuery
        ? withTimeout(
            yahooFinance.search(yahooQuery, { quotesCount: 15, newsCount: 0 }),
            `해외 종목 검색(${yahooQuery})`,
          )
        : Promise.resolve(null),
    ]);

    if (naverResult.status === "fulfilled") {
      for (const stock of naverResult.value) {
        if (!merged.has(stock.ticker)) {
          merged.set(stock.ticker, stock);
        }
      }
    }

    if (yahooResult.status === "fulfilled" && yahooResult.value) {
      const quotes = Array.isArray(yahooResult.value?.quotes) ? yahooResult.value.quotes : [];
      for (const raw of quotes) {
        const q = raw as {
          symbol?: string;
          quoteType?: string;
          exchange?: string;
          shortname?: string;
          longname?: string;
        };
        if (!q.symbol || (q.quoteType !== "EQUITY" && q.quoteType !== "ETF")) continue;
        const ticker = fromYahooTicker(q.symbol);
        if (!isOverseasTicker(ticker)) continue;
        if (merged.has(ticker)) continue;

        let market: Market | null = null;
        if (isUsTicker(ticker)) {
          const exch = (q.exchange ?? "").toUpperCase();
          market = US_EXCHANGE_MAP[exch] ?? null;
          if (!market) continue; // 미국 정규 거래소 외 OTC/기타 제외
        } else {
          const exch = (q.exchange ?? "").toUpperCase();
          const isEuExch = exch === "LSE" || exch === "GER" || exch === "PAR" || exch === "AMS" || exch === "EBS";
          if (q.quoteType !== "EQUITY" && !(isEuExch && q.quoteType === "ETF")) continue;
          market = inferMarketFromTicker(ticker);
        }
        if (!market) continue;
        const name = (q.shortname || q.longname || ticker).trim();
        merged.set(ticker, { ticker, name, market });
      }
    } else if (yahooResult.status === "rejected") {
      console.warn(
        `[overseas-stocks] 검색 실패(${yahooQuery ?? trimmed}):`,
        yahooResult.reason instanceof Error ? yahooResult.reason.message : yahooResult.reason,
      );
    }

    return [...merged.values()];
  });
}

/** 해외 주식 현재가·등락률·시가총액·통화 조회 (지원 5개국 KIS HHDFS76200200 1순위 → Yahoo 폴백) */
export async function fetchOverseasPriceSummary(ticker: string): Promise<Price> {
  const normalized = normalizeOverseasTicker(ticker);
  return cached(`overseas-quote:${normalized}`, QUOTE_CACHE_TTL_MS, async () => {
    try {
      const { fetchOverseasStockPriceKis } = await import("./kis");
      const featuredMarket = FEATURED_BY_TICKER.get(normalized)?.market ?? null;
      const kisPrice = await withTimeout(
        fetchOverseasStockPriceKis(normalized, featuredMarket),
        `${normalized} KIS 시세`,
      );
      if (kisPrice && kisPrice.close !== null && kisPrice.close > 0) {
        return kisPrice;
      }
    } catch {
      // KIS 미설정/미지원 권역/오류 시 Yahoo Finance로 무중단 폴백
    }

    const yahooSymbol = toYahooTicker(normalized);
    const quote = (await withTimeout(yahooFinance.quote(yahooSymbol), `${normalized} 시세`)) as Record<string, unknown>;
    return normalizeOverseasQuoteToPrice(quote, normalized);
  });
}

const CHART_RANGE_CONFIG: Record<string, { days: number; interval: "5m" | "1d" }> = {
  "1일": { days: 5, interval: "5m" },
  "1주": { days: 10, interval: "1d" },
  "1개월": { days: 35, interval: "1d" },
  "1년": { days: 365, interval: "1d" },
};

/** 해외 주식 차트 가격 이력 조회 (PricePoint[] 형식) */
export async function fetchOverseasPriceHistory(ticker: string, range: string): Promise<PricePoint[]> {
  const config = CHART_RANGE_CONFIG[range];
  if (!config) return [];

  const normalized = normalizeOverseasTicker(ticker);
  const yahooSymbol = toYahooTicker(normalized);
  return cached(`overseas-history:${normalized}:${range}`, HISTORY_CACHE_TTL_MS, async () => {
    if (range !== "1일") {
      try {
        const { fetchOverseasDailyChartKis } = await import("./kis");
        const featuredMarket = FEATURED_BY_TICKER.get(normalized)?.market ?? null;
        const kisPoints = await withTimeout(
          fetchOverseasDailyChartKis(normalized, range, featuredMarket),
          `${normalized} KIS 차트(${range})`,
        );
        if (kisPoints && kisPoints.length > 0) {
          return kisPoints;
        }
      } catch {
        // KIS 미설정/미지원 권역/오류 시 Yahoo chart 폴백
      }
    }

    const period2 = new Date();
    const period1 = new Date(period2.getTime() - config.days * 24 * 60 * 60 * 1000);
    const chart = await withTimeout(
      yahooFinance.chart(yahooSymbol, { period1, period2, interval: config.interval }),
      `${normalized} 차트(${range})`,
    );
    const quotes = Array.isArray(chart?.quotes) ? chart.quotes : [];
    const metaCurrency = typeof chart?.meta?.currency === "string" ? chart.meta.currency : undefined;
    return normalizeOverseasChartQuotes(quotes, range, normalized, metaCurrency);
  });
}

/** 해외 주식 밸류에이션 지표 조회 (Valuation 인터페이스 100% 호환, KIS 우선 보완 + Yahoo 결합) */
export async function fetchOverseasValuation(ticker: string): Promise<Valuation> {
  const normalized = normalizeOverseasTicker(ticker);
  const yahooSymbol = toYahooTicker(normalized);
  return cached(`overseas-valuation:${normalized}`, VALUATION_CACHE_TTL_MS, async () => {
    const featuredMarket = FEATURED_BY_TICKER.get(normalized)?.market ?? null;
    const [kisValSettled, quoteSettled] = await Promise.allSettled([
      import("./kis").then(({ fetchOverseasValuationKis }) =>
        withTimeout(fetchOverseasValuationKis(normalized, featuredMarket), `${normalized} KIS 밸류에이션`),
      ),
      withTimeout(yahooFinance.quote(yahooSymbol), `${normalized} 밸류에이션`),
    ]);
    const kisVal = kisValSettled.status === "fulfilled" ? kisValSettled.value : null;
    const quote = quoteSettled.status === "fulfilled" ? quoteSettled.value : null;

    // Yahoo Finance의 영국(.L) 종목도 epsTrailingTwelveMonths/bookValue/marketCap은 이미 파운드(GBP) 기준이다.
    let per = kisVal?.per ?? positiveOrNull(quote?.trailingPE) ?? positiveOrNull(quote?.forwardPE);
    let pbr = kisVal?.pbr ?? positiveOrNull(quote?.priceToBook);
    const eps = kisVal?.eps ?? finiteOrNull(quote?.epsTrailingTwelveMonths);
    const bps = kisVal?.bps ?? positiveOrNull(quote?.bookValue);
    let marketCap = kisVal?.marketCap ?? positiveOrNull(quote?.marketCap);
    let dividendYield = normalizeDividendYieldPercent(
      quote?.dividendYield,
      quote?.trailingAnnualDividendYield,
    );

    // quote에서 핵심 지표가 비어 있을 때만 quoteSummary로 보조 보완
    if (per === null || pbr === null || dividendYield === null) {
      try {
        const summary = await withTimeout(
          yahooFinance.quoteSummary(yahooSymbol, { modules: ["summaryDetail", "defaultKeyStatistics"] }),
          `${normalized} 상세 밸류에이션`,
        );
        const detail = summary?.summaryDetail;
        const stats = summary?.defaultKeyStatistics;
        if (per === null) {
          per = positiveOrNull(detail?.trailingPE) ?? positiveOrNull(detail?.forwardPE) ?? positiveOrNull(stats?.forwardPE);
        }
        if (pbr === null) {
          pbr = positiveOrNull(stats?.priceToBook);
        }
        if (marketCap === null) {
          marketCap = positiveOrNull(detail?.marketCap);
        }
        if (dividendYield === null) {
          dividendYield = normalizeDividendYieldPercent(
            null,
            detail?.dividendYield ?? detail?.trailingAnnualDividendYield,
          );
        }
      } catch {
        // 보조 조회 실패는 무시하고 quote 결과만 반환
      }
    }

    return {
      per,
      pbr,
      eps,
      bps,
      marketCap,
      dividendYield,
    };
  });
}
