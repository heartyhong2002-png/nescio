import { after, NextResponse } from "next/server";
import { readSharedCache, writeSharedCache } from "@/lib/ai-shared-cache";
import {
  buildRuleBasedMorningBriefing,
  getMorningBriefing,
  resolveMarketSession,
  type MarketSession,
  type MorningBriefing,
} from "@/lib/morning-briefing";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { parseTickerList } from "@/lib/security";
import type { Persona } from "@/lib/types";

const MORNING_CACHE_TTL_MS = 30 * 60 * 1000; // 30분 fresh
const MORNING_STALE_TTL_MS = 12 * 60 * 60 * 1000; // 12시간 SWR

function parsePersonaParam(raw: string | null): Persona {
  if (raw === "beginner" || raw === "expert" || raw === "general") return raw;
  return "general";
}

function parseSessionParam(raw: string | null): MarketSession | undefined {
  if (raw === "pre" || raw === "intraday" || raw === "post") return raw;
  return undefined;
}

function morningSharedCacheKey(tickers: string[], persona: Persona, session: MarketSession): string {
  const normalized = [...new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))].slice(0, 5).sort();
  return `morning:v3-jh:${session}:${persona}:${normalized.join(",") || "default"}`;
}

async function computeAndPersistMorning(
  tickers: string[],
  persona: Persona,
  session: MarketSession,
): Promise<MorningBriefing> {
  const briefing = await getMorningBriefing(tickers, persona, session);
  if (briefing.source === "ai") {
    await writeSharedCache(morningSharedCacheKey(tickers, persona, session), briefing, {
      ttlMs: MORNING_CACHE_TTL_MS,
      staleTtlMs: MORNING_STALE_TTL_MS,
    });
  }
  return briefing;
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
  const requestedSession = parseSessionParam(searchParams.get("session"));
  const activeSession = requestedSession ?? resolveMarketSession().session;
  const key = morningSharedCacheKey(tickers, persona, activeSession);

  try {
    const cached = await readSharedCache<MorningBriefing>(key);
    if (cached) {
      if (cached.status === "stale") {
        after(() =>
          computeAndPersistMorning(tickers, persona, activeSession).catch(() => {
            /* SWR 백그라운드 갱신 실패 무시 */
          }),
        );
      }
      return NextResponse.json(cached.payload, { headers: { "Cache-Control": "no-store" } });
    }

    const briefing = await computeAndPersistMorning(tickers, persona, activeSession);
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
