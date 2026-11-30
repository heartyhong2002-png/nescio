import type { TdnetDisclosure } from "./consensus-types";

export interface TdnetRawItem {
  Tdnet?: {
    id?: unknown;
    pubdate?: unknown;
    company_code?: unknown;
    company_name?: unknown;
    title?: unknown;
    document_url?: unknown;
    markets_string?: unknown;
  };
}

const TDNET_LIST_BASE = "https://webapi.yanoshin.jp/webapi/tdnet/list";
const TDNET_TIMEOUT_MS = 5_000;
const TDNET_CACHE_TTL_MS = 30 * 60 * 1000; // 30분

const disclosureCache = new Map<string, { items: TdnetDisclosure[]; expiresAt: number }>();

/**
 * 일본 도쿄증권거래소 티커(7203.T, 285A.T 등)에서 4자리 종목코드를 추출한다.
 * 일본 상장 종목(.T)이 아니면 null을 반환한다.
 */
export function extractTdnetStockCode(ticker: string): string | null {
  const match = ticker.trim().toUpperCase().match(/^([0-9A-Z]{4})\.T$/);
  return match ? match[1] : null;
}

/**
 * Yanoshin 리다이렉트 URL("https://webapi.yanoshin.jp/rd.php?https://www.release.tdnet.info/...")에서
 * 공식 TDnet PDF URL을 직접 추출한다.
 */
export function cleanTdnetDocumentUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const marker = "rd.php?";
  const idx = trimmed.indexOf(marker);
  const direct = idx >= 0 ? trimmed.slice(idx + marker.length).trim() : trimmed;
  return /^https?:\/\//i.test(direct) ? direct : null;
}

/**
 * 일본어 적시공시 제목을 기반으로 공시 유형을 한국어로 분류한다.
 */
export function classifyTdnetDisclosureCategory(title: string): string {
  if (title.includes("業績予想") || title.includes("予想の修正")) return "가이던스 수정";
  if (title.includes("自己株式") || title.includes("自社株")) return "자사주·주주환원";
  if (title.includes("配当")) return "배당";
  if (title.includes("決算短信")) return "실적(결산)";
  if (title.includes("プレゼンテーション") || title.includes("説明資料")) return "IR 자료";
  if (title.includes("合併") || title.includes("買収") || title.includes("子会社")) return "M&A·지배구조";
  return "적시공시";
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Yanoshin TDnet JSON 아이템 1건을 TdnetDisclosure로 변환한다.
 */
export function mapTdnetRawItem(item: TdnetRawItem): TdnetDisclosure | null {
  const raw = item?.Tdnet;
  if (!raw) return null;

  const title = cleanString(raw.title);
  if (!title) return null;

  const pubRaw = cleanString(raw.pubdate);
  const pubDate = /^\d{4}-\d{2}-\d{2}/.test(pubRaw) ? pubRaw.slice(0, 10) : "";
  const id = cleanString(raw.id) || `tdnet-${cleanString(raw.company_code)}-${pubDate}-${title.slice(0, 16)}`;

  return {
    id,
    pubDate,
    companyName: cleanString(raw.company_name),
    category: classifyTdnetDisclosureCategory(title),
    title,
    originalTitle: title,
    documentUrl: cleanTdnetDocumentUrl(raw.document_url),
    markets: cleanString(raw.markets_string) || null,
  };
}

async function translateTdnetTitles(items: TdnetDisclosure[]): Promise<TdnetDisclosure[]> {
  if (items.length === 0) return items;
  try {
    // Node 네이티브 TS 테스트 러너 호환성을 위해 동적 import 사용
    const { translateOverseasNewsTitles } = await import("./news-translator");
    const pseudoNews = items.map((item) => ({
      title: item.originalTitle,
      description: item.category,
      link: item.documentUrl ?? "",
      pubDate: item.pubDate,
      source: "TDnet",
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
    console.warn("[TDnet] 제목 번역 실패(원문 유지):", error);
    return items;
  }
}

/**
 * 일본 상장 종목(.T)의 최근 도쿄증권거래소 적시공시(TDnet) 목록을 조회한다.
 * 장애/타임아웃 시 빈 배열을 반환하여 상위 API에 영향을 주지 않는다.
 */
export async function fetchTdnetDisclosures(
  ticker: string,
  limit = 5,
  options?: { translate?: boolean },
): Promise<TdnetDisclosure[]> {
  const code = extractTdnetStockCode(ticker);
  if (!code) return [];

  const translate = options?.translate ?? true;
  const safeLimit = Math.max(1, Math.min(limit, 10));
  const cacheKey = `${code}:${safeLimit}:${translate ? "ko" : "raw"}`;
  const now = Date.now();
  const cached = disclosureCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.items;
  }

  try {
    const res = await fetch(`${TDNET_LIST_BASE}/${encodeURIComponent(code)}.json?limit=${safeLimit}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; NescioBot/1.0)",
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(TDNET_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[TDnet] HTTP ${res.status} for ${ticker}`);
      return [];
    }

    const json = (await res.json()) as { items?: TdnetRawItem[] };
    const rawItems = Array.isArray(json?.items) ? json.items : [];
    const mapped = rawItems
      .map(mapTdnetRawItem)
      .filter((item): item is TdnetDisclosure => item !== null)
      .slice(0, safeLimit);

    const finalItems = translate ? await translateTdnetTitles(mapped) : mapped;
    disclosureCache.set(cacheKey, { items: finalItems, expiresAt: now + TDNET_CACHE_TTL_MS });
    return finalItems;
  } catch (error) {
    console.warn(`[TDnet] 조회 실패(${ticker}):`, error);
    return [];
  }
}

/**
 * /api/analyze 1단계 프롬프트 주입용 일본 도쿄증권거래소 적시공시 요약 문자열을 생성한다.
 */
export function formatTdnetDisclosuresForPrompt(items: TdnetDisclosure[]): string {
  if (!items.length) return "";
  const lines = items
    .slice(0, 4)
    .map((item) => `- [${item.pubDate || "최근"}][${item.category}] ${item.title}`);
  return `[도쿄증권거래소(TDnet) 공식 적시공시]\n${lines.join("\n")}`;
}
