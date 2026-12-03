import { NextResponse } from "next/server";
import { fetchNewListings } from "@/lib/ipo-listings";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { maskApiError } from "@/lib/security";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { ok, retryAfterMs } = rateLimit(`ipos-listings:${clientIp(request)}`, 30, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  try {
    const data = await fetchNewListings();
    return NextResponse.json(data);
  } catch (error) {
    const message = maskApiError(error, "신규상장 정보를 불러오지 못했습니다.", "api/ipos/listings");
    return NextResponse.json(
      {
        upcoming: [],
        history: [],
        stats: {
          totalCount: 0,
          avgOpenReturn: "+0.0%",
          avgFirstDayReturn: "+0.0%",
          tripleCount: 0,
          doubleCount: 0,
          lossCount: 0,
        },
        error: message,
      },
      { status: 200 },
    );
  }
}
