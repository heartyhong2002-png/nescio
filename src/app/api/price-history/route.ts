import { NextResponse } from "next/server";
import { fetchPriceHistory } from "@/lib/krx";
import { fetchKisPriceHistory, isRetryableKisMessage } from "@/lib/kis";
import { fetchOverseasPriceHistory, isOverseasTicker } from "@/lib/overseas-stocks";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isValidTicker, maskApiError } from "@/lib/security";

// Calendar-day lookback per range for the KRX fallback, generous enough to cover market holidays.
const RANGE_CALENDAR_DAYS: Record<string, number> = {
  "1주": 10,
  "1개월": 35,
  "1년": 380,
};

const VALID_RANGES = new Set(["1일", "1주", "1개월", "1년"]);

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { ok, retryAfterMs } = rateLimit(`price-history:${clientIp(request)}`, 60, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const ticker = (searchParams.get("ticker") ?? "").trim();
  const range = searchParams.get("range") ?? "";

  if (!isValidTicker(ticker) || !VALID_RANGES.has(range)) {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  if (isOverseasTicker(ticker)) {
    try {
      const points = await fetchOverseasPriceHistory(ticker, range);
      return NextResponse.json({ points });
    } catch (error) {
      const message = maskApiError(error, "해외 가격 이력을 불러오지 못했습니다.", "api/price-history:overseas");
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  // 1차: KIS (분봉 + 기간별 시세를 한 번의 호출로). 실패 시 KRX 일별 스냅샷으로 폴백(분봉 제외).
  try {
    const points = await fetchKisPriceHistory(ticker, range);
    if (points.length > 0 || range === "1일") return NextResponse.json({ points });
  } catch (error) {
    if (range === "1일") {
      // 분봉은 KRX 폴백이 없다. 레이트리밋 같은 일시적 오류면 클라이언트가 잠시 뒤 다시 부르도록
      // 200 + retryable 플래그로 알려준다(하드 500은 그대로 에러 화면에 박제된다).
      const rawMessage = error instanceof Error ? error.message : "";
      const retryable = isRetryableKisMessage(rawMessage);
      const message = maskApiError(
        error,
        retryable ? "시세 조회가 일시적으로 지연되고 있어요. 잠시 후 다시 시도해 주세요." : "분봉을 불러오지 못했습니다.",
        "api/price-history:intraday",
      );
      return NextResponse.json({ points: [], retryable, error: message }, { status: retryable ? 200 : 500 });
    }
    // 일/주/월봉은 아래 KRX 폴백을 시도한다.
  }

  try {
    const points = await fetchPriceHistory(ticker, RANGE_CALENDAR_DAYS[range]);
    return NextResponse.json({ points });
  } catch (error) {
    const message = maskApiError(error, "가격 이력을 불러오지 못했습니다.", "api/price-history:krx");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
