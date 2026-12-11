import { after, NextResponse } from "next/server";
import { readSharedCache, writeSharedCache } from "@/lib/ai-shared-cache";
import {
  analyzeGeopolitics,
  COUNTRY_META,
  CountryKey,
  GeopoliticsBriefing,
  hasFreshGeopoliticsCache,
  parseCountryKey,
  VALID_GEOPOLITICS_COUNTRIES,
} from "@/lib/geopolitics-analyzer";
import {
  fetchCountryMarketSnapshot,
  fetchCountryPoliticalNews,
} from "@/lib/geopolitics-data";
import type { GeopoliticsMarketSnapshot } from "@/lib/geopolitics-types";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { maskApiError, parseTickerList } from "@/lib/security";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

const RATE_LIMIT_PER_MIN = 15;
const RATE_LIMIT_WINDOW_MS = 60_000;
const PRIORITY_PREWARM_COUNTRIES: readonly CountryKey[] = ["US", "KR", "CN", "JP"];
const GEO_CACHE_TTL_MS = 60 * 60 * 1000; // 60분 fresh
const GEO_STALE_TTL_MS = 24 * 60 * 60 * 1000; // 24시간 SWR

interface GeopoliticsCachedPayload {
  snapshot: GeopoliticsMarketSnapshot;
  briefing: GeopoliticsBriefing;
}

function geoSharedCacheKey(country: CountryKey): string {
  return `geopolitics:v1:${country}`;
}

async function computeAndPersistGeopolitics(country: CountryKey): Promise<GeopoliticsCachedPayload> {
  const [snapshot, news] = await Promise.all([
    fetchCountryMarketSnapshot(country),
    fetchCountryPoliticalNews(country, 15),
  ]);
  const briefing = await analyzeGeopolitics(country, snapshot, news);
  const payload: GeopoliticsCachedPayload = { snapshot, briefing };
  if (briefing.analysisSource !== "rule") {
    await writeSharedCache(geoSharedCacheKey(country), payload, {
      ttlMs: GEO_CACHE_TTL_MS,
      staleTtlMs: GEO_STALE_TTL_MS,
    });
  }
  return payload;
}

function buildWatchlistImpactSummary(
  country: CountryKey,
  tickers: string[],
  briefing: GeopoliticsBriefing,
): { tickers: string[]; summary: string; matchedSectors: string[] } | null {
  if (tickers.length === 0) return null;

  const meta = COUNTRY_META[country];
  const matchedSectors = Array.from(
    new Set(briefing.governmentPolicies.flatMap((p) => p.affectedSectors)),
  ).slice(0, 4);

  const sectorNote =
    matchedSectors.length > 0
      ? `주요 영향 섹터(${matchedSectors.join("·")})와 환율 변동성을 중심으로`
      : `환율·금리 및 대외 통상 변수를 중심으로`;

  const impactHint = briefing.marketImpact[0] ?? briefing.headline;
  const tickerListText = tickers.join(", ");

  return {
    tickers,
    matchedSectors,
    summary: `관심종목(${tickerListText})은 이번 ${meta.nameKo} 정세·정책 이슈의 ${sectorNote} 영향을 점검해 볼 구간입니다. ${impactHint}`,
  };
}

export async function GET(request: Request) {
  const { ok, retryAfterMs } = rateLimit(
    `geopolitics:${clientIp(request)}`,
    RATE_LIMIT_PER_MIN,
    RATE_LIMIT_WINDOW_MS,
  );
  if (!ok) {
    return NextResponse.json(
      { error: "요청 횟수 제한을 초과했습니다. 잠시 후 다시 시도해 주십시오." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const hasCountryParam = searchParams.has("country");
  const rawCountry = searchParams.get("country");
  const watchlistTickers = parseTickerList(searchParams.get("tickers"), 5);

  let country: CountryKey = "US";
  if (hasCountryParam) {
    const parsed = parseCountryKey(rawCountry);
    if (!parsed) {
      return NextResponse.json(
        {
          error: `지원하지 않는 국가 코드입니다. 허용된 국가 코드: ${VALID_GEOPOLITICS_COUNTRIES.join(", ")}`,
        },
        { status: 400 },
      );
    }
    country = parsed;
  }

  try {
    const cached = await readSharedCache<GeopoliticsCachedPayload>(geoSharedCacheKey(country));
    let snapshot: GeopoliticsMarketSnapshot;
    let briefing: GeopoliticsBriefing;

    if (cached) {
      snapshot = cached.payload.snapshot;
      briefing = cached.payload.briefing;
      if (cached.status === "stale") {
        after(() =>
          computeAndPersistGeopolitics(country).catch(() => {
            /* SWR 백그라운드 갱신 실패 무시 */
          }),
        );
      }
    } else {
      const fresh = await computeAndPersistGeopolitics(country);
      snapshot = fresh.snapshot;
      briefing = fresh.briefing;
    }

    const watchlistImpact = buildWatchlistImpactSummary(country, watchlistTickers, briefing);

    // 아직 캐시되지 않은 주요국 1곳을 응답 후 백그라운드에서 조용히 사전 워밍한다.
    const nextPrewarmTarget = PRIORITY_PREWARM_COUNTRIES.find(
      (candidate) => candidate !== country && !hasFreshGeopoliticsCache(candidate),
    );
    if (nextPrewarmTarget) {
      after(() =>
        computeAndPersistGeopolitics(nextPrewarmTarget).catch(() => {
          /* 백그라운드 워밍 실패 무시 */
        }),
      );
    }

    return NextResponse.json(
      {
        country,
        meta: COUNTRY_META[country],
        supportedCountries: VALID_GEOPOLITICS_COUNTRIES.map((code) => COUNTRY_META[code]),
        snapshot,
        briefing,
        ...(watchlistImpact ? { watchlistImpact } : {}),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = maskApiError(
      error,
      "지정학·정책 심층 분석 리포트를 생성하는 중 오류가 발생했습니다.",
      "api/geopolitics",
    );
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
