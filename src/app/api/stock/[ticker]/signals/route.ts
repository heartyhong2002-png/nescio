import { NextResponse } from "next/server";
import { fetchOverseasMultiSignals } from "@/lib/overseas-signals";
import { isOverseasTicker } from "@/lib/overseas-stocks";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isValidTicker, maskApiError } from "@/lib/security";
import { fetchStockMultiSignals } from "@/lib/stock-signals";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ ticker: string }> },
) {
  const { ok, retryAfterMs } = rateLimit(`signals:${clientIp(req)}`, 30, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  try {
    const { ticker } = await context.params;
    const cleaned = (ticker ?? "").trim();
    if (!isValidTicker(cleaned)) {
      return NextResponse.json({ error: "유효하지 않은 종목코드입니다." }, { status: 400 });
    }
    if (isOverseasTicker(cleaned)) {
      const signals = await fetchOverseasMultiSignals(cleaned);
      return NextResponse.json({ signals }, { headers: { "Cache-Control": "no-store" } });
    }
    if (!/^[A-Za-z0-9]{6}$/.test(cleaned)) {
      return NextResponse.json({ error: "유효하지 않은 종목코드입니다." }, { status: 400 });
    }

    const signals = await fetchStockMultiSignals(cleaned);
    return NextResponse.json({ signals }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = maskApiError(error, "종목 시그널을 불러오지 못했습니다.", "api/stock/signals");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
