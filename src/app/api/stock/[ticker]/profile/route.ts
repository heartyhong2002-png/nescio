import { NextResponse } from "next/server";
import { getCompanyProfile } from "@/lib/company-profile";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isValidTicker } from "@/lib/security";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ ticker: string }> }) {
  try {
    const ip = clientIp(request);
    const { ok, retryAfterMs } = rateLimit(`company-profile:${ip}`, 30, 60_000);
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

    const { searchParams } = new URL(request.url);
    const name = searchParams.get("name")?.trim().slice(0, 100) || undefined;

    const data = await getCompanyProfile(cleaned, name);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (error) {
    console.error("[api/stock/profile] 오류:", error);
    return NextResponse.json({ error: "기업 개요 정보를 불러오지 못했습니다." }, { status: 500 });
  }
}
