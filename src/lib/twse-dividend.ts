import type { TwseDividendInfo } from "./consensus-types";

const TWSE_DIVIDEND_ENDPOINT = "https://openapi.twse.com.tw/v1/opendata/t187ap45_L";
const TWSE_DIV_TIMEOUT_MS = 5_000;
const TWSE_DIV_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간

let cachedDivMap: Map<string, TwseDividendInfo> | null = null;
let divCacheExpiresAt = 0;
let inFlightDivLoad: Promise<Map<string, TwseDividendInfo>> | null = null;

function extractTwseCode(ticker: string): string | null {
  const match = ticker.trim().toUpperCase().match(/^(\d{4,6})\.TW$/);
  return match ? match[1] : null;
}

function parseRocDateLocal(roc: unknown): string | null {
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

function parseNum(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "");
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
  }
  return 0;
}

function normalizePeriodLabel(raw: string): string {
  const t = raw.trim();
  if (t === "年度") return "연간";
  if (t === "第1季") return "제1분기";
  if (t === "第2季") return "제2분기";
  if (t === "第3季") return "제3분기";
  if (t === "第4季") return "제4분기";
  if (t === "上半年度") return "상반기";
  if (t === "下半年度") return "하반기";
  return t || "정기";
}

function normalizeDecisionStatus(raw: string): string {
  const t = raw.trim();
  if (t.includes("股東會確認") || t.includes("股東會決議")) return "주주총회 확정";
  if (t.includes("董事會決議")) return "이사회 결의";
  if (t.includes("董事會擬議")) return "이사회 제안";
  return t || "공시";
}

/**
 * TWSE t187ap45_L JSON 행 1건을 TwseDividendInfo로 변환한다.
 */
export function mapTwseDividendRow(row: Record<string, unknown>): { code: string; info: TwseDividendInfo } | null {
  const code = typeof row["公司代號"] === "string" ? row["公司代號"].trim() : "";
  const rocYear = typeof row["股利年度"] === "string" ? Number(row["股利年度"].trim()) : Number.NaN;
  if (!code || !Number.isFinite(rocYear) || rocYear <= 0) return null;

  const cashDividend =
    parseNum(row["股東配發-盈餘分配之現金股利(元/股)"]) +
    parseNum(row["股東配發-法定盈餘公積發放之現金(元/股)"]) +
    parseNum(row["股東配發-資本公積發放之現金(元/股)"]);

  const stockDividend =
    parseNum(row["股東配發-盈餘轉增資配股(元/股)"]) +
    parseNum(row["股東配發-法定盈餘公積轉增資配股(元/股)"]) +
    parseNum(row["股東配發-資本公積轉增資配股(元/股)"]);

  return {
    code,
    info: {
      fiscalYear: rocYear + 1911,
      periodLabel: normalizePeriodLabel(typeof row["股利所屬年(季)度"] === "string" ? row["股利所屬年(季)度"] : ""),
      decisionStatus: normalizeDecisionStatus(typeof row["決議（擬議）進度"] === "string" ? row["決議（擬議）進度"] : ""),
      boardDate: parseRocDateLocal(row["董事會（擬議）股利分派日"]),
      cashDividendPerShare: Math.round(cashDividend * 100) / 100,
      stockDividendPerShare: Math.round(stockDividend * 100) / 100,
    },
  };
}

function isNewerDividend(candidate: TwseDividendInfo, existing: TwseDividendInfo): boolean {
  const cDate = candidate.boardDate ?? "";
  const eDate = existing.boardDate ?? "";
  if (cDate && eDate && cDate !== eDate) return cDate > eDate;
  return candidate.fiscalYear > existing.fiscalYear;
}

async function loadTwseDividendMap(): Promise<Map<string, TwseDividendInfo>> {
  const now = Date.now();
  if (cachedDivMap && divCacheExpiresAt > now) {
    return cachedDivMap;
  }
  if (inFlightDivLoad) {
    return inFlightDivLoad;
  }

  inFlightDivLoad = (async () => {
    try {
      const res = await fetch(TWSE_DIVIDEND_ENDPOINT, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; NescioBot/1.0)",
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(TWSE_DIV_TIMEOUT_MS),
      });
      if (!res.ok) {
        console.warn(`[TWSE Dividend] HTTP ${res.status}`);
        return cachedDivMap ?? new Map<string, TwseDividendInfo>();
      }

      const rows = (await res.json()) as unknown;
      if (!Array.isArray(rows)) {
        return cachedDivMap ?? new Map<string, TwseDividendInfo>();
      }

      const nextMap = new Map<string, TwseDividendInfo>();
      for (const item of rows) {
        if (!item || typeof item !== "object") continue;
        const mapped = mapTwseDividendRow(item as Record<string, unknown>);
        if (!mapped) continue;
        const prev = nextMap.get(mapped.code);
        if (!prev || isNewerDividend(mapped.info, prev)) {
          nextMap.set(mapped.code, mapped.info);
        }
      }

      if (nextMap.size > 0) {
        cachedDivMap = nextMap;
        divCacheExpiresAt = Date.now() + TWSE_DIV_CACHE_TTL_MS;
      }
      return nextMap;
    } catch (error) {
      console.warn("[TWSE Dividend] 조회 실패:", error);
      return cachedDivMap ?? new Map<string, TwseDividendInfo>();
    } finally {
      inFlightDivLoad = null;
    }
  })();

  return inFlightDivLoad;
}

/**
 * 대만 TWSE 상장 종목(.TW)의 최신 공식 배당 공시를 조회한다.
 */
export async function fetchTwseDividend(ticker: string): Promise<TwseDividendInfo | null> {
  const code = extractTwseCode(ticker);
  if (!code) return null;
  const map = await loadTwseDividendMap();
  return map.get(code) ?? null;
}

/**
 * /api/analyze 1단계 프롬프트 주입용 대만 TWSE 공식 배당 요약 문자열을 생성한다.
 */
export function formatTwseDividendForPrompt(div: TwseDividendInfo): string {
  const parts = [
    `${div.fiscalYear}년 ${div.periodLabel} (${div.decisionStatus})`,
    `주당 현금배당 ${div.cashDividendPerShare} TWD`,
  ];
  if (div.stockDividendPerShare > 0) {
    parts.push(`주당 주식배당 ${div.stockDividendPerShare}`);
  }
  if (div.boardDate) {
    parts.push(`이사회 결의일 ${div.boardDate}`);
  }
  return `[대만증권거래소(TWSE) 공식 배당 공시]\n- ${parts.join(" · ")}`;
}
