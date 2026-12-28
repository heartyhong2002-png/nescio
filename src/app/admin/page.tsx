"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";

type CacheEntry = {
  cache_key: string;
  expires_at: string;
  stale_until: string;
  updated_at: string;
};

type AuditLog = {
  id: string;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

type AdminOverview = {
  adminEmail: string | null;
  integrations: Record<string, boolean>;
  stats: {
    totalUsers: number;
    onboardedUsers: number;
    watchlistCount: number;
    topTickers: Array<{ ticker: string; name: string; count: number }>;
  };
  feedbackStats: {
    total: number;
    received: number;
    inProgress: number;
    resolved: number;
  };
  cache: {
    total: number;
    entries: CacheEntry[];
  };
  audit: {
    ready: boolean;
    logs: AuditLog[];
  };
  notice?: string;
};

const INTEGRATION_LABELS: Record<string, string> = {
  supabase: "Supabase 공개 키",
  supabaseServiceRole: "Supabase Service Role",
  upstashRedis: "Upstash Redis",
  kis: "한국투자증권 (KIS)",
  dart: "DART 전자공시",
  naver: "Naver 뉴스 API",
  gemini: "Gemini API",
  openai: "OpenAI API",
  qwen: "Qwen API",
  deepseek: "DeepSeek API",
  exaone: "EXAONE API",
  adminEmails: "ADMIN_EMAILS",
};

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour12: false });
}

export default function AdminPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [prefix, setPrefix] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    setForbidden(false);
    setMfaRequired(false);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as AdminOverview & {
        error?: string;
        mfaRequired?: boolean;
      };
      if (res.status === 403) {
        if (json.mfaRequired) {
          setMfaRequired(true);
        } else {
          setForbidden(true);
        }
        setError(json.error || "접근 권한이 없습니다.");
        setData(null);
        return;
      }
      if (!res.ok) {
        throw new Error(json.error || "관리자 현황을 불러오지 못했습니다.");
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "관리자 현황을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOverview();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadOverview]);

  async function invalidateCache(payload: { cacheKey?: string; prefix?: string; confirmAll?: boolean }, label: string) {
    if (!window.confirm(`${label}\n정말 캐시를 무효화할까요?`)) return;
    setBusy(true);
    setActionMsg("");
    try {
      const res = await fetch("/api/admin/cache/invalidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; deletedCount?: number; error?: string };
      if (!res.ok) throw new Error(json.error || "캐시 무효화에 실패했습니다.");
      setActionMsg(`캐시 ${json.deletedCount ?? 0}건을 무효화했고 감사 로그에 기록했어요.`);
      setPrefix("");
      await loadOverview();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "캐시 무효화에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell variant="intelligence">
      <div className="dashboard-shell">
        <div className="dashboard-topbar">
          <div>
            <div className="dashboard-date">ADMIN OPS</div>
            <h1>운영 관리 콘솔</h1>
          </div>
          <div className="dashboard-topbar-actions" style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Link href="/feedback" className="intel-card-link">
              제보 관리함 →
            </Link>
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading || busy}
              className="country-filter-pill"
              style={{ cursor: "pointer", padding: "7px 14px" }}
            >
              새로고침
            </button>
          </div>
        </div>

        {loading ? (
          <div className="card intel-card" style={{ padding: 24, display: "grid", gap: 12 }}>
            <div className="skeleton" style={{ height: 28, width: "35%" }} />
            <div className="skeleton" style={{ height: 84 }} />
            <div className="skeleton" style={{ height: 140 }} />
          </div>
        ) : mfaRequired ? (
          <div className="card intel-card" style={{ padding: 28, textAlign: "center", display: "grid", gap: 14 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>2단계 인증(MFA)이 필요해요</div>
            <p className="muted" style={{ fontSize: 13.5 }}>관리자 콘솔은 2차 인증을 완료한 세션에서만 열 수 있습니다.</p>
            <div>
              <Link href="/onboarding/verify-mfa?next=%2Fadmin" className="btn btn-primary">
                2단계 인증하기
              </Link>
            </div>
          </div>
        ) : forbidden ? (
          <div className="card intel-card" style={{ padding: 28, textAlign: "center", display: "grid", gap: 14 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>관리자 전용 페이지예요</div>
            <p className="muted" style={{ fontSize: 13.5 }}>{error}</p>
            <div>
              <Link href="/" className="btn btn-primary">
                홈으로 돌아가기
              </Link>
            </div>
          </div>
        ) : error ? (
          <div className="error-box">{error}</div>
        ) : data ? (
          <>
            {data.notice && <div className="note-box">{data.notice}</div>}
            {actionMsg && <div className="note-box">{actionMsg}</div>}

            {/* KPI 요약 */}
            <section
              aria-label="서비스 핵심 지표"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                gap: 12,
              }}
            >
              {[
                { label: "전체 가입자", value: `${data.stats.totalUsers.toLocaleString()}명` },
                { label: "온보딩 완료", value: `${data.stats.onboardedUsers.toLocaleString()}명` },
                { label: "관심종목 저장", value: `${data.stats.watchlistCount.toLocaleString()}건` },
                { label: "미처리 제보", value: `${data.feedbackStats.received.toLocaleString()}건` },
                { label: "AI 공유 캐시", value: `${data.cache.total.toLocaleString()}건` },
              ].map((kpi) => (
                <div key={kpi.label} className="card intel-card" style={{ padding: "16px 18px" }}>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{kpi.label}</div>
                  <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)" }}>
                    {kpi.value}
                  </div>
                </div>
              ))}
            </section>

            {/* 외부 연동 상태 */}
            <section className="card intel-card" style={{ padding: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>연동 환경변수 상태</h2>
                <span className="muted" style={{ fontSize: 12 }}>값은 노출하지 않고 설정 여부만 표시합니다</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 8 }}>
                {Object.entries(data.integrations).map(([key, configured]) => (
                  <div
                    key={key}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px 12px",
                      borderRadius: 10,
                      background: "var(--surface-sunken)",
                      border: "1px solid var(--line)",
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ color: "var(--ink-soft)" }}>{INTEGRATION_LABELS[key] ?? key}</span>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: configured ? "#34d399" : "#fbbf24",
                      }}
                    >
                      {configured ? "설정됨" : "미설정"}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* 인기 관심종목 + 제보 요약 */}
            <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 14 }}>
              <div className="card intel-card" style={{ padding: 20 }}>
                <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>인기 관심종목 Top 8</h2>
                {data.stats.topTickers.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13 }}>집계된 관심종목이 아직 없어요.</p>
                ) : (
                  <div style={{ display: "grid", gap: 8 }}>
                    {data.stats.topTickers.map((t) => (
                      <div
                        key={t.ticker}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "8px 10px",
                          borderRadius: 10,
                          background: "var(--surface-sunken)",
                          fontSize: 13,
                        }}
                      >
                        <Link href={`/stock/${encodeURIComponent(t.ticker)}`} style={{ color: "var(--ink)", fontWeight: 600 }}>
                          {t.name} <span className="muted" style={{ fontWeight: 400 }}>{t.ticker}</span>
                        </Link>
                        <span className="tabular-nums" style={{ color: "var(--intel-accent-text, #c4b5fd)", fontWeight: 700 }}>
                          {t.count}명
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card intel-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>제보 · 피드백 현황</h2>
                  <Link href="/feedback" className="intel-card-link">처리하러 가기 →</Link>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                  {[
                    { label: "접수됨", count: data.feedbackStats.received, color: "#fbbf24" },
                    { label: "확인 중", count: data.feedbackStats.inProgress, color: "#60a5fa" },
                    { label: "해결됨", count: data.feedbackStats.resolved, color: "#34d399" },
                  ].map((s) => (
                    <div
                      key={s.label}
                      style={{
                        padding: "12px 10px",
                        borderRadius: 10,
                        background: "var(--surface-sunken)",
                        textAlign: "center",
                      }}
                    >
                      <div className="muted" style={{ fontSize: 12 }}>{s.label}</div>
                      <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 800, color: s.color, marginTop: 4 }}>
                        {s.count}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="muted" style={{ fontSize: 12, marginTop: "auto" }}>
                  관리자 계정: {data.adminEmail ?? "—"}
                </p>
              </div>
            </section>

            {/* AI 공유 캐시 관리 */}
            <section className="card intel-card" style={{ padding: 20 }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>AI 공유 캐시 관리 (최근 20건)</h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <input
                    className="field"
                    type="text"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="접두사 무효화 (예: analyze:NVDA)"
                    style={{ padding: "6px 10px", fontSize: 12.5, width: 220 }}
                  />
                  <button
                    type="button"
                    disabled={busy || prefix.trim().length < 3}
                    onClick={() => void invalidateCache({ prefix: prefix.trim() }, `'${prefix.trim()}*' 접두사 캐시를 삭제합니다.`)}
                    className="country-filter-pill"
                    style={{ padding: "6px 12px", fontSize: 12.5, cursor: "pointer" }}
                  >
                    접두사 삭제
                  </button>
                  <button
                    type="button"
                    disabled={busy || data.cache.total === 0}
                    onClick={() => void invalidateCache({ confirmAll: true }, `전체 AI 공유 캐시(${data.cache.total}건)를 모두 비웁니다.`)}
                    className="country-filter-pill"
                    style={{ padding: "6px 12px", fontSize: 12.5, color: "#f05a65", cursor: "pointer" }}
                  >
                    전체 비우기
                  </button>
                </div>
              </div>

              {data.cache.entries.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>현재 저장된 L2 캐시 항목이 없습니다.</p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--line)", textAlign: "left", color: "var(--muted)" }}>
                        <th style={{ padding: "8px 6px" }}>캐시 키</th>
                        <th style={{ padding: "8px 6px" }}>만료 시각</th>
                        <th style={{ padding: "8px 6px" }}>갱신 시각</th>
                        <th style={{ padding: "8px 6px", textAlign: "right" }}>조치</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.cache.entries.map((entry) => (
                        <tr key={entry.cache_key} style={{ borderBottom: "1px solid var(--line)" }}>
                          <td style={{ padding: "8px 6px", fontFamily: "monospace", color: "var(--ink)", wordBreak: "break-all" }}>
                            {entry.cache_key}
                          </td>
                          <td className="tabular-nums muted" style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                            {formatDateTime(entry.expires_at)}
                          </td>
                          <td className="tabular-nums muted" style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                            {formatDateTime(entry.updated_at)}
                          </td>
                          <td style={{ padding: "8px 6px", textAlign: "right", whiteSpace: "nowrap" }}>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void invalidateCache({ cacheKey: entry.cache_key }, `'${entry.cache_key}' 캐시를 삭제합니다.`)}
                              style={{ color: "#f05a65", background: "none", border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                            >
                              삭제
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 관리자 감사 로그 */}
            <section className="card intel-card" style={{ padding: 20 }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>관리자 감사 로그 (최근 25건)</h2>
              {!data.audit.ready ? (
                <div className="note-box" style={{ fontSize: 12.5 }}>
                  아직 <code>admin_audit_logs</code> 테이블이 생성되지 않았습니다. Supabase SQL Editor에서{" "}
                  <code>docs/migrations/v005_admin_audit_logs.sql</code>을 실행하면 변경 작업 이력이 자동 기록됩니다.
                </div>
              ) : data.audit.logs.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>아직 기록된 관리자 작업이 없습니다.</p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--line)", textAlign: "left", color: "var(--muted)" }}>
                        <th style={{ padding: "8px 6px" }}>시각</th>
                        <th style={{ padding: "8px 6px" }}>작업자</th>
                        <th style={{ padding: "8px 6px" }}>액션</th>
                        <th style={{ padding: "8px 6px" }}>대상</th>
                        <th style={{ padding: "8px 6px" }}>상세</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.audit.logs.map((log) => (
                        <tr key={log.id} style={{ borderBottom: "1px solid var(--line)" }}>
                          <td className="tabular-nums muted" style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                            {formatDateTime(log.created_at)}
                          </td>
                          <td style={{ padding: "8px 6px", color: "var(--ink-soft)" }}>{log.actor_email ?? "—"}</td>
                          <td style={{ padding: "8px 6px", fontFamily: "monospace", color: "var(--intel-accent-text, #c4b5fd)" }}>
                            {log.action}
                          </td>
                          <td style={{ padding: "8px 6px", fontFamily: "monospace", color: "var(--ink)", wordBreak: "break-all" }}>
                            {log.target_type}
                            {log.target_id ? `:${log.target_id}` : ""}
                          </td>
                          <td style={{ padding: "8px 6px", fontFamily: "monospace", color: "var(--muted)" }}>
                            {JSON.stringify(log.metadata ?? {})}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
