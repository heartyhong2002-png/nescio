"use client";

import Link from "next/link";
import { memo, useEffect, useMemo, useState } from "react";
import { GlossaryText } from "@/components/GlossaryText";
import type { CalendarEventItem } from "@/lib/calendar-events";
import { getDailyQuiz } from "@/lib/glossary";
import type { MorningBriefing } from "@/lib/morning-briefing";

const MOOD_META: Record<MorningBriefing["marketMood"], { label: string; color: string; bg: string }> = {
  bullish: { label: "강세 흐름", color: "#34d399", bg: "rgba(16, 185, 129, 0.14)" },
  bearish: { label: "약세 경계", color: "#f87171", bg: "rgba(239, 68, 68, 0.14)" },
  mixed: { label: "혼조 장세", color: "#c4b5fd", bg: "rgba(139, 92, 246, 0.16)" },
};

const CATEGORY_META: Record<CalendarEventItem["category"], { label: string; color: string; bg: string }> = {
  macro: { label: "매크로", color: "#f472b6", bg: "rgba(244, 114, 182, 0.14)" },
  earnings: { label: "실적", color: "#a78bfa", bg: "rgba(167, 139, 250, 0.16)" },
  dividend: { label: "배당락", color: "#34d399", bg: "rgba(52, 211, 153, 0.14)" },
};

export const MorningBriefingCard = memo(function MorningBriefingCard({ tickers }: { tickers: string[] }) {
  const tickerParam = useMemo(() => tickers.slice(0, 5).join(","), [tickers]);
  const [briefing, setBriefing] = useState<MorningBriefing | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const qs = tickerParam ? `?tickers=${encodeURIComponent(tickerParam)}` : "";
    fetch(`/api/morning-briefing${qs}`)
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
  }, [tickerParam]);

  if (!loading && !briefing) return null;

  const mood = briefing ? MOOD_META[briefing.marketMood] : MOOD_META.mixed;

  return (
    <section
      className="card"
      aria-label="밤사이 1분 모닝 브리핑"
      style={{
        marginBottom: 20,
        padding: "16px 18px",
        borderRadius: 16,
        border: "1px solid rgba(167, 139, 250, 0.25)",
        background: "linear-gradient(135deg, rgba(38, 25, 56, 0.9), rgba(24, 17, 34, 0.92))",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.06em", color: "#d6b7f7" }}>
            ☀️ 1분 모닝 브리핑
          </span>
          {briefing && (
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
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
        {briefing && (
          <span className="muted" style={{ fontSize: 10.5 }}>
            {new Date(briefing.generatedAt).toLocaleTimeString("ko-KR", {
              timeZone: "Asia/Seoul",
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            기준
          </span>
        )}
      </div>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="skeleton" style={{ height: 18, width: "60%", borderRadius: 6 }} />
          <div className="skeleton" style={{ height: 14, width: "92%", borderRadius: 6 }} />
          <div className="skeleton" style={{ height: 14, width: "84%", borderRadius: 6 }} />
        </div>
      ) : briefing ? (
        <>
          <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.45, marginBottom: 10 }}>
            <GlossaryText text={briefing.greetingTitle} />
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, lineHeight: 1.6, color: "var(--ink-soft)" }}>
            {briefing.bulletPoints.map((point, idx) => (
              <li key={idx}>
                <GlossaryText text={point} />
              </li>
            ))}
          </ul>
          {briefing.personalizedNote && (
            <div
              style={{
                marginTop: 10,
                padding: "9px 12px",
                borderRadius: 10,
                background: "rgba(243, 111, 186, 0.1)",
                border: "1px solid rgba(243, 111, 186, 0.25)",
                fontSize: 12,
                lineHeight: 1.55,
              }}
            >
              <strong style={{ color: "#ff9ed0", marginRight: 6 }}>내 종목 체크</strong>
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
          setEvents(data.events.slice(0, 4));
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
    <div className="dashboard-summary-card" style={{ marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
        <div>
          <div className="dashboard-kicker">CALENDAR</div>
          <h3 style={{ margin: "4px 0 0", fontSize: 15, fontWeight: 700 }}>다가오는 주요 일정</h3>
        </div>
        <Link href="/alerts" style={{ fontSize: 11.5, color: "#fd83bf", fontWeight: 700 }}>
          전체 →
        </Link>
      </div>

      {events === null ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="skeleton" style={{ height: 42, borderRadius: 8 }} />
          <div className="skeleton" style={{ height: 42, borderRadius: 8 }} />
        </div>
      ) : events.length === 0 ? (
        <div className="muted" style={{ fontSize: 12 }}>예정된 주요 일정이 없어요.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {events.map((ev) => {
            const cat = CATEGORY_META[ev.category];
            const dDayLabel = ev.dDay === 0 ? "D-Day" : ev.dDay > 0 ? `D-${ev.dDay}` : `D+${Math.abs(ev.dDay)}`;
            return (
              <div
                key={ev.id}
                style={{
                  padding: "9px 10px",
                  borderRadius: 10,
                  background: "rgba(255, 255, 255, 0.03)",
                  border: "1px solid var(--line)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 4 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 999, color: cat.color, background: cat.bg }}>
                    {cat.label}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: ev.dDay <= 3 ? "#ff82bd" : "var(--muted)" }}>
                    {dDayLabel} · {ev.date.slice(5)}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.4 }}>{ev.title}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

export const DailyQuizCard = memo(function DailyQuizCard() {
  const quiz = useMemo(() => getDailyQuiz(), []);
  const [selected, setSelected] = useState<number | null>(null);
  const answered = selected !== null;
  const isCorrect = selected === quiz.answerIndex;

  return (
    <div className="dashboard-summary-card" style={{ marginTop: 16 }} aria-label="오늘의 투자 퀴즈">
      <div className="dashboard-kicker">DAILY QUIZ · 1분 투자 상식</div>
      <h3 style={{ margin: "6px 0 10px", fontSize: 14, fontWeight: 700, lineHeight: 1.5 }}>
        <GlossaryText text={quiz.question} />
      </h3>

      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {quiz.options.map((opt, idx) => {
          const isThisCorrect = idx === quiz.answerIndex;
          const isThisSelected = idx === selected;
          let borderColor = "var(--line)";
          let bg = "rgba(255, 255, 255, 0.025)";
          if (answered) {
            if (isThisCorrect) {
              borderColor = "#34d399";
              bg = "rgba(16, 185, 129, 0.14)";
            } else if (isThisSelected) {
              borderColor = "#f87171";
              bg = "rgba(239, 68, 68, 0.14)";
            }
          }
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSelected(idx)}
              style={{
                textAlign: "left",
                padding: "8px 11px",
                borderRadius: 10,
                border: `1px solid ${borderColor}`,
                background: bg,
                color: "var(--ink)",
                fontSize: 12,
                lineHeight: 1.45,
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
            marginTop: 10,
            padding: "10px 12px",
            borderRadius: 10,
            background: isCorrect ? "rgba(16, 185, 129, 0.1)" : "rgba(243, 111, 186, 0.1)",
            border: `1px solid ${isCorrect ? "rgba(52, 211, 153, 0.3)" : "rgba(243, 111, 186, 0.3)"}`,
            fontSize: 12,
            lineHeight: 1.6,
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4, color: isCorrect ? "#34d399" : "#ff9ed0" }}>
            {isCorrect ? "🎉 정답이에요!" : `💡 정답은 ${quiz.answerIndex + 1}번이에요.`}
          </div>
          <GlossaryText text={quiz.explanation} />
        </div>
      )}
    </div>
  );
});
