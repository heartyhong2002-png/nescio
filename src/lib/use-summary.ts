"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { inferMarketFromTicker } from "./format";
import { resolveStockName } from "./stock-name";
import { Price, Stock } from "./types";

export type StockSummary = { stock: Stock; price: Price };

const SUMMARY_TTL_MS = 2 * 60 * 1000;
const snapshotCache = new Map<string, { data: StockSummary; fetchedAt: number } | null>();
const listeners = new Map<string, Set<() => void>>();

function sessionKey(ticker: string) {
  return `nescio.summary.v1.${ticker.toUpperCase()}`;
}

function readSession(ticker: string): { data: StockSummary; fetchedAt: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(sessionKey(ticker));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data?: StockSummary; fetchedAt?: number } | null;
    if (!parsed?.data?.price || typeof parsed.fetchedAt !== "number") return null;
    return { data: parsed.data, fetchedAt: parsed.fetchedAt };
  } catch {
    return null;
  }
}

function primeSnapshot(ticker: string): StockSummary | null {
  const key = ticker.toUpperCase();
  if (!snapshotCache.has(key)) {
    snapshotCache.set(key, readSession(key));
  }
  return snapshotCache.get(key)?.data ?? null;
}

function writeSnapshot(ticker: string, data: StockSummary) {
  const key = ticker.toUpperCase();
  const entry = { data, fetchedAt: Date.now() };
  snapshotCache.set(key, entry);
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(sessionKey(key), JSON.stringify(entry));
    } catch {
      // ignore storage quota errors
    }
  }
  listeners.get(key)?.forEach((listener) => listener());
}

function subscribe(ticker: string, callback: () => void) {
  const key = ticker.toUpperCase();
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(callback);
  return () => {
    set!.delete(callback);
  };
}

/**
 * 종목 상세 페이지의 헤더/차트/재무지표에 필요한 최소 데이터(이름 + 시세)만 빠르게 가져온다.
 * 세션 캐시가 있으면 즉시 표시하고 백그라운드에서 최신 시세를 갱신한다.
 */
export function useStockSummary(ticker: string, initialName?: string) {
  const cached = useSyncExternalStore(
    (callback) => subscribe(ticker, callback),
    () => primeSnapshot(ticker),
    () => null,
  );
  const [fetchState, setFetchState] = useState<{ ticker: string; loading: boolean; error: string }>({
    ticker: "",
    loading: true,
    error: "",
  });

  useEffect(() => {
    let cancelled = false;
    const key = ticker.toUpperCase();
    const existing = snapshotCache.get(key);
    const isFresh = existing ? Date.now() - existing.fetchedAt < SUMMARY_TTL_MS : false;

    if (isFresh) {
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      if (!existing) {
        setFetchState({ ticker, loading: true, error: "" });
      }
      const name = initialName ?? existing?.data.stock.name ?? (await resolveStockName(ticker));
      if (cancelled) return;
      if (!name) {
        if (!existing) {
          setFetchState({ ticker, loading: false, error: "종목 정보를 찾을 수 없습니다." });
        }
        return;
      }

      try {
        const response = await fetch(
          `/api/price-summary?ticker=${encodeURIComponent(ticker)}&name=${encodeURIComponent(name)}`,
        );
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) throw new Error(data.error || "가격 정보를 불러오지 못했습니다.");
        const market = inferMarketFromTicker(ticker) ?? "KOSPI";
        writeSnapshot(ticker, { stock: { name, ticker, market }, price: data.price });
        setFetchState({ ticker, loading: false, error: "" });
      } catch (requestError) {
        if (cancelled) return;
        if (!existing) {
          setFetchState({
            ticker,
            loading: false,
            error: requestError instanceof Error ? requestError.message : "가격 정보를 불러오지 못했습니다.",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ticker, initialName]);

  const loading = cached ? false : fetchState.ticker === ticker ? fetchState.loading : true;
  const error = cached ? "" : fetchState.ticker === ticker ? fetchState.error : "";

  return { summary: cached, loading, error };
}
