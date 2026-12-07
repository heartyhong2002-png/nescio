"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { memo, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import BriefingErrorState from "@/components/BriefingErrorState";
import { BriefingFeedbackBar } from "@/components/BriefingFeedbackBar";
import { CauseCardButton } from "@/components/CauseCard";
import CauseDetailView from "@/components/CauseDetailView";
import { CompanyProfileCard } from "@/components/CompanyProfileCard";
import { GlossaryText } from "@/components/GlossaryText";
import PriceChart from "@/components/PriceChart";
import { StockConsensusCard } from "@/components/StockConsensusCard";
import { StockMultiSignalCard } from "@/components/StockMultiSignalCard";
import { ValueChainCard } from "@/components/ValueChainCard";
import {
  COUNTRY_FILTERS,
  changeArrow,
  changeEmoji,
  changeDirection,
  formatMarketCap,
  formatMultiple,
  formatPercent,
  formatPriceWithUnit,
  getMarketBadgeLabel,
  getStockCountry,
  inferMarketFromTicker,
  isOverseasStockTicker,
  type CountryCode,
} from "@/lib/format";
import type { Price, Stock, Valuation, ValuationInterpretation } from "@/lib/types";
import { saveLastViewedStock } from "@/lib/last-stock";
import { useStockBriefing } from "@/lib/use-briefing";
import { useStockSummary } from "@/lib/use-summary";
import { useWatchlist } from "@/lib/storage";

const RANGES = ["1일", "1주", "1개월", "1년"];
const SECTION_TABS = [
  { id: "sec-briefing", label: "오늘 브리핑" },
  { id: "sec-profile", label: "기업·밸류체인" },
  { id: "sec-signals", label: "6대 시그널" },
  { id: "sec-consensus", label: "컨센서스·공시" },
] as const;

type StockSectionId = (typeof SECTION_TABS)[number]["id"];

function StockBriefingContent() {
  const params = useParams<{ ticker: string }>();
  const searchParams = useSearchParams();
  const ticker = params.ticker;
  const name = searchParams.get("name") ?? undefined;

  // 시세/차트/재무지표는 빠른 경로(summary)로 먼저 그리고,
  // AI 브리핑(원인 분석·쩐형 코멘트)은 느린 경로(briefing)로 따로 불러와 해당 영역만 갱신한다.
  const { summary, loading: summaryLoading, error: summaryError } = useStockSummary(ticker, name);
  const { analysis, loading: briefingLoading, loadingMessage, error: briefingError, refresh } = useStockBriefing(
    ticker,
    name,
  );
  const { watchlist, has, toggle, loading: watchlistLoading } = useWatchlist();
  const [selectedCauseId, setSelectedCauseId] = useState<string | null>(null);
  const [watchlistCountry, setWatchlistCountry] = useState<CountryCode>("ALL");
  const [range, setRange] = useState(0);
  const [activeSection, setActiveSection] = useState<StockSectionId>("sec-briefing");
  const handleRangeChange = useCallback((newRange: string) => {
    const index = RANGES.indexOf(newRange);
    if (index >= 0) setRange(index);
  }, []);

  const displayName = summary?.stock.name ?? analysis?.stock.name ?? name ?? ticker;
  const effectiveStock: Stock = summary?.stock ?? {
    name: displayName,
    ticker,
    market: inferMarketFromTicker(ticker) ?? "KOSPI",
  };
  const effectivePrice: Price | null = summary?.price ?? analysis?.price ?? null;
  const causes = analysis?.briefing.causes ?? [];
  const selectedCause = causes.find((cause) => cause.id === selectedCauseId) ?? causes[0] ?? null;
  const inWatchlist = has(ticker);
  const overseas = isOverseasStockTicker(ticker);

  const countryTabs = useMemo(() => {
    const counts = new Map<Exclude<CountryCode, "ALL">, number>();
    for (const item of watchlist) {
      const code = getStockCountry(item.market, item.ticker);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return COUNTRY_FILTERS.filter((f) => f.code === "ALL" || counts.has(f.code)).map((f) => ({
      ...f,
      count: f.code === "ALL" ? watchlist.length : counts.get(f.code) ?? 0,
    }));
  }, [watchlist]);

  const activeWatchlistCountry: CountryCode =
    watchlistCountry === "ALL" || countryTabs.some((t) => t.code === watchlistCountry) ? watchlistCountry : "ALL";

  const filteredWatchlist = useMemo(
    () =>
      activeWatchlistCountry === "ALL"
        ? watchlist
        : watchlist.filter((item) => getStockCountry(item.market, item.ticker) === activeWatchlistCountry),
    [watchlist, activeWatchlistCountry],
  );

  useEffect(() => {
    if (!ticker) return;
    saveLastViewedStock({ ticker, name: displayName });
  }, [ticker, displayName]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const elements = SECTION_TABS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id as StockSectionId);
        }
      },
      { rootMargin: "-140px 0px -55% 0px", threshold: 0 },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ticker, summaryError, effectivePrice]);

  return (
    <AppShell variant="intelligence">
      <div className="stock-intelligence">
      <div className="back-row stock-back-row">
        <Link href="/">← 브리핑 목록</Link>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <Link
            href={`/compare?tickers=${encodeURIComponent(ticker)}`}
            className="intel-card-link"
          >
            ⚖️ 다른 종목과 비교
          </Link>
          <button
            className={inWatchlist ? undefined : "muted"}
            disabled={watchlistLoading}
            onClick={() => toggle({ name: displayName, ticker, market: summary?.stock.market ?? "KOSPI" })}
          >
            {watchlistLoading ? "관심종목 확인 중…" : inWatchlist ? "★ 관심종목에 담김" : "☆ 관심종목 담기"}
          </button>
        </div>
      </div>

      {watchlist.length > 0 && (
        <section className="stock-watchlist-bar" aria-label="국가별 관심종목 빠른 전환">
          <div className="country-filter-row" role="tablist" aria-label="관심종목 국가 필터">
            {countryTabs.map((tabItem) => {
              const active = activeWatchlistCountry === tabItem.code;
              return (
                <button
                  key={tabItem.code}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`country-filter-pill${active ? " active" : ""}`}
                  onClick={() => setWatchlistCountry(tabItem.code)}
                >
                  <span>{tabItem.label}</span>
                  <small>{tabItem.count}</small>
                </button>
              );
            })}
          </div>
          <div className="stock-watchlist-chips">
            {filteredWatchlist.map((item) => {
              const isCurrent = item.ticker.toUpperCase() === ticker.toUpperCase();
              return (
                <Link
                  key={item.ticker}
                  href={`/stock/${encodeURIComponent(item.ticker)}?name=${encodeURIComponent(item.name)}`}
                  className={`stock-watchlist-chip${isCurrent ? " active" : ""}`}
                  aria-current={isCurrent ? "page" : undefined}
                >
                  <span>{item.name}</span>
                  <small>{item.ticker}</small>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {summaryError && !effectivePrice && (
        <div className="error-box" style={{ marginBottom: 16 }}>{summaryError}</div>
      )}

      {(!summaryError || effectivePrice) && (
        <div className="stock-layout">
          <div className="stock-main-column">
            <StockHeader
              stock={effectiveStock}
              price={effectivePrice}
              priceLoading={summaryLoading && !effectivePrice}
              oneLiner={analysis?.briefing.oneLiner}
              range={range}
              onRangeChange={handleRangeChange}
            />

            <nav className="stock-section-nav" aria-label="종목 상세 섹션 바로가기">
              {SECTION_TABS.map((sec) => {
                const isActive = activeSection === sec.id;
                return (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    className={`stock-section-nav-item${isActive ? " active" : ""}`}
                    aria-current={isActive ? "location" : undefined}
                    onClick={() => setActiveSection(sec.id)}
                  >
                    {sec.label}
                  </a>
                );
              })}
            </nav>

            <div id="sec-briefing" className="stock-section-heading stock-section-anchor">
              <span>오늘의 변동 요인</span>
              <small>
                {overseas
                  ? "현지 시세·글로벌 뉴스·환율 흐름을 종합해 정리했어요"
                  : "뉴스·수급·공시·컨센서스·기술적 지표·업종 흐름을 종합해 정리했어요"}
              </small>
            </div>
            {analysis?.briefing.provenance && !briefingLoading && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  fontSize: 11,
                  color: "var(--muted)",
                  marginBottom: 12,
                }}
                aria-label="브리핑 데이터 출처 및 기준 시각"
              >
                <span>시세: {analysis.briefing.provenance.priceSource}</span>
                <span>·</span>
                <span>분석 뉴스 {analysis.briefing.provenance.newsCount}건</span>
                {analysis.briefing.provenance.hasPrimaryDisclosures && (
                  <>
                    <span>·</span>
                    <span>1차 공시·자료 반영</span>
                  </>
                )}
                {analysis.briefing.provenance.hasMultiSignals && (
                  <>
                    <span>·</span>
                    <span>6대 시그널 반영</span>
                  </>
                )}
                <span>·</span>
                <span>
                  {new Date(analysis.briefing.provenance.verifiedAt).toLocaleTimeString("ko-KR", {
                    timeZone: "Asia/Seoul",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  기준
                </span>
              </div>
            )}
            {briefingLoading ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 26 }}>
                <div className="muted" style={{ fontSize: 13 }}>
                  {loadingMessage}
                </div>
                <div className="skeleton" style={{ height: 96, borderRadius: 14 }} />
              </div>
            ) : briefingError ? (
              <BriefingErrorState onRetry={refresh} />
            ) : causes.length === 0 ? (
              <div className="note-box" style={{ marginBottom: 24 }}>
                뚜렷한 원인을 찾지 못했어요.
              </div>
            ) : (
              <div className="cause-picker" style={{ marginBottom: 26 }}>
                {causes.map((cause) => (
                  <CauseCardButton
                    key={cause.id}
                    cause={cause}
                    active={selectedCause?.id === cause.id}
                    onClick={() => setSelectedCauseId(cause.id)}
                  />
                ))}
              </div>
            )}

            <MetricsRow stock={effectiveStock} price={effectivePrice} />

            {briefingLoading && (
              <div className="note-box" style={{ marginTop: 8 }}>
                <div className="eyebrow" style={{ marginBottom: 6 }}>
                  AI가 정리하는 중
                </div>
                <div className="skeleton" style={{ height: 48, borderRadius: 10 }} />
              </div>
            )}

            {analysis?.briefing.aiComment && (
              <div className="note-box" style={{ marginTop: 8 }}>
                <div className="eyebrow" style={{ marginBottom: 6 }}>
                  AI가 정리해줬어요
                </div>
                <div style={{ fontSize: 12.5, lineHeight: 1.65, whiteSpace: "pre-line" }}>
                  <GlossaryText text={analysis.briefing.aiComment} />
                </div>
                <BriefingFeedbackBar
                  key={`${ticker}-${analysis.generatedAt}`}
                  ticker={ticker}
                  stockName={displayName}
                  generatedAt={analysis.generatedAt}
                />
              </div>
            )}

            {/* 기업 개요 · 수익 모델 · 주력 제품 */}
            <div id="sec-profile" className="stock-section-anchor">
              <CompanyProfileCard ticker={ticker} name={displayName} />

              {/* 글로벌 밸류체인 · 관련 종목 */}
              <ValueChainCard ticker={ticker} />
            </div>

            {/* 6대 다차원 종목 분석 시그널 (국내: 수급·공시·컨센서스 / 해외: 글로벌 기관수급·공시·피어·리스크) */}
            <div id="sec-signals" className="stock-section-anchor">
              <StockMultiSignalCard ticker={ticker} />
            </div>

            {/* 전문가 / 월가 IB 컨센서스 (비동기 로딩) */}
            <div id="sec-consensus" className="stock-section-anchor">
              <StockConsensusCard ticker={ticker} />
            </div>
          </div>

          <aside className="stock-aside">
            {selectedCause && analysis ? (
              <CauseDetailView analysis={analysis} cause={selectedCause} />
            ) : (
              <div className="muted" style={{ fontSize: 13 }}>
                {briefingLoading ? "원인 분석하는 중…" : "원인 데이터가 없어요."}
              </div>
            )}
          </aside>
        </div>
      )}
      </div>
    </AppShell>
  );
}

const StockHeader = memo(function StockHeader({
  stock,
  price,
  priceLoading = false,
  oneLiner,
  range,
  onRangeChange,
}: {
  stock: Stock;
  price: Price | null;
  priceLoading?: boolean;
  oneLiner?: string;
  range: number;
  onRangeChange: (range: string) => void;
}) {
  const direction = changeDirection(price?.changeRate ?? null);
  return (
    <>
      <section className="stock-price-hero">
        <div className="stock-identity">
          <div className="eyebrow">STOCK ANALYSIS · {stock.ticker}</div>
          <div className="stock-name-row">
            <h1>{stock.name}</h1>
            <span>{getMarketBadgeLabel(stock.market, stock.ticker)}</span>
          </div>
          <div className="stock-price-row">
            {price ? (
              <>
                <strong>{formatPriceWithUnit(price.close, price.currency)}</strong>
                <span className={`price-${direction}`}>
                  {changeArrow(price.changeRate)}
                  {price.changeRate !== null ? ` ${Math.abs(price.changeRate).toFixed(2)}%` : " 데이터 없음"}
                  {changeEmoji(price.changeRate)}
                </span>
              </>
            ) : priceLoading ? (
              <div className="skeleton" style={{ width: 180, height: 34, borderRadius: 10 }} />
            ) : (
              <strong>—</strong>
            )}
          </div>
        </div>
        <div className="stock-hero-note">실시간 시세와 차트를 먼저 확인한 뒤, 아래에서 움직인 이유를 살펴보세요.</div>
      </section>

      <div className="stock-chart-shell">
        <div className="stock-chart-heading"><span>주가와 거래량 흐름</span><small>실제 시세로 가격·거래량·이동평균을 비교해요</small></div>
        <PriceChart
          key={`${stock.ticker}-${RANGES[range]}`}
          ticker={stock.ticker}
          range={RANGES[range]}
          onRangeChange={onRangeChange}
          height={400}
        />
      </div>

      {oneLiner && (
        <div className="stock-oneliner">
          <div className="eyebrow" style={{ marginBottom: 6 }}>
            오늘 한 줄
          </div>
          <div style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.6 }}>
            <GlossaryText text={oneLiner} />
          </div>
        </div>
      )}
    </>
  );
});

// KIS 레이트리밋(특히 서버리스에서 라우트별로 토큰 캐시가 안 겹치는 문제)은 대부분 몇 초 안에
// 풀린다. PriceChart와 동일한 패턴으로, retryable 신호를 받으면 바로 포기하지 않고 잠깐 뒤 다시 부른다.
const VALUATION_MAX_RETRIES = 4;
const VALUATION_RETRY_DELAYS_MS = [1200, 2500, 4500, 7000];

function useValuation(ticker: string) {
  const [valuation, setValuation] = useState<Valuation | null>(null);

  useEffect(() => {
    if (!ticker) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const load = async (attempt: number) => {
      try {
        const response = await fetch(`/api/valuation?ticker=${encodeURIComponent(ticker)}`);
        const data = await response.json();
        if (cancelled) return;

        if (data.retryable && !data.valuation && attempt < VALUATION_MAX_RETRIES) {
          timers.push(setTimeout(() => load(attempt + 1), VALUATION_RETRY_DELAYS_MS[attempt] ?? 7000));
          return;
        }
        if (response.ok) setValuation(data.valuation);
      } catch {
        /* 지표는 부가 정보라 실패해도 조용히 대시(—) 유지 */
      }
    };

    load(0);
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [ticker]);

  return valuation;
}

// 지표 숫자가 들어오면 초보자용 한 줄 해설을 한 번 받아온다. 실패해도 조용히 숨긴다.
function useValuationInterpretation(stock: Stock, price: Price | null, valuation: Valuation | null) {
  const [interpretation, setInterpretation] = useState<ValuationInterpretation | null>(null);
  const [settled, setSettled] = useState(false);

  const marketCap = valuation?.marketCap ?? price?.marketCap ?? null;
  const ready =
    valuation !== null &&
    (valuation.per !== null || valuation.pbr !== null || valuation.dividendYield !== null || marketCap !== null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    fetch("/api/valuation/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stock: { name: stock.name, ticker: stock.ticker },
        metrics: {
          per: valuation?.per ?? null,
          pbr: valuation?.pbr ?? null,
          dividend: valuation?.dividendYield ?? null,
          marketCap,
        },
        currentPrice: { close: price?.close ?? null, changeRate: price?.changeRate ?? null },
      }),
    })
      .then(async (response) => {
        const data = await response.json();
        if (!cancelled && response.ok) setInterpretation(data.interpretation);
      })
      .catch(() => {
        /* 해설은 부가 정보라 실패해도 조용히 카드만 보여준다 */
      })
      .finally(() => {
        if (!cancelled) setSettled(true);
      });
    return () => {
      cancelled = true;
    };
    // valuation 객체가 새로 만들어질 때마다(=지표 로드 완료) 한 번만 돌면 된다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, stock.ticker]);

  return { interpretation, loading: ready && !settled };
}

const MetricsRow = memo(function MetricsRow({ stock, price }: { stock: Stock; price: Price | null }) {
  const valuation = useValuation(stock.ticker);
  const { interpretation, loading } = useValuationInterpretation(stock, price, valuation);

  const metrics = [
    { key: "per" as const, label: "PER", value: formatMultiple(valuation?.per ?? null) },
    { key: "pbr" as const, label: "PBR", value: formatMultiple(valuation?.pbr ?? null) },
    { key: "dividend" as const, label: "배당수익률", value: formatPercent(valuation?.dividendYield ?? null) },
    { key: "marketCap" as const, label: "시가총액", value: formatMarketCap(valuation?.marketCap ?? price?.marketCap ?? null, price?.currency) },
  ];

  return (
    <>
      <div className="stock-section-heading">
        <span>핵심 지표</span>
        <small>회사 규모와 밸류에이션을 한눈에</small>
      </div>
      <div className="grid-cards cols-4" style={{ gap: 10, marginBottom: interpretation ? 14 : 24 }}>
        {metrics.map(({ label, value }) => (
          <div key={label} className="metric-tile">
            <div className="metric-label">
              <GlossaryText text={label} />
            </div>
            <div className="metric-value">{value}</div>
          </div>
        ))}
      </div>

      {loading && !interpretation && (
        <div className="muted" style={{ fontSize: 12, marginBottom: 24 }}>
          이 숫자들 쉽게 풀어보는 중…
        </div>
      )}

      {interpretation && (
        <div className="note-box" style={{ marginBottom: 24 }}>
          <div className="eyebrow" style={{ marginBottom: 10 }}>
            이 숫자, 쉽게 풀면
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {metrics.map(({ key, label }) => {
              const note = interpretation[key];
              if (!note?.meaning) return null;
              return (
                <div key={key}>
                  <div style={{ fontSize: 12.5, lineHeight: 1.65 }}>
                    <b>
                      <GlossaryText text={label} />
                    </b>{" "}
                    · <GlossaryText text={note.meaning} />
                  </div>
                  {note.interpretation && (
                    <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.65, marginTop: 3 }}>
                      <GlossaryText text={note.interpretation} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
});

export default function StockBriefingPage() {
  return (
    <Suspense fallback={null}>
      <StockBriefingContent />
    </Suspense>
  );
}
