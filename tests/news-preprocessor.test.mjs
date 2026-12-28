import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizeNewsUrl,
  cleanNewsDescription,
  isValidKoreanTranslation,
  normalizeNewsText,
  preprocessAndRankNews,
  stripMediaNoise,
  stripWirePrefixes,
} from "../src/lib/news-preprocessor.ts";
import { isSaneKoreanTranslation } from "../src/lib/news-translator.ts";

test("normalizeNewsText decodes numeric/hex HTML entities and normalizes full-width characters (NFKC)", () => {
  assert.equal(normalizeNewsText("Ａ１４&#x300C;テスト&#x300D;&nbsp;<b>３兆円</b>"), "A14「テスト」 3兆円");
  assert.equal(normalizeNewsText("Toyota&#39;s EV &amp; AI"), "Toyota's EV & AI");
});

test("stripMediaNoise removes pipe media suffixes and duplicate Google News source suffixes", () => {
  assert.equal(
    stripMediaNoise("トヨタ業績上方修正 | ビジネス | 東洋経済オンライン", "東洋経済(동양경제)"),
    "トヨタ業績上方修正",
  );
  assert.equal(
    stripMediaNoise("台積電營收創新高 - 工商時報", "工商時報"),
    "台積電營收創新高",
  );
});

test("cleanNewsDescription drops redundant title-only Google News descriptions and preserves rich summaries", () => {
  assert.equal(cleanNewsDescription("トヨタ業績上方修正 日本経済新聞", "トヨタ業績上方修正"), "");
  const rich = cleanNewsDescription("トヨタ自動車は今期の営業利益見通しを3兆4000億円へ引き上げた。", "トヨタ業績上方修正");
  assert.ok(rich.includes("3兆4000億円"));
});

test("preprocessAndRankNews deduplicates cross-source articles and ranks high-signal stock news above noise", () => {
  const nowMs = Date.parse("2026-11-30T05:00:00Z");
  const items = [
    {
      title: "오늘의 날씨와 여행 추천",
      description: "주말 나들이",
      link: "https://a",
      pubDate: "2026-11-30T04:50:00Z",
      source: "블로그",
      language: "ko",
    },
    {
      title: "トヨタ 今年度の営業利益を上方修正",
      description: "トヨタ自動車は今期の営業利益見通しを引き上げた。",
      link: "https://b",
      pubDate: "2026-11-29T10:00:00Z",
      source: "NHK 경제",
      language: "ja",
    },
    {
      // 동일 기사 중복 (구글뉴스에서 description이 비어 있음)
      title: "トヨタ 今年度の営業利益を上方修正 - NHK",
      description: "トヨタ 今年度の営業利益を上方修正 NHK",
      link: "https://c",
      pubDate: "2026-11-29T10:00:00Z",
      source: "NHK",
      language: "ja",
    },
  ];

  const ranked = preprocessAndRankNews(items, {
    koName: "도요타",
    localName: "トヨタ",
    englishName: "Toyota Motor",
    nowMs,
  });

  // 중복 제거되어 2건만 남고, 종목명+실적+1차언론사 기사(NHK)가 1순위로 랭킹됨
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].source, "NHK 경제");
  assert.ok(ranked[0].description.includes("営業利益"));
});

test("isValidKoreanTranslation and isSaneKoreanTranslation reject corrupted symbols and JPY->KRW mistranslations", () => {
  // 정상 번역 통과
  assert.equal(
    isValidKoreanTranslation(
      "도요타, 올해 실적 전망 상향 조정… 영업이익 3조 4천억 엔",
      "トヨタ 今年度の業績見通しを上方修正 営業利益は3兆4000億円",
    ),
    true,
  );
  // 깨진 기호(℉, ㎝) 차단
  assert.equal(
    isSaneKoreanTranslation(
      "테이℉㎝에LEC, AI 설계 도구 A14 도입",
      "台積電展示AI設計套件A14布局布線可由AI輔助",
    ),
    false,
  );
  // 엔화(億円)를 한국 '원'으로 오역한 경우 차단
  assert.equal(
    isSaneKoreanTranslation(
      "토요타, 올해 영업이익 3조 4000억원으로 상향 조정",
      "トヨタ 今年度の業績見通しを上方修正 営業利益は3兆4000億円",
    ),
    false,
  );
  // 동남아 통화(VND/IDR/THB/SGD/MYR)를 한국 '원'으로 오역한 경우 차단, 현지 통화 보존 시 통과
  assert.equal(
    isSaneKoreanTranslation(
      "빈그룹, 하노이 프로젝트에 1조2천억원 투자",
      "Vingroup đầu tư 12.000 tỷ đồng vào dự án mới",
    ),
    false,
  );
  assert.equal(
    isSaneKoreanTranslation(
      "빈그룹, 신규 프로젝트에 12조 동(VND) 투자",
      "Vingroup đầu tư 12.000 tỷ đồng vào dự án mới",
    ),
    true,
  );
  assert.equal(
    isSaneKoreanTranslation(
      "PTT, MSCI 편입으로 1,000만원 자금 유입 기대",
      "PTT ลุ้นเม็ดเงินเข้า 1,000 ลบ. หลังดัชนี MSCI",
    ),
    false,
  );
  assert.equal(
    isSaneKoreanTranslation(
      "PTT, MSCI 리밸런싱으로 10억 바트 유입 기대",
      "PTT ลุ้นเม็ดเงินเข้า 1,000 ลบ. หลังดัชนี MSCI",
    ),
    true,
  );
  assert.equal(
    isSaneKoreanTranslation(
      "DBS 주가 77원 기록",
      "DBS Was Expensive at S$59. Now It’s S$77.60",
    ),
    false,
  );
  assert.equal(
    isSaneKoreanTranslation(
      "BCA 은행 순이익 15조 루피아 기록",
      "BCA mencatat laba bersih Rp 15 triliun",
    ),
    true,
  );
});

test("preprocessAndRankNews drops unsafe URLs, corrupted titles, and stale news while balancing source diversity", () => {
  const nowMs = Date.parse("2026-12-28T00:00:00Z");
  const items = [
    { title: "Malicious link test", description: "", link: "javascript:alert(1)", pubDate: "2026-12-28T00:00:00Z", source: "X", language: "en" },
    { title: "깨진 문자 포함 \uFFFD 뉴스", description: "", link: "https://bad.example/1", pubDate: "2026-12-28T00:00:00Z", source: "X", language: "ko" },
    { title: "짧음", description: "", link: "https://short.example/1", pubDate: "2026-12-28T00:00:00Z", source: "X", language: "ko" },
    { title: "Old Apple news from last year", description: "", link: "https://old.example/1", pubDate: "2025-10-01T00:00:00Z", source: "Reuters", language: "en" },
    { title: "[논문] Apple Supply Chain Resilience Study", description: "Academic study", link: "https://doi.org/10.1/a", pubDate: "2026-06-01T00:00:00Z", source: "OpenAlex 논문", language: "en" },
    { title: "[논문] Apple Silicon Thermal Modeling", description: "Preprint", link: "https://arxiv.org/abs/1", pubDate: "2026-07-01T00:00:00Z", source: "arXiv 논문", language: "en" },
    { title: "[논문] Apple Pricing Elasticity Paper", description: "Third paper", link: "https://doi.org/10.1/c", pubDate: "2026-08-01T00:00:00Z", source: "OpenAlex 논문", language: "en" },
    { title: "Apple earnings beat estimates in Q4", description: "", link: "https://news.example/1", pubDate: "2026-12-27T10:00:00Z", source: "Reuters", language: "en" },
    { title: "Apple raises dividend and buyback outlook", description: "", link: "https://news.example/2", pubDate: "2026-12-27T09:00:00Z", source: "Bloomberg", language: "en" },
    { title: "Apple faces new EU tariff review", description: "", link: "https://news.example/3", pubDate: "2026-12-27T08:00:00Z", source: "Financial Times", language: "en" },
  ];

  const ranked = preprocessAndRankNews(items, {
    englishName: "Apple Inc.",
    overseas: true,
    nowMs,
    maxItems: 5,
  });

  // 비정상 URL/깨진문자/짧은제목/오래된 일반 뉴스(>30일) 제외 확인
  assert.ok(ranked.every((i) => i.link.startsWith("https://")));
  assert.ok(ranked.every((i) => !i.title.includes("Old Apple news")));
  // 논문 상한(최대 2건)이 적용되어 상위 5건 안에 일반 뉴스와 논문이 균형 있게 포함됨
  const paperCount = ranked.filter((i) => i.title.startsWith("[논문]")).length;
  assert.ok(paperCount <= 2);
  assert.equal(ranked.length, 5);
});

test("cleansing removes zero-width chars, tracking params, wire prefixes, boilerplate, and word-order duplicates", () => {
  assert.equal(normalizeNewsText("Nvidia\u200B\uFEFF\u00AD\tAI\nChip"), "Nvidia AI Chip");
  assert.equal(
    canonicalizeNewsUrl("https://example.com/news/1/?utm_source=x&fbclid=abc&id=42#top"),
    "https://example.com/news/1?id=42",
  );
  assert.equal(stripWirePrefixes("[속보] 삼성전자 3분기 실적 발표"), "삼성전자 3분기 실적 발표");
  assert.equal(stripWirePrefixes("UPDATE 1-Apple raises dividend"), "Apple raises dividend");
  assert.equal(stripWirePrefixes("[논문] AI Supply Chain"), "[논문] AI Supply Chain");
  assert.equal(
    cleanNewsDescription("삼성전자 영업이익 증가. 무단 전재 및 재배포 금지", "삼성전자 실적 발표"),
    "삼성전자 영업이익 증가.",
  );

  const nowMs = Date.parse("2026-12-28T00:00:00Z");
  const deduped = preprocessAndRankNews(
    [
      {
        title: "BREAKING: NVIDIA beats quarterly earnings estimates strongly",
        description: "Strong GPU demand",
        link: "https://a.example/nvda?utm_source=rss",
        pubDate: "2026-12-27T10:00:00Z",
        source: "Reuters",
        language: "en",
      },
      {
        title: "NVIDIA beats quarterly earnings estimates strongly",
        description: "",
        link: "https://b.example/nvda?utm_medium=social",
        pubDate: "2026-12-27T09:00:00Z",
        source: "Blog",
        language: "en",
      },
      {
        title: "Different link same tracking stripped",
        description: "",
        link: "https://a.example/nvda?utm_campaign=dup",
        pubDate: "2026-12-27T08:00:00Z",
        source: "Other",
        language: "en",
      },
    ],
    { englishName: "NVIDIA", overseas: true, nowMs },
  );
  // BREAKING 접두어 제거 중복 + 트래킹 제거 URL 중복 모두 병합되어 1건만 남음
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].link, "https://a.example/nvda");
});
