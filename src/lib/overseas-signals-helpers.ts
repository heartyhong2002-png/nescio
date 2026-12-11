import type { OverseasEarningsEvents, PeerStockItem, StockMultiSignals } from "./stock-signals";
import type { Currency } from "./types";

// 주요 미국·아시아 섹터별 동종 업종(Peer) 매핑
const OVERSEAS_PEER_GROUPS: Array<{ tickers: string[] }> = [
  // 미국 반도체·AI 칩
  { tickers: ["NVDA", "AMD", "AVGO", "TSM", "INTC", "MU", "QCOM", "ARM"] },
  // 미국 빅테크
  { tickers: ["AAPL", "MSFT", "GOOGL", "AMZN", "META"] },
  // 미국 전기차·모빌리티
  { tickers: ["TSLA", "GM", "F", "RIVN"] },
  // 미국 클라우드·소프트웨어
  { tickers: ["PLTR", "CRM", "ORCL", "SNOW", "NFLX"] },
  // 미국 금융·가치주
  { tickers: ["BRK.B", "JPM", "V", "BAC"] },
  // 미국 소비재·헬스케어
  { tickers: ["COST", "WMT", "KO", "SBUX", "LLY"] },
  // 미국 대표 ETF
  { tickers: ["SPY", "QQQ", "VOO", "SCHD", "SOXX", "TLT"] },
  { tickers: ["2330.TW", "2454.TW", "8035.T", "6857.T", "0981.HK", "6146.T"] },
  { tickers: ["7203.T", "7267.T", "1211.HK", "002594.SZ", "300750.SZ", "2015.HK"] },
  { tickers: ["0700.HK", "9988.HK", "3690.HK", "9618.HK", "1810.HK", "9888.HK"] },
  { tickers: ["8058.T", "8031.T", "8001.T", "8002.T", "8053.T"] },
  { tickers: ["6758.T", "7974.T", "6501.T", "6861.T", "6954.T", "9984.T"] },
  { tickers: ["600519.SS", "000858.SZ", "601318.SS", "600036.SS"] },
  { tickers: ["2317.TW", "2382.TW", "2308.TW", "2303.TW", "3711.TW"] },
  // 동남아 주요 금융(아세안 대형 은행)
  { tickers: ["D05.SI", "O39.SI", "U11.SI", "BBCA.JK", "BBRI.JK", "1155.KL", "1295.KL", "VCB.VN"] },
  // 동남아 통신·인프라·에너지
  { tickers: ["Z74.SI", "TLKM.JK", "ADVANC.BK", "PTT.BK", "5347.KL"] },
  // 유럽 반도체·소프트웨어·테크
  { tickers: ["ASML.AS", "NVDA", "2330.TW", "8035.T", "6857.T"] },
  { tickers: ["SAP.DE", "MSFT", "CRM", "ORCL", "ADYEN.AS"] },
  // 유럽 럭셔리·소비재
  { tickers: ["MC.PA", "RMS.PA", "OR.PA", "NESN.SW", "ULVR.L"] },
  // 유럽 제약·바이오
  { tickers: ["AZN.L", "NOVN.SW", "ROG.SW", "LLY"] },
  // 유럽 산업·에너지·금융
  { tickers: ["SHEL.L", "TTE.PA", "XOM", "CVX"] },
  { tickers: ["SIE.DE", "AIR.PA", "MBG.DE", "ALV.DE", "HSBA.L"] },
];

const FALLBACK_MARKET_PEERS: Record<string, string[]> = {
  US: ["AAPL", "NVDA", "MSFT", "GOOGL", "AMZN"],
  LSE: ["AZN.L", "SHEL.L", "HSBA.L", "ULVR.L", "RIO.L"],
  XETRA: ["SAP.DE", "SIE.DE", "MBG.DE", "ALV.DE", "DTE.DE"],
  PAR: ["MC.PA", "OR.PA", "AIR.PA", "RMS.PA", "TTE.PA"],
  AMS: ["ASML.AS", "ADYEN.AS", "INGA.AS"],
  SIX: ["NESN.SW", "NOVN.SW", "ROG.SW", "UBSG.SW"],
  TSE: ["7203.T", "6758.T", "8035.T", "8058.T", "9984.T"],
  SSE: ["600519.SS", "601318.SS", "600036.SS", "601899.SS"],
  SZSE: ["300750.SZ", "002594.SZ", "000858.SZ", "000333.SZ"],
  HKEX: ["0700.HK", "9988.HK", "3690.HK", "1211.HK", "0981.HK"],
  TWSE: ["2330.TW", "2317.TW", "2454.TW", "2382.TW", "2308.TW"],
  SGX: ["D05.SI", "O39.SI", "U11.SI", "Z74.SI", "C6L.SI"],
  HOSE: ["VIC.VN", "FPT.VN", "VCB.VN", "HPG.VN", "VNM.VN"],
  IDX: ["BBCA.JK", "BBRI.JK", "BMRI.JK", "TLKM.JK"],
  SET: ["PTT.BK", "CPALL.BK", "AOT.BK", "ADVANC.BK"],
  BURSA: ["1155.KL", "1295.KL", "5347.KL"],
};

function inferMarketKey(ticker: string): string {
  const u = ticker.trim().toUpperCase();
  if (u.endsWith(".T")) return "TSE";
  if (u.endsWith(".SS")) return "SSE";
  if (u.endsWith(".SZ")) return "SZSE";
  if (u.endsWith(".HK")) return "HKEX";
  if (u.endsWith(".TW") || u.endsWith(".TWO")) return "TWSE";
  if (u.endsWith(".SI")) return "SGX";
  if (u.endsWith(".VN")) return "HOSE";
  if (u.endsWith(".JK")) return "IDX";
  if (u.endsWith(".BK")) return "SET";
  if (u.endsWith(".KL")) return "BURSA";
  if (u.endsWith(".L")) return "LSE";
  if (u.endsWith(".DE")) return "XETRA";
  if (u.endsWith(".PA")) return "PAR";
  if (u.endsWith(".AS")) return "AMS";
  if (u.endsWith(".SW")) return "SIX";
  if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(u)) return "US";
  return "HKEX";
}

export function selectOverseasPeerTickers(ticker: string, limit = 4): string[] {
  const normalized = ticker.trim().toUpperCase();
  for (const group of OVERSEAS_PEER_GROUPS) {
    if (group.tickers.includes(normalized)) {
      return group.tickers.filter((t) => t !== normalized).slice(0, limit);
    }
  }
  const market = inferMarketKey(normalized);
  const candidates = FALLBACK_MARKET_PEERS[market] ?? FALLBACK_MARKET_PEERS.HKEX;
  return candidates.filter((t) => t !== normalized).slice(0, limit);
}

export function calcRsi14FromCloses(closes: number[]): number | null {
  if (closes.length < 15) return null;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= 14; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }
  let avgGain = gainSum / 14;
  let avgLoss = lossSum / 14;

  for (let i = 15; i < closes.length; i += 1) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * 13 + gain) / 14;
    avgLoss = (avgLoss * 13 + loss) / 14;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Math.round((100 - 100 / (1 + rs)) * 10) / 10;
}

function formatCurrencyValue(value: number, currency?: Currency): string {
  const formatted = value.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
  if (currency === "USD") return `${formatted} USD`;
  if (currency === "JPY") return `${formatted}엔`;
  if (currency === "CNY") return `${formatted}위안`;
  if (currency === "HKD") return `${formatted} HKD`;
  if (currency === "TWD") return `${formatted} TWD`;
  if (currency === "SGD") return `${formatted} SGD`;
  if (currency === "VND") return `${formatted} VND`;
  if (currency === "IDR") return `${formatted} IDR`;
  if (currency === "THB") return `${formatted} THB`;
  if (currency === "MYR") return `${formatted} MYR`;
  if (currency === "EUR") return `${formatted} EUR`;
  if (currency === "GBP") return `${formatted} GBP`;
  if (currency === "CHF") return `${formatted} CHF`;
  return `${formatted}원`;
}

function toIsoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const ms = value > 1e12 ? value : value * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  }
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value.slice(0, 10) : d.toISOString().slice(0, 10);
  }
  return null;
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Yahoo Finance quoteSummary(earningsHistory · calendarEvents · upgradeDowngradeHistory)에서
 * 직전 분기 실적 서프라이즈, 다음 실적/배당락 일정, 최근 IB 투자의견 변동을 추출한다.
 */
export function extractOverseasEarningsAndEvents(
  summaryRes: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): OverseasEarningsEvents {
  const earningsHistory = summaryRes?.earningsHistory as { history?: Array<Record<string, unknown>> } | undefined;
  const historyList = Array.isArray(earningsHistory?.history) ? earningsHistory.history : [];
  const latest = [...historyList].reverse().find(
    (item) => toFiniteNumber(item?.epsActual) !== null || toFiniteNumber(item?.epsEstimate) !== null,
  );

  const lastQuarterLabel = latest ? toIsoDate(latest.quarter) : null;
  const epsActual = latest ? toFiniteNumber(latest.epsActual) : null;
  const epsEstimate = latest ? toFiniteNumber(latest.epsEstimate) : null;
  const surpriseRaw = latest ? toFiniteNumber(latest.surprisePercent) : null;
  const surprisePercent =
    surpriseRaw !== null
      ? Math.round((Math.abs(surpriseRaw) <= 5 ? surpriseRaw * 100 : surpriseRaw) * 10) / 10
      : null;

  const calendar = summaryRes?.calendarEvents as Record<string, unknown> | undefined;
  const calEarnings = calendar?.earnings as { earningsDate?: unknown[] } | undefined;
  const nextEarningsDate = Array.isArray(calEarnings?.earningsDate) && calEarnings.earningsDate.length > 0
    ? toIsoDate(calEarnings.earningsDate[0])
    : null;
  const exDividendDate = toIsoDate(calendar?.exDividendDate);

  const upgradeModule = summaryRes?.upgradeDowngradeHistory as { history?: Array<Record<string, unknown>> } | undefined;
  const ratingHistory = Array.isArray(upgradeModule?.history) ? upgradeModule.history : [];
  const cutoffMs = nowMs - 45 * 24 * 60 * 60 * 1000;
  const actionLabelMap: Record<string, string> = {
    up: "상향",
    down: "하향",
    init: "신규커버",
    main: "유지",
    reit: "재확인",
  };
  const recentRatingActions = ratingHistory
    .filter((entry) => {
      const dateIso = toIsoDate(entry?.epochGradeDate);
      if (!dateIso) return false;
      const ts = new Date(dateIso).getTime();
      return !Number.isNaN(ts) && ts >= cutoffMs;
    })
    .slice(0, 3)
    .map((entry) => {
      const firm = typeof entry.firm === "string" ? entry.firm.trim() : "IB";
      const rawAction = typeof entry.action === "string" ? entry.action.toLowerCase() : "";
      const actionLabel = actionLabelMap[rawAction] ?? "의견";
      const fromGrade = typeof entry.fromGrade === "string" ? entry.fromGrade.trim() : "";
      const toGrade = typeof entry.toGrade === "string" ? entry.toGrade.trim() : "";
      const gradeText = fromGrade && toGrade && fromGrade !== toGrade ? `${fromGrade}→${toGrade}` : toGrade;
      const dateIso = toIsoDate(entry.epochGradeDate) ?? "";
      return `${firm} ${actionLabel}${gradeText ? `(${gradeText})` : ""}${dateIso ? ` [${dateIso.slice(5)}]` : ""}`;
    });

  const parts: string[] = [];
  if (epsActual !== null) {
    const estText = epsEstimate !== null ? ` (예상 ${epsEstimate}` : "";
    const surpText =
      surprisePercent !== null
        ? `${estText ? ", " : " ("}서프라이즈 ${surprisePercent > 0 ? "+" : ""}${surprisePercent}%`
        : "";
    const closeParen = estText || surpText ? ")" : "";
    parts.push(`직전 실적${lastQuarterLabel ? `(${lastQuarterLabel})` : ""} EPS ${epsActual}${estText}${surpText}${closeParen}`);
  }
  if (nextEarningsDate) {
    parts.push(`다음 실적발표 예정 ${nextEarningsDate}`);
  }
  if (exDividendDate) {
    parts.push(`배당락일 ${exDividendDate}`);
  }
  if (recentRatingActions.length > 0) {
    parts.push(`최근 IB 투자의견: ${recentRatingActions.join(", ")}`);
  }

  return {
    lastQuarterLabel,
    epsActual,
    epsEstimate,
    surprisePercent,
    nextEarningsDate,
    exDividendDate,
    recentRatingActions,
    summary: parts.length > 0 ? parts.join(" · ") : "집계된 실적 서프라이즈·예정 이벤트 없음",
  };
}

/**
 * 타겟 종목과 동종업종(Peer)의 PER·PBR 멀티플을 비교해 AI 1차 프롬프트용 상대 밸류에이션 요약을 생성한다.
 */
export function buildPeerValuationComparison(
  targetPer: number | null,
  targetPbr: number | null,
  peers: PeerStockItem[],
): string | null {
  const peerPers = peers.map((p) => p.per).filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v < 300);
  const peerPbrs = peers.map((p) => p.pbr).filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v < 100);

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const r2 = (n: number) => Math.round(n * 100) / 100;

  const parts: string[] = [];
  if (targetPer !== null && targetPer > 0 && targetPer < 300) {
    if (peerPers.length > 0) {
      const peerAvgPer = avg(peerPers);
      const diffPct = Math.round(((targetPer - peerAvgPer) / peerAvgPer) * 100);
      const stance = diffPct >= 10 ? `+${diffPct}% 할증` : diffPct <= -10 ? `${diffPct}% 할인` : "유사 수준";
      parts.push(`PER ${r1(targetPer)}배 (업종 평균 ${r1(peerAvgPer)}배 대비 ${stance})`);
    } else {
      parts.push(`PER ${r1(targetPer)}배`);
    }
  }
  if (targetPbr !== null && targetPbr > 0 && targetPbr < 100) {
    if (peerPbrs.length > 0) {
      const peerAvgPbr = avg(peerPbrs);
      parts.push(`PBR ${r2(targetPbr)}배 (업종 평균 ${r2(peerAvgPbr)}배)`);
    } else {
      parts.push(`PBR ${r2(targetPbr)}배`);
    }
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

/**
 * 해외 종목 AI 1차 프롬프트용 6대 시그널 요약 텍스트를 생성한다.
 */
export function formatOverseasSignalsForPrompt(s: StockMultiSignals): string {
  const macroText =
    s.sectorAndMacro.macroHighlights.length > 0
      ? ` | 글로벌 매크로: ${s.sectorAndMacro.macroHighlights
          .map(
            (m) =>
              `${m.name} ${m.value}${
                m.changePercent !== null ? `(${m.changePercent > 0 ? "+" : ""}${m.changePercent}%)` : ""
              }`,
          )
          .join(", ")}`
      : "";
  const valuationText = s.sectorAndMacro.valuationComparison
    ? ` | 상대 밸류에이션: ${s.sectorAndMacro.valuationComparison}`
    : "";
  const lines: string[] = [
    `[해외 6대 다차원 시그널 (${s.ticker})]`,
    `1. 기관·거래량 수급: ${s.investorFlow.summary}`,
    `2. 현지 1차 공시: ${
      s.disclosures.items.length > 0
        ? s.disclosures.items
            .slice(0, 3)
            .map((d) => `[${d.date}][${d.category}] ${d.title}`)
            .join(" / ")
        : "최근 주요 공시 없음"
    }`,
    `3. 글로벌 컨센서스: ${
      s.consensus.summary ||
      (s.consensus.avgTargetPrice !== null
        ? `평균 목표가 ${formatCurrencyValue(s.consensus.avgTargetPrice, s.currency)} (${
            s.consensus.upsidePercent !== null
              ? `현재가 대비 ${s.consensus.upsidePercent > 0 ? "+" : ""}${s.consensus.upsidePercent}%`
              : ""
          }, 평점 ${s.consensus.recommScore ?? "—"}/5.0)`
        : "목표가 미집계")
    }`,
    `4. 기술적 위치: ${s.technicals.summary}`,
    `5. 동종 업종(Peer) & 매크로: ${s.sectorAndMacro.summary}${
      s.sectorAndMacro.peers.length > 0
        ? ` (${s.sectorAndMacro.peers
            .map((p) => `${p.name} ${p.changeRate !== null ? `${p.changeRate > 0 ? "+" : ""}${p.changeRate}%` : "—"}`)
            .join(", ")})`
        : ""
    }${macroText}${valuationText}`,
    `6. 리스크 체크: [${s.riskAndShort.statusLabel}] ${s.riskAndShort.summary}`,
  ];
  if (s.earningsAndEvents?.summary && s.earningsAndEvents.summary !== "집계된 실적 서프라이즈·예정 이벤트 없음") {
    lines.push(`7. 실적 서프라이즈·이벤트: ${s.earningsAndEvents.summary}`);
  }
  return lines.join("\n");
}
