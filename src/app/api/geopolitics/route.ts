import { NextResponse } from "next/server";
import {
  analyzeGeopolitics,
  COUNTRY_META,
  CountryKey,
  parseCountryKey,
  VALID_GEOPOLITICS_COUNTRIES,
} from "@/lib/geopolitics-analyzer";
import {
  fetchCountryMarketSnapshot,
  fetchCountryPoliticalNews,
} from "@/lib/geopolitics-data";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { maskApiError } from "@/lib/security";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

const RATE_LIMIT_PER_MIN = 15;
const RATE_LIMIT_WINDOW_MS = 60_000;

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
    const [snapshot, news] = await Promise.all([
      fetchCountryMarketSnapshot(country),
      fetchCountryPoliticalNews(country, 15),
    ]);

    const briefing = await analyzeGeopolitics(country, snapshot, news);

    return NextResponse.json(
      {
        country,
        meta: COUNTRY_META[country],
        supportedCountries: VALID_GEOPOLITICS_COUNTRIES.map((code) => COUNTRY_META[code]),
        snapshot,
        briefing,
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
