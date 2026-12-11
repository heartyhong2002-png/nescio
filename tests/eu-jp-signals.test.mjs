import test from "node:test";
import assert from "node:assert/strict";
import {
  buildEuDisclosureFeedConfig,
  classifyEuDisclosureCategory,
  parseEuDisclosureRss,
} from "../src/lib/eu-disclosures.ts";
import { parseJpMarginHtml } from "../src/lib/jp-margin.ts";
import {
  buildPeerValuationComparison,
  formatOverseasSignalsForPrompt,
} from "../src/lib/overseas-signals-helpers.ts";

test("EU disclosures config, classification, and RSS parser work for .L, .DE, .PA, .AS, .SW", () => {
  const uk = buildEuDisclosureFeedConfig("AZN.L");
  assert.ok(uk);
  assert.match(uk.url, /investegate\.co\.uk/);
  assert.equal(uk.author, "영국 RNS(Investegate)");

  const de = buildEuDisclosureFeedConfig("SAP.DE");
  assert.ok(de);
  assert.match(de.url, /eqs-news\.com/);
  assert.equal(de.author, "독일 EQS·DGAP 공시");

  assert.equal(buildEuDisclosureFeedConfig("AAPL"), null);
  assert.equal(buildEuDisclosureFeedConfig("7203.T"), null);

  assert.equal(classifyEuDisclosureCategory("Q1 2026 Financial Results"), "실적/재무");
  assert.equal(classifyEuDisclosureCategory("Transactions in Own Shares Buyback"), "자본/주주환원");
  assert.equal(classifyEuDisclosureCategory("Notification of Major Holdings"), "지분/지배구조");

  const sampleXml = `
    <rss><channel>
      <item>
        <title>FDA ODAC vote on camizestrant in breast cancer - Investegate</title>
        <link>https://www.investegate.co.uk/announcement/rns/astrazeneca/1</link>
        <pubDate>Mon, 07 Dec 2026 07:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Trading hours &amp; holidays - Euronext</title>
        <link>https://www.euronext.com/hours</link>
        <pubDate>Mon, 07 Dec 2026 07:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Share Buyback Programme Update - Investegate</title>
        <link>https://www.investegate.co.uk/announcement/rns/astrazeneca/2</link>
        <pubDate>Tue, 08 Dec 2026 07:00:00 GMT</pubDate>
      </item>
    </channel></rss>
  `;
  const parsed = parseEuDisclosureRss(sampleXml, "AZN.L", uk.author, uk.companyTerm, 5);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, "FDA ODAC vote on camizestrant in breast cancer");
  assert.equal(parsed[0].date, "2026-12-07");
  assert.equal(parsed[1].category, "자본/주주환원");
});

test("parseJpMarginHtml extracts 信用買残, 信用売残, 信用倍率 and handles missing values", () => {
  const sampleHtml = `
    <div>信用買残</span></div>
    <script>
      self.__next_f.push([1, "信用買残\\",\\"primary\\":{\\"value\\":\\"6,695,100\\",\\"move\\":\\"even\\",\\"suffix\\":\\"株\\"},\\"updateDate\\":\\"12/04\\"}"])
      self.__next_f.push([1, "信用売残\\",\\"primary\\":{\\"value\\":\\"2,166,100\\",\\"move\\":\\"even\\",\\"suffix\\":\\"株\\"},\\"updateDate\\":\\"12/04\\"}"])
      self.__next_f.push([1, "信用倍率\\",\\"primary\\":{\\"value\\":\\"3.09\\",\\"move\\":\\"even\\",\\"suffix\\":\\"倍\\"},\\"updateDate\\":\\"12/04\\"}"])
    </script>
  `;
  const margin = parseJpMarginHtml(sampleHtml);
  assert.ok(margin);
  assert.equal(margin.buyBalance, "6,695,100株");
  assert.equal(margin.sellBalance, "2,166,100株");
  assert.equal(margin.creditRatio, 3.09);
  assert.equal(margin.updateDate, "12/04");
  assert.match(margin.summary, /신용배율 3\.09배/);

  assert.equal(parseJpMarginHtml("<html>no margin data</html>"), null);
  assert.equal(
    parseJpMarginHtml(`"信用買残","primary":{"value":"---","suffix":"株"}`),
    null,
  );
});

test("buildPeerValuationComparison compares PER/PBR vs peers and renders in prompt summary", () => {
  const comparison = buildPeerValuationComparison(10.4, 1.06, [
    { ticker: "7267.T", name: "혼다", closePrice: 1500, changeRate: 1.0, per: 8.0, pbr: 0.6 },
    { ticker: "7201.T", name: "닛산", closePrice: 420, changeRate: -0.5, per: 10.0, pbr: 0.4 },
  ]);
  assert.ok(comparison);
  assert.match(comparison, /PER 10\.4배 \(업종 평균 9배 대비 \+16% 할증\)/);
  assert.match(comparison, /PBR 1\.06배 \(업종 평균 0\.5배\)/);

  const prompt = formatOverseasSignalsForPrompt({
    ticker: "7203.T",
    fetchedAt: "2026-12-12T00:00:00Z",
    isOverseas: true,
    currency: "JPY",
    investorFlow: {
      foreignerHoldRatio: "40%",
      foreignerNet5d: 0,
      institutionNet5d: 0,
      individualNet5d: 0,
      foreignerStreak: "500개 기관",
      institutionStreak: "내부자 10%",
      daily: [],
      summary: "신용배율 3.09배 (매수잔 6,695,100株 · 매도잔 2,166,100株, 12/04 기준)",
    },
    disclosures: { items: [], summary: "" },
    consensus: {
      avgTargetPrice: 3800,
      upsidePercent: 12.5,
      recommScore: 4.2,
      reportCount: 18,
      latestReports: [],
      summary: "평균 목표가 3,800엔",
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
      summary: "거래량 20일 평균 대비 1.21배",
    },
    sectorAndMacro: {
      peers: [{ ticker: "7267.T", name: "혼다", closePrice: 1500, changeRate: 1.0 }],
      peerAvgChangeRate: 1.0,
      relativeStatus: "동종 업종 전반 강세",
      macroHighlights: [],
      valuationComparison: comparison,
      summary: "동종 업종 전반 강세 (업종 평균 +1%)",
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
  assert.match(prompt, /상대 밸류에이션: PER 10\.4배/);
  assert.match(prompt, /신용배율 3\.09배/);
});
