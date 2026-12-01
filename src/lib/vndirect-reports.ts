import type { AnalystReport } from "./consensus-types";

export interface VndirectRawRecommendation {
  code?: unknown;
  firm?: unknown;
  type?: unknown;
  reportDate?: unknown;
  source?: unknown;
  analyst?: unknown;
  reportPrice?: unknown;
  targetPrice?: unknown;
  avgTargetPrice?: unknown;
}

const VNDIRECT_REC_ENDPOINT = "https://api-finfo.vndirect.com.vn/v4/recommendations";
const VNDIRECT_TIMEOUT_MS = 5_000;
const VNDIRECT_CACHE_TTL_MS = 30 * 60 * 1000; // 30분

const reportCache = new Map<string, { reports: AnalystReport[]; expiresAt: number }>();

/**
 * 베트남 상장 티커(VIC.VN, FPT.VN, VCB.VN 등)에서 VNDIRECT 조회용 심볼 코드를 추출한다.
 */
export function extractVndirectStockCode(ticker: string): string | null {
  const match = ticker.trim().toUpperCase().match(/^([A-Z0-9]{3,5})\.VN$/);
  return match ? match[1] : null;
}

/**
 * 베트남 증권사 투자의견 영문 코드를 한국어 표준 레이블로 변환한다.
 */
export function normalizeVndirectRating(rating: string | null | undefined): string {
  const raw = (rating ?? "").trim().toUpperCase();
  if (!raw) return "의견 미표기";
  if (raw.includes("STRONG") && raw.includes("BUY")) return "강력 매수";
  if (raw === "BUY" || raw === "ADD" || raw === "OUTPERFORM" || raw === "OVERWEIGHT") return "매수";
  if (raw === "HOLD" || raw === "NEUTRAL" || raw === "MARKET PERFORM") return "중립";
  if (raw === "SELL" || raw === "REDUCE" || raw === "UNDERPERFORM" || raw === "UNDERWEIGHT") return "매도";
  return raw;
}

/**
 * VNDIRECT API는 주가·목표가를 베트남 증시 관행인 천 동(1,000 VND) 단위(예: 117.0 -> 117,000 VND)로 반환한다.
 */
export function normalizeVndirectPriceToVnd(value: unknown): number | null {
  const num = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : Number.NaN;
  if (!Number.isFinite(num) || num <= 0) return null;
  return num < 10_000 ? Math.round(num * 1_000) : Math.round(num);
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const VN_BROKER_KO_MAP: Record<string, string> = {
  VND: "VNDIRECT증권",
  VCS: "Vietcap증권(VCS)",
  SSI: "SSI증권",
  HSC: "HSC증권",
  VCBS: "VCBS증권",
  MBS: "MB증권(MBS)",
  BVSC: "바오비엣증권(BVSC)",
  "MAYBANK IBG": "메이뱅크증권(Maybank IBG)",
};

export function normalizeVndirectBrokerName(rawFirm: string): string {
  const trimmed = rawFirm.trim();
  if (!trimmed) return "베트남 현지 증권사";
  return VN_BROKER_KO_MAP[trimmed.toUpperCase()] ?? trimmed;
}

/**
 * VNDIRECT 개별 리서치 투자의견 행을 Nescio 표준 AnalystReport로 변환한다.
 */
export function mapVndirectReportRow(row: VndirectRawRecommendation, fallbackCode = ""): AnalystReport | null {
  const code = cleanString(row.code).toUpperCase() || fallbackCode.toUpperCase();
  const brokerName = normalizeVndirectBrokerName(cleanString(row.firm));
  const opinion = normalizeVndirectRating(cleanString(row.type));
  const reportDateRaw = cleanString(row.reportDate);
  const writeDate = /^\d{4}-\d{2}-\d{2}/.test(reportDateRaw) ? reportDateRaw.slice(0, 10) : "";

  const targetPrice = normalizeVndirectPriceToVnd(row.targetPrice);
  const reportPrice = normalizeVndirectPriceToVnd(row.reportPrice);
  if (!writeDate && targetPrice === null && opinion === "의견 미표기") return null;

  const title =
    targetPrice !== null
      ? `${brokerName} 투자의견 ${opinion} · 목표가 ${targetPrice.toLocaleString("ko-KR")} VND`
      : `${brokerName} 투자의견 ${opinion}`;

  const contentParts: string[] = [];
  if (reportPrice !== null) {
    contentParts.push(`발간 당시 주가 ${reportPrice.toLocaleString("ko-KR")} VND`);
  }
  const analyst = cleanString(row.analyst);
  if (analyst) {
    contentParts.push(`애널리스트: ${analyst}`);
  }
  const sourceRaw = cleanString(row.source).toUpperCase();
  if (sourceRaw) {
    const sourceLabel =
      sourceRaw === "BLOOMBERG" ? "블룸버그 집계" : sourceRaw === "VNDIRECT" ? "VNDIRECT 리서치" : sourceRaw;
    contentParts.push(`출처: ${sourceLabel}`);
  }

  return {
    nid: `vnd-${code}-${writeDate}-${brokerName}-${targetPrice ?? "na"}`,
    title,
    content: contentParts.join(" · "),
    brokerName,
    targetPrice,
    prevTargetPrice: null,
    opinion,
    writeDate,
    attachUrl: code ? `https://dstock.vndirect.com.vn/tong-quan/${encodeURIComponent(code)}` : null,
  };
}

/**
 * 베트남 상장 종목(.VN)의 현지 증권사 리포트(목표가·투자의견·애널리스트)를 VNDIRECT 공개 API에서 조회한다.
 * 장애/타임아웃 시 빈 배열을 반환하여 상위 API에 영향을 주지 않는다.
 */
export async function fetchVndirectReports(ticker: string, limit = 5): Promise<AnalystReport[]> {
  const code = extractVndirectStockCode(ticker);
  if (!code) return [];

  const safeLimit = Math.max(1, Math.min(limit, 10));
  const cacheKey = `${code}:${safeLimit}`;
  const now = Date.now();
  const cached = reportCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.reports;
  }

  const url = `${VNDIRECT_REC_ENDPOINT}?q=code:${encodeURIComponent(code)}&size=${safeLimit}&sort=reportDate:desc`;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; NescioBot/1.0)",
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(VNDIRECT_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[VndirectReports] HTTP ${res.status} for ${ticker}`);
      return [];
    }

    const json = (await res.json()) as { data?: VndirectRawRecommendation[] };
    const rows = Array.isArray(json?.data) ? json.data : [];
    const reports = rows
      .map((row) => mapVndirectReportRow(row, code))
      .filter((item): item is AnalystReport => item !== null)
      .slice(0, safeLimit);

    reportCache.set(cacheKey, { reports, expiresAt: now + VNDIRECT_CACHE_TTL_MS });
    return reports;
  } catch (error) {
    console.warn(`[VndirectReports] 조회 실패(${ticker}):`, error);
    return [];
  }
}
