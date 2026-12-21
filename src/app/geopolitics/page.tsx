"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import { GlossaryText } from "@/components/GlossaryText";
import LeaderCard from "@/components/LeaderCard";
import { changeArrow, changeDirection } from "@/lib/format";
import { safeExternalUrl } from "@/lib/security";
import { useWatchlist } from "@/lib/storage";
import type { CountryKey, GeopoliticsMarketSnapshot } from "@/lib/geopolitics-types";
import type { GeopoliticsBriefing } from "@/lib/geopolitics-analyzer";

type GeopoliticsCountryTab = {
  code: CountryKey;
  flag: string;
  label: string;
};

const GEOPOLITICS_COUNTRIES: readonly GeopoliticsCountryTab[] = [
  { code: "US", flag: "🇺🇸", label: "미국" },
  { code: "CN", flag: "🇨🇳", label: "중국" },
  { code: "JP", flag: "🇯🇵", label: "일본" },
  { code: "EU", flag: "🇪🇺", label: "EU" },
  { code: "UK", flag: "🇬🇧", label: "영국" },
  { code: "IN", flag: "🇮🇳", label: "인도" },
  { code: "RU", flag: "🇷🇺", label: "러시아" },
  { code: "KR", flag: "🇰🇷", label: "한국" },
  { code: "TW", flag: "🇹🇼", label: "대만" },
  { code: "ASEAN", flag: "🌏", label: "아세안" },
  { code: "OC", flag: "🇦🇺", label: "오세아니아" },
  { code: "NA", flag: "🌎", label: "북미·USMCA" },
  { code: "LATAM", flag: "🇧🇷", label: "중남미" },
  { code: "ME", flag: "🛢️", label: "중동·OPEC+" },
  { code: "AF", flag: "🌍", label: "아프리카" },
  { code: "CA", flag: "🏔️", label: "중앙아시아" },
] as const;

const GEO_COUNTRY_GROUPS: ReadonlyArray<{ label: string; codes: readonly CountryKey[] }> = [
  { label: "주요국", codes: ["US", "CN", "JP", "EU", "UK", "IN", "RU", "KR"] },
  { label: "아시아·오세아니아", codes: ["TW", "ASEAN", "OC"] },
  { label: "미주·중동·아프리카·중앙아", codes: ["NA", "LATAM", "ME", "AF", "CA"] },
];

const INDICATOR_ONLY_REGIONS = new Set<CountryKey>(["ME", "AF", "CA"]);

type GeopoliticsApiResponse = {
  country: CountryKey;
  meta: {
    code: CountryKey;
    nameKo: string;
    nameEn: string;
    centralBank: string;
    defaultIndexName: string;
  };
  snapshot: GeopoliticsMarketSnapshot;
  briefing: GeopoliticsBriefing;
  watchlistImpact?: {
    tickers: string[];
    summary: string;
    matchedSectors: string[];
  };
};

function parseCountryParam(raw: string | null): CountryKey {
  if (!raw) return "US";
  const upper = raw.trim().toUpperCase();
  const matched = GEOPOLITICS_COUNTRIES.find((c) => c.code === upper);
  return matched ? matched.code : "US";
}

function formatMetricNumber(val: number | string | null | undefined, digits = 2): string {
  if (val === null || val === undefined) return "미제공";
  if (typeof val === "string") return val;
  if (!Number.isFinite(val)) return "미제공";
  return val.toLocaleString("ko-KR", { maximumFractionDigits: digits });
}

function formatPctBadge(rate: number | null | undefined): string | null {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return null;
  return `${changeArrow(rate)} ${Math.abs(rate).toFixed(2)}%`;
}

function formatSourceDate(raw: string | undefined): string {
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function GeopoliticsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedCountry = parseCountryParam(searchParams.get("country"));
  const { watchlist: watchlistItems } = useWatchlist();
  const watchlistQuery = useMemo(
    () =>
      watchlistItems
        .slice(0, 5)
        .map((item) => item.ticker)
        .filter(Boolean)
        .join(","),
    [watchlistItems],
  );

  const [state, setState] = useState<{
    country: CountryKey | null;
    data: GeopoliticsApiResponse | null;
    error: string;
  }>({
    country: null,
    data: null,
    error: "",
  });
  const [reloadTick, setReloadTick] = useState(0);

  const loadCountry = useCallback((code: CountryKey) => {
    router.replace(`/geopolitics?country=${encodeURIComponent(code)}`, { scroll: false });
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ country: selectedCountry });
    if (watchlistQuery) params.set("tickers", watchlistQuery);
    fetch(`/api/geopolitics?${params.toString()}`)
      .then(async (res) => {
        const text = await res.text();
        let json: GeopoliticsApiResponse & { error?: string };
        try {
          json = JSON.parse(text);
        } catch {
          throw new Error(`정세 분석 응답을 읽지 못했습니다 (${res.status}).`);
        }
        if (!res.ok) {
          throw new Error(json.error || `정세 분석을 불러오지 못했습니다 (${res.status}).`);
        }
        if (!cancelled) {
          setState({ country: selectedCountry, data: json, error: "" });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setState({
            country: selectedCountry,
            data: null,
            error: err instanceof Error ? err.message : "정세·정책 분석을 불러오지 못했습니다.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCountry, reloadTick, watchlistQuery]);

  const loading = state.country !== selectedCountry;
  const data = !loading ? state.data : null;
  const error = !loading ? state.error : "";
  const snapshot = data?.snapshot;
  const briefing = data?.briefing;
  const activeTab = GEOPOLITICS_COUNTRIES.find((c) => c.code === selectedCountry) ?? GEOPOLITICS_COUNTRIES[0];

  return (
    <AppShell variant="intelligence">
      <div className="geopolitics-intelligence" style={{ maxWidth: 1120, margin: "0 auto" }}>
        <div className="topbar macro-topbar" style={{ alignItems: "flex-start" }}>
          <div>
            <div className="eyebrow">GLOBAL GEOPOLITICS &amp; POLICY</div>
            <h1 className="page-title" style={{ margin: "4px 0 6px" }}>
              글로벌 주요국·권역(16) 정세 · 정책 브리핑
            </h1>
            <p className="muted" style={{ fontSize: 13, margin: 0, wordBreak: "keep-all" }}>
              전 세계 주요 16개국·권역의 시장 스냅샷과 정부 경제·산업 정책, 지도자·중앙은행 동향 및 증시 파급 경로를 팩트 중심으로 정리합니다.
            </p>
          </div>
        </div>

        {/* 글로벌 ↔ 정세·정책 전환 탭 */}
        <nav className="global-mode-switcher" aria-label="글로벌 메뉴 전환">
          <Link href="/exchange-rates" className="global-mode-tab">
            원자재 · 환율 매크로
          </Link>
          <Link href="/geopolitics" className="global-mode-tab active" aria-current="page">
            전 세계 주요국·권역 정세
          </Link>
        </nav>

        {/* 16개국·권역 그룹 선택 바 */}
        <div className="geo-country-groups" role="tablist" aria-label="전 세계 주요국·권역 선택">
          {GEO_COUNTRY_GROUPS.map((group) => (
            <div key={group.label} className="geo-country-group">
              <span className="geo-country-group-label">{group.label}</span>
              <div className="geo-country-bar">
                {group.codes.map((code) => {
                  const item = GEOPOLITICS_COUNTRIES.find((c) => c.code === code);
                  if (!item) return null;
                  const active = selectedCountry === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`geo-country-btn${active ? " active" : ""}`}
                      onClick={() => loadCountry(item.code)}
                    >
                      <span aria-hidden="true">{item.flag}</span>
                      <span>{item.label}</span>
                      <small>{item.code}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {loading && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }} role="status" aria-label={`${activeTab.label} 정세 브리핑 불러오는 중`}>
            <div className="geo-snapshot-grid">
              <div className="skeleton" style={{ height: 92, borderRadius: 14 }} />
              <div className="skeleton" style={{ height: 92, borderRadius: 14 }} />
              <div className="skeleton" style={{ height: 92, borderRadius: 14 }} />
            </div>
            <div className="skeleton" style={{ height: 150, borderRadius: 16 }} />
            <div className="geo-section-grid">
              <div className="skeleton" style={{ height: 220, borderRadius: 16 }} />
              <div className="skeleton" style={{ height: 220, borderRadius: 16 }} />
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="briefing-error-state" role="alert">
            <div>
              <strong>{activeTab.label} 정세·정책 브리핑을 불러오지 못했습니다.</strong>
              <p>{error}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setState({ country: null, data: null, error: "" });
                setReloadTick((n) => n + 1);
              }}
            >
              다시 시도
            </button>
          </div>
        )}

        {!loading && data && snapshot && briefing && (
          <>
            <LeaderCard country={selectedCountry} />

            {/* 국가 시장 스냅샷 바 */}
            <section aria-label={`${data.meta.nameKo} 시장 스냅샷`}>
              <div className="geo-snapshot-grid">
                <div className="geo-snapshot-card">
                  <span className="geo-snapshot-label">
                    {snapshot.indexName} {INDICATOR_ONLY_REGIONS.has(selectedCountry) ? "" : "(대표 지수)"}
                  </span>
                  <strong className="geo-snapshot-value">
                    {snapshot.indexValue !== null
                      ? formatMetricNumber(snapshot.indexValue)
                      : selectedCountry === "ME"
                        ? "에너지 지표"
                        : INDICATOR_ONLY_REGIONS.has(selectedCountry)
                          ? "대체 지표"
                          : snapshot.feedNotice
                            ? "피드 제한"
                            : "미집계"}
                  </strong>
                  <div className="geo-snapshot-meta">
                    {snapshot.indexChangeRate !== null && snapshot.indexChangeRate !== undefined ? (
                      <span className={`price-${changeDirection(snapshot.indexChangeRate)}`} style={{ fontWeight: 700 }}>
                        {formatPctBadge(snapshot.indexChangeRate)}
                      </span>
                    ) : (
                      <span>
                        {INDICATOR_ONLY_REGIONS.has(selectedCountry)
                          ? "단일 지수 없음"
                          : snapshot.feedNotice
                            ? "제재로 미제공"
                            : snapshot.indexValue === null
                              ? "지수 집계 대기"
                              : "변동률 집계 중"}
                      </span>
                    )}
                    <span>· {snapshot.currency}</span>
                  </div>
                </div>

                {snapshot.secondaryIndexName && (
                  <div className="geo-snapshot-card">
                    <span className="geo-snapshot-label">{snapshot.secondaryIndexName}</span>
                    <strong className="geo-snapshot-value">
                      {formatMetricNumber(snapshot.secondaryIndexValue)}
                      {INDICATOR_ONLY_REGIONS.has(selectedCountry) && snapshot.secondaryIndexValue !== null ? (
                        <small style={{ fontSize: 13, fontWeight: 600, marginLeft: 4 }}>USD</small>
                      ) : null}
                    </strong>
                    <div className="geo-snapshot-meta">
                      {snapshot.secondaryIndexChangeRate !== null && snapshot.secondaryIndexChangeRate !== undefined ? (
                        <span className={`price-${changeDirection(snapshot.secondaryIndexChangeRate)}`} style={{ fontWeight: 700 }}>
                          {formatPctBadge(snapshot.secondaryIndexChangeRate)}
                        </span>
                      ) : (
                        <span>{INDICATOR_ONLY_REGIONS.has(selectedCountry) ? "원자재·안전자산 지표" : "보조 지표"}</span>
                      )}
                    </div>
                  </div>
                )}

                <div className="geo-snapshot-card">
                  <span className="geo-snapshot-label">
                    {selectedCountry === "ME" ? snapshot.fxLabel : `${snapshot.fxLabel} (환율)`}
                  </span>
                  <strong className="geo-snapshot-value">
                    {formatMetricNumber(
                      snapshot.fxValue,
                      snapshot.currency === "USD" ||
                        snapshot.currency === "JPY" ||
                        snapshot.currency === "CNY" ||
                        snapshot.currency === "ZAR" ||
                        snapshot.currency === "KZT"
                        ? 2
                        : 4,
                    )}
                    {selectedCountry === "ME" && snapshot.fxValue !== null ? (
                      <small style={{ fontSize: 13, fontWeight: 600, marginLeft: 4 }}>USD</small>
                    ) : null}
                  </strong>
                  <div className="geo-snapshot-meta">
                    {snapshot.fxChangeRate !== null && snapshot.fxChangeRate !== undefined ? (
                      <span className={`price-${changeDirection(snapshot.fxChangeRate)}`} style={{ fontWeight: 700 }}>
                        {formatPctBadge(snapshot.fxChangeRate)}
                      </span>
                    ) : (
                      <span>{selectedCountry === "ME" ? "원유 기준 지표" : "공식·시장 기준율"}</span>
                    )}
                  </div>
                </div>

                {snapshot.extraIndicatorLabel && (
                  <div className="geo-snapshot-card">
                    <span className="geo-snapshot-label">{snapshot.extraIndicatorLabel}</span>
                    <strong className="geo-snapshot-value">
                      {formatMetricNumber(snapshot.extraIndicatorValue)}
                      {snapshot.extraIndicatorValue !== null && snapshot.extraIndicatorUnit ? (
                        <small style={{ fontSize: 13, fontWeight: 600, marginLeft: 4 }}>
                          {snapshot.extraIndicatorUnit}
                        </small>
                      ) : null}
                    </strong>
                    <div className="geo-snapshot-meta">
                      {snapshot.extraIndicatorChangeRate !== null && snapshot.extraIndicatorChangeRate !== undefined ? (
                        <span className={`price-${changeDirection(snapshot.extraIndicatorChangeRate)}`} style={{ fontWeight: 700 }}>
                          {formatPctBadge(snapshot.extraIndicatorChangeRate)}
                        </span>
                      ) : (
                        <span>거시 핵심 변수</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {snapshot.feedNotice && (
                <div className="geo-notice-banner" role="note">
                  안내 · {snapshot.feedNotice}
                </div>
              )}
            </section>

            {/* 헤드라인 & 거시·시장 맥락 */}
            <section className="card intel-card intel-card--briefing" aria-label="정세 핵심 요약">
              <div className="geo-report-meta">
                <span>
                  {activeTab.flag} {data.meta.nameKo} ({data.meta.nameEn}) · {selectedCountry === "ME" ? "주요 협의체" : "중앙은행"}: {data.meta.centralBank}
                </span>
                <span>
                  {briefing.analysisSource === "rule" ? "팩트 기반 요약" : "AI 심층 리포트"} · 기준 {formatSourceDate(briefing.generatedAt)}
                </span>
              </div>
              <h2 className="geo-headline">
                <GlossaryText text={briefing.headline} />
              </h2>
              <p className="geo-overview">
                <GlossaryText text={briefing.marketOverview} />
              </p>
            </section>

            {/* 정부 핵심 경제·산업 정책 & 지도자·중앙은행 동향 */}
            <div className="geo-section-grid">
              <section className="card intel-card" style={{ margin: 0 }} aria-label="정부 핵심 경제·산업 정책">
                <div className="intel-card-head">
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 4 }}>
                      ECONOMIC &amp; INDUSTRIAL POLICY
                    </div>
                    <h2 className="intel-card-title">정부 핵심 경제·산업 정책</h2>
                  </div>
                </div>
                {briefing.governmentPolicies.length === 0 ? (
                  <div className="muted" style={{ fontSize: 13 }}>
                    현재 확보된 주요 경제·산업 정책 보도가 없습니다.
                  </div>
                ) : (
                  <div className="geo-card-stack">
                    {briefing.governmentPolicies.map((policy, idx) => (
                      <article key={`${policy.title}-${idx}`} className="geo-policy-card">
                        <div className="geo-policy-head">
                          <strong>{policy.title}</strong>
                          {policy.source && <span className="geo-source-tag">{policy.source}</span>}
                        </div>
                        <div style={{ fontSize: 13, lineHeight: 1.65, color: "var(--ink-soft)" }}>
                          <GlossaryText text={policy.detail} />
                        </div>
                        {policy.affectedSectors.length > 0 && (
                          <div className="geo-sector-row" aria-label="영향 섹터">
                            {policy.affectedSectors.map((sector) => (
                              <span key={sector} className="geo-sector-chip">
                                {sector}
                              </span>
                            ))}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="card intel-card" style={{ margin: 0 }} aria-label="지도자·중앙은행 동향 및 주요 정치 이슈">
                <div className="intel-card-head">
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 4 }}>
                      LEADERSHIP, CENTRAL BANK &amp; POLITICS
                    </div>
                    <h2 className="intel-card-title">지도자·중앙은행 동향 &amp; 정치 쟁점</h2>
                  </div>
                </div>
                {briefing.leadershipAndPolitics.length === 0 ? (
                  <div className="muted" style={{ fontSize: 13 }}>
                    현재 확보된 지도자·중앙은행 및 정치 동향 보도가 없습니다.
                  </div>
                ) : (
                  <div className="geo-card-stack">
                    {briefing.leadershipAndPolitics.map((item, idx) => (
                      <article key={`${item.actorOrIssue}-${idx}`} className="geo-policy-card">
                        <div className="geo-policy-head">
                          <strong>{item.actorOrIssue}</strong>
                          {item.source && <span className="geo-source-tag">{item.source}</span>}
                        </div>
                        <div style={{ fontSize: 13, lineHeight: 1.65, color: "var(--ink-soft)" }}>
                          <GlossaryText text={item.statusSummary} />
                        </div>
                        {item.balancedContext && (
                          <div className="geo-balanced-box">
                            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--intel-accent-text)", marginBottom: 4 }}>
                              양측 시각 및 균형 맥락
                            </div>
                            <GlossaryText text={item.balancedContext} />
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* 증시 파급 경로 요약 */}
            <section className="card intel-card" aria-label="한국·글로벌 증시 파급 경로">
              <div className="intel-card-head">
                <div>
                  <div className="eyebrow" style={{ marginBottom: 4 }}>
                    MARKET TRANSMISSION &amp; SECTOR IMPACT
                  </div>
                  <h2 className="intel-card-title">한국 · 글로벌 증시 파급 경로 요약</h2>
                </div>
              </div>
              {briefing.marketImpact.length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>파급 경로 요약이 아직 집계되지 않았습니다.</div>
              ) : (
                <ol className="geo-impact-list">
                  {briefing.marketImpact.map((line, idx) => (
                    <li key={idx}>
                      <GlossaryText text={line} />
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* 관심종목 연동 원클릭 영향 요약 */}
            {data.watchlistImpact && (
              <section className="card intel-card" aria-label="내 관심종목 정세 영향 요약">
                <div className="intel-card-head">
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 4 }}>
                      WATCHLIST IMPACT CHECK
                    </div>
                    <h2 className="intel-card-title">내 관심종목 영향 한눈에 보기</h2>
                  </div>
                  {data.watchlistImpact.tickers.length >= 2 && (
                    <Link
                      href={`/compare?tickers=${encodeURIComponent(data.watchlistImpact.tickers.slice(0, 3).join(","))}`}
                      className="btn btn-ghost"
                      style={{ fontSize: 12, padding: "4px 10px" }}
                    >
                      관심종목 비교·쏠림 진단 →
                    </Link>
                  )}
                </div>
                <p style={{ fontSize: 13.5, lineHeight: 1.65, color: "var(--ink-soft)", marginBottom: 12 }}>
                  <GlossaryText text={data.watchlistImpact.summary} />
                </p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {data.watchlistImpact.tickers.map((t) => {
                    const matched = watchlistItems.find((item) => item.ticker === t);
                    return (
                      <Link
                        key={t}
                        href={`/stock/${encodeURIComponent(t)}`}
                        className="btn btn-ghost"
                        style={{ fontSize: 12, padding: "4px 10px" }}
                      >
                        {matched ? `${matched.name} (${t})` : t} 분석 보기 →
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 근거 원문 기사 링크 (전수 safeExternalUrl 검증) */}
            <section className="card intel-card" aria-label="근거 원문 기사 목록">
              <div className="intel-card-head">
                <div>
                  <div className="eyebrow" style={{ marginBottom: 4 }}>
                    PRIMARY SOURCES &amp; MEDIA REFERENCES
                  </div>
                  <h2 className="intel-card-title">근거 원문 보도 ({briefing.sources.length}건)</h2>
                </div>
                <span className="muted" style={{ fontSize: 11.5 }}>
                  시세 출처: {snapshot.source}
                </span>
              </div>

              {briefing.sources.length === 0 ? (
                <div className="muted" style={{ fontSize: 13 }}>연결된 원문 기사가 없습니다.</div>
              ) : (
                <div className="geo-source-list">
                  {briefing.sources.map((src, idx) => {
                    const safeHref = safeExternalUrl(src.link);
                    const dateText = formatSourceDate(src.pubDate);
                    if (!safeHref) {
                      return (
                        <div key={`${src.title}-${idx}`} className="geo-source-item">
                          <div className="geo-source-copy">
                            <span className="geo-source-title">{src.title}</span>
                            <span className="geo-source-meta">
                              {src.source}
                              {dateText ? ` · ${dateText}` : ""} · 외부 링크 검증 미통과
                            </span>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <a
                        key={`${src.title}-${idx}`}
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="geo-source-item"
                      >
                        <div className="geo-source-copy">
                          <span className="geo-source-title">{src.title}</span>
                          <span className="geo-source-meta">
                            {src.source}
                            {dateText ? ` · ${dateText}` : ""}
                          </span>
                        </div>
                        <span className="intel-card-link" style={{ minHeight: "auto", flex: "none" }}>
                          원문 ↗
                        </span>
                      </a>
                    );
                  })}
                </div>
              )}

              <div className="company-sources-note" style={{ marginTop: 14 }}>
                본 리포트는 공개된 외신·국내 보도와 시장 지표를 바탕으로 정리한 사실 기반 정보이며, 특정 국가·정당에 대한 가치 판단이나 투자 매매 권유가 아닙니다.
              </div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function GeopoliticsPage() {
  return (
    <Suspense fallback={null}>
      <GeopoliticsContent />
    </Suspense>
  );
}
