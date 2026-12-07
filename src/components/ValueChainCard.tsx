"use client";

import Link from "next/link";
import { memo, useEffect, useState } from "react";
import CompanyLogo from "@/components/CompanyLogo";
import { changeArrow, changeDirection, formatPriceWithUnit, getMarketBadgeLabel } from "@/lib/format";
import type { StockValueChainResponse } from "@/lib/value-chain";

export const ValueChainCard = memo(function ValueChainCard({ ticker }: { ticker: string }) {
  const [state, setState] = useState<{ ticker: string; data: StockValueChainResponse | null }>({
    ticker: "",
    data: null,
  });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/stock/${encodeURIComponent(ticker)}/value-chain`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as StockValueChainResponse;
        if (!cancelled) setState({ ticker, data });
      })
      .catch(() => {
        if (!cancelled) setState({ ticker, data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [ticker]);

  const loading = state.ticker !== ticker;
  const data = loading ? null : state.data;

  if (loading) {
    return (
      <section className="card intel-card intel-card--compact" aria-label="글로벌 밸류체인 불러오는 중">
        <div className="eyebrow" style={{ marginBottom: 10 }}>
          GLOBAL VALUE CHAIN
        </div>
        <div className="skeleton" style={{ height: 104, borderRadius: 14 }} />
      </section>
    );
  }

  if (!data || data.related.length === 0) return null;

  return (
    <section className="card intel-card intel-card--compact" aria-label="글로벌 밸류체인 연관 종목">
      <div className="intel-card-head">
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            GLOBAL VALUE CHAIN
          </div>
          <h3 className="intel-card-title">
            {data.themeLabel ?? "글로벌 밸류체인 연관 종목"}
          </h3>
        </div>
        <Link
          href={`/compare?tickers=${encodeURIComponent([ticker, ...data.related.slice(0, 2).map((r) => r.ticker)].join(","))}`}
          className="intel-card-link"
        >
          핵심 파트너와 비교 →
        </Link>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(195px, 1fr))",
          gap: 12,
        }}
      >
        {data.related.map((node) => {
          const dir = changeDirection(node.changeRate ?? null);
          return (
            <Link
              key={node.ticker}
              href={`/stock/${encodeURIComponent(node.ticker)}?name=${encodeURIComponent(node.name)}`}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                padding: "14px 16px",
                borderRadius: 16,
                border: "1px solid var(--line)",
                background: "var(--surface-sunken)",
                color: "inherit",
                textDecoration: "none",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <CompanyLogo name={node.name} ticker={node.ticker} size={32} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {node.name}
                  </div>
                  <div className="muted" style={{ fontSize: 11 }}>
                    {getMarketBadgeLabel(node.market, node.ticker)} · {node.ticker}
                  </div>
                </div>
              </div>
              <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>{node.relationLabel}</div>
              {node.close !== undefined && node.close !== null && (
                <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: "auto" }} className="tabular-nums">
                  <strong style={{ fontSize: 13.5 }}>{formatPriceWithUnit(node.close, node.currency)}</strong>
                  {node.changeRate !== undefined && node.changeRate !== null && (
                    <span className={`price-${dir}`} style={{ fontSize: 12, fontWeight: 600 }}>
                      {changeArrow(node.changeRate)} {Math.abs(node.changeRate).toFixed(2)}%
                    </span>
                  )}
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
});
