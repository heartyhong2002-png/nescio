"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import CompanyLogo from "@/components/CompanyLogo";
import { GlossaryText } from "@/components/GlossaryText";
import type {
  CompareStockInput,
  StockComparisonResult,
  WatchlistBalanceResult,
} from "@/lib/compare-analyzer";
import type { CompareResponse, CompareStockEntry } from "@/lib/compare-data";
import {
  changeArrow,
  changeDirection,
  formatMarketCap,
  formatMultiple,
  formatPercent,
  formatPriceWithUnit,
  getMarketBadgeLabel,
} from "@/lib/format";
import { useWatchlist } from "@/lib/storage";
import type { Stock } from "@/lib/types";

const PRESETS: Array<{ label: string; tickers: string[] }> = [
  { label: "AI 반도체 (NVDA · AMD · SK하이닉스)", tickers: ["NVDA", "AMD", "000660"] },
  { label: "글로벌 빅테크 (AAPL · 삼성전자)", tickers: ["AAPL", "005930"] },
  { label: "전기차·배터리 (TSLA · CATL · 현대차)", tickers: ["TSLA", "300750.SZ", "005380"] },
];

function formatSignedPct(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function ComparePageContent() {
  const searchParams = useSearchParams();
  const { watchlist, loading: watchlistLoading } = useWatchlist();

  const initialTickers = useMemo(() => {
    const raw = searchParams.get("tickers") ?? "";
    const parsed = raw
      .split(",")
      .map((t) => t.trim().toUpperCase())
      .filter((t) => t.length > 0 && t.length <= 20)
      .slice(0, 3);
    if (parsed.length > 0) return parsed;
    return ["NVDA", "005930"];
  }, [searchParams]);

  const [selectedTickers, setSelectedTickers] = useState<string[]>(initialTickers);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Stock[]>([]);
  const [searching, setSearching] = useState(false);

  const [compareState, setCompareState] = useState<{
    key: string;
    data: CompareResponse | null;
    error: string;
    ai: StockComparisonResult | null;
    aiDone: boolean;
  }>({
    key: "",
    data: null,
    error: "",
    ai: null,
    aiDone: false,
  });

  const [balanceState, setBalanceState] = useState<{
    key: string;
    balance: WatchlistBalanceResult | null;
  }>({
    key: "",
    balance: null,
  });

  // 검색어 디바운스 조회
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      fetch(`/api/stocks?q=${encodeURIComponent(trimmed)}`)
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { stocks?: Stock[] };
          if (!cancelled && Array.isArray(data.stocks)) {
            setSearchResults(data.stocks.slice(0, 8));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const tickersParam = selectedTickers.join(",");
  const watchlistKey = useMemo(
    () => watchlist.map((item) => item.ticker).join(","),
    [watchlist],
  );

  // 선택 종목 비교 데이터 + AI 비교평 조회
  useEffect(() => {
    if (selectedTickers.length === 0) return;
    let cancelled = false;
    const requestKey = tickersParam;

    fetch(`/api/compare?tickers=${encodeURIComponent(requestKey)}`)
      .then(async (res) => {
        const data = (await res.json()) as CompareResponse & { error?: string };
        if (!res.ok) throw new Error(data.error || "비교 데이터를 불러오지 못했습니다.");
        if (cancelled) return;

        if (data.items.length < 2) {
          setCompareState({ key: requestKey, data, error: "", ai: null, aiDone: true });
          return;
        }

        setCompareState({ key: requestKey, data, error: "", ai: null, aiDone: false });

        const payloadStocks: CompareStockInput[] = data.items.map((item) => ({
          name: item.name,
          ticker: item.ticker,
          market: item.market,
          currency: item.currency,
          currentPrice: item.price.close,
          per: item.valuation?.per ?? null,
          pbr: item.valuation?.pbr ?? null,
          dividendYield: item.valuation?.dividendYield ?? null,
          targetUpsidePercent: item.consensus.upsidePercent,
        }));
        try {
          const aiRes = await fetch("/api/compare/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "compare", stocks: payloadStocks }),
          });
          const aiJson = aiRes.ok ? ((await aiRes.json()) as { comparison?: StockComparisonResult }) : null;
          if (!cancelled) {
            setCompareState({
              key: requestKey,
              data,
              error: "",
              ai: aiJson?.comparison ?? null,
              aiDone: true,
            });
          }
        } catch {
          if (!cancelled) {
            setCompareState({ key: requestKey, data, error: "", ai: null, aiDone: true });
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setCompareState({
            key: requestKey,
            data: null,
            error: err instanceof Error ? err.message : "비교 데이터를 불러오지 못했습니다.",
            ai: null,
            aiDone: true,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tickersParam, selectedTickers.length]);

  // 내 관심종목 쏠림 진단
  useEffect(() => {
    if (watchlistLoading || watchlist.length === 0) return;
    let cancelled = false;
    const requestKey = watchlistKey;
    fetch("/api/compare/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "balance", watchlist }),
    })
      .then(async (res) => {
        const data = res.ok ? ((await res.json()) as { balance?: WatchlistBalanceResult }) : null;
        if (!cancelled) {
          setBalanceState({ key: requestKey, balance: data?.balance ?? null });
        }
      })
      .catch(() => {
        if (!cancelled) setBalanceState({ key: requestKey, balance: null });
      });
    return () => {
      cancelled = true;
    };
  }, [watchlist, watchlistKey, watchlistLoading]);

  function toggleTicker(rawTicker: string) {
    const t = rawTicker.trim().toUpperCase();
    setSelectedTickers((prev) => {
      if (prev.includes(t)) return prev.filter((x) => x !== t);
      if (prev.length >= 3) return [...prev.slice(1), t];
      return [...prev, t];
    });
  }

  const compareLoading = selectedTickers.length > 0 && compareState.key !== tickersParam;
  const compareData = compareState.key === tickersParam ? compareState.data : null;
  const compareError = compareState.key === tickersParam ? compareState.error : "";
  const aiComparison = compareState.key === tickersParam ? compareState.ai : null;
  const aiLoading =
    selectedTickers.length >= 2 &&
    compareState.key === tickersParam &&
    !compareState.aiDone &&
    (compareState.data?.items.length ?? 0) >= 2;
  const balance = balanceState.key === watchlistKey ? balanceState.balance : null;
  const balanceLoading = !watchlistLoading && watchlist.length > 0 && balanceState.key !== watchlistKey;
  const items: CompareStockEntry[] = compareData?.items ?? [];

  return (
    <AppShell variant="intelligence">
      <div className="compare-page" style={{ maxWidth: 1120, margin: "0 auto" }}>
        <div className="topbar" style={{ alignItems: "flex-start", marginBottom: 18 }}>
          <div>
            <div className="eyebrow">COMPARE &amp; BALANCE</div>
            <h1 className="page-title" style={{ margin: "4px 0 6px" }}>종목 맞대결 비교 · 쏠림 진단</h1>
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>
              최대 3개 종목의 밸류에이션·수익률·목표가를 나란히 비교하고, 내 관심종목의 국가·섹터 쏠림을 점검해요.
            </p>
          </div>
        </div>

        {/* 종목 선택 영역 */}
        <section
          className="card"
          style={{
            padding: "20px 22px",
            borderRadius: 20,
            border: "1px solid var(--line)",
            background: "var(--surface)",
            marginBottom: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="eyebrow">선택 종목 ({selectedTickers.length}/3)</span>
              {selectedTickers.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="chip selected"
                  onClick={() => toggleTicker(t)}
                >
                  {t} ×
                </button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="chip"
                  onClick={() => setSelectedTickers(preset.tickers)}
                  style={{ fontSize: 11.5 }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="search-field" style={{ marginBottom: 12 }}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            <input
              placeholder="비교할 종목 검색 (예: 엔비디아, 삼성전자, TSMC, AAPL, 7203.T)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button type="button" className="btn-ghost" onClick={() => { setSearchQuery(""); setSearchResults([]); }}>
                취소
              </button>
            )}
          </div>

          {searchQuery.trim().length >= 2 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              {searching && <span className="muted" style={{ fontSize: 12 }}>검색 중…</span>}
              {!searching && searchResults.map((stock) => {
                const picked = selectedTickers.includes(stock.ticker.toUpperCase());
                return (
                  <button
                    key={stock.ticker}
                    type="button"
                    className="chip"
                    onClick={() => {
                      toggleTicker(stock.ticker);
                      setSearchQuery("");
                      setSearchResults([]);
                    }}
                    style={{ borderColor: picked ? "var(--accent)" : undefined }}
                  >
                    {picked ? "✓ " : "+ "}
                    {stock.name} ({stock.ticker})
                  </button>
                );
              })}
            </div>
          )}

          {watchlist.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span className="muted" style={{ fontSize: 11.5 }}>내 관심종목:</span>
              {watchlist.slice(0, 12).map((stock) => {
                const picked = selectedTickers.includes(stock.ticker.toUpperCase());
                return (
                  <button
                    key={stock.ticker}
                    type="button"
                    className="chip"
                    onClick={() => toggleTicker(stock.ticker)}
                    style={{
                      fontSize: 11.5,
                      borderColor: picked ? "var(--accent)" : undefined,
                      background: picked ? "var(--accent-soft)" : undefined,
                    }}
                  >
                    {stock.name}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {compareError && <div className="error-box" style={{ marginBottom: 16 }}>{compareError}</div>}

        {/* 종목 비교 테이블 */}
        <section className="card intel-card intel-card--compact" style={{ marginTop: 0 }}>
          <div className="eyebrow" style={{ marginBottom: 10 }}>SIDE-BY-SIDE COMPARISON</div>
          {compareLoading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="skeleton" style={{ height: 42, borderRadius: 10 }} />
              <div className="skeleton" style={{ height: 140, borderRadius: 10 }} />
            </div>
          ) : items.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>위에서 비교할 종목을 2~3개 선택해 주세요.</div>
          ) : (
            <div className="compare-table-wrap">
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 520 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--line)" }}>
                  <th style={{ textAlign: "left", padding: "10px 8px", color: "var(--muted)", fontWeight: 600 }}>지표</th>
                  {items.map((item) => (
                    <th key={item.ticker} style={{ textAlign: "right", padding: "12px 10px" }}>
                      <Link
                        href={`/stock/${encodeURIComponent(item.ticker)}?name=${encodeURIComponent(item.name)}`}
                        style={{ color: "inherit", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 10, justifyContent: "flex-end" }}
                      >
                        <CompanyLogo name={item.name} ticker={item.ticker} size={32} />
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 700 }}>{item.name}</div>
                          <div className="muted" style={{ fontSize: 11, fontWeight: 500 }}>
                            {item.ticker} · {getMarketBadgeLabel(item.market, item.ticker)}
                          </div>
                        </div>
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  {
                    label: "현재가",
                    render: (item: CompareStockEntry) => <strong>{formatPriceWithUnit(item.price.close, item.currency)}</strong>,
                  },
                  {
                    label: "일간 등락률",
                    render: (item: CompareStockEntry) => (
                      <span className={`price-${changeDirection(item.price.changeRate)}`} style={{ fontWeight: 700 }}>
                        {changeArrow(item.price.changeRate)} {formatSignedPct(item.price.changeRate)}
                      </span>
                    ),
                  },
                  {
                    label: "1개월 수익률",
                    render: (item: CompareStockEntry) => (
                      <span className={`price-${changeDirection(item.return1m)}`} style={{ fontWeight: 600 }}>
                        {formatSignedPct(item.return1m)}
                      </span>
                    ),
                  },
                  {
                    label: "1년 수익률",
                    render: (item: CompareStockEntry) => (
                      <span className={`price-${changeDirection(item.return1y)}`} style={{ fontWeight: 600 }}>
                        {formatSignedPct(item.return1y)}
                      </span>
                    ),
                  },
                  {
                    label: "PER",
                    render: (item: CompareStockEntry) => formatMultiple(item.valuation?.per ?? null),
                  },
                  {
                    label: "PBR",
                    render: (item: CompareStockEntry) => formatMultiple(item.valuation?.pbr ?? null),
                  },
                  {
                    label: "배당수익률",
                    render: (item: CompareStockEntry) => formatPercent(item.valuation?.dividendYield ?? null),
                  },
                  {
                    label: "시가총액",
                    render: (item: CompareStockEntry) => formatMarketCap(item.valuation?.marketCap ?? item.price.marketCap, item.currency),
                  },
                  {
                    label: "목표가 상승여력",
                    render: (item: CompareStockEntry) => (
                      <span className={`price-${changeDirection(item.consensus.upsidePercent)}`} style={{ fontWeight: 600 }}>
                        {formatSignedPct(item.consensus.upsidePercent)}
                      </span>
                    ),
                  },
                ].map((row) => (
                  <tr key={row.label} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "10px 8px", color: "var(--muted)", fontWeight: 600 }}>
                      <GlossaryText text={row.label} />
                    </td>
                    {items.map((item) => (
                      <td key={item.ticker} style={{ textAlign: "right", padding: "10px 8px" }}>
                        {row.render(item)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </section>

        {/* AI 비교평 */}
        {(aiLoading || aiComparison) && (
          <section className="card intel-card">
            <div className="eyebrow" style={{ marginBottom: 8 }}>AI COMPARISON BRIEF</div>
            {aiLoading ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="skeleton" style={{ height: 18, width: "55%", borderRadius: 6 }} />
                <div className="skeleton" style={{ height: 48, borderRadius: 8 }} />
              </div>
            ) : aiComparison ? (
              <>
                <h2 style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 700 }}>{aiComparison.headline}</h2>
                <p style={{ margin: "0 0 16px", fontSize: 13.5, lineHeight: 1.65, color: "var(--ink-soft)" }}>
                  <GlossaryText text={aiComparison.summary} />
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                  {aiComparison.highlights.map((h) => (
                    <div
                      key={h.ticker}
                      style={{
                        padding: "14px 16px",
                        borderRadius: 16,
                        border: "1px solid var(--line)",
                        background: "var(--surface-sunken)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                        <CompanyLogo name={h.name} ticker={h.ticker} size={28} />
                        <div style={{ fontSize: 14, fontWeight: 700 }}>
                          {h.name} <span className="muted" style={{ fontSize: 11.5, fontWeight: 500 }}>({h.ticker})</span>
                        </div>
                      </div>
                      <div style={{ fontSize: 12.5, lineHeight: 1.6, marginBottom: 4 }}>
                        <strong style={{ color: "#34d399" }}>강점</strong> · <GlossaryText text={h.strength} />
                      </div>
                      <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                        <strong style={{ color: "var(--up)" }}>유의</strong> · <GlossaryText text={h.caution} />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </section>
        )}

        {/* 내 관심종목 쏠림 진단 */}
        <section className="card intel-card intel-card--compact" style={{ marginTop: 0, marginBottom: 0 }} aria-label="내 관심종목 쏠림 진단">
          <div className="intel-card-head">
            <div>
              <div className="eyebrow" style={{ marginBottom: 3 }}>PORTFOLIO BALANCE CHECK</div>
              <h2 className="intel-card-title">내 관심종목 국가·섹터 쏠림 진단</h2>
            </div>
            <Link href="/watchlist/add" className="intel-card-link">
              관심종목 관리 →
            </Link>
          </div>

          {watchlistLoading || balanceLoading ? (
            <div className="skeleton" style={{ height: 90, borderRadius: 10 }} />
          ) : watchlist.length === 0 ? (
            <div className="muted" style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
              <span>관심종목을 담으면 국가별·섹터별 비중과 분산 조언을 자동으로 진단해 드려요.</span>
              <Link href="/watchlist/add" className="intel-card-link">
                + 관심종목 담으러 가기 →
              </Link>
            </div>
          ) : balance ? (
            <>
              {balance.isConcentrated && balance.concentrationAlert && (
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: 12,
                    background: "rgba(240, 90, 101, 0.12)",
                    border: "1px solid rgba(240, 90, 101, 0.28)",
                    color: "#fda4af",
                    fontSize: 13,
                    fontWeight: 600,
                    marginBottom: 16,
                  }}
                >
                  쏠림 주의 · {balance.concentrationAlert}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16, marginBottom: 14 }}>
                <div>
                  <div className="muted" style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 8 }}>국가별 비중 ({balance.totalCount}종목)</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {balance.countryBreakdown.map((c) => (
                      <div key={c.region}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                          <span>{c.label}</span>
                          <strong>{c.percent}% ({c.count}개)</strong>
                        </div>
                        <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                          <div style={{ width: `${c.percent}%`, height: "100%", background: "#a78bfa", borderRadius: 999 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="muted" style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 8 }}>섹터별 비중</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {balance.sectorBreakdown.slice(0, 6).map((s) => (
                      <div key={s.sector}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                          <span>{s.sector}</span>
                          <strong>{s.percent}% ({s.count}개)</strong>
                        </div>
                        <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                          <div style={{ width: `${s.percent}%`, height: "100%", background: "#8b5cf6", borderRadius: 999 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {balance.advice.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 5, fontSize: 12.5, lineHeight: 1.6, color: "var(--ink-soft)" }}>
                  {balance.advice.map((tip, idx) => (
                    <li key={idx}>
                      <GlossaryText text={tip} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={null}>
      <ComparePageContent />
    </Suspense>
  );
}
