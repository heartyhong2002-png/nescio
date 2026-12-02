import test from "node:test";
import assert from "node:assert/strict";
import { mapNaverAutocompleteItems, parseNaverIndexResponse } from "../src/lib/naver-stock.ts";

test("mapNaverAutocompleteItems maps KOSDAQ/KOSPI/ETF domestic stocks and excludes non-KOR or malformed entries", () => {
  const mapped = mapNaverAutocompleteItems([
    { code: "083450", name: "GST", typeCode: "KOSDAQ", nationCode: "KOR" },
    { code: "083450", name: "GST", typeCode: "KOSDAQ", nationCode: "KOR" }, // 중복 제거
    { code: "069500", name: "KODEX 200", typeCode: "KOSPI", nationCode: "KOR" }, // ETF 자동 판별
    { code: "005930", name: "삼성전자", typeCode: "KOSPI", nationCode: "KOR" },
    { code: "AAPL.O", name: "애플", typeCode: "NASDAQ", nationCode: "USA" }, // 해외 제외
    { code: "", name: "빈코드", typeCode: "KOSPI", nationCode: "KOR" },
  ]);

  assert.equal(mapped.length, 3);
  assert.deepEqual(mapped[0], { ticker: "083450", name: "GST", market: "KOSDAQ" });
  assert.deepEqual(mapped[1], { ticker: "069500", name: "KODEX 200", market: "ETF" });
  assert.deepEqual(mapped[2], { ticker: "005930", name: "삼성전자", market: "KOSPI" });
});

test("parseNaverIndexResponse parses rising, falling, flat, and invalid domestic index payloads safely", () => {
  const rising = parseNaverIndexResponse("코스피", {
    closePrice: "5,413.29",
    fluctuationsRatio: "2.44",
    compareToPreviousPrice: { code: "2" },
    localTradedAt: "2026-12-02T10:58:00+09:00",
  });
  assert.deepEqual(rising, {
    name: "코스피",
    close: 5413.29,
    changeRate: 2.44,
    asOf: "2026-12-02T10:58:00+09:00",
    source: "Naver",
  });

  const falling = parseNaverIndexResponse("코스닥", {
    closePrice: "740.90",
    fluctuationsRatio: "1.25",
    compareToPreviousPrice: { code: "5" },
    localTradedAt: "2026-12-02T10:58:00+09:00",
  });
  assert.equal(falling?.changeRate, -1.25);

  const flat = parseNaverIndexResponse("코스피", {
    closePrice: "2,500.00",
    fluctuationsRatio: "0.00",
    compareToPreviousPrice: { code: "3" },
  });
  assert.equal(flat?.changeRate, 0);

  assert.equal(parseNaverIndexResponse("코스피", { closePrice: "0" }), null);
  assert.equal(parseNaverIndexResponse("코스피", null), null);
});
