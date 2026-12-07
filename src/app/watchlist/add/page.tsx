"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import CompanyLogo from "@/components/CompanyLogo";
import { COUNTRY_FILTERS, getMarketBadgeLabel, getStockCountry, isOverseasStockTicker, type CountryCode } from "@/lib/format";
import { recommendStocksForSectors, SECTORS, SECTOR_STOCKS } from "@/lib/sectors";
import { useAuth, useOnboardingProfile, useRecentSearches, useWatchlist } from "@/lib/storage";
import { Stock } from "@/lib/types";

function WatchlistAddContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromOnboarding = searchParams.get("from") === "onboarding";

  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading } = useOnboardingProfile();
  const { watchlist, toggle, addMany, has, loading: watchlistLoading } = useWatchlist();
  const { recentSearches, push, remove } = useRecentSearches();

  const [tab, setTab] = useState<"recommend" | "sector" | "asia">("recommend");
  const [watchlistCountry, setWatchlistCountry] = useState<CountryCode>("ALL");
  const [browseCountry, setBrowseCountry] = useState<"SEA" | Exclude<CountryCode, "ALL" | "KR">>("US");
  const [query, setQuery] = useState("");
  const [newListings, setNewListings] = useState<Stock[]>([]);
  const [allStocks, setAllStocks] = useState<Stock[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const cached = window.sessionStorage.getItem("nescio.stocks-cache-v5");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [remoteSearch, setRemoteSearch] = useState<{ query: string; items: Stock[]; loading: boolean }>({
    query: "",
    items: [],
    loading: false,
  });
  const [stocksError, setStocksError] = useState("");

  useEffect(() => {
    fetch("/api/stocks")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setAllStocks(data.stocks);
        if (Array.isArray(data.newListings)) {
          setNewListings(data.newListings);
        }
        try {
          window.sessionStorage.setItem("nescio.stocks-cache-v5", JSON.stringify(data.stocks));
        } catch {
          // ignore
        }
      })
      .catch((err) => {
        if (allStocks.length === 0) {
          setStocksError(err instanceof Error ? err.message : "종목 목록을 불러오지 못했습니다.");
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 큐레이션 35종 외 임의 해외 주식(일본/중국/홍콩/대만) 실시간 검색 연동
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setRemoteSearch({ query: trimmed, items: [], loading: true });
      fetch(`/api/stocks?q=${encodeURIComponent(trimmed)}`)
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { stocks?: Stock[] };
          if (!cancelled && Array.isArray(data.stocks)) {
            setRemoteSearch({
              query: trimmed,
              loading: false,
              items: data.stocks,
            });
          }
        })
        .catch(() => {
          /* 실시간 해외 검색 실패 시 로컬 캐시 결과만 유지 */
          if (!cancelled) {
            setRemoteSearch((prev) => (prev.query === trimmed ? { ...prev, loading: false } : prev));
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const trimmedQuery = query.trim();
  const remoteSearchResults = useMemo(
    () => (trimmedQuery.length >= 2 && remoteSearch.query === trimmedQuery ? remoteSearch.items : []),
    [remoteSearch, trimmedQuery],
  );
  const remoteSearching = trimmedQuery.length >= 2 && (remoteSearch.query !== trimmedQuery || remoteSearch.loading);

  const recommended = useMemo(() => recommendStocksForSectors(profile.sectors), [profile.sectors]);

  const searchResults = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const compact = trimmed.toLowerCase().replace(/\s+/g, "");
    const merged = new Map<string, Stock>();
    for (const stock of allStocks) {
      const compactName = stock.name.toLowerCase().replace(/\s+/g, "");
      const compactTicker = stock.ticker.toLowerCase().replace(/\s+/g, "");
      if (compactName.includes(compact) || compactTicker.includes(compact)) {
        merged.set(stock.ticker, stock);
      }
    }
    for (const stock of remoteSearchResults) {
      if (!merged.has(stock.ticker)) {
        merged.set(stock.ticker, stock);
      }
    }
    return [...merged.values()].slice(0, 24);
  }, [allStocks, remoteSearchResults, query]);

  function finish() {
    router.push("/");
  }

  function sectorAllAdded(sectorId: keyof typeof SECTOR_STOCKS) {
    return SECTOR_STOCKS[sectorId].every((stock) => has(stock.ticker));
  }

  function toggleSectorBundle(sectorId: keyof typeof SECTOR_STOCKS) {
    const stocks = SECTOR_STOCKS[sectorId];
    if (sectorAllAdded(sectorId)) {
      stocks.forEach((stock) => toggle(stock));
    } else {
      addMany(stocks);
    }
  }

  const watchlistCountryTabs = useMemo(() => {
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
    watchlistCountry === "ALL" || watchlistCountryTabs.some((t) => t.code === watchlistCountry)
      ? watchlistCountry
      : "ALL";

  const filteredWatchlist = useMemo(
    () =>
      activeWatchlistCountry === "ALL"
        ? watchlist
        : watchlist.filter((item) => getStockCountry(item.market, item.ticker) === activeWatchlistCountry),
    [watchlist, activeWatchlistCountry],
  );

  const overseasBrowseStocks = useMemo(() => {
    const seaCodes = new Set<CountryCode>(["SG", "VN", "ID", "TH", "MY"]);
    return allStocks.filter((stock) => {
      if (!isOverseasStockTicker(stock.ticker)) return false;
      const code = getStockCountry(stock.market, stock.ticker);
      return browseCountry === "SEA" ? seaCodes.has(code) : code === browseCountry;
    });
  }, [allStocks, browseCountry]);

  const searching = query.trim().length > 0;

  return (
    <AppShell narrow bare={fromOnboarding} variant={fromOnboarding ? "default" : "intelligence"}>
      <div className="watchlist-intelligence">
      <div className="topbar watchlist-topbar" style={{ alignItems: "flex-start" }}>
        <div>
          <div className="eyebrow">WATCHLIST</div>
          <div className="page-title">{fromOnboarding ? "관심종목 담기" : "관심종목"}</div>
          <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            {fromOnboarding
              ? "고른 섹터에서 먼저 추천했어요."
              : "종목을 클릭하면 바로 분석으로 이동하고, + 담기로 관심종목에 추가할 수 있어요."}
          </p>
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)", whiteSpace: "nowrap" }}>
          {watchlist.length}개 담김
        </div>
      </div>

      {!authLoading && !user && !fromOnboarding && (
        <div
          style={{
            background: "var(--accent-soft)",
            border: "1px solid var(--intel-accent-border, var(--line))",
            borderRadius: 16,
            padding: "14px 18px",
            marginBottom: 20,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            fontSize: 13,
          }}
        >
          <div>
            <div style={{ fontWeight: 600 }}>계정 연동 안내</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              지금 담은 관심종목은 로그인 시 Supabase 클라우드에 안전하게 영구 저장됩니다.
            </div>
          </div>
          <Link href="/onboarding/login?next=%2Fwatchlist%2Fadd" className="btn btn-primary" style={{ whiteSpace: "nowrap", padding: "6px 12px", fontSize: 12.5, minHeight: "unset", height: "auto" }}>
            로그인
          </Link>
        </div>
      )}

      <div className="search-field" style={{ marginBottom: 16 }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
        <input placeholder="종목명 · 티커 검색 (예: 엔비디아, 애플, NVDA, 삼성전자, TSMC)" value={query} onChange={(event) => setQuery(event.target.value)} />
        {searching && (
          <button className="btn-ghost" onClick={() => setQuery("")}>
            취소
          </button>
        )}
      </div>

      {/* 오늘 & 최근 신규 상장 공모주 빠른 담기 바 */}
      {newListings.length > 0 && !searching && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div className="eyebrow" style={{ fontSize: 11 }}>
              오늘 &amp; 최근 신규상장 공모주
            </div>
            <Link
              href="/ipo"
              style={{
                fontSize: 11.5,
                color: "var(--accent-dark)",
                textDecoration: "none",
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: 2,
              }}
            >
              공모주 캘린더 보기 →
            </Link>
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              overflowX: "auto",
              paddingBottom: 6,
              scrollbarWidth: "none",
            }}
          >
            {newListings.slice(0, 8).map((stock) => {
              const added = has(stock.ticker);
              return (
                <button
                  key={stock.ticker}
                  type="button"
                  onClick={() => toggle(stock)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    borderRadius: 20,
                    background: added ? "var(--accent-soft)" : "var(--surface)",
                    border: added ? "1.5px solid var(--accent)" : "1px solid var(--line)",
                    color: added ? "var(--accent-dark)" : "var(--ink)",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    transition: "all 0.15s ease",
                  }}
                >
                  <span>{stock.name}</span>
                  <span style={{ fontSize: 10, color: "var(--muted)", fontWeight: 500 }}>{stock.ticker}</span>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      padding: "1px 5px",
                      borderRadius: 4,
                      background: added ? "var(--accent)" : "var(--surface-sunken)",
                      color: added ? "#fff" : "var(--muted)",
                    }}
                  >
                    {added ? "✓ 담김" : "+ 담기"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {searching ? (
        <>
          <div className="eyebrow" style={{ marginBottom: 12 }}>
            검색 결과
          </div>
          {searchResults.length === 0 ? (
            <div className="placeholder-box" style={{ padding: 20 }}>
              {remoteSearching ? "미국·아시아 해외 종목까지 실시간 검색 중이에요…" : "찾는 종목이 없어요. 티커(예: NVDA, AAPL, BRK.B, 7203.T)로도 검색해 보세요."}
            </div>
          ) : (
            <div className="list-panel">
              {searchResults.map((stock) => (
                <StockRow
                  key={stock.ticker}
                  stock={stock}
                  added={has(stock.ticker)}
                  disabled={watchlistLoading}
                  allowNavigate={!fromOnboarding}
                  onNavigate={() => push(query.trim())}
                  onToggle={() => {
                    toggle(stock);
                    push(query.trim());
                  }}
                />
              ))}
            </div>
          )}

          {recentSearches.length > 0 && (
            <>
              <div className="eyebrow" style={{ margin: "26px 0 10px" }}>
                최근 검색
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {recentSearches.map((term) => (
                  <button key={term} className="chip" onClick={() => remove(term)}>
                    {term} ×
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          {!fromOnboarding && watchlist.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
                <div className="eyebrow">
                  내 관심종목 ({filteredWatchlist.length})
                </div>
                <div className="country-filter-row" role="tablist" aria-label="내 관심종목 국가별 보기">
                  {watchlistCountryTabs.map((tabItem) => {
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
              </div>
              <div className="list-panel">
                {filteredWatchlist.map((stock) => (
                  <StockRow
                    key={stock.ticker}
                    stock={stock}
                    added
                    disabled={watchlistLoading}
                    allowNavigate
                    onToggle={() => toggle(stock)}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="tabs" style={{ marginBottom: 20 }}>
            <button className={`tab ${tab === "recommend" ? "active" : ""}`} onClick={() => setTab("recommend")}>
              추천
            </button>
            <button className={`tab ${tab === "sector" ? "active" : ""}`} onClick={() => setTab("sector")}>
              섹터 · 테마
            </button>
            <button className={`tab ${tab === "asia" ? "active" : ""}`} onClick={() => setTab("asia")}>
              미국 · 아시아
            </button>
          </div>

          {tab === "recommend" ? (
            <>
              {profileLoading ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
                  <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
                  <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
                </div>
              ) : (
                <div className="list-panel">
                  {recommended.map((stock) => (
                    <StockRow
                      key={stock.ticker}
                      stock={stock}
                      added={has(stock.ticker)}
                      disabled={watchlistLoading}
                      allowNavigate={!fromOnboarding}
                      onToggle={() => toggle(stock)}
                    />
                  ))}
                </div>
              )}
              {stocksError && <div className="error-box" style={{ marginTop: 12 }}>{stocksError}</div>}
            </>
          ) : tab === "asia" ? (
            <>
              <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
                미국·유럽(런던·프랑크푸르트·파리·암스테르담·스위스) 및 아시아 대표 종목을 국가별로 담아보세요.
              </p>
              <div className="country-filter-row" role="tablist" aria-label="해외 국가별 종목 보기" style={{ marginBottom: 14 }}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={browseCountry === "SEA"}
                  className={`country-filter-pill${browseCountry === "SEA" ? " active" : ""}`}
                  onClick={() => setBrowseCountry("SEA")}
                >
                  <span>동남아 전체</span>
                </button>
                {COUNTRY_FILTERS.filter((f): f is { code: Exclude<CountryCode, "ALL" | "KR">; label: string } => f.code !== "ALL" && f.code !== "KR").map((f) => (
                  <button
                    key={f.code}
                    type="button"
                    role="tab"
                    aria-selected={browseCountry === f.code}
                    className={`country-filter-pill${browseCountry === f.code ? " active" : ""}`}
                    onClick={() => setBrowseCountry(f.code)}
                  >
                    <span>{f.label}</span>
                  </button>
                ))}
              </div>
              {overseasBrowseStocks.length === 0 ? (
                <div className="placeholder-box" style={{ padding: 20 }}>
                  해외 종목 목록을 불러오는 중이에요…
                </div>
              ) : (
                <div className="list-panel">
                  {overseasBrowseStocks.map((stock) => (
                    <StockRow
                      key={stock.ticker}
                      stock={stock}
                      added={has(stock.ticker)}
                      disabled={watchlistLoading}
                      allowNavigate={!fromOnboarding}
                      onToggle={() => toggle(stock)}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="muted" style={{ fontSize: 13, marginBottom: 16 }}>
                섹터를 담으면 그 안 주요 종목 뉴스를 한 번에 받아요.
              </p>
              <div className="grid-cards cols-2" style={{ marginBottom: 14 }}>
                {SECTORS.map((sector) => {
                  const allAdded = sectorAllAdded(sector.id);
                  return (
                    <button
                      key={sector.id}
                      className={`option-row ${allAdded ? "selected" : ""}`}
                      disabled={watchlistLoading}
                      onClick={() => toggleSectorBundle(sector.id)}
                    >
                      <div>
                        <div className="option-title">{sector.label}</div>
                        <div className="option-desc">
                          주요 {SECTOR_STOCKS[sector.id].length}종목 · {sector.description}
                        </div>
                      </div>
                      <span className={`pill ${allAdded ? "filled" : ""}`}>{allAdded ? "담김" : "+ 담기"}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      <div style={{ display: "flex", gap: 10, marginTop: 32, alignItems: "center" }}>
        {fromOnboarding ? (
          <button
            className="btn btn-primary"
            style={{ minWidth: 180 }}
            disabled={watchlistLoading || watchlist.length === 0}
            onClick={finish}
          >
            {watchlist.length}개 담고 시작하기
          </button>
        ) : (
          <Link href="/" className="btn-ghost">← 브리핑으로</Link>
        )}
      </div>
      </div>
    </AppShell>
  );
}

function StockRow({
  stock,
  added,
  disabled,
  allowNavigate = false,
  onNavigate,
  onToggle,
}: {
  stock: Stock;
  added: boolean;
  disabled?: boolean;
  allowNavigate?: boolean;
  onNavigate?: () => void;
  onToggle: () => void;
}) {
  const stockHref = `/stock/${encodeURIComponent(stock.ticker)}?name=${encodeURIComponent(stock.name)}`;
  return (
    <div className="list-row">
      {allowNavigate ? (
        <Link
          href={stockHref}
          onClick={onNavigate}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flex: 1,
            minWidth: 0,
            textDecoration: "none",
            color: "inherit",
          }}
        >
          <CompanyLogo name={stock.name} ticker={stock.ticker} size={40} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600 }}>{stock.name}</div>
            <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
              {stock.ticker} · {getMarketBadgeLabel(stock.market, stock.ticker)}
            </div>
          </div>
          <span className="muted" style={{ fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>
            분석 →
          </span>
        </Link>
      ) : (
        <>
          <CompanyLogo name={stock.name} ticker={stock.ticker} size={40} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600 }}>{stock.name}</div>
            <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
              {stock.ticker} · {getMarketBadgeLabel(stock.market, stock.ticker)}
            </div>
          </div>
        </>
      )}
      <button className={`pill ${added ? "filled" : ""}`} disabled={disabled} onClick={onToggle}>
        {added ? "담김" : "+ 담기"}
      </button>
    </div>
  );
}

export default function WatchlistAddPage() {
  return (
    <Suspense fallback={null}>
      <WatchlistAddContent />
    </Suspense>
  );
}
