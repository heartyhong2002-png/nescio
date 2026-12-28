import assert from "node:assert/strict";
import test from "node:test";
import { buildRuleBasedMorningBriefing, resolveMarketSession } from "../src/lib/morning-briefing.ts";

test("resolveMarketSession은 KST 기준으로 평일 장 전 / 장 중 / 장 후 및 주말을 정확히 구분한다", () => {
  // 2026-12-28 (월) 08:59 KST -> 2026-12-27T23:59:00Z
  assert.equal(resolveMarketSession(new Date("2026-12-27T23:59:00Z")).session, "pre");
  // 2026-12-28 (월) 09:00 KST -> 2026-12-28T00:00:00Z
  assert.equal(resolveMarketSession(new Date("2026-12-28T00:00:00Z")).session, "intraday");
  // 2026-12-28 (월) 15:29 KST -> 2026-12-28T06:29:00Z
  assert.equal(resolveMarketSession(new Date("2026-12-28T06:29:00Z")).session, "intraday");
  // 2026-12-28 (월) 15:30 KST -> 2026-12-28T06:30:00Z
  assert.equal(resolveMarketSession(new Date("2026-12-28T06:30:00Z")).session, "post");
  // 2026-12-26 (토) 12:00 KST -> 2026-12-26T03:00:00Z
  const sat = resolveMarketSession(new Date("2026-12-26T03:00:00Z"));
  assert.equal(sat.isWeekend, true);
  assert.equal(sat.session, "post");
  assert.equal(sat.label, "주말 마감 정리");
});

test("buildRuleBasedMorningBriefing은 시간대(pre/intraday/post)별로 서로 다른 제목과 본문을 생성한다", () => {
  const input = {
    usIndices: [{ name: "S&P500", close: 6000, changeRate: 0.8, source: "Yahoo" }],
    asiaIndices: [{ name: "니케이225", close: 39000, changeRate: 0.5, source: "Yahoo" }],
    domesticIndices: [{ name: "코스피", close: 2650, changeRate: 0.6, source: "Yahoo" }],
    rates: [{ code: "USD", name: "미국 달러", unit: 1, rate: 1380 }],
  };

  const pre = buildRuleBasedMorningBriefing(input, resolveMarketSession(new Date("2026-12-27T23:30:00Z")));
  const intraday = buildRuleBasedMorningBriefing(input, resolveMarketSession(new Date("2026-12-28T02:00:00Z")));
  const post = buildRuleBasedMorningBriefing(input, resolveMarketSession(new Date("2026-12-28T09:00:00Z")));

  assert.equal(pre.session, "pre");
  assert.equal(intraday.session, "intraday");
  assert.equal(post.session, "post");
  assert.notEqual(pre.greetingTitle, intraday.greetingTitle);
  assert.notEqual(intraday.greetingTitle, post.greetingTitle);
  assert.equal(pre.bulletPoints.length, 3);
  assert.equal(intraday.bulletPoints.length, 3);
  assert.equal(post.bulletPoints.length, 3);
});
