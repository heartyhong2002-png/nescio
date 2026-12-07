"use client";

import { useEffect, useMemo, useState } from "react";
import { tokenizeGlossaryText, type GlossaryEntry } from "@/lib/glossary";

export interface GlossaryTextProps {
  text: string;
  className?: string;
}

/**
 * 본문 텍스트 내 금융·공시·매크로 용어를 은은한 점선 밑줄 버튼으로 강조하고,
 * 클릭/탭 시 초보자용 1줄 설명과 예시를 모달 팝오버로 보여주는 경량 컴포넌트.
 */
export function GlossaryText({ text, className }: GlossaryTextProps) {
  const segments = useMemo(() => tokenizeGlossaryText(text), [text]);
  const [activeEntry, setActiveEntry] = useState<GlossaryEntry | null>(null);

  useEffect(() => {
    if (!activeEntry) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveEntry(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeEntry]);

  return (
    <>
      <span className={className}>
        {segments.map((seg, idx) =>
          seg.type === "term" && seg.entry ? (
            <button
              key={`${seg.text}-${idx}`}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setActiveEntry(seg.entry ?? null);
              }}
              aria-label={`${seg.entry.term} 용어 설명 보기`}
              className="glossary-trigger"
            >
              {seg.text}
            </button>
          ) : (
            <span key={idx}>{seg.text}</span>
          ),
        )}
      </span>

      {activeEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeEntry.term} 용어 사전`}
          onClick={() => setActiveEntry(null)}
          className="glossary-backdrop"
        >
          <div onClick={(event) => event.stopPropagation()} className="glossary-dialog">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 16, color: "var(--ink)" }}>{activeEntry.term}</strong>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: "var(--accent-soft)",
                    color: "var(--intel-accent-text, var(--accent))",
                  }}
                >
                  {activeEntry.category}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveEntry(null)}
                aria-label="용어 설명 닫기"
                className="glossary-close-btn"
              >
                닫기
              </button>
            </div>

            <p style={{ margin: "14px 0 0", fontSize: 14, lineHeight: 1.65, color: "var(--ink)" }}>
              {activeEntry.shortDesc}
            </p>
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
              <strong style={{ display: "block", marginBottom: 4, fontSize: 11, color: "var(--intel-accent-text, var(--accent))" }}>
                쉬운 예시
              </strong>
              {activeEntry.example}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
