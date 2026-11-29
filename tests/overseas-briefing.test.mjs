import test from "node:test";
import assert from "node:assert/strict";
import {
  formatPriceWithUnit,
  getMarketBadgeLabel,
  isOverseasStockTicker,
} from "../src/lib/format.ts";
import {
  extractEnglishSearchName,
  extractKoreanSearchName,
} from "../src/lib/overseas-news-helpers.ts";

test("client-safe overseas ticker helpers identify Asian markets and format currencies", () => {
  assert.equal(isOverseasStockTicker("7203.T"), true);
  assert.equal(isOverseasStockTicker("600519.ss"), true);
  assert.equal(isOverseasStockTicker("300750.SZ"), true);
  assert.equal(isOverseasStockTicker("0700.HK"), true);
  assert.equal(isOverseasStockTicker("2330.TW"), true);
  assert.equal(isOverseasStockTicker("6488.TWO"), true);
  assert.equal(isOverseasStockTicker("005930"), false);

  assert.equal(getMarketBadgeLabel("TSE", "7203.T"), "🇯🇵 도쿄");
  assert.equal(getMarketBadgeLabel("SSE", "600519.SS"), "🇨🇳 상해");
  assert.equal(getMarketBadgeLabel("SZSE", "300750.SZ"), "🇨🇳 심천");
  assert.equal(getMarketBadgeLabel("HKEX", "0700.HK"), "🇭🇰 홍콩");
  assert.equal(getMarketBadgeLabel("TWSE", "2330.TW"), "🇹🇼 대만");
  assert.equal(getMarketBadgeLabel("KOSPI", "005930"), "국내 주식");

  assert.equal(formatPriceWithUnit(70000, "KRW"), "70,000원");
  assert.equal(formatPriceWithUnit(3384, "JPY"), "3,384엔");
  assert.equal(formatPriceWithUnit(1472.36, "CNY"), "1,472.36위안");
  assert.equal(formatPriceWithUnit(352, "HKD"), "352 HKD");
  assert.equal(formatPriceWithUnit(2180, "TWD"), "2,180 TWD");
  assert.equal(formatPriceWithUnit(null, "JPY"), "—");
});

test("news-sources search name extractors resolve Korean and English queries accurately", () => {
  assert.equal(extractKoreanSearchName("도요타자동차 (Toyota)"), "도요타자동차");
  assert.equal(extractKoreanSearchName("삼성전자"), "삼성전자");
  assert.equal(extractKoreanSearchName("Nikon Corp"), "Nikon Corp");

  // GLOBAL_NAME_MAP lookup
  assert.equal(extractEnglishSearchName("도요타자동차 (Toyota)", "7203.T"), "Toyota Motor");
  assert.equal(extractEnglishSearchName("TSMC (대만반도체)", "2330.tw"), "TSMC Taiwan Semiconductor");

  // Dynamic fallback when ticker is not in GLOBAL_NAME_MAP
  assert.equal(extractEnglishSearchName("니콘 (Nikon Corp)", "7731.T"), "Nikon Corp");
  assert.equal(extractEnglishSearchName("Hon Hai Precision", "2317.TW"), "Foxconn Hon Hai");
  assert.equal(extractEnglishSearchName("Lasertec Corp", "6920.T"), "Lasertec Corp");
  assert.equal(extractEnglishSearchName("중소형국내주", "123456"), undefined);
});
