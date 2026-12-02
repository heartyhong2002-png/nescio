import { NextResponse } from "next/server";
import { fetchCompareStocks } from "@/lib/compare-data";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ip = clientIp(request);
    const { ok, retryAfterMs } = rateLimit(`compare:${ip}`, 20, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const { searchParams } = new URL(request.url);
    const rawTickers = searchParams.get("tickers") ?? "";
    const tickers = rawTickers
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 20)
      .slice(0, 3);

    if (tickers.length === 0) {
      return NextResponse.json({ error: "비교할 종목 코드를 최소 1개 이상 입력해 주세요." }, { status: 400 });
    }

    const data = await fetchCompareStocks(tickers);
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=180, stale-while-revalidate=360" } });
  } catch (error) {
    console.error("[api/compare] 오류:", error);
    return NextResponse.json({ error: "종목 비교 데이터를 불러오지 못했습니다." }, { status: 500 });
  }
}
