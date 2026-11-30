import type { CnAnnouncement } from "./consensus-types";

export interface EastmoneyRawAnnouncement {
  art_code?: unknown;
  title?: unknown;
  title_ch?: unknown;
  notice_date?: unknown;
  display_time?: unknown;
  columns?: Array<{ column_name?: unknown }>;
}

const EASTMONEY_ANN_ENDPOINT = "https://np-anotice-stock.eastmoney.com/api/security/ann";
const CN_ANN_TIMEOUT_MS = 5_000;
const CN_ANN_CACHE_TTL_MS = 30 * 60 * 1000; // 30분

const annCache = new Map<string, { items: CnAnnouncement[]; expiresAt: number }>();

/**
 * 중국 본토 상장 티커(600519.SS, 300750.SZ 등)에서 6자리 종목코드를 추출한다.
 */
export function extractCnAnnouncementCode(ticker: string): string | null {
  const match = ticker.trim().toUpperCase().match(/^(\d{6})\.(SS|SZ)$/);
  return match ? match[1] : null;
}

/**
 * 중국 공시 분류명·제목을 한국어 표준 카테고리로 분류한다.
 */
export function classifyCnAnnouncementCategory(columnName: string, title: string): string {
  const merged = `${columnName} ${title}`;
  if (merged.includes("分红") || merged.includes("分配") || merged.includes("派息") || merged.includes("权益分派")) {
    return "배당·분배";
  }
  if (merged.includes("回购") || merged.includes("增持") || merged.includes("减持")) {
    return "자사주·지분변동";
  }
  if (merged.includes("季度报告") || merged.includes("年度报告") || merged.includes("半年度报告") || merged.includes("业绩")) {
    return "실적공시";
  }
  if (merged.includes("董事会")) return "이사회 결의";
  if (merged.includes("股东大会")) return "주주총회";
  return "기업공시";
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Eastmoney 기업 공시 행 1건을 CnAnnouncement로 매핑한다.
 */
export function mapCnAnnouncementRow(row: EastmoneyRawAnnouncement, stockCode: string): CnAnnouncement | null {
  const rawTitle = cleanString(row.title_ch) || cleanString(row.title);
  if (!rawTitle) return null;

  const artCode = cleanString(row.art_code);
  const dateRaw = cleanString(row.notice_date) || cleanString(row.display_time);
  const noticeDate = /^\d{4}-\d{2}-\d{2}/.test(dateRaw) ? dateRaw.slice(0, 10) : "";
  const firstColumn = Array.isArray(row.columns) ? cleanString(row.columns[0]?.column_name) : "";
  const category = classifyCnAnnouncementCategory(firstColumn, rawTitle);

  return {
    id: artCode || `cn-ann-${stockCode}-${noticeDate}-${rawTitle.slice(0, 12)}`,
    noticeDate,
    category,
    title: rawTitle,
    originalTitle: rawTitle,
    detailUrl: artCode
      ? `https://data.eastmoney.com/notices/detail/${encodeURIComponent(stockCode)}/${encodeURIComponent(artCode)}.html`
      : null,
  };
}

async function translateCnAnnouncementTitles(items: CnAnnouncement[]): Promise<CnAnnouncement[]> {
  if (items.length === 0) return items;
  try {
    // Node 네이티브 TS 테스트 러너 호환성을 위해 동적 import 사용
    const { translateOverseasNewsTitles } = await import("./news-translator");
    const pseudoNews = items.map((item) => ({
      title: item.originalTitle,
      description: item.category,
      link: item.detailUrl ?? "",
      pubDate: item.noticeDate,
      source: "CN-Announcement",
    }));
    const translated = await translateOverseasNewsTitles(pseudoNews, {
      maxItems: items.length,
    });
    return items.map((item, idx) => {
      const koTitle = translated[idx]?.translatedTitle?.trim();
      if (!koTitle || koTitle === item.originalTitle) return item;
      return {
        ...item,
        title: koTitle,
      };
    });
  } catch (error) {
    console.warn("[CnAnnouncements] 제목 번역 실패(원문 유지):", error);
    return items;
  }
}

/**
 * 중국 A주(.SS/.SZ) 종목의 최신 공식 기업 공시를 조회한다.
 * 장애/타임아웃 시 빈 배열을 반환하여 상위 API에 영향을 주지 않는다.
 */
export async function fetchCnAnnouncements(
  ticker: string,
  limit = 5,
  options?: { translate?: boolean },
): Promise<CnAnnouncement[]> {
  const stockCode = extractCnAnnouncementCode(ticker);
  if (!stockCode) return [];

  const translate = options?.translate ?? true;
  const safeLimit = Math.max(1, Math.min(limit, 10));
  const cacheKey = `${stockCode}:${safeLimit}:${translate ? "ko" : "raw"}`;
  const now = Date.now();
  const cached = annCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.items;
  }

  const params = new URLSearchParams({
    sr: "-1",
    page_size: String(safeLimit),
    page_index: "1",
    ann_type: "A",
    client_source: "web",
    stock_list: stockCode,
    f_node: "0",
    s_node: "0",
  });

  try {
    const res = await fetch(`${EASTMONEY_ANN_ENDPOINT}?${params.toString()}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; NescioBot/1.0)",
        Referer: "https://data.eastmoney.com/notices/",
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(CN_ANN_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[CnAnnouncements] HTTP ${res.status} for ${ticker}`);
      return [];
    }

    const json = (await res.json()) as { data?: { list?: EastmoneyRawAnnouncement[] } };
    const rows = Array.isArray(json?.data?.list) ? json.data.list : [];
    const mapped = rows
      .map((row) => mapCnAnnouncementRow(row, stockCode))
      .filter((item): item is CnAnnouncement => item !== null)
      .slice(0, safeLimit);

    const finalItems = translate ? await translateCnAnnouncementTitles(mapped) : mapped;
    annCache.set(cacheKey, { items: finalItems, expiresAt: now + CN_ANN_CACHE_TTL_MS });
    return finalItems;
  } catch (error) {
    console.warn(`[CnAnnouncements] 조회 실패(${ticker}):`, error);
    return [];
  }
}

/**
 * /api/analyze 1단계 프롬프트 주입용 중국 기업 공식 공시 요약 문자열을 생성한다.
 */
export function formatCnAnnouncementsForPrompt(items: CnAnnouncement[]): string {
  if (!items.length) return "";
  const lines = items
    .slice(0, 4)
    .map((item) => `- [${item.noticeDate || "최근"}][${item.category}] ${item.title}`);
  return `[중국 상장사 공식 공시]\n${lines.join("\n")}`;
}
