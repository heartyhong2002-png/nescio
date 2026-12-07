import assert from "node:assert/strict";
import test from "node:test";
import {
  COUNTRY_KEYS,
  GEOPOLITICS_COUNTRY_META,
  RUSSIA_FEED_NOTICE,
  buildRussiaMarketSnapshot,
  dedupeGeopoliticsNews,
  normalizeCountryKey,
  parseGoogleNewsRssItems,
} from "../src/lib/geopolitics-types.ts";

test("8개 주요국 메타 매핑(US, CN, JP, EU, UK, IN, RU, KR) 및 코드 정규화가 정확하다", () => {
  assert.deepEqual(COUNTRY_KEYS, ["US", "CN", "JP", "EU", "UK", "IN", "RU", "KR"]);
  assert.equal(Object.keys(GEOPOLITICS_COUNTRY_META).length, 8);

  assert.equal(GEOPOLITICS_COUNTRY_META.US.indexTicker, "^GSPC");
  assert.equal(GEOPOLITICS_COUNTRY_META.CN.indexTicker, "000001.SS");
  assert.equal(GEOPOLITICS_COUNTRY_META.JP.indexTicker, "^N225");
  assert.equal(GEOPOLITICS_COUNTRY_META.EU.indexTicker, "^STOXX50E");
  assert.equal(GEOPOLITICS_COUNTRY_META.UK.indexTicker, "^FTSE");
  assert.equal(GEOPOLITICS_COUNTRY_META.IN.indexTicker, "^NSEI");
  assert.equal(GEOPOLITICS_COUNTRY_META.RU.indexTicker, null);
  assert.equal(GEOPOLITICS_COUNTRY_META.KR.indexName, "코스피");

  assert.equal(normalizeCountryKey("us"), "US");
  assert.equal(normalizeCountryKey(" kr "), "KR");
  assert.equal(normalizeCountryKey("XX"), null);
  assert.equal(normalizeCountryKey(null), null);
});

test("러시아(RU)는 지수 미제공 시 임의 수치 없이 indexValue: null, feedNotice, 루블·에너지 지표로 안전 반환한다", () => {
  const snapshot = buildRussiaMarketSnapshot({
    rubFxValue: 83.005,
    rubFxChangeRate: 0.12,
    brentPrice: 92.97,
    brentChangeRate: 1.46,
    naturalGasPrice: 3.522,
    naturalGasChangeRate: -1.73,
    asOf: "2026-12-07T03:00:00.000Z",
  });

  assert.equal(snapshot.country, "RU");
  assert.equal(snapshot.indexValue, null);
  assert.equal(snapshot.indexChangeRate, null);
  assert.equal(snapshot.feedNotice, RUSSIA_FEED_NOTICE);
  assert.equal(snapshot.fxLabel, "USD/RUB");
  assert.equal(snapshot.fxValue, 83.005);
  assert.equal(snapshot.extraIndicatorLabel, "브렌트유");
  assert.equal(snapshot.extraIndicatorValue, 92.97);
  assert.equal(snapshot.secondaryIndexName, "천연가스(Henry Hub)");
  assert.equal(snapshot.secondaryIndexValue, 3.522);
});

test("parseGoogleNewsRssItems는 원문 언론사(source)를 보존하고 중복된 제목 접미사를 정리한다", () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title><![CDATA[Fed signals cautious rate path amid tariff debate - Reuters]]></title>
      <link>https://news.google.com/rss/articles/1</link>
      <pubDate>Mon, 07 Dec 2026 02:00:00 GMT</pubDate>
      <source url="https://www.reuters.com">Reuters</source>
    </item>
    <item>
      <title>ECB weighs growth slowdown risks &amp; fiscal policy - Financial Times</title>
      <link>https://news.google.com/rss/articles/2</link>
      <pubDate>Mon, 07 Dec 2026 01:00:00 GMT</pubDate>
    </item>
  </channel></rss>`;

  const parsed = parseGoogleNewsRssItems(sampleXml, "leader", "en", 10);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, "Fed signals cautious rate path amid tariff debate");
  assert.equal(parsed[0].source, "Reuters");
  assert.equal(parsed[0].category, "leader");
  assert.equal(parsed[0].language, "en");
  assert.equal(parsed[1].title, "ECB weighs growth slowdown risks & fiscal policy");
  assert.equal(parsed[1].source, "Financial Times");
});

test("dedupeGeopoliticsNews는 문장부호·대소문자 차이의 중복 제목을 제거하고 최신순 상위 N건을 반환한다", () => {
  const items = [
    {
      title: "BOJ weighs rate hike path ahead of wage talks",
      link: "https://example.com/1",
      pubDate: "Mon, 07 Dec 2026 01:00:00 GMT",
      source: "Nikkei Asia",
      category: "leader",
      language: "en",
    },
    {
      title: "BOJ weighs rate hike path ahead of wage talks!",
      link: "https://example.com/2",
      pubDate: "Mon, 07 Dec 2026 02:00:00 GMT",
      source: "Reuters",
      category: "economy",
      language: "en",
    },
    {
      title: "일본 정부, 반도체 보조금 확대 예산안 통과",
      link: "https://example.com/3",
      pubDate: "Mon, 07 Dec 2026 03:00:00 GMT",
      source: "연합뉴스",
      category: "policy",
      language: "ko",
    },
  ];

  const deduped = dedupeGeopoliticsNews(items, 15);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].title, "일본 정부, 반도체 보조금 확대 예산안 통과");
  assert.equal(deduped[1].source, "Reuters");
});
