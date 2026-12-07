import type { Currency, Market } from "./types";

const CURRENCY_LABELS: Record<Currency, string> = {
  KRW: "원",
  USD: "USD",
  JPY: "엔",
  CNY: "위안",
  HKD: "HKD",
  TWD: "TWD",
  SGD: "SGD",
  VND: "VND",
  IDR: "IDR",
  THB: "THB",
  MYR: "MYR",
  EUR: "EUR",
  GBP: "GBP",
  CHF: "CHF",
};

const OVERSEAS_TICKER_SUFFIXES = [
  ".TWO",
  ".TW",
  ".SS",
  ".SZ",
  ".HK",
  ".T",
  ".SI",
  ".VN",
  ".JK",
  ".BK",
  ".KL",
  ".L",
  ".DE",
  ".PA",
  ".AS",
  ".SW",
] as const;

export function isDomesticTicker(ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  return /^\d{6}$/.test(upper) || /^\d{4}[A-Z0-9]\d$/.test(upper);
}

export function isUsStockTicker(ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  if (!upper) return false;
  if (OVERSEAS_TICKER_SUFFIXES.some((suffix) => upper.endsWith(suffix))) return false;
  return /^[A-Z]{1,5}(\.[A-Z])?$/.test(upper);
}

export function isOverseasStockTicker(ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  if (!upper) return false;
  if (OVERSEAS_TICKER_SUFFIXES.some((suffix) => upper.endsWith(suffix))) return true;
  return isUsStockTicker(upper);
}

export function inferMarketFromTicker(ticker: string): Market | null {
  const upper = ticker.trim().toUpperCase();
  if (upper.endsWith(".T")) return "TSE";
  if (upper.endsWith(".SS")) return "SSE";
  if (upper.endsWith(".SZ")) return "SZSE";
  if (upper.endsWith(".HK")) return "HKEX";
  if (upper.endsWith(".TW") || upper.endsWith(".TWO")) return "TWSE";
  if (upper.endsWith(".SI")) return "SGX";
  if (upper.endsWith(".VN")) return "HOSE";
  if (upper.endsWith(".JK")) return "IDX";
  if (upper.endsWith(".BK")) return "SET";
  if (upper.endsWith(".KL")) return "BURSA";
  if (upper.endsWith(".L")) return "LSE";
  if (upper.endsWith(".DE")) return "XETRA";
  if (upper.endsWith(".PA")) return "PAR";
  if (upper.endsWith(".AS")) return "AMS";
  if (upper.endsWith(".SW")) return "SIX";
  if (isUsStockTicker(upper)) return "NASDAQ";
  return null;
}

export type CountryCode = "ALL" | "KR" | "US" | "EU" | "JP" | "CN" | "HK" | "TW" | "SG" | "VN" | "ID" | "TH" | "MY";

export const COUNTRY_FILTERS: ReadonlyArray<{ code: CountryCode; label: string }> = [
  { code: "ALL", label: "전체" },
  { code: "KR", label: "🇰🇷 한국" },
  { code: "US", label: "🇺🇸 미국" },
  { code: "EU", label: "🇪🇺 유럽" },
  { code: "JP", label: "🇯🇵 일본" },
  { code: "CN", label: "🇨🇳 중국" },
  { code: "HK", label: "🇭🇰 홍콩" },
  { code: "TW", label: "🇹🇼 대만" },
  { code: "SG", label: "🇸🇬 싱가포르" },
  { code: "VN", label: "🇻🇳 베트남" },
  { code: "ID", label: "🇮🇩 인도네시아" },
  { code: "TH", label: "🇹🇭 태국" },
  { code: "MY", label: "🇲🇾 말레이시아" },
];

export function getStockCountry(market?: Market, ticker?: string): Exclude<CountryCode, "ALL"> {
  const upper = ticker?.trim().toUpperCase() ?? "";
  if (market === "NASDAQ" || market === "NYSE" || market === "AMEX" || isUsStockTicker(upper)) return "US";
  if (
    market === "LSE" ||
    market === "XETRA" ||
    market === "PAR" ||
    market === "AMS" ||
    market === "SIX" ||
    upper.endsWith(".L") ||
    upper.endsWith(".DE") ||
    upper.endsWith(".PA") ||
    upper.endsWith(".AS") ||
    upper.endsWith(".SW")
  ) {
    return "EU";
  }
  if (market === "TSE" || upper.endsWith(".T")) return "JP";
  if (market === "SSE" || market === "SZSE" || upper.endsWith(".SS") || upper.endsWith(".SZ")) return "CN";
  if (market === "HKEX" || upper.endsWith(".HK")) return "HK";
  if (market === "TWSE" || upper.endsWith(".TW") || upper.endsWith(".TWO")) return "TW";
  if (market === "SGX" || upper.endsWith(".SI")) return "SG";
  if (market === "HOSE" || upper.endsWith(".VN")) return "VN";
  if (market === "IDX" || upper.endsWith(".JK")) return "ID";
  if (market === "SET" || upper.endsWith(".BK")) return "TH";
  if (market === "BURSA" || upper.endsWith(".KL")) return "MY";
  return "KR";
}

export function getMarketBadgeLabel(market?: Market, ticker?: string): string {
  const upper = ticker?.toUpperCase() ?? "";
  if (market === "NASDAQ") return "🇺🇸 나스닥";
  if (market === "NYSE") return "🇺🇸 뉴욕";
  if (market === "AMEX") return "🇺🇸 아멕스";
  if (isUsStockTicker(upper)) return "🇺🇸 미국";
  if (market === "TSE" || upper.endsWith(".T")) return "🇯🇵 도쿄";
  if (market === "SSE" || upper.endsWith(".SS")) return "🇨🇳 상해";
  if (market === "SZSE" || upper.endsWith(".SZ")) return "🇨🇳 심천";
  if (market === "HKEX" || upper.endsWith(".HK")) return "🇭🇰 홍콩";
  if (market === "TWSE" || upper.endsWith(".TW") || upper.endsWith(".TWO")) return "🇹🇼 대만";
  if (market === "SGX" || upper.endsWith(".SI")) return "🇸🇬 싱가포르";
  if (market === "HOSE" || upper.endsWith(".VN")) return "🇻🇳 베트남";
  if (market === "IDX" || upper.endsWith(".JK")) return "🇮🇩 인도네시아";
  if (market === "SET" || upper.endsWith(".BK")) return "🇹🇭 태국";
  if (market === "BURSA" || upper.endsWith(".KL")) return "🇲🇾 말레이시아";
  if (market === "LSE" || upper.endsWith(".L")) return "🇬🇧 런던";
  if (market === "XETRA" || upper.endsWith(".DE")) return "🇩🇪 프랑크푸르트";
  if (market === "PAR" || upper.endsWith(".PA")) return "🇫🇷 파리";
  if (market === "AMS" || upper.endsWith(".AS")) return "🇳🇱 암스테르담";
  if (market === "SIX" || upper.endsWith(".SW")) return "🇨🇭 스위스";
  return "국내 주식";
}

export function formatCurrencyLabel(currency?: Currency): string {
  return CURRENCY_LABELS[currency ?? "KRW"] ?? "원";
}

export function formatPriceWithUnit(value: number | null, currency?: Currency): string {
  if (value === null || Number.isNaN(value)) return "—";
  const formatted = formatPrice(value, currency);
  const unit = formatCurrencyLabel(currency);
  const needsSpace = Boolean(currency && currency !== "KRW" && currency !== "JPY" && currency !== "CNY");
  return `${formatted}${needsSpace ? " " : ""}${unit}`;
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
