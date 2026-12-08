import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/server-env";
import { listMarketStocks } from "@/lib/krx";
import { getNewListingStocks } from "@/lib/ipo-listings";
import { searchDomesticStocksNaver } from "@/lib/naver-stock";
import { OVERSEAS_FEATURED_STOCKS, searchOverseasStocks } from "@/lib/overseas-stocks";
import { expandDomesticSearchAliases, rankStockSearchResults } from "@/lib/stock-aliases";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { maskApiError } from "@/lib/security";
import { Market, Stock } from "@/lib/types";

const MARKETS: Market[] = ["KOSPI", "KOSDAQ", "KONEX", "ETF", "ETN", "WARRANT"];

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(request?: Request) {
  if (request) {
    const { ok, retryAfterMs } = rateLimit(`stocks:${clientIp(request)}`, 30, 60_000);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }
  }

  const rawQuery = request ? (new URL(request.url).searchParams.get("q") ?? "").trim() : "";
  const query = rawQuery.slice(0, 80);

  // 검색어(?q=...)가 주어지면 KRX 전체 목록을 매번 재조회하지 않고
  // 네이버 국내 실시간 자동완성(KOSPI·KOSDAQ·ETF 전 종목) + Yahoo 해외 검색을 병렬 호출해 0.2초 내 응답한다.
  if (query) {
    try {
      const domesticAliases = expandDomesticSearchAliases(query);
      const [domesticResults, overseasResults] = await Promise.all([
        searchDomesticStocksNaver(query, domesticAliases).catch(() => [] as Stock[]),
        searchOverseasStocks(query).catch(() => [] as Stock[]),
      ]);

      const merged = new Map<string, Stock>();
      for (const item of domesticResults) merged.set(item.ticker, item);
      for (const item of overseasResults) {
        if (!merged.has(item.ticker)) merged.set(item.ticker, item);
      }

      const stocks = rankStockSearchResults(Array.from(merged.values()), query);
      return NextResponse.json({
        stocks,
        count: stocks.length,
        newListings: [],
        unavailableMarkets: [],
      });
    } catch (error) {
      const message = maskApiError(error, "종목 검색에 실패했습니다.", "api/stocks:search");
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  const key = serverEnv("KRX_AUTH_KEY");
  if (!key) {
    return NextResponse.json({ error: "종목 목록 서비스가 아직 구성되지 않았습니다." }, { status: 500 });
  }

  try {
    const [krxResults, newListingStocks] = await Promise.all([
      Promise.allSettled(MARKETS.map((market) => listMarketStocks(market, key))),
      getNewListingStocks(),
    ]);

    const stockMap = new Map<string, Stock>();

    // 1. KRX 전 영업일 거래 종목들 추가
    for (const result of krxResults) {
      if (result.status === "fulfilled") {
        for (const stock of result.value) {
          stockMap.set(stock.ticker, stock);
        }
      }
    }

    // 2. 당일/최근 신규상장 공모주 추가 (KRX에 아직 안 잡혔더라도 즉시 반영!)
    for (const newStock of newListingStocks) {
      if (!stockMap.has(newStock.ticker)) {
        stockMap.set(newStock.ticker, newStock);
      }
    }

    // 3. 미국·아시아 주요 해외 대표주 병합
    for (const overseasStock of OVERSEAS_FEATURED_STOCKS) {
      if (!stockMap.has(overseasStock.ticker)) {
        stockMap.set(overseasStock.ticker, overseasStock);
      }
    }

    const stocks = Array.from(stockMap.values()).sort((a, b) => a.name.localeCompare(b.name, "ko"));

    const unavailableMarkets = krxResults
      .map((result, index) => (result.status === "rejected" ? MARKETS[index] : null))
      .filter((market): market is Market => market !== null);

    return NextResponse.json({
      stocks,
      count: stocks.length,
      newListings: newListingStocks,
      unavailableMarkets,
    });
  } catch (error) {
    const message = maskApiError(error, "종목 목록을 불러오지 못했습니다.", "api/stocks:list");
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
