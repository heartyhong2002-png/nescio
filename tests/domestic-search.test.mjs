import test from "node:test";
import assert from "node:assert/strict";
import {
  mapNaverAutocompleteItems,
  mapNaverOverseasAutocompleteItems,
  parseNaverIndexResponse,
} from "../src/lib/naver-stock.ts";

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

test("mapNaverOverseasAutocompleteItems maps US, Japan, China, HK, Vietnam Korean search items and skips CNY duplicates", () => {
  const mapped = mapNaverOverseasAutocompleteItems([
    { code: "005930", name: "삼성전자", typeCode: "KOSPI", nationCode: "KOR" },
    { code: "SBUX", reutersCode: "SBUX.O", name: "스타벅스", typeCode: "NASDAQ", nationCode: "USA" },
    { code: "BRK B", reutersCode: "BRKb", name: "버크셔 해서웨이 Class B", typeCode: "NYSE", nationCode: "USA" },
    { code: "7267", reutersCode: "7267.T", name: "혼다자동차", typeCode: "TOKYO", nationCode: "JPN" },
    { code: "600519", reutersCode: "600519.SS", name: "귀주모태주", typeCode: "SHANGHAI", nationCode: "CHN" },
    { code: "00700", reutersCode: "0700.HK", name: "텐센트", typeCode: "HONG_KONG", nationCode: "HKG" },
    { code: "80700", reutersCode: "80700.HK", name: "텐센트 (CNY)", typeCode: "HONG_KONG", nationCode: "HKG" },
    { code: "VNM", reutersCode: "VNM.HM", name: "비나밀크", typeCode: "HOCHIMINH", nationCode: "VNM" },
  ]);

  assert.deepEqual(mapped, [
    { ticker: "SBUX", name: "스타벅스", market: "NASDAQ" },
    { ticker: "BRK.B", name: "버크셔 해서웨이 Class B", market: "NYSE" },
    { ticker: "7267.T", name: "혼다자동차", market: "TSE" },
    { ticker: "600519.SS", name: "귀주모태주", market: "SSE" },
    { ticker: "0700.HK", name: "텐센트", market: "HKEX" },
    { ticker: "VNM.VN", name: "비나밀크", market: "HOSE" },
  ]);
});
