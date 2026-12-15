import { NextResponse } from "next/server";
import { compareAnalyzeSchema } from "@/lib/api-schemas";
import {
  analyzeStockComparison,
  analyzeWatchlistBalance,
  type CompareStockInput,
} from "@/lib/compare-analyzer";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { isValidTicker, verifySameOrigin } from "@/lib/security";
import type { Market } from "@/lib/types";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

type CompareAnalyzeRequest = {
  mode?: "compare" | "balance";
  stocks?: CompareStockInput[];
  watchlist?: Array<{ ticker: string; name: string; market?: Market; sector?: string | null }>;
};

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
  }

  const { ok, retryAfterMs } = await rateLimitDistributed(`compare-analyze:${clientIp(request)}`, 15, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = compareAnalyzeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "올바른 JSON 요청 본문이 필요합니다." }, { status: 400 });
  }
  const body = parsed.data as CompareAnalyzeRequest;

  const validStocks = Array.isArray(body.stocks)
    ? body.stocks
        .filter((s) => s && isValidTicker(s.ticker) && typeof s.name === "string" && s.name.trim())
        .slice(0, 3)
    : [];
  const validWatchlist = Array.isArray(body.watchlist)
    ? body.watchlist
        .filter((s) => s && isValidTicker(s.ticker) && typeof s.name === "string" && s.name.trim())
        .slice(0, 50)
    : [];

  if (body.mode === "balance" || (validWatchlist.length > 0 && validStocks.length < 2)) {
    const balance = await analyzeWatchlistBalance(validWatchlist);
    return NextResponse.json({ balance }, { headers: { "Cache-Control": "no-store" } });
  }

  if (validStocks.length < 2 || validStocks.length > 3) {
    return NextResponse.json(
      { error: "비교할 종목은 2~3개를 전달해 주세요." },
      { status: 400 },
    );
  }

  const [comparison, balance] = await Promise.all([
    analyzeStockComparison(validStocks),
    validWatchlist.length > 0 ? analyzeWatchlistBalance(validWatchlist) : Promise.resolve(undefined),
  ]);

  return NextResponse.json(
    balance ? { comparison, balance } : { comparison },
    { headers: { "Cache-Control": "no-store" } },
  );
}
