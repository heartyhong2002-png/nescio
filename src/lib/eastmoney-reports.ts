import type { AnalystReport } from "./consensus-types";

export interface EastmoneyRawReport {
  title?: unknown;
  orgSName?: unknown;
  orgName?: unknown;
  publishDate?: unknown;
  infoCode?: unknown;
  emRatingName?: unknown;
  sRatingName?: unknown;
  indvAimPriceT?: unknown;
  predictThisYearEps?: unknown;
  predictNextYearEps?: unknown;
  predictThisYearPe?: unknown;
  predictNextYearPe?: unknown;
  researcher?: unknown;
  stockCode?: unknown;
}

const EASTMONEY_REPORT_ENDPOINT = "https://reportapi.eastmoney.com/report/list";
const EASTMONEY_TIMEOUT_MS = 5_000;
const EASTMONEY_CACHE_TTL_MS = 30 * 60 * 1000; // 30분

const reportCache = new Map<string, { reports: AnalystReport[]; expiresAt: number }>();

/**
 * 중국 본토 상장 티커(600519.SS, 300750.SZ 등)에서 Eastmoney 조회용 6자리 종목코드를 추출한다.
 * 중국 A주가 아니면 null을 반환한다.
 */
export function extractEastmoneyStockCode(ticker: string): string | null {
  const match = ticker.trim().toUpperCase().match(/^(\d{6})\.(SS|SZ)$/);
  return match ? match[1] : null;
}

/**
 * 중국 증권사 리포트 투자의견 원문을 한국어 표준 레이블로 정규화한다.
 */
export function normalizeChineseRating(rating: string | null | undefined): string {
  const raw = (rating ?? "").trim();
  if (!raw) return "의견 미표기";
  if (raw.includes("强烈推荐") || raw.includes("强推")) return "강력 매수";
  if (raw.includes("买入") || raw.includes("買入")) return "매수";
  if (raw.includes("增持") || raw.includes("推荐") || raw.includes("跑赢") || raw.includes("优于") || raw.includes("审慎推荐")) {
    return "매수(비중확대)";
  }
  if (raw.includes("中性") || raw.includes("持有") || raw.includes("同步")) return "중립";
  if (raw.includes("减持") || raw.includes("卖出") || raw.includes("回避") || raw.includes("弱于")) return "매도";
  return raw;
}

function parsePositiveNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "");
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  return null;
}

function formatMetric(value: unknown, digits = 2): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return value.toFixed(digits);
  if (typeof value === "string") {
    const cleaned = value.trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num.toFixed(digits);
  }
  return null;
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const CN_BROKER_KO_MAP: Record<string, string> = {
  中信证券: "중신증권",
  中金公司: "중국국제금융(CICC)",
  国泰君安: "국태군안증권",
  国泰海通: "국태해통증권",
  海通证券: "해통증권",
  华泰证券: "화태증권",
  招商证券: "초상증권",
  广发证券: "광발증권",
  申万宏源: "신만굉원증권",
  银河证券: "중국은하증권",
  中国银河: "중국은하증권",
  兴业证券: "흥업증권",
  中邮证券: "중우증권",
  太平洋: "태평양증권",
  太平洋证券: "태평양증권",
  东方证券: "동방증권",
  民生证券: "민생증권",
  天风证券: "천풍증권",
  国信证券: "국신증권",
  平安证券: "평안증권",
  光大证券: "광대증권",
  东吴证券: "동오증권",
  长江证券: "장강증권",
  国金证券: "국금증권",
  方正证券: "방정증권",
  开源证券: "개원증권",
  西南证券: "서남증권",
  浙商证券: "절상증권",
  华创证券: "화창증권",
  国盛证券: "국성증권",
  中信建投: "중신건투증권",
};

/**
 * 중국 주요 증권사 한자명을 한국어 병기 형태로 정규화한다(예: "中邮证券" -> "중우증권(中邮证券)").
 */
export function normalizeChineseBrokerName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return "중국 현지 증권사";
  for (const [cn, ko] of Object.entries(CN_BROKER_KO_MAP)) {
    if (trimmed === cn || trimmed.startsWith(cn)) {
      return `${ko}(${cn})`;
    }
  }
  return trimmed;
}

/**
 * Eastmoney 개별 리포트 행을 Nescio 표준 AnalystReport 구조로 변환한다.
 */
export function mapEastmoneyReportRow(row: EastmoneyRawReport): AnalystReport | null {
  const title = cleanString(row.title);
  if (!title) return null;

  const infoCode = cleanString(row.infoCode);
  const rawBroker = cleanString(row.orgSName) || cleanString(row.orgName);
  const brokerName = normalizeChineseBrokerName(rawBroker);
  const publishDateRaw = cleanString(row.publishDate);
  const writeDate = /^\d{4}-\d{2}-\d{2}/.test(publishDateRaw) ? publishDateRaw.slice(0, 10) : "";
  const opinion = normalizeChineseRating(cleanString(row.emRatingName) || cleanString(row.sRatingName));
  const targetPriceRaw = parsePositiveNumber(row.indvAimPriceT);
  const targetPrice = targetPriceRaw !== null ? Math.round(targetPriceRaw * 100) / 100 : null;

  const contentParts: string[] = [];
  const epsThis = formatMetric(row.predictThisYearEps, 2);
  const epsNext = formatMetric(row.predictNextYearEps, 2);
  if (epsThis && epsNext) {
    contentParts.push(`예상 EPS(당해/익년) ${epsThis} / ${epsNext}위안`);
  } else if (epsThis) {
    contentParts.push(`당해 예상 EPS ${epsThis}위안`);
  }
  const peThis = formatMetric(row.predictThisYearPe, 1);
  if (peThis) {
    contentParts.push(`예상 PER ${peThis}배`);
  }
  const researcher = cleanString(row.researcher);
  if (researcher) {
    contentParts.push(`애널리스트: ${researcher}`);
  }

  const nid = infoCode || `em-${cleanString(row.stockCode)}-${writeDate}-${brokerName}`;
  const attachUrl = infoCode
    ? `https://data.eastmoney.com/report/zw_stock.jshtml?infocode=${encodeURIComponent(infoCode)}`
    : null;

  return {
    nid,
    title,
    content: contentParts.join(" · "),
    brokerName,
    targetPrice,
    prevTargetPrice: null,
    opinion,
    writeDate,
    attachUrl,
  };
}

function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function translateChineseReportTitles(reports: AnalystReport[], ticker: string): Promise<AnalystReport[]> {
  if (reports.length === 0) return reports;
  try {
    // Node 네이티브 TS 테스트 러너 호환성을 위해 동적 import 사용
    const { translateOverseasNewsTitles } = await import("./news-translator");
    const pseudoNews = reports.map((r) => ({
      title: r.title,
      description: r.content,
      link: r.attachUrl ?? "",
      pubDate: r.writeDate,
      source: r.brokerName,
    }));
    const translated = await translateOverseasNewsTitles(pseudoNews, {
      maxItems: reports.length,
    });
    return reports.map((report, index) => {
      const koTitle = translated[index]?.translatedTitle?.trim();
      if (!koTitle || koTitle === report.title) return report;
      return {
        ...report,
        title: koTitle,
        content: report.content ? `${report.content} · 원제: ${report.title}` : `원제: ${report.title}`,
      };
    });
  } catch (error) {
    console.warn(`[EastmoneyReports] 제목 번역 실패(원문 유지): ${ticker}`, error);
    return reports;
  }
}

/**
 * 중국 A주(.SS/.SZ) 종목의 현지 증권사 리포트를 Eastmoney 공개 API에서 조회한다.
 * 장애/타임아웃 시 빈 배열을 반환하여 상위 API에 영향을 주지 않는다.
 */
export async function fetchEastmoneyReports(
  ticker: string,
  limit = 5,
  options?: { translate?: boolean },
): Promise<AnalystReport[]> {
  const stockCode = extractEastmoneyStockCode(ticker);
  if (!stockCode) return [];

  const translate = options?.translate ?? true;
  const cacheKey = `${stockCode}:${limit}:${translate ? "ko" : "raw"}`;
  const now = Date.now();
  const cached = reportCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.reports;
  }

  const endDate = new Date();
  const beginDate = new Date(endDate.getTime() - 180 * 24 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    cb: "",
    pageNo: "1",
    pageSize: String(Math.max(1, Math.min(limit, 10))),
    code: stockCode,
    qType: "0",
    beginTime: formatIsoDate(beginDate),
    endTime: formatIsoDate(endDate),
  });

  try {
    const res = await fetch(`${EASTMONEY_REPORT_ENDPOINT}?${params.toString()}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; NescioBot/1.0)",
        Referer: "https://data.eastmoney.com/report/stock.jshtml",
        Accept: "application/json, text/plain, */*",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(EASTMONEY_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[EastmoneyReports] HTTP ${res.status} for ${ticker}`);
      return [];
    }

    const json = (await res.json()) as { data?: EastmoneyRawReport[] };
    const rows = Array.isArray(json?.data) ? json.data : [];
    const mapped = rows
      .map(mapEastmoneyReportRow)
      .filter((item): item is AnalystReport => item !== null)
      .slice(0, limit);

    const finalReports = translate ? await translateChineseReportTitles(mapped, ticker) : mapped;
    reportCache.set(cacheKey, { reports: finalReports, expiresAt: now + EASTMONEY_CACHE_TTL_MS });
    return finalReports;
  } catch (error) {
    console.warn(`[EastmoneyReports] 조회 실패(${ticker}):`, error);
    return [];
  }
}

/**
 * /api/analyze 1단계 프롬프트 주입용 중국 현지 증권사 리포트 요약 문자열을 생성한다.
 */
export function formatEastmoneyReportsForPrompt(reports: AnalystReport[]): string {
  if (!reports.length) return "";
  const lines = reports.slice(0, 4).map((r) => {
    const targetPart = r.targetPrice !== null ? `, 목표가 ${r.targetPrice} CNY` : "";
    const detailPart = r.content ? ` (${r.content})` : "";
    return `- [${r.writeDate || "최근"}] ${r.brokerName} (${r.opinion}${targetPart}): ${r.title}${detailPart}`;
  });
  return `[중국 현지 증권사 리포트 (Eastmoney)]\n${lines.join("\n")}`;
}
