"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import CommodityIcon from "@/components/CommodityIcon";
import { formatPrice } from "@/lib/format";
import { ExchangeRate } from "@/lib/types";
import { MacroIndicator } from "@/lib/macro-data";
import { MAJOR_CURRENCY_CODES_CLIENT } from "@/lib/exchange-rate-constants";

function useMacroData() {
  const [data, setData] = useState<{
    rates: ExchangeRate[];
    indicators: MacroIndicator[];
    briefing: string | null;
    date: string;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/macro")
      .then(async (response) => {
        const body = await response.text();
        let json: { error?: string; rates?: ExchangeRate[]; indicators?: MacroIndicator[]; briefing?: string | null; date?: string };
        try {
          json = JSON.parse(body);
        } catch {
          throw new Error(response.ok ? "매크로 응답을 읽지 못했습니다." : `매크로 서버 오류 (${response.status})`);
        }
        if (!response.ok) throw new Error(json.error || "매크로 정보를 불러오지 못했습니다.");
        if (!cancelled) setData({ rates: json.rates ?? [], indicators: json.indicators ?? [], briefing: json.briefing ?? null, date: json.date ?? "" });
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "매크로 정보를 불러오지 못했습니다.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { data, error, loading: !data && !error };
}

function formatDate(basDd: string) {
  if (basDd?.length !== 8) return "";
  return `${basDd.slice(0, 4)}.${basDd.slice(4, 6)}.${basDd.slice(6, 8)} 매매기준율`;
}

// API 원문은 보존하되, 화면에서는 초보 투자자에게도 신뢰감 있는 문장으로 보여준다.
function presentBriefing(briefing: string) {
  return briefing
    .replaceAll("미친 듯이", "빠르게")
    .replaceAll("미친듯이", "빠르게")
    .replaceAll("존나", "매우");
}

function IndicatorCard({ indicator }: { indicator: MacroIndicator }) {
  const isUp = indicator.changePercent && indicator.changePercent > 0;
  const isDown = indicator.changePercent && indicator.changePercent < 0;
  const color = isUp ? "var(--up)" : isDown ? "var(--down)" : "inherit";
  const sign = isUp ? "+" : "";

  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <CommodityIcon ticker={indicator.ticker} size={40} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)", marginBottom: 2 }}>
            {indicator.name}
          </div>
          <div className="muted" style={{ fontSize: 11 }}>
            {indicator.ticker}
          </div>
        </div>
      </div>
      <div style={{ fontSize: 18, fontWeight: 700, marginTop: 8 }} className="tabular-nums">
        {indicator.price !== null ? (indicator.price < 10 ? indicator.price.toFixed(3) : indicator.price.toLocaleString(undefined, { maximumFractionDigits: 2 })) : "N/A"}
      </div>
      {indicator.changePercent !== null && (
        <div className="tabular-nums" style={{ fontSize: 12, fontWeight: 600, color, marginTop: 4 }}>
          {sign}{indicator.changePercent.toFixed(2)}%
        </div>
      )}
    </div>
  );
}

export default function MacroPage() {
  const { data, error, loading } = useMacroData();
  const [query, setQuery] = useState("");

  const rates = data?.rates ?? [];
  const majors = (() => {
    const seen = new Set<string>();
    return MAJOR_CURRENCY_CODES_CLIENT.map((code) => rates.find((rate) => rate.code === code)).filter(
      (rate): rate is ExchangeRate => {
        if (!rate || seen.has(rate.code)) return false;
        seen.add(rate.code);
        return true;
      },
    );
  })();

  const filteredRates = (() => {
    const trimmed = query.trim();
    if (!trimmed) return rates;
    return rates.filter((rate) => rate.name.includes(trimmed) || rate.code.includes(trimmed.toUpperCase()));
  })();

  return (
    <AppShell variant="intelligence">
      <div className="macro-intelligence">
      <div className="topbar macro-topbar" style={{ alignItems: "flex-start" }}>
        <div>
          <div className="eyebrow">GLOBAL MACRO</div>
          <div className="page-title">글로벌 매크로</div>
          <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            원자재, 지수, 국채 및 환율 동향
          </p>
        </div>
      </div>

      <nav className="global-mode-switcher" aria-label="글로벌 메뉴 전환">
        <Link href="/exchange-rates" className="global-mode-tab active" aria-current="page">
          원자재 · 환율 매크로
        </Link>
        <Link href="/geopolitics" className="global-mode-tab">
          8대국 정세 · 정책
        </Link>
      </nav>

      {error && <div className="error-box" style={{ marginBottom: 16 }}>{error}</div>}

      {loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="skeleton" style={{ height: 100, borderRadius: 14 }} />
          <div className="skeleton" style={{ height: 320, borderRadius: 14 }} />
        </div>
      )}

      {!loading && data && (
        <>
          {data.indicators && data.indicators.length > 0 && (
            <>
              <div className="eyebrow" style={{ marginBottom: 12 }}>
                핵심 지표
              </div>
              <div className="grid-cards cols-2" style={{ marginBottom: 32 }}>
                {data.indicators.map((ind) => (
                  <IndicatorCard key={ind.ticker} indicator={ind} />
                ))}
              </div>
            </>
          )}

          <div className="eyebrow" style={{ marginBottom: 12 }}>
            주요 환율
          </div>
          {majors.length > 0 && (
            <div className="grid-cards cols-2" style={{ marginBottom: 26 }}>
              {majors.map((rate) => (
                <div key={rate.code} className="card" style={{ padding: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)" }}>
                    {rate.code}
                    {rate.unit > 1 ? `(${rate.unit})` : ""}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                    {rate.name}
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}>{formatPrice(rate.rate)}원</div>
                </div>
              ))}
            </div>
          )}

          {data.briefing && (
            <div className="card macro-briefing">
              <div className="eyebrow" style={{ marginBottom: 8, color: "var(--intel-accent-text)" }}>
                AI 시장 코멘트
              </div>
              <div style={{ fontSize: 14, lineHeight: 1.65, wordBreak: "keep-all" }}>
                {presentBriefing(data.briefing)}
              </div>
            </div>
          )}

          <div className="search-field" style={{ marginBottom: 16 }}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            <input
              placeholder="통화명 · 통화코드 검색 (예: 달러, USD)"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button className="btn-ghost" onClick={() => setQuery("")}>
                취소
              </button>
            )}
          </div>

          <div className="eyebrow" style={{ marginBottom: 12 }}>
            전체 환율 <span className="muted">{filteredRates.length}</span>
          </div>

          {filteredRates.length === 0 ? (
            <div className="placeholder-box" style={{ padding: 20 }}>
              찾는 통화가 없어요.
            </div>
          ) : (
            <div className="list-panel">
              {filteredRates.map((rate) => (
                <div key={rate.code} className="list-row">
                  <div className="stock-icon">{rate.code.slice(0, 1)}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{rate.name}</div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                      {rate.code}
                      {rate.unit > 1 ? ` · ${rate.unit}단위` : ""}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{formatPrice(rate.rate)}원</div>
                    {rate.ttb !== null && rate.tts !== null && (
                      <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                        살 때 {formatPrice(rate.tts)} · 팔 때 {formatPrice(rate.ttb)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="note-box" style={{ marginTop: 20 }}>
            원자재 및 지수 실시간 데이터는 Yahoo Finance를 참고하며, 환율은 한국수출입은행 기준({data.date ? formatDate(data.date) : ""})입니다.
          </div>
        </>
      )}
      </div>
    </AppShell>
  );
}
