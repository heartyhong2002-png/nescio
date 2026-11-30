"use client";

import { memo, useState } from "react";

const INACCURATE_REASONS = ["수치·가격 오류", "관련 없는 뉴스", "설명 부족"] as const;

export const BriefingFeedbackBar = memo(function BriefingFeedbackBar({
  ticker,
  stockName,
  generatedAt,
}: {
  ticker: string;
  stockName: string;
  generatedAt: string;
}) {
  const [submittedVote, setSubmittedVote] = useState<"helpful" | "inaccurate" | null>(null);
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [showReasons, setShowReasons] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function submitFeedback(vote: "helpful" | "inaccurate", reason?: string) {
    if (submitting) return;
    setSubmitting(true);
    try {
      await fetch("/api/feedback/briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker, stockName, generatedAt, vote, reason }),
      });
      setSubmittedVote(vote);
      if (reason) setSelectedReason(reason);
      setShowReasons(false);
    } catch {
      // 피드백 실패는 사용자 흐름을 방해하지 않는다.
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        marginTop: 12,
        paddingTop: 10,
        borderTop: "1px solid var(--line)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span className="muted" style={{ fontSize: 11.5 }}>
          {submittedVote === "helpful"
            ? "피드백 감사합니다! 더 정확한 브리핑에 반영할게요."
            : submittedVote === "inaccurate"
              ? `제보 감사합니다${selectedReason ? ` (${selectedReason})` : ""}. 원인 정제 품질을 점검할게요.`
              : "이 AI 브리핑이 정확했나요?"}
        </span>

        {!submittedVote && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              className="chip"
              disabled={submitting}
              onClick={() => void submitFeedback("helpful")}
              style={{ fontSize: 11.5, padding: "4px 10px" }}
            >
              👍 정확해요
            </button>
            <button
              type="button"
              className="chip"
              disabled={submitting}
              onClick={() => setShowReasons((prev) => !prev)}
              style={{ fontSize: 11.5, padding: "4px 10px" }}
            >
              👎 사실과 달라요
            </button>
          </div>
        )}
      </div>

      {showReasons && !submittedVote && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span className="muted" style={{ fontSize: 11 }}>어떤 점이 아쉬웠나요?</span>
          {INACCURATE_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              className="chip"
              disabled={submitting}
              onClick={() => void submitFeedback("inaccurate", reason)}
              style={{ fontSize: 11, padding: "3px 9px" }}
            >
              {reason}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
