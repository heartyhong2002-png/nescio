"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import CompanyLogo from "@/components/CompanyLogo";
import { getMarketBadgeLabel } from "@/lib/format";
import { useLastViewedStock } from "@/lib/last-stock";
import { useAuth, useWatchlist } from "@/lib/storage";
import type { Stock } from "@/lib/types";
import SiteHeader from "./SiteHeader";
import BottomNav from "./BottomNav";

const INTELLIGENCE_NAV = [
  { href: "/", label: "브리핑", icon: "grid" },
  { href: "/stock", label: "종목 분석", icon: "chart" },
  { href: "/compare", label: "종목 비교", icon: "compare" },
  { href: "/watchlist/add", label: "관심종목", icon: "star" },
  { href: "/ipo", label: "공모주", icon: "calendar" },
  { href: "/exchange-rates", label: "글로벌", icon: "globe" },
  { href: "/geopolitics", label: "정세·정책", icon: "landmark" },
  { href: "/alerts", label: "알림·일정", icon: "bell" },
  { href: "/feedback", label: "1:1 제보", icon: "message" },
] as const;

function WorkspaceIcon({ name }: { name: (typeof INTELLIGENCE_NAV)[number]["icon"] }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    chart: <><path d="M4 19V9M10 19V5M16 19v-7M22 19H2" /></>,
    compare: <><path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3" /><path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" /><path d="M12 20V4" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" /></>,
    landmark: <><path d="M3 21h18" /><path d="M4 10h16" /><path d="M6 10v8M10 10v8M14 10v8M18 10v8" /><path d="M12 3 3 8h18l-9-5Z" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    message: <><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></>,
  };

  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

function IntelligenceSidebar() {
  const pathname = usePathname();
  const { watchlist } = useWatchlist();
  const { user, loading } = useAuth();
  const lastStock = useLastViewedStock();

  const targetStock = lastStock ?? watchlist[0] ?? { ticker: "005930", name: "삼성전자" };
  const stockHref = `/stock/${encodeURIComponent(targetStock.ticker)}?name=${encodeURIComponent(targetStock.name)}`;
  const loginHref = pathname && pathname !== "/" && !pathname.startsWith("/onboarding")
    ? `/onboarding/login?next=${encodeURIComponent(pathname)}`
    : "/onboarding/login";

  return (
    <aside className="workspace-sidebar" aria-label="주요 메뉴">
      <Link href="/" className="workspace-brand" aria-label="nescio 브리핑 홈">
        <span className="workspace-brand-mark" aria-hidden="true"><i /></span>
        <span>nescio<small>MARKET INTELLIGENCE</small></span>
      </Link>

      <div className="workspace-nav-caption">WORKSPACE</div>
      <nav className="workspace-nav">
        {INTELLIGENCE_NAV.map((item) => {
          const href = item.href === "/stock" ? stockHref : item.href;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const isProtectedRoute = item.href === "/watchlist/add" || item.href === "/alerts";
          return (
            <Link
              key={item.href}
              href={href}
              prefetch={isProtectedRoute ? false : undefined}
              className={`workspace-nav-item${active ? " active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <WorkspaceIcon name={item.icon} />
              <span>{item.label}</span>
              {item.label === "관심종목" && watchlist.length > 0 && <span className="workspace-nav-count">{watchlist.length}</span>}
            </Link>
          );
        })}
      </nav>

      <Link href="/alerts" prefetch={false} className="workspace-brief-link">
        <span className="workspace-brief-eyebrow">MARKET SIGNAL</span>
        <strong>관심종목의 변동을<br />놓치지 마세요</strong>
        <span className="workspace-brief-action">가격 알림 확인 <span aria-hidden="true">→</span></span>
      </Link>

      <Link href={user ? "/my" : loginHref} prefetch={false} className="workspace-profile">
        <span className="workspace-avatar" aria-hidden="true">{user?.email?.slice(0, 1).toUpperCase() ?? "G"}</span>
        <span className="workspace-profile-copy"><strong>{loading ? "계정 확인 중" : user?.email?.split("@")[0] ?? "게스트 둘러보기"}</strong><small>{user ? "개인 투자자" : "로그인하고 내 종목 저장"}</small></span>
        <span className="workspace-profile-chevron" aria-hidden="true">›</span>
      </Link>
    </aside>
  );
}

const QUICK_SUGGESTIONS: Stock[] = [
  { ticker: "005930", name: "삼성전자", market: "KOSPI" },
  { ticker: "NVDA", name: "엔비디아", market: "NASDAQ" },
  { ticker: "AAPL", name: "애플", market: "NASDAQ" },
  { ticker: "9697.T", name: "캡콤", market: "TSE" },
  { ticker: "2330.TW", name: "TSMC", market: "TWSE" },
];

function IntelligenceTopbar() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [searchState, setSearchState] = useState<{ query: string; items: Stock[] }>({
    query: "",
    items: [],
  });

  const trimmedQuery = query.trim();
  const loading = trimmedQuery.length > 0 && searchState.query !== trimmedQuery;
  const results = trimmedQuery.length > 0 && searchState.query === trimmedQuery ? searchState.items : [];

  useEffect(() => {
    if (!trimmedQuery) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetch(`/api/stocks?q=${encodeURIComponent(trimmedQuery)}`)
        .then(async (res) => {
          if (!res.ok) return [];
          const data = (await res.json()) as { stocks?: Stock[]; items?: Stock[] };
          const list = Array.isArray(data.stocks) ? data.stocks : Array.isArray(data.items) ? data.items : [];
          return list.slice(0, 8);
        })
        .then((items) => {
          if (!cancelled) setSearchState({ query: trimmedQuery, items });
        })
        .catch(() => {
          if (!cancelled) setSearchState({ query: trimmedQuery, items: [] });
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmedQuery]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleSelect(stock: Stock) {
    setOpen(false);
    setQuery("");
    router.push(`/stock/${encodeURIComponent(stock.ticker)}?name=${encodeURIComponent(stock.name)}`);
  }

  return (
    <header className="workspace-topbar">
      <div className="workspace-search-wrap" ref={wrapRef}>
        <div className="workspace-search">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
          <input
            type="search"
            role="combobox"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder="국내·해외 종목 검색 (삼성전자, 엔비디아, 7203.T)"
            aria-label="국내 및 해외 종목 빠른 검색"
            aria-expanded={open}
            aria-controls="workspace-search-listbox"
            aria-autocomplete="list"
          />
          {query && (
            <button
              type="button"
              className="workspace-search-clear"
              onClick={() => {
                setQuery("");
                setSearchState({ query: "", items: [] });
              }}
              aria-label="검색어 지우기"
            >
              ×
            </button>
          )}
        </div>

        {open && (
          <div id="workspace-search-listbox" className="workspace-search-dropdown" role="listbox" aria-label="종목 검색 결과">
            {trimmedQuery.length === 0 ? (
              <>
                <div className="eyebrow" style={{ padding: "6px 10px 6px" }}>
                  인기 종목 바로가기
                </div>
                {QUICK_SUGGESTIONS.map((stock) => (
                  <button
                    key={stock.ticker}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="workspace-search-item"
                    onClick={() => handleSelect(stock)}
                  >
                    <span className="workspace-search-item-main">
                      <CompanyLogo name={stock.name} ticker={stock.ticker} size={30} />
                      <span className="workspace-search-item-name">{stock.name}</span>
                      <span className="workspace-search-item-meta">{stock.ticker}</span>
                    </span>
                    <span className="workspace-search-item-meta">
                      {getMarketBadgeLabel(stock.market, stock.ticker)}
                    </span>
                  </button>
                ))}
                <div style={{ borderTop: "1px solid var(--line)", marginTop: 6, paddingTop: 6, paddingLeft: 10 }}>
                  <Link href="/watchlist/add" onClick={() => setOpen(false)} className="intel-card-link">
                    전체 종목 둘러보기 →
                  </Link>
                </div>
              </>
            ) : loading ? (
              <div className="workspace-search-status">종목 검색 중…</div>
            ) : results.length === 0 ? (
              <div className="workspace-search-status">
                일치하는 종목이 없어요.{" "}
                <Link href="/watchlist/add" onClick={() => setOpen(false)} className="intel-card-link">
                  전체 목록에서 찾기 →
                </Link>
              </div>
            ) : (
              results.map((stock) => (
                <button
                  key={stock.ticker}
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="workspace-search-item"
                  onClick={() => handleSelect(stock)}
                >
                  <span className="workspace-search-item-main">
                    <CompanyLogo name={stock.name} ticker={stock.ticker} size={30} />
                    <span className="workspace-search-item-name">{stock.name}</span>
                    <span className="workspace-search-item-meta">{stock.ticker}</span>
                  </span>
                  <span className="workspace-search-item-meta">
                    {getMarketBadgeLabel(stock.market, stock.ticker)}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="workspace-topbar-actions">
        <span className="workspace-market-status"><i /> 한국 · 미국 · 유럽 · 아시아</span>
        <Link href="/alerts" className="workspace-icon-link" aria-label="알림 및 일정">
          <WorkspaceIcon name="bell" />
          <i aria-hidden="true" />
        </Link>
        {!authLoading && !user && (
          <Link href="/onboarding/login" className="btn btn-primary" style={{ padding: "7px 14px", fontSize: 13, minHeight: "unset", height: "auto", borderRadius: 999 }}>
            로그인
          </Link>
        )}
      </div>
    </header>
  );
}

/**
 * 앱 공통 크롬: 인텔리전스 화면은 데스크톱 사이드 내비게이션, 모바일은 하단 탭바.
 */
export default function AppShell({
  children,
  narrow,
  bare,
  variant = "default",
}: {
  children: ReactNode;
  narrow?: boolean;
  bare?: boolean;
  variant?: "default" | "intelligence";
}) {
  return (
    <div className={`page${variant === "intelligence" ? " intelligence-page" : ""}`}>
      {!bare && variant === "intelligence" && <IntelligenceSidebar />}
      {!bare && variant === "intelligence" && <IntelligenceTopbar />}
      {!bare && variant === "default" && <SiteHeader />}
      <main className={`app-main${bare ? "" : " with-bottom-nav"}${narrow ? " narrow" : ""}`}>{children}</main>
      {!bare && <BottomNav variant={variant} />}
    </div>
  );
}
