import { NextResponse } from "next/server";
import { fetchValuation, isRetryableKisMessage } from "@/lib/kis";
import { fetchOverseasValuation, isOverseasTicker } from "@/lib/overseas-stocks";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isValidTicker, maskApiError } from "@/lib/security";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { ok, retryAfterMs } = rateLimit(`valuation:${clientIp(request)}`, 60, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const ticker = (searchParams.get("ticker") ?? "").trim();
  if (!isValidTicker(ticker)) return NextResponse.json({ error: "올바르지 않은 종목 코드예요." }, { status: 400 });

  if (isOverseasTicker(ticker)) {
    try {
      const valuation = await fetchOverseasValuation(ticker);
      return NextResponse.json({ valuation });
    } catch (error) {
      const message = maskApiError(error, "해외 재무 지표를 불러오지 못했습니다.", "api/valuation:overseas");
      return NextResponse.json({ valuation: null, retryable: false, error: message }, { status: 500 });
    }
  }

  try {
    const valuation = await fetchValuation(ticker);
    return NextResponse.json({ valuation });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : "";
    // 레이트리밋 등 일시적 오류면 200 + retryable로 알려서 클라이언트가 잠시 뒤 다시 부르게 한다
    // (price-history와 동일한 패턴). 서버리스 라우트별로 KIS 토큰 캐시가 공유되지 않아 페이지 첫
    // 로드 때 다른 KIS 라우트와 토큰 발급이 겹치는 경우가 흔해서, 이게 없으면 지표가 그냥 조용히 비어버린다.
    const retryable = isRetryableKisMessage(rawMessage);
    const message = maskApiError(
      error,
      retryable ? "재무 지표 조회가 일시적으로 지연되고 있어요. 잠시 후 다시 시도해 주세요." : "재무 지표를 불러오지 못했습니다.",
      "api/valuation:kr",
    );
    return NextResponse.json({ valuation: null, retryable, error: message }, { status: retryable ? 200 : 500 });
  }
}
