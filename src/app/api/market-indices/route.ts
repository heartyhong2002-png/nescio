import { NextRequest, NextResponse } from "next/server";
import { getMarketIndices } from "@/lib/krx";
import { fetchDomesticIndices, fetchOverseasIndicesDebug } from "@/lib/kis";
import { getMarketComment } from "@/lib/market-comment";
import { fetchNaverDomesticIndices } from "@/lib/naver-stock";
import { fetchAsiaIndices, fetchDomesticIndicesYahooFallback, fetchEuropeIndices, fetchUsIndices } from "@/lib/overseas-indices";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { MarketIndex } from "@/lib/types";

// 지수는 AI 멘트를 기다리지 않고 먼저 반환한다. 국내 지수는 해외 지수와 분리 캐시해
// 첫 화면에서 코스피·코스닥이 0.3~0.5초 내 즉시 표시되도록 한다.
type IndexCache = { data: MarketIndex[]; expiresAt: number };
type CommentCache = { indices: MarketIndex[]; comment: string | null; expiresAt: number };
let domesticCache: IndexCache | null = null;
let domesticRequest: Promise<MarketIndex[]> | null = null;
let lastGoodDomestic: MarketIndex[] = [];
let overseasCache: IndexCache | null = null;
let overseasRequest: Promise<MarketIndex[]> | null = null;
let commentCache: CommentCache | null = null;
let commentRequest: Promise<string | null> | null = null;
const CACHE_TTL_MS = 3 * 60_000;
const PARTIAL_CACHE_TTL_MS = 15_000;

const DOMESTIC_KIS_TIMEOUT_MS = 4_200;

function withFastTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`시간 초과 (${timeoutMs}ms)`)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function loadDomesticIndices(): Promise<MarketIndex[]> {
  if (domesticCache && domesticCache.expiresAt > Date.now()) return domesticCache.data;
  if (domesticRequest) return domesticRequest;

  domesticRequest = (async () => {
    const byName = new Map<"코스피" | "코스닥", MarketIndex>();

    // 1순위: KIS(최대 2.8초 제한) + 네이버 금융 실시간 지수 병렬 호출
    // KIS가 토큰 1분 제한이나 레이트리밋으로 지연돼도 네이버 실시간 API(~0.1초)로 즉시 응답한다.
    const [kisSettled, naverSettled] = await Promise.allSettled([
      withFastTimeout(fetchDomesticIndices(), DOMESTIC_KIS_TIMEOUT_MS),
      fetchNaverDomesticIndices(),
    ]);

    if (kisSettled.status === "fulfilled") {
      for (const item of kisSettled.value) {
        if (item.name === "코스피" || item.name === "코스닥") byName.set(item.name, item);
      }
    } else {
      console.warn("[market-indices] KIS 국내지수 실패/지연 → 네이버·KRX·Yahoo 폴백:", kisSettled.reason);
    }

    if (naverSettled.status === "fulfilled") {
      for (const item of naverSettled.value) {
        if ((item.name === "코스피" || item.name === "코스닥") && !byName.has(item.name)) {
          byName.set(item.name, item);
        }
      }
    }

    // 2순위: 여전히 누락된 지수가 있으면 KRX + Yahoo(^KS11, ^KQ11) 병렬 폴백
    let missing = (["코스피", "코스닥"] as const).filter((name) => !byName.has(name));
    if (missing.length > 0) {
      const [krxSettled, yahooSettled] = await Promise.allSettled([
        getMarketIndices(),
        fetchDomesticIndicesYahooFallback([...missing]),
      ]);
      if (krxSettled.status === "fulfilled") {
        for (const item of krxSettled.value) {
          if ((item.name === "코스피" || item.name === "코스닥") && !byName.has(item.name)) {
            byName.set(item.name, item);
          }
        }
      }
      if (yahooSettled.status === "fulfilled") {
        for (const item of yahooSettled.value) {
          if ((item.name === "코스피" || item.name === "코스닥") && !byName.has(item.name)) {
            byName.set(item.name, item);
          }
        }
      }
      missing = (["코스피", "코스닥"] as const).filter((name) => !byName.has(name));
    }

    // 최후 폴백: 직전 정상 스냅샷에서 누락분 보완
    if (missing.length > 0 && lastGoodDomestic.length > 0) {
      for (const prev of lastGoodDomestic) {
        if ((prev.name === "코스피" || prev.name === "코스닥") && !byName.has(prev.name)) {
          byName.set(prev.name, prev);
        }
      }
    }

    const ordered = (["코스피", "코스닥"] as const)
      .map((name) => byName.get(name))
      .filter((item): item is MarketIndex => Boolean(item));

    if (ordered.length === 2) {
      lastGoodDomestic = ordered;
    }
    const ttl = ordered.length === 2 ? CACHE_TTL_MS : PARTIAL_CACHE_TTL_MS;
    domesticCache = { data: ordered, expiresAt: Date.now() + ttl };
    return ordered;
  })().finally(() => {
    domesticRequest = null;
  });

  return domesticRequest;
}

async function loadOverseasIndices(): Promise<MarketIndex[]> {
  if (overseasCache && overseasCache.expiresAt > Date.now()) return overseasCache.data;
  if (overseasRequest) return overseasRequest;

  overseasRequest = (async () => {
    const [us, asia, europe] = await Promise.all([
      fetchUsIndices().catch((error) => {
        console.warn("[market-indices] 미국 지수 실패, 생략:", error);
        return [] as MarketIndex[];
      }),
      fetchAsiaIndices().catch((error) => {
        console.warn("[market-indices] 아시아 지수 실패, 생략:", error);
        return [] as MarketIndex[];
      }),
      fetchEuropeIndices().catch((error) => {
        console.warn("[market-indices] 유럽 지수 실패, 생략:", error);
        return [] as MarketIndex[];
      }),
    ]);
    const data = [...us, ...asia, ...europe];
    overseasCache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
    return data;
  })().finally(() => {
    overseasRequest = null;
  });

  return overseasRequest;
}

async function loadIndices(): Promise<MarketIndex[]> {
  const [domestic, overseas] = await Promise.all([loadDomesticIndices(), loadOverseasIndices()]);
  return [...domestic, ...overseas];
}

async function loadComment(indices: MarketIndex[]): Promise<string | null> {
  if (commentCache && commentCache.expiresAt > Date.now()) return commentCache.comment;
  if (commentRequest) return commentRequest;
  commentRequest = getMarketComment(indices)
    .then((comment) => {
      commentCache = { indices, comment, expiresAt: Date.now() + CACHE_TTL_MS };
      return comment;
    })
    .finally(() => { commentRequest = null; });
  return commentRequest;
}

export async function GET(request: NextRequest) {
  const { ok, retryAfterMs } = rateLimit(`market-indices:${clientIp(request)}`, 60, 60_000);
  if (!ok) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
    );
  }

  // 기존 디버그 경로와 기본 { indices, comment } 응답은 유지한다.
  if (request.nextUrl.searchParams.get("debug") === "1") {
    const debug = await fetchOverseasIndicesDebug();
    return NextResponse.json({ debug });
  }
  const phase = request.nextUrl.searchParams.get("phase");
  if (phase === "domestic") {
    const indices = await loadDomesticIndices();
    return NextResponse.json({ indices });
  }
  if (phase === "overseas") {
    const indices = await loadOverseasIndices();
    return NextResponse.json({ indices });
  }
  const indices = await loadIndices();
  if (phase === "indices") return NextResponse.json({ indices });
  const comment = await loadComment(indices);
  if (phase === "comment") return NextResponse.json({ comment });
  return NextResponse.json({ indices, comment });
}
