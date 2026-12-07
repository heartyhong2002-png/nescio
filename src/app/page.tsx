"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import CompanyLogo from "@/components/CompanyLogo";
import { DailyQuizCard, MorningBriefingCard, UpcomingCalendarCard } from "@/components/HomeContentWidgets";
import { LiveSparkline } from "@/components/LiveSparkline";
import {
  COUNTRY_FILTERS,
  changeArrow,
  changeDirection,
  formatPrice,
  formatPriceWithUnit,
  getMarketBadgeLabel,
  getStockCountry,
  type CountryCode,
} from "@/lib/format";
import { useAuth, useOnboarded, useWatchlist } from "@/lib/storage";
import { Currency, MarketIndex, Stock } from "@/lib/types";
import { useLiveWatchlistPrices } from "@/lib/use-live-prices";

type SummaryItem = Stock & { close: number | null; changeRate: number | null; newsCount: number | null; currency?: Currency };

function referenceFromChangeRate(price: number, changeRate: number) {
  return price / (1 + changeRate / 100);
}

type MarketUiIndex = MarketIndex & { country: string; shortLabel: string; flag?: string };

const US_ORDER = ["S&P500", "나스닥", "다우존스"] as const;
const ASIA_ORDER = ["니케이225", "상해종합", "심천종합", "대만가권"] as const;
const EU_ORDER = ["유로스톡스50", "영국FTSE", "독일DAX", "프랑스CAC"] as const;
const SEA_ORDER = ["스트레이츠타임스", "베트남VN30", "자카르타종합", "SET지수", "KLCI"] as const;

const US_META: Record<(typeof US_ORDER)[number], { country: string; shortLabel: string; flag: string }> = {
  "S&P500": { country: "미국", shortLabel: "S&P 500", flag: "🇺🇸" },
  나스닥: { country: "미국", shortLabel: "NASDAQ", flag: "🇺🇸" },
  다우존스: { country: "미국", shortLabel: "DOW", flag: "🇺🇸" },
};

const EU_META: Record<(typeof EU_ORDER)[number], { country: string; shortLabel: string; flag: string }> = {
  유로스톡스50: { country: "유로존", shortLabel: "EURO STOXX", flag: "🇪🇺" },
  영국FTSE: { country: "영국", shortLabel: "FTSE 100", flag: "🇬🇧" },
  독일DAX: { country: "독일", shortLabel: "DAX 40", flag: "🇩🇪" },
  프랑스CAC: { country: "프랑스", shortLabel: "CAC 40", flag: "🇫🇷" },
};

const SEA_META: Record<(typeof SEA_ORDER)[number], { country: string; shortLabel: string; flag: string }> = {
  스트레이츠타임스: { country: "싱가포르", shortLabel: "STI", flag: "🇸🇬" },
  베트남VN30: { country: "베트남", shortLabel: "VN30 ETF", flag: "🇻🇳" },
  자카르타종합: { country: "인도네시아", shortLabel: "IDX", flag: "🇮🇩" },
  SET지수: { country: "태국", shortLabel: "SET", flag: "🇹🇭" },
  KLCI: { country: "말레이시아", shortLabel: "KLCI", flag: "🇲🇾" },
};

function marketSourceLabel(source: MarketIndex["source"] | undefined) {
  if (source === "Yahoo") return "Yahoo Finance";
  if (source === "Naver") return "네이버 금융";
  return source ?? "연결 중";
}

function marketBasisLabel(index: MarketIndex) {
  if (!index.asOf) return marketSourceLabel(index.source);
  if (/^\d{8}$/.test(index.asOf)) return `${marketSourceLabel(index.source)} · ${index.asOf.slice(0, 4)}-${index.asOf.slice(4, 6)}-${index.asOf.slice(6)}`;
  const date = new Date(index.asOf);
  if (Number.isNaN(date.getTime())) return marketSourceLabel(index.source);
  return `${marketSourceLabel(index.source)} · ${date.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" })}`;
}

const DOMESTIC_NAMES = new Set<MarketIndex["name"]>(["코스피", "코스닥"]);

function useMarketIndices() {
  const [indices, setIndices] = useState<MarketIndex[] | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const cached = window.sessionStorage.getItem("nescio.market-indices-v1");
      return cached ? (JSON.parse(cached) as MarketIndex[]) : null;
    } catch {
      return null;
    }
  });
  const [comment, setComment] = useState<string | null>(null);
  const [commentLoading, setCommentLoading] = useState(true);
  const [domesticLoading, setDomesticLoading] = useState(true);
  const [overseasLoading, setOverseasLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let domesticSettled = false;
    let overseasSettled = false;
    let latestDomestic: MarketIndex[] = [];
    let latestOverseas: MarketIndex[] = [];

    const mergeAndStore = () => {
      setIndices((prev) => {
        const prevList = prev ?? [];
        const domestic = domesticSettled
          ? latestDomestic
          : prevList.filter((item) => DOMESTIC_NAMES.has(item.name));
        const overseas = overseasSettled
          ? latestOverseas
          : prevList.filter((item) => !DOMESTIC_NAMES.has(item.name));

        const byName = new Map<string, MarketIndex>();
        for (const item of [...domestic, ...overseas]) {
          byName.set(item.name, item);
        }
        const next = [...byName.values()];
        try {
          if (next.length > 0) {
            window.sessionStorage.setItem("nescio.market-indices-v1", JSON.stringify(next));
          }
        } catch {
          // ignore
        }
        return next;
      });
    };

    const domesticReq = fetch("/api/market-indices?phase=domestic")
      .then(async (res) => {
        const data = await res.json();
        if (!cancelled && res.ok && Array.isArray(data.indices)) {
          latestDomestic = data.indices;
          domesticSettled = true;
          mergeAndStore();
        }
      })
      .catch(() => {})
      .finally(() => {
        domesticSettled = true;
        if (!cancelled) setDomesticLoading(false);
      });

    const overseasReq = fetch("/api/market-indices?phase=overseas")
      .then(async (res) => {
        const data = await res.json();
        if (!cancelled && res.ok && Array.isArray(data.indices)) {
          latestOverseas = data.indices;
          overseasSettled = true;
          mergeAndStore();
        }
      })
      .catch(() => {})
      .finally(() => {
        overseasSettled = true;
        if (!cancelled) setOverseasLoading(false);
      });

    Promise.allSettled([domesticReq, overseasReq]).then(async () => {
      if (cancelled) return;
      if (latestDomestic.length === 0 && latestOverseas.length === 0) {
        setIndices((prev) => prev ?? []);
        setCommentLoading(false);
        return;
      }
      try {
        const commentResponse = await fetch("/api/market-indices?phase=comment");
        const commentData = await commentResponse.json();
        if (!cancelled) setComment(commentResponse.ok ? (commentData.comment ?? null) : null);
      } catch {
        if (!cancelled) setComment(null);
      } finally {
        if (!cancelled) setCommentLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return { indices, comment, commentLoading, domesticLoading, overseasLoading };
}

function MarketSkeletonCards({ count }: { count: number }) {
  return (
    <div className="dashboard-index-strip" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="dashboard-index-card dashboard-index-skeleton" key={index}>
          <span />
          <strong />
          <small />
        </div>
      ))}
    </div>
  );
}

function MarketIndexCard({ index }: { index: MarketUiIndex }) {
  const direction = changeDirection(index.changeRate);
  return (
    <article className="dashboard-index-card" tabIndex={0} aria-label={`${index.country} ${index.name} 지수`}>
      <div className="dashboard-index-card-head">
        <span className="dashboard-index-identity">
          <i aria-hidden="true">{index.flag ?? "🇰🇷"}</i>
          <strong>{index.name}</strong>
        </span>
        <span className="dashboard-index-source">{index.shortLabel}</span>
      </div>
      <div className="dashboard-index-quote">
        <strong>{formatPrice(index.close)}</strong>
        <span className={`price-${direction}`}>
          <span aria-hidden="true">{changeArrow(index.changeRate)}</span>{" "}
          {index.changeRate === null ? "—" : `${Math.abs(index.changeRate).toFixed(2)}%`}
        </span>
      </div>
      <small className="dashboard-index-meta">{marketBasisLabel(index)}</small>
    </article>
  );
}

type MarketRegionTab = "KR" | "US" | "ASIA" | "EU" | "SEA";

const MARKET_REGION_TABS: { key: MarketRegionTab; label: string }[] = [
  { key: "KR", label: "국내" },
  { key: "US", label: "미국" },
  { key: "ASIA", label: "아시아" },
  { key: "EU", label: "유럽" },
  { key: "SEA", label: "동남아" },
];

function MarketIndexStrip({
  indices,
  domesticLoading,
  overseasLoading,
  region,
  onRegionChange,
}: {
  indices: MarketIndex[] | null;
  domesticLoading: boolean;
  overseasLoading: boolean;
  region: MarketRegionTab;
  onRegionChange: (next: MarketRegionTab) => void;
}) {
  const byName = useMemo(() => {
    const map = new Map<string, MarketIndex>();
    for (const item of indices ?? []) map.set(item.name, item);
    return map;
  }, [indices]);

  const activeItems: MarketUiIndex[] = useMemo(() => {
    if (region === "KR") {
      return (["코스피", "코스닥"] as const)
        .map((n) => byName.get(n))
        .filter((item): item is MarketIndex => Boolean(item))
        .map((item) => ({
          ...item,
          country: "대한민국",
          shortLabel: item.name === "코스피" ? "KOSPI" : "KOSDAQ",
          flag: "🇰🇷",
        }));
    }
    if (region === "US") {
      return US_ORDER.map((n) => byName.get(n))
        .filter((item): item is MarketIndex => Boolean(item))
        .map((item) => ({ ...item, ...US_META[item.name as (typeof US_ORDER)[number]] }));
    }
    if (region === "ASIA") {
      return ASIA_ORDER.map((n) => byName.get(n))
        .filter((item): item is MarketIndex => Boolean(item))
        .map((item) => ({
          ...item,
          country: item.name === "니케이225" ? "일본" : item.name === "대만가권" ? "대만" : "중국",
          shortLabel:
            item.name === "니케이225" ? "NIKKEI" : item.name === "상해종합" ? "SSE" : item.name === "심천종합" ? "SZSE" : "TAIEX",
          flag: item.name === "니케이225" ? "🇯🇵" : item.name === "대만가권" ? "🇹🇼" : "🇨🇳",
        }));
    }
    if (region === "EU") {
      return EU_ORDER.map((n) => byName.get(n))
        .filter((item): item is MarketIndex => Boolean(item))
        .map((item) => ({ ...item, ...EU_META[item.name as (typeof EU_ORDER)[number]] }));
    }
    return SEA_ORDER.map((n) => byName.get(n))
      .filter((item): item is MarketIndex => Boolean(item))
      .map((item) => ({ ...item, ...SEA_META[item.name as (typeof SEA_ORDER)[number]] }));
  }, [byName, region]);

  const isLoading =
    indices === null ||
    (region === "KR" ? activeItems.length === 0 && domesticLoading : activeItems.length === 0 && overseasLoading);

  const skeletonCount = region === "KR" ? 2 : region === "US" ? 3 : 4;

  return (
    <section aria-label="주요 시장 지수">
      <div className="dashboard-index-head" style={{ marginBottom: 10 }}>
        <div className="segmented-tabs" role="tablist" aria-label="시장 권역 선택">
          {MARKET_REGION_TABS.map((tab) => {
            const active = region === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                className={`segmented-tab${active ? " active" : ""}`}
                onClick={() => onRegionChange(tab.key)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <Link href="/exchange-rates" className="intel-card-link">
          환율 · 매크로 →
        </Link>
      </div>

      {isLoading ? (
        <MarketSkeletonCards count={skeletonCount} />
      ) : activeItems.length > 0 ? (
        <div className="dashboard-index-strip">
          {activeItems.map((item) => (
            <MarketIndexCard index={item} key={item.name} />
          ))}
        </div>
      ) : (
        <div className="dashboard-index-empty" role="status">
          해당 시장 지수를 아직 받지 못했어요. 잠시 후 다시 확인해 주세요.
        </div>
      )}
    </section>
  );
}

function MarketAiComment({ comment, loading }: { comment: string | null; loading: boolean }) {
  return (
    <div className="dashboard-market-ai" aria-label="AI 시장 한 줄 요약">
      <span className="dashboard-market-ai-label">시장 한 줄</span>
      {loading ? (
        <div className="skeleton" style={{ width: "min(440px, 75%)", height: 15 }} role="status" aria-label="시장 요약 준비 중" />
      ) : (
        <p>{comment || "주요 지수 흐름을 반영한 시장 코멘트를 불러오지 못했어요."}</p>
      )}
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { onboarded, loading } = useOnboarded();
  const { watchlist, remove, loading: watchlistLoading } = useWatchlist();
  const [items, setItems] = useState<SummaryItem[] | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const cached = window.sessionStorage.getItem("nescio.watchlist-summary-v1");
      return cached ? (JSON.parse(cached) as SummaryItem[]) : null;
    } catch {
      return null;
    }
  });
  const [error, setError] = useState("");
  const [regionTab, setRegionTab] = useState<MarketRegionTab>("KR");
  const [watchlistCountry, setWatchlistCountry] = useState<CountryCode>("ALL");
  const { indices, comment, commentLoading, domesticLoading, overseasLoading } = useMarketIndices();
  const liveTickers = watchlist.map((stock) => stock.ticker);
  const livePrices = useLiveWatchlistPrices(liveTickers);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/onboarding/login");
      return;
    }
    if (!loading && !onboarded) {
      router.replace("/onboarding/persona");
    }
  }, [authLoading, user, loading, onboarded, router]);

  useEffect(() => {
    if (watchlist.length === 0) return;
    let cancelled = false;
    (async () => {
      setError("");
      try {
        const res = await fetch("/api/watchlist-summary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stocks: watchlist }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "관심종목 요약을 불러오지 못했습니다.");
        if (!cancelled) {
          setItems(data.items);
          try {
            window.sessionStorage.setItem("nescio.watchlist-summary-v1", JSON.stringify(data.items));
          } catch {
            // ignore
          }
        }
      } catch (err) {
        if (!cancelled) setItems((prev) => prev ?? []);
        if (!cancelled) setError(err instanceof Error ? err.message : "관심종목 요약을 불러오지 못했습니다.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [watchlist]);

  const rows: SummaryItem[] = useMemo(
    () => items ?? watchlist.map((stock) => ({ ...stock, close: null, changeRate: null, newsCount: null })),
    [items, watchlist],
  );

  const countryTabs = useMemo(() => {
    const counts = new Map<Exclude<CountryCode, "ALL">, number>();
    for (const item of rows) {
      const code = getStockCountry(item.market, item.ticker);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return COUNTRY_FILTERS.filter((f) => f.code === "ALL" || counts.has(f.code)).map((f) => ({
      ...f,
      count: f.code === "ALL" ? rows.length : counts.get(f.code) ?? 0,
    }));
  }, [rows]);

  if (loading || !onboarded) return null;

  const newsAlerts = items?.filter((item) => (item.newsCount ?? 0) > 0).length ?? 0;
  const activeCountry: CountryCode =
    watchlistCountry === "ALL" || countryTabs.some((t) => t.code === watchlistCountry) ? watchlistCountry : "ALL";
  const filteredRows =
    activeCountry === "ALL"
      ? rows
      : rows.filter((stock) => getStockCountry(stock.market, stock.ticker) === activeCountry);
  const summaryLoading = items === null && watchlist.length > 0;

  return (
    <AppShell variant="intelligence">
      <div className="dashboard-shell">
        <div className="dashboard-topbar">
          <div>
            <div className="dashboard-date">MARKET BRIEFING</div>
            <h1>오늘의 시장 흐름</h1>
          </div>
          <div className="dashboard-topbar-actions">
            <Link href="/alerts" className="dashboard-alert-link">
              새 뉴스 <strong>{newsAlerts}</strong>
            </Link>
          </div>
        </div>

        {error && <div className="error-box">{error}</div>}

        {/* 1단: 슬림 지수 티커 스트립 + 1분 모닝 브리핑 */}
        <section className="dashboard-tier" aria-label="시장 지수와 모닝 브리핑">
          <MarketIndexStrip
            indices={indices}
            domesticLoading={domesticLoading}
            overseasLoading={overseasLoading}
            region={regionTab}
            onRegionChange={setRegionTab}
          />
          {indices !== null && indices.length > 0 && <MarketAiComment comment={comment} loading={commentLoading} />}
          <MorningBriefingCard tickers={liveTickers} />
        </section>

        {/* 2단: 내 관심종목 리스트 */}
        <section className="dashboard-tier" aria-label="내 관심종목">
          <div className="dashboard-section-heading">
            <div>
              <h2>내 관심종목</h2>
              <small>로고와 종목을 누르면 오늘 움직인 이유와 CEO 소개를 바로 볼 수 있어요</small>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Link href="/compare" className="intel-card-link">
                종목 비교
              </Link>
              <Link href="/watchlist/add" className="intel-card-link">
                관리 ({watchlist.length}) →
              </Link>
            </div>
          </div>

          {watchlistLoading ? (
            <div className="dashboard-watchlist">
              <div style={{ padding: 20, display: "grid", gap: 12 }}>
                <div className="skeleton" style={{ height: 52, borderRadius: 12 }} />
                <div className="skeleton" style={{ height: 52, borderRadius: 12 }} />
                <div className="skeleton" style={{ height: 52, borderRadius: 12 }} />
              </div>
            </div>
          ) : watchlist.length === 0 ? (
            <Link href="/watchlist/add" className="placeholder-box" style={{ padding: 36, fontSize: 14 }}>
              아직 담은 종목이 없어요. 눌러서 관심종목을 담아보세요 →
            </Link>
          ) : (
            <>
              {countryTabs.length > 2 && (
                <div className="country-filter-row" role="tablist" aria-label="관심종목 국가 필터">
                  {countryTabs.map((tabItem) => {
                    const active = activeCountry === tabItem.code;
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

              <div className="dashboard-watchlist">
                {filteredRows.map((stock) => {
                  const live =
                    livePrices[stock.ticker] ??
                    (stock.close !== null && stock.changeRate !== null
                      ? { price: stock.close, changeRate: stock.changeRate }
                      : null);
                  const displayPrice = live?.price ?? stock.close;
                  const displayRate = live?.changeRate ?? stock.changeRate;
                  const direction = changeDirection(displayRate);
                  const subtitle = summaryLoading
                    ? "시세 확인 중"
                    : stock.newsCount !== null && stock.newsCount > 0
                      ? `오늘 뉴스 ${stock.newsCount}건 · ${getMarketBadgeLabel(stock.market, stock.ticker)}`
                      : `${getMarketBadgeLabel(stock.market, stock.ticker)} · ${stock.ticker}`;

                  return (
                    <div key={stock.ticker} className="dashboard-stock-row">
                      <Link
                        href={`/stock/${encodeURIComponent(stock.ticker)}?name=${encodeURIComponent(stock.name)}`}
                        style={{ display: "flex", alignItems: "center", gap: 14, flex: 1, minWidth: 0, color: "inherit" }}
                      >
                        <CompanyLogo name={stock.name} ticker={stock.ticker} size={42} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {stock.name}
                          </div>
                          <div className="muted" style={{ fontSize: 12, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {subtitle}
                          </div>
                        </div>

                        {summaryLoading ? (
                          <div className="skeleton" style={{ width: 82, height: 34 }} />
                        ) : (
                          <div style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0 }}>
                            {live && (
                              <LiveSparkline
                                value={live.price}
                                referenceValue={referenceFromChangeRate(live.price, live.changeRate)}
                              />
                            )}
                            <div style={{ textAlign: "right" }} className="tabular-nums">
                              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>
                                {formatPriceWithUnit(displayPrice, stock.currency)}
                              </div>
                              <div className={`price-${direction}`} style={{ fontSize: 12.5, fontWeight: 600, marginTop: 2 }}>
                                {changeArrow(displayRate)}{" "}
                                {displayRate !== null ? `${Math.abs(displayRate).toFixed(2)}%` : "—"}
                              </div>
                            </div>
                          </div>
                        )}
                      </Link>
                      <button
                        type="button"
                        className="watchlist-remove-btn"
                        aria-label={`${stock.name} 관심종목에서 삭제`}
                        onClick={() => remove(stock.ticker)}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* 3단: 핵심 일정 2~3건 & 오늘의 1분 퀴즈 */}
        <section className="dashboard-bottom-grid" aria-label="핵심 일정과 오늘의 투자 상식">
          <UpcomingCalendarCard tickers={liveTickers} />
          <DailyQuizCard />
        </section>
      </div>
    </AppShell>
  );
}
