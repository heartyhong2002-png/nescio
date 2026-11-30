import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTitleBigrams,
  jaccardSimilarity,
  preprocessAndRankNews,
  scoreNewsRelevance,
} from "../src/lib/news-preprocessor.ts";
import { verifyAndEnrichBriefing } from "../src/lib/briefing-verifier.ts";

test("Phase 1: near-duplicate news clustering collapses same-event headlines while keeping diverse causes", () => {
  const now = new Date("2026-11-30T06:00:00Z").getTime();
  const items = [
    {
      title: "삼성전자 HBM4 차세대 메모리 대규모 공급 계약 체결",
      description: "삼성전자가 차세대 HBM4 공급 계약을 체결하며 실적 개선 기대감이 커졌다.",
      link: "https://example.com/1",
      pubDate: "2026-11-30T05:30:00Z",
      source: "한국경제",
      language: "ko",
    },
    {
      title: "삼성전자 HBM4 차세대 메모리 대규모 공급 계약 임박",
      description: "동일 이슈 반복 보도",
      link: "https://example.com/2",
      pubDate: "2026-11-30T05:25:00Z",
      source: "네이버뉴스",
      language: "ko",
    },
    {
      title: "삼성전자 파운드리 2나노 수율 개선으로 신규 고객사 확보",
      description: "파운드리 부문 신규 수주 소식",
      link: "https://example.com/3",
      pubDate: "2026-11-30T04:00:00Z",
      source: "네이버뉴스",
      language: "ko",
    },
  ];

  const sim = jaccardSimilarity(buildTitleBigrams(items[0].title), buildTitleBigrams(items[1].title));
  assert.ok(sim >= 0.55, `Expected high similarity for near-duplicate titles, got ${sim}`);

  const ranked = preprocessAndRankNews(items, { koName: "삼성전자", nowMs: now });
  assert.equal(ranked.length, 2, "Near-duplicate headline should be collapsed into 1 representative");
  assert.equal(ranked[0].link, "https://example.com/1");
  assert.equal(ranked[1].link, "https://example.com/3");
});

test("Phase 1: low-signal [특징주] roundup articles are down-ranked below substantive catalyst news", () => {
  const now = new Date("2026-11-30T06:00:00Z").getTime();
  const noiseItem = {
    title: "[특징주] 삼성전자 외 5종목 관련주 강세",
    description: "장중 상승 흐름",
    link: "https://example.com/noise",
    pubDate: "2026-11-30T05:50:00Z",
    source: "네이버뉴스",
    language: "ko",
  };
  const substantiveItem = {
    title: "삼성전자 4분기 영업이익 전망치 상향 및 자사주 매입 발표",
    description: "실적 가이던스 상향과 자사주 소각 공시",
    link: "https://example.com/real",
    pubDate: "2026-11-30T05:00:00Z",
    source: "네이버뉴스",
    language: "ko",
  };

  const noiseScore = scoreNewsRelevance(noiseItem, { koName: "삼성전자", nowMs: now });
  const realScore = scoreNewsRelevance(substantiveItem, { koName: "삼성전자", nowMs: now });
  assert.ok(realScore > noiseScore, `Expected realScore (${realScore}) > noiseScore (${noiseScore})`);
});

test("Phase 1: overseas off-topic articles are filtered when >= 3 direct-mention articles exist", () => {
  const now = new Date("2026-11-30T06:00:00Z").getTime();
  const items = [
    {
      title: "Toyota Motor Q3 earnings beat forecasts on hybrid demand",
      description: "Toyota raised its full-year profit guidance.",
      link: "https://example.com/t1",
      pubDate: "2026-11-30T05:00:00Z",
      source: "Nikkei Asia",
      language: "en",
    },
    {
      title: "Toyota expands EV battery investment in Japan",
      description: "New factory announced by Toyota.",
      link: "https://example.com/t2",
      pubDate: "2026-11-30T04:00:00Z",
      source: "Yahoo Finance",
      language: "en",
    },
    {
      title: "도요타자동차 엔화 약세 속 수출 마진 개선 기대",
      description: "도요타자동차 실적 전망",
      link: "https://example.com/t3",
      pubDate: "2026-11-30T03:00:00Z",
      source: "네이버뉴스",
      language: "ko",
    },
    {
      title: "Tesla Model Y leads European EV sales in November",
      description: "Competitor update without mentioning the target company.",
      link: "https://example.com/offtopic",
      pubDate: "2026-11-30T05:30:00Z",
      source: "Yahoo Finance",
      language: "en",
    },
  ];

  const ranked = preprocessAndRankNews(items, {
    koName: "도요타자동차",
    englishName: "Toyota Motor",
    overseas: true,
    nowMs: now,
  });

  assert.equal(ranked.length, 3);
  assert.ok(!ranked.some((item) => item.link === "https://example.com/offtopic"));
});

test("Phase 2: verifyAndEnrichBriefing sanitizes newsIndices, infers evidenceType, detects ungrounded %, and attaches provenance", () => {
  const news = [
    { title: "삼성전자 실적 호조 12.5% 증가", description: "", link: "https://a", pubDate: "2026-11-30T01:00:00Z" },
    { title: "삼성전자 신규 수주 확대", description: "", link: "https://b", pubDate: "2026-11-30T02:00:00Z" },
  ];

  const rawBriefing = {
    oneLiner: "오늘 2.50% 올랐고 깜짝 99.9% 폭등설도 돌았어!",
    causes: [
      {
        id: "cause-1",
        title: "잠정 실적 공시 발표",
        impact: "high",
        summary: "전자공시에서 매출 12.5% 증가 확인",
        conclusion: "실적 호조",
        timeline: [],
        newsIndices: [0, 0, 99],
        expertOpinions: { bullish: { count: 0, summary: "" }, bearish: { count: 0, summary: "" } },
        similarCase: "",
      },
      {
        id: "cause-2",
        title: "다수 언론 수주 보도",
        impact: "medium",
        summary: "신규 수주 소식",
        conclusion: "긍정적",
        timeline: [],
        newsIndices: [0, 1],
        expertOpinions: { bullish: { count: 0, summary: "" }, bearish: { count: 0, summary: "" } },
        similarCase: "",
      },
      {
        id: "cause-3",
        title: "외국인·기관 수급 유입",
        impact: "low",
        summary: "거래량 급증 및 RSI 반등",
        conclusion: "수급 개선",
        timeline: [],
        newsIndices: [],
        expertOpinions: { bullish: { count: 0, summary: "" }, bearish: { count: 0, summary: "" } },
        similarCase: "",
      },
    ],
    aiComment: "정리 코멘트",
  };

  const { briefing, ungroundedPercentages } = verifyAndEnrichBriefing(rawBriefing, {
    rawAnalysis: "오늘 2.50% 상승, 매출 12.5% 증가.",
    price: { close: 70000, changeRate: 2.5, marketCap: 400000000000000, currency: "KRW" },
    news,
    overseas: false,
    hasPrimaryDisclosures: true,
    hasMultiSignals: true,
    verifiedAt: "2026-11-30T06:00:00.000Z",
  });

  assert.deepEqual(briefing.causes[0].newsIndices, [0], "Out-of-bounds and duplicate indices should be stripped");
  assert.equal(briefing.causes[0].evidenceType, "disclosure");
  assert.equal(briefing.causes[1].evidenceType, "multi_news");
  assert.equal(briefing.causes[2].evidenceType, "flow_technical");

  assert.deepEqual(ungroundedPercentages, ["99.9%"], "Ungrounded percentage claim should be detected");
  assert.equal(briefing.provenance?.priceSource, "KRX·KIS");
  assert.equal(briefing.provenance?.newsCount, 2);
  assert.equal(briefing.provenance?.hasPrimaryDisclosures, true);
  assert.equal(briefing.provenance?.hasMultiSignals, true);
});
