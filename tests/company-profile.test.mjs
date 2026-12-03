import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCompanyProfileYahooCandidates,
  buildRuleBasedCompanyProfile,
  buildWikiSearchQueries,
  cleanWikitextBlock,
  extractInfoboxProducts,
  formatHeadquarters,
  isLikelyCorporateExtract,
  translateSectorToKorean,
} from "../src/lib/company-profile-helpers.ts";

test("buildCompanyProfileYahooCandidates resolves KR, US, class-share, and Asian tickers", () => {
  assert.deepEqual(buildCompanyProfileYahooCandidates("005930"), ["005930.KS", "005930.KQ"]);
  assert.deepEqual(buildCompanyProfileYahooCandidates("BRK.B"), ["BRK-B"]);
  assert.deepEqual(buildCompanyProfileYahooCandidates("NVDA"), ["NVDA"]);
  assert.deepEqual(buildCompanyProfileYahooCandidates("7203.T"), ["7203.T"]);
  assert.deepEqual(buildCompanyProfileYahooCandidates("2330.TW"), ["2330.TW"]);
  assert.deepEqual(buildCompanyProfileYahooCandidates("VIC.VN"), ["VIC.VN"]);
});

test("translateSectorToKorean and formatHeadquarters format metadata cleanly", () => {
  assert.equal(translateSectorToKorean("Technology"), "IT·테크");
  assert.equal(translateSectorToKorean("Healthcare"), "헬스케어·바이오");
  assert.equal(formatHeadquarters({ city: "Cupertino", country: "United States" }), "미국 Cupertino");
  assert.equal(formatHeadquarters({ city: "Suwon", country: "South Korea" }), "대한민국 Suwon");
});

test("buildWikiSearchQueries, isLikelyCorporateExtract, and extractInfoboxProducts parse Wikipedia safely", () => {
  const queries = buildWikiSearchQueries("9697.T", "캡콤", "Capcom Co., Ltd.");
  assert.ok(queries.ko.includes("캡콤 (기업)"));
  assert.ok(queries.ko.includes("Capcom"));
  assert.ok(queries.en.includes("Capcom Co., Ltd."));

  assert.equal(isLikelyCorporateExtract("ko", "주식회사 캡콤은 일본의 비디오 게임 회사이다."), true);
  assert.equal(isLikelyCorporateExtract("ko", "카카오는 아오오과 식물의 열매이다."), false);
  assert.equal(isLikelyCorporateExtract("en", "Capcom Co., Ltd. is a Japanese video game company based in Osaka."), true);

  const sampleInfobox = [
    "| name = Nvidia",
    "| products = {{ublist | [[GeForce]] | [[CUDA]] | [[Nvidia RTX|RTX]] }}",
    "| services = {{flatlist | * [[GeForce Now]]\n* DGX Cloud }}",
    "| revenue = $100B",
  ].join("\n");
  const fields = extractInfoboxProducts(sampleInfobox);
  assert.equal(fields.length, 2);
  assert.ok(fields[0].includes("GeForce"));
  assert.ok(fields[0].includes("CUDA"));
  assert.ok(cleanWikitextBlock("[[Resident Evil]] {{ublist|[[Monster Hunter]]}}").includes("Monster Hunter"));
});

test("buildRuleBasedCompanyProfile merges Yahoo and Wikipedia product details cleanly", () => {
  const profile = buildRuleBasedCompanyProfile(
    "9697.T",
    "캡콤",
    {
      sector: "Communication Services",
      industry: "Electronic Gaming & Multimedia",
      longBusinessSummary: "Capcom Co., Ltd. develops and distributes home video game software.",
      website: "https://www.capcom.co.jp",
      city: "Osaka",
      country: "Japan",
      fullTimeEmployees: 3500,
    },
    [
      {
        lang: "ko",
        title: "캡콤",
        extract: "주식회사 캡콤은 일본의 비디오 게임 회사이다. 상업적으로 가장 성공한 작품으로는 레지던트 이블(바이오하자드), 몬스터 헌터, 스트리트 파이터 등이 있다.",
        infoboxProducts: ["대표 제품: 바이오하자드, 몬스터 헌터"],
      },
    ],
  );

  assert.equal(profile.ticker, "9697.T");
  assert.equal(profile.name, "캡콤");
  assert.equal(profile.headquarters, "일본 Osaka");
  assert.ok(profile.oneLiner.includes("비디오 게임 회사"));
  assert.ok(profile.flagshipProducts.includes("바이오하자드"));
  assert.ok(profile.productDetails.some((p) => p.name === "바이오하자드"));
  assert.deepEqual(profile.sources, ["Yahoo Finance", "Wikipedia"]);
});
