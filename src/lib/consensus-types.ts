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

export interface OverseasEarningsRevision {
  period: string; // 예: "0q" (현재 분기)
  earningsGrowthPercent: number | null; // 분기 예상 이익 성장률 (%)
  upLast30days: number; // 최근 30일 EPS 상향 조정 건수
  downLast30days: number; // 최근 30일 EPS 하향 조정 건수
}

export interface TwseMonthlyRevenue {
  yearMonth: string; // "2026-10" (ROC 11510 -> 서기 변환)
  reportDate: string | null; // "2026-11-17"
  companyCode: string; // "2330"
  companyName: string; // "台積電"
  industry: string | null; // "半導體業"
  revenueThousandTwd: number; // 당월 매출 (천 TWD)
  momPercent: number | null; // 전월 대비 증감률 (%)
  yoyPercent: number | null; // 전년 동월 대비 증감률 (%)
  cumulativeRevenueThousandTwd: number | null; // 당해 누적 매출 (천 TWD)
  cumulativeYoyPercent: number | null; // 누적 전년 대비 증감률 (%)
  note: string | null; // 기업 공식 비고 (備註)
}

export interface TdnetDisclosure {
  id: string;
  pubDate: string; // YYYY-MM-DD
  companyName: string;
  category: string; // 예: "실적(결산)", "자사주·주주환원", "배당", "가이던스 수정", "적시공시"
  title: string; // 한국어 번역 제목 (실패 시 일본어 원제)
  originalTitle: string; // 일본어 원제
  documentUrl: string | null; // TDnet 공식 PDF 링크
  markets: string | null; // 예: "東名"
}

export interface CnAnnouncement {
  id: string;
  noticeDate: string; // YYYY-MM-DD
  category: string; // 예: "실적공시", "배당·분배", "이사회 결의", "자사주·지분변동", "기업공시"
  title: string; // 한국어 번역 제목 (실패 시 중국어 원제)
  originalTitle: string; // 중국어 원제
  detailUrl: string | null; // 공시 원문 페이지 링크
}

export interface TwseDividendInfo {
  fiscalYear: number; // 서기 연도 (예: 2026)
  periodLabel: string; // 예: "제3분기", "연간"
  decisionStatus: string; // 예: "이사회 결의", "주주총회 확정"
  boardDate: string | null; // YYYY-MM-DD
  cashDividendPerShare: number; // 주당 현금배당 합계 (TWD)
  stockDividendPerShare: number; // 주당 주식배당 합계 (원/주)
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
  earningsRevision?: OverseasEarningsRevision | null;
}

export interface StockConsensus {
  ticker: string;
  reports: AnalystReport[];
  aiAnalysis: ConsensusAiReport | null; // 스몰캡 등 리포트 부족 시 null 처리
  isOverseas?: boolean; // 해외 상장 종목(Yahoo quoteSummary 기반 글로벌 컨센서스) 여부
  overseasSummary?: OverseasConsensusSummary | null; // 해외 종목 정량 컨센서스 요약
  twseMonthlyRevenue?: TwseMonthlyRevenue | null; // 대만 TWSE 공식 월별 매출 공시
  twseDividend?: TwseDividendInfo | null; // 대만 TWSE 공식 배당 공시
  tdnetDisclosures?: TdnetDisclosure[]; // 일본 도쿄증권거래소(TDnet) 적시공시
  cnAnnouncements?: CnAnnouncement[]; // 중국 상해·심천 거래소 기업 공식 공시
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
