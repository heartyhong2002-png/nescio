"use client";

import Link from "next/link";
import { memo, useEffect, useMemo, useState } from "react";
import { GlossaryText } from "@/components/GlossaryText";
import type { CalendarEventItem } from "@/lib/calendar-events";
import { getDailyQuiz } from "@/lib/glossary";
import type { MarketSession, MorningBriefing } from "@/lib/morning-briefing";
import { useOnboardingProfile } from "@/lib/storage";

const MOOD_META: Record<MorningBriefing["marketMood"], { label: string; color: string; bg: string }> = {
  bullish: { label: "강세 흐름", color: "#34d399", bg: "rgba(16, 185, 129, 0.14)" },
  bearish: { label: "약세 경계", color: "#f05a65", bg: "rgba(240, 90, 101, 0.14)" },
  mixed: { label: "혼조 장세", color: "#c4b5fd", bg: "rgba(139, 92, 246, 0.16)" },
};

const SESSION_TABS: ReadonlyArray<{ key: MarketSession; label: string; range: string; color: string; bg: string }> = [
  { key: "pre", label: "장 전", range: "00:00~08:59", color: "#c4b5fd", bg: "rgba(139, 92, 246, 0.16)" },
  { key: "intraday", label: "장 중", range: "09:00~15:29", color: "#34d399", bg: "rgba(16, 185, 129, 0.14)" },
  { key: "post", label: "장 후", range: "15:30~23:59", color: "#fbbf24", bg: "rgba(251, 191, 36, 0.14)" },
];

const CATEGORY_META: Record<CalendarEventItem["category"], { label: string }> = {
  macro: { label: "매크로" },
  earnings: { label: "실적" },
  dividend: { label: "배당락" },
};

export const MorningBriefingCard = memo(function MorningBriefingCard({ tickers }: { tickers: string[] }) {
  const tickerParam = useMemo(() => tickers.slice(0, 5).join(","), [tickers]);
  const { profile } = useOnboardingProfile();
  const persona = profile.persona ?? "general";
  const [selectedSession, setSelectedSession] = useState<MarketSession | "auto">("auto");
  const [briefing, setBriefing] = useState<MorningBriefing | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (tickerParam) params.set("tickers", tickerParam);
    params.set("persona", persona);
    if (selectedSession !== "auto") params.set("session", selectedSession);
    fetch(`/api/morning-briefing?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as MorningBriefing | { briefing?: MorningBriefing };
        const resolved = "briefing" in data && data.briefing ? data.briefing : "greetingTitle" in data ? data : null;
        if (!cancelled && resolved) setBriefing(resolved);
      })
      .catch(() => {
        /* 실패 시 조용히 숨김 */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tickerParam, persona, selectedSession]);

  if (!loading && !briefing) return null;

  const mood = briefing ? MOOD_META[briefing.marketMood] : MOOD_META.mixed;
  const activeSessionKey: MarketSession =
    selectedSession === "auto" ? (briefing?.session ?? "pre") : selectedSession;
  const sessionMeta = SESSION_TABS.find((t) => t.key === activeSessionKey) ?? SESSION_TABS[0];

  function handleSelectSession(next: MarketSession) {
    if (next === activeSessionKey && selectedSession !== "auto") return;
    setLoading(true);
    setSelectedSession(next);
  }

  return (
    <section className="card intel-card intel-card--briefing" aria-label="시간대별 시장 브리핑">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="dashboard-kicker" style={{ fontSize: 11 }}>
            {briefing?.sessionLabel ?? "시간대별 시장 브리핑"}
          </span>
          {briefing?.isWeekend && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "2px 8px",
                borderRadius: 999,
                color: "var(--muted)",
                background: "var(--surface-sunken)",
              }}
            >
              주말 휴장
            </span>
          )}
          {briefing && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "2px 8px",
                borderRadius: 999,
                color: mood.color,
                background: mood.bg,
              }}
            >
              {mood.label}
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div
            role="tablist"
            aria-label="주식시장 시간대 선택"
            style={{
              display: "inline-flex",
              padding: 2,
              borderRadius: 999,
              background: "var(--surface-sunken)",
              border: "1px solid var(--line)",
              gap: 2,
            }}
          >
            {SESSION_TABS.map((tab) => {
              const active = activeSessionKey === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={`KST ${tab.range}`}
                  onClick={() => handleSelectSession(tab.key)}
                  style={{
                    border: "none",
                    borderRadius: 999,
                    padding: "3px 10px",
                    fontSize: 11.5,
                    fontWeight: active ? 700 : 500,
                    color: active ? tab.color : "var(--muted)",
                    background: active ? tab.bg : "transparent",
                    cursor: "pointer",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {briefing && (
            <span className="muted" style={{ fontSize: 11 }}>
              {new Date(briefing.generatedAt).toLocaleTimeString("ko-KR", {
                timeZone: "Asia/Seoul",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              기준 · {sessionMeta.range}
            </span>
          )}
        </div>
      </div>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="skeleton" style={{ height: 20, width: "58%", borderRadius: 8 }} />
          <div className="skeleton" style={{ height: 15, width: "92%", borderRadius: 6 }} />
          <div className="skeleton" style={{ height: 15, width: "80%", borderRadius: 6 }} />
        </div>
      ) : briefing ? (
        <>
          <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.45, marginBottom: 12, color: "var(--ink)" }}>
            <GlossaryText text={briefing.greetingTitle} />
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5, lineHeight: 1.65, color: "var(--ink-soft)" }}>
            {briefing.bulletPoints.map((point, idx) => (
              <li key={idx}>
                <GlossaryText text={point} />
              </li>
            ))}
          </ul>
          {briefing.personalizedNote && (
            <div
              style={{
                marginTop: 14,
                padding: "12px 14px",
                borderRadius: 12,
                borderLeft: "3px solid var(--accent)",
                background: "var(--surface-sunken)",
                fontSize: 13,
                lineHeight: 1.6,
                color: "var(--ink-soft)",
              }}
            >
              <strong style={{ color: "var(--intel-accent-text)", marginRight: 6 }}>내 종목 체크</strong>
              <GlossaryText text={briefing.personalizedNote} />
            </div>
          )}
        </>
      ) : null}
    </section>
  );
});

export const UpcomingCalendarCard = memo(function UpcomingCalendarCard({ tickers }: { tickers: string[] }) {
  const tickerParam = useMemo(() => tickers.slice(0, 8).join(","), [tickers]);
  const [events, setEvents] = useState<CalendarEventItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const qs = tickerParam ? `?tickers=${encodeURIComponent(tickerParam)}` : "";
    fetch(`/api/calendar${qs}`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { events?: CalendarEventItem[] };
        if (!cancelled && Array.isArray(data.events)) {
          setEvents(data.events.slice(0, 3));
        }
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [tickerParam]);

  return (
    <section className="dashboard-summary-card" aria-label="다가오는 주요 일정">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 14 }}>
        <div>
          <div className="dashboard-kicker">CALENDAR</div>
          <h3>다가오는 핵심 일정</h3>
        </div>
        <Link href="/alerts" className="intel-card-link">
          전체 보기 →
        </Link>
      </div>

      {events === null ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="skeleton" style={{ height: 50, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 50, borderRadius: 12 }} />
        </div>
      ) : events.length === 0 ? (
        <div className="muted" style={{ fontSize: 13 }}>예정된 주요 일정이 없어요.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {events.map((ev) => {
            const cat = CATEGORY_META[ev.category];
            const dDayLabel = ev.dDay === 0 ? "D-Day" : ev.dDay > 0 ? `D-${ev.dDay}` : `D+${Math.abs(ev.dDay)}`;
            const imminent = ev.dDay <= 3;
            return (
              <div
                key={ev.id}
                style={{
                  padding: "12px 14px",
                  borderRadius: 14,
                  background: "var(--surface-sunken)",
                  border: "1px solid var(--line)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.45, color: "var(--ink)" }}>{ev.title}</div>
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                    {cat.label} · {ev.date.slice(5)}
                  </div>
                </div>
                <span
                  className="tabular-nums"
                  style={{
                    flexShrink: 0,
                    fontSize: 11.5,
                    fontWeight: 700,
                    padding: "4px 9px",
                    borderRadius: 8,
                    background: imminent ? "var(--accent-soft)" : "var(--surface)",
                    color: imminent ? "var(--intel-accent-text)" : "var(--muted)",
                  }}
                >
                  {dDayLabel}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});

export const DailyQuizCard = memo(function DailyQuizCard() {
  const quiz = useMemo(() => getDailyQuiz(), []);
  const [selected, setSelected] = useState<number | null>(null);
  const [open, setOpen] = useState(true);
  const answered = selected !== null;
  const isCorrect = selected === quiz.answerIndex;

  return (
    <section className="dashboard-summary-card" aria-label="오늘의 1분 퀴즈">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: open ? 12 : 0 }}>
        <div>
          <div className="dashboard-kicker">DAILY QUIZ</div>
          <h3>오늘의 1분 투자 상식</h3>
        </div>
        <button
          type="button"
          className="btn-ghost"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          style={{ fontSize: 12, fontWeight: 600 }}
        >
          {open ? "접기" : "펼치기"}
        </button>
      </div>

      {open && (
        <>
          <p style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 600, lineHeight: 1.55, color: "var(--ink)" }}>
            <GlossaryText text={quiz.question} />
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {quiz.options.map((opt, idx) => {
              const isThisCorrect = idx === quiz.answerIndex;
              const isThisSelected = idx === selected;
              let borderColor = "var(--line)";
              let bg = "var(--surface-sunken)";
              if (answered) {
                if (isThisCorrect) {
                  borderColor = "#34d399";
                  bg = "rgba(16, 185, 129, 0.12)";
                } else if (isThisSelected) {
                  borderColor = "var(--up)";
                  bg = "rgba(240, 90, 101, 0.12)";
                }
              }
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelected(idx)}
                  style={{
                    textAlign: "left",
                    padding: "10px 13px",
                    borderRadius: 12,
                    border: `1px solid ${borderColor}`,
                    background: bg,
                    color: "var(--ink)",
                    fontSize: 13,
                    lineHeight: 1.5,
                    cursor: "pointer",
                  }}
                >
                  <strong style={{ marginRight: 6, color: "var(--muted)" }}>{idx + 1}.</strong>
                  {opt}
                </button>
              );
            })}
          </div>

          {answered && (
            <div
              style={{
                marginTop: 12,
                padding: "12px 14px",
                borderRadius: 12,
                background: isCorrect ? "rgba(16, 185, 129, 0.1)" : "var(--accent-soft)",
                border: `1px solid ${isCorrect ? "rgba(52, 211, 153, 0.28)" : "var(--intel-accent-border)"}`,
                fontSize: 12.5,
                lineHeight: 1.65,
                color: "var(--ink-soft)",
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 4, color: isCorrect ? "#34d399" : "var(--intel-accent-text)" }}>
                {isCorrect ? "정답이에요" : `정답은 ${quiz.answerIndex + 1}번이에요`}
              </div>
              <GlossaryText text={quiz.explanation} />
            </div>
          )}
        </>
      )}
    </section>
  );
});
