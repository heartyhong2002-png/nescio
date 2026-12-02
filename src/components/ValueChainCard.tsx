"use client";

import Link from "next/link";
import { memo, useEffect, useState } from "react";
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

  const data = state.ticker === ticker ? state.data : null;
  if (!data || data.related.length === 0) return null;

  return (
    <section
      className="card"
      aria-label="글로벌 밸류체인 연관 종목"
      style={{
        marginTop: 18,
        marginBottom: 18,
        padding: "16px 18px",
        borderRadius: 16,
        border: "1px solid var(--line)",
        background: "var(--surface)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <div>
          <div className="eyebrow" style={{ marginBottom: 3 }}>
            GLOBAL VALUE CHAIN
          </div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
            {data.themeLabel ?? "글로벌 밸류체인 연관 종목"}
          </h3>
        </div>
        <Link
          href={`/compare?tickers=${encodeURIComponent([ticker, ...data.related.slice(0, 2).map((r) => r.ticker)].join(","))}`}
          style={{ fontSize: 11.5, color: "#fd83bf", fontWeight: 700 }}
        >
          핵심 파트너와 비교 →
        </Link>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))",
          gap: 10,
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
                gap: 5,
                padding: "11px 12px",
                borderRadius: 12,
                border: "1px solid var(--line)",
                background: "rgba(255, 255, 255, 0.025)",
                color: "inherit",
                textDecoration: "none",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <span style={{ fontSize: 10, color: "var(--muted)" }}>
                  {getMarketBadgeLabel(node.market, node.ticker)}
                </span>
                <span style={{ fontSize: 10, color: "var(--muted)", fontFamily: "monospace" }}>
                  {node.ticker}
                </span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>{node.name}</div>
              <div className="muted" style={{ fontSize: 11, lineHeight: 1.4 }}>{node.relationLabel}</div>
              {node.close !== undefined && node.close !== null && (
                <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 2 }}>
                  <strong style={{ fontSize: 12.5 }}>{formatPriceWithUnit(node.close, node.currency)}</strong>
                  {node.changeRate !== undefined && node.changeRate !== null && (
                    <span className={`price-${dir}`} style={{ fontSize: 11, fontWeight: 700 }}>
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
