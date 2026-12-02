import type { PricePoint } from "./krx";
import type { Currency, Market, Price, Valuation } from "./types";

export interface CompareStockEntry {
  ticker: string;
  name: string;
  market: Market;
  currency: Currency;
  price: Price;
  valuation: Valuation | null;
  return1m: number | null;
  return1y: number | null;
  consensus: {
    averageTargetPrice: number | null;
    upsidePercent: number | null;
    analystCount: number | null;
  };
  error: string | null;
}

export interface CompareResponse {
  tickers: string[];
  items: CompareStockEntry[];
}

/**
 * PricePoint 시계열에서 첫 종가 대비 마지막 종가 수익률(%)을 소수점 둘째 자리까지 계산한다.
 */
export function calcReturnPercentFromPoints(points: PricePoint[]): number | null {
  if (!Array.isArray(points) || points.length < 2) return null;
  const first = points[0]?.close;
  const last = points[points.length - 1]?.close;
  if (typeof first !== "number" || typeof last !== "number" || !Number.isFinite(first) || !Number.isFinite(last) || first <= 0) {
    return null;
  }
  return Math.round(((last - first) / first) * 10000) / 100;
}

const COMPARE_CACHE_TTL_MS = 3 * 60 * 1000; // 3분 캐시
const ITEM_TIMEOUT_MS = 6_000;
const compareCache = new Map<string, { data: CompareStockEntry; expiresAt: number }>();

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ITEM_TIMEOUT_MS);
  });
  return Promise.race([promise.catch(() => fallback), timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function fetchSingleCompareEntry(rawTicker: string): Promise<CompareStockEntry> {
  const ticker = rawTicker.trim().toUpperCase();
  const now = Date.now();
  const hit = compareCache.get(ticker);
  if (hit && hit.expiresAt > now) {
    return hit.data;
  }

  const [
    { fetchOverseasPriceSummary, fetchOverseasPriceHistory, fetchOverseasValuation, findFeaturedOverseasStock, inferCurrencyFromTicker, inferMarketFromTicker, isOverseasTicker, toYahooTicker },
    { getPriceForTicker, fetchPriceHistory },
    { fetchKisPriceHistory, fetchValuation },
    { fetchNaverStockPrice, searchDomesticStocksNaver },
    { scrapeAnalystReports },
  ] = await Promise.all([
    import("./overseas-stocks"),
    import("./krx"),
    import("./kis"),
    import("./naver-stock"),
    import("./consensus-scraper"),
  ]);

  const overseas = isOverseasTicker(ticker);
  const currency: Currency = overseas ? inferCurrencyFromTicker(ticker) : "KRW";
  const market: Market = (overseas ? inferMarketFromTicker(ticker) : null) ?? "KOSPI";

  if (overseas) {
    const featured = findFeaturedOverseasStock(ticker);
    const yahooSym = toYahooTicker(ticker);
    const YahooFinance = (await import("yahoo-finance2")).default;
    const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

    const [priceRes, valRes, hist1mRes, hist1yRes, qsRes] = await Promise.allSettled([
      withTimeout(fetchOverseasPriceSummary(ticker), { close: null, changeRate: null, marketCap: null, currency }),
      withTimeout(fetchOverseasValuation(ticker), null),
      withTimeout(fetchOverseasPriceHistory(ticker, "1개월"), []),
      withTimeout(fetchOverseasPriceHistory(ticker, "1년"), []),
      withTimeout(yf.quoteSummary(yahooSym, { modules: ["financialData", "price"] }), null),
    ]);

    const price =
      priceRes.status === "fulfilled"
        ? priceRes.value
        : { close: null, changeRate: null, marketCap: null, currency };
    const valuation = valRes.status === "fulfilled" ? valRes.value : null;
    const return1m = hist1mRes.status === "fulfilled" ? calcReturnPercentFromPoints(hist1mRes.value) : null;
    const return1y = hist1yRes.status === "fulfilled" ? calcReturnPercentFromPoints(hist1yRes.value) : null;
    const qs = qsRes.status === "fulfilled" ? qsRes.value : null;

    const fd = qs?.financialData as { targetMeanPrice?: unknown; numberOfAnalystOpinions?: unknown } | undefined;
    const avgTarget =
      typeof fd?.targetMeanPrice === "number" && Number.isFinite(fd.targetMeanPrice) && fd.targetMeanPrice > 0
        ? Math.round(fd.targetMeanPrice * 100) / 100
        : null;
    const analystCount =
      typeof fd?.numberOfAnalystOpinions === "number" && Number.isFinite(fd.numberOfAnalystOpinions)
        ? Math.round(fd.numberOfAnalystOpinions)
        : null;
    const upsidePercent =
      avgTarget !== null && price.close !== null && price.close > 0
        ? Math.round(((avgTarget - price.close) / price.close) * 1000) / 10
        : null;

    const qsName =
      typeof qs?.price?.shortName === "string" && qs.price.shortName.trim() ? qs.price.shortName.trim() : null;
    const entry: CompareStockEntry = {
      ticker,
      name: featured?.name ?? qsName ?? ticker,
      market: featured?.market ?? market,
      currency: price.currency ?? currency,
      price,
      valuation,
      return1m,
      return1y,
      consensus: {
        averageTargetPrice: avgTarget,
        upsidePercent,
        analystCount,
      },
      error: price.close === null && valuation === null ? "종목 시세를 불러오지 못했습니다." : null,
    };
    compareCache.set(ticker, { data: entry, expiresAt: Date.now() + COMPARE_CACHE_TTL_MS });
    return entry;
  }

  // 국내 상장 종목
  const [acRes, naverPriceRes, krxPriceRes, valRes, hist1mRes, hist1yRes, reportsRes] = await Promise.allSettled([
    withTimeout(searchDomesticStocksNaver(ticker), []),
    withTimeout(fetchNaverStockPrice(ticker), null),
    withTimeout(getPriceForTicker(ticker), null),
    withTimeout(fetchValuation(ticker), null),
    withTimeout(
      fetchKisPriceHistory(ticker, "1개월").catch(() => fetchPriceHistory(ticker, 35)),
      [],
    ),
    withTimeout(
      fetchKisPriceHistory(ticker, "1년").catch(() => fetchPriceHistory(ticker, 380)),
      [],
    ),
    withTimeout(scrapeAnalystReports(ticker, 5), []),
  ]);

  const matchedAc = acRes.status === "fulfilled" ? acRes.value.find((s) => s.ticker === ticker) : undefined;
  const naverPrice = naverPriceRes.status === "fulfilled" ? naverPriceRes.value : null;
  const krxPrice = krxPriceRes.status === "fulfilled" ? krxPriceRes.value : null;
  const resolvedName = naverPrice?.name ?? matchedAc?.name ?? ticker;
  const resolvedMarket: Market =
    matchedAc?.market ??
    (naverPrice?.market === "KOSDAQ" ? "KOSDAQ" : naverPrice?.market === "KONEX" ? "KONEX" : "KOSPI");
  const price: Price = {
    close: naverPrice?.price ?? krxPrice?.close ?? null,
    changeRate: naverPrice?.changeRate ?? krxPrice?.changeRate ?? null,
    marketCap: krxPrice?.marketCap ?? (valRes.status === "fulfilled" ? valRes.value?.marketCap ?? null : null),
    currency: "KRW",
  };
  const valuation = valRes.status === "fulfilled" ? valRes.value : null;
  const return1m = hist1mRes.status === "fulfilled" ? calcReturnPercentFromPoints(hist1mRes.value) : null;
  const return1y = hist1yRes.status === "fulfilled" ? calcReturnPercentFromPoints(hist1yRes.value) : null;
  const reports = reportsRes.status === "fulfilled" ? reportsRes.value : [];

  const targets = reports
    .map((r) => r.targetPrice)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  const avgTarget =
    targets.length > 0 ? Math.round(targets.reduce((sum, v) => sum + v, 0) / targets.length) : null;
  const upsidePercent =
    avgTarget !== null && price.close !== null && price.close > 0
      ? Math.round(((avgTarget - price.close) / price.close) * 1000) / 10
      : null;

  const entry: CompareStockEntry = {
    ticker,
    name: resolvedName,
    market: resolvedMarket,
    currency: "KRW",
    price,
    valuation,
    return1m,
    return1y,
    consensus: {
      averageTargetPrice: avgTarget,
      upsidePercent,
      analystCount: reports.length > 0 ? reports.length : null,
    },
    error: price.close === null && valuation === null ? "종목 시세를 불러오지 못했습니다." : null,
  };
  compareCache.set(ticker, { data: entry, expiresAt: Date.now() + COMPARE_CACHE_TTL_MS });
  return entry;
}

/**
 * 최대 3개 티커(국내·해외 혼합 가능)의 시세·밸류에이션·기간수익률·컨센서스를 병렬 비교 집계한다.
 */
export async function fetchCompareStocks(rawTickers: string[]): Promise<CompareResponse> {
  const tickers = [...new Set(rawTickers.map((t) => t.trim().toUpperCase()).filter(Boolean))].slice(0, 3);
  if (tickers.length === 0) {
    return { tickers: [], items: [] };
  }

  const settled = await Promise.allSettled(tickers.map(fetchSingleCompareEntry));
  const items = settled.map((res, idx) => {
    if (res.status === "fulfilled") return res.value;
    const t = tickers[idx];
    console.warn(`[compare] ${t} 조회 실패:`, res.reason);
    return {
      ticker: t,
      name: t,
      market: "KOSPI" as Market,
      currency: "KRW" as Currency,
      price: { close: null, changeRate: null, marketCap: null, currency: "KRW" as Currency },
      valuation: null,
      return1m: null,
      return1y: null,
      consensus: { averageTargetPrice: null, upsidePercent: null, analystCount: null },
      error: "비교 데이터를 불러오지 못했습니다.",
    };
  });

  return { tickers, items };
}
