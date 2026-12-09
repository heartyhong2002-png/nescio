import test from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_QUIZZES,
  findGlossaryEntry,
  getDailyQuiz,
  GLOSSARY_ENTRIES,
  tokenizeGlossaryText,
} from "../src/lib/glossary.ts";
import {
  buildRuleBasedComparison,
  buildRuleBasedWatchlistBalance,
  classifyStockRegion,
  computeWatchlistDistribution,
} from "../src/lib/compare-analyzer.ts";
import {
  buildRuleBasedMorningBriefing,
  inferMarketMood,
  parseKoreanMorningBriefing,
} from "../src/lib/morning-briefing.ts";

test("glossary contains >= 35 terms and tokenizeGlossaryText matches terms with ASCII boundary safety", () => {
  assert.ok(GLOSSARY_ENTRIES.length >= 35, `Expected >= 35 glossary terms, got ${GLOSSARY_ENTRIES.length}`);
  assert.equal(findGlossaryEntry("PER")?.term, "PER");
  assert.equal(findGlossaryEntry("주가수익비율")?.term, "PER");
  assert.equal(findGlossaryEntry("8-K")?.term, "8-K");

  const segments = tokenizeGlossaryText("엔비디아의 PER이 높지만 어닝 서프라이즈로 SUPER 모멘텀을 보였어요.");
  const matchedTerms = segments.filter((s) => s.type === "term").map((s) => s.entry?.term);
  assert.ok(matchedTerms.includes("PER"));
  assert.ok(matchedTerms.includes("어닝 서프라이즈"));
  assert.ok(matchedTerms.includes("모멘텀"));
  // "SUPER" 내부의 "PER"은 오탐되지 않아야 함
  assert.equal(matchedTerms.filter((t) => t === "PER").length, 1);
});

test("daily quizzes contain >= 15 questions and rotate deterministically by date", () => {
  assert.ok(DAILY_QUIZZES.length >= 15, `Expected >= 15 quizzes, got ${DAILY_QUIZZES.length}`);
  const day1 = getDailyQuiz("2026-12-01");
  const day2 = getDailyQuiz("2026-12-02");
  const day1Repeat = getDailyQuiz("2026-12-01");
  assert.equal(day1.id, day1Repeat.id);
  assert.notEqual(day1.id, day2.id);
  assert.equal(day1.options.length, 4);
  assert.ok(day1.answerIndex >= 0 && day1.answerIndex <= 3);
  assert.ok(day1.explanation.length > 10);
});

test("computeWatchlistDistribution and buildRuleBasedWatchlistBalance detect >= 60% concentration", () => {
  assert.equal(classifyStockRegion({ ticker: "NVDA", market: "NASDAQ" }), "US");
  assert.equal(classifyStockRegion({ ticker: "005930", market: "KOSPI" }), "KR");
  assert.equal(classifyStockRegion({ ticker: "7203.T", market: "TSE" }), "JP");
  assert.equal(classifyStockRegion({ ticker: "2330.TW", market: "TWSE" }), "TW");
  assert.equal(classifyStockRegion({ ticker: "VIC.VN", market: "HOSE" }), "SEA");

  const concentrated = buildRuleBasedWatchlistBalance([
    { ticker: "NVDA", name: "엔비디아", market: "NASDAQ" },
    { ticker: "AAPL", name: "애플", market: "NASDAQ" },
    { ticker: "MSFT", name: "마이크로소프트", market: "NASDAQ" },
    { ticker: "005930", name: "삼성전자", market: "KOSPI" },
  ]);
  assert.equal(concentrated.totalCount, 4);
  assert.equal(concentrated.isConcentrated, true);
  assert.ok(concentrated.concentrationAlert?.includes("75%"));
  assert.ok(concentrated.advice.length >= 2);

  const balanced = computeWatchlistDistribution([
    { ticker: "005930", name: "삼성전자", market: "KOSPI" },
    { ticker: "AAPL", name: "애플", market: "NASDAQ" },
    { ticker: "7203.T", name: "도요타", market: "TSE" },
    { ticker: "D05.SI", name: "DBS", market: "SGX" },
  ]);
  assert.equal(balanced.isConcentrated, false);
  assert.equal(balanced.concentrationAlert, null);
});

test("buildRuleBasedComparison returns structured 2~3 stock comparison without buy/sell directives", () => {
  const result = buildRuleBasedComparison([
    { name: "엔비디아", ticker: "NVDA", market: "NASDAQ", currency: "USD", currentPrice: 152.55, per: 48.2, pbr: 32.1, dividendYield: 0.03, targetUpsidePercent: 58.8 },
    { name: "삼성전자", ticker: "005930", market: "KOSPI", currency: "KRW", currentPrice: 58400, per: 11.2, pbr: 1.05, dividendYield: 2.6, targetUpsidePercent: 25.0 },
  ]);
  assert.equal(result.source, "rule");
  assert.ok(result.headline.length > 5);
  assert.ok(result.summary.includes("매수·매도 권유가 아닙니다"));
  assert.equal(result.highlights.length, 2);
});

test("inferMarketMood and buildRuleBasedMorningBriefing handle bullish/bearish/mixed and empty fallbacks safely", () => {
  assert.equal(
    inferMarketMood([
      { name: "S&P500", close: 6000, changeRate: 0.85 },
      { name: "나스닥", close: 19200, changeRate: 1.32 },
    ]),
    "bullish",
  );
  assert.equal(
    inferMarketMood([
      { name: "S&P500", close: 5800, changeRate: -0.95 },
      { name: "나스닥", close: 18500, changeRate: -1.4 },
    ]),
    "bearish",
  );

  const briefing = buildRuleBasedMorningBriefing({
    usIndices: [{ name: "S&P500", close: 6000, changeRate: 0.85 }],
    asiaIndices: [{ name: "니케이225", close: 39000, changeRate: 0.5 }],
    domesticIndices: [{ name: "코스피", close: 2550, changeRate: 0.4 }],
    rates: [{ code: "USD", name: "미국 달러", unit: 1, rate: 1395, ttb: null, tts: null }],
    watchlistQuotes: [{ ticker: "NVDA", close: 152.55, changeRate: 2.1, currency: "USD" }],
  });
  assert.equal(briefing.marketMood, "bullish");
  assert.equal(briefing.bulletPoints.length, 3);
  assert.ok(briefing.personalizedNote?.includes("NVDA"));

  // 외부 API 전체 실패(빈 배열) 시에도 예외 없이 3줄 반환
  const emptySafe = buildRuleBasedMorningBriefing({
    usIndices: [],
    asiaIndices: [],
    domesticIndices: [],
    rates: [],
  });
  assert.equal(emptySafe.bulletPoints.length, 3);
  assert.equal(emptySafe.marketMood, "mixed");

  // 영어 JSON 응답은 거부(null)하고, 한국어 JSON 응답은 정상 채택해야 한다
  const englishJson = JSON.stringify({
    greetingTitle: "Good Morning Global Market Briefing",
    bulletPoints: [
      "US stocks closed mixed overnight with S&P 500 up.",
      "USD/KRW exchange rate remained steady.",
      "Watch Korean chipmakers at market open.",
    ],
    personalizedNote: "Check NVDA price movement.",
  });
  assert.equal(parseKoreanMorningBriefing(englishJson, briefing), null);

  const koreanJson = JSON.stringify({
    greetingTitle: "오늘 아침 글로벌 증시 1분 요약",
    bulletPoints: [
      "간밤 미국 증시는 기술주 중심으로 강세 마감했어요.",
      "원/달러 환율은 1,395원 선에서 안정적인 흐름을 보였어요.",
      "오늘 국내 장에서는 반도체 업종 수급을 주목해 보세요.",
    ],
    personalizedNote: "관심종목 NVDA의 상승 흐름을 함께 살펴보세요.",
  });
  const accepted = parseKoreanMorningBriefing(koreanJson, briefing);
  assert.ok(accepted);
  assert.equal(accepted.source, "ai");
  assert.equal(accepted.greetingTitle, "오늘 아침 글로벌 증시 1분 요약");
});
