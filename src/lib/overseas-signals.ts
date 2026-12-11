import YahooFinance from "yahoo-finance2";
import { fetchCnAnnouncements } from "./cn-disclosures";
import { calculateOverseasConsensusScore } from "./consensus-types";
import { fetchEastmoneyReports } from "./eastmoney-reports";
import { fetchEuDisclosures } from "./eu-disclosures";
import { formatPriceWithUnit } from "./format";
import { fetchJpMarginBalance } from "./jp-margin";
import { fetchMacroIndicators } from "./macro-data";
import {
  fromYahooTicker,
  inferCurrencyFromTicker,
  inferMarketFromTicker,
  normalizeOverseasTicker,
  OVERSEAS_FEATURED_STOCKS,
  toYahooTicker,
} from "./overseas-stocks";
import type { PeerStockItem, StockDisclosureItem, StockMultiSignals } from "./stock-signals";
import {
  buildPeerValuationComparison,
  calcRsi14FromCloses,
  extractOverseasEarningsAndEvents,
  formatOverseasSignalsForPrompt,
  selectOverseasPeerTickers,
} from "./overseas-signals-helpers";
import { fetchSecEdgarFilings } from "./sec-edgar";
import { fetchTdnetDisclosures } from "./tdnet-disclosures";
import { fetchTwseDividend } from "./twse-dividend";
import { fetchTwseMonthlyRevenue, formatTwdRevenueKorean } from "./twse-monthly-revenue";
import { fetchUsWallStreetResearch, formatUsResearchSummaryLine } from "./us-wallstreet-reports";
import { fetchVndirectReports } from "./vndirect-reports";

export { calcRsi14FromCloses, formatOverseasSignalsForPrompt, selectOverseasPeerTickers };

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const CACHE_TTL_MS = 3 * 60 * 1000; // 3분 캐시
const REQUEST_TIMEOUT_MS = 6_000;

const OVERSEAS_SIGNAL_CACHE = new Map<string, { data: StockMultiSignals; expiresAt: number }>();
const OVERSEAS_SIGNAL_IN_FLIGHT = new Map<string, Promise<StockMultiSignals>>();

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function finiteNum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), REQUEST_TIMEOUT_MS);
  });
  return Promise.race([promise.catch(() => fallback), timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function fetchOverseasTechnicals(normalized: string) {
  const yahooSymbol = toYahooTicker(normalized);
  const period1 = new Date(Date.now() - 375 * 24 * 60 * 60 * 1000);
  const res = await withTimeout(
    yahooFinance.chart(yahooSymbol, { period1, interval: "1d" }),
    null,
  );
  const quotes = (res?.quotes ?? []).filter(
    (q) => typeof q.close === "number" && Number.isFinite(q.close) && q.close > 0,
  );
  if (quotes.length === 0) {
    return {
      currentPrice: null,
      high52w: null,
      low52w: null,
      position52wPercent: null,
      drawdownFromHighPercent: null,
      todayVolume: null,
      avgVolume20d: null,
      volumeRatio20d: null,
      ma5: null,
      ma20: null,
      ma20Disparity: null,
      rsi14: null,
      summary: "기술적 차트 지표 데이터를 불러오지 못했습니다.",
    };
  }

  const rawCurrency = typeof res?.meta?.currency === "string" ? res.meta.currency : "";
  const priceDivisor = rawCurrency === "GBp" || rawCurrency === "GBX" || rawCurrency === "GBx" ? 100 : 1;

  const closes = quotes.map((q) => (q.close as number) / priceDivisor);
  const highs = quotes.map((q) =>
    (typeof q.high === "number" && q.high > 0 ? q.high : (q.close as number)) / priceDivisor,
  );
  const lows = quotes.map((q) =>
    (typeof q.low === "number" && q.low > 0 ? q.low : (q.close as number)) / priceDivisor,
  );
  const volumes = quotes.map((q) => (typeof q.volume === "number" && q.volume >= 0 ? q.volume : 0));

  const currentPrice = round2(closes[closes.length - 1]);
  const high52w = round2(Math.max(...highs));
  const low52w = round2(Math.min(...lows));
  const position52wPercent =
    high52w > low52w ? round1(((currentPrice - low52w) / (high52w - low52w)) * 100) : null;
  const drawdownFromHighPercent = high52w > 0 ? round1(((currentPrice - high52w) / high52w) * 100) : null;

  const recent5 = closes.slice(-5);
  const recent20 = closes.slice(-20);
  const ma5 = recent5.length === 5 ? round2(recent5.reduce((a, b) => a + b, 0) / 5) : null;
  const ma20 = recent20.length === 20 ? round2(recent20.reduce((a, b) => a + b, 0) / 20) : null;
  const ma20Disparity = ma20 && ma20 > 0 ? round1(((currentPrice - ma20) / ma20) * 100) : null;

  const todayVolume = volumes[volumes.length - 1] ?? null;
  const prev20Vols = volumes.slice(-21, -1).filter((v) => v > 0);
  const avgVolume20d =
    prev20Vols.length >= 5 ? Math.round(prev20Vols.reduce((a, b) => a + b, 0) / prev20Vols.length) : null;
  const volumeRatio20d =
    todayVolume !== null && avgVolume20d && avgVolume20d > 0 ? round2(todayVolume / avgVolume20d) : null;

  const rsi14 = calcRsi14FromCloses(closes);

  const parts: string[] = [];
  if (volumeRatio20d !== null) {
    parts.push(`거래량 20일 평균 대비 ${volumeRatio20d}배`);
  }
  if (position52wPercent !== null) {
    parts.push(`52주 밴드 ${position52wPercent}% 위치`);
  }
  if (rsi14 !== null) {
    parts.push(`RSI(14) ${rsi14}`);
  }

  return {
    currentPrice,
    high52w,
    low52w,
    position52wPercent,
    drawdownFromHighPercent,
    todayVolume,
    avgVolume20d,
    volumeRatio20d,
    ma5,
    ma20,
    ma20Disparity,
    rsi14,
    summary: parts.length > 0 ? parts.join(", ") : "기술적 지표 정상 범위",
  };
}

async function fetchOverseasPeersAndValuation(normalized: string): Promise<{
  peers: PeerStockItem[];
  targetPer: number | null;
  targetPbr: number | null;
}> {
  const targetYahoo = toYahooTicker(normalized);
  const peerTickers = selectOverseasPeerTickers(normalized, 4);
  const yahooPeers = peerTickers.map(toYahooTicker);
  const quotes = await withTimeout(yahooFinance.quote([targetYahoo, ...yahooPeers]), null);
  const list = Array.isArray(quotes) ? quotes : quotes ? [quotes] : [];
  const nameMap = new Map(OVERSEAS_FEATURED_STOCKS.map((s) => [s.ticker, s.name]));

  let targetPer: number | null = null;
  let targetPbr: number | null = null;
  const peers: PeerStockItem[] = [];

  for (const q of list) {
    const rec = q as Record<string, unknown>;
    const rawSym = typeof rec.symbol === "string" ? rec.symbol : "";
    if (!rawSym) continue;
    const sym = fromYahooTicker(rawSym);
    const per = finiteNum(rec.forwardPE) ?? finiteNum(rec.trailingPE);
    const pbr = finiteNum(rec.priceToBook);

    if (sym === normalized || rawSym.toUpperCase() === targetYahoo.toUpperCase()) {
      targetPer = per !== null ? round1(per) : null;
      targetPbr = pbr !== null ? round2(pbr) : null;
      continue;
    }

    const rawPrice = finiteNum(rec.regularMarketPrice);
    const recCurr = typeof rec.currency === "string" ? rec.currency : "";
    const divisor = recCurr === "GBp" || recCurr === "GBX" || recCurr === "GBx" ? 100 : 1;
    const closePrice = rawPrice !== null ? rawPrice / divisor : null;
    const changeRateRaw = finiteNum(rec.regularMarketChangePercent);
    peers.push({
      ticker: sym,
      name: nameMap.get(sym) ?? (typeof rec.shortName === "string" ? rec.shortName : sym),
      closePrice: closePrice !== null ? round2(closePrice) : null,
      changeRate: changeRateRaw !== null ? round2(changeRateRaw) : null,
      per: per !== null ? round1(per) : null,
      pbr: pbr !== null ? round2(pbr) : null,
    });
  }

  return { peers, targetPer, targetPbr };
}

async function fetchYahooSignalModules(normalized: string): Promise<Record<string, unknown> | null> {
  const yahooSymbol = toYahooTicker(normalized);
  return withTimeout(
    yahooFinance
      .quoteSummary(yahooSymbol, {
        modules: [
          "financialData",
          "recommendationTrend",
          "majorHoldersBreakdown",
          "defaultKeyStatistics",
          "earningsHistory",
          "calendarEvents",
          "upgradeDowngradeHistory",
          "price",
        ],
      })
      .then((res) => (res ?? null) as Record<string, unknown> | null),
    null,
  );
}

/**
 * 해외 상장 종목(.T, .SS, .SZ, .HK, .TW, .TWO)의 6대 실전 시그널(기관/거래량 수급 · 현지 공시 · 컨센서스 · 기술적 위치 · 동종업종/매크로 · 리스크)을 집계한다.
 */
export async function fetchOverseasMultiSignals(ticker: string): Promise<StockMultiSignals> {
  const normalized = normalizeOverseasTicker(ticker);
  const now = Date.now();
  const cached = OVERSEAS_SIGNAL_CACHE.get(normalized);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const inFlight = OVERSEAS_SIGNAL_IN_FLIGHT.get(normalized);
  if (inFlight) return inFlight;

  const promise = (async () => {
    const currency = inferCurrencyFromTicker(normalized);

    const [
      technicals,
      summaryRes,
      peerResult,
      macroData,
      tdnetItems,
      cnAnns,
      cnReports,
      vnReports,
      usResearch,
      twRev,
      twDiv,
      secFilings,
      euDisclosures,
      jpMargin,
    ] = await Promise.all([
      fetchOverseasTechnicals(normalized),
      fetchYahooSignalModules(normalized),
      fetchOverseasPeersAndValuation(normalized),
      withTimeout(fetchMacroIndicators(), []),
      fetchTdnetDisclosures(normalized, 5).catch(() => []),
      fetchCnAnnouncements(normalized, 5).catch(() => []),
      fetchEastmoneyReports(normalized, 5).catch(() => []),
      fetchVndirectReports(normalized, 5).catch(() => []),
      fetchUsWallStreetResearch(normalized, 6).catch(() => null),
      fetchTwseMonthlyRevenue(normalized).catch(() => null),
      fetchTwseDividend(normalized).catch(() => null),
      fetchSecEdgarFilings(normalized, 5).catch(() => []),
      fetchEuDisclosures(normalized, undefined, 5).catch(() => []),
      fetchJpMarginBalance(normalized).catch(() => null),
    ]);
    const peers = peerResult.peers;
    const valuationComparison = buildPeerValuationComparison(
      peerResult.targetPer,
      peerResult.targetPbr,
      peers,
    );
    const localBrokerReports =
      cnReports.length > 0
        ? cnReports
        : vnReports.length > 0
          ? vnReports
          : (usResearch?.reports ?? []);
    const usThinkTankNote = usResearch ? formatUsResearchSummaryLine(usResearch) : "";

    // 1. 글로벌 기관·내부자 수급 및 거래량 강도
    const holders = summaryRes?.majorHoldersBreakdown as Record<string, unknown> | undefined;
    const keyStats = summaryRes?.defaultKeyStatistics as Record<string, unknown> | undefined;
    const instHeldRaw = finiteNum(holders?.institutionsPercentHeld);
    const insHeldRaw = finiteNum(holders?.insidersPercentHeld);
    const instCountRaw = finiteNum(holders?.institutionsCount);
    const shortFloatRaw = finiteNum(keyStats?.shortPercentOfFloat);

    const institutionsPercentHeld = instHeldRaw !== null ? round1(instHeldRaw * 100) : null;
    const insidersPercentHeld = insHeldRaw !== null ? round1(insHeldRaw * 100) : null;
    const institutionsCount = instCountRaw !== null ? Math.round(instCountRaw) : null;
    const shortPercentOfFloat = shortFloatRaw !== null ? round2(shortFloatRaw * 100) : null;

    const flowSummaryParts: string[] = [];
    if (institutionsPercentHeld !== null) flowSummaryParts.push(`기관 보유 비중 ${institutionsPercentHeld}%`);
    if (insidersPercentHeld !== null) flowSummaryParts.push(`내부자 비중 ${insidersPercentHeld}%`);
    if (shortPercentOfFloat !== null) flowSummaryParts.push(`공매도 비중 ${shortPercentOfFloat}%`);
    if (jpMargin?.summary) flowSummaryParts.push(jpMargin.summary);
    if (technicals.volumeRatio20d !== null) {
      flowSummaryParts.push(`최근 거래량 20일 평균 대비 ${technicals.volumeRatio20d}배`);
    }

    // 2. 현지 1차 공시 매핑 (TDnet / 중국 공시 / 대만 TWSE 공시)
    const disclosureItems: StockDisclosureItem[] = [];
    for (const td of tdnetItems) {
      disclosureItems.push({
        id: td.id,
        title: td.title,
        date: td.pubDate,
        author: "도쿄증권거래소(TDnet)",
        category:
          td.category === "실적(결산)" || td.category === "가이던스 수정"
            ? "실적/재무"
            : td.category === "자사주·주주환원" || td.category === "배당"
              ? "자본/주주환원"
              : td.category === "M&A·지배구조"
                ? "지분/지배구조"
                : "IR/기타",
        url: td.documentUrl ?? "https://www.release.tdnet.info/",
      });
    }
    for (const cn of cnAnns) {
      disclosureItems.push({
        id: cn.id,
        title: cn.title,
        date: cn.noticeDate,
        author: "중국 상장사 공시",
        category:
          cn.category === "실적공시"
            ? "실적/재무"
            : cn.category === "배당·분배" || cn.category === "자사주·지분변동"
              ? "자본/주주환원"
              : cn.category === "이사회 결의" || cn.category === "주주총회"
                ? "지분/지배구조"
                : "IR/기타",
        url: cn.detailUrl ?? "https://data.eastmoney.com/notices/",
      });
    }
    if (twRev) {
      disclosureItems.push({
        id: `twse-rev-${twRev.companyCode}-${twRev.yearMonth}`,
        title: `${twRev.yearMonth} 공식 월별 매출 ${formatTwdRevenueKorean(twRev.revenueThousandTwd)} (YoY ${
          twRev.yoyPercent !== null ? `${twRev.yoyPercent >= 0 ? "+" : ""}${twRev.yoyPercent}%` : "미집계"
        }, MoM ${twRev.momPercent !== null ? `${twRev.momPercent >= 0 ? "+" : ""}${twRev.momPercent}%` : "미집계"})`,
        date: twRev.reportDate ?? `${twRev.yearMonth}-10`,
        author: "대만증권거래소(TWSE)",
        category: "실적/재무",
        url: "https://openapi.twse.com.tw/",
      });
    }
    if (twDiv) {
      disclosureItems.push({
        id: `twse-div-${normalized}-${twDiv.fiscalYear}-${twDiv.periodLabel}`,
        title: `${twDiv.fiscalYear}년 ${twDiv.periodLabel} 배당 공시: 주당 현금배당 ${twDiv.cashDividendPerShare} TWD (${twDiv.decisionStatus})`,
        date: twDiv.boardDate ?? `${twDiv.fiscalYear}-01-01`,
        author: "대만증권거래소(TWSE)",
        category: "자본/주주환원",
        url: "https://openapi.twse.com.tw/",
      });
    }
    for (const sec of secFilings) {
      disclosureItems.push({
        id: sec.id,
        title: sec.title,
        date: sec.filingDate,
        author: "미국 SEC EDGAR",
        category: sec.category,
        url: sec.url,
      });
    }
    for (const eu of euDisclosures) {
      disclosureItems.push(eu);
    }

    // 3. 글로벌 컨센서스 & 현지 증권사 리포트
    const fd = summaryRes?.financialData as Record<string, unknown> | undefined;
    const priceMod = summaryRes?.price as Record<string, unknown> | undefined;
    const rawFdCurr =
      (typeof priceMod?.currency === "string" && priceMod.currency) ||
      (typeof fd?.financialCurrency === "string" && fd.financialCurrency) ||
      "";
    const fdDivisor = rawFdCurr === "GBp" || rawFdCurr === "GBX" || rawFdCurr === "GBx" ? 100 : 1;
    const normFdPrice = (v: unknown) => {
      const n = finiteNum(v);
      return n !== null ? n / fdDivisor : null;
    };

    const recTrend = summaryRes?.recommendationTrend as { trend?: Array<Record<string, unknown>> } | undefined;
    const latestTrend = recTrend?.trend?.[0];
    const avgTargetPrice = normFdPrice(fd?.targetMeanPrice);
    const currentPriceForUpside = normFdPrice(fd?.currentPrice) ?? technicals.currentPrice;
    const upsidePercent =
      avgTargetPrice !== null && currentPriceForUpside && currentPriceForUpside > 0
        ? round1(((avgTargetPrice - currentPriceForUpside) / currentPriceForUpside) * 100)
        : null;

    const trendCounts = latestTrend
      ? {
          strongBuy: Math.max(0, Math.round(finiteNum(latestTrend.strongBuy) ?? 0)),
          buy: Math.max(0, Math.round(finiteNum(latestTrend.buy) ?? 0)),
          hold: Math.max(0, Math.round(finiteNum(latestTrend.hold) ?? 0)),
          sell: Math.max(0, Math.round(finiteNum(latestTrend.sell) ?? 0)),
          strongSell: Math.max(0, Math.round(finiteNum(latestTrend.strongSell) ?? 0)),
        }
      : null;

    const recommScore = calculateOverseasConsensusScore({
      currency,
      currentPrice: currentPriceForUpside,
      averageTargetPrice: avgTargetPrice,
      highTargetPrice: normFdPrice(fd?.targetHighPrice),
      lowTargetPrice: normFdPrice(fd?.targetLowPrice),
      analystCount: finiteNum(fd?.numberOfAnalystOpinions),
      recommendationKey: typeof fd?.recommendationKey === "string" ? fd.recommendationKey : null,
      recommendationTrend: trendCounts,
    });

    const analystCount = finiteNum(fd?.numberOfAnalystOpinions);
    const reportCount = localBrokerReports.length > 0 ? localBrokerReports.length : Math.round(analystCount ?? 0);

    // 4. 동종 업종(Peer) & 글로벌 매크로
    const validPeerRates = peers.map((p) => p.changeRate).filter((r): r is number => r !== null);
    const peerAvgChangeRate =
      validPeerRates.length > 0
        ? round2(validPeerRates.reduce((a, b) => a + b, 0) / validPeerRates.length)
        : null;
    const relativeStatus =
      peerAvgChangeRate === null
        ? "업종 비교 데이터 집계 중"
        : peerAvgChangeRate >= 1
          ? "동종 업종 전반 강세"
          : peerAvgChangeRate <= -1
            ? "동종 업종 전반 약세"
            : "동종 업종 보합권";

    const macroHighlights = (macroData ?? [])
      .filter(
        (m) =>
          m.price !== null &&
          ["^TNX", "DX-Y.NYB", "^SOX", "^NDX", "CL=F", "^VIX", "GC=F", "HG=F"].includes(m.ticker),
      )
      .slice(0, 5)
      .map((m) => ({
        name: m.name,
        value: `${m.price?.toLocaleString("en-US", { maximumFractionDigits: 2 })}`,
        changePercent: m.changePercent !== null ? round2(m.changePercent) : null,
      }));

    // 5. 과열·변동성·공매도 리스크 판정
    const checkpoints: string[] = [];
    let status: StockMultiSignals["riskAndShort"]["status"] = "NORMAL";
    let statusLabel = "정상 범위";

    if (technicals.rsi14 !== null && technicals.rsi14 >= 70) {
      checkpoints.push(`RSI(14) ${technicals.rsi14} 과매수 구간`);
      status = "OVERHEATED";
      statusLabel = "단기 과열 주의";
    } else if (technicals.rsi14 !== null && technicals.rsi14 <= 30) {
      checkpoints.push(`RSI(14) ${technicals.rsi14} 과매도 권역`);
      status = "OVERSOLD";
      statusLabel = "과매도 반등 주시";
    }
    if (technicals.ma20Disparity !== null && Math.abs(technicals.ma20Disparity) >= 10) {
      checkpoints.push(`20일 이평선 이격 ${technicals.ma20Disparity > 0 ? "+" : ""}${technicals.ma20Disparity}%`);
      if (status === "NORMAL") {
        status = "CAUTION";
        statusLabel = "변동성 확대 주의";
      }
    }
    if (technicals.volumeRatio20d !== null && technicals.volumeRatio20d >= 2.2) {
      checkpoints.push(`거래량 20일 평균 대비 ${technicals.volumeRatio20d}배 급증`);
    }
    if (shortPercentOfFloat !== null && shortPercentOfFloat >= 5) {
      checkpoints.push(`유통주식 대비 공매도 비중 ${shortPercentOfFloat}%`);
    }
    if (jpMargin?.creditRatio !== null && jpMargin?.creditRatio !== undefined) {
      if (jpMargin.creditRatio >= 5) {
        checkpoints.push(`일본 신용배율 ${jpMargin.creditRatio}배 (매수잔고 부담)`);
        if (status === "NORMAL") {
          status = "CAUTION";
          statusLabel = "신용매수 과열 주의";
        }
      } else if (jpMargin.creditRatio <= 1) {
        checkpoints.push(`일본 신용배율 ${jpMargin.creditRatio}배 (대차매도 우위·숏커버 주시)`);
        if (status === "NORMAL") {
          status = "SHORT_COVER_WATCH";
          statusLabel = "숏커버링 주시";
        }
      }
    }

    const result: StockMultiSignals = {
      ticker: normalized,
      fetchedAt: new Date().toISOString(),
      isOverseas: true,
      currency,
      earningsAndEvents: extractOverseasEarningsAndEvents(summaryRes),
      jpMargin,
      overseasFlow: {
        institutionsPercentHeld,
        insidersPercentHeld,
        institutionsCount,
        shortPercentOfFloat,
        todayVolume: technicals.todayVolume,
        avgVolume20d: technicals.avgVolume20d,
        volumeRatio20d: technicals.volumeRatio20d,
      },
      investorFlow: {
        foreignerHoldRatio: institutionsPercentHeld !== null ? `${institutionsPercentHeld}%` : null,
        foreignerNet5d: 0,
        institutionNet5d: 0,
        individualNet5d: 0,
        foreignerStreak: institutionsCount !== null ? `${institutionsCount}개 기관 보유` : "집계 중",
        institutionStreak: insidersPercentHeld !== null ? `내부자 ${insidersPercentHeld}%` : "집계 중",
        daily: [],
        summary: flowSummaryParts.length > 0 ? flowSummaryParts.join(" · ") : "글로벌 수급 정보 집계 중",
      },
      disclosures: {
        items: disclosureItems,
        summary:
          disclosureItems.length > 0
            ? `현지 1차 공시 ${disclosureItems.length}건 확인`
            : "최근 확인된 현지 공시가 없습니다.",
      },
      consensus: {
        avgTargetPrice: avgTargetPrice !== null ? round2(avgTargetPrice) : null,
        upsidePercent,
        recommScore,
        reportCount,
        latestReports: localBrokerReports.map((r) => ({
          broker: r.brokerName,
          title: r.title,
          targetPrice: r.targetPrice,
          date: r.writeDate,
          summary: r.content || null,
          url: r.attachUrl ?? "",
        })),
        summary:
          avgTargetPrice !== null
            ? `평균 목표가 ${formatPriceWithUnit(avgTargetPrice, currency)}${upsidePercent !== null ? ` (괴리율 ${upsidePercent > 0 ? "+" : ""}${upsidePercent}%)` : ""}${usThinkTankNote ? ` · ${usThinkTankNote}` : ""}`
            : usThinkTankNote || "집계된 목표가가 없습니다.",
      },
      technicals,
      sectorAndMacro: {
        peers,
        peerAvgChangeRate,
        relativeStatus,
        macroHighlights,
        valuationComparison,
        summary: `${relativeStatus}${peerAvgChangeRate !== null ? ` (업종 평균 ${peerAvgChangeRate > 0 ? "+" : ""}${peerAvgChangeRate}%)` : ""}`,
      },
      riskAndShort: {
        marketWarning: `${inferMarketFromTicker(normalized)} 시장 기준`,
        creditBalanceRate: null,
        programNetBuyQty: null,
        turnoverRate: null,
        shortSellingAllowed: shortPercentOfFloat !== null ? true : null,
        status,
        statusLabel,
        checkpoints,
        summary: checkpoints.length > 0 ? checkpoints.join(", ") : "기술적 과열·리스크 징후 없음",
      },
    };

    OVERSEAS_SIGNAL_CACHE.set(normalized, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  })();

  OVERSEAS_SIGNAL_IN_FLIGHT.set(normalized, promise);
  try {
    return await promise;
  } finally {
    OVERSEAS_SIGNAL_IN_FLIGHT.delete(normalized);
  }
}
