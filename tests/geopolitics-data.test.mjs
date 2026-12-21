import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";

if (typeof registerHooks === "function") {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        !/\.(ts|tsx|js|mjs|cjs|json)$/.test(specifier) &&
        context.parentURL?.endsWith(".ts")
      ) {
        const candidate = new URL(`${specifier}.ts`, context.parentURL);
        if (fs.existsSync(fileURLToPath(candidate))) {
          return nextResolve(candidate.href, context);
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

const {
  COUNTRY_KEYS,
  GEOPOLITICS_COUNTRY_META,
  RUSSIA_FEED_NOTICE,
  buildRussiaMarketSnapshot,
  dedupeGeopoliticsNews,
  normalizeCountryKey,
  parseGoogleNewsRssItems,
} = await import("../src/lib/geopolitics-types.ts");

test("16개 주요국·권역 메타 매핑 및 코드 정규화가 정확하다", () => {
  assert.deepEqual(COUNTRY_KEYS, [
    "US",
    "CN",
    "JP",
    "EU",
    "UK",
    "IN",
    "RU",
    "KR",
    "TW",
    "ME",
    "ASEAN",
    "NA",
    "LATAM",
    "AF",
    "OC",
    "CA",
  ]);
  assert.equal(Object.keys(GEOPOLITICS_COUNTRY_META).length, 16);

  assert.equal(GEOPOLITICS_COUNTRY_META.US.indexTicker, "^GSPC");
  assert.equal(GEOPOLITICS_COUNTRY_META.CN.indexTicker, "000001.SS");
  assert.equal(GEOPOLITICS_COUNTRY_META.JP.indexTicker, "^N225");
  assert.equal(GEOPOLITICS_COUNTRY_META.EU.indexTicker, "^STOXX50E");
  assert.equal(GEOPOLITICS_COUNTRY_META.UK.indexTicker, "^FTSE");
  assert.equal(GEOPOLITICS_COUNTRY_META.IN.indexTicker, "^NSEI");
  assert.equal(GEOPOLITICS_COUNTRY_META.RU.indexTicker, null);
  assert.equal(GEOPOLITICS_COUNTRY_META.KR.indexName, "코스피");
  assert.equal(GEOPOLITICS_COUNTRY_META.TW.indexTicker, "^TWII");
  assert.equal(GEOPOLITICS_COUNTRY_META.ME.indexTicker, null);
  assert.equal(GEOPOLITICS_COUNTRY_META.ASEAN.indexTicker, "^STI");
  assert.equal(GEOPOLITICS_COUNTRY_META.NA.indexTicker, "^GSPTSE");
  assert.equal(GEOPOLITICS_COUNTRY_META.LATAM.indexTicker, "^BVSP");
  assert.equal(GEOPOLITICS_COUNTRY_META.AF.indexTicker, null);
  assert.equal(GEOPOLITICS_COUNTRY_META.OC.indexTicker, "^AXJO");
  assert.equal(GEOPOLITICS_COUNTRY_META.CA.indexTicker, null);

  assert.equal(normalizeCountryKey("us"), "US");
  assert.equal(normalizeCountryKey(" kr "), "KR");
  assert.equal(normalizeCountryKey("tw"), "TW");
  assert.equal(normalizeCountryKey("me"), "ME");
  assert.equal(normalizeCountryKey("asean"), "ASEAN");
  assert.equal(normalizeCountryKey("na"), "NA");
  assert.equal(normalizeCountryKey("latam"), "LATAM");
  assert.equal(normalizeCountryKey("af"), "AF");
  assert.equal(normalizeCountryKey("oc"), "OC");
  assert.equal(normalizeCountryKey("ca"), "CA");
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

test("parseGoogleNewsRssItems는 숫자·16진수 HTML 엔티티와 NFKC 정규화를 적용하고 원문 언론사(source)를 보존한다", () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title><![CDATA[Trump&#8217;s <b>tariff</b> plan &amp; Fed&#x27;s ＡＩ policy - Barron&#8217;s]]></title>
      <link>https://news.google.com/rss/articles/1?a=1&amp;b=2</link>
      <pubDate>Mon, 07 Dec 2026 02:00:00 GMT</pubDate>
      <source url="https://www.barrons.com">Barron&#8217;s</source>
    </item>
    <item>
      <title>ECB weighs growth slowdown risks &#38; fiscal policy - Financial Times</title>
      <link>https://news.google.com/rss/articles/2</link>
      <pubDate>Mon, 07 Dec 2026 01:00:00 GMT</pubDate>
    </item>
  </channel></rss>`;

  const parsed = parseGoogleNewsRssItems(sampleXml, "leader", "en", 10);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, "Trump’s tariff plan & Fed's AI policy");
  assert.equal(parsed[0].link, "https://news.google.com/rss/articles/1?a=1&b=2");
  assert.equal(parsed[0].source, "Barron’s");
  assert.equal(parsed[0].category, "leader");
  assert.equal(parsed[0].language, "en");
  assert.equal(parsed[1].title, "ECB weighs growth slowdown risks & fiscal policy");
  assert.equal(parsed[1].source, "Financial Times");
});

test("dedupeGeopoliticsNews는 완전 일치 및 Jaccard 유사도 >= 0.55 동일 이슈 기사를 최신 1건으로 압축한다", () => {
  const fixedNow = Date.parse("2026-12-07T06:00:00.000Z");
  const items = [
    {
      title: "BOJ weighs rate hike path ahead of wage talks!",
      link: "https://example.com/1",
      pubDate: "2026-12-07T01:00:00.000Z",
      source: "Nikkei Asia",
      category: "leader",
      language: "en",
    },
    {
      title: "BOJ weighs rate hike path ahead of wage talks",
      link: "https://example.com/2",
      pubDate: "2026-12-07T02:00:00.000Z",
      source: "Reuters",
      category: "economy",
      language: "en",
    },
    {
      title: "BOJ weighs rate hike path ahead of spring wage talks",
      link: "https://example.com/2-dup",
      pubDate: "2026-12-06T22:00:00.000Z",
      source: "Bloomberg",
      category: "economy",
      language: "en",
    },
    {
      title: "EU 탄소국경세 시행 대비…정부, 수출기업 대응 지원",
      link: "https://example.com/3-old",
      pubDate: "2026-12-07T03:00:00.000Z",
      source: "이데일리",
      category: "policy",
      language: "ko",
    },
    {
      title: "EU 탄소국경세 시행 대비…정부, 수출기업 대응 지원 강화",
      link: "https://example.com/3-new",
      pubDate: "2026-12-07T04:00:00.000Z",
      source: "뉴시스",
      category: "policy",
      language: "ko",
    },
    {
      title: "미국 연준, 반도체 관세 및 물가 경로 재점검 시사",
      link: "https://example.com/4",
      pubDate: "2026-12-07T05:00:00.000Z",
      source: "연합뉴스",
      category: "policy",
      language: "ko",
    },
  ];

  const deduped = dedupeGeopoliticsNews(items, 15, { nowMs: fixedNow });
  assert.equal(deduped.length, 3);
  assert.equal(deduped[0].title, "미국 연준, 반도체 관세 및 물가 경로 재점검 시사");
  assert.equal(deduped[1].source, "뉴시스");
  assert.equal(deduped[2].source, "Reuters");
});

test("dedupeGeopoliticsNews는 28일 초과 오래된 기사를 제외하되 유효 기사가 너무 적으면 최신순 안전 폴백을 유지한다", () => {
  const fixedNow = Date.parse("2026-12-07T06:00:00.000Z");

  // 1) 최근 28일 이내 유효 기사가 3건 이상이면 오래된 기사 제외
  const mixedItems = [
    {
      title: "백악관, 신규 AI 칩 수출 통제 행정명령 검토",
      link: "https://example.com/r1",
      pubDate: "2026-12-06T12:00:00.000Z",
      source: "Reuters",
      category: "policy",
      language: "ko",
    },
    {
      title: "연준 의장, 인플레이션 둔화 속도 신중론 강조",
      link: "https://example.com/r2",
      pubDate: "2026-12-01T12:00:00.000Z",
      source: "WSJ",
      category: "leader",
      language: "ko",
    },
    {
      title: "미 의회, 내년 연방 예산안 및 세제 개편 협상 개시",
      link: "https://example.com/r3",
      pubDate: "2026-11-20T12:00:00.000Z",
      source: "Bloomberg",
      category: "economy",
      language: "ko",
    },
    {
      title: "지난해 미국 중간선거 주요 경제 공약 요약",
      link: "https://example.com/stale",
      pubDate: "2026-10-15T12:00:00.000Z", // 53일 전
      source: "CNN",
      category: "economy",
      language: "ko",
    },
  ];

  const recentOnly = dedupeGeopoliticsNews(mixedItems, 15, { nowMs: fixedNow });
  assert.equal(recentOnly.length, 3);
  assert.ok(!recentOnly.some((item) => item.link === "https://example.com/stale"));

  // 2) 최근 기사가 너무 적으면(< 3건) 오래된 기사라도 최신순 안전 폴백으로 유지
  const sparseItems = [
    mixedItems[0],
    mixedItems[3],
  ];
  const fallbackResult = dedupeGeopoliticsNews(sparseItems, 15, { nowMs: fixedNow });
  assert.equal(fallbackResult.length, 2);
  assert.equal(fallbackResult[0].link, "https://example.com/r1");
  assert.equal(fallbackResult[1].link, "https://example.com/stale");
});
