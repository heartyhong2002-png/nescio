"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { formatPrice, formatPriceWithUnit, inferMarketFromTicker, isUsStockTicker } from "@/lib/format";
import type { Currency } from "@/lib/types";

export type PricePoint = {
  date: string;
  close: number;
  open?: number;
  high?: number;
  low?: number;
  volume?: number;
};

interface PriceChartProps {
  ticker: string;
  range: string;
  onRangeChange?: (range: string) => void;
  height?: number;
}

const RANGES = ["1일", "1주", "1개월", "1년"];
const MAX_RETRIES = 4;
const RETRY_DELAYS_MS = [1200, 2500, 4500, 7000];

const UP_COLOR = "#f05a65";
const DOWN_COLOR = "#5ca2f5";
const MA5_COLOR = "#a78bfa";
const MA20_COLOR = "#38bdf8";
const MA60_COLOR = "#f59e0b";
const MA120_COLOR = "#8b5cf6";

function inferCurrency(ticker: string): Currency {
  const upper = ticker.trim().toUpperCase();
  if (isUsStockTicker(upper)) return "USD";
  const market = inferMarketFromTicker(upper);
  if (market === "TSE") return "JPY";
  if (market === "SSE" || market === "SZSE") return "CNY";
  if (market === "HKEX") return "HKD";
  if (market === "TWSE") return "TWD";
  if (market === "SGX") return "SGD";
  if (market === "HOSE") return "VND";
  if (market === "IDX") return "IDR";
  if (market === "SET") return "THB";
  if (market === "BURSA") return "MYR";
  if (market === "LSE") return "GBP";
  if (market === "XETRA" || market === "PAR" || market === "AMS") return "EUR";
  if (market === "SIX") return "CHF";
  return "KRW";
}

function formatDateLabel(raw: string): string {
  if (!raw) return "";
  if (raw.length === 4) {
    return `${raw.slice(0, 2)}:${raw.slice(2, 4)}`;
  }
  if (raw.length === 8) {
    return `${raw.slice(2, 4)}.${raw.slice(4, 6)}.${raw.slice(6, 8)}`;
  }
  return raw;
}

function formatVolume(vol: number): string {
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)}K`;
  return vol.toLocaleString("ko-KR");
}

function calculateSMA(data: { close: number }[], period: number): (number | null)[] {
  const result: (number | null)[] = [];
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) {
    sum += data[i].close;
    if (i >= period) sum -= data[i - period].close;
    result.push(i >= period - 1 ? sum / period : null);
  }
  return result;
}

/**
 * PricePoint.date ("YYYYMMDD" 일봉 또는 "HHMM" 당일 분봉)를 lightweight-charts Time으로 변환한다.
 * 동일 시간 중복을 방지하기 위해 오름차순 정렬된 배열을 기준으로 매핑한다.
 */
function toChartTime(raw: string): Time | null {
  if (/^\d{8}$/.test(raw)) {
    return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` as Time;
  }
  if (/^\d{4}$/.test(raw)) {
    const hh = Number(raw.slice(0, 2));
    const mm = Number(raw.slice(2, 4));
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      // 분봉은 현지 시각(HH:MM)을 그대로 X축에 표시하기 위해 UTC 기준일 타임스탬프로 매핑
      return Math.floor(Date.UTC(2026, 0, 1, hh, mm, 0) / 1000) as UTCTimestamp;
    }
  }
  return null;
}

function PriceChart({ ticker, range, onRangeChange, height = 370 }: PriceChartProps) {
  const [points, setPoints] = useState<PricePoint[] | null>(null);
  const [error, setError] = useState("");
  const [chartType, setChartType] = useState<"candle" | "line">("candle");
  const [showMA, setShowMA] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const chartHostRef = useRef<HTMLDivElement>(null);
  const chartApiRef = useRef<IChartApi | null>(null);

  const currency = useMemo(() => inferCurrency(ticker), [ticker]);

  const [prevQuery, setPrevQuery] = useState({ ticker, range });
  if (prevQuery.ticker !== ticker || prevQuery.range !== range) {
    setPrevQuery({ ticker, range });
    setPoints(null);
    setError("");
    setHoverIndex(null);
  }

  // 데이터 로드 (기존 재시도·폴백 계약 100% 유지)
  useEffect(() => {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const load = async (attempt: number) => {
      try {
        const response = await fetch(
          `/api/price-history?ticker=${encodeURIComponent(ticker)}&range=${encodeURIComponent(range)}`,
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "가격 이력을 불러오지 못했습니다.");
        if (cancelled) return;

        if (data.retryable && (data.points?.length ?? 0) === 0 && attempt < MAX_RETRIES) {
          timers.push(setTimeout(() => load(attempt + 1), RETRY_DELAYS_MS[attempt] ?? 7000));
          return;
        }

        const deduped = new Map<string, PricePoint>();
        for (const p of (data.points ?? []) as PricePoint[]) {
          if (typeof p.close !== "number" || !Number.isFinite(p.close) || p.close <= 0) continue;
          const open = typeof p.open === "number" && p.open > 0 ? p.open : p.close;
          const high = typeof p.high === "number" && p.high > 0 ? Math.max(p.high, open, p.close) : Math.max(open, p.close);
          const low = typeof p.low === "number" && p.low > 0 ? Math.min(p.low, open, p.close) : Math.min(open, p.close);
          const volume = typeof p.volume === "number" && p.volume >= 0 ? p.volume : 0;
          deduped.set(p.date, { ...p, open, high, low, close: p.close, volume });
        }

        const normalized = [...deduped.values()].sort((a, b) => a.date.localeCompare(b.date));
        setPoints(normalized);
        setError("");
      } catch (requestError) {
        if (cancelled) return;
        if (attempt < MAX_RETRIES) {
          timers.push(setTimeout(() => load(attempt + 1), RETRY_DELAYS_MS[attempt] ?? 7000));
          return;
        }
        setError(requestError instanceof Error ? requestError.message : "가격 이력을 불러오지 못했습니다.");
      }
    };

    void load(0);
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [ticker, range]);

  const maData = useMemo(() => {
    if (!points || points.length === 0) return { ma5: [], ma20: [], ma60: [], ma120: [] };
    return {
      ma5: calculateSMA(points, 5),
      ma20: calculateSMA(points, 20),
      ma60: calculateSMA(points, 60),
      ma120: calculateSMA(points, 120),
    };
  }, [points]);

  const summaryStats = useMemo(() => {
    if (!points || points.length === 0) return null;
    const firstClose = points[0].close;
    const lastClose = points[points.length - 1].close;
    const returnRate = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;
    let high = -Infinity;
    let low = Infinity;
    let totalVol = 0;
    for (const p of points) {
      const h = p.high ?? p.close;
      const l = p.low ?? p.close;
      if (h > high) high = h;
      if (l < low) low = l;
      totalVol += p.volume ?? 0;
    }
    return {
      returnRate,
      high: high === -Infinity ? lastClose : high,
      low: low === Infinity ? lastClose : low,
      avgVolume: Math.round(totalVol / points.length),
    };
  }, [points]);

  // TradingView lightweight-charts 인스턴스 생성 및 데이터 동기화
  useEffect(() => {
    const host = chartHostRef.current;
    if (!host || !points || points.length === 0) return;

    const isIntraday = range === "1일";
    const precision = currency === "KRW" || currency === "JPY" || currency === "VND" || currency === "IDR" ? 0 : 2;
    const minMove = precision === 0 ? 1 : 0.01;

    const chart = createChart(host, {
      width: host.clientWidth || 600,
      height: host.clientHeight || 260,
      layout: {
        background: { type: ColorType.Solid, color: "#171a23" },
        textColor: "#8b95a5",
        fontFamily: "var(--font-pretendard), 'Pretendard', -apple-system, BlinkMacSystemFont, sans-serif",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.05)" },
        horzLines: { color: "rgba(255, 255, 255, 0.05)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(167, 139, 250, 0.45)", width: 1, labelBackgroundColor: "#242937" },
        horzLine: { color: "rgba(167, 139, 250, 0.45)", width: 1, labelBackgroundColor: "#242937" },
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.08)",
        scaleMargins: {
          top: 0.08,
          bottom: showVolume ? 0.25 : 0.06,
        },
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.08)",
        timeVisible: isIntraday,
        secondsVisible: false,
        rightOffset: 3,
      },
      localization: {
        priceFormatter: (price: number) => formatPrice(price, currency),
      },
    });
    chartApiRef.current = chart;

    const timeToIndex = new Map<string, number>();
    const prepared: Array<{ time: Time; point: PricePoint; idx: number }> = [];
    for (let i = 0; i < points.length; i += 1) {
      const t = toChartTime(points[i].date);
      if (t === null) continue;
      timeToIndex.set(String(t), i);
      prepared.push({ time: t, point: points[i], idx: i });
    }

    // 1. 메인 가격 시리즈 (캔들 또는 에어리어 라인)
    if (chartType === "candle") {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: UP_COLOR,
        downColor: DOWN_COLOR,
        borderUpColor: UP_COLOR,
        borderDownColor: DOWN_COLOR,
        wickUpColor: UP_COLOR,
        wickDownColor: DOWN_COLOR,
        priceFormat: { type: "price", precision, minMove },
      });
      candleSeries.setData(
        prepared.map(({ time, point }) => ({
          time,
          open: point.open ?? point.close,
          high: point.high ?? point.close,
          low: point.low ?? point.close,
          close: point.close,
        })),
      );
    } else {
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: MA5_COLOR,
        topColor: "rgba(167, 139, 250, 0.28)",
        bottomColor: "rgba(167, 139, 250, 0.02)",
        lineWidth: 2,
        priceFormat: { type: "price", precision, minMove },
      });
      areaSeries.setData(
        prepared.map(({ time, point }) => ({
          time,
          value: point.close,
        })),
      );
    }

    // 2. 이동평균선 (5 / 20 / 60 / 120)
    if (showMA) {
      const maConfigs: Array<{ values: (number | null)[]; color: string }> = [
        { values: maData.ma5, color: MA5_COLOR },
        { values: maData.ma20, color: MA20_COLOR },
        { values: maData.ma60, color: MA60_COLOR },
        { values: maData.ma120, color: MA120_COLOR },
      ];
      for (const cfg of maConfigs) {
        const linePoints = prepared
          .map(({ time, idx }) => {
            const val = cfg.values[idx];
            return val !== null && val !== undefined ? { time, value: val } : null;
          })
          .filter((item): item is { time: Time; value: number } => item !== null);
        if (linePoints.length > 0) {
          const lineSeries = chart.addSeries(LineSeries, {
            color: cfg.color,
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
          });
          lineSeries.setData(linePoints);
        }
      }
    }

    // 3. 거래량 히스토그램 (하단 오버레이 스케일)
    if (showVolume) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "volume",
        lastValueVisible: false,
        priceLineVisible: false,
      });
      chart.priceScale("volume").applyOptions({
        scaleMargins: { top: 0.78, bottom: 0 },
      });
      volSeries.setData(
        prepared.map(({ time, point }) => {
          const isUp = point.close >= (point.open ?? point.close);
          return {
            time,
            value: point.volume ?? 0,
            color: isUp ? "rgba(240, 90, 101, 0.34)" : "rgba(92, 162, 245, 0.34)",
          };
        }),
      );
    }

    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoverIndex(null);
        return;
      }
      const key = typeof param.time === "object" ? `${param.time.year}-${String(param.time.month).padStart(2, "0")}-${String(param.time.day).padStart(2, "0")}` : String(param.time);
      const found = timeToIndex.get(key);
      setHoverIndex(found !== undefined ? found : null);
    });

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height: nextHeight } = entry.contentRect;
      if (width > 0 && nextHeight > 0) {
        chart.applyOptions({ width: Math.floor(width), height: Math.floor(nextHeight) });
      }
    });
    resizeObserver.observe(host);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartApiRef.current = null;
    };
  }, [points, range, chartType, showMA, showVolume, maData, currency, isFullscreen]);

  // 로딩 상태
  if (!points && !error) {
    return (
      <div
        data-testid="price-chart-loading"
        style={{
          height,
          borderRadius: 16,
          backgroundColor: "#12151d",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#8b95a5",
          fontSize: 13,
        }}
      >
        차트 데이터를 불러오는 중...
      </div>
    );
  }

  // 오류 상태
  if (error) {
    return (
      <div
        style={{
          height,
          borderRadius: 16,
          backgroundColor: "#12151d",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#8b95a5",
          fontSize: 13,
          padding: 16,
          textAlign: "center",
        }}
      >
        {error}
      </div>
    );
  }

  // 빈 데이터 상태
  if (!points || points.length === 0) {
    return (
      <div
        style={{
          height,
          borderRadius: 16,
          backgroundColor: "#12151d",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#8b95a5",
          fontSize: 13,
          padding: 16,
          textAlign: "center",
        }}
      >
        {range === "1일" ? "장 시작 전이거나 휴장일이라 분봉이 없어요" : "표시할 가격 데이터가 없어요"}
      </div>
    );
  }

  const activeIndex = hoverIndex !== null && hoverIndex < points.length ? hoverIndex : points.length - 1;
  const activePoint = points[activeIndex];
  const activeUp = activePoint ? activePoint.close >= (activePoint.open ?? activePoint.close) : true;
  const activeColor = activeUp ? UP_COLOR : DOWN_COLOR;

  return (
    <div
      data-testid="price-chart"
      className="stock-price-chart"
      style={{
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#171a23",
        color: "#f4f6fa",
        borderRadius: isFullscreen ? 0 : 16,
        overflow: "hidden",
        position: isFullscreen ? "fixed" : "relative",
        top: isFullscreen ? 0 : undefined,
        left: isFullscreen ? 0 : undefined,
        right: isFullscreen ? 0 : undefined,
        bottom: isFullscreen ? 0 : undefined,
        width: isFullscreen ? "100vw" : "100%",
        height: isFullscreen ? "100vh" : height,
        zIndex: isFullscreen ? 9999 : 1,
        border: isFullscreen ? "none" : "1px solid rgba(255, 255, 255, 0.08)",
      }}
    >
      {/* 1. 상단 툴바 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 14px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          backgroundColor: "#12151d",
          fontSize: 12,
          flexWrap: "wrap",
          gap: 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {RANGES.map((label) => {
            const active = label === range;
            return (
              <button
                key={label}
                type="button"
                onClick={() => onRangeChange?.(label)}
                style={{
                  padding: "5px 10px",
                  borderRadius: 8,
                  fontWeight: active ? 700 : 500,
                  backgroundColor: active ? "rgba(139, 92, 246, 0.16)" : "transparent",
                  color: active ? "#c4b5fd" : "#8b95a5",
                  border: active ? "1px solid rgba(167, 139, 250, 0.35)" : "1px solid transparent",
                  cursor: "pointer",
                  fontSize: 12,
                }}
              >
                {label === "1일" ? "1분" : label.replace("1", "")}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setChartType(chartType === "candle" ? "line" : "candle")}
            title="차트 형태 변경"
            style={{
              padding: "5px 9px",
              borderRadius: 8,
              backgroundColor: "#1e222e",
              color: "#d1d6e2",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {chartType === "candle" ? "봉차트" : "라인차트"}
          </button>

          <button
            type="button"
            onClick={() => setShowMA(!showMA)}
            title="이동평균선 표시/숨김"
            style={{
              padding: "5px 9px",
              borderRadius: 8,
              backgroundColor: showMA ? "rgba(139, 92, 246, 0.16)" : "#1e222e",
              border: showMA ? "1px solid rgba(167, 139, 250, 0.35)" : "1px solid rgba(255, 255, 255, 0.08)",
              color: showMA ? "#c4b5fd" : "#8b95a5",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            이평선 {showMA ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setShowVolume(!showVolume)}
            title="거래량 표시/숨김"
            style={{
              padding: "5px 9px",
              borderRadius: 8,
              backgroundColor: showVolume ? "rgba(139, 92, 246, 0.16)" : "#1e222e",
              border: showVolume ? "1px solid rgba(167, 139, 250, 0.35)" : "1px solid rgba(255, 255, 255, 0.08)",
              color: showVolume ? "#c4b5fd" : "#8b95a5",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            거래량 {showVolume ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            title="전체화면"
            style={{
              padding: "5px 9px",
              borderRadius: 8,
              backgroundColor: "#1e222e",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              color: "#d1d6e2",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {isFullscreen ? "✕" : "⤢"}
          </button>
        </div>
      </div>

      {/* 2. 요약 통계 스트립 */}
      {summaryStats && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
            margin: "10px 14px 6px",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            borderRadius: 12,
            backgroundColor: "#12151d",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "grid", gap: 3, padding: "8px 12px", borderRight: "1px solid rgba(255, 255, 255, 0.06)" }}>
            <span style={{ color: "#8b95a5", fontSize: 10 }}>기간 수익률</span>
            <strong style={{ fontSize: 12, color: summaryStats.returnRate >= 0 ? UP_COLOR : DOWN_COLOR, fontWeight: 700 }}>
              {summaryStats.returnRate >= 0 ? "+" : ""}
              {summaryStats.returnRate.toFixed(2)}%
            </strong>
          </div>
          <div style={{ display: "grid", gap: 3, padding: "8px 12px", borderRight: "1px solid rgba(255, 255, 255, 0.06)" }}>
            <span style={{ color: "#8b95a5", fontSize: 10 }}>기간 최고가</span>
            <strong style={{ fontSize: 12, color: "#f4f6fa", fontWeight: 700 }}>
              {formatPriceWithUnit(summaryStats.high, currency)}
            </strong>
          </div>
          <div style={{ display: "grid", gap: 3, padding: "8px 12px", borderRight: "1px solid rgba(255, 255, 255, 0.06)" }}>
            <span style={{ color: "#8b95a5", fontSize: 10 }}>기간 최저가</span>
            <strong style={{ fontSize: 12, color: "#f4f6fa", fontWeight: 700 }}>
              {formatPriceWithUnit(summaryStats.low, currency)}
            </strong>
          </div>
          <div style={{ display: "grid", gap: 3, padding: "8px 12px" }}>
            <span style={{ color: "#8b95a5", fontSize: 10 }}>평균 거래량</span>
            <strong style={{ fontSize: 12, color: "#f4f6fa", fontWeight: 700 }}>
              {formatVolume(summaryStats.avgVolume)}
            </strong>
          </div>
        </div>
      )}

      {/* 3. 상단 OHLC & 이동평균선 정보 바 */}
      <div
        style={{
          padding: "7px 14px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          backgroundColor: "#171a23",
          fontSize: 11.5,
        }}
      >
        {activePoint && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ color: "#8b95a5" }}>
              일시: <strong style={{ color: "#f4f6fa" }}>{formatDateLabel(activePoint.date)}</strong>
            </span>
            <span>
              시: <strong style={{ color: activeColor }}>{formatPrice(activePoint.open ?? activePoint.close, currency)}</strong>
            </span>
            <span>
              고: <strong style={{ color: activeColor }}>{formatPrice(activePoint.high ?? activePoint.close, currency)}</strong>
            </span>
            <span>
              저: <strong style={{ color: activeColor }}>{formatPrice(activePoint.low ?? activePoint.close, currency)}</strong>
            </span>
            <span>
              종: <strong style={{ color: activeColor }}>{formatPrice(activePoint.close, currency)}</strong>
            </span>
            {showVolume && activePoint.volume !== undefined && (
              <span style={{ color: "#8b95a5" }}>
                거래량: <strong style={{ color: "#5ca2f5" }}>{formatVolume(activePoint.volume)}</strong>
              </span>
            )}
          </div>
        )}

        {showMA && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, flexWrap: "wrap" }}>
            <span style={{ color: "#8b95a5" }}>이평선</span>
            <span style={{ color: MA5_COLOR, fontWeight: 600 }}>
              5 {maData.ma5[activeIndex] ? formatPrice(maData.ma5[activeIndex]!, currency) : "-"}
            </span>
            <span style={{ color: MA20_COLOR, fontWeight: 600 }}>
              20 {maData.ma20[activeIndex] ? formatPrice(maData.ma20[activeIndex]!, currency) : "-"}
            </span>
            <span style={{ color: MA60_COLOR, fontWeight: 600 }}>
              60 {maData.ma60[activeIndex] ? formatPrice(maData.ma60[activeIndex]!, currency) : "-"}
            </span>
            <span style={{ color: MA120_COLOR, fontWeight: 600 }}>
              120 {maData.ma120[activeIndex] ? formatPrice(maData.ma120[activeIndex]!, currency) : "-"}
            </span>
          </div>
        )}
      </div>

      {/* 4. TradingView lightweight-charts Canvas 영역 */}
      <div
        ref={chartHostRef}
        style={{ flex: 1, position: "relative", minHeight: 0, width: "100%", overflow: "hidden" }}
      />

      {/* 5. 하단 범례 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          padding: "8px 14px 10px",
          color: "#8b95a5",
          fontSize: 10.5,
          borderTop: "1px solid rgba(255, 255, 255, 0.08)",
          backgroundColor: "#171a23",
          flexWrap: "wrap",
        }}
      >
        <span style={{ opacity: 0.7 }}>Powered by TradingView Lightweight Charts</span>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <i style={{ display: "inline-block", width: 14, height: 2, background: MA5_COLOR, borderRadius: 1 }} />
            5일 이동평균
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <i style={{ display: "inline-block", width: 14, height: 2, background: MA20_COLOR, borderRadius: 1 }} />
            20일 이동평균
          </span>
          <em style={{ color: activeUp ? UP_COLOR : DOWN_COLOR, fontStyle: "normal", fontWeight: 800 }}>
            현재가 {formatPriceWithUnit(activePoint?.close ?? 0, currency)}
          </em>
        </div>
      </div>
    </div>
  );
}

export default memo(PriceChart);
