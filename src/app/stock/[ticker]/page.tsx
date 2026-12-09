"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { memo, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import BriefingErrorState from "@/components/BriefingErrorState";
import { BriefingFeedbackBar } from "@/components/BriefingFeedbackBar";
import { CauseCardButton } from "@/components/CauseCard";
import CauseDetailView from "@/components/CauseDetailView";
import CompanyLogo from "@/components/CompanyLogo";
import { CompanyProfileCard, useCompanyProfile } from "@/components/CompanyProfileCard";
import { GlossaryText } from "@/components/GlossaryText";
import PriceChart from "@/components/PriceChart";
import { StockConsensusCard } from "@/components/StockConsensusCard";
import { StockMultiSignalCard } from "@/components/StockMultiSignalCard";
import { ValueChainCard } from "@/components/ValueChainCard";
import {
  COUNTRY_FILTERS,
  changeArrow,
  changeDirection,
  formatMarketCap,
  formatMultiple,
  formatPercent,
  formatPriceWithUnit,
  getMarketBadgeLabel,
  getStockCountry,
  inferMarketFromTicker,
  type CountryCode,
} from "@/lib/format";
import type { Price, Stock, Valuation, ValuationInterpretation } from "@/lib/types";
import { saveLastViewedStock } from "@/lib/last-stock";
import { useStockBriefing } from "@/lib/use-briefing";
import { useStockSummary } from "@/lib/use-summary";
import { useOnboardingProfile, useWatchlist } from "@/lib/storage";

const RANGES = ["1일", "1주", "1개월", "1년"];

const DETAIL_TABS = [
  { id: "reason", label: "오늘의 이유" },
  { id: "company", label: "회사 · 밸류체인" },
  { id: "signals", label: "전문가 · 시그널" },
] as const;

type DetailTabId = (typeof DETAIL_TABS)[number]["id"];

function StockBriefingContentInner({
  ticker,
  name,
}: {
  ticker: string;
  name?: string;
}) {
  const { summary, loading: summaryLoading, error: summaryError } = useStockSummary(ticker, name);
  const { analysis, loading: briefingLoading, loadingMessage, error: briefingError, refresh } = useStockBriefing(
    ticker,
    name,
  );
  const profileState = useCompanyProfile(ticker, name);
  const { watchlist, has, toggle, loading: watchlistLoading } = useWatchlist();

  const [selectedCauseId, setSelectedCauseId] = useState<string | null>(null);
  const [watchlistCountry, setWatchlistCountry] = useState<CountryCode>("ALL");
  const [range, setRange] = useState(0);
  const [activeTab, setActiveTab] = useState<DetailTabId>("reason");
  const [visitedTabs, setVisitedTabs] = useState<Set<DetailTabId>>(() => new Set(["reason"]));

  const handleRangeChange = useCallback((newRange: string) => {
    const index = RANGES.indexOf(newRange);
    if (index >= 0) setRange(index);
  }, []);

  const handleTabSelect = useCallback((nextTab: DetailTabId) => {
    setActiveTab(nextTab);
    setVisitedTabs((prev) => {
      if (prev.has(nextTab)) return prev;
      const next = new Set(prev);
      next.add(nextTab);
      return next;
    });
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
  const website = profileState.data?.website ?? null;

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

  const direction = changeDirection(effectivePrice?.changeRate ?? null);

  return (
    <AppShell variant="intelligence">
      <div className="stock-intelligence">
        <div className="back-row stock-back-row">
          <Link href="/">← 브리핑</Link>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <Link href={`/compare?tickers=${encodeURIComponent(ticker)}`} className="intel-card-link">
              종목 비교
            </Link>
            <button
              type="button"
              className={`pill ${inWatchlist ? "filled" : ""}`}
              disabled={watchlistLoading}
              onClick={() => toggle({ name: displayName, ticker, market: summary?.stock.market ?? effectiveStock.market })}
            >
              {watchlistLoading ? "확인 중" : inWatchlist ? "관심종목 담김" : "+ 관심종목 담기"}
            </button>
          </div>
        </div>

        {watchlist.length > 0 && (
          <section className="stock-watchlist-bar" aria-label="내 관심종목 빠른 전환">
            {countryTabs.length > 2 && (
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
            )}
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
          <div className="error-box" style={{ marginBottom: 16 }}>
            {summaryError}
          </div>
        )}

        {(!summaryError || effectivePrice) && (
          <>
            {/* 상단 핵심 요약 + 차트 */}
            <StockHeader
              stock={effectiveStock}
              homepage={website}
              price={effectivePrice}
              priceLoading={summaryLoading && !effectivePrice}
              oneLiner={analysis?.briefing.oneLiner}
              oneLinerLoading={briefingLoading && !analysis?.briefing.oneLiner}
              range={range}
              onRangeChange={handleRangeChange}
            />

            {/* Sticky 요약 + 3탭 전환 바 */}
            <div className="stock-sticky-tabs">
              <div className="stock-sticky-summary">
                <CompanyLogo name={displayName} ticker={effectiveStock.ticker} homepage={website} size={28} />
                <strong>{displayName}</strong>
                {effectivePrice && (
                  <span className={`price-${direction} tabular-nums`}>
                    {formatPriceWithUnit(effectivePrice.close, effectivePrice.currency)}{" "}
                    ({changeArrow(effectivePrice.changeRate)}{" "}
                    {effectivePrice.changeRate !== null ? `${Math.abs(effectivePrice.changeRate).toFixed(2)}%` : "—"})
                  </span>
                )}
              </div>

              <div className="segmented-tabs" role="tablist" aria-label="종목 상세 탐색 탭">
                {DETAIL_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`tabpanel-${tab.id}`}
                      className={`segmented-tab${isActive ? " active" : ""}`}
                      onClick={() => handleTabSelect(tab.id)}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 탭 1: 오늘의 이유 */}
            <div id="tabpanel-reason" role="tabpanel" hidden={activeTab !== "reason"}>
              <div className="stock-reason-grid">
                <div className="stock-main-column">
                  <div className="stock-section-heading" style={{ marginBottom: 14 }}>
                    <span>오늘의 변동 요인</span>
                    <small>핵심 뉴스와 수급, 지표 흐름을 짚어드려요</small>
                  </div>

                  {briefingLoading ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
                      <div className="muted" style={{ fontSize: 13 }}>
                        {loadingMessage}
                      </div>
                      <div className="skeleton" style={{ height: 108, borderRadius: 16 }} />
                    </div>
                  ) : briefingError ? (
                    <BriefingErrorState onRetry={refresh} />
                  ) : causes.length === 0 ? (
                    <div className="note-box" style={{ marginBottom: 24 }}>
                      뚜렷한 원인을 찾지 못했어요.
                    </div>
                  ) : (
                    <div className="cause-picker" style={{ marginBottom: 24 }}>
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

                  {analysis?.briefing.aiComment && (
                    <div className="intel-card" style={{ marginTop: 0, marginBottom: 24 }}>
                      <div className="eyebrow" style={{ marginBottom: 8 }}>
                        AI 브리핑 정리
                      </div>
                      <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: "pre-line", color: "var(--ink-soft)" }}>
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

                  {briefingLoading && !analysis?.briefing.aiComment && (
                    <div className="intel-card" style={{ marginTop: 0, marginBottom: 24 }}>
                      <div className="eyebrow" style={{ marginBottom: 8 }}>
                        AI 브리핑 정리 중
                      </div>
                      <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
                    </div>
                  )}

                  <MetricsRow stock={effectiveStock} price={effectivePrice} />

                  {analysis?.briefing.provenance && !briefingLoading && (
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>
                      시세: {analysis.briefing.provenance.priceSource} · 뉴스 {analysis.briefing.provenance.newsCount}건 ·{" "}
                      {new Date(analysis.briefing.provenance.verifiedAt).toLocaleTimeString("ko-KR", {
                        timeZone: "Asia/Seoul",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      기준
                    </div>
                  )}
                </div>

                <aside className="stock-aside">
                  {selectedCause && analysis ? (
                    <CauseDetailView analysis={analysis} cause={selectedCause} />
                  ) : (
                    <div className="muted" style={{ fontSize: 13.5 }}>
                      {briefingLoading ? "원인 분석을 정리하는 중…" : "선택된 원인 브리핑이 없어요."}
                    </div>
                  )}
                </aside>
              </div>
            </div>

            {/* 탭 2: 회사 · 밸류체인 */}
            <div id="tabpanel-company" role="tabpanel" hidden={activeTab !== "company"}>
              {visitedTabs.has("company") && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <CompanyProfileCard ticker={ticker} name={displayName} prefetched={profileState} />
                  <ValueChainCard ticker={ticker} />
                </div>
              )}
            </div>

            {/* 탭 3: 전문가 · 시그널 */}
            <div id="tabpanel-signals" role="tabpanel" hidden={activeTab !== "signals"}>
              {visitedTabs.has("signals") && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <StockMultiSignalCard ticker={ticker} />
                  <StockConsensusCard ticker={ticker} />
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

const StockHeader = memo(function StockHeader({
  stock,
  homepage,
  price,
  priceLoading = false,
  oneLiner,
  oneLinerLoading = false,
  range,
  onRangeChange,
}: {
  stock: Stock;
  homepage?: string | null;
  price: Price | null;
  priceLoading?: boolean;
  oneLiner?: string;
  oneLinerLoading?: boolean;
  range: number;
  onRangeChange: (range: string) => void;
}) {
  const direction = changeDirection(price?.changeRate ?? null);
  return (
    <>
      <section className="stock-price-hero">
        <div className="stock-hero-top">
          <div className="stock-identity">
            <CompanyLogo name={stock.name} ticker={stock.ticker} homepage={homepage} size={52} />
            <div style={{ minWidth: 0 }}>
              <div className="stock-name-row">
                <h1>{stock.name}</h1>
                <span className="stock-market-tag">
                  {getMarketBadgeLabel(stock.market, stock.ticker)} · {stock.ticker}
                </span>
              </div>
              <div className="stock-price-row tabular-nums">
                {price ? (
                  <>
                    <strong>{formatPriceWithUnit(price.close, price.currency)}</strong>
                    <span className={`price-${direction}`}>
                      {changeArrow(price.changeRate)}
                      {price.changeRate !== null ? ` ${Math.abs(price.changeRate).toFixed(2)}%` : " 데이터 없음"}
                    </span>
                  </>
                ) : priceLoading ? (
                  <div className="skeleton" style={{ width: 180, height: 34, borderRadius: 10 }} />
                ) : (
                  <strong>—</strong>
                )}
              </div>
            </div>
          </div>
        </div>

        {oneLiner ? (
          <div className="stock-hero-takeaway">
            <GlossaryText text={oneLiner} />
          </div>
        ) : oneLinerLoading ? (
          <div className="skeleton" style={{ height: 46, borderRadius: 12 }} />
        ) : null}
      </section>

      <div className="stock-chart-shell">
        <div className="stock-chart-heading">
          <span>주가 흐름</span>
          <small>시세와 거래량·이동평균선을 함께 살펴보세요</small>
        </div>
        <PriceChart
          key={`${stock.ticker}-${RANGES[range]}`}
          ticker={stock.ticker}
          range={RANGES[range]}
          onRangeChange={onRangeChange}
          height={340}
        />
      </div>
    </>
  );
});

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
        /* 지표는 부가 정보라 실패해도 대시 유지 */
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

function useValuationInterpretation(stock: Stock, price: Price | null, valuation: Valuation | null) {
  const { profile } = useOnboardingProfile();
  const persona = profile.persona ?? "general";
  const [interpretation, setInterpretation] = useState<ValuationInterpretation | null>(null);
  const [settled, setSettled] = useState(false);

  const marketCap = valuation?.marketCap ?? price?.marketCap ?? null;
  const ready =
    valuation !== null &&
    (valuation.per !== null || valuation.pbr !== null || valuation.dividendYield !== null || marketCap !== null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    // 상단 메인 브리핑(/api/analyze)이 먼저 LLM 응답을 받도록 1.1초 지연 후 밸류에이션 해석 호출
    const timer = setTimeout(() => {
      if (cancelled) return;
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
          persona,
        }),
      })
        .then(async (response) => {
          const data = await response.json();
          if (!cancelled && response.ok) setInterpretation(data.interpretation);
        })
        .catch(() => {
          /* 해설은 부가 정보 */
        })
        .finally(() => {
          if (!cancelled) setSettled(true);
        });
    }, 1_100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, stock.ticker, persona]);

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
      <div className="stock-section-heading" style={{ marginBottom: 12 }}>
        <span>핵심 재무 지표</span>
        <small>기업 규모와 밸류에이션 수준을 확인해요</small>
      </div>
      <div className="grid-cards cols-4" style={{ gap: 10, marginBottom: interpretation ? 16 : 24 }}>
        {metrics.map(({ label, value }) => (
          <div key={label} className="metric-tile">
            <div className="metric-label">
              <GlossaryText text={label} />
            </div>
            <div className="metric-value tabular-nums">{value}</div>
          </div>
        ))}
      </div>

      {loading && !interpretation && (
        <div className="muted" style={{ fontSize: 12.5, marginBottom: 20 }}>
          재무 지표를 쉽게 풀어보는 중…
        </div>
      )}

      {interpretation && (
        <div className="note-box" style={{ marginBottom: 20 }}>
          <div className="eyebrow" style={{ marginBottom: 10 }}>
            이 숫자, 쉽게 풀면
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {metrics.map(({ key, label }) => {
              const note = interpretation[key];
              if (!note?.meaning) return null;
              return (
                <div key={key}>
                  <div style={{ fontSize: 13, lineHeight: 1.65 }}>
                    <b>
                      <GlossaryText text={label} />
                    </b>{" "}
                    · <GlossaryText text={note.meaning} />
                  </div>
                  {note.interpretation && (
                    <div className="muted" style={{ fontSize: 12, lineHeight: 1.65, marginTop: 3 }}>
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

function StockBriefingContent() {
  const params = useParams<{ ticker: string }>();
  const searchParams = useSearchParams();
  const ticker = params.ticker;
  const name = searchParams.get("name") ?? undefined;
  return <StockBriefingContentInner key={ticker} ticker={ticker} name={name} />;
}

export default function StockBriefingPage() {
  return (
    <Suspense fallback={null}>
      <StockBriefingContent />
    </Suspense>
  );
}
