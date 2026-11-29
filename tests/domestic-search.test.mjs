import test from "node:test";
import assert from "node:assert/strict";
import { mapNaverAutocompleteItems } from "../src/lib/naver-stock.ts";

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
