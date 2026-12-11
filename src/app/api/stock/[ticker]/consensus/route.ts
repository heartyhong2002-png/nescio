import { after, NextResponse } from "next/server";
import YahooFinance from "yahoo-finance2";
import { readSharedCache, writeSharedCache } from "@/lib/ai-shared-cache";
import { scrapeAnalystReports } from "@/lib/consensus-scraper";
import {
  analyzeConsensus,
  analyzeOverseasConsensus,
} from "@/lib/consensus-analyzer";
import type { Currency, Persona } from "@/lib/types";

function parsePersonaParam(raw: string | null): Persona {
  if (raw === "beginner" || raw === "expert" || raw === "general") return raw;
  return "general";
}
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
import { getNewsFromGoogleNews } from "@/lib/news-sources";
import {
  extractEnglishSearchName,
  inferEuropeanCurrencyFromTicker,
  isEuropeanTicker,
  normalizeUkPencePrices,
  shouldScaleUkPenceToGbp,
} from "@/lib/overseas-news-helpers";
import { inferCurrencyFromTicker, isOverseasTicker, isUsTicker, normalizeOverseasTicker, toYahooTicker } from "@/lib/overseas-stocks";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isValidTicker } from "@/lib/security";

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

function formatEpochDateYmd(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  if (typeof raw === "string" && raw.trim()) {
    const dt = new Date(raw);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  return "";
}

function buildIbActionTitle(action: string, toGrade: string, priceTargetAction: string): string {
  const gradePart = toGrade ? ` (${toGrade})` : "";
  if (action === "up") return `투자의견 상향${gradePart}`;
  if (action === "down") return `투자의견 하향${gradePart}`;
  if (action === "init") return `커버리지 개시${gradePart}`;
  if (action === "reit") return `투자의견 재확인${gradePart}`;
  if (priceTargetAction === "Raises") return `목표가 상향 · 의견 유지${gradePart}`;
  if (priceTargetAction === "Lowers") return `목표가 하향 · 의견 유지${gradePart}`;
  return `투자의견 유지${gradePart}`;
}

export function extractUsIbReports(summaryRes: Record<string, unknown> | null | undefined, limit = 6): AnalystReport[] {
  const historyContainer = summaryRes?.upgradeDowngradeHistory as { history?: Array<Record<string, unknown>> } | undefined;
  const rows = Array.isArray(historyContainer?.history) ? historyContainer.history : [];
  const reports: AnalystReport[] = [];

  for (let idx = 0; idx < rows.length && reports.length < limit; idx++) {
    const row = rows[idx];
    const firm = typeof row?.firm === "string" ? row.firm.trim() : "";
    if (!firm) continue;
    const writeDate = formatEpochDateYmd(row.epochGradeDate);
    const toGrade = typeof row?.toGrade === "string" ? row.toGrade.trim() : "";
    const fromGrade = typeof row?.fromGrade === "string" ? row.fromGrade.trim() : "";
    const action = typeof row?.action === "string" ? row.action.trim().toLowerCase() : "";
    const priceTargetAction = typeof row?.priceTargetAction === "string" ? row.priceTargetAction.trim() : "";
    const targetPrice = finitePositive(row?.currentPriceTarget);
    const prevTargetPrice = finitePositive(row?.priorPriceTarget);

    const contentParts: string[] = [];
    if (fromGrade && toGrade && fromGrade !== toGrade) {
      contentParts.push(`${fromGrade} → ${toGrade}`);
    } else if (toGrade) {
      contentParts.push(toGrade);
    }
    if (prevTargetPrice && targetPrice && prevTargetPrice !== targetPrice) {
      contentParts.push(`목표가 $${prevTargetPrice} → $${targetPrice}`);
    } else if (targetPrice) {
      contentParts.push(`목표가 $${targetPrice}`);
    }

    reports.push({
      nid: `us-ib-${firm}-${writeDate || idx}-${idx}`,
      title: buildIbActionTitle(action, toGrade, priceTargetAction),
      content: contentParts.join(" · "),
      brokerName: firm,
      targetPrice,
      prevTargetPrice,
      opinion: toGrade || "의견 유지",
      writeDate: writeDate || "최근",
      attachUrl: null,
    });
  }
  return reports;
}

async function fetchYahooOverseasQuote(
  normalized: string,
): Promise<{ currency?: string; regularMarketPrice?: number } | null> {
  const yahooTicker = toYahooTicker(normalized);
  try {
    const res = (await Promise.race([
      yahooFinance.quote(yahooTicker),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), OVERSEAS_CONSENSUS_TIMEOUT_MS)),
    ])) as { currency?: string; regularMarketPrice?: number } | null;
    return res ?? null;
  } catch {
    return null;
  }
}

async function fetchYahooOverseasSummary(normalized: string): Promise<Record<string, unknown> | null> {
  const yahooTicker = toYahooTicker(normalized);
  const usStock = isUsTicker(normalized);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Yahoo quoteSummary 시간 초과(${yahooTicker})`)), OVERSEAS_CONSENSUS_TIMEOUT_MS);
  });

  const modules = usStock
    ? (["financialData", "recommendationTrend", "earningsTrend", "upgradeDowngradeHistory"] as const)
    : (["financialData", "recommendationTrend", "earningsTrend"] as const);

  try {
    const res = await Promise.race([
      yahooFinance.quoteSummary(yahooTicker, { modules: [...modules] }),
      timeout,
    ]);
    return (res ?? null) as Record<string, unknown> | null;
  } catch (err) {
    // 일부 종목에서 earningsTrend 모듈이 거부되는 경우 기본 모듈만으로 1회 재시도
    try {
      const fallbackRes = await yahooFinance.quoteSummary(yahooTicker, {
        modules: usStock
          ? ["financialData", "recommendationTrend", "upgradeDowngradeHistory"]
          : ["financialData", "recommendationTrend"],
      });
      return (fallbackRes ?? null) as Record<string, unknown> | null;
    } catch {
      console.warn(`[Consensus API] Yahoo quoteSummary 실패(${yahooTicker}):`, err);
      return null;
    }
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchOverseasConsensus(ticker: string, persona: Persona = "general"): Promise<StockConsensus> {
  const normalized = normalizeOverseasTicker(ticker);
  const usStock = isUsTicker(normalized);
  const euStock = isEuropeanTicker(normalized);
  const ukStock = normalized.endsWith(".L");
  // 거래소 거래 통화 기준(예: 0700.HK는 HKD, AZN.L은 GBP 파운드, SAP.DE는 EUR 유로)
  const currency = (inferEuropeanCurrencyFromTicker(normalized) ?? inferCurrencyFromTicker(normalized)) as Currency;
  const englishName = usStock || euStock ? extractEnglishSearchName(normalized, normalized) : undefined;
  const fetchAsianExtras = !usStock && !euStock;

  // Yahoo 글로벌 컨센서스 + (영국 .L: GBp 여부 확인용 quote) + (미국/유럽: analyst target 뉴스) + (아시아: 현지 리포트/공시) 병렬 수집
  const [summaryRes, ukQuote, analystNews, cnReports, vnReports, cnAnnouncements, twseMonthlyRevenue, twseDividend, tdnetDisclosures] =
    await Promise.all([
      fetchYahooOverseasSummary(normalized),
      ukStock ? fetchYahooOverseasQuote(normalized) : Promise.resolve(null),
      usStock || euStock
        ? getNewsFromGoogleNews(`${englishName || normalized} analyst price target OR upgrade OR downgrade`, "en", 5).catch(() => [])
        : Promise.resolve([]),
      fetchAsianExtras ? fetchEastmoneyReports(normalized, 5).catch((): AnalystReport[] => []) : Promise.resolve([]),
      fetchAsianExtras ? fetchVndirectReports(normalized, 5).catch((): AnalystReport[] => []) : Promise.resolve([]),
      fetchAsianExtras ? fetchCnAnnouncements(normalized, 5).catch(() => []) : Promise.resolve([]),
      fetchAsianExtras ? fetchTwseMonthlyRevenue(normalized).catch(() => null) : Promise.resolve(null),
      fetchAsianExtras ? fetchTwseDividend(normalized).catch(() => null) : Promise.resolve(null),
      fetchAsianExtras ? fetchTdnetDisclosures(normalized, 5).catch(() => []) : Promise.resolve([]),
    ]);
  const usIbReports = usStock ? extractUsIbReports(summaryRes, 6) : [];
  const localReports = usStock ? usIbReports : cnReports.length > 0 ? cnReports : vnReports;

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

  const fdCurrentPrice = finitePositive(fd?.currentPrice);
  const scaleUkPence = shouldScaleUkPenceToGbp({
    ticker: normalized,
    quoteCurrency: ukQuote?.currency ?? null,
    quoteRegularMarketPrice: ukQuote?.regularMarketPrice ?? null,
    fdCurrentPrice,
  });

  const overseasSummary: OverseasConsensusSummary = normalizeUkPencePrices(
    {
      currency,
      currentPrice: fdCurrentPrice,
      averageTargetPrice: finitePositive(fd?.targetMeanPrice),
      highTargetPrice: finitePositive(fd?.targetHighPrice),
      lowTargetPrice: finitePositive(fd?.targetLowPrice),
      analystCount: finitePositive(fd?.numberOfAnalystOpinions) ?? (trendTotal > 0 ? trendTotal : null),
      recommendationKey: typeof fd?.recommendationKey === "string" && fd.recommendationKey !== "none" ? fd.recommendationKey : null,
      recommendationTrend: trendTotal > 0 ? trend : null,
      earningsRevision,
    },
    scaleUkPence,
  );

  const hasData =
    overseasSummary.averageTargetPrice !== null ||
    overseasSummary.analystCount !== null ||
    overseasSummary.recommendationTrend !== null ||
    earningsRevision !== null ||
    localReports.length > 0;

  const aiAnalysis = hasData
    ? await analyzeOverseasConsensus(normalized, overseasSummary, {
        reports: usStock ? usIbReports : undefined,
        analystNews: usStock || euStock ? analystNews : undefined,
        persona,
      })
    : null;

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
    const ticker = (params.ticker ?? "").trim();
    const { searchParams } = new URL(request.url);
    const persona = parsePersonaParam(searchParams.get("persona"));
    if (!isValidTicker(ticker)) {
      return NextResponse.json({ error: "올바르지 않은 종목 코드예요." }, { status: 400 });
    }

    // 해외 상장 종목(미국·유럽·아시아)은 Yahoo Finance quoteSummary 기반 글로벌 컨센서스를 제공한다.
    if (isOverseasTicker(ticker) || isEuropeanTicker(ticker)) {
      const normalized = normalizeOverseasTicker(ticker);
      const cacheKey = `consensus:overseas:${normalized}:${persona}:v7`;
      const now = Date.now();
      const cached = cache.get(cacheKey);
      if (cached && cached.expiry > now) {
        return NextResponse.json(cached.data);
      }

      const l2Cached = await readSharedCache<StockConsensus>(cacheKey);
      if (l2Cached) {
        cache.set(cacheKey, { data: l2Cached.payload, expiry: now + 30 * 60 * 1000 });
        if (l2Cached.status === "stale") {
          after(() =>
            fetchOverseasConsensus(normalized, persona)
              .then((fresh) => {
                cache.set(cacheKey, { data: fresh, expiry: Date.now() + 30 * 60 * 1000 });
                return writeSharedCache(cacheKey, fresh, {
                  ttlMs: 30 * 60 * 1000,
                  staleTtlMs: 12 * 60 * 60 * 1000,
                });
              })
              .catch(() => {}),
          );
        }
        return NextResponse.json(l2Cached.payload);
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
          const data = await fetchOverseasConsensus(normalized, persona);
          cache.set(cacheKey, { data, expiry: Date.now() + 30 * 60 * 1000 });
          if (data.aiAnalysis) {
            await writeSharedCache(cacheKey, data, {
              ttlMs: 30 * 60 * 1000,
              staleTtlMs: 12 * 60 * 60 * 1000,
            });
          }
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
    const cacheKey = `consensus:${ticker}:${persona}:${roundedPrice}:${PROMPT_VERSION}`;
    const now = Date.now();
    
    const cached = cache.get(cacheKey);
    if (cached && cached.expiry > now) {
      return NextResponse.json(cached.data);
    }

    const l2Cached = await readSharedCache<StockConsensus>(cacheKey);
    if (l2Cached) {
      cache.set(cacheKey, { data: l2Cached.payload, expiry: now + 30 * 60 * 1000 });
      return NextResponse.json(l2Cached.payload);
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
        const aiAnalysis = await analyzeConsensus(ticker, reports, currentPrice, persona);
        
        // 4. 응답 객체 구성
        const data: StockConsensus = {
          ticker,
          reports,
          aiAnalysis,
        };
        
        cache.set(cacheKey, { data, expiry: Date.now() + 30 * 60 * 1000 }); // 30 min TTL
        if (data.aiAnalysis) {
          await writeSharedCache(cacheKey, data, {
            ttlMs: 30 * 60 * 1000,
            staleTtlMs: 12 * 60 * 60 * 1000,
          });
        }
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
