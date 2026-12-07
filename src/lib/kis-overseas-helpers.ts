import type { Currency, NewsItem, Price, Valuation } from "./types";

export type KisOverseasNationCode = "US" | "JP" | "HK" | "CN" | "VN";
export type KisOverseasExchangeCode = "NAS" | "NYS" | "AMS" | "TSE" | "HKS" | "SHS" | "SZS" | "HSX" | "HNX";

export type KisOverseasParams = {
  ncod: KisOverseasNationCode;
  excdOrder: KisOverseasExchangeCode[];
  symbOrder: string[];
  currency: Currency;
};

export type KisOverseasPricePoint = {
  date: string;
  close: number;
  open: number;
  high: number;
  low: number;
  volume: number;
};

export type KisOverseasRightItem = {
  annoDate: string | null;
  caTitle: string;
  divLockDate: string | null;
  lockDate: string | null;
  payDate: string | null;
  recordDate: string | null;
};

const US_MARKET_TO_EXCD: Record<"NASDAQ" | "NYSE" | "AMEX", KisOverseasExchangeCode> = {
  NASDAQ: "NAS",
  NYSE: "NYS",
  AMEX: "AMS",
};

function toNum(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const cleaned = v.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function posNum(v: unknown): number | null {
  const n = toNum(v);
  return n !== null && n > 0 ? n : null;
}

/**
 * Nescio 티커를 KIS 해외주식 API의 국가코드(NCOD), 거래소코드(EXCD), 종목코드(SYMB)로 변환한다.
 * KIS 온라인 미지원 권역(유럽·대만·싱가포르/인니/태국/말레이·국내)은 null을 반환한다.
 */
export function resolveKisOverseasParams(
  ticker: string,
  preferredMarket?: string | null,
): KisOverseasParams | null {
  const upper = ticker.trim().toUpperCase();
  if (!upper || /^\d{6}$/.test(upper) || /^\d{4}[A-Z0-9]\d$/.test(upper)) {
    return null;
  }

  if (upper.endsWith(".T")) {
    return { ncod: "JP", excdOrder: ["TSE"], symbOrder: [upper.slice(0, -2)], currency: "JPY" };
  }
  if (upper.endsWith(".HK")) {
    const rawCode = upper.slice(0, -3);
    const padded = /^\d+$/.test(rawCode) ? rawCode.padStart(5, "0") : rawCode;
    const symbOrder = padded !== rawCode ? [padded, rawCode] : [rawCode];
    return { ncod: "HK", excdOrder: ["HKS"], symbOrder, currency: "HKD" };
  }
  if (upper.endsWith(".SS")) {
    return { ncod: "CN", excdOrder: ["SHS"], symbOrder: [upper.slice(0, -3)], currency: "CNY" };
  }
  if (upper.endsWith(".SZ")) {
    return { ncod: "CN", excdOrder: ["SZS"], symbOrder: [upper.slice(0, -3)], currency: "CNY" };
  }
  if (upper.endsWith(".VN")) {
    return { ncod: "VN", excdOrder: ["HSX", "HNX"], symbOrder: [upper.slice(0, -3)], currency: "VND" };
  }

  // 영국(.L) 등은 1~5자+점+1자 패턴이 미국 클래스주(BRK.B)와 형태가 같으므로 미국 분기 전에 명시 제외
  if (/\.(?:L|DE|PA|AS|SW|TW|TWO|SI|JK|BK|KL)$/.test(upper)) {
    return null;
  }

  if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(upper)) {
    const symb = upper.replace(".", "/");
    const pref =
      preferredMarket === "NASDAQ" || preferredMarket === "NYSE" || preferredMarket === "AMEX"
        ? US_MARKET_TO_EXCD[preferredMarket]
        : null;
    const excdOrder: KisOverseasExchangeCode[] = pref
      ? [pref, ...(["NAS", "NYS", "AMS"] as const).filter((ex) => ex !== pref)]
      : ["NAS", "NYS", "AMS"];
    return { ncod: "US", excdOrder, symbOrder: [symb], currency: "USD" };
  }

  return null;
}

export function mapKisPriceDetailToPrice(
  out: Record<string, unknown> | null | undefined,
  currency: Currency,
): Price | null {
  if (!out) return null;
  const close = posNum(out.last);
  if (close === null) return null;

  const base = posNum(out.base);
  const rawRate = toNum(out.rate);
  const changeRate =
    rawRate !== null
      ? rawRate
      : base !== null
        ? Math.round(((close - base) / base) * 10000) / 100
        : null;
  const marketCap = posNum(out.tomv);

  return { close, changeRate, marketCap, currency, source: "KIS" };
}

export function mapKisPriceDetailToValuation(out: Record<string, unknown> | null | undefined): Valuation | null {
  if (!out) return null;
  const per = posNum(out.perx);
  const pbr = posNum(out.pbrx);
  const eps = toNum(out.epsx);
  const bps = posNum(out.bpsx);
  const marketCap = posNum(out.tomv);
  if (per === null && pbr === null && eps === null && bps === null && marketCap === null) {
    return null;
  }
  return { per, pbr, eps, bps, marketCap, dividendYield: null };
}

export function mapKisDailyPriceRows(
  rows: Array<Record<string, unknown>>,
  cutoffYmd?: string,
): KisOverseasPricePoint[] {
  const byDate = new Map<string, KisOverseasPricePoint>();
  for (const row of rows) {
    const ymd = typeof row.xymd === "string" ? row.xymd.replace(/\D/g, "").slice(0, 8) : "";
    if (!/^\d{8}$/.test(ymd)) continue;
    if (cutoffYmd && ymd < cutoffYmd) continue;

    const close = posNum(row.clos);
    if (close === null) continue;
    const open = posNum(row.open) ?? close;
    const high = posNum(row.high) ?? close;
    const low = posNum(row.low) ?? close;
    const volRaw = toNum(row.tvol);
    const volume = volRaw !== null && volRaw >= 0 ? volRaw : 0;

    byDate.set(ymd, { date: ymd, close, open, high, low, volume });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function formatKisDateTime(dt: unknown, tm: unknown): string {
  const d = typeof dt === "string" ? dt.replace(/\D/g, "") : "";
  const t = typeof tm === "string" ? tm.replace(/\D/g, "").padEnd(6, "0") : "000000";
  if (d.length === 8) {
    const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}+09:00`;
    const parsed = Date.parse(iso);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

export function mapKisNewsRows(
  newsTitleRows: Array<Record<string, unknown>>,
  brkNewsRows: Array<Record<string, unknown>>,
  limit = 10,
): NewsItem[] {
  const items: NewsItem[] = [];
  const seen = new Set<string>();

  for (const row of newsTitleRows) {
    const title = typeof row.title === "string" ? row.title.trim() : "";
    if (!title || seen.has(title)) continue;
    seen.add(title);
    const src = typeof row.source === "string" && row.source.trim() ? row.source.trim() : "KIS 해외뉴스";
    items.push({
      title,
      description: typeof row.symb_name === "string" && row.symb_name.trim() ? `${row.symb_name.trim()} 관련 해외뉴스` : "",
      link: "https://securities.koreainvestment.com",
      pubDate: formatKisDateTime(row.data_dt, row.data_tm),
      source: `KIS · ${src}`,
      language: "ko",
    });
    if (items.length >= limit) return items;
  }

  for (const row of brkNewsRows) {
    const title = typeof row.hts_pbnt_titl_cntt === "string" ? row.hts_pbnt_titl_cntt.trim() : "";
    if (!title || seen.has(title)) continue;
    seen.add(title);
    const src = typeof row.dorg === "string" && row.dorg.trim() ? row.dorg.trim() : "KIS 해외속보";
    items.push({
      title,
      description: typeof row.kor_isnm1 === "string" && row.kor_isnm1.trim() ? `${row.kor_isnm1.trim()} 관련 해외속보` : "",
      link: "https://securities.koreainvestment.com",
      pubDate: formatKisDateTime(row.data_dt, row.data_tm),
      source: `KIS · ${src}`,
      language: "ko",
    });
    if (items.length >= limit) break;
  }

  return items;
}

function formatKisYmdToIso(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 8) return null;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

export function mapKisRightsRows(rows: Array<Record<string, unknown>>): KisOverseasRightItem[] {
  const result: KisOverseasRightItem[] = [];
  for (const row of rows) {
    const caTitle = typeof row.ca_title === "string" ? row.ca_title.trim() : "";
    if (!caTitle) continue;
    result.push({
      annoDate: formatKisYmdToIso(row.anno_dt),
      caTitle,
      divLockDate: formatKisYmdToIso(row.div_lock_dt),
      lockDate: formatKisYmdToIso(row.lock_dt),
      payDate: formatKisYmdToIso(row.pay_dt),
      recordDate: formatKisYmdToIso(row.record_dt),
    });
  }
  return result;
}
