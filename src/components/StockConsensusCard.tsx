"use client";

import Link from "next/link";
import { memo, useEffect, useState } from "react";
import { GlossaryText } from "@/components/GlossaryText";
import type { StockConsensus } from "@/lib/consensus-types";
import { formatPriceWithUnit, getStockCountry, isOverseasStockTicker, isUsStockTicker } from "@/lib/format";
import { safeExternalUrl } from "@/lib/security";
import { useOnboardingProfile } from "@/lib/storage";

type ConsensusState = { ticker: string; data: StockConsensus | null; error: boolean };

function won(value: number) {
  return `${value.toLocaleString("ko-KR")}원`;
}

function formatTwdRevenueKorean(thousandTwd: number): string {
  const twd = thousandTwd * 1_000;
  if (twd >= 100_000_000) {
    return `${(twd / 100_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}억 TWD`;
  }
  if (twd >= 10_000) {
    return `${Math.round(twd / 10_000).toLocaleString("ko-KR")}만 TWD`;
  }
  return `${Math.round(twd).toLocaleString("ko-KR")} TWD`;
}

function recommendationLabel(key: string | null | undefined): string {
  const k = (key ?? "").toLowerCase();
  if (k === "strong_buy") return "강력 매수 우세";
  if (k === "buy") return "매수 우세";
  if (k === "hold") return "중립 우세";
  if (k === "underperform" || k === "sell") return "매도·비중축소";
  if (k === "strong_sell") return "강력 매도";
  return "의견 집계 중";
}

export const StockConsensusCard = memo(function StockConsensusCard({ ticker }: { ticker: string }) {
  const { profile } = useOnboardingProfile();
  const persona = profile.persona ?? "general";
  const [state, setState] = useState<ConsensusState>({ ticker: "", data: null, error: false });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(
          `/api/stock/${encodeURIComponent(ticker)}/consensus?persona=${encodeURIComponent(persona)}`,
        );
        if (!response.ok) throw new Error("컨센서스를 불러오지 못했습니다.");
        const data = (await response.json()) as StockConsensus;
        if (!cancelled) setState({ ticker, data, error: false });
      } catch {
        if (!cancelled) setState({ ticker, data: null, error: true });
      }
    }
    // 상단 메인 브리핑(/api/analyze)과 LLM API 쿼터/연결 경합을 피하기 위해 750ms 후 호출
    const timer = setTimeout(() => {
      if (!cancelled) void load();
    }, 750);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ticker, persona]);

  const current = state.ticker === ticker ? state : null;
  const overseas = current?.data?.isOverseas ?? isOverseasStockTicker(ticker);
  const usStock = isUsStockTicker(ticker);
  const overseasSummary = current?.data?.overseasSummary ?? null;
  const twseRevenue = current?.data?.twseMonthlyRevenue ?? null;
  const twseDividend = current?.data?.twseDividend ?? null;
  const tdnetDisclosures = current?.data?.tdnetDisclosures ?? [];
  const cnAnnouncements = current?.data?.cnAnnouncements ?? [];
  const earningsRevision = overseasSummary?.earningsRevision ?? null;
  const reports = current?.data?.reports ?? [];
  const analysis = current?.data?.aiAnalysis;
  const targets = reports.map((report) => report.targetPrice).filter((value): value is number => value !== null && value > 0);
  const averageTarget = targets.length ? Math.round(targets.reduce((sum, value) => sum + value, 0) / targets.length) : null;
  const latestDate = reports.map((report) => report.writeDate).sort().at(-1);
  const hasOverseasContent = Boolean(
    overseasSummary ||
      reports.length > 0 ||
      twseRevenue ||
      twseDividend ||
      tdnetDisclosures.length > 0 ||
      cnAnnouncements.length > 0,
  );

  // 해외 종목 매수/중립/매도 비율 계산
  const trend = overseasSummary?.recommendationTrend ?? null;
  const buyCount = trend ? trend.strongBuy + trend.buy : 0;
  const holdCount = trend ? trend.hold : 0;
  const sellCount = trend ? trend.sell + trend.strongSell : 0;
  const trendTotal = buyCount + holdCount + sellCount;
  const buyPct = trendTotal > 0 ? Math.round((buyCount / trendTotal) * 100) : 0;
  const holdPct = trendTotal > 0 ? Math.round((holdCount / trendTotal) * 100) : 0;
  const sellPct = trendTotal > 0 ? Math.max(0, 100 - buyPct - holdPct) : 0;

  return (
    <section className="stock-consensus-panel" aria-labelledby="stock-consensus-title">
      <div className="stock-consensus-head">
        <div>
          <h2 id="stock-consensus-title">
            {overseas ? "글로벌 애널리스트 컨센서스" : "증권사 리서치 컨센서스"}
          </h2>
          <p>
            {overseas
              ? "글로벌·현지 애널리스트의 목표가와 투자의견 분포를 모았어요"
              : "공개된 증권사 리포트의 목표가와 의견을 모았어요"}
          </p>
        </div>
        {overseas && overseasSummary?.analystCount ? (
          <span className="stock-consensus-updated">애널리스트 {overseasSummary.analystCount}명 참여</span>
        ) : (
          latestDate && <span className="stock-consensus-updated">최근 {latestDate} 발간</span>
        )}
      </div>

      {!current ? (
        <div className="stock-consensus-loading" role="status" aria-label="컨센서스 불러오는 중">
          <div className="skeleton" /><div className="skeleton" /><div className="skeleton" />
        </div>
      ) : current.error ? (
        <div className="stock-consensus-state" role="status">컨센서스 정보를 불러오지 못했어요. 잠시 후 다시 확인해 주세요.</div>
      ) : overseas ? (
        !hasOverseasContent ? (
          <div className="stock-consensus-state" role="status">아직 집계된 글로벌 애널리스트 컨센서스 데이터가 없어요.</div>
        ) : (
          <>
            {overseasSummary && (
              <div className="stock-consensus-summary">
                <div>
                  <span>평균 목표가</span>
                  <strong>{formatPriceWithUnit(overseasSummary.averageTargetPrice, overseasSummary.currency)}</strong>
                  <small>
                    {analysis && overseasSummary.averageTargetPrice !== null && overseasSummary.currentPrice !== null
                      ? `현재가 대비 ${analysis.upsidePercent >= 0 ? `+${analysis.upsidePercent}%` : `${analysis.upsidePercent}%`}`
                      : "현지 통화 기준"}
                  </small>
                </div>
                <div>
                  <span>목표가 범위</span>
                  <strong>
                    {overseasSummary.lowTargetPrice !== null && overseasSummary.highTargetPrice !== null
                      ? `${formatPriceWithUnit(overseasSummary.lowTargetPrice, overseasSummary.currency)}–${formatPriceWithUnit(overseasSummary.highTargetPrice, overseasSummary.currency)}`
                      : "—"}
                  </strong>
                  <small>최저–최고 목표가</small>
                </div>
                <div>
                  <span>참여 애널리스트</span>
                  <strong>{overseasSummary.analystCount !== null ? `${overseasSummary.analystCount}명` : "—"}</strong>
                  <small>{recommendationLabel(overseasSummary.recommendationKey)}</small>
                </div>
                <div>
                  <span>컨센서스 평점</span>
                  <strong>{analysis ? `${analysis.consensusScore.toFixed(1)} / 5.0` : "—"}</strong>
                  <small>글로벌 의견 종합</small>
                </div>
              </div>
            )}

            {trendTotal > 0 && (
              <div className="stock-consensus-dist" aria-label="애널리스트 투자의견 분포">
                <div className="stock-consensus-dist-head">
                  <strong>매수 · 중립 · 매도 의견 분포</strong>
                  <span>총 {trendTotal}건 기준</span>
                </div>
                <div className="stock-consensus-dist-bar" role="img" aria-label={`매수 ${buyPct}%, 중립 ${holdPct}%, 매도 ${sellPct}%`}>
                  {buyCount > 0 && <div className="buy" style={{ width: `${buyPct}%` }} />}
                  {holdCount > 0 && <div className="hold" style={{ width: `${holdPct}%` }} />}
                  {sellCount > 0 && <div className="sell" style={{ width: `${sellPct}%` }} />}
                </div>
                <div className="stock-consensus-dist-legend">
                  <span><i className="buy" />매수 {buyCount}명 ({buyPct}%)</span>
                  <span><i className="hold" />중립 {holdCount}명 ({holdPct}%)</span>
                  <span><i className="sell" />매도 {sellCount}명 ({sellPct}%)</span>
                </div>
              </div>
            )}

            {earningsRevision && (
              <div className="stock-consensus-dist" aria-label="최근 30일 실적 추정치 변화">
                <div className="stock-consensus-dist-head">
                  <strong>최근 30일 애널리스트 실적 추정치 변화</strong>
                  <span>
                    상향 {earningsRevision.upLast30days}건 · 하향 {earningsRevision.downLast30days}건
                    {earningsRevision.earningsGrowthPercent !== null
                      ? ` · 분기 이익 성장 전망 ${earningsRevision.earningsGrowthPercent >= 0 ? `+${earningsRevision.earningsGrowthPercent}%` : `${earningsRevision.earningsGrowthPercent}%`}`
                      : ""}
                  </span>
                </div>
              </div>
            )}

            {twseRevenue && (
              <div className="stock-consensus-dist" aria-label="대만증권거래소 공식 월별 매출 공시">
                <div className="stock-consensus-dist-head">
                  <strong>TWSE 공식 월별 매출 ({twseRevenue.yearMonth})</strong>
                  <span>대만증권거래소 1차 공시</span>
                </div>
                <div className="stock-consensus-summary" style={{ marginTop: "8px", marginBottom: 0 }}>
                  <div>
                    <span>당월 매출</span>
                    <strong>{formatTwdRevenueKorean(twseRevenue.revenueThousandTwd)}</strong>
                    <small>{twseRevenue.reportDate ? `${twseRevenue.reportDate} 공시` : "공식 집계"}</small>
                  </div>
                  <div>
                    <span>전월 대비 (MoM)</span>
                    <strong>
                      {twseRevenue.momPercent !== null
                        ? `${twseRevenue.momPercent >= 0 ? `+${twseRevenue.momPercent.toFixed(1)}%` : `${twseRevenue.momPercent.toFixed(1)}%`}`
                        : "—"}
                    </strong>
                    <small>직전 월 대비</small>
                  </div>
                  <div>
                    <span>전년 동월 (YoY)</span>
                    <strong>
                      {twseRevenue.yoyPercent !== null
                        ? `${twseRevenue.yoyPercent >= 0 ? `+${twseRevenue.yoyPercent.toFixed(1)}%` : `${twseRevenue.yoyPercent.toFixed(1)}%`}`
                        : "—"}
                    </strong>
                    <small>전년 같은 달 대비</small>
                  </div>
                  <div>
                    <span>연간 누적 YoY</span>
                    <strong>
                      {twseRevenue.cumulativeYoyPercent !== null
                        ? `${twseRevenue.cumulativeYoyPercent >= 0 ? `+${twseRevenue.cumulativeYoyPercent.toFixed(1)}%` : `${twseRevenue.cumulativeYoyPercent.toFixed(1)}%`}`
                        : "—"}
                    </strong>
                    <small>당해 누적 매출 성장률</small>
                  </div>
                </div>
                {twseRevenue.note && (
                  <p style={{ marginTop: "8px", fontSize: "0.82rem", opacity: 0.85 }}>
                    공시 비고: {twseRevenue.note}
                  </p>
                )}
              </div>
            )}

            {twseDividend && (
              <div className="stock-consensus-dist" aria-label="대만증권거래소 공식 배당 공시">
                <div className="stock-consensus-dist-head">
                  <strong>TWSE 공식 배당 ({twseDividend.fiscalYear}년 {twseDividend.periodLabel})</strong>
                  <span>
                    {twseDividend.decisionStatus}
                    {twseDividend.boardDate ? ` · ${twseDividend.boardDate}` : ""}
                  </span>
                </div>
                <div className="stock-consensus-dist-legend">
                  <span>주당 현금배당 {twseDividend.cashDividendPerShare} TWD</span>
                  {twseDividend.stockDividendPerShare > 0 && (
                    <span>주당 주식배당 {twseDividend.stockDividendPerShare}</span>
                  )}
                </div>
              </div>
            )}

            {reports.length > 0 && (
              <div className="stock-consensus-reports" aria-label={usStock ? "월가 IB 투자의견 이력" : "현지 증권사 리포트 목록"}>
                {reports.map((report) => {
                  const href = safeExternalUrl(report.attachUrl);
                  const rowCurrency = overseasSummary?.currency ?? (usStock ? "USD" : "CNY");
                  const rowContent = (
                    <>
                      <div className="stock-consensus-firm">
                        <strong>{report.brokerName}</strong>
                        <span>{report.writeDate}</span>
                      </div>
                      <div className="stock-consensus-copy">
                        <strong>{report.title}</strong>
                        {report.content && <p>{report.content}</p>}
                        <small>{report.opinion || "의견 미표기"}</small>
                      </div>
                      <div className="stock-consensus-target">
                        <span>목표가</span>
                        <strong>
                          {report.targetPrice
                            ? formatPriceWithUnit(report.targetPrice, rowCurrency)
                            : "미제시"}
                        </strong>
                        {report.prevTargetPrice && report.targetPrice && (
                          <small>이전 {formatPriceWithUnit(report.prevTargetPrice, rowCurrency)}</small>
                        )}
                      </div>
                      {href ? <span className="stock-consensus-open" aria-hidden="true">↗</span> : <span aria-hidden="true" />}
                    </>
                  );

                  return href ? (
                    <a
                      key={report.nid}
                      className="stock-consensus-report"
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${report.brokerName} 리포트 ${report.title} 원문 새 창에서 보기`}
                    >
                      {rowContent}
                    </a>
                  ) : (
                    <div key={report.nid} className="stock-consensus-report">
                      {rowContent}
                    </div>
                  );
                })}
              </div>
            )}

            {cnAnnouncements.length > 0 && (
              <div className="stock-consensus-reports" aria-label="중국 상장사 공식 공시 목록">
                {cnAnnouncements.map((item) => (
                  <a
                    key={item.id}
                    className="stock-consensus-report"
                    href={safeExternalUrl(item.detailUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`중국 기업 공시 ${item.title} 원문 새 창에서 보기`}
                  >
                    <div className="stock-consensus-firm">
                      <strong>{item.category}</strong>
                      <span>{item.noticeDate}</span>
                    </div>
                    <div className="stock-consensus-copy">
                      <strong>{item.title}</strong>
                      {item.originalTitle !== item.title && <p>{item.originalTitle}</p>}
                      <small>중국 상장사 공식 공시</small>
                    </div>
                    <div className="stock-consensus-target">
                      <span>원문</span>
                      <strong>공시</strong>
                    </div>
                    <span className="stock-consensus-open" aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            )}

            {tdnetDisclosures.length > 0 && (
              <div className="stock-consensus-reports" aria-label="도쿄증권거래소 적시공시 목록">
                {tdnetDisclosures.map((item) => (
                  <a
                    key={item.id}
                    className="stock-consensus-report"
                    href={safeExternalUrl(item.documentUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`TDnet 공시 ${item.title} 공식 PDF 새 창에서 보기`}
                  >
                    <div className="stock-consensus-firm">
                      <strong>{item.category}</strong>
                      <span>{item.pubDate}</span>
                    </div>
                    <div className="stock-consensus-copy">
                      <strong>{item.title}</strong>
                      {item.originalTitle !== item.title && <p>{item.originalTitle}</p>}
                      <small>도쿄증권거래소(TDnet){item.markets ? ` · ${item.markets}` : ""}</small>
                    </div>
                    <div className="stock-consensus-target">
                      <span>원문</span>
                      <strong>PDF</strong>
                    </div>
                    <span className="stock-consensus-open" aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            )}

            {analysis?.summary && (
              <div className="stock-consensus-context">
                <span aria-hidden="true" style={{ fontWeight: 700 }}>•</span>
                <div>
                  <strong>글로벌 컨센서스 AI 요약</strong>
                  <p><GlossaryText text={analysis.summary} /></p>
                  {analysis.keyDrivers.length > 0 && (
                    <div className="stock-consensus-drivers">
                      {analysis.keyDrivers.map((driver, i) => (
                        <span key={i}><GlossaryText text={driver} /></span>
                      ))}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                    <Link
                      href={`/compare?tickers=${encodeURIComponent(ticker)}`}
                      className="btn btn-ghost"
                      style={{ fontSize: 12, padding: "4px 10px" }}
                    >
                      다른 종목과 비교하기 →
                    </Link>
                    <Link
                      href={`/geopolitics?country=${encodeURIComponent(
                        (["US", "CN", "JP", "EU", "UK", "KR"].includes(getStockCountry(undefined, ticker))
                          ? getStockCountry(undefined, ticker)
                          : "US"),
                      )}`}
                      className="btn btn-ghost"
                      style={{ fontSize: 12, padding: "4px 10px" }}
                    >
                      해당 국가 정세·정책 영향 보기 →
                    </Link>
                  </div>
                </div>
              </div>
            )}
            <p className="stock-consensus-disclaimer">
              글로벌 애널리스트 목표가와 의견 분포는 Yahoo Finance 공개 집계 데이터
              {reports.length > 0 || cnAnnouncements.length > 0
                ? overseasSummary?.currency === "VND"
                  ? " 및 베트남 현지 증권사(VNDIRECT) 공개 리포트"
                  : overseasSummary?.currency === "USD"
                    ? " 및 미국 월가 IB 투자의견·목표가 변경 이력"
                    : " 및 중국 현지 증권사·기업 공식 공시(Eastmoney)"
                : ""}
              {twseRevenue || twseDividend ? " · 대만증권거래소(TWSE) 공식 공시" : ""}
              {tdnetDisclosures.length > 0 ? " · 도쿄증권거래소(TDnet) 공식 적시공시" : ""}
              이며 Nescio의 의견이나 매매 권유가 아닙니다.
            </p>
          </>
        )
      ) : current.data?.isOverseasUnsupported ? (
        <div className="stock-consensus-state" role="status">국내 상장 종목 전용 증권사 리서치 컨센서스입니다.</div>
      ) : reports.length === 0 ? (
        <div className="stock-consensus-state" role="status">아직 확인된 증권사 리포트가 없어요.</div>
      ) : (
        <>
          <div className="stock-consensus-summary">
            <div><span>평균 목표가</span><strong>{averageTarget === null ? "—" : won(averageTarget)}</strong><small>{targets.length}개 목표가 기준</small></div>
            <div><span>목표가 범위</span><strong>{targets.length ? `${won(Math.min(...targets))}–${won(Math.max(...targets))}` : "—"}</strong><small>최저–최고 목표가</small></div>
            <div><span>공개 리포트</span><strong>{reports.length}건</strong><small>현재 조회된 리포트</small></div>
            <div><span>최근 발간일</span><strong>{latestDate ?? "—"}</strong><small>증권사 표기 기준</small></div>
          </div>

          <div className="stock-consensus-reports">
            {reports.map((report) => {
              // 네이버 V2 API는 첨부 URL을 생략하는 경우가 많다. 구형 리서치 원문 경로가 현재도 유효한 fallback이다.
              const href = safeExternalUrl(report.attachUrl) ?? `https://finance.naver.com/research/company_read.naver?nid=${encodeURIComponent(report.nid)}`;
              return (
                <a key={report.nid} className="stock-consensus-report" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${report.brokerName} 리포트 ${report.title} 원문 새 창에서 보기`}>
                  <div className="stock-consensus-firm"><strong>{report.brokerName}</strong><span>{report.writeDate}</span></div>
                  <div className="stock-consensus-copy"><strong>{report.title}</strong>{report.content && <p>{report.content}</p>}<small>{report.opinion || "의견 미표기"}</small></div>
                  <div className="stock-consensus-target"><span>목표가</span><strong>{report.targetPrice ? won(report.targetPrice) : "미제시"}</strong>{report.prevTargetPrice && report.targetPrice && <small>이전 {won(report.prevTargetPrice)}</small>}</div>
                  <span className="stock-consensus-open" aria-hidden="true">↗</span>
                </a>
              );
            })}
          </div>

          {analysis?.summary && (
            <div className="stock-consensus-context">
              <span aria-hidden="true" style={{ fontWeight: 700 }}>•</span>
              <div>
                <strong>리포트 AI 요약</strong>
                <p><GlossaryText text={analysis.summary} /></p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  <Link
                    href={`/compare?tickers=${encodeURIComponent(ticker)}`}
                    className="btn btn-ghost"
                    style={{ fontSize: 12, padding: "4px 10px" }}
                  >
                    다른 종목과 비교하기 →
                  </Link>
                  <Link
                    href="/geopolitics?country=KR"
                    className="btn btn-ghost"
                    style={{ fontSize: 12, padding: "4px 10px" }}
                  >
                    한국 정책·거시 영향 보기 →
                  </Link>
                </div>
              </div>
            </div>
          )}
          <p className="stock-consensus-disclaimer">목표가와 의견은 각 증권사의 전망이며 Nescio의 의견이나 매매 권유가 아닙니다. 세부 가정은 리포트 원문을 확인하세요.</p>
        </>
      )}
    </section>
  );
});
