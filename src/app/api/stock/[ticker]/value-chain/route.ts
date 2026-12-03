import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isValidTicker } from "@/lib/security";
import { fetchStockValueChain } from "@/lib/value-chain";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ ticker: string }> }) {
  try {
    const ip = clientIp(request);
    const { ok, retryAfterMs } = rateLimit(`value-chain:${ip}`, 30, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const { ticker } = await context.params;
    const cleaned = (ticker ?? "").trim();
    if (!isValidTicker(cleaned)) {
      return NextResponse.json({ error: "올바르지 않은 종목 코드예요." }, { status: 400 });
    }

    const data = await fetchStockValueChain(cleaned);
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
  } catch (error) {
    console.error("[api/stock/value-chain] 오류:", error);
    return NextResponse.json({ error: "밸류체인 정보를 불러오지 못했습니다." }, { status: 500 });
  }
}
