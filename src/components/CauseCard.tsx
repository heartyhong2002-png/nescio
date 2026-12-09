import { GlossaryText } from "@/components/GlossaryText";
import { EVIDENCE_BADGE_META } from "@/lib/briefing-verifier";
import { Cause } from "@/lib/types";

const IMPACT_LABEL: Record<Cause["impact"], string> = {
  high: "핵심 요인",
  medium: "보조 요인",
  low: "참고 요인",
};

const IMPACT_COLOR: Record<Cause["impact"], string> = {
  high: "var(--up)",
  medium: "var(--accent)",
  low: "var(--muted)",
};

function CauseCardBody({ cause }: { cause: Cause }) {
  const evidence = cause.evidenceType ? EVIDENCE_BADGE_META[cause.evidenceType] : null;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: IMPACT_COLOR[cause.impact], flexShrink: 0 }} />
          <span className="muted" style={{ fontSize: 11, fontWeight: 600 }}>
            {IMPACT_LABEL[cause.impact]}
          </span>
        </div>
        {evidence && (
          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)" }}>
            {evidence.label}
          </span>
        )}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6, lineHeight: 1.45, color: "var(--ink)" }}>{cause.title}</div>
      <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
        <GlossaryText text={cause.summary} />
      </div>
    </>
  );
}

const cardStyle = (active?: boolean): React.CSSProperties => ({
  display: "block",
  width: "100%",
  height: "100%",
  textAlign: "left",
  color: "inherit",
  borderColor: active ? "var(--accent)" : undefined,
  borderWidth: active ? 1.5 : 1,
  background: active ? "var(--accent-soft)" : undefined,
  cursor: "pointer",
});

export function CauseCardButton({ cause, onClick, active }: { cause: Cause; onClick: () => void; active?: boolean }) {
  return (
    <button type="button" className="card-outline" style={cardStyle(active)} onClick={onClick}>
      <CauseCardBody cause={cause} />
    </button>
  );
}
