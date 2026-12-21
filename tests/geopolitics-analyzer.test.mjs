import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeGeopolitics,
  buildRuleBasedGeopoliticsBriefing,
  clearGeopoliticsCache,
  getCountryProviderChain,
  hasInformalTone,
  isValidCountryKey,
  parseCountryKey,
  VALID_GEOPOLITICS_COUNTRIES,
} from "../src/lib/geopolitics-analyzer.ts";

const SAMPLE_US_SNAPSHOT = {
  indexName: "S&P 500",
  indexValue: 6012.45,
  indexChangeRate: 0.42,
  currency: "USD",
  fxLabel: "원/달러 (USD/KRW)",
  fxValue: "1,385.50원",
  extraIndicatorLabel: "미 10년물 국채금리",
  extraIndicatorValue: "4.28%",
};

const SAMPLE_US_NEWS = [
  {
    title: "US administration outlines new semiconductor export framework",
    link: "https://example.com/reuters-chip",
    pubDate: "Mon, 07 Dec 2026 02:00:00 GMT",
    source: "Reuters",
    category: "policy",
    language: "en",
  },
  {
    title: "Federal Reserve officials signal data-dependent rate path",
    link: "https://example.com/bloomberg-fed",
    pubDate: "Mon, 07 Dec 2026 01:30:00 GMT",
    source: "Bloomberg",
    category: "leader",
    language: "en",
  },
  {
    title: "미국 통상 정책 변화에 따른 글로벌 공급망 재편 논의",
    link: "https://example.com/yna-trade",
    pubDate: "Mon, 07 Dec 2026 01:00:00 GMT",
    source: "연합뉴스",
    category: "economy",
    language: "ko",
  },
];

test("국가 코드 화이트리스트는 16개국·권역만 허용하고 비정상 입력은 차단한다", () => {
  assert.deepEqual([...VALID_GEOPOLITICS_COUNTRIES], [
    "US",
    "CN",
    "JP",
    "EU",
    "UK",
    "IN",
    "RU",
    "KR",
    "TW",
    "ME",
    "ASEAN",
    "NA",
    "LATAM",
    "AF",
    "OC",
    "CA",
  ]);

  for (const code of VALID_GEOPOLITICS_COUNTRIES) {
    assert.equal(isValidCountryKey(code), true);
    assert.equal(parseCountryKey(code.toLowerCase()), code);
    assert.equal(parseCountryKey(`  ${code}  `), code);
  }

  const invalidInputs = ["", "   ", "ALL", "DE", "FR", "NK", "US;DROP", "../etc", "us_extra", null, undefined];
  for (const bad of invalidInputs) {
    assert.equal(parseCountryKey(bad), null, `Expected invalid country to return null: ${String(bad)}`);
  }
});

test("룰베이스 폴백 리포트는 스키마 완결성, 출처 보존, 격식체 톤을 유지한다", () => {
  const briefing = buildRuleBasedGeopoliticsBriefing("US", SAMPLE_US_SNAPSHOT, SAMPLE_US_NEWS);

  assert.equal(briefing.country, "US");
  assert.equal(briefing.analysisSource, "rule");
  assert.ok(briefing.headline.length > 10);
  assert.ok(briefing.marketOverview.includes("S&P 500"));
  assert.ok(briefing.governmentPolicies.length >= 1);
  assert.ok(briefing.leadershipAndPolitics.length >= 1);
  assert.equal(briefing.marketImpact.length, 3);
  assert.equal(briefing.sources.length, 3);

  // 언론사 출처가 그대로 보존되는지 검증
  const sourceNames = briefing.sources.map((s) => s.source);
  assert.deepEqual(sourceNames, ["Reuters", "Bloomberg", "연합뉴스"]);
  assert.equal(briefing.governmentPolicies[0].source, "Reuters");
  assert.equal(briefing.leadershipAndPolitics[0].source, "Bloomberg");

  // 쩐형 말투·비속어 금지 검증
  const fullText = JSON.stringify(briefing);
  assert.equal(hasInformalTone(fullText), false);
});

test("러시아(RU) 지수 미제공(null) 시 feedNotice와 대체 지표를 안전하게 반영한다", () => {
  const ruSnapshot = {
    indexName: "러시아 증시 (MOEX)",
    indexValue: null,
    indexChangeRate: null,
    currency: "RUB",
    fxLabel: "달러/루블 (RUB/USD)",
    fxValue: "83.01 RUB",
    extraIndicatorLabel: "브렌트유 (BZ=F)",
    extraIndicatorValue: "$72.40",
    feedNotice: "서방 금융 제재로 실시간 지수 피드가 제한되어 루블 환율과 에너지 지표를 기준으로 표시합니다.",
  };

  const briefing = buildRuleBasedGeopoliticsBriefing("RU", ruSnapshot, []);
  assert.equal(briefing.country, "RU");
  assert.ok(briefing.marketOverview.includes("서방 금융 제재"));
  assert.ok(briefing.marketOverview.includes("83.01 RUB"));
  assert.ok(briefing.marketOverview.includes("$72.40"));
  assert.equal(hasInformalTone(JSON.stringify(briefing)), false);
});

test("AI 응답에 비격식·쩐형 말투가 포함되면 폐기하고 격식체 룰베이스로 폴백한다", async () => {
  clearGeopoliticsCache();
  const informalPayload = JSON.stringify({
    headline: "형이야! 미국 관세 대박 터졌다 ㅋㅋ",
    marketOverview: "존나 흔들리는 중이야.",
    governmentPolicies: [
      { title: "관세", detail: "미쳤다", affectedSectors: ["반도체"], source: "Reuters" },
    ],
    leadershipAndPolitics: [
      { actorOrIssue: "연준", statusSummary: "금리 동결", balancedContext: "찬반 있음", source: "Bloomberg" },
    ],
    marketImpact: ["1", "2", "3"],
  });

  const result = await analyzeGeopolitics("US", SAMPLE_US_SNAPSHOT, SAMPLE_US_NEWS, {
    bypassCache: true,
    llmCaller: async () => ({ raw: informalPayload, provider: "mock-informal" }),
  });

  assert.equal(result.analysisSource, "rule");
  assert.equal(hasInformalTone(JSON.stringify(result)), false);
});

test("동일 국가 동시 요청은 in-flight deduplication으로 1회만 호출되고 이후 60분 캐시에 적중한다", async () => {
  clearGeopoliticsCache();
  let callCount = 0;

  const validAiPayload = JSON.stringify({
    headline: "미국은 반도체 수출 규제와 통화정책 경로를 중심으로 시장 변동성이 형성되고 있습니다.",
    marketOverview:
      "S&P 500은 6,012.45(+0.42%)를 기록했으며 원/달러 환율은 1,385.50원 수준입니다. 미 10년물 국채금리는 4.28%에서 정책 기대를 반영하고 있습니다.",
    governmentPolicies: [
      {
        title: "반도체 수출 통제 프레임워크 개편",
        detail: "Reuters 보도에 따르면 미국 행정부는 신규 반도체 수출 관리 기준을 제시했습니다. 글로벌 첨단 공정 장비 및 칩 공급망의 재조정 여부가 주목됩니다.",
        affectedSectors: ["반도체", "수출주"],
        source: "Reuters",
      },
    ],
    leadershipAndPolitics: [
      {
        actorOrIssue: "연방준비제도(Fed) 통화정책 기조",
        statusSummary: "Bloomberg 보도에 따르면 연준 인사들은 경제 지표에 기반한 금리 경로를 강조했습니다.",
        balancedContext:
          "물가 안정을 우선시하는 측에서는 신중한 금리 인하 속도를 지지하는 반면, 경기 둔화를 우려하는 측에서는 선제적 완화 필요성을 제기하고 있습니다.",
        source: "Bloomberg",
      },
    ],
    marketImpact: [
      "원/달러 환율과 미 국채금리 연동성이 국내 외국인 수급의 핵심 변수입니다.",
      "한국 반도체 업종은 미국의 수출 통제 세부 예외 조항 여부에 민감하게 반응할 전망입니다.",
      "글로벌 공급망 재편 과정에서 주요 수출 기업의 설비 투자 및 원가 부담 변화가 관찰될 것입니다.",
    ],
  });

  const mockCaller = async () => {
    callCount += 1;
    await new Promise((resolve) => setTimeout(resolve, 40));
    return { raw: validAiPayload, provider: "mock-ai" };
  };

  // 5건 동시 요청 -> 1회만 호출
  const concurrent = await Promise.all(
    Array.from({ length: 5 }, () =>
      analyzeGeopolitics("US", SAMPLE_US_SNAPSHOT, SAMPLE_US_NEWS, { llmCaller: mockCaller }),
    ),
  );
  assert.equal(callCount, 1);
  assert.equal(concurrent[0].analysisSource, "ai");
  assert.equal(concurrent[0].provider, "mock-ai");
  assert.equal(concurrent[4].headline, concurrent[0].headline);

  // 캐시 적중 확인 -> 추가 호출 없음
  const cached = await analyzeGeopolitics("US", SAMPLE_US_SNAPSHOT, SAMPLE_US_NEWS, { llmCaller: mockCaller });
  assert.equal(callCount, 1);
  assert.equal(cached.generatedAt, concurrent[0].generatedAt);

  clearGeopoliticsCache();
});

test("국가별 특화 모델 라우팅 체인(CN=DeepSeek/Qwen, JP=Qwen/Gemini, KR·RU=EXAONE 우선)이 정확하다", () => {
  const cnChain = getCountryProviderChain("CN", "openai/gpt-oss-120b", "nvidia/nemotron-3.5-super-vl-120b-a12b", "gemini-3.5-flash");
  assert.equal(cnChain[0].kind, "deepseek");
  assert.equal(cnChain[1].kind, "groq");
  assert.equal(cnChain[1].model, "qwen/qwen3.8-27b");

  const jpChain = getCountryProviderChain("JP", "openai/gpt-oss-120b", "nvidia/nemotron-3.5-super-vl-120b-a12b", "gemini-3.5-flash");
  assert.equal(jpChain[0].kind, "groq");
  assert.equal(jpChain[0].model, "qwen/qwen3.8-27b");
  assert.equal(jpChain[1].kind, "nvidia");
  assert.equal(jpChain[3].model, "gemini-3.5-flash-lite");

  for (const c of ["KR", "RU"]) {
    const chain = getCountryProviderChain(c, "openai/gpt-oss-120b", "nvidia/nemotron-3.5-super-vl-120b-a12b", "gemini-3.5-flash");
    assert.equal(chain[0].kind, "exaone");
    assert.equal(chain[1].kind, "groq");
  }
});
