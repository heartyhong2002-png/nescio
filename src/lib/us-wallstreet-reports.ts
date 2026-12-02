import type { AnalystReport } from "./consensus-types";

export interface UsUpgradeRawRow {
  epochGradeDate?: unknown;
  firm?: unknown;
  toGrade?: unknown;
  fromGrade?: unknown;
  action?: unknown;
  priceTargetAction?: unknown;
  currentPriceTarget?: unknown;
  priorPriceTarget?: unknown;
}

export interface UsEarningsSurpriseSnapshot {
  quarter: string; // YYYY-MM
  epsActual: number | null;
  epsEstimate: number | null;
  surprisePercent: number | null; // %
}

export interface UsWallStreetResearch {
  reports: AnalystReport[];
  latestSurprise: UsEarningsSurpriseSnapshot | null;
  revenueGrowthPercent: number | null;
  earningsGrowthPercent: number | null;
  grossMarginPercent: number | null;
  operatingMarginPercent: number | null;
}

const ASIAN_SUFFIXES = [".T", ".TW", ".TWO", ".SS", ".SZ", ".HK", ".SI", ".VN", ".JK", ".BK", ".KL"];
const CACHE_TTL_MS = 30 * 60 * 1000; // 30분
const TIMEOUT_MS = 5_500;

const researchCache = new Map<string, { data: UsWallStreetResearch; expiresAt: number }>();

const US_FIRM_KO_MAP: Record<string, string> = {
  "JP MORGAN": "JP모건",
  JPMORGAN: "JP모건",
  "GOLDMAN SACHS": "골드만삭스",
  "MORGAN STANLEY": "모건스탠리",
  "B OF A SECURITIES": "뱅크오브아메리카(BofA)",
  "BOFA SECURITIES": "뱅크오브아메리카(BofA)",
  "BANK OF AMERICA": "뱅크오브아메리카(BofA)",
  CITIGROUP: "씨티그룹",
  CITI: "씨티그룹",
  BARCLAYS: "바클레이즈",
  UBS: "UBS",
  BERNSTEIN: "번스타인",
  WEDBUSH: "웨드부시",
  NEEDHAM: "니덤",
  ROSENBLATT: "로젠블랫",
  JEFFERIES: "제프리스",
  PIPER: "파이퍼샌들러",
  "PIPER SANDLER": "파이퍼샌들러",
  WELLS: "웰스파고",
  "WELLS FARGO": "웰스파고",
  RAYMOND: "레이몬드제임스",
  "RAYMOND JAMES": "레이몬드제임스",
  STIFEL: "스티펠",
  OPPENHEIMER: "오펜하이머",
  EVERCORE: "에버코어ISI",
  "EVERCORE ISI": "에버코어ISI",
  TD: "TD코웬",
  "TD COWEN": "TD코웬",
  MIZUHO: "미즈호증권",
  HSBC: "HSBC",
  DEUTSCHE: "도이치뱅크",
  "DEUTSCHE BANK": "도이치뱅크",
  KEYBANC: "키뱅크",
  LOOP: "루프캐피탈",
  "LOOP CAPITAL": "루프캐피탈",
};

export function isUsResearchTicker(ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  if (!upper) return false;
  if (ASIAN_SUFFIXES.some((s) => upper.endsWith(s))) return false;
  return /^[A-Z]{1,5}(\.[A-Z])?$/.test(upper);
}

export function normalizeUsBrokerName(rawFirm: string): string {
  const trimmed = rawFirm.trim();
  if (!trimmed) return "월가 IB";
  const upper = trimmed.toUpperCase();
  if (US_FIRM_KO_MAP[upper]) {
    const ko = US_FIRM_KO_MAP[upper];
    return ko === trimmed ? trimmed : `${ko}(${trimmed})`;
  }
  return trimmed;
}

export function normalizeUsGrade(rawGrade: string | null | undefined): string {
  const g = (rawGrade ?? "").trim().toUpperCase();
  if (!g) return "의견 미표기";
  if (g.includes("STRONG BUY") || g === "TOP PICK") return "강력 매수";
  if (
    g.includes("BUY") ||
    g.includes("OUTPERFORM") ||
    g.includes("OVERWEIGHT") ||
    g.includes("POSITIVE") ||
    g.includes("ACCUMULATE")
  ) {
    return "매수";
  }
  if (
    g.includes("HOLD") ||
    g.includes("NEUTRAL") ||
    g.includes("EQUAL-WEIGHT") ||
    g.includes("EQUAL WEIGHT") ||
    g.includes("MARKET PERFORM") ||
    g.includes("SECTOR PERFORM") ||
    g.includes("PEER PERFORM")
  ) {
    return "중립";
  }
  if (
    g.includes("SELL") ||
    g.includes("UNDERPERFORM") ||
    g.includes("UNDERWEIGHT") ||
    g.includes("REDUCE") ||
    g.includes("NEGATIVE")
  ) {
    return "매도";
  }
  return rawFirmTitle(rawGrade ?? "");
}

function rawFirmTitle(s: string): string {
  return s.trim() || "의견 미표기";
}

function positiveNum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
}

function toIsoDate(v: unknown): string {
  if (!v) return "";
  const d = v instanceof Date ? v : new Date(typeof v === "number" ? (v < 1e12 ? v * 1000 : v) : String(v));
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function describeActionHeadline(
  action: string,
  priceTargetAction: string,
  opinion: string,
): string {
  const act = action.trim().toLowerCase();
  const ptAct = priceTargetAction.trim().toLowerCase();
  const ptPhrase =
    ptAct === "raises"
      ? "목표가 상향"
      : ptAct === "lowers"
        ? "목표가 하향"
        : ptAct === "announces"
          ? "목표가 제시"
          : ptAct === "maintains"
            ? "목표가 유지"
            : "";

  const gradePhrase =
    act === "up"
      ? `투자의견 상향 (${opinion})`
      : act === "down"
        ? `투자의견 하향 (${opinion})`
        : act === "init"
          ? `커버리지 개시 (${opinion})`
          : `투자의견 유지 (${opinion})`;

  return ptPhrase ? `${ptPhrase} · ${gradePhrase}` : gradePhrase;
}

/**
 * Yahoo upgradeDowngradeHistory 행 1건을 Nescio 표준 AnalystReport로 변환한다.
 */
export function mapUsUpgradeRow(row: UsUpgradeRawRow, yahooSymbol: string): AnalystReport | null {
  const firmRaw = typeof row.firm === "string" ? row.firm.trim() : "";
  if (!firmRaw) return null;

  const brokerName = normalizeUsBrokerName(firmRaw);
  const writeDate = toIsoDate(row.epochGradeDate);
  const toGradeRaw = typeof row.toGrade === "string" ? row.toGrade.trim() : "";
  const fromGradeRaw = typeof row.fromGrade === "string" ? row.fromGrade.trim() : "";
  const opinion = normalizeUsGrade(toGradeRaw);

  const targetPrice = positiveNum(row.currentPriceTarget);
  const prevTargetPrice = positiveNum(row.priorPriceTarget);

  const action = typeof row.action === "string" ? row.action : "";
  const ptAction = typeof row.priceTargetAction === "string" ? row.priceTargetAction : "";
  const title = describeActionHeadline(action, ptAction, opinion);

  const details: string[] = [];
  if (prevTargetPrice !== null && targetPrice !== null && prevTargetPrice !== targetPrice) {
    details.push(`목표가 $${prevTargetPrice} → $${targetPrice}`);
  } else if (targetPrice !== null) {
    details.push(`제시 목표가 $${targetPrice}`);
  }
  if (fromGradeRaw && toGradeRaw) {
    details.push(fromGradeRaw === toGradeRaw ? `원문 의견: ${toGradeRaw}` : `의견 변경: ${fromGradeRaw} → ${toGradeRaw}`);
  } else if (toGradeRaw) {
    details.push(`원문 의견: ${toGradeRaw}`);
  }

  return {
    nid: `us-ib-${yahooSymbol}-${writeDate}-${firmRaw.replace(/\s+/g, "_")}`,
    title,
    content: details.join(" · "),
    brokerName,
    targetPrice,
    prevTargetPrice,
    opinion,
    writeDate,
    attachUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(yahooSymbol)}/analysis/`,
  };
}

function round1Pct(rawRatio: unknown): number | null {
  return typeof rawRatio === "number" && Number.isFinite(rawRatio)
    ? Math.round(rawRatio * 1000) / 10
    : null;
}

/**
 * 미국 주식의 월가 IB 투자의견·목표가 변경 이력, 최근 분기 EPS 서프라이즈, 매출/이익 성장률 및 마진율을 조회한다.
 */
export async function fetchUsWallStreetResearch(
  ticker: string,
  limit = 6,
): Promise<UsWallStreetResearch> {
  const empty: UsWallStreetResearch = {
    reports: [],
    latestSurprise: null,
    revenueGrowthPercent: null,
    earningsGrowthPercent: null,
    grossMarginPercent: null,
    operatingMarginPercent: null,
  };
  if (!isUsResearchTicker(ticker)) return empty;

  const upper = ticker.trim().toUpperCase();
  const yahooSymbol = upper.includes(".") ? upper.replace(".", "-") : upper;
  const cacheKey = `${upper}:${limit}`;
  const now = Date.now();
  const hit = researchCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.data;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const YahooFinance = (await import("yahoo-finance2")).default;
    const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`US WallStreet timeout (${upper})`)), TIMEOUT_MS);
    });

    const qs = await Promise.race([
      yf.quoteSummary(yahooSymbol, {
        modules: ["upgradeDowngradeHistory", "earningsHistory", "financialData"],
      }),
      timeout,
    ]);

    const rawHistory = (qs?.upgradeDowngradeHistory?.history ?? []) as UsUpgradeRawRow[];
    const reports = rawHistory
      .map((row) => mapUsUpgradeRow(row, yahooSymbol))
      .filter((r): r is AnalystReport => r !== null)
      .slice(0, limit);

    const earnHist = (qs?.earningsHistory?.history ?? []) as Array<{
      quarter?: unknown;
      epsActual?: unknown;
      epsEstimate?: unknown;
      surprisePercent?: unknown;
    }>;
    const latestEarn = earnHist.length > 0 ? earnHist[earnHist.length - 1] : null;
    const latestSurprise: UsEarningsSurpriseSnapshot | null = latestEarn
      ? {
          quarter: toIsoDate(latestEarn.quarter).slice(0, 7) || "최근 분기",
          epsActual:
            typeof latestEarn.epsActual === "number" && Number.isFinite(latestEarn.epsActual)
              ? Math.round(latestEarn.epsActual * 100) / 100
              : null,
          epsEstimate:
            typeof latestEarn.epsEstimate === "number" && Number.isFinite(latestEarn.epsEstimate)
              ? Math.round(latestEarn.epsEstimate * 100) / 100
              : null,
          surprisePercent: round1Pct(latestEarn.surprisePercent),
        }
      : null;

    const fd = qs?.financialData as Record<string, unknown> | undefined;
    const result: UsWallStreetResearch = {
      reports,
      latestSurprise,
      revenueGrowthPercent: round1Pct(fd?.revenueGrowth),
      earningsGrowthPercent: round1Pct(fd?.earningsGrowth),
      grossMarginPercent: round1Pct(fd?.grossMargins),
      operatingMarginPercent: round1Pct(fd?.operatingMargins),
    };

    researchCache.set(cacheKey, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  } catch (error) {
    console.warn(`[UsWallStreet] 조회 실패(${upper}):`, error);
    return empty;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function formatUsResearchSummaryLine(r: UsWallStreetResearch): string {
  const parts: string[] = [];
  if (r.latestSurprise && r.latestSurprise.epsActual !== null) {
    const surp =
      r.latestSurprise.surprisePercent !== null
        ? ` (${r.latestSurprise.surprisePercent >= 0 ? "+" : ""}${r.latestSurprise.surprisePercent}% 서프라이즈)`
        : "";
    parts.push(
      `최근 실적(${r.latestSurprise.quarter}): EPS $${r.latestSurprise.epsActual}${
        r.latestSurprise.epsEstimate !== null ? ` vs 예상 $${r.latestSurprise.epsEstimate}` : ""
      }${surp}`,
    );
  }
  if (r.revenueGrowthPercent !== null) {
    parts.push(`매출 성장률 ${r.revenueGrowthPercent >= 0 ? "+" : ""}${r.revenueGrowthPercent}%`);
  }
  if (r.operatingMarginPercent !== null) {
    parts.push(`영업이익률 ${r.operatingMarginPercent}%`);
  }
  if (r.reports.length > 0) {
    const top = r.reports[0];
    parts.push(
      `최근 IB 의견: ${top.brokerName} [${top.writeDate}] ${top.title}${
        top.targetPrice !== null ? ` ($${top.targetPrice})` : ""
      }`,
    );
  }
  return parts.join(" · ");
}
