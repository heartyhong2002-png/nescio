import { NextResponse } from "next/server";
import { buildRuleBasedMorningBriefing, getMorningBriefing } from "@/lib/morning-briefing";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { parseTickerList } from "@/lib/security";
import type { Persona } from "@/lib/types";

function parsePersonaParam(raw: string | null): Persona {
  if (raw === "beginner" || raw === "expert" || raw === "general") return raw;
  return "general";
}

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { ok, retryAfterMs } = rateLimit(`morning-briefing:${clientIp(request)}`, 20, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const rawTickers = searchParams.get("tickers") ?? "";
  const tickers = parseTickerList(rawTickers, 5);
  const persona = parsePersonaParam(searchParams.get("persona"));

  try {
    const briefing = await getMorningBriefing(tickers, persona);
    return NextResponse.json(briefing, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.warn("[api/morning-briefing] 예기치 못한 오류 → 룰베이스 안전 반환:", error);
    const safeFallback = buildRuleBasedMorningBriefing({
      usIndices: [],
      asiaIndices: [],
      domesticIndices: [],
      rates: [],
    });
    return NextResponse.json(safeFallback, { headers: { "Cache-Control": "no-store" } });
  }
}
