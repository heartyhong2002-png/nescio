import test from "node:test";
import assert from "node:assert/strict";

import {
  extractEastmoneyStockCode,
  normalizeChineseRating,
  mapEastmoneyReportRow,
  formatEastmoneyReportsForPrompt,
} from "../src/lib/eastmoney-reports.ts";
import {
  extractTwseStockCode,
  parseRocYearMonth,
  parseRocDate,
  mapTwseMonthlyRevenueRow,
  formatTwdRevenueKorean,
  formatTwseMonthlyRevenueForPrompt,
} from "../src/lib/twse-monthly-revenue.ts";

test("extractEastmoneyStockCode는 중국 A주(.SS/.SZ)만 6자리 코드를 추출한다", () => {
  assert.equal(extractEastmoneyStockCode("600519.SS"), "600519");
  assert.equal(extractEastmoneyStockCode("300750.sz"), "300750");
  assert.equal(extractEastmoneyStockCode("0700.HK"), null);
  assert.equal(extractEastmoneyStockCode("2330.TW"), null);
  assert.equal(extractEastmoneyStockCode("005930"), null);
});

test("normalizeChineseRating는 중국어 투자의견을 한국어 표준 레이블로 변환한다", () => {
  assert.equal(normalizeChineseRating("买入"), "매수");
  assert.equal(normalizeChineseRating("强烈推荐"), "강력 매수");
  assert.equal(normalizeChineseRating("增持"), "매수(비중확대)");
  assert.equal(normalizeChineseRating("中性"), "중립");
  assert.equal(normalizeChineseRating("减持"), "매도");
  assert.equal(normalizeChineseRating(""), "의견 미표기");
});

test("mapEastmoneyReportRow는 Eastmoney 리포트 행을 AnalystReport로 정확히 매핑한다", () => {
  const mapped = mapEastmoneyReportRow({
    title: "利润略超预期，盈利筑底企稳",
    orgSName: "中邮证券",
    publishDate: "2026-11-19 00:00:00.000",
    infoCode: "AP202611191831864270",
    emRatingName: "买入",
    indvAimPriceT: "1850.5",
    predictThisYearEps: "71.23",
    predictNextYearEps: "76.5",
    predictThisYearPe: "21.34",
    researcher: "蔡雪昱,张子健",
    stockCode: "600519",
  });

  assert.ok(mapped);
  assert.equal(mapped.nid, "AP202611191831864270");
  assert.equal(mapped.brokerName, "中邮证券");
  assert.equal(mapped.writeDate, "2026-11-19");
  assert.equal(mapped.opinion, "매수");
  assert.equal(mapped.targetPrice, 1850.5);
  assert.equal(
    mapped.attachUrl,
    "https://data.eastmoney.com/report/zw_stock.jshtml?infocode=AP202611191831864270",
  );
  assert.match(mapped.content, /71\.23 \/ 76\.50위안/);
  assert.match(mapped.content, /PER 21\.3배/);

  const prompt = formatEastmoneyReportsForPrompt([mapped]);
  assert.match(prompt, /\[중국 현지 증권사 리포트 \(Eastmoney\)\]/);
  assert.match(prompt, /목표가 1850\.5 CNY/);
});

test("extractTwseStockCode 및 ROC 날짜 변환이 정확히 동작한다", () => {
  assert.equal(extractTwseStockCode("2330.TW"), "2330");
  assert.equal(extractTwseStockCode("2317.tw"), "2317");
  assert.equal(extractTwseStockCode("8069.TWO"), null);
  assert.equal(extractTwseStockCode("7203.T"), null);

  assert.equal(parseRocYearMonth("11510"), "2026-10");
  assert.equal(parseRocYearMonth("11401"), "2025-01");
  assert.equal(parseRocYearMonth("11513"), null);

  assert.equal(parseRocDate("1151117"), "2026-11-17");
  assert.equal(parseRocDate("invalid"), null);
});

test("mapTwseMonthlyRevenueRow 및 formatTwdRevenueKorean이 TSMC 공시를 정확히 파싱한다", () => {
  const parsed = mapTwseMonthlyRevenueRow({
    出表日期: "1151117",
    資料年月: "11510",
    公司代號: "2330",
    公司名稱: "台積電",
    產業別: "半導體業",
    "營業收入-當月營收": "586890319",
    "營業收入-上月比較增減(%)": "14.65894996",
    "營業收入-去年同月增減(%)": "59.7097576",
    "累計營業收入-當月累計營收": "4485617293",
    "累計營業收入-前期比較增減(%)": "43.2904554",
    備註: "因先進製程產品需求增加所致。",
  });

  assert.ok(parsed);
  assert.equal(parsed.companyCode, "2330");
  assert.equal(parsed.yearMonth, "2026-10");
  assert.equal(parsed.reportDate, "2026-11-17");
  assert.equal(parsed.revenueThousandTwd, 586890319);
  assert.equal(parsed.momPercent, 14.7);
  assert.equal(parsed.yoyPercent, 59.7);
  assert.equal(parsed.cumulativeYoyPercent, 43.3);
  assert.equal(parsed.note, "因先進製程產品需求增加所致。");

  assert.equal(formatTwdRevenueKorean(586890319), "5,868.9억 TWD");
  assert.equal(formatTwdRevenueKorean(35000), "3,500만 TWD");

  const prompt = formatTwseMonthlyRevenueForPrompt(parsed);
  assert.match(prompt, /\[대만증권거래소\(TWSE\) 공식 월별 매출 공시\]/);
  assert.match(prompt, /2026-10/);
  assert.match(prompt, /\+59\.7%/);
});
