"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import type { CalendarEventItem } from "@/lib/calendar-events";
import { useWatchlist } from "@/lib/storage";
import { Stock } from "@/lib/types";

type SummaryItem = Stock & { close: number | null; changeRate: number | null; newsCount: number | null };
type CalendarCategoryFilter = "all" | "macro" | "earnings" | "dividend";

const CATEGORY_TABS: { key: CalendarCategoryFilter; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "macro", label: "거시경제" },
  { key: "earnings", label: "실적 발표" },
  { key: "dividend", label: "배당락" },
];

function dDayBadge(dDay: number): string {
  if (dDay === 0) return "D-Day";
  if (dDay > 0) return `D-${dDay}`;
  return `D+${Math.abs(dDay)}`;
}

function categoryMeta(category: CalendarEventItem["category"]): { label: string; color: string } {
  if (category === "earnings") return { label: "실적", color: "var(--accent)" };
  if (category === "dividend") return { label: "배당락", color: "var(--up)" };
  return { label: "매크로", color: "var(--muted)" };
}

export default function AlertsPage() {
  const { watchlist, loading: watchlistLoading } = useWatchlist();
  const [items, setItems] = useState<SummaryItem[] | null>(null);
  const [calendarState, setCalendarState] = useState<{
    key: string;
    events: CalendarEventItem[];
    baseDate: string;
  }>({
    key: "",
    events: [],
    baseDate: "",
  });
  const [categoryFilter, setCategoryFilter] = useState<CalendarCategoryFilter>("all");

  const tickerKey = useMemo(
    () =>
      watchlist
        .slice(0, 12)
        .map((stock) => stock.ticker)
        .join(","),
    [watchlist],
  );

  useEffect(() => {
    // 관심종목이 아직 서버에서 로딩 중이면 기다린다 — 안 그러면 빈 배열로 먼저 요약을 요청했다가
    // 실제 데이터가 도착한 뒤 다시 요청하는 낭비가 생긴다.
    if (watchlistLoading || watchlist.length === 0) return;
    let cancelled = false;
    fetch("/api/watchlist-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stocks: watchlist }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!cancelled) setItems(res.ok ? data.items : []);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [watchlist, watchlistLoading]);

  useEffect(() => {
    if (watchlistLoading) return;
    let cancelled = false;
    const query = tickerKey ? `?tickers=${encodeURIComponent(tickerKey)}` : "";
    fetch(`/api/calendar${query}`)
      .then(async (res) => {
        const data = await res.json();
        if (!cancelled) {
          setCalendarState({
            key: `loaded:${tickerKey}`,
            events: res.ok && Array.isArray(data.events) ? data.events : [],
            baseDate: typeof data.baseDate === "string" ? data.baseDate : "",
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCalendarState({
            key: `loaded:${tickerKey}`,
            events: [],
            baseDate: "",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tickerKey, watchlistLoading]);

  const loading = watchlistLoading || (watchlist.length > 0 && items === null);
  const calendarLoading = watchlistLoading || calendarState.key !== `loaded:${tickerKey}`;
  const withNews = (items ?? []).filter((item) => (item.newsCount ?? 0) > 0);
  const filteredEvents = useMemo(
    () =>
      categoryFilter === "all"
        ? calendarState.events
        : calendarState.events.filter((ev) => ev.category === categoryFilter),
    [calendarState.events, categoryFilter],
  );

  return (
    <AppShell narrow variant="intelligence">
      <div className="alerts-intelligence">
        <div className="topbar alerts-topbar">
          <div>
            <div className="eyebrow">ALERTS & CALENDAR</div>
            <div className="page-title">알림 · 경제 일정</div>
          </div>
          <Link href="/compare" className="muted" style={{ fontSize: 12.5 }}>
            ⚖️ 종목 비교 →
          </Link>
        </div>

        {/* 1. 오늘의 뉴스 알림 */}
        <section aria-label="오늘의 뉴스 알림" style={{ marginBottom: 28 }}>
          <div className="section-title" style={{ marginBottom: 10 }}>
            관심종목 뉴스 알림
          </div>

          {loading && <div className="muted" style={{ fontSize: 13 }}>불러오는 중…</div>}

          {!loading && withNews.length === 0 && (
            <div className="placeholder-box" style={{ padding: 24, fontSize: 13.5 }}>
              아직 새 뉴스 알림이 없어요.
            </div>
          )}

          {withNews.length > 0 && (
            <div className="list-panel">
              {withNews.map((stock) => (
                <Link
                  key={stock.ticker}
                  href={`/stock/${encodeURIComponent(stock.ticker)}?name=${encodeURIComponent(stock.name)}`}
                  className="list-row"
                  style={{ color: "inherit" }}
                >
                  <div className="stock-icon">{stock.name.slice(0, 1)}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{stock.name}</div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                      오늘 뉴스 {stock.newsCount}건 도착했어요
                    </div>
                  </div>
                  <span className="muted">→</span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 2. 경제 · 관심종목 풀 캘린더 */}
        <section aria-label="경제 및 관심종목 일정 캘린더">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
              marginBottom: 12,
            }}
          >
            <div>
              <div className="section-title" style={{ marginBottom: 2 }}>
                다가오는 경제 · 실적 · 배당 일정
              </div>
              <div className="muted" style={{ fontSize: 11.5 }}>
                FOMC·CPI·금통위 주요 매크로와 내 관심종목 실적·배당락 일정을 한눈에 모아봐요
                {calendarState.baseDate ? ` (${calendarState.baseDate} 기준)` : ""}
              </div>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="일정 카테고리 필터"
            style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}
          >
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`country-filter-pill${active ? " active" : ""}`}
                  onClick={() => setCategoryFilter(tab.key)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {calendarLoading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
              <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
              <div className="skeleton" style={{ height: 56, borderRadius: 12 }} />
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="placeholder-box" style={{ padding: 24, fontSize: 13 }}>
              선택한 카테고리에 예정된 일정이 없어요.
            </div>
          ) : (
            <div className="list-panel">
              {filteredEvents.map((ev) => {
                const badge = categoryMeta(ev.category);
                const content = (
                  <>
                    <div
                      style={{
                        minWidth: 54,
                        textAlign: "center",
                        padding: "5px 8px",
                        borderRadius: 8,
                        background: ev.dDay <= 3 ? "var(--accent-soft)" : "var(--bg-soft, rgba(255,255,255,0.04))",
                        color: ev.dDay <= 3 ? "var(--accent)" : "var(--ink)",
                        fontSize: 11.5,
                        fontWeight: 700,
                      }}
                    >
                      {dDayBadge(ev.dDay)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: "2px 6px",
                            borderRadius: 999,
                            border: "1px solid var(--line)",
                            color: badge.color,
                          }}
                        >
                          {badge.label}
                        </span>
                        <span style={{ fontSize: 13.5, fontWeight: 600 }}>{ev.title}</span>
                      </div>
                      <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                        {ev.date}
                        {ev.subtitle ? ` · ${ev.subtitle}` : ""}
                      </div>
                    </div>
                    {ev.ticker && <span className="muted">→</span>}
                  </>
                );

                return ev.ticker ? (
                  <Link
                    key={ev.id}
                    href={`/stock/${encodeURIComponent(ev.ticker)}`}
                    className="list-row"
                    style={{ color: "inherit", gap: 12 }}
                  >
                    {content}
                  </Link>
                ) : (
                  <div key={ev.id} className="list-row" style={{ gap: 12 }}>
                    {content}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
