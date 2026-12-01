import test from "node:test";
import assert from "node:assert/strict";
import {
  formatPriceWithUnit,
  getMarketBadgeLabel,
  isOverseasStockTicker,
  isUsStockTicker,
} from "../src/lib/format.ts";
import {
  extractEnglishSearchName,
  extractKoreanSearchName,
  extractLocalNewsConfig,
} from "../src/lib/overseas-news-helpers.ts";
import { calculateOverseasConsensusScore } from "../src/lib/consensus-types.ts";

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
  assert.equal(getMarketBadgeLabel("SGX", "D05.SI"), "🇸🇬 싱가포르");
  assert.equal(getMarketBadgeLabel("HOSE", "VIC.VN"), "🇻🇳 베트남");
  assert.equal(getMarketBadgeLabel("IDX", "BBCA.JK"), "🇮🇩 인도네시아");
  assert.equal(getMarketBadgeLabel("SET", "PTT.BK"), "🇹🇭 태국");
  assert.equal(getMarketBadgeLabel("BURSA", "1155.KL"), "🇲🇾 말레이시아");
  assert.equal(getMarketBadgeLabel("KOSPI", "005930"), "국내 주식");

  assert.equal(formatPriceWithUnit(70000, "KRW"), "70,000원");
  assert.equal(formatPriceWithUnit(3384, "JPY"), "3,384엔");
  assert.equal(formatPriceWithUnit(1472.36, "CNY"), "1,472.36위안");
  assert.equal(formatPriceWithUnit(352, "HKD"), "352 HKD");
  assert.equal(formatPriceWithUnit(2180, "TWD"), "2,180 TWD");
  assert.equal(formatPriceWithUnit(66.44, "SGD"), "66.44 SGD");
  assert.equal(formatPriceWithUnit(228700, "VND"), "228,700 VND");
  assert.equal(formatPriceWithUnit(5950, "IDR"), "5,950 IDR");
  assert.equal(formatPriceWithUnit(38.2, "THB"), "38.2 THB");
  assert.equal(formatPriceWithUnit(10.36, "MYR"), "10.36 MYR");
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

test("extractLocalNewsConfig resolves country-specific Google News RSS locales and queries", () => {
  const jp = extractLocalNewsConfig("도요타자동차 (Toyota)", "7203.T");
  assert.deepEqual(jp, {
    query: "トヨタ OR 7203",
    hl: "ja",
    gl: "JP",
    ceid: "JP:ja",
    language: "ja",
    label: "구글뉴스(일본어)",
  });

  const tw = extractLocalNewsConfig("TSMC (대만반도체)", "2330.TW");
  assert.deepEqual(tw, {
    query: "台積電 OR 2330",
    hl: "zh-TW",
    gl: "TW",
    ceid: "TW:zh-Hant",
    language: "zh-TW",
    label: "구글뉴스(대만어)",
  });

  const cn = extractLocalNewsConfig("귀주모태주 (마오타이)", "600519.SS");
  assert.deepEqual(cn, {
    query: "贵州茅台 OR 600519",
    hl: "zh-CN",
    gl: "CN",
    ceid: "CN:zh-Hans",
    language: "zh-CN",
    label: "구글뉴스(중국어)",
  });

  const hk = extractLocalNewsConfig("텐센트 (Tencent)", "0700.HK");
  assert.deepEqual(hk, {
    query: "騰訊 OR 0700",
    hl: "zh-HK",
    gl: "HK",
    ceid: "HK:zh-Hant",
    language: "zh-TW",
    label: "구글뉴스(홍콩어)",
  });

  const vn = extractLocalNewsConfig("빈그룹 (Vingroup)", "VIC.VN");
  assert.deepEqual(vn, {
    query: "Vingroup OR VIC",
    hl: "vi",
    gl: "VN",
    ceid: "VN:vi",
    language: "vi",
    label: "구글뉴스(베트남어)",
  });

  const sg = extractLocalNewsConfig("DBS그룹 (DBS Bank)", "D05.SI");
  assert.deepEqual(sg, {
    query: "DBS Group OR D05",
    hl: "en-SG",
    gl: "SG",
    ceid: "SG:en",
    language: "en",
    label: "구글뉴스(싱가포르)",
  });

  // Unmapped overseas ticker falls back to shortName + numeric code
  const unmapped = extractLocalNewsConfig("Lasertec Corp", "6920.T", "Lasertec Corp");
  assert.equal(unmapped?.query, "Lasertec Corp OR 6920");
  assert.equal(unmapped?.language, "ja");

  // Domestic ticker returns null
  assert.equal(extractLocalNewsConfig("삼성전자", "005930"), null);

  // SEA 5 markets
  assert.equal(extractLocalNewsConfig("빈그룹", "VIC.VN")?.language, "vi");
  assert.equal(extractLocalNewsConfig("PTT", "PTT.BK")?.query, "ปตท OR PTT");
  assert.equal(extractLocalNewsConfig("BCA", "BBCA.JK")?.language, "id");
  assert.equal(extractLocalNewsConfig("DBS", "D05.SI")?.hl, "en-SG");
  assert.equal(extractLocalNewsConfig("Maybank", "1155.KL")?.hl, "en-MY");

  // US stocks (AAPL, NVDA, BRK.B, SPY)
  assert.equal(isUsStockTicker("AAPL"), true);
  assert.equal(isUsStockTicker("BRK.B"), true);
  assert.equal(isOverseasStockTicker("NVDA"), true);
  assert.equal(formatPriceWithUnit(152.55, "USD"), "152.55 USD");
  assert.equal(extractKoreanSearchName("Apple", "AAPL"), "애플");
  assert.equal(extractKoreanSearchName("엔비디아 (Nvidia)", "NVDA"), "엔비디아");
  assert.equal(extractEnglishSearchName("버크셔 해서웨이", "BRK.B"), "Berkshire Hathaway");
  assert.deepEqual(extractLocalNewsConfig("엔비디아 (Nvidia)", "NVDA"), {
    hl: "en-US",
    gl: "US",
    ceid: "US:en",
    language: "en",
    label: "구글뉴스(미국)",
    query: "Nvidia OR NVDA stock",
  });
});

test("calculateOverseasConsensusScore computes weighted score from trend or recommendationKey", () => {
  const strongBuyScore = calculateOverseasConsensusScore({
    currency: "TWD",
    currentPrice: 2180,
    averageTargetPrice: 3417,
    highTargetPrice: 5000,
    lowTargetPrice: 2700,
    analystCount: 35,
    recommendationKey: "strong_buy",
    recommendationTrend: { strongBuy: 9, buy: 26, hold: 1, sell: 0, strongSell: 0 },
  });
  assert.ok(strongBuyScore >= 4.0 && strongBuyScore <= 5.0);

  const keyOnlyScore = calculateOverseasConsensusScore({
    currency: "JPY",
    currentPrice: 3384,
    averageTargetPrice: 3835,
    highTargetPrice: 4800,
    lowTargetPrice: 2930,
    analystCount: 19,
    recommendationKey: "hold",
    recommendationTrend: null,
  });
  assert.equal(keyOnlyScore, 2.5);
});
