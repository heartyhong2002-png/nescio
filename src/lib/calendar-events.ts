export type CalendarEventCategory = "macro" | "earnings" | "dividend";

export interface CalendarEventItem {
  id: string;
  date: string; // YYYY-MM-DD
  dDay: number; // 0 = 오늘, 양수 = D-N, 음수 = D+N
  category: CalendarEventCategory;
  title: string;
  subtitle: string;
  ticker?: string;
  importance?: "high" | "medium";
  epsEstimate?: number | null;
}

/**
 * 2026년 12월 ~ 2027년 상반기 주요 글로벌 매크로(FOMC · 미국 CPI · 한국은행 금통위) 공식 팩트 일정.
 */
export const MACRO_EVENTS_2026_2027: Array<{
  id: string;
  date: string;
  title: string;
  subtitle: string;
  importance: "high" | "medium";
}> = [
  {
    id: "macro-us-cpi-2026-12",
    date: "2026-12-10",
    title: "미국 11월 소비자물가지수(CPI) 발표",
    subtitle: "물가 둔화 흐름이 연준 금리 인하 속도와 미 국채 금리를 좌우합니다.",
    importance: "high",
  },
  {
    id: "macro-fomc-2026-12",
    date: "2026-12-16",
    title: "미국 FOMC 금리 결정 및 점도표 발표",
    subtitle: "연준 의장 기자회견과 2027년 금리 전망(점도표)을 확인하는 연말 핵심 이벤트입니다.",
    importance: "high",
  },
  {
    id: "macro-us-cpi-2027-01",
    date: "2027-01-13",
    title: "미국 12월 소비자물가지수(CPI) 발표",
    subtitle: "연초 인플레이션 재반등 여부와 성장주 밸류에이션 부담을 가늠합니다.",
    importance: "high",
  },
  {
    id: "macro-bok-2027-01",
    date: "2027-01-14",
    title: "한국은행 금융통화위원회 (기준금리 결정)",
    subtitle: "국내 기준금리 방향성과 원/달러 환율 안정 의지를 점검합니다.",
    importance: "high",
  },
  {
    id: "macro-fomc-2027-01",
    date: "2027-01-27",
    title: "미국 1월 FOMC 금리 결정",
    subtitle: "새해 첫 통화정책 회의 성명서 문구 변화에 주목해야 합니다.",
    importance: "high",
  },
  {
    id: "macro-us-cpi-2027-02",
    date: "2027-02-10",
    title: "미국 1월 소비자물가지수(CPI) 발표",
    subtitle: "연초 가격 인상 효과와 서비스 물가 추이를 확인합니다.",
    importance: "medium",
  },
  {
    id: "macro-bok-2027-02",
    date: "2027-02-25",
    title: "한국은행 금통위 및 수정 경제전망 발표",
    subtitle: "한국 GDP 성장률 및 물가 전망치 수정 여부가 국내 증시에 영향을 줍니다.",
    importance: "high",
  },
  {
    id: "macro-fomc-2027-03",
    date: "2027-03-17",
    title: "미국 3월 FOMC 금리 결정 및 점도표 공개",
    subtitle: "분기별 경제전망 요약(SEP)을 통해 연준의 중기 금리 경로를 확인합니다.",
    importance: "high",
  },
  {
    id: "macro-bok-2027-04",
    date: "2027-04-15",
    title: "한국은행 4월 금융통화위원회",
    subtitle: "내수·수출 경기 흐름과 가계부채 여건을 반영한 통화정책을 결정합니다.",
    importance: "medium",
  },
  {
    id: "macro-fomc-2027-04",
    date: "2027-04-28",
    title: "미국 4월 FOMC 금리 결정",
    subtitle: "상반기 경기와 물가 균형에 대한 연준의 진단을 확인합니다.",
    importance: "high",
  },
  {
    id: "macro-fomc-2027-06",
    date: "2027-06-16",
    title: "미국 6월 FOMC 금리 결정 및 점도표 발표",
    subtitle: "하반기 통화정책 방향을 가늠하는 상반기 마지막 FOMC 회의입니다.",
    importance: "high",
  },
];

export function todayKstYmd(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function calculateDDay(targetYmd: string, baseYmd: string): number {
  const targetMs = Date.parse(`${targetYmd}T00:00:00Z`);
  const baseMs = Date.parse(`${baseYmd}T00:00:00Z`);
  if (!Number.isFinite(targetMs) || !Number.isFinite(baseMs)) return 0;
  return Math.round((targetMs - baseMs) / 86_400_000);
}

export function mergeAndSortCalendarEvents(
  rawEvents: Array<Omit<CalendarEventItem, "dDay">>,
  baseDateYmd: string,
  options?: { includePastDays?: number; limit?: number },
): CalendarEventItem[] {
  const includePastDays = options?.includePastDays ?? 0;
  const limit = options?.limit ?? 30;
  const deduped = new Map<string, CalendarEventItem>();

  for (const ev of rawEvents) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ev.date)) continue;
    const dDay = calculateDDay(ev.date, baseDateYmd);
    if (dDay < -includePastDays) continue;
    if (!deduped.has(ev.id)) {
      deduped.set(ev.id, { ...ev, dDay });
    }
  }

  return [...deduped.values()]
    .sort((a, b) => a.dDay - b.dDay || a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .slice(0, limit);
}

const CALENDAR_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간
const YAHOO_TIMEOUT_MS = 5_000;
const tickerCalendarCache = new Map<string, { items: Array<Omit<CalendarEventItem, "dDay">>; expiresAt: number }>();

function formatUtcYmd(raw: unknown): string | null {
  if (!raw) return null;
  const dt = raw instanceof Date ? raw : new Date(String(raw));
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10);
}

/**
 * 개별 종목(해외/미국 + 국내 .KS 지원)의 실적 발표 예정일 및 배당락일을 Yahoo calendarEvents에서 수집한다.
 * 6시간 인메모리 캐시를 적용하며 실패 시 빈 배열을 반환해 매크로 일정을 막지 않는다.
 */
export async function fetchStockCalendarEvents(
  tickers: string[],
): Promise<Array<Omit<CalendarEventItem, "dDay">>> {
  const cleaned = [...new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))].slice(0, 12);
  if (cleaned.length === 0) return [];

  const YahooFinance = (await import("yahoo-finance2")).default;
  const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  const { isDomesticTicker, toYahooTicker } = await import("./overseas-stocks");

  const perTicker = await Promise.all(
    cleaned.map(async (ticker): Promise<Array<Omit<CalendarEventItem, "dDay">>> => {
      const now = Date.now();
      const cached = tickerCalendarCache.get(ticker);
      if (cached && cached.expiresAt > now) {
        return cached.items;
      }

      const yahooSym = isDomesticTicker(ticker) ? `${ticker}.KS` : toYahooTicker(ticker);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`calendarEvents timeout (${ticker})`)), YAHOO_TIMEOUT_MS);
        });
        const qs = await Promise.race([
          yahooFinance.quoteSummary(yahooSym, { modules: ["calendarEvents", "price"] }),
          timeout,
        ]);

        const cal = qs?.calendarEvents as
          | {
              earnings?: { earningsDate?: Array<Date | string>; earningsAverage?: number; isEarningsDateEstimate?: boolean };
              exDividendDate?: Date | string;
              dividendDate?: Date | string;
            }
          | undefined;
        const shortName =
          typeof qs?.price?.shortName === "string" && qs.price.shortName.trim()
            ? qs.price.shortName.trim()
            : ticker;

        const items: Array<Omit<CalendarEventItem, "dDay">> = [];
        const earningsYmd = formatUtcYmd(cal?.earnings?.earningsDate?.[0]);
        if (earningsYmd) {
          const eps =
            typeof cal?.earnings?.earningsAverage === "number" && Number.isFinite(cal.earnings.earningsAverage)
              ? Math.round(cal.earnings.earningsAverage * 100) / 100
              : null;
          const isEst = Boolean(cal?.earnings?.isEarningsDateEstimate);
          items.push({
            id: `earnings-${ticker}-${earningsYmd}`,
            date: earningsYmd,
            category: "earnings",
            title: `${shortName} (${ticker}) 실적 발표${isEst ? " (예상)" : ""}`,
            subtitle:
              eps !== null
                ? `시장 예상 EPS ${eps.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
                : "분기 실적 발표 및 가이던스 확인 일정",
            ticker,
            importance: "high",
            epsEstimate: eps,
          });
        }

        const exDivYmd = formatUtcYmd(cal?.exDividendDate);
        if (exDivYmd) {
          items.push({
            id: `dividend-${ticker}-${exDivYmd}`,
            date: exDivYmd,
            category: "dividend",
            title: `${shortName} (${ticker}) 배당락일`,
            subtitle: "배당을 받으려면 배당락일 직전 거래일까지 주식을 보유해야 합니다.",
            ticker,
            importance: "medium",
          });
        }

        // KIS 해외주식 권리종합(HHDFS78330900)으로 지원 5개국(미국·일본·홍콩·중국·베트남) 배당/권리 일정 보조 보완
        if (!isDomesticTicker(ticker)) {
          try {
            const { fetchOverseasRightsKis } = await import("./kis");
            const rights = await fetchOverseasRightsKis(ticker);
            for (const right of rights) {
              const targetDate = right.divLockDate ?? right.lockDate ?? right.recordDate;
              if (!targetDate) continue;
              const isDividend = /배당|dividend/i.test(right.caTitle);
              const dupId = isDividend ? `dividend-${ticker}-${targetDate}` : `rights-${ticker}-${targetDate}`;
              if (items.some((existing) => existing.id === dupId || existing.date === targetDate)) continue;
              items.push({
                id: dupId,
                date: targetDate,
                category: "dividend",
                title: `${shortName} (${ticker}) ${right.caTitle}`,
                subtitle: right.payDate
                  ? `KIS 권리 일정 · 지급 예정일 ${right.payDate}`
                  : "KIS 해외주식 권리종합 기준 일정",
                ticker,
                importance: "medium",
              });
            }
          } catch {
            // KIS 키 미설정/미지원 권역/오류 시 조용히 Yahoo 일정만 유지
          }
        }

        tickerCalendarCache.set(ticker, { items, expiresAt: Date.now() + CALENDAR_CACHE_TTL_MS });
        return items;
      } catch {
        return [];
      } finally {
        if (timer) clearTimeout(timer);
      }
    }),
  );

  return perTicker.flat();
}

export async function fetchCombinedCalendarEvents(
  tickers: string[],
  baseDateYmd = todayKstYmd(),
): Promise<{ baseDate: string; events: CalendarEventItem[] }> {
  const stockEvents = await fetchStockCalendarEvents(tickers);
  const macroItems: Array<Omit<CalendarEventItem, "dDay">> = MACRO_EVENTS_2026_2027.map((m) => ({
    ...m,
    category: "macro",
  }));
  const events = mergeAndSortCalendarEvents([...macroItems, ...stockEvents], baseDateYmd, {
    includePastDays: 0,
    limit: 40,
  });
  return { baseDate: baseDateYmd, events };
}
