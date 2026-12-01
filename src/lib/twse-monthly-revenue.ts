import type { TwseMonthlyRevenue } from "./consensus-types";

const TWSE_MONTHLY_REVENUE_ENDPOINT = "https://openapi.twse.com.tw/v1/opendata/t187ap05_L";
const TWSE_TIMEOUT_MS = 5_000;
const TWSE_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간 (월간 공시 데이터)

let cachedMap: Map<string, TwseMonthlyRevenue> | null = null;
let cacheExpiresAt = 0;
let inFlightLoad: Promise<Map<string, TwseMonthlyRevenue>> | null = null;
const translatedNoteCache = new Map<string, { note: string; expiresAt: number }>();

/**
 * 대만 거래소 상장 티커(2330.TW 등)에서 4~6자리 종목코드를 추출한다.
 * .TWO(TPEx 장외시장)나 기타 시장은 null을 반환한다.
 */
export function extractTwseStockCode(ticker: string): string | null {
  const match = ticker.trim().toUpperCase().match(/^(\d{4,6})\.TW$/);
  return match ? match[1] : null;
}

/**
 * 대만 중화민국 연도(ROC) 형식의 연월("11510" -> "2026-10")을 서기 YYYY-MM으로 변환한다.
 */
export function parseRocYearMonth(roc: unknown): string | null {
  if (typeof roc !== "string" && typeof roc !== "number") return null;
  const raw = String(roc).trim();
  const match = raw.match(/^(\d{2,3})(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]) + 1911;
  const month = Number(match[2]);
  if (!Number.isFinite(year) || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, "0")}`;
}

/**
 * 대만 중화민국 연도(ROC) 형식의 일자("1151117" -> "2026-11-17")를 서기 YYYY-MM-DD로 변환한다.
 */
export function parseRocDate(roc: unknown): string | null {
  if (typeof roc !== "string" && typeof roc !== "number") return null;
  const raw = String(roc).trim();
  const match = raw.match(/^(\d{2,3})(\d{2})(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]) + 1911;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "");
    if (!cleaned || cleaned === "-" || cleaned === "N/A") return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function round1(value: number | null): number | null {
  return value === null ? null : Math.round(value * 10) / 10;
}

function cleanNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "-" || trimmed === "無" || trimmed === "不適用") return null;
  return trimmed;
}

/**
 * TWSE t187ap05_L JSON 행 1건을 TwseMonthlyRevenue로 매핑한다.
 */
export function mapTwseMonthlyRevenueRow(row: Record<string, unknown>): TwseMonthlyRevenue | null {
  const companyCode = typeof row["公司代號"] === "string" ? row["公司代號"].trim() : "";
  const yearMonth = parseRocYearMonth(row["資料年月"]);
  const revenueThousandTwd = parseFiniteNumber(row["營業收入-當月營收"]);
  if (!companyCode || !yearMonth || revenueThousandTwd === null || revenueThousandTwd < 0) {
    return null;
  }

  const companyName = typeof row["公司名稱"] === "string" ? row["公司名稱"].trim() : companyCode;
  const industry = typeof row["產業別"] === "string" && row["產業別"].trim() ? row["產業別"].trim() : null;

  return {
    yearMonth,
    reportDate: parseRocDate(row["出表日期"]),
    companyCode,
    companyName,
    industry,
    revenueThousandTwd,
    momPercent: round1(parseFiniteNumber(row["營業收入-上月比較增減(%)"])),
    yoyPercent: round1(parseFiniteNumber(row["營業收入-去年同月增減(%)"])),
    cumulativeRevenueThousandTwd: parseFiniteNumber(row["累計營業收入-當月累計營收"]),
    cumulativeYoyPercent: round1(parseFiniteNumber(row["累計營業收入-前期比較增減(%)"])),
    note: cleanNote(row["備註"]),
  };
}

/**
 * 천 TWD 단위 매출액을 한국어 읽기 쉬운 단위(억 TWD / 만 TWD)로 포맷한다.
 * 예: 586,890,319 천 TWD (= 5,868.903억 TWD) -> "5,868.9억 TWD"
 */
export function formatTwdRevenueKorean(thousandTwd: number): string {
  const twd = thousandTwd * 1_000;
  if (twd >= 100_000_000) {
    const eok = twd / 100_000_000;
    return `${eok.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}억 TWD`;
  }
  if (twd >= 10_000) {
    const man = twd / 10_000;
    return `${Math.round(man).toLocaleString("ko-KR")}만 TWD`;
  }
  return `${Math.round(twd).toLocaleString("ko-KR")} TWD`;
}

async function loadTwseMonthlyRevenueMap(): Promise<Map<string, TwseMonthlyRevenue>> {
  const now = Date.now();
  if (cachedMap && cacheExpiresAt > now) {
    return cachedMap;
  }
  if (inFlightLoad) {
    return inFlightLoad;
  }

  inFlightLoad = (async () => {
    try {
      const res = await fetch(TWSE_MONTHLY_REVENUE_ENDPOINT, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; NescioBot/1.0)",
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(TWSE_TIMEOUT_MS),
      });
      if (!res.ok) {
        console.warn(`[TWSE MonthlyRevenue] HTTP ${res.status}`);
        return cachedMap ?? new Map<string, TwseMonthlyRevenue>();
      }

      const rows = (await res.json()) as unknown;
      if (!Array.isArray(rows)) {
        return cachedMap ?? new Map<string, TwseMonthlyRevenue>();
      }

      const nextMap = new Map<string, TwseMonthlyRevenue>();
      for (const item of rows) {
        if (!item || typeof item !== "object") continue;
        const parsed = mapTwseMonthlyRevenueRow(item as Record<string, unknown>);
        if (parsed) {
          nextMap.set(parsed.companyCode, parsed);
        }
      }

      if (nextMap.size > 0) {
        cachedMap = nextMap;
        cacheExpiresAt = Date.now() + TWSE_CACHE_TTL_MS;
      }
      return nextMap;
    } catch (error) {
      console.warn("[TWSE MonthlyRevenue] 조회 실패:", error);
      return cachedMap ?? new Map<string, TwseMonthlyRevenue>();
    } finally {
      inFlightLoad = null;
    }
  })();

  return inFlightLoad;
}

async function translateTwseNote(rev: TwseMonthlyRevenue): Promise<string | null> {
  if (!rev.note) return null;
  const cacheKey = `${rev.companyCode}:${rev.yearMonth}:${rev.note}`;
  const now = Date.now();
  const hit = translatedNoteCache.get(cacheKey);
  if (hit && hit.expiresAt > now) return hit.note;

  try {
    const { translateOverseasNewsTitles } = await import("./news-translator");
    const translated = await translateOverseasNewsTitles(
      [
        {
          title: rev.note,
          description: "",
          link: "",
          pubDate: rev.reportDate ?? rev.yearMonth,
          source: "TWSE",
        },
      ],
      { maxItems: 1 },
    );
    const koNote = translated[0]?.translatedTitle?.trim();
    if (koNote && koNote !== rev.note) {
      translatedNoteCache.set(cacheKey, { note: koNote, expiresAt: now + TWSE_CACHE_TTL_MS });
      return koNote;
    }
  } catch {
    // 번역 실패 시 원문 유지
  }
  return rev.note;
}

/**
 * 대만 TWSE 상장 종목(.TW)의 공식 최신 월별 매출 공시를 조회한다.
 * 전체 상장사 테이블을 6시간 인메모리 캐싱하여 빠른 O(1) 조회를 제공한다.
 */
export async function fetchTwseMonthlyRevenue(
  ticker: string,
  options?: { translateNote?: boolean },
): Promise<TwseMonthlyRevenue | null> {
  const code = extractTwseStockCode(ticker);
  if (!code) return null;
  const map = await loadTwseMonthlyRevenueMap();
  const rev = map.get(code) ?? null;
  if (!rev) return null;

  const translateNote = options?.translateNote ?? true;
  if (translateNote && rev.note) {
    const translated = await translateTwseNote(rev);
    return { ...rev, note: translated };
  }
  return rev;
}

function formatSignedPercent(value: number | null): string {
  if (value === null) return "미집계";
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
}

/**
 * /api/analyze 1단계 프롬프트 주입용 대만 TWSE 공식 월별 매출 요약 문자열을 생성한다.
 */
export function formatTwseMonthlyRevenueForPrompt(rev: TwseMonthlyRevenue): string {
  const parts = [
    `기준월: ${rev.yearMonth}`,
    `당월 매출: ${formatTwdRevenueKorean(rev.revenueThousandTwd)}`,
    `전월 대비(MoM): ${formatSignedPercent(rev.momPercent)}`,
    `전년 동월 대비(YoY): ${formatSignedPercent(rev.yoyPercent)}`,
  ];
  if (rev.cumulativeYoyPercent !== null) {
    parts.push(`당해 누적 매출 YoY: ${formatSignedPercent(rev.cumulativeYoyPercent)}`);
  }
  const lines = [`- ${parts.join(" · ")}`];
  if (rev.note) {
    lines.push(`- 기업 공식 비고(TWSE): ${rev.note}`);
  }
  return `[대만증권거래소(TWSE) 공식 월별 매출 공시]\n${lines.join("\n")}`;
}
