"use client";

import { readLastViewedStock } from "./last-stock";
import { Stock } from "./types";

const STOCKS_CACHE_KEY = "nescio.stocks-cache-v4";
let inFlightStocksRequest: Promise<Stock[]> | null = null;

async function fetchStocksList(): Promise<Stock[]> {
  if (typeof window !== "undefined") {
    try {
      const cached = window.sessionStorage.getItem(STOCKS_CACHE_KEY);
      if (cached) return JSON.parse(cached) as Stock[];
    } catch {
      // ignore storage errors
    }
  }

  if (!inFlightStocksRequest) {
    inFlightStocksRequest = fetch("/api/stocks")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        const stocks = data.stocks as Stock[];
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.setItem(STOCKS_CACHE_KEY, JSON.stringify(stocks));
          } catch {
            // ignore quota errors
          }
        }
        return stocks;
      })
      .finally(() => {
        inFlightStocksRequest = null;
      });
  }

  return inFlightStocksRequest;
}

// 목록 API 응답을 세션에 캐시해두고 티커 -> 종목명을 조회한다.
// use-briefing(AI 브리핑)과 use-summary(빠른 시세) 양쪽에서 in-flight 요청까지 공유한다.
export async function resolveStockName(ticker: string): Promise<string | null> {
  const lastViewed = readLastViewedStock();
  if (lastViewed && lastViewed.ticker.toUpperCase() === ticker.toUpperCase() && lastViewed.name !== lastViewed.ticker) {
    return lastViewed.name;
  }
  try {
    const stocks = await fetchStocksList();
    return stocks.find((stock) => stock.ticker.toUpperCase() === ticker.toUpperCase())?.name ?? null;
  } catch {
    return null;
  }
}
