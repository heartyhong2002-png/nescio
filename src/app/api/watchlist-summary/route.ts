import { NextResponse } from "next/server";
import { watchlistSummarySchema } from "@/lib/api-schemas";
import { requireAuth } from "@/lib/require-auth";
import { serverEnv } from "@/lib/server-env";
import { getPricesForTickers } from "@/lib/krx";
import { extractKoreanSearchName } from "@/lib/overseas-news-helpers";
import {
  fetchOverseasPriceSummary,
  inferCurrencyFromTicker,
  isOverseasTicker,
  normalizeOverseasTicker,
} from "@/lib/overseas-stocks";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { isValidTicker, maskApiError, verifySameOrigin } from "@/lib/security";
import { Price, Stock } from "@/lib/types";

const NAVER_URL = "https://openapi.naver.com/v1/search/news.json";
const NEWS_COUNT_CACHE = new Map<string, { count: number | null; expiresAt: number }>();
const NEWS_COUNT_TTL_MS = 5 * 60_000;

// Naver's `total` field is the all-time match count across its whole index (often
// in the millions), not "today's articles" — so we fetch recent items and count how
// many were actually published in the last 24h instead of trusting `total`.
async function getNewsCount(query: string, clientId: string, clientSecret: string) {
  const key = query.trim().toLowerCase();
  const cached = NEWS_COUNT_CACHE.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.count;

  try {
    const response = await fetch(`${NAVER_URL}?query=${encodeURIComponent(query)}&display=20&sort=date`, {
      headers: { "X-Naver-Client-Id": clientId, "X-Naver-Client-Secret": clientSecret },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const items = ((await response.json()).items ?? []) as { pubDate: string }[];
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const count = items.filter((item) => new Date(item.pubDate).getTime() >= dayAgo).length;
    NEWS_COUNT_CACHE.set(key, { count, expiresAt: Date.now() + NEWS_COUNT_TTL_MS });
    return count;
  } catch {
    return cached?.count ?? null;
  }
}

// 관심종목 하나당 네이버 뉴스 API 호출이 1건씩 나간다. 요청 본문은 클라이언트(localStorage)가
// 그대로 보내는 값이라, 조작된 요청이 수백 개짜리 배열을 보내 네이버 API 쿼터를 태우는 걸
// 막기 위해 개수를 상식적인 선으로 자른다 — 실제 UI에서 이만큼 담을 일은 없다.
const MAX_WATCHLIST_ITEMS = 50;

export async function POST(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
    }

    const { ok, retryAfterMs } = await rateLimitDistributed(`watchlist-summary:${clientIp(request)}`, 15, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const auth = await requireAuth();
    if (auth.response) return auth.response;

    const rawBody = await request.json().catch(() => null);
    const parsed = watchlistSummarySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "올바른 요청 형식이 아닙니다." }, { status: 400 });
    }
    const stocks = (parsed.data.stocks ?? []) as Stock[];
    if (stocks.length === 0) {
      return NextResponse.json({ items: [] });
    }
    const capped = stocks
      .filter((stock) => stock && isValidTicker(stock.ticker) && typeof stock.name === "string" && stock.name.trim())
      .slice(0, MAX_WATCHLIST_ITEMS);

    const clientId = serverEnv("NAVER_CLIENT_ID");
    const clientSecret = serverEnv("NAVER_CLIENT_SECRET");

    const domesticTickers = capped.filter((s) => !isOverseasTicker(s.ticker)).map((s) => s.ticker);
    const overseasTickers = capped.filter((s) => isOverseasTicker(s.ticker)).map((s) => s.ticker);

    const [domesticPrices, overseasPriceEntries] = await Promise.all([
      domesticTickers.length > 0 ? getPricesForTickers(domesticTickers) : Promise.resolve(new Map<string, Price>()),
      Promise.all(
        overseasTickers.map(async (ticker): Promise<[string, Price]> => {
          const normalized = normalizeOverseasTicker(ticker);
          try {
            const price = await fetchOverseasPriceSummary(normalized);
            return [ticker, price];
          } catch {
            return [ticker, { close: null, changeRate: null, marketCap: null, currency: inferCurrencyFromTicker(normalized) }];
          }
        }),
      ),
    ]);

    const overseasPrices = new Map<string, Price>(overseasPriceEntries);

    const items = await Promise.all(
      capped.map(async (stock) => {
        const overseas = isOverseasTicker(stock.ticker);
        const price: Price = overseas
          ? (overseasPrices.get(stock.ticker) ?? {
              close: null,
              changeRate: null,
              marketCap: null,
              currency: inferCurrencyFromTicker(stock.ticker),
            })
          : (domesticPrices.get(stock.ticker) ?? { close: null, changeRate: null, marketCap: null, currency: "KRW" });
        const newsQuery = overseas ? extractKoreanSearchName(stock.name) : stock.name;
        const newsCount =
          clientId && clientSecret ? await getNewsCount(newsQuery, clientId, clientSecret) : null;
        return { ...stock, ...price, newsCount };
      }),
    );

    return NextResponse.json({ items });
  } catch (error) {
    const message = maskApiError(error, "관심종목 요약을 불러오지 못했습니다.", "api/watchlist-summary");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
