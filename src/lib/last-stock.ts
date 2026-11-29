"use client";

import { useSyncExternalStore } from "react";

export interface LastViewedStock {
  ticker: string;
  name: string;
}

const STORAGE_KEY = "nescio.last-viewed-stock-v1";
const CHANGE_EVENT = "nescio:last-viewed-stock";

let cachedRaw: string | null | undefined;
let cachedValue: LastViewedStock | null = null;

export function readLastViewedStock(): LastViewedStock | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedValue;
    cachedRaw = raw;
    if (!raw) {
      cachedValue = null;
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<LastViewedStock> | null;
    if (typeof parsed?.ticker === "string" && parsed.ticker.trim()) {
      cachedValue = {
        ticker: parsed.ticker.trim(),
        name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : parsed.ticker.trim(),
      };
      return cachedValue;
    }
    cachedValue = null;
    return null;
  } catch {
    cachedValue = null;
    return null;
  }
}

export function saveLastViewedStock(stock: LastViewedStock): void {
  if (typeof window === "undefined") return;
  const ticker = stock.ticker.trim();
  if (!ticker) return;
  const payload: LastViewedStock = {
    ticker,
    name: stock.name.trim() || ticker,
  };
  try {
    const serialized = JSON.stringify(payload);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedValue = payload;
    window.dispatchEvent(new CustomEvent<LastViewedStock>(CHANGE_EVENT, { detail: payload }));
  } catch {
    // ignore storage quota / private mode errors
  }
}

function subscribeLastViewedStock(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleCustom = () => onChange();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cachedRaw = undefined;
      onChange();
    }
  };
  window.addEventListener(CHANGE_EVENT, handleCustom);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handleCustom);
    window.removeEventListener("storage", handleStorage);
  };
}

export function useLastViewedStock(): LastViewedStock | null {
  return useSyncExternalStore(subscribeLastViewedStock, readLastViewedStock, () => null);
}
