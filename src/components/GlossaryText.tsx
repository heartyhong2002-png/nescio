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
              style={{
                display: "inline",
                padding: 0,
                margin: 0,
                border: 0,
                borderBottom: "1px dotted #a78bfa",
                background: "transparent",
                color: "inherit",
                font: "inherit",
                cursor: "pointer",
                textUnderlineOffset: "3px",
              }}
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
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            background: "rgba(13, 10, 15, 0.72)",
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 400,
              padding: "18px 20px",
              borderRadius: 14,
              border: "1px solid #392b3e",
              background: "#1a141d",
              color: "#f7eef5",
              boxShadow: "0 16px 40px rgba(0, 0, 0, 0.45)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 16, color: "#f7eef5" }}>{activeEntry.term}</strong>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: "rgba(139, 92, 246, 0.16)",
                    color: "#c4b5fd",
                  }}
                >
                  {activeEntry.category}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveEntry(null)}
                aria-label="용어 설명 닫기"
                style={{
                  border: "1px solid #392b3e",
                  borderRadius: 8,
                  background: "#211924",
                  color: "#a898a7",
                  fontSize: 12,
                  padding: "4px 9px",
                  cursor: "pointer",
                }}
              >
                닫기
              </button>
            </div>

            <p style={{ margin: "12px 0 0", fontSize: 13.5, lineHeight: 1.6, color: "#f7eef5" }}>
              {activeEntry.shortDesc}
            </p>
            <div
              style={{
                marginTop: 12,
                padding: "10px 12px",
                borderRadius: 8,
                borderLeft: "2px solid #f36fba",
                background: "#211924",
                fontSize: 12.5,
                lineHeight: 1.55,
                color: "#c9bcc8",
              }}
            >
              <strong style={{ display: "block", marginBottom: 4, fontSize: 11, color: "#f36fba" }}>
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
