import test from "node:test";
import assert from "node:assert/strict";
import {
  expandDomesticSearchAliases,
  matchesStockQuery,
  rankStockSearchResults,
} from "../src/lib/stock-aliases.ts";
import { resolveKoreanOverseasAliasQueries } from "../src/lib/overseas-stocks.ts";

test("expandDomesticSearchAliases는 삼전·현차·하닉 등 국내 줄임말을 정식 종목명으로 확장한다", () => {
  assert.deepEqual(expandDomesticSearchAliases("삼전"), ["삼성전자"]);
  assert.deepEqual(expandDomesticSearchAliases("현차"), ["현대차"]);
  assert.deepEqual(expandDomesticSearchAliases("하닉"), ["SK하이닉스"]);
  assert.deepEqual(expandDomesticSearchAliases("엔솔"), ["LG에너지솔루션"]);
  assert.deepEqual(expandDomesticSearchAliases("카뱅"), ["카카오뱅크"]);
  assert.deepEqual(expandDomesticSearchAliases("  Samsung "), ["삼성전자"]);
});

test("matchesStockQuery는 대소문자·공백을 무시하고 국내외 약칭과 티커를 모두 매칭한다", () => {
  const samsung = { ticker: "005930", name: "삼성전자", market: "KOSPI" };
  const hyundai = { ticker: "005380", name: "현대차", market: "KOSPI" };
  const nvda = { ticker: "NVDA", name: "엔비디아 (NVIDIA)", market: "NASDAQ" };
  const asml = { ticker: "ASML.AS", name: "ASML 홀딩 (ASML)", market: "AMS" };
  const sbux = { ticker: "SBUX", name: "스타벅스 (Starbucks)", market: "NASDAQ" };

  assert.equal(matchesStockQuery(samsung, "삼전"), true);
  assert.equal(matchesStockQuery(hyundai, "현차"), true);
  assert.equal(matchesStockQuery(nvda, "nvda"), true);
  assert.equal(matchesStockQuery(nvda, "NvDa"), true);
  assert.equal(matchesStockQuery(nvda, "엔비"), true);
  assert.equal(matchesStockQuery(asml, "asml.as"), true);
  assert.equal(matchesStockQuery(asml, "아스믈"), true);
  assert.equal(matchesStockQuery(sbux, "스벅"), true);
});

test("rankStockSearchResults는 정확한 티커·별칭 정식 종목을 파생 ETF보다 우선 정렬한다", () => {
  const rankedDomestic = rankStockSearchResults(
    [
      { ticker: "0162Z0", name: "RISE 삼성전자SK하이닉스채권혼합50", market: "ETF" },
      { ticker: "005930", name: "삼성전자", market: "KOSPI" },
    ],
    "삼전",
  );
  assert.equal(rankedDomestic[0].ticker, "005930");

  const rankedOverseas = rankStockSearchResults(
    [
      { ticker: "NVDL", name: "GraniteShares 2x Long NVDA Daily ETF", market: "NASDAQ" },
      { ticker: "NVDA", name: "엔비디아 (NVIDIA)", market: "NASDAQ" },
    ],
    "nvda",
  );
  assert.equal(rankedOverseas[0].ticker, "NVDA");
});

test("resolveKoreanOverseasAliasQueries는 해외 줄임말을 영문 Yahoo 검색어로 확장한다", () => {
  assert.ok(resolveKoreanOverseasAliasQueries("엔비").includes("NVIDIA"));
  assert.ok(resolveKoreanOverseasAliasQueries("스벅").includes("Starbucks"));
  assert.ok(resolveKoreanOverseasAliasQueries("소뱅").includes("SoftBank"));
  assert.ok(resolveKoreanOverseasAliasQueries("아스믈").includes("ASML"));
});
