import type { StockMultiSignals } from "./stock-signals";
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

/**
 * 해외 종목 AI 1차 프롬프트용 6대 시그널 요약 텍스트를 생성한다.
 */
export function formatOverseasSignalsForPrompt(s: StockMultiSignals): string {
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
    `5. 동종 업종(Peer): ${s.sectorAndMacro.summary}${
      s.sectorAndMacro.peers.length > 0
        ? ` (${s.sectorAndMacro.peers
            .map((p) => `${p.name} ${p.changeRate !== null ? `${p.changeRate > 0 ? "+" : ""}${p.changeRate}%` : "—"}`)
            .join(", ")})`
        : ""
    }`,
    `6. 리스크 체크: [${s.riskAndShort.statusLabel}] ${s.riskAndShort.summary}`,
  ];
  return lines.join("\n");
}
