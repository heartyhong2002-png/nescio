export interface SecEdgarFiling {
  id: string;
  form: string; // 예: "8-K", "10-K", "10-Q", "6-K", "20-F"
  filingDate: string; // YYYY-MM-DD
  category: "실적/재무" | "수주/계약" | "자본/주주환원" | "지분/지배구조" | "IR/기타";
  title: string;
  url: string;
}

const SEC_TICKERS_URL = "https://www.sec.gov/files/company_tickers.json";
const SEC_SUBMISSIONS_BASE = "https://data.sec.gov/submissions";
const SEC_HEADERS = {
  // SEC EDGAR 공식 가이드라인상 식별 가능한 User-Agent 헤더 필수
  "User-Agent": "NescioMarketApp contact@nescio.app",
  Accept: "application/json",
};
const SEC_TIMEOUT_MS = 5_000;
const TICKER_MAP_TTL_MS = 24 * 60 * 60 * 1000; // 24시간
const FILINGS_CACHE_TTL_MS = 30 * 60 * 1000; // 30분

const ASIAN_SUFFIXES = [".T", ".TW", ".TWO", ".SS", ".SZ", ".HK", ".SI", ".VN", ".JK", ".BK", ".KL"];
const KEY_FORMS = new Set(["8-K", "10-K", "10-Q", "6-K", "20-F"]);

let tickerCikCache: { map: Map<string, string>; expiresAt: number } | null = null;
let tickerCikInFlight: Promise<Map<string, string>> | null = null;
const filingsCache = new Map<string, { items: SecEdgarFiling[]; expiresAt: number }>();

/**
 * 미국 주식 티커를 SEC EDGAR 조회용 심볼로 정규화한다(예: "BRK.B" -> "BRK-B", "AAPL" -> "AAPL").
 * 미국 티커가 아니면 null을 반환한다.
 */
export function extractUsSecTicker(ticker: string): string | null {
  const upper = ticker.trim().toUpperCase();
  if (!upper) return null;
  if (ASIAN_SUFFIXES.some((s) => upper.endsWith(s))) return null;
  if (!/^[A-Z]{1,5}(\.[A-Z])?$/.test(upper)) return null;
  return upper.includes(".") ? upper.replace(".", "-") : upper;
}

/**
 * SEC 공시 양식(Form)과 8-K 항목 코드(items)를 한국어 요약 제목·카테고리로 변환한다.
 */
export function describeSecFiling(
  form: string,
  items?: string,
): { title: string; category: SecEdgarFiling["category"] } {
  const upperForm = form.trim().toUpperCase();
  if (upperForm === "10-K") {
    return { title: "SEC 연차 사업보고서 (Form 10-K)", category: "실적/재무" };
  }
  if (upperForm === "10-Q") {
    return { title: "SEC 분기 실적보고서 (Form 10-Q)", category: "실적/재무" };
  }
  if (upperForm === "20-F") {
    return { title: "SEC 해외상장 연차보고서 (Form 20-F)", category: "실적/재무" };
  }
  if (upperForm === "6-K") {
    return { title: "SEC 해외상장 수시공시 (Form 6-K)", category: "IR/기타" };
  }

  // Form 8-K 항목 코드 해석
  const itemList = (items ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (itemList.includes("2.02")) {
    return { title: "SEC 실적 발표 수시공시 (Form 8-K · Item 2.02)", category: "실적/재무" };
  }
  if (itemList.includes("1.01") || itemList.includes("1.02")) {
    return { title: "SEC 주요 계약 체결·변경 공시 (Form 8-K)", category: "수주/계약" };
  }
  if (itemList.includes("5.02") || itemList.includes("5.07")) {
    return { title: "SEC 임원·이사회·주총 결과 공시 (Form 8-K)", category: "지분/지배구조" };
  }
  if (itemList.includes("2.01") || itemList.includes("3.02") || itemList.includes("3.03")) {
    return { title: "SEC 자산·자본 변동 공시 (Form 8-K)", category: "자본/주주환원" };
  }
  if (itemList.includes("7.01")) {
    return { title: "SEC 공정공시·IR 자료 (Form 8-K · Reg FD)", category: "IR/기타" };
  }
  return { title: `SEC 주요 경영사항 수시공시 (Form ${upperForm})`, category: "IR/기타" };
}

export function buildSecFilingUrl(cik: string, accessionNumber: string, primaryDocument: string): string {
  const cikNum = String(Number(cik));
  const accNoDash = accessionNumber.replace(/-/g, "");
  return `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDash}/${encodeURIComponent(primaryDocument)}`;
}

async function loadSecTickerCikMap(): Promise<Map<string, string>> {
  const now = Date.now();
  if (tickerCikCache && tickerCikCache.expiresAt > now) {
    return tickerCikCache.map;
  }
  if (tickerCikInFlight) return tickerCikInFlight;

  tickerCikInFlight = (async () => {
    try {
      const res = await fetch(SEC_TICKERS_URL, {
        headers: SEC_HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(SEC_TIMEOUT_MS),
      });
      if (!res.ok) {
        console.warn(`[SEC-EDGAR] company_tickers HTTP ${res.status}`);
        return tickerCikCache?.map ?? new Map<string, string>();
      }
      const data = (await res.json()) as Record<string, { cik_str?: number | string; ticker?: string }>;
      const map = new Map<string, string>();
      for (const entry of Object.values(data ?? {})) {
        if (!entry?.ticker || entry.cik_str == null) continue;
        const cik10 = String(entry.cik_str).replace(/\D/g, "").padStart(10, "0");
        if (cik10.length === 10) {
          map.set(entry.ticker.toUpperCase(), cik10);
        }
      }
      if (map.size > 0) {
        tickerCikCache = { map, expiresAt: Date.now() + TICKER_MAP_TTL_MS };
      }
      return map;
    } catch (error) {
      console.warn("[SEC-EDGAR] CIK 매핑 로드 실패:", error);
      return tickerCikCache?.map ?? new Map<string, string>();
    } finally {
      tickerCikInFlight = null;
    }
  })();

  return tickerCikInFlight;
}

/**
 * 미국 상장 종목(AAPL, NVDA, BRK.B 등)의 최근 SEC EDGAR 주요 공시(8-K, 10-K, 10-Q, 6-K, 20-F)를 조회한다.
 * ETF(SPY 등)나 미등록 종목, 장애/타임아웃 시 빈 배열을 반환하여 상위 API에 영향을 주지 않는다.
 */
export async function fetchSecEdgarFilings(ticker: string, limit = 5): Promise<SecEdgarFiling[]> {
  const secTicker = extractUsSecTicker(ticker);
  if (!secTicker) return [];

  const safeLimit = Math.max(1, Math.min(limit, 10));
  const cacheKey = `${secTicker}:${safeLimit}`;
  const now = Date.now();
  const cached = filingsCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.items;
  }

  const cikMap = await loadSecTickerCikMap();
  const cik10 = cikMap.get(secTicker);
  if (!cik10) return [];

  try {
    const res = await fetch(`${SEC_SUBMISSIONS_BASE}/CIK${cik10}.json`, {
      headers: SEC_HEADERS,
      cache: "no-store",
      signal: AbortSignal.timeout(SEC_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[SEC-EDGAR] submissions HTTP ${res.status} for ${secTicker}`);
      return [];
    }

    const json = (await res.json()) as {
      filings?: {
        recent?: {
          form?: string[];
          filingDate?: string[];
          accessionNumber?: string[];
          primaryDocument?: string[];
          items?: Array<string | string[]>;
        };
      };
    };
    const recent = json?.filings?.recent;
    if (!recent || !Array.isArray(recent.form)) return [];

    const items: SecEdgarFiling[] = [];
    for (let i = 0; i < recent.form.length && items.length < safeLimit; i += 1) {
      const form = (recent.form[i] ?? "").trim().toUpperCase();
      if (!KEY_FORMS.has(form)) continue;
      const filingDate = (recent.filingDate?.[i] ?? "").trim();
      const accessionNumber = (recent.accessionNumber?.[i] ?? "").trim();
      const primaryDocument = (recent.primaryDocument?.[i] ?? "").trim();
      if (!filingDate || !accessionNumber || !primaryDocument) continue;

      const rawItems = recent.items?.[i];
      const itemStr = Array.isArray(rawItems) ? rawItems.join(",") : typeof rawItems === "string" ? rawItems : "";
      const { title, category } = describeSecFiling(form, itemStr);

      items.push({
        id: accessionNumber,
        form,
        filingDate,
        category,
        title,
        url: buildSecFilingUrl(cik10, accessionNumber, primaryDocument),
      });
    }

    filingsCache.set(cacheKey, { items, expiresAt: now + FILINGS_CACHE_TTL_MS });
    return items;
  } catch (error) {
    console.warn(`[SEC-EDGAR] 조회 실패(${secTicker}):`, error);
    return [];
  }
}
