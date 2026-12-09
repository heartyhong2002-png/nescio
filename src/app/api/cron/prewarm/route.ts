import { NextResponse } from "next/server";
import {
  analyzeGeopolitics,
  hasFreshGeopoliticsCache,
  VALID_GEOPOLITICS_COUNTRIES,
} from "@/lib/geopolitics-analyzer";
import {
  fetchCountryMarketSnapshot,
  fetchCountryPoliticalNews,
} from "@/lib/geopolitics-data";
import { getMorningBriefing } from "@/lib/morning-briefing";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { maskApiError } from "@/lib/security";
import { serverEnv } from "@/lib/server-env";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const BATCH_SIZE = 2;

export async function GET(request: Request) {
  const { ok, retryAfterMs } = rateLimit(`cron-prewarm:${clientIp(request)}`, 6, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청 횟수 제한을 초과했습니다." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  const cronSecret = serverEnv("CRON_SECRET")?.trim();
  if (cronSecret) {
    const authHeader = request.headers.get("authorization") ?? "";
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "인증되지 않은 워밍 요청입니다." }, { status: 401 });
    }
  }

  const startedAt = Date.now();

  try {
    const morningPromise = getMorningBriefing([])
      .then((res) => ({ ok: true, source: res.source }))
      .catch(() => ({ ok: false, source: "error" as const }));

    const countryResults: Array<{ country: string; status: "warmed" | "cached" | "failed"; source?: string }> = [];

    for (let i = 0; i < VALID_GEOPOLITICS_COUNTRIES.length; i += BATCH_SIZE) {
      const batch = VALID_GEOPOLITICS_COUNTRIES.slice(i, i + BATCH_SIZE);
      const settled = await Promise.allSettled(
        batch.map(async (country) => {
          if (hasFreshGeopoliticsCache(country)) {
            return { country, status: "cached" as const };
          }
          const [snapshot, news] = await Promise.all([
            fetchCountryMarketSnapshot(country),
            fetchCountryPoliticalNews(country, 15),
          ]);
          const briefing = await analyzeGeopolitics(country, snapshot, news);
          return {
            country,
            status: "warmed" as const,
            source: briefing.analysisSource ?? "ai",
          };
        }),
      );

      settled.forEach((result, idx) => {
        const country = batch[idx];
        if (result.status === "fulfilled") {
          countryResults.push(result.value);
        } else {
          countryResults.push({ country, status: "failed" });
        }
      });
    }

    const morning = await morningPromise;

    return NextResponse.json(
      {
        ok: true,
        elapsedMs: Date.now() - startedAt,
        morningBriefing: morning,
        geopolitics: countryResults,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = maskApiError(error, "사전 캐시 워밍 중 오류가 발생했습니다.", "api/cron/prewarm");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
