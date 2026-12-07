import { EVIDENCE_BADGE_META } from "@/lib/briefing-verifier";
import { safeExternalUrl } from "@/lib/security";
import { Analysis, Cause } from "@/lib/types";
import { GlossaryText } from "./GlossaryText";

const LANGUAGE_BADGES: Record<string, string> = {
  ja: "일본 현지",
  "zh-CN": "중국 현지",
  "zh-TW": "대만·홍콩 현지",
  de: "독일 현지",
  fr: "프랑스 현지",
  nl: "네덜란드 현지",
  vi: "베트남 현지",
  id: "인도네시아 현지",
  th: "태국 현지",
  en: "영문 해외",
};

export default function CauseDetailView({ analysis, cause }: { analysis: Analysis; cause: Cause }) {
  const sourceNews = cause.newsIndices.map((index) => analysis.news[index]).filter(Boolean);
  const evidence = cause.evidenceType ? EVIDENCE_BADGE_META[cause.evidenceType] : null;

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
        <div className="eyebrow">
          원인 브리핑 · {cause.title}
        </div>
        {evidence && (
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: 999,
              color: evidence.color,
              background: evidence.bg,
            }}
          >
            {evidence.label}
          </span>
        )}
      </div>
      <div className="title-md" style={{ lineHeight: 1.45, marginBottom: 12 }}>
        왜 그렇게 움직였나요?
      </div>

      {cause.conclusion && (
        <div
          className="card-outline"
          style={{
            border: "1px solid var(--intel-accent-border, var(--accent))",
            background: "var(--accent-soft)",
            marginBottom: 22,
          }}
        >
          <div className="eyebrow" style={{ marginBottom: 6, color: "var(--intel-accent-text, var(--accent))" }}>
            한 줄로 말하면
          </div>
          <div style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.65, color: "var(--ink)" }}>
            <GlossaryText text={cause.conclusion} />
          </div>
        </div>
      )}

      {cause.timeline.length > 0 && (
        <>
          <div className="section-title" style={{ marginBottom: 12 }}>
            순서대로 정리하면
          </div>
          <div style={{ marginBottom: 22 }}>
            {cause.timeline.map((step, index) => (
              <div key={index} className="timeline-step">
                <div className="timeline-rail">
                  <div className="timeline-num">{index + 1}</div>
                  {index < cause.timeline.length - 1 && <div className="timeline-line" />}
                </div>
                <div className="timeline-body">
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{step.title}</div>
                  <div className="muted" style={{ fontSize: 12, lineHeight: 1.55, marginTop: 4 }}>
                    <GlossaryText text={step.desc} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {sourceNews.length > 0 && (
        <>
          <div className="section-title">이 이야기가 나온 뉴스 {sourceNews.length}개</div>
          <div style={{ borderTop: "1px solid var(--line)", marginBottom: 20 }}>
            {sourceNews.map((item) => {
              const langBadge = item.language && item.language !== "ko" ? LANGUAGE_BADGES[item.language] ?? "해외" : null;
              const safeHref = safeExternalUrl(item.link);
              const content = (
                <>
                  <div style={{ fontSize: 12, lineHeight: 1.5, fontWeight: item.translatedTitle ? 500 : 400 }}>
                    {item.translatedTitle || item.title}
                  </div>
                  {item.translatedTitle && (
                    <div className="muted" style={{ fontSize: 10.5, lineHeight: 1.4, marginTop: 2 }}>
                      원문: {item.title}
                    </div>
                  )}
                  <div className="muted" style={{ fontSize: 10, marginTop: 4, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    {item.source && <span>{item.source}</span>}
                    {langBadge && (
                      <span style={{ padding: "1px 5px", borderRadius: 4, border: "1px solid var(--line)", fontSize: 9 }}>
                        {langBadge}
                      </span>
                    )}
                    <span>{new Date(item.pubDate).toLocaleDateString("ko-KR")}</span>
                  </div>
                </>
              );
              return safeHref ? (
                <a key={item.link} href={safeHref} target="_blank" rel="noopener noreferrer" style={{ display: "block", padding: "11px 0", borderBottom: "1px solid var(--line)", color: "inherit" }}>
                  {content}
                </a>
              ) : (
                <div key={item.link} style={{ display: "block", padding: "11px 0", borderBottom: "1px solid var(--line)", color: "inherit" }}>
                  {content}
                </div>
              );
            })}
          </div>
        </>
      )}

      {(cause.expertOpinions.bullish.count > 0 || cause.expertOpinions.bearish.count > 0) && (
        <>
          <div className="section-title">전문가는 이렇게 봐요</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
            <div className="card-outline" style={{ flex: 1 }}>
              <div className="muted" style={{ fontSize: 10 }}>
                오를 것 같다 {cause.expertOpinions.bullish.count}명
              </div>
              <div className="muted" style={{ fontSize: 11, lineHeight: 1.5, marginTop: 5 }}>
                {cause.expertOpinions.bullish.summary}
              </div>
            </div>
            <div className="card-outline" style={{ flex: 1 }}>
              <div className="muted" style={{ fontSize: 10 }}>
                조심하자는 의견 {cause.expertOpinions.bearish.count}명
              </div>
              <div className="muted" style={{ fontSize: 11, lineHeight: 1.5, marginTop: 5 }}>
                {cause.expertOpinions.bearish.summary}
              </div>
            </div>
          </div>
        </>
      )}

      {cause.similarCase && (
        <div className="hero-card">
          <div className="eyebrow" style={{ marginBottom: 5 }}>
            비슷한 일이 있었을 때
          </div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.92)", lineHeight: 1.55 }}>{cause.similarCase}</div>
        </div>
      )}
    </>
  );
}
