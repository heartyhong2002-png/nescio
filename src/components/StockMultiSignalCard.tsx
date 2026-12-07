"use client";

import Link from "next/link";
import { memo, useEffect, useState } from "react";
import CompanyLogo from "@/components/CompanyLogo";
import { formatPriceWithUnit } from "@/lib/format";
import { safeExternalUrl } from "@/lib/security";
import type { StockMultiSignals } from "@/lib/stock-signals";

type SignalState = {
  ticker: string;
  data: StockMultiSignals | null;
  error: boolean;
  unsupported?: boolean;
};

function formatSignedShares(n: number): string {
  const sign = n > 0 ? "+" : n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 10000) {
    return `${sign}${(abs / 10000).toFixed(1).replace(/\.0$/, "")}만주`;
  }
  return `${sign}${abs.toLocaleString("ko-KR")}주`;
}

function shareColor(n: number): string {
  if (n > 0) return "var(--up)";
  if (n < 0) return "var(--down)";
  return "var(--muted)";
}

export const StockMultiSignalCard = memo(function StockMultiSignalCard({ ticker }: { ticker: string }) {
  const [state, setState] = useState<SignalState>({ ticker: "", data: null, error: false });
  const [tab, setTab] = useState<"flow" | "tech" | "disclosure">("flow");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/stock/${encodeURIComponent(ticker)}/signals`)
      .then(async (res) => {
        if (!res.ok) throw new Error("시그널 조회 실패");
        const json = (await res.json()) as { signals?: StockMultiSignals | null; isOverseasUnsupported?: boolean };
        if (!cancelled) {
          if (json.isOverseasUnsupported) {
            setState({ ticker, data: null, error: false, unsupported: true });
          } else {
            setState({ ticker, data: json.signals ?? null, error: !json.signals });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setState({ ticker, data: null, error: true });
      });

    return () => {
      cancelled = true;
    };
  }, [ticker]);

  const current = state.ticker === ticker ? state : null;
  const s = current?.data;

  const riskBadgeStyle = (status?: StockMultiSignals["riskAndShort"]["status"]) => {
    if (status === "OVERHEATED" || status === "CAUTION") {
      return { bg: "rgba(240, 90, 101, 0.14)", color: "var(--up)", border: "1px solid rgba(240, 90, 101, 0.28)" };
    }
    if (status === "OVERSOLD" || status === "SHORT_COVER_WATCH") {
      return { bg: "rgba(16, 185, 129, 0.14)", color: "#34d399", border: "1px solid rgba(16, 185, 129, 0.28)" };
    }
    return { bg: "var(--surface-sunken)", color: "var(--ink-soft)", border: "1px solid var(--line)" };
  };

  const badge = riskBadgeStyle(s?.riskAndShort.status);

  return (
    <section
      className="card intel-card"
      style={{ marginTop: 0 }}
      aria-label="6대 다차원 종목 분석 시그널"
    >
      <div className="intel-card-head">
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            MULTI-SIGNAL INTELLIGENCE
          </div>
          <h2 className="intel-card-title">
            수급 · 기술 · 동종업종 · 공시 시그널
          </h2>
        </div>

        {s && (
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              padding: "4px 10px",
              borderRadius: 999,
              background: badge.bg,
              color: badge.color,
              border: badge.border,
            }}
          >
            {s.riskAndShort.statusLabel}
          </span>
        )}
      </div>

      {/* 상단 세그먼트 탭 */}
      <div
        role="tablist"
        aria-label="시그널 세부 카테고리"
        className="segmented-tabs"
        style={{ marginBottom: 18 }}
      >
        {[
          { id: "flow" as const, label: s?.isOverseas ? "기관 수급 · 리스크" : "외인·기관 수급" },
          { id: "tech" as const, label: "기술적 위치 · 비교" },
          {
            id: "disclosure" as const,
            label: s?.isOverseas
              ? `현지 공시 (${s?.disclosures.items.length ?? 0})`
              : `최근 공시 (${s?.disclosures.items.length ?? 0})`,
          },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`segmented-tab${tab === item.id ? " active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {!current ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="skeleton" style={{ height: 74, borderRadius: 14 }} />
          <div className="skeleton" style={{ height: 110, borderRadius: 14 }} />
        </div>
      ) : current.unsupported ? (
        <div className="muted" style={{ fontSize: 13.5 }}>
          국내 상장 종목 전용 지표(수급·DART 공시·국내 컨센서스)입니다.
        </div>
      ) : current.error || !s ? (
        <div className="muted" style={{ fontSize: 13.5 }}>
          다차원 종목 시그널을 불러오지 못했어요.
        </div>
      ) : (
        <>
          {/* 탭 1: 수급 & 과열 리스크 */}
          {tab === "flow" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {s.isOverseas && s.overseasFlow ? (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: 10,
                  }}
                >
                  <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                    <div className="muted" style={{ fontSize: 11.5 }}>글로벌 기관 보유 비중</div>
                    <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
                      {s.overseasFlow.institutionsPercentHeld !== null
                        ? `${s.overseasFlow.institutionsPercentHeld}%`
                        : "—"}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                      {s.overseasFlow.institutionsCount !== null
                        ? `${s.overseasFlow.institutionsCount.toLocaleString("ko-KR")}개 기관 참여`
                        : "기관 수급 집계"}
                    </div>
                  </div>

                  <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                    <div className="muted" style={{ fontSize: 11.5 }}>내부자(최대주주) 비중</div>
                    <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
                      {s.overseasFlow.insidersPercentHeld !== null
                        ? `${s.overseasFlow.insidersPercentHeld}%`
                        : "—"}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                      {s.overseasFlow.shortPercentOfFloat !== null
                        ? `공매도 비중 ${s.overseasFlow.shortPercentOfFloat}%`
                        : "지분 안정성 지표"}
                    </div>
                  </div>

                  <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                    <div className="muted" style={{ fontSize: 11.5 }}>거래량 강도 (20일 대비)</div>
                    <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
                      {s.overseasFlow.volumeRatio20d !== null
                        ? `${s.overseasFlow.volumeRatio20d}배`
                        : "—"}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                      {s.overseasFlow.todayVolume !== null
                        ? `당일 ${s.overseasFlow.todayVolume.toLocaleString("ko-KR")}주`
                        : "거래량 집계 중"}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: 10,
                  }}
                >
                  <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                    <div className="muted" style={{ fontSize: 11.5 }}>외국인 (최근 5거래일)</div>
                    <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6, color: shareColor(s.investorFlow.foreignerNet5d) }}>
                      {formatSignedShares(s.investorFlow.foreignerNet5d)}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                      {s.investorFlow.foreignerStreak}
                      {s.investorFlow.foreignerHoldRatio ? ` · 비중 ${s.investorFlow.foreignerHoldRatio}` : ""}
                    </div>
                  </div>

                  <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                    <div className="muted" style={{ fontSize: 11.5 }}>기관 (최근 5거래일)</div>
                    <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6, color: shareColor(s.investorFlow.institutionNet5d) }}>
                      {formatSignedShares(s.investorFlow.institutionNet5d)}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                      {s.investorFlow.institutionStreak}
                    </div>
                  </div>

                  <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                    <div className="muted" style={{ fontSize: 11.5 }}>개인 (최근 5거래일)</div>
                    <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6, color: shareColor(s.investorFlow.individualNet5d) }}>
                      {formatSignedShares(s.investorFlow.individualNet5d)}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>개인 수급 누적</div>
                  </div>
                </div>
              )}

              {s.investorFlow.daily.length > 0 && (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }} className="tabular-nums">
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--line)", color: "var(--muted)", textAlign: "right" }}>
                        <th style={{ padding: "8px", textAlign: "left" }}>일자</th>
                        <th style={{ padding: "8px" }}>외국인</th>
                        <th style={{ padding: "8px" }}>기관</th>
                        <th style={{ padding: "8px" }}>개인</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.investorFlow.daily.map((d) => (
                        <tr key={d.date} style={{ borderBottom: "1px solid var(--line)" }}>
                          <td style={{ padding: "8px", color: "var(--muted)" }}>{d.date.slice(5)}</td>
                          <td style={{ padding: "8px", textAlign: "right", fontWeight: 600, color: shareColor(d.foreigner) }}>
                            {formatSignedShares(d.foreigner)}
                          </td>
                          <td style={{ padding: "8px", textAlign: "right", fontWeight: 600, color: shareColor(d.institution) }}>
                            {formatSignedShares(d.institution)}
                          </td>
                          <td style={{ padding: "8px", textAlign: "right", fontWeight: 600, color: shareColor(d.individual) }}>
                            {formatSignedShares(d.individual)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: 14,
                  background: "var(--surface-sunken)",
                  border: "1px solid var(--line)",
                  fontSize: 13,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 8 }}>
                  {s.isOverseas
                    ? `과열 · 변동성 · 공매도 리스크 (${s.riskAndShort.marketWarning})`
                    : `신용 · 프로그램 · 과열 리스크 (${s.riskAndShort.marketWarning})`}
                </div>
                {s.riskAndShort.checkpoints.length > 0 ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {s.riskAndShort.checkpoints.map((cp) => (
                      <span
                        key={cp}
                        style={{
                          fontSize: 12,
                          padding: "4px 10px",
                          borderRadius: 8,
                          background: "var(--surface)",
                          border: "1px solid var(--line)",
                        }}
                      >
                        {cp}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="muted">특이 과열 또는 신용 급증 징후 없이 정상 범위입니다.</span>
                )}
              </div>
            </div>
          )}

          {/* 탭 2: 기술적 위치 & 동종업종·매크로 */}
          {tab === "tech" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: 10,
                }}
              >
                <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                  <div className="muted" style={{ fontSize: 11.5 }}>20일 평균 대비 거래량</div>
                  <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
                    {s.technicals.volumeRatio20d !== null ? `${s.technicals.volumeRatio20d}배` : "—"}
                  </div>
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                    {s.technicals.volumeRatio20d !== null
                      ? s.technicals.volumeRatio20d >= 2
                        ? "거래량 급증 구간"
                        : s.technicals.volumeRatio20d <= 0.6
                        ? "거래량 소강 상태"
                        : "평년 수준 거래"
                      : "거래량 집계 중"}
                  </div>
                </div>

                <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                  <div className="muted" style={{ fontSize: 11.5 }}>52주 밴드 내 위치</div>
                  <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
                    {s.technicals.position52wPercent !== null ? `하위 ${s.technicals.position52wPercent}%` : "—"}
                  </div>
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                    {s.technicals.drawdownFromHighPercent !== null
                      ? `52주 고점 대비 ${s.technicals.drawdownFromHighPercent}%`
                      : "52주 고저 대비"}
                  </div>
                </div>

                <div className="metric-tile" style={{ background: "var(--surface-sunken)" }}>
                  <div className="muted" style={{ fontSize: 11.5 }}>20일 이평 이격 / RSI(14)</div>
                  <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
                    {s.technicals.ma20Disparity !== null
                      ? `${s.technicals.ma20Disparity > 0 ? "+" : ""}${s.technicals.ma20Disparity}%`
                      : "—"}{" "}
                    / {s.technicals.rsi14 ?? "—"}
                  </div>
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                    {s.technicals.rsi14 !== null
                      ? s.technicals.rsi14 >= 70
                        ? "과매수 주의 구간"
                        : s.technicals.rsi14 <= 30
                        ? "과매도 바닥권"
                        : "중립 에너지 구간"
                      : "모멘텀 지표"}
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: "16px",
                  borderRadius: 16,
                  background: "var(--surface-sunken)",
                  border: "1px solid var(--line)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 6 }}>
                  <strong style={{ fontSize: 13.5 }}>동종 업종 실시간 비교</strong>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--intel-accent-text)" }}>
                    {s.sectorAndMacro.relativeStatus}
                    {s.sectorAndMacro.peerAvgChangeRate !== null
                      ? ` (평균 ${s.sectorAndMacro.peerAvgChangeRate > 0 ? "+" : ""}${s.sectorAndMacro.peerAvgChangeRate}%)`
                      : ""}
                  </span>
                </div>
                {s.sectorAndMacro.peers.length > 0 ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
                    {s.sectorAndMacro.peers.map((peer) => (
                      <Link
                        key={peer.ticker}
                        href={`/stock/${encodeURIComponent(peer.ticker)}?name=${encodeURIComponent(peer.name)}`}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 12,
                          background: "var(--surface)",
                          border: "1px solid var(--line)",
                          textDecoration: "none",
                          color: "inherit",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          fontSize: 12.5,
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          <CompanyLogo name={peer.name} ticker={peer.ticker} size={24} />
                          <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{peer.name}</span>
                        </span>
                        <span
                          className="tabular-nums"
                          style={{
                            fontWeight: 700,
                            flexShrink: 0,
                            color:
                              (peer.changeRate ?? 0) > 0
                                ? "var(--up)"
                                : (peer.changeRate ?? 0) < 0
                                ? "var(--down)"
                                : "var(--muted)",
                          }}
                        >
                          {peer.changeRate !== null ? `${peer.changeRate > 0 ? "+" : ""}${peer.changeRate}%` : "—"}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    동종 업종 비교 종목 정보가 없습니다.
                  </div>
                )}
              </div>

              {s.sectorAndMacro.macroHighlights.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  <span className="muted" style={{ fontSize: 12 }}>관련 글로벌 지표:</span>
                  {s.sectorAndMacro.macroHighlights.map((m) => (
                    <span
                      key={m.name}
                      style={{
                        fontSize: 12,
                        padding: "4px 10px",
                        borderRadius: 8,
                        background: "var(--surface-sunken)",
                        border: "1px solid var(--line)",
                      }}
                    >
                      {m.name} <strong className="tabular-nums">{m.value}</strong>{" "}
                      {m.changePercent !== null && (
                        <span className="tabular-nums" style={{ color: m.changePercent > 0 ? "var(--up)" : m.changePercent < 0 ? "var(--down)" : "var(--muted)" }}>
                          ({m.changePercent > 0 ? "+" : ""}
                          {m.changePercent}%)
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 탭 3: 최근 핵심 공시 & 목표주가 괴리율 */}
          {tab === "disclosure" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: 14,
                  background: "var(--surface-sunken)",
                  border: "1px solid var(--line)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  fontSize: 13,
                }}
              >
                <span className="muted">증권사 평균 목표주가</span>
                <strong className="tabular-nums">
                  {s.consensus.avgTargetPrice
                    ? `${
                        s.isOverseas && s.currency
                          ? formatPriceWithUnit(s.consensus.avgTargetPrice, s.currency)
                          : `${s.consensus.avgTargetPrice.toLocaleString("ko-KR")}원`
                      } (${
                        s.consensus.upsidePercent !== null
                          ? `현재가 대비 ${s.consensus.upsidePercent > 0 ? `+${s.consensus.upsidePercent}%` : `${s.consensus.upsidePercent}%`}`
                          : "괴리율 집계 중"
                      })`
                    : "최근 목표주가 미제시"}
                </strong>
              </div>

              {s.disclosures.items.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {s.disclosures.items.map((item) => {
                    const href = safeExternalUrl(item.url);
                    const rowInner = (
                      <>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "2px 7px",
                                borderRadius: 6,
                                background: "var(--accent-soft)",
                                color: "var(--intel-accent-text)",
                              }}
                            >
                              {item.category}
                            </span>
                            <span className="muted" style={{ fontSize: 11.5 }}>
                              {item.date} · {item.author}
                            </span>
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {item.title}
                          </div>
                        </div>
                        {href && (
                          <span className="muted" style={{ fontSize: 13, flexShrink: 0 }} aria-hidden="true">
                            ↗
                          </span>
                        )}
                      </>
                    );

                    const rowStyle: React.CSSProperties = {
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "var(--surface-sunken)",
                      border: "1px solid var(--line)",
                      textDecoration: "none",
                      color: "inherit",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                    };

                    return href ? (
                      <a
                        key={`${item.id}-${item.date}`}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={rowStyle}
                      >
                        {rowInner}
                      </a>
                    ) : (
                      <div key={`${item.id}-${item.date}`} style={rowStyle}>
                        {rowInner}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="muted" style={{ fontSize: 13 }}>
                  최근 30일 내 접수된 주요 공시가 없습니다.
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
});
