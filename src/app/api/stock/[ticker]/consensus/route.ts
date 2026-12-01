import { NextResponse } from "next/server";
import YahooFinance from "yahoo-finance2";
import { scrapeAnalystReports } from "@/lib/consensus-scraper";
import { analyzeConsensus, analyzeOverseasConsensus } from "@/lib/consensus-analyzer";
import { fetchCurrentPrice } from "@/lib/kis";
import {
  AnalystReport,
  OverseasConsensusSummary,
  OverseasEarningsRevision,
  RecommendationTrendCounts,
  StockConsensus,
} from "@/lib/consensus-types";
import { fetchCnAnnouncements } from "@/lib/cn-disclosures";
import { fetchEastmoneyReports } from "@/lib/eastmoney-reports";
import { fetchTdnetDisclosures } from "@/lib/tdnet-disclosures";
import { fetchTwseDividend } from "@/lib/twse-dividend";
import { fetchTwseMonthlyRevenue } from "@/lib/twse-monthly-revenue";
import { fetchVndirectReports } from "@/lib/vndirect-reports";
import { inferCurrencyFromTicker, isOverseasTicker, normalizeOverseasTicker } from "@/lib/overseas-stocks";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
const OVERSEAS_CONSENSUS_TIMEOUT_MS = 6_000;

function finitePositive(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function nonNegInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : 0;
}

function extractEarningsRevision(summaryRes: Record<string, unknown> | null | undefined): OverseasEarningsRevision | null {
  const earningsTrend = summaryRes?.earningsTrend as { trend?: Array<Record<string, unknown>> } | undefined;
  const currentQ = earningsTrend?.trend?.find((item) => item?.period === "0q") ?? earningsTrend?.trend?.[0];
  if (!currentQ) return null;

  const revisions = currentQ.epsRevisions as Record<string, unknown> | undefined;
  const upLast30days = nonNegInt(revisions?.upLast30days);
  const downLast30days = nonNegInt(revisions?.downLast30days);
  const growthRaw = currentQ.growth;
  const earningsGrowthPercent =
    typeof growthRaw === "number" && Number.isFinite(growthRaw) ? Math.round(growthRaw * 1000) / 10 : null;

  if (upLast30days === 0 && downLast30days === 0 && earningsGrowthPercent === null) {
    return null;
  }

  return {
    period: typeof currentQ.period === "string" ? currentQ.period : "0q",
    earningsGrowthPercent,
    upLast30days,
    downLast30days,
  };
}

async function fetchYahooOverseasSummary(normalized: string): Promise<Record<string, unknown> | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Yahoo quoteSummary 시간 초과(${normalized})`)), OVERSEAS_CONSENSUS_TIMEOUT_MS);
  });

  try {
    const res = await Promise.race([
      yahooFinance.quoteSummary(normalized, { modules: ["financialData", "recommendationTrend", "earningsTrend"] }),
      timeout,
    ]);
    return (res ?? null) as Record<string, unknown> | null;
  } catch (err) {
    // 일부 종목에서 earningsTrend 모듈이 거부되는 경우 기본 모듈만으로 1회 재시도
    try {
      const fallbackRes = await yahooFinance.quoteSummary(normalized, {
        modules: ["financialData", "recommendationTrend"],
      });
      return (fallbackRes ?? null) as Record<string, unknown> | null;
    } catch {
      console.warn(`[Consensus API] Yahoo quoteSummary 실패(${normalized}):`, err);
      return null;
    }
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchOverseasConsensus(ticker: string): Promise<StockConsensus> {
  const normalized = normalizeOverseasTicker(ticker);
  // 거래소 거래 통화 기준(예: 0700.HK는 재무보고 통화가 CNY이지만 주가·목표가는 HKD)
  const currency = inferCurrencyFromTicker(normalized);

  // Yahoo 글로벌 컨센서스 + 중국 리포트/공시 + 베트남 리포트(VNDIRECT) + 대만 월매출/배당 + 일본 적시공시(TDnet) 병렬 수집
  const [summaryRes, cnReports, vnReports, cnAnnouncements, twseMonthlyRevenue, twseDividend, tdnetDisclosures] =
    await Promise.all([
      fetchYahooOverseasSummary(normalized),
      fetchEastmoneyReports(normalized, 5).catch((): AnalystReport[] => []),
      fetchVndirectReports(normalized, 5).catch((): AnalystReport[] => []),
      fetchCnAnnouncements(normalized, 5).catch(() => []),
      fetchTwseMonthlyRevenue(normalized).catch(() => null),
      fetchTwseDividend(normalized).catch(() => null),
      fetchTdnetDisclosures(normalized, 5).catch(() => []),
    ]);
  const localReports = cnReports.length > 0 ? cnReports : vnReports;

  const fd = summaryRes?.financialData as Record<string, unknown> | undefined;
  const recTrend = summaryRes?.recommendationTrend as { trend?: Array<Record<string, unknown>> } | undefined;
  const latestTrend = recTrend?.trend?.[0];
  const trend: RecommendationTrendCounts | null = latestTrend
    ? {
        strongBuy: nonNegInt(latestTrend.strongBuy),
        buy: nonNegInt(latestTrend.buy),
        hold: nonNegInt(latestTrend.hold),
        sell: nonNegInt(latestTrend.sell),
        strongSell: nonNegInt(latestTrend.strongSell),
      }
    : null;
  const trendTotal = trend ? trend.strongBuy + trend.buy + trend.hold + trend.sell + trend.strongSell : 0;
  const earningsRevision = extractEarningsRevision(summaryRes);

  const overseasSummary: OverseasConsensusSummary = {
    currency,
    currentPrice: finitePositive(fd?.currentPrice),
    averageTargetPrice: finitePositive(fd?.targetMeanPrice),
    highTargetPrice: finitePositive(fd?.targetHighPrice),
    lowTargetPrice: finitePositive(fd?.targetLowPrice),
    analystCount: finitePositive(fd?.numberOfAnalystOpinions) ?? (trendTotal > 0 ? trendTotal : null),
    recommendationKey: typeof fd?.recommendationKey === "string" && fd.recommendationKey !== "none" ? fd.recommendationKey : null,
    recommendationTrend: trendTotal > 0 ? trend : null,
    earningsRevision,
  };

  const hasData =
    overseasSummary.averageTargetPrice !== null ||
    overseasSummary.analystCount !== null ||
    overseasSummary.recommendationTrend !== null ||
    earningsRevision !== null;

  const aiAnalysis = hasData ? await analyzeOverseasConsensus(normalized, overseasSummary) : null;

  return {
    ticker: normalized,
    reports: localReports,
    aiAnalysis,
    isOverseas: true,
    overseasSummary: hasData ? overseasSummary : null,
    twseMonthlyRevenue,
    twseDividend,
    tdnetDisclosures,
    cnAnnouncements,
  };
}

// 30분 동안 Vercel Edge Cache (ISR 방식) 적용
export const revalidate = 1800;

// Note: In-memory caching and rate limiting doesn't share across serverless instances.
const cache = new Map<string, { data: StockConsensus; expiry: number }>();
const inFlightPromises = new Map<string, Promise<StockConsensus>>();

export async function GET(request: Request, context: { params: Promise<{ ticker: string }> }) {
  try {
    const ip = clientIp(request);
    const { ok, retryAfterMs } = rateLimit(`consensus:${ip}`, 10, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const params = await context.params;
    const ticker = params.ticker;

    // 해외 상장 종목(.T/.SS/.SZ/.HK/.TW/.TWO)은 Yahoo Finance quoteSummary 기반 글로벌 컨센서스를 제공한다.
    if (isOverseasTicker(ticker)) {
      const normalized = normalizeOverseasTicker(ticker);
      const cacheKey = `consensus:overseas:${normalized}:v5`;
      const now = Date.now();
      const cached = cache.get(cacheKey);
      if (cached && cached.expiry > now) {
        return NextResponse.json(cached.data);
      }

      if (inFlightPromises.has(cacheKey)) {
        try {
          const data = await inFlightPromises.get(cacheKey);
          return NextResponse.json(data);
        } catch {
          // Fallthrough on error to retry
        }
      }

      const fetchPromise = (async () => {
        try {
          const data = await fetchOverseasConsensus(normalized);
          cache.set(cacheKey, { data, expiry: Date.now() + 30 * 60 * 1000 });
          return data;
        } finally {
          inFlightPromises.delete(cacheKey);
        }
      })();

      inFlightPromises.set(cacheKey, fetchPromise);
      try {
        const data = await fetchPromise;
        return NextResponse.json(data);
      } catch (overseasErr) {
        console.warn(`[Consensus API Overseas Fallback] ${normalized}:`, overseasErr);
        const fallback: StockConsensus = {
          ticker: normalized,
          reports: [],
          aiAnalysis: null,
          isOverseas: true,
          overseasSummary: null,
        };
        return NextResponse.json(fallback);
      }
    }

    // Ticker validation: 1-10자리 영숫자 (한국 거래소 종목코드 '005930' 등)
    if (!/^[a-zA-Z0-9]{1,10}$/.test(ticker)) {
      return NextResponse.json({ error: "올바르지 않은 종목 코드예요." }, { status: 400 });
    }
    
    // 2. 종목의 현재가 조회 (목표가 대비 상승 여력 계산을 위함)
    const currentPriceData = await fetchCurrentPrice(ticker);
    const currentPrice = currentPriceData ? Number(currentPriceData.price) : 0;
    
    const roundedPrice = Math.round(currentPrice / 100) * 100;
    const PROMPT_VERSION = "consensus-v1-20260929";
    const cacheKey = `consensus:${ticker}:${roundedPrice}:${PROMPT_VERSION}`;
    const now = Date.now();
    
    const cached = cache.get(cacheKey);
    if (cached && cached.expiry > now) {
      return NextResponse.json(cached.data);
    }

    if (inFlightPromises.has(cacheKey)) {
      try {
        const data = await inFlightPromises.get(cacheKey);
        return NextResponse.json(data);
      } catch {
        // Fallthrough on error to retry
      }
    }
    
    const fetchPromise = (async () => {
      try {
        // 1. 증권사 리포트 목록 수집 (네이버 V2 API)
        const reports = await scrapeAnalystReports(ticker, 5); // 최근 5건
        
        // 3. AI 분석 엔진 호출 (요약 및 팩트 추출)
        const aiAnalysis = await analyzeConsensus(ticker, reports, currentPrice);
        
        // 4. 응답 객체 구성
        const data: StockConsensus = {
          ticker,
          reports,
          aiAnalysis,
        };
        
        cache.set(cacheKey, { data, expiry: Date.now() + 30 * 60 * 1000 }); // 30 min TTL
        return data;
      } finally {
        inFlightPromises.delete(cacheKey);
      }
    })();
    
    inFlightPromises.set(cacheKey, fetchPromise);
    const data = await fetchPromise;
    
    return NextResponse.json(data);
  } catch (error) {
    console.error(`[Consensus API Error]`, error);
    return NextResponse.json({ error: "컨센서스 정보를 불러오지 못했습니다." }, { status: 500 });
  }
}
