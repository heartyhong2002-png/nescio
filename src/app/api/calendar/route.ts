import { NextResponse } from "next/server";
import { fetchCombinedCalendarEvents } from "@/lib/calendar-events";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ip = clientIp(request);
    const { ok, retryAfterMs } = rateLimit(`calendar:${ip}`, 30, 60_000);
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
      .slice(0, 12);

    const data = await fetchCombinedCalendarEvents(tickers);
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=7200" } });
  } catch (error) {
    console.error("[api/calendar] 오류:", error);
    return NextResponse.json({ error: "경제·종목 일정을 불러오지 못했습니다." }, { status: 500 });
  }
}
