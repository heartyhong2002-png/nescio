"use client";

import Link from "next/link";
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

const FEATURED_EXPLORE_STOCKS: (Stock & { currency: Currency; tagline: string })[] = [
  { ticker: "005930", name: "삼성전자", market: "KOSPI", currency: "KRW", tagline: "국내 대표 반도체 · HBM" },
  { ticker: "000660", name: "SK하이닉스", market: "KOSPI", currency: "KRW", tagline: "AI 메모리 · HBM 핵심주" },
  { ticker: "NVDA", name: "엔비디아", market: "NASDAQ", currency: "USD", tagline: "글로벌 AI GPU 대장주" },
  { ticker: "AAPL", name: "애플", market: "NASDAQ", currency: "USD", tagline: "온디바이스 AI · 빅테크" },
  { ticker: "ASML.AS", name: "ASML 홀딩", market: "AMS", currency: "EUR", tagline: "EUV 노광장비 독점 기업" },
  { ticker: "AZN.L", name: "아스트라제네카", market: "LSE", currency: "GBP", tagline: "영국 글로벌 제약 · 바이오" },
];

type SummaryItem = Stock & { close: number | null; changeRate: number | null; newsCount: number | null; currency?: Currency; tagline?: string };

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

const WATCHLIST_SUMMARY_CACHE_KEY = "nescio.watchlist-summary-v2";
const WATCHLIST_SUMMARY_TTL_MS = 60_000;

function readCachedWatchlistSummary(key: string): { items: SummaryItem[]; fresh: boolean } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(WATCHLIST_SUMMARY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { key?: string; fetchedAt?: number; items?: SummaryItem[] };
    if (!Array.isArray(parsed.items)) return null;
    if (key && parsed.key !== key) return null;
    const fresh = typeof parsed.fetchedAt === "number" && Date.now() - parsed.fetchedAt < WATCHLIST_SUMMARY_TTL_MS;
    return { items: parsed.items, fresh };
  } catch {
    return null;
  }
}

export default function HomePage() {
  const { user, loading: authLoading } = useAuth();
  const { onboarded, loading: profileLoading } = useOnboarded();
  const { watchlist, remove, loading: watchlistLoading } = useWatchlist();
  const [items, setItems] = useState<SummaryItem[] | null>(() => readCachedWatchlistSummary("")?.items ?? null);
  const [guestPrices, setGuestPrices] = useState<Record<string, { close: number; changeRate: number; currency?: Currency }>>({});
  const [error, setError] = useState("");
  const [regionTab, setRegionTab] = useState<MarketRegionTab>("KR");
  const [watchlistCountry, setWatchlistCountry] = useState<CountryCode>("ALL");
  const { indices, comment, commentLoading, domesticLoading, overseasLoading } = useMarketIndices();

  const isGuestExplore = !authLoading && (!user || watchlist.length === 0);
  const displayStocks: (Stock & { currency?: Currency; tagline?: string })[] = useMemo(
    () => (watchlist.length > 0 ? watchlist : FEATURED_EXPLORE_STOCKS),
    [watchlist],
  );
  const liveTickers = useMemo(() => displayStocks.map((stock) => stock.ticker), [displayStocks]);
  const watchlistKey = useMemo(() => watchlist.map((stock) => stock.ticker).join(","), [watchlist]);
  const displayTickersKey = useMemo(() => liveTickers.join(","), [liveTickers]);
  const userEmail = user?.email ?? null;
  const livePrices = useLiveWatchlistPrices(liveTickers);

  useEffect(() => {
    if (authLoading || watchlistLoading) return;
    let cancelled = false;

    // 로그인 사용자 + 관심종목 보유 시 기존 뉴스건수 포함 요약 API 호출 (60초 캐시 재사용)
    if (userEmail !== null && watchlist.length > 0) {
      const cached = readCachedWatchlistSummary(watchlistKey);
      if (cached?.fresh) {
        return;
      }

      (async () => {
        setError("");
        try {
          const res = await fetch("/api/watchlist-summary", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ stocks: watchlist.slice(0, 50) }),
          });
          const data = await res.json();
          if (res.status === 429 && cached) {
            return;
          }
          if (!res.ok) throw new Error(data.error || "관심종목 요약을 불러오지 못했습니다.");
          if (!cancelled) {
            setItems(data.items);
            try {
              window.sessionStorage.setItem(
                WATCHLIST_SUMMARY_CACHE_KEY,
                JSON.stringify({ key: watchlistKey, fetchedAt: Date.now(), items: data.items }),
              );
            } catch {
              // ignore
            }
          }
        } catch (err) {
          if (!cancelled) setItems((prev) => prev ?? []);
          if (!cancelled && !cached) setError(err instanceof Error ? err.message : "관심종목 요약을 불러오지 못했습니다.");
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    // 비로그인 게스트 또는 관심종목 미등록 상태: 공개 /api/prices로 즉시 시세 조회
    if (!displayTickersKey) return;
    fetch(`/api/prices?tickers=${encodeURIComponent(displayTickersKey)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!cancelled && res.ok && data.prices && typeof data.prices === "object") {
          setGuestPrices(data.prices);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, watchlistLoading, userEmail, watchlistKey, displayTickersKey]);

  const rows: SummaryItem[] = useMemo(() => {
    if (user && watchlist.length > 0 && items) return items;
    return displayStocks.map((stock) => {
      const p = guestPrices[stock.ticker];
      return {
        ...stock,
        close: p?.close ?? null,
        changeRate: p?.changeRate ?? null,
        newsCount: null,
        currency: p?.currency ?? stock.currency,
      };
    });
  }, [user, watchlist.length, items, displayStocks, guestPrices]);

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

  const newsAlerts = items?.filter((item) => (item.newsCount ?? 0) > 0).length ?? 0;
  const activeCountry: CountryCode =
    watchlistCountry === "ALL" || countryTabs.some((t) => t.code === watchlistCountry) ? watchlistCountry : "ALL";
  const filteredRows =
    activeCountry === "ALL"
      ? rows
      : rows.filter((stock) => getStockCountry(stock.market, stock.ticker) === activeCountry);
  const summaryLoading = Boolean(user && watchlist.length > 0 && items === null);

  return (
    <AppShell variant="intelligence">
      <div className="dashboard-shell">
        <div className="dashboard-topbar">
          <div>
            <div className="dashboard-date">MARKET BRIEFING</div>
            <h1>오늘의 시장 흐름</h1>
          </div>
          <div className="dashboard-topbar-actions">
            {user ? (
              <Link href="/alerts" className="dashboard-alert-link">
                새 뉴스 <strong>{newsAlerts}</strong>
              </Link>
            ) : (
              <Link href="/onboarding/login" className="btn btn-primary" style={{ padding: "8px 16px", fontSize: 13, minHeight: "unset", height: "auto", borderRadius: 12 }}>
                로그인 · 내 종목 저장
              </Link>
            )}
          </div>
        </div>

        {/* 게스트 체험 배너 (Figma Screen 01 ExploreHeroStrip 동기화) */}
        {!authLoading && !user && (
          <section
            aria-label="로그인 없이 바로 체험"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 14,
              padding: "14px 18px",
              borderRadius: 16,
              background: "var(--surface)",
              border: "1px solid var(--intel-accent-border, rgba(167, 139, 250, 0.28))",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "var(--intel-accent-text, #c4b5fd)" }}>
                EXPLORE FIRST · 로그인 없이 바로 체험
              </div>
              <div style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)" }}>
                삼성전자 · 엔비디아 · ASML을 눌러 오늘 움직인 이유와 CEO 카드를 바로 확인해 보세요.
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 2 }}>
                <Link href="/geopolitics" className="country-filter-pill" style={{ padding: "5px 12px", fontSize: 12 }}>
                  🌍 8개국 정세
                </Link>
                <Link href="/compare" className="country-filter-pill" style={{ padding: "5px 12px", fontSize: 12 }}>
                  ⚖️ 종목 비교
                </Link>
                <Link href="/ipo" className="country-filter-pill" style={{ padding: "5px 12px", fontSize: 12 }}>
                  🆕 공모주 성적표
                </Link>
              </div>
            </div>
            <Link href="/onboarding/login" className="btn btn-primary" style={{ padding: "10px 16px", fontSize: 13, minHeight: "unset", height: "auto", borderRadius: 12, whiteSpace: "nowrap" }}>
              3초 로그인하기 →
            </Link>
          </section>
        )}

        {!authLoading && user && !profileLoading && !onboarded && (
          <section
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "12px 16px",
              borderRadius: 14,
              background: "var(--surface)",
              border: "1px solid var(--line)",
            }}
          >
            <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>
              투자 성향을 설정하면 내 눈높이에 맞춘 브리핑을 받아볼 수 있어요.
            </span>
            <Link href="/onboarding/persona" className="intel-card-link" style={{ whiteSpace: "nowrap" }}>
              성향 설정 →
            </Link>
          </section>
        )}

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

        {/* 2단: 오늘의 주목 종목 · 내 관심종목 리스트 */}
        <section className="dashboard-tier" aria-label="오늘의 주목 종목과 내 관심종목">
          <div className="dashboard-section-heading">
            <div>
              <h2>{user && watchlist.length > 0 ? "내 관심종목" : "오늘의 주목 종목"}</h2>
              <small>로고와 종목을 누르면 오늘 움직인 이유와 CEO 소개를 바로 볼 수 있어요</small>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Link href="/compare" className="intel-card-link">
                종목 비교
              </Link>
              <Link href="/watchlist/add" className="intel-card-link">
                {user ? `관리 (${watchlist.length}) →` : "전체 종목 →"}
              </Link>
            </div>
          </div>

          {user && watchlistLoading ? (
            <div className="dashboard-watchlist">
              <div style={{ padding: 20, display: "grid", gap: 12 }}>
                <div className="skeleton" style={{ height: 52, borderRadius: 12 }} />
                <div className="skeleton" style={{ height: 52, borderRadius: 12 }} />
                <div className="skeleton" style={{ height: 52, borderRadius: 12 }} />
              </div>
            </div>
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
                      : stock.tagline
                        ? `${stock.tagline} · ${getMarketBadgeLabel(stock.market, stock.ticker)}`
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
                      {user && watchlist.length > 0 && (
                        <button
                          type="button"
                          className="watchlist-remove-btn"
                          aria-label={`${stock.name} 관심종목에서 삭제`}
                          onClick={() => remove(stock.ticker)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {isGuestExplore && (
                <div
                  style={{
                    marginTop: 10,
                    padding: "12px 16px",
                    borderRadius: 12,
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                    fontSize: 13,
                  }}
                >
                  <span className="muted">
                    {user
                      ? "아직 담은 관심종목이 없어 대표 종목을 보여드리고 있어요."
                      : "로그인하면 나만의 관심종목을 저장하고 AI 원인 분석을 바로 받아볼 수 있어요."}
                  </span>
                  <Link href={user ? "/watchlist/add" : "/onboarding/login"} className="intel-card-link">
                    {user ? "관심종목 담기 →" : "관심종목 저장하기 →"}
                  </Link>
                </div>
              )}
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
