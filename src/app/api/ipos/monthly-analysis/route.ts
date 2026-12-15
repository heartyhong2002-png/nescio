import { NextResponse } from "next/server";
import { ipoMonthlySchema } from "@/lib/api-schemas";
import { requireAuth } from "@/lib/require-auth";
import { fetchNewListings } from "@/lib/ipo-listings";
import { analyzeMonthlyIpoTrend } from "@/lib/ipo-monthly-analyzer";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { maskApiError, verifySameOrigin } from "@/lib/security";

// AI 월별 분석 호출 — /api/analyze와 동일 수준으로 IP당 분당 5회 제한.
const RATE_LIMIT = { limit: 5, windowMs: 60_000 };

export const maxDuration = 60;
export const dynamic = "force-dynamic";

async function checkRateLimit(req: Request) {
  const { ok, retryAfterMs } = await rateLimitDistributed(`ipos-monthly:${clientIp(req)}`, RATE_LIMIT.limit, RATE_LIMIT.windowMs);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }
  return null;
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
  }

  const blocked = await checkRateLimit(req);
  if (blocked) return blocked;

  const auth = await requireAuth();
  if (auth.response) return auth.response;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = ipoMonthlySchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      return NextResponse.json({ error: "올바른 월 형식이 아닙니다." }, { status: 400 });
    }
    const month = parsed.data.month;

    const listingsData = await fetchNewListings();
    const allItems = [...listingsData.upcoming, ...listingsData.history];

    const targetItems =
      month === "ALL"
        ? allItems
        : allItems.filter((x) => x.listingDate.replace(/\//g, "-").startsWith(month));

    const analysis = await analyzeMonthlyIpoTrend(month, targetItems);
    return NextResponse.json({ analysis });
  } catch (error) {
    const message = maskApiError(error, "월별 분석 처리 중 오류가 발생했습니다.", "api/ipos/monthly-analysis");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const blocked = await checkRateLimit(req);
  if (blocked) return blocked;

  try {
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || "ALL";

    const listingsData = await fetchNewListings();
    const allItems = [...listingsData.upcoming, ...listingsData.history];

    const targetItems =
      month === "ALL"
        ? allItems
        : allItems.filter((x) => x.listingDate.replace(/\//g, "-").startsWith(month));

    const analysis = await analyzeMonthlyIpoTrend(month, targetItems);
    return NextResponse.json({ analysis });
  } catch (error) {
    const message = maskApiError(error, "월별 분석 처리 중 오류가 발생했습니다.", "api/ipos/monthly-analysis GET");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
