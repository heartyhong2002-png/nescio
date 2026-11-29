import type { Currency } from "./types";

export interface AnalystReport {
  nid: string;
  title: string;
  content: string;
  brokerName: string;
  targetPrice: number | null;
  prevTargetPrice: number | null;
  opinion: string; // 예: "매수", "중립", "BUY"
  writeDate: string; // YYYY-MM-DD
  attachUrl: string | null;
}

export interface ConsensusAiReport {
  consensusScore: number; // 5점 만점
  averageTargetPrice: number; // 평균 목표주가
  upsidePercent: number; // 현재가 대비 상승 여력
  summary: string; // 3문장의 친절한 전문가 뷰 요약
  keyDrivers: string[]; // 전문가들이 주목하는 2~3가지 핵심 성장 요인/리스크 요인
}

export interface RecommendationTrendCounts {
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}

export interface OverseasConsensusSummary {
  currency: Currency;
  currentPrice: number | null;
  averageTargetPrice: number | null;
  highTargetPrice: number | null;
  lowTargetPrice: number | null;
  analystCount: number | null;
  recommendationKey: string | null;
  recommendationTrend: RecommendationTrendCounts | null;
}

export interface StockConsensus {
  ticker: string;
  reports: AnalystReport[];
  aiAnalysis: ConsensusAiReport | null; // 스몰캡 등 리포트 부족 시 null 처리
  isOverseas?: boolean; // 해외 상장 종목(Yahoo quoteSummary 기반 글로벌 컨센서스) 여부
  overseasSummary?: OverseasConsensusSummary | null; // 해외 종목 정량 컨센서스 요약
  isOverseasUnsupported?: boolean; // 하위 호환용(데이터 미제공 시)
}

/** 해외 컨센서스 정량 데이터 기반 투자의견 평점(1.0~5.0) 산출 */
export function calculateOverseasConsensusScore(summary: OverseasConsensusSummary): number {
  const trend = summary.recommendationTrend;
  if (trend) {
    const total = trend.strongBuy + trend.buy + trend.hold + trend.sell + trend.strongSell;
    if (total > 0) {
      const weighted =
        trend.strongBuy * 5.0 +
        trend.buy * 4.0 +
        trend.hold * 2.5 +
        trend.sell * 1.5 +
        trend.strongSell * 1.0;
      return Math.round((weighted / total) * 10) / 10;
    }
  }
  const key = (summary.recommendationKey ?? "").toLowerCase();
  if (key === "strong_buy") return 4.8;
  if (key === "buy") return 4.0;
  if (key === "hold") return 2.5;
  if (key === "underperform" || key === "sell") return 1.5;
  if (key === "strong_sell") return 1.0;
  return 3.0;
}
