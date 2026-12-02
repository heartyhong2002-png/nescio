import test from "node:test";
import assert from "node:assert/strict";

import { getValueChainNodes, VALUE_CHAIN_MAP } from "../src/lib/value-chain.ts";
import {
  MACRO_EVENTS_2026_2027,
  calculateDDay,
  mergeAndSortCalendarEvents,
} from "../src/lib/calendar-events.ts";
import { calcReturnPercentFromPoints } from "../src/lib/compare-data.ts";

test("VALUE_CHAIN_MAP 및 getValueChainNodes는 앵커·역방향 노드를 국경 없이 조회한다", () => {
  assert.ok(VALUE_CHAIN_MAP.length >= 5);

  // 앵커 조회 (NVDA)
  const nvda = getValueChainNodes("nvda", 6);
  assert.equal(nvda.ticker, "NVDA");
  assert.equal(nvda.themeLabel, "글로벌 AI 반도체 공급망");
  assert.equal(nvda.nodes.length, 6);
  assert.equal(nvda.nodes[0].ticker, "2330.TW");
  assert.ok(nvda.nodes.some((n) => n.ticker === "000660"));
  assert.ok(nvda.nodes.some((n) => n.ticker === "8035.T"));

  // 역방향 조회 (2330.TW -> 앵커 NVDA 포함)
  const tsmc = getValueChainNodes("2330.TW", 6);
  assert.equal(tsmc.themeLabel, "글로벌 AI 반도체 공급망");
  assert.equal(tsmc.nodes[0].ticker, "NVDA");
  assert.ok(!tsmc.nodes.some((n) => n.ticker === "2330.TW"));

  // 미등록 티커 -> 빈 배열
  const unknown = getValueChainNodes("ZZZZ", 6);
  assert.deepEqual(unknown, { ticker: "ZZZZ", themeLabel: null, nodes: [] });
});

test("calculateDDay 및 mergeAndSortCalendarEvents는 오늘 기준 D-Day를 계산해 오름차순 정렬·필터링한다", () => {
  assert.ok(MACRO_EVENTS_2026_2027.length >= 8);
  assert.equal(calculateDDay("2026-12-16", "2026-12-02"), 14);
  assert.equal(calculateDDay("2026-12-02", "2026-12-02"), 0);
  assert.equal(calculateDDay("2026-12-01", "2026-12-02"), -1);

  const merged = mergeAndSortCalendarEvents(
    [
      { id: "past", date: "2026-11-30", category: "dividend", title: "지난 배당락", subtitle: "" },
      { id: "fomc", date: "2026-12-16", category: "macro", title: "12월 FOMC", subtitle: "" },
      { id: "nvda-ex", date: "2026-12-02", category: "dividend", title: "NVDA 배당락", subtitle: "", ticker: "NVDA" },
      { id: "aapl-earn", date: "2027-01-28", category: "earnings", title: "AAPL 실적", subtitle: "", ticker: "AAPL" },
    ],
    "2026-12-02",
  );

  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, "nvda-ex");
  assert.equal(merged[0].dDay, 0);
  assert.equal(merged[1].id, "fomc");
  assert.equal(merged[1].dDay, 14);
  assert.equal(merged[2].id, "aapl-earn");
  assert.equal(merged[2].dDay, 57);
});

test("calcReturnPercentFromPoints는 기간 수익률(%)을 정확히 계산하고 빈 데이터는 null을 반환한다", () => {
  assert.equal(
    calcReturnPercentFromPoints([
      { date: "20261101", close: 100 },
      { date: "20261115", close: 112.5 },
      { date: "20261130", close: 125.45 },
    ]),
    25.45,
  );
  assert.equal(
    calcReturnPercentFromPoints([
      { date: "20261101", close: 200 },
      { date: "20261130", close: 170 },
    ]),
    -15,
  );
  assert.equal(calcReturnPercentFromPoints([{ date: "20261130", close: 100 }]), null);
  assert.equal(calcReturnPercentFromPoints([]), null);
});
