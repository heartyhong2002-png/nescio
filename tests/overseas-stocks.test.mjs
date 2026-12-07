import test from "node:test";
import assert from "node:assert/strict";
import {
  ASIA_FEATURED_STOCKS,
  EU_FEATURED_STOCKS,
  US_FEATURED_STOCKS,
  OVERSEAS_FEATURED_STOCKS,
  fromYahooTicker,
  inferCurrencyFromTicker,
  inferMarketFromTicker,
  isDomesticTicker,
  isOverseasTicker,
  isUsTicker,
  normalizeDividendYieldPercent,
  normalizeOverseasChartQuotes,
  normalizeOverseasQuoteToPrice,
  normalizeOverseasTicker,
  resolveKoreanOverseasAliasQueries,
  toYahooTicker,
} from "../src/lib/overseas-stocks.ts";
import {
  COUNTRY_FILTERS,
  formatCurrencyLabel,
  formatMarketCap,
  formatPrice,
  formatPriceWithUnit,
  getMarketBadgeLabel,
  getStockCountry,
  isUsStockTicker,
} from "../src/lib/format.ts";

test("isOverseasTicker recognizes Asian suffixes and US tickers while excluding domestic KRX tickers", () => {
  assert.equal(isOverseasTicker("7203.T"), true);
  assert.equal(isOverseasTicker("7203.t"), true);
  assert.equal(isOverseasTicker("600519.SS"), true);
  assert.equal(isOverseasTicker("300750.SZ"), true);
  assert.equal(isOverseasTicker("0700.HK"), true);
  assert.equal(isOverseasTicker("2330.TW"), true);
  assert.equal(isOverseasTicker("6488.two"), true);
  assert.equal(isOverseasTicker("D05.SI"), true);
  assert.equal(isOverseasTicker("VIC.vn"), true);
  assert.equal(isOverseasTicker("BBCA.JK"), true);
  assert.equal(isOverseasTicker("PTT.BK"), true);
  assert.equal(isOverseasTicker("1155.KL"), true);

  // 미국 주식 티커 판별
  assert.equal(isOverseasTicker("AAPL"), true);
  assert.equal(isOverseasTicker("nvda"), true);
  assert.equal(isOverseasTicker("BRK.B"), true);
  assert.equal(isOverseasTicker("SPY"), true);
  assert.equal(isUsTicker("AAPL"), true);
  assert.equal(isUsTicker("BRK.B"), true);
  assert.equal(isUsStockTicker("BRK.B"), true);
  assert.equal(isUsTicker("7203.T"), false);
  assert.equal(isUsTicker("005930"), false);

  // 국내 KRX 티커 및 빈 문자열은 false
  assert.equal(isDomesticTicker("005930"), true);
  assert.equal(isDomesticTicker("0161M0"), true);
  assert.equal(isDomesticTicker("AAPL"), false);
  assert.equal(isOverseasTicker("005930"), false);
  assert.equal(isOverseasTicker("0161M0"), false);
  assert.equal(isOverseasTicker(""), false);
});

test("toYahooTicker and fromYahooTicker convert US class shares without altering Asian suffixes", () => {
  assert.equal(toYahooTicker("BRK.B"), "BRK-B");
  assert.equal(toYahooTicker("brk.b"), "BRK-B");
  assert.equal(toYahooTicker("AAPL"), "AAPL");
  assert.equal(toYahooTicker("7203.T"), "7203.T");
  assert.equal(toYahooTicker("2330.TW"), "2330.TW");

  assert.equal(fromYahooTicker("BRK-B"), "BRK.B");
  assert.equal(fromYahooTicker("AAPL"), "AAPL");
  assert.equal(fromYahooTicker("0700.HK"), "0700.HK");
});

test("US_FEATURED_STOCKS and USD formatting work cleanly", () => {
  assert.ok(US_FEATURED_STOCKS.length >= 30);
  assert.ok(OVERSEAS_FEATURED_STOCKS.length >= US_FEATURED_STOCKS.length + ASIA_FEATURED_STOCKS.length);
  assert.equal(inferMarketFromTicker("AAPL"), "NASDAQ");
  assert.equal(inferMarketFromTicker("BRK.B"), "NYSE");
  assert.equal(inferMarketFromTicker("SPY"), "AMEX");
  assert.equal(inferCurrencyFromTicker("AAPL"), "USD");
  assert.equal(inferCurrencyFromTicker("BRK.B"), "USD");

  assert.equal(formatCurrencyLabel("USD"), "USD");
  assert.equal(formatPrice(235.456, "USD"), "235.46");
  assert.equal(formatPriceWithUnit(235.456, "USD"), "235.46 USD");
  assert.equal(formatMarketCap(3_500_000_000_000, "USD"), "3조 5,000억 USD");
  assert.equal(getStockCountry("NASDAQ", "AAPL"), "US");
  assert.equal(getStockCountry(undefined, "BRK.B"), "US");
  assert.equal(getMarketBadgeLabel("NASDAQ", "AAPL"), "🇺🇸 나스닥");
  assert.equal(getMarketBadgeLabel("NYSE", "BRK.B"), "🇺🇸 뉴욕");
  assert.equal(getMarketBadgeLabel("AMEX", "SPY"), "🇺🇸 아멕스");
});

test("inferMarketFromTicker and inferCurrencyFromTicker map exchanges and currencies accurately", () => {
  assert.equal(inferMarketFromTicker("7203.t"), "TSE");
  assert.equal(inferCurrencyFromTicker("7203.t"), "JPY");

  assert.equal(inferMarketFromTicker("600519.SS"), "SSE");
  assert.equal(inferCurrencyFromTicker("600519.SS"), "CNY");

  assert.equal(inferMarketFromTicker("300750.sz"), "SZSE");
  assert.equal(inferCurrencyFromTicker("300750.sz"), "CNY");

  assert.equal(inferMarketFromTicker("0700.HK"), "HKEX");
  assert.equal(inferCurrencyFromTicker("0700.HK"), "HKD");

  assert.equal(inferMarketFromTicker("2330.TW"), "TWSE");
  assert.equal(inferMarketFromTicker("6488.TWO"), "TWSE");
  assert.equal(inferCurrencyFromTicker("2330.TW"), "TWD");

  assert.equal(inferMarketFromTicker("D05.SI"), "SGX");
  assert.equal(inferCurrencyFromTicker("D05.SI"), "SGD");
  assert.equal(inferMarketFromTicker("VIC.VN"), "HOSE");
  assert.equal(inferCurrencyFromTicker("VIC.VN"), "VND");
  assert.equal(inferMarketFromTicker("BBCA.JK"), "IDX");
  assert.equal(inferCurrencyFromTicker("BBCA.JK"), "IDR");
  assert.equal(inferMarketFromTicker("PTT.BK"), "SET");
  assert.equal(inferCurrencyFromTicker("PTT.BK"), "THB");
  assert.equal(inferMarketFromTicker("1155.KL"), "BURSA");
  assert.equal(inferCurrencyFromTicker("1155.KL"), "MYR");

  assert.equal(inferMarketFromTicker("005930"), null);
  assert.equal(inferCurrencyFromTicker("005930"), "KRW");
  assert.equal(normalizeOverseasTicker(" 0700.hk "), "0700.HK");
});

test("ASIA_FEATURED_STOCKS covers all 5 Asian markets with valid overseas tickers", () => {
  assert.ok(ASIA_FEATURED_STOCKS.length >= 25);
  const markets = new Set(ASIA_FEATURED_STOCKS.map((s) => s.market));
  for (const market of ["TSE", "SSE", "SZSE", "HKEX", "TWSE", "SGX", "HOSE", "IDX", "SET", "BURSA"]) {
    assert.ok(markets.has(market), `missing market ${market}`);
  }
  for (const stock of ASIA_FEATURED_STOCKS) {
    assert.equal(isOverseasTicker(stock.ticker), true, `invalid ticker ${stock.ticker}`);
    assert.equal(inferMarketFromTicker(stock.ticker), stock.market);
  }
});

test("formatPrice and formatMarketCap preserve KRW compatibility and format overseas currencies cleanly", () => {
  // 기존 국내(KRW) 하위 호환
  assert.equal(formatPrice(75000), "75,000");
  assert.equal(formatPrice(75000, "KRW"), "75,000");
  assert.equal(formatPrice(null), "—");
  assert.equal(formatCurrencyLabel(), "원");
  assert.equal(formatMarketCap(450_000_000_000_000), "450조");
  assert.equal(formatMarketCap(1_234_500_000_000), "1조 2345억");

  // 해외 통화 소수점 및 단위 표기
  assert.equal(formatPrice(1472.365, "CNY"), "1,472.37");
  assert.equal(formatPrice(3384, "JPY"), "3,384");
  assert.equal(formatPrice(null, "HKD"), "—");
  assert.equal(formatCurrencyLabel("JPY"), "엔");
  assert.equal(formatCurrencyLabel("CNY"), "위안");
  assert.equal(formatCurrencyLabel("HKD"), "HKD");
  assert.equal(formatCurrencyLabel("TWD"), "TWD");

  assert.equal(formatMarketCap(39_714_800_000_000, "JPY"), "39조 7,148억 엔");
  assert.equal(formatMarketCap(998_900_000_000, "CNY"), "9,989억 위안");
  assert.equal(formatMarketCap(3_169_600_000_000, "HKD"), "3조 1,696억 HKD");
  assert.equal(formatMarketCap(56_532_600_000_000, "TWD"), "56조 5,326억 TWD");
  assert.equal(formatMarketCap(null, "JPY"), "—");
});

test("normalizeDividendYieldPercent handles both percent and ratio values safely", () => {
  assert.equal(normalizeDividendYieldPercent(2.96, 0.02961), 2.96);
  assert.equal(normalizeDividendYieldPercent(undefined, 0.0245), 2.45);
  assert.equal(normalizeDividendYieldPercent(null, 0.01305), 1.31);
  assert.equal(normalizeDividendYieldPercent(0, 0), null);
  assert.equal(normalizeDividendYieldPercent(null, null), null);
});

test("normalizeOverseasQuoteToPrice and normalizeOverseasChartQuotes defend against null/missing values", () => {
  // 빈 시세는 임의의 0 대신 null 유지
  const emptyPrice = normalizeOverseasQuoteToPrice({}, "7203.T");
  assert.deepEqual(emptyPrice, { close: null, changeRate: null, marketCap: null, currency: "JPY", source: "Yahoo" });

  // changePercent 누락 시 prevClose 대비 직접 계산
  const computed = normalizeOverseasQuoteToPrice(
    { regularMarketPrice: 110, regularMarketPreviousClose: 100, marketCap: 500_000_000_000, currency: "HKD" },
    "0700.HK",
  );
  assert.equal(computed.close, 110);
  assert.equal(computed.changeRate, 10);
  assert.equal(computed.currency, "HKD");

  // 차트 포인트에서 close가 null인 항목은 제거되고, 1일 분봉은 마지막 거래일 HHMM만 반환
  const intraday = normalizeOverseasChartQuotes(
    [
      { date: new Date("2026-11-26T00:05:00.000Z"), close: 3300, open: 3290, high: 3310, low: 3285, volume: 1000 },
      { date: new Date("2026-11-27T00:05:00.000Z"), close: null, open: null, high: null, low: null, volume: null },
      { date: new Date("2026-11-27T00:10:00.000Z"), close: 3416, open: null, high: null, low: null, volume: null },
      { date: new Date("2026-11-27T06:25:00.000Z"), close: 3384, open: 3390, high: 3395, low: 3380, volume: 5000 },
    ],
    "1일",
    "7203.T",
  );
  assert.equal(intraday.length, 2);
  assert.equal(intraday[0].date, "0910");
  assert.equal(intraday[0].open, 3416);
  assert.equal(intraday[0].volume, 0);
  assert.equal(intraday[1].date, "1525");

  // 일봉은 YYYYMMDD 오름차순 반환
  const daily = normalizeOverseasChartQuotes(
    [
      { date: new Date("2026-11-27T01:00:00.000Z"), close: 2180, open: 2145, high: 2180, low: 2135, volume: 37731063 },
      { date: new Date("2026-11-20T01:00:00.000Z"), close: 2000, open: 2035, high: 2060, low: 1970, volume: 75539460 },
      { date: new Date("2026-11-21T01:00:00.000Z"), close: null },
    ],
    "1주",
    "2330.TW",
  );
  assert.equal(daily.length, 2);
  assert.equal(daily[0].date, "20261120");
  assert.equal(daily[1].date, "20261127");
});

test("resolveKoreanOverseasAliasQueries translates Korean nicknames and whitespace-variants accurately", () => {
  assert.deepEqual(resolveKoreanOverseasAliasQueries("구글"), ["Alphabet"]);
  assert.deepEqual(resolveKoreanOverseasAliasQueries("버크셔해서웨이"), ["Berkshire Hathaway"]);
  assert.deepEqual(resolveKoreanOverseasAliasQueries("에이에스엠엘"), ["ASML"]);
  assert.deepEqual(resolveKoreanOverseasAliasQueries("유니클로"), ["Fast Retailing"]);
  assert.deepEqual(resolveKoreanOverseasAliasQueries("아"), []);
  assert.deepEqual(resolveKoreanOverseasAliasQueries("아스트라제네카"), ["AstraZeneca"]);
  assert.deepEqual(resolveKoreanOverseasAliasQueries("루이비통"), ["LVMH"]);
});

test("European 5 exchanges (.L, .DE, .PA, .AS, .SW) map to EU filter, currencies, and market badges", () => {
  assert.ok(EU_FEATURED_STOCKS.length >= 20);
  assert.ok(COUNTRY_FILTERS.some((f) => f.code === "EU" && f.label === "🇪🇺 유럽"));
  assert.ok(OVERSEAS_FEATURED_STOCKS.some((s) => s.ticker === "ASML.AS"));

  const cases = [
    { ticker: "AZN.L", market: "LSE", currency: "GBP", badge: "🇬🇧 런던" },
    { ticker: "SAP.DE", market: "XETRA", currency: "EUR", badge: "🇩🇪 프랑크푸르트" },
    { ticker: "MC.PA", market: "PAR", currency: "EUR", badge: "🇫🇷 파리" },
    { ticker: "ASML.AS", market: "AMS", currency: "EUR", badge: "🇳🇱 암스테르담" },
    { ticker: "NESN.SW", market: "SIX", currency: "CHF", badge: "🇨🇭 스위스" },
  ];

  for (const c of cases) {
    assert.equal(isOverseasTicker(c.ticker), true);
    assert.equal(isUsTicker(c.ticker), false);
    assert.equal(inferMarketFromTicker(c.ticker), c.market);
    assert.equal(inferCurrencyFromTicker(c.ticker), c.currency);
    assert.equal(getStockCountry(c.market, c.ticker), "EU");
    assert.equal(getMarketBadgeLabel(c.market, c.ticker), c.badge);
  }
});

test("GBp/GBX pence prices normalize to GBP (/ 100) while preserving marketCap and uppercase GBP", () => {
  // UK Yahoo quote returns GBp (pence): 14568 GBp -> 145.68 GBP, marketCap stays in pounds
  const azn = normalizeOverseasQuoteToPrice(
    {
      regularMarketPrice: 14568,
      regularMarketPreviousClose: 14350,
      regularMarketChangePercent: 1.52,
      marketCap: 225_938_702_336,
      currency: "GBp",
    },
    "AZN.L",
  );
  assert.equal(azn.currency, "GBP");
  assert.equal(azn.close, 145.68);
  assert.equal(azn.changeRate, 1.52);
  assert.equal(azn.marketCap, 225_938_702_336);

  // GBX variant also divides by 100
  const shel = normalizeOverseasQuoteToPrice(
    { regularMarketPrice: 2850, regularMarketPreviousClose: 2800, marketCap: 180_000_000_000, currency: "GBX" },
    "SHEL.L",
  );
  assert.equal(shel.currency, "GBP");
  assert.equal(shel.close, 28.5);

  // Uppercase GBP must NOT be divided by 100
  const gbpUpper = normalizeOverseasQuoteToPrice(
    { regularMarketPrice: 145.68, regularMarketPreviousClose: 143.5, currency: "GBP" },
    "AZN.L",
  );
  assert.equal(gbpUpper.close, 145.68);

  // Chart OHLC normalization under GBp
  const chartPoints = normalizeOverseasChartQuotes(
    [{ date: new Date("2026-12-04T12:00:00.000Z"), open: 14400, high: 14650, low: 14350, close: 14568, volume: 1200 }],
    "1주",
    "AZN.L",
    "GBp",
  );
  assert.equal(chartPoints.length, 1);
  assert.equal(chartPoints[0].open, 144);
  assert.equal(chartPoints[0].high, 146.5);
  assert.equal(chartPoints[0].low, 143.5);
  assert.equal(chartPoints[0].close, 145.68);

  // EUR / GBP / CHF formatting
  assert.equal(formatPriceWithUnit(145.68, "GBP"), "145.68 GBP");
  assert.equal(formatPriceWithUnit(1235, "EUR"), "1,235 EUR");
  assert.equal(formatPriceWithUnit(88.34, "CHF"), "88.34 CHF");
  assert.equal(formatMarketCap(225_900_000_000, "GBP"), "2,259억 GBP");
});
