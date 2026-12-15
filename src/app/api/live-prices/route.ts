import { NextResponse } from "next/server";
import { livePricesSchema } from "@/lib/api-schemas";
import { fetchCurrentPrices } from "@/lib/kis";
import { fetchNaverStockPrice } from "@/lib/naver-stock";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { isValidTicker, maskApiError, verifySameOrigin } from "@/lib/security";

// 홈 대시보드의 LiveSparkline이 몇 초 간격으로 이 엔드포인트를 두드린다. KIS 쪽 초당
// 호출 수는 kis.ts의 전역 스로틀(callQueue)이 이미 눌러주지만, 그것과 별개로 이 라우트
// 자체를 너무 자주 때리는 클라이언트(여러 탭 등)도 IP당 분당 호출 수로 한 번 더 막는다.
// analyze 라우트(분당 5회)보다 훨씬 여유 있게 잡았다 — 이건 폴링용이라 자주 불려야 한다.
const RATE_LIMIT = { limit: 30, windowMs: 60_000 };
const MAX_TICKERS = 20;

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
  }

  const { ok, retryAfterMs } = await rateLimitDistributed(`live-prices:${clientIp(request)}`, RATE_LIMIT.limit, RATE_LIMIT.windowMs);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = livePricesSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "올바른 요청 형식이 아닙니다." }, { status: 400 });
    }
    const tickers = parsed.data.tickers;
    if (!Array.isArray(tickers) || tickers.length === 0) {
      return NextResponse.json({ prices: {} });
    }
    const capped = tickers.filter((ticker) => isValidTicker(ticker)).map((t) => t.trim()).slice(0, MAX_TICKERS);
    if (capped.length === 0) {
      return NextResponse.json({ prices: {} });
    }
    const prices = await fetchCurrentPrices(capped);

    // KIS에서 시세를 못 가져온 티커(당일 신규상장주 또는 KIS 장애 시)는 네이버 금융 실시간 API로 즉시 보충
    const missingTickers = capped.filter((t) => !prices.has(t));
    if (missingTickers.length > 0) {
      await Promise.allSettled(
        missingTickers.map(async (t) => {
          const naver = await fetchNaverStockPrice(t);
          if (naver && naver.price > 0) {
            prices.set(t, { price: naver.price, changeRate: naver.changeRate });
          }
        }),
      );
    }

    return NextResponse.json({ prices: Object.fromEntries(prices) });
  } catch (error) {
    const message = maskApiError(error, "실시간 시세를 불러오지 못했습니다.", "api/live-prices");
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
