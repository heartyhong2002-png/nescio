import assert from "node:assert/strict";
import test from "node:test";
import { crossVerifyBriefing, parseCrossVerifyJson } from "../src/lib/briefing-cross-verifier.ts";

test("parseCrossVerifyJson은 정상/코드펜스/불량 JSON을 안전하게 처리한다", () => {
  const pass = parseCrossVerifyJson(
    '```json\n{"verdict":"pass","unsupportedClaims":[],"hasInvestmentAdvice":false,"shortNote":"사실 부합"}\n```',
    "llama.cpp:local",
  );
  assert.ok(pass);
  assert.equal(pass.verdict, "pass");
  assert.equal(pass.hasInvestmentAdvice, false);
  assert.equal(pass.verifierProvider, "llama.cpp:local");

  const warn = parseCrossVerifyJson(
    '{"verdict":"warn","unsupportedClaims":["영업이익 35% 급락"],"hasInvestmentAdvice":true,"shortNote":"근거 부족"}',
    "gemini:gemini-3.5-flash-lite",
  );
  assert.ok(warn);
  assert.equal(warn.verdict, "warn");
  assert.deepEqual(warn.unsupportedClaims, ["영업이익 35% 급락"]);
  assert.equal(warn.hasInvestmentAdvice, true);

  assert.equal(parseCrossVerifyJson("not-json", "mock"), null);
});

test("crossVerifyBriefing은 커스텀 검증기를 호출하고 오류 시 예외 없이 null을 반환한다", async () => {
  const sampleInput = {
    stockName: "삼성전자",
    ticker: "005930",
    priceSummary: "55,000원 (-2.10%)",
    newsTitles: ["삼성전자 HBM3E 공급 우려"],
    rawAnalysis: "HBM3E 공급 우려와 외국인 순매도로 하락",
    briefing: {
      oneLiner: "오늘은 좀 밀렸어",
      aiComment: "HBM3E 우려가 컸다",
      causes: [{ id: "c1", title: "HBM3E", impact: "high", summary: "우려 확대", conclusion: "관망 필요", timeline: [], newsIndices: [0], expertOpinions: { bullish: { count: 0, summary: "" }, bearish: { count: 0, summary: "" } }, similarCase: "" }],
    },
  };

  const ok = await crossVerifyBriefing(sampleInput, {
    caller: async () => ({
      raw: '{"verdict":"pass","unsupportedClaims":[],"hasInvestmentAdvice":false,"shortNote":"이상 없음"}',
      provider: "llama.cpp:mock",
    }),
  });
  assert.ok(ok);
  assert.equal(ok.verdict, "pass");

  const failed = await crossVerifyBriefing(sampleInput, {
    caller: async () => {
      throw new Error("llama server unreachable");
    },
  });
  assert.equal(failed, null);
});
