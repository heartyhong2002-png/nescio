import type { Currency, Market } from "./types";

const CURRENCY_LABELS: Record<Currency, string> = {
  KRW: "원",
  JPY: "엔",
  CNY: "위안",
  HKD: "HKD",
  TWD: "TWD",
};

const OVERSEAS_TICKER_SUFFIXES = [".TWO", ".TW", ".SS", ".SZ", ".HK", ".T"] as const;

export function isOverseasStockTicker(ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  if (!upper || !upper.includes(".")) return false;
  return OVERSEAS_TICKER_SUFFIXES.some((suffix) => upper.endsWith(suffix));
}

export function inferMarketFromTicker(ticker: string): Market | null {
  const upper = ticker.trim().toUpperCase();
  if (upper.endsWith(".T")) return "TSE";
  if (upper.endsWith(".SS")) return "SSE";
  if (upper.endsWith(".SZ")) return "SZSE";
  if (upper.endsWith(".HK")) return "HKEX";
  if (upper.endsWith(".TW") || upper.endsWith(".TWO")) return "TWSE";
  return null;
}

export type CountryCode = "ALL" | "KR" | "JP" | "CN" | "HK" | "TW";

export const COUNTRY_FILTERS: ReadonlyArray<{ code: CountryCode; label: string }> = [
  { code: "ALL", label: "전체" },
  { code: "KR", label: "🇰🇷 한국" },
  { code: "JP", label: "🇯🇵 일본" },
  { code: "CN", label: "🇨🇳 중국" },
  { code: "HK", label: "🇭🇰 홍콩" },
  { code: "TW", label: "🇹🇼 대만" },
];

export function getStockCountry(market?: Market, ticker?: string): Exclude<CountryCode, "ALL"> {
  const upper = ticker?.trim().toUpperCase() ?? "";
  if (market === "TSE" || upper.endsWith(".T")) return "JP";
  if (market === "SSE" || market === "SZSE" || upper.endsWith(".SS") || upper.endsWith(".SZ")) return "CN";
  if (market === "HKEX" || upper.endsWith(".HK")) return "HK";
  if (market === "TWSE" || upper.endsWith(".TW") || upper.endsWith(".TWO")) return "TW";
  return "KR";
}

export function getMarketBadgeLabel(market?: Market, ticker?: string): string {
  if (market === "TSE" || ticker?.toUpperCase().endsWith(".T")) return "🇯🇵 도쿄";
  if (market === "SSE" || ticker?.toUpperCase().endsWith(".SS")) return "🇨🇳 상해";
  if (market === "SZSE" || ticker?.toUpperCase().endsWith(".SZ")) return "🇨🇳 심천";
  if (market === "HKEX" || ticker?.toUpperCase().endsWith(".HK")) return "🇭🇰 홍콩";
  if (market === "TWSE" || ticker?.toUpperCase().endsWith(".TW") || ticker?.toUpperCase().endsWith(".TWO")) return "🇹🇼 대만";
  return "국내 주식";
}

export function formatCurrencyLabel(currency?: Currency): string {
  return CURRENCY_LABELS[currency ?? "KRW"] ?? "원";
}

export function formatPriceWithUnit(value: number | null, currency?: Currency): string {
  if (value === null || Number.isNaN(value)) return "—";
  const formatted = formatPrice(value, currency);
  const unit = formatCurrencyLabel(currency);
  const spacer = currency === "HKD" || currency === "TWD" ? " " : "";
  return `${formatted}${spacer}${unit}`;
}

export function formatPrice(value: number | null, currency?: Currency) {
  if (value === null || Number.isNaN(value)) return "—";
  if (!currency || currency === "KRW") {
    return value.toLocaleString("ko-KR");
  }
  return value.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
}

export function changeDirection(rate: number | null): "up" | "down" | "flat" {
  if (rate === null || Number.isNaN(rate) || rate === 0) return "flat";
  return rate > 0 ? "up" : "down";
}

export function changeArrow(rate: number | null) {
  const direction = changeDirection(rate);
  return direction === "up" ? "▲" : direction === "down" ? "▼" : "—";
}

export function changeEmoji(rate: number | null) {
  if (rate === null) return "";
  if (rate >= 3) return " 🚀";
  if (rate <= -3) return " 😱";
  return "";
}

export function formatChangeRate(rate: number | null) {
  if (rate === null || Number.isNaN(rate)) return "데이터 없음";
  return `${changeArrow(rate)} ${Math.abs(rate).toFixed(2)}%${changeEmoji(rate)}`;
}

export function formatMultiple(value: number | null) {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value.toFixed(2)}배`;
}

export function formatPercent(value: number | null) {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value.toFixed(2)}%`;
}

export function formatMarketCap(value: number | null, currency?: Currency) {
  if (value === null || Number.isNaN(value)) return "—";
  const jo = Math.floor(value / 1e12);
  const eok = Math.round((value % 1e12) / 1e8);
  if (!currency || currency === "KRW") {
    if (jo > 0) return eok > 0 ? `${jo}조 ${eok}억` : `${jo}조`;
    if (eok > 0) return `${eok}억`;
    return `${value.toLocaleString("ko-KR")}원`;
  }
  const unit = formatCurrencyLabel(currency);
  if (jo > 0) {
    return eok > 0 ? `${jo.toLocaleString("ko-KR")}조 ${eok.toLocaleString("ko-KR")}억 ${unit}` : `${jo.toLocaleString("ko-KR")}조 ${unit}`;
  }
  if (eok > 0) return `${eok.toLocaleString("ko-KR")}억 ${unit}`;
  return `${value.toLocaleString("ko-KR", { maximumFractionDigits: 2 })} ${unit}`;
}

export function formatSharesCompact(shares: number | null) {
  if (shares === null || Number.isNaN(shares)) return "—";
  if (shares >= 100_000_000) return `${(shares / 100_000_000).toFixed(1).replace(/\.0$/, "")}억주`;
  if (shares >= 10_000) return `${(shares / 10_000).toFixed(1).replace(/\.0$/, "")}만주`;
  return `${shares.toLocaleString("ko-KR")}주`;
}

export function formatAmountCompact(amount: number | null) {
  if (amount === null || Number.isNaN(amount)) return "—";
  const jo = Math.floor(amount / 1e12);
  const eok = Math.round((amount % 1e12) / 1e8);
  if (jo > 0) return eok > 0 ? `${jo}조 ${eok}억원` : `${jo}조원`;
  if (eok > 0) return `${eok}억원`;
  return `${amount.toLocaleString("ko-KR")}원`;
}
