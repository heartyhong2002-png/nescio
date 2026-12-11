import test from "node:test";
import assert from "node:assert/strict";
import { buildLocalMediaKeywords, matchesLocalMediaArticle } from "../src/lib/local-media-feeds.ts";
import {
  hasDeepLUnsupportedScript,
  needsKoreanTranslation,
  parseTranslationBatch,
  resolveDeepLEndpoint,
  translateOverseasNewsTitles,
} from "../src/lib/news-translator.ts";

test("buildLocalMediaKeywords and matchesLocalMediaArticle match local names and bounded codes without false positives", () => {
  const tsmc = buildLocalMediaKeywords("2330.TW", "台積電", "TSMC Taiwan Semiconductor");
  assert.ok(tsmc.exactNames.includes("台積電"));
  assert.equal(tsmc.tickerCode, "2330");

  // 현지어 종목명 매칭
  assert.equal(
    matchesLocalMediaArticle({ title: "外資提款台積電189億元", description: "" }, tsmc),
    true,
  );
  // 경계 있는 종목코드 매칭
  assert.equal(
    matchesLocalMediaArticle({ title: "台股強漲 (2330) 領軍上攻", description: "" }, tsmc),
    true,
  );
  // 다른 숫자의 일부(예: 123300원)로 들어간 경우는 오탐 방지
  assert.equal(
    matchesLocalMediaArticle({ title: "成交金額達123300億元", description: "" }, tsmc),
    false,
  );
});

test("needsKoreanTranslation identifies non-Korean headlines accurately", () => {
  assert.equal(needsKoreanTranslation({ title: "삼성전자 4분기 실적 발표", language: "ko" }), false);
  assert.equal(needsKoreanTranslation({ title: "トヨタ、EV工場計画を延期", language: "ja" }), true);
  assert.equal(needsKoreanTranslation({ title: "贵州茅台分红超额兑现", language: "zh-CN" }), true);
  assert.equal(needsKoreanTranslation({ title: "外資提款台積電189億元", language: "zh-TW" }), true);
  // language 필드 누락 시에도 태국어(\u0E00-\u0E7F) 및 베트남어 성조 문자 자동 감지
  assert.equal(needsKoreanTranslation({ title: "ปตท. เผยกำไรไตรมาส 3 เติบโต 12%" }), true);
  assert.equal(needsKoreanTranslation({ title: "Cổ phiếu Vingroup tăng trần phiên hôm nay" }), true);
  assert.equal(needsKoreanTranslation({ title: "123456" }), false);
  assert.equal(
    needsKoreanTranslation({
      title: "Toyota delays EV plant",
      translatedTitle: "도요타, EV 공장 연기",
      language: "en",
    }),
    false,
  );
});

test("parseTranslationBatch handles JSON object, JSON array, and code fences safely", () => {
  assert.deepEqual(
    parseTranslationBatch('{"translations":["번역1","번역2"]}', 2),
    ["번역1", "번역2"],
  );
  assert.deepEqual(
    parseTranslationBatch('```json\n["하나","둘"]\n```', 2),
    ["하나", "둘"],
  );
  // 길이 불일치 또는 깨진 JSON은 null 반환
  assert.equal(parseTranslationBatch('{"translations":["하나"]}', 2), null);
  assert.equal(parseTranslationBatch("not-json", 1), null);
});

test("translateOverseasNewsTitles translates non-Korean items, caches results, and falls back gracefully on failure", async () => {
  let calls = 0;
  const mockTranslator = async (titles) => {
    calls += 1;
    return titles.map((t) => `[KO] ${t}`);
  };

  const items = [
    { title: "국내 기사입니다", description: "", link: "https://a", pubDate: "", language: "ko" },
    { title: "トヨタ新型発表_unique_test_1", description: "", link: "https://b", pubDate: "", language: "ja" },
    { title: "台積電法說會_unique_test_2", description: "", link: "https://c", pubDate: "", language: "zh-TW" },
  ];

  const first = await translateOverseasNewsTitles(items, { translator: mockTranslator });
  assert.equal(calls, 1);
  assert.equal(first[0].translatedTitle, undefined);
  assert.equal(first[1].translatedTitle, "[KO] トヨタ新型発表_unique_test_1");
  assert.equal(first[2].translatedTitle, "[KO] 台積電法說會_unique_test_2");

  // 동일 기사는 캐시 히트로 translator 재호출 없음
  const second = await translateOverseasNewsTitles(items, { translator: mockTranslator });
  assert.equal(calls, 1);
  assert.equal(second[1].translatedTitle, "[KO] トヨタ新型発表_unique_test_1");

  // 번역기 실패 시에도 예외 없이 원문 그대로 폴백 반환
  const failing = await translateOverseasNewsTitles(
    [{ title: "贵州茅台_fail_test_3", description: "", link: "https://d", pubDate: "", language: "zh-CN" }],
    {
      translator: async () => {
        throw new Error("provider down");
      },
    },
  );
  assert.equal(failing.length, 1);
  assert.equal(failing[0].title, "贵州茅台_fail_test_3");
  assert.equal(failing[0].translatedTitle, undefined);
});

test("DeepL 엔드포인트 분기(:fx 무료 vs 유료) 및 미지원 스크립트(태국어/베트남어) 우회가 정확히 동작한다", () => {
  assert.equal(resolveDeepLEndpoint("abc-123:fx"), "https://api-free.deepl.com/v2/translate");
  assert.equal(resolveDeepLEndpoint("abc-123-pro"), "https://api.deepl.com/v2/translate");
  assert.equal(
    resolveDeepLEndpoint("abc-123:fx", "https://custom.deepl.local/v2/translate"),
    "https://custom.deepl.local/v2/translate",
  );

  // 영문·일문·중문·독일어·프랑스어는 DeepL 지원
  assert.equal(hasDeepLUnsupportedScript(["AstraZeneca rallies", "トヨタ、5000億円投資", "SAP steigert Umsatz"]), false);
  // 태국어·베트남어 고유 성조는 다국어 LLM으로 우회
  assert.equal(hasDeepLUnsupportedScript(["PTT เผยกำไรไตรมาส 3"]), true);
  assert.equal(hasDeepLUnsupportedScript(["Cổ phiếu Vingroup tăng trần"]), true);
});
