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
import {
  extractTdnetStockCode,
  cleanTdnetDocumentUrl,
  classifyTdnetDisclosureCategory,
  mapTdnetRawItem,
  formatTdnetDisclosuresForPrompt,
} from "../src/lib/tdnet-disclosures.ts";
import {
  extractCnAnnouncementCode,
  classifyCnAnnouncementCategory,
  mapCnAnnouncementRow,
  formatCnAnnouncementsForPrompt,
} from "../src/lib/cn-disclosures.ts";
import {
  mapTwseDividendRow,
  formatTwseDividendForPrompt,
} from "../src/lib/twse-dividend.ts";
import {
  selectOverseasPeerTickers,
  calcRsi14FromCloses,
  extractOverseasEarningsAndEvents,
  formatOverseasSignalsForPrompt,
} from "../src/lib/overseas-signals-helpers.ts";
import {
  extractVndirectStockCode,
  normalizeVndirectRating,
  normalizeVndirectPriceToVnd,
  mapVndirectReportRow,
} from "../src/lib/vndirect-reports.ts";
import { buildLocalMediaKeywords, matchesLocalMediaArticle } from "../src/lib/local-media-feeds.ts";
import { extractUsSecTicker, describeSecFiling, buildSecFilingUrl } from "../src/lib/sec-edgar.ts";
import {
  isUsResearchTicker,
  normalizeUsBrokerName,
  normalizeUsGrade,
  mapUsUpgradeRow,
  formatUsResearchSummaryLine,
} from "../src/lib/us-wallstreet-reports.ts";
import { extractMajorMediaSiteConfig } from "../src/lib/overseas-news-helpers.ts";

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
  assert.equal(mapped.brokerName, "중우증권(中邮证券)");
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

test("extractTdnetStockCode, cleanTdnetDocumentUrl, classifyTdnetDisclosureCategory, mapTdnetRawItem이 정확히 동작한다", () => {
  assert.equal(extractTdnetStockCode("7203.T"), "7203");
  assert.equal(extractTdnetStockCode("285a.t"), "285A");
  assert.equal(extractTdnetStockCode("0700.HK"), null);
  assert.equal(extractTdnetStockCode("005930"), null);

  assert.equal(
    cleanTdnetDocumentUrl("https://webapi.yanoshin.jp/rd.php?https://www.release.tdnet.info/inbs/140120261030561115.pdf"),
    "https://www.release.tdnet.info/inbs/140120261030561115.pdf",
  );
  assert.equal(cleanTdnetDocumentUrl("invalid"), null);

  assert.equal(classifyTdnetDisclosureCategory("2027年3月期 第2四半期決算短信"), "실적(결산)");
  assert.equal(classifyTdnetDisclosureCategory("自己株式の取得に係る事項"), "자사주·주주환원");
  assert.equal(classifyTdnetDisclosureCategory("通期業績予想の修正に関するお知らせ"), "가이던스 수정");
  assert.equal(classifyTdnetDisclosureCategory("剰余金の配当に関するお知らせ"), "배당");

  const mapped = mapTdnetRawItem({
    Tdnet: {
      id: "1289650",
      pubdate: "2026-11-05 13:55:00",
      company_code: "72030",
      company_name: "トヨタ自",
      title: "2027年3月期 第2四半期（中間期）決算短信〔IFRS〕（連結)",
      document_url: "https://webapi.yanoshin.jp/rd.php?https://www.release.tdnet.info/inbs/140120261030561115.pdf",
      markets_string: "東名",
    },
  });

  assert.ok(mapped);
  assert.equal(mapped.id, "1289650");
  assert.equal(mapped.pubDate, "2026-11-05");
  assert.equal(mapped.category, "실적(결산)");
  assert.equal(mapped.documentUrl, "https://www.release.tdnet.info/inbs/140120261030561115.pdf");

  const prompt = formatTdnetDisclosuresForPrompt([mapped]);
  assert.match(prompt, /\[도쿄증권거래소\(TDnet\) 공식 적시공시\]/);
  assert.match(prompt, /\[2026-11-05\]\[실적\(결산\)\]/);
});

test("extractCnAnnouncementCode, classifyCnAnnouncementCategory, mapCnAnnouncementRow가 정확히 동작한다", () => {
  assert.equal(extractCnAnnouncementCode("600519.SS"), "600519");
  assert.equal(extractCnAnnouncementCode("300750.sz"), "300750");
  assert.equal(extractCnAnnouncementCode("0700.HK"), null);

  assert.equal(classifyCnAnnouncementCategory("分配预案", "2026年度利润分配方案"), "배당·분배");
  assert.equal(classifyCnAnnouncementCategory("董事会决议公告", "第五届董事会决议"), "이사회 결의");
  assert.equal(classifyCnAnnouncementCategory("", "2026年第三季度报告"), "실적공시");

  const mapped = mapCnAnnouncementRow(
    {
      art_code: "AN202611271832113732",
      title_ch: "贵州茅台第五届董事会2026年度第八次会议决议公告",
      notice_date: "2026-11-28 00:00:00",
      columns: [{ column_name: "分配预案" }],
    },
    "600519",
  );
  assert.ok(mapped);
  assert.equal(mapped.id, "AN202611271832113732");
  assert.equal(mapped.noticeDate, "2026-11-28");
  assert.equal(mapped.category, "배당·분배");
  assert.equal(mapped.detailUrl, "https://data.eastmoney.com/notices/detail/600519/AN202611271832113732.html");

  const prompt = formatCnAnnouncementsForPrompt([mapped]);
  assert.match(prompt, /\[중국 상장사 공식 공시\]/);
  assert.match(prompt, /\[2026-11-28\]\[배당·분배\]/);
});

test("mapTwseDividendRow 및 formatTwseDividendForPrompt가 TSMC 배당 공시를 정확히 파싱한다", () => {
  const mapped = mapTwseDividendRow({
    公司代號: "2330",
    股利年度: "115",
    "股利所屬年(季)度": "第3季",
    "決議（擬議）進度": "董事會決議",
    "董事會（擬議）股利分派日": "1151110",
    "股東配發-盈餘分配之現金股利(元/股)": "9.00000000",
    "股東配發-法定盈餘公積發放之現金(元/股)": "0.0",
    "股東配發-資本公積發放之現金(元/股)": "0.0",
    "股東配發-盈餘轉增資配股(元/股)": "0.0",
  });
  assert.ok(mapped);
  assert.equal(mapped.code, "2330");
  assert.equal(mapped.info.fiscalYear, 2026);
  assert.equal(mapped.info.periodLabel, "제3분기");
  assert.equal(mapped.info.decisionStatus, "이사회 결의");
  assert.equal(mapped.info.boardDate, "2026-11-10");
  assert.equal(mapped.info.cashDividendPerShare, 9);
  assert.equal(mapped.info.stockDividendPerShare, 0);

  const prompt = formatTwseDividendForPrompt(mapped.info);
  assert.match(prompt, /\[대만증권거래소\(TWSE\) 공식 배당 공시\]/);
  assert.match(prompt, /주당 현금배당 9 TWD/);
});

test("selectOverseasPeerTickers, calcRsi14FromCloses, formatOverseasSignalsForPrompt가 정확히 동작한다", () => {
  const peers = selectOverseasPeerTickers("2330.TW", 4);
  assert.equal(peers.length, 4);
  assert.ok(!peers.includes("2330.TW"));
  assert.ok(peers.includes("2454.TW"));

  const rising = Array.from({ length: 20 }, (_, i) => 100 + i * 2);
  const rsiHigh = calcRsi14FromCloses(rising);
  assert.equal(rsiHigh, 100);

  const summaryText = formatOverseasSignalsForPrompt({
    ticker: "7203.T",
    fetchedAt: "2026-11-30T00:00:00Z",
    isOverseas: true,
    currency: "JPY",
    investorFlow: {
      foreignerHoldRatio: "42.5%",
      foreignerNet5d: 0,
      institutionNet5d: 0,
      individualNet5d: 0,
      foreignerStreak: "500개 기관 보유",
      institutionStreak: "내부자 10.2%",
      daily: [],
      summary: "기관 보유 비중 42.5% · 최근 거래량 20일 평균 대비 1.2배",
    },
    disclosures: { items: [], summary: "" },
    consensus: {
      avgTargetPrice: 3800,
      upsidePercent: 12.5,
      recommScore: 4.2,
      reportCount: 18,
      latestReports: [],
      summary: "",
    },
    technicals: {
      currentPrice: 3380,
      high52w: 3900,
      low52w: 2500,
      position52wPercent: 62.9,
      drawdownFromHighPercent: -13.3,
      todayVolume: 20000000,
      avgVolume20d: 16500000,
      volumeRatio20d: 1.21,
      ma5: 3350,
      ma20: 3300,
      ma20Disparity: 2.4,
      rsi14: 58.2,
      summary: "거래량 20일 평균 대비 1.21배, 52주 밴드 62.9% 위치, RSI(14) 58.2",
    },
    sectorAndMacro: {
      peers: [{ ticker: "7267.T", name: "혼다", closePrice: 1500, changeRate: 1.2 }],
      peerAvgChangeRate: 1.2,
      relativeStatus: "동종 업종 전반 강세",
      macroHighlights: [{ name: "미 국채 10년물 금리", value: "4.25", changePercent: 1.5 }],
      summary: "동종 업종 전반 강세 (업종 평균 +1.2%)",
    },
    earningsAndEvents: {
      lastQuarterLabel: "2026-09-30",
      epsActual: 1.42,
      epsEstimate: 1.31,
      surprisePercent: 8.4,
      nextEarningsDate: "2027-01-29",
      exDividendDate: null,
      recentRatingActions: ["Goldman Sachs 상향(Neutral→Buy) [12-03]"],
      summary: "직전 실적(2026-09-30) EPS 1.42 (예상 1.31, 서프라이즈 +8.4%) · 다음 실적발표 예정 2027-01-29 · 최근 IB 투자의견: Goldman Sachs 상향(Neutral→Buy) [12-03]",
    },
    riskAndShort: {
      marketWarning: "TSE 시장 기준",
      creditBalanceRate: null,
      programNetBuyQty: null,
      turnoverRate: null,
      shortSellingAllowed: null,
      status: "NORMAL",
      statusLabel: "정상 범위",
      checkpoints: [],
      summary: "기술적 과열·리스크 징후 없음",
    },
  });
  assert.match(summaryText, /\[해외 6대 다차원 시그널 \(7203\.T\)\]/);
  assert.match(summaryText, /3,800엔/);
  assert.match(summaryText, /혼다 \+1\.2%/);
  assert.match(summaryText, /글로벌 매크로: 미 국채 10년물 금리 4\.25\(\+1\.5%\)/);
  assert.match(summaryText, /7\. 실적 서프라이즈·이벤트:.*서프라이즈 \+8\.4%/);

  const nowMs = new Date("2026-12-12T00:00:00Z").getTime();
  const parsedEvents = extractOverseasEarningsAndEvents(
    {
      earningsHistory: {
        history: [{ quarter: "2026-09-30", epsActual: 2.15, epsEstimate: 1.98, surprisePercent: 0.0858 }],
      },
      calendarEvents: {
        earnings: { earningsDate: [new Date("2027-02-05T00:00:00Z")] },
        exDividendDate: new Date("2026-12-28T00:00:00Z"),
      },
      upgradeDowngradeHistory: {
        history: [
          { firm: "Nomura", action: "up", fromGrade: "Neutral", toGrade: "Buy", epochGradeDate: "2026-12-01" },
          { firm: "OldFirm", action: "down", fromGrade: "Buy", toGrade: "Hold", epochGradeDate: "2026-06-01" },
        ],
      },
    },
    nowMs,
  );
  assert.equal(parsedEvents.epsActual, 2.15);
  assert.equal(parsedEvents.surprisePercent, 8.6);
  assert.equal(parsedEvents.nextEarningsDate, "2027-02-05");
  assert.equal(parsedEvents.exDividendDate, "2026-12-28");
  assert.equal(parsedEvents.recentRatingActions.length, 1);
  assert.match(parsedEvents.recentRatingActions[0], /Nomura 상향\(Neutral→Buy\)/);

  // 동남아 5개국 티커 동종 업종(Peer) 선택 검증
  assert.ok(selectOverseasPeerTickers("D05.SI", 4).includes("O39.SI"));
  assert.ok(selectOverseasPeerTickers("VIC.VN", 4).includes("FPT.VN"));
  assert.ok(selectOverseasPeerTickers("BBCA.JK", 4).includes("BBRI.JK"));
  assert.ok(selectOverseasPeerTickers("PTT.BK", 4).includes("ADVANC.BK"));
  assert.ok(selectOverseasPeerTickers("1155.KL", 4).includes("D05.SI"));
});

test("VNDIRECT 베트남 증권사 리포트 파싱 및 천 동(VND) 환산이 정확히 동작한다", () => {
  assert.equal(extractVndirectStockCode("VIC.VN"), "VIC");
  assert.equal(extractVndirectStockCode("fpt.vn"), "FPT");
  assert.equal(extractVndirectStockCode("D05.SI"), null);

  assert.equal(normalizeVndirectRating("BUY"), "매수");
  assert.equal(normalizeVndirectRating("HOLD"), "중립");
  assert.equal(normalizeVndirectRating("SELL"), "매도");

  assert.equal(normalizeVndirectPriceToVnd(117), 117000);
  assert.equal(normalizeVndirectPriceToVnd(76.7), 76700);
  assert.equal(normalizeVndirectPriceToVnd(146800), 146800);

  const mapped = mapVndirectReportRow({
    code: "VCB",
    firm: "Maybank IBG",
    type: "HOLD",
    reportDate: "2026-11-24",
    source: "BLOOMBERG",
    analyst: "Trong Thanh Quan",
    reportPrice: 52.1,
    targetPrice: 57,
  });
  assert.ok(mapped);
  assert.equal(mapped.brokerName, "메이뱅크증권(Maybank IBG)");
  assert.equal(mapped.opinion, "중립");
  assert.equal(mapped.targetPrice, 57000);
  assert.equal(mapped.writeDate, "2026-11-24");
  assert.equal(mapped.attachUrl, "https://dstock.vndirect.com.vn/tong-quan/VCB");
});

test("동남아 3자리 대문자 심볼(VIC 등) 및 미국 종합 피드 titleOnly 필터가 오탐 없이 동작한다", () => {
  const kw = buildLocalMediaKeywords("VIC.VN", "Vingroup", "Vingroup Vietnam");
  assert.equal(matchesLocalMediaArticle({ title: "Cổ phiếu VIC tăng mạnh", description: "" }, kw), true);
  assert.equal(matchesLocalMediaArticle({ title: "Customer service revenue grows", description: "victory" }, kw), false);

  const aaplKw = { exactNames: ["Apple"], tickerCode: "AAPL" };
  assert.equal(
    matchesLocalMediaArticle(
      { title: "Jaguar owner Tata Sons' board backs IPO plan", description: "competes with Apple in some areas" },
      aaplKw,
      { titleOnly: true },
    ),
    false,
  );
  assert.equal(
    matchesLocalMediaArticle(
      { title: "Apple shares rise on AI chip demand", description: "" },
      aaplKw,
      { titleOnly: true },
    ),
    true,
  );
});

test("SEC EDGAR 미국 티커 정규화, 8-K/10-K/10-Q 분류 및 공시 URL 생성이 정확히 동작한다", () => {
  assert.equal(extractUsSecTicker("AAPL"), "AAPL");
  assert.equal(extractUsSecTicker("brk.b"), "BRK-B");
  assert.equal(extractUsSecTicker("7203.T"), null);
  assert.equal(extractUsSecTicker("005930"), null);

  assert.deepEqual(describeSecFiling("10-K"), {
    title: "SEC 연차 사업보고서 (Form 10-K)",
    category: "실적/재무",
  });
  assert.deepEqual(describeSecFiling("8-K", "2.02,9.01"), {
    title: "SEC 실적 발표 수시공시 (Form 8-K · Item 2.02)",
    category: "실적/재무",
  });
  assert.deepEqual(describeSecFiling("8-K", "5.02"), {
    title: "SEC 임원·이사회·주총 결과 공시 (Form 8-K)",
    category: "지분/지배구조",
  });
  assert.equal(
    buildSecFilingUrl("0000320193", "0000320193-26-000026", "aapl-20260926.htm"),
    "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm",
  );
});

test("미국 월가 IB 리서치 파싱, 증권사 한글화 및 실적 서프라이즈 요약이 정확히 동작한다", () => {
  assert.equal(isUsResearchTicker("NVDA"), true);
  assert.equal(isUsResearchTicker("BRK.B"), true);
  assert.equal(isUsResearchTicker("2330.TW"), false);
  assert.equal(isUsResearchTicker("005930"), false);

  assert.equal(normalizeUsBrokerName("JP Morgan"), "JP모건(JP Morgan)");
  assert.equal(normalizeUsBrokerName("Goldman Sachs"), "골드만삭스(Goldman Sachs)");
  assert.equal(normalizeUsGrade("Overweight"), "매수");
  assert.equal(normalizeUsGrade("Equal-Weight"), "중립");
  assert.equal(normalizeUsGrade("Underperform"), "매도");

  const mapped = mapUsUpgradeRow(
    {
      epochGradeDate: "2026-11-04T09:04:41.000Z",
      firm: "Bernstein",
      toGrade: "Buy",
      fromGrade: "Buy",
      action: "main",
      priceTargetAction: "Raises",
      currentPriceTarget: 380,
      priorPriceTarget: 370,
    },
    "AAPL",
  );
  assert.ok(mapped);
  assert.equal(mapped.brokerName, "번스타인(Bernstein)");
  assert.equal(mapped.opinion, "매수");
  assert.equal(mapped.targetPrice, 380);
  assert.equal(mapped.prevTargetPrice, 370);
  assert.equal(mapped.writeDate, "2026-11-04");
  assert.match(mapped.title, /목표가 상향/);
  assert.match(mapped.content, /\$370 → \$380/);

  const summary = formatUsResearchSummaryLine({
    reports: [mapped],
    latestSurprise: { quarter: "2026-09", epsActual: 2.1, epsEstimate: 1.98, surprisePercent: 6.1 },
    revenueGrowthPercent: 11.7,
    earningsGrowthPercent: 14.1,
    grossMarginPercent: 48.8,
    operatingMarginPercent: 33.0,
  });
  assert.match(summary, /EPS \$2\.1 vs 예상 \$1\.98 \(\+6\.1% 서프라이즈\)/);
  assert.match(summary, /매출 성장률 \+11\.7%/);
  assert.match(summary, /영업이익률 33%/);
  assert.match(summary, /번스타인\(Bernstein\)/);
});

test("extractMajorMediaSiteConfig는 국가별 메이저 언론사 site: 타겟 쿼리를 정확히 생성한다", () => {
  const us = extractMajorMediaSiteConfig("애플 (Apple)", "AAPL");
  assert.ok(us);
  assert.match(us.query, /site:cnn\.com/);
  assert.match(us.query, /site:wsj\.com/);

  const jp = extractMajorMediaSiteConfig("도요타자동차 (Toyota)", "7203.T");
  assert.ok(jp);
  assert.match(jp.query, /site:yomiuri\.co\.jp/);
  assert.match(jp.query, /site:nikkei\.com/);
  assert.match(jp.query, /site:asahi\.com/);
  assert.match(jp.query, /site:mainichi\.jp/);

  const tw = extractMajorMediaSiteConfig("TSMC", "2330.TW");
  assert.ok(tw);
  assert.match(tw.query, /site:money\.udn\.com/);
  assert.match(tw.query, /site:ctee\.com\.tw/);
});
