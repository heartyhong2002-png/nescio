import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCompanyProfileYahooCandidates,
  buildRuleBasedCompanyProfile,
  buildWikiSearchQueries,
  cleanWikitextBlock,
  extractInfoboxProducts,
  extractInfoboxWebsite,
  formatHeadquarters,
  isLikelyCorporateExtract,
  isSafePortraitImageUrl,
  normalizeOfficerNameForWiki,
  normalizeWebsiteUrl,
  selectPrimaryCeoOfficer,
  translateSectorToKorean,
  verifyCeoWikiCandidate,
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

test("selectPrimaryCeoOfficer, normalizeOfficerNameForWiki, isSafePortraitImageUrl, and verifyCeoWikiCandidate block homonyms and SVG icons", () => {
  // Senior Vice President가 실제 CEO & Director보다 앞에 있어도 진짜 CEO를 우선 선택
  assert.equal(
    selectPrimaryCeoOfficer([
      { name: "Mr. Timothy Donald Cook", title: "Executive Chairman of the Board" },
      { name: "Ms. Deirdre  O'Brien", title: "Senior Vice President of Retail & People" },
      { name: "Mr. John  Ternus", title: "CEO & Director" },
    ]),
    "Mr. John Ternus",
  );
  // 지역/사업부 CEO보다 본사 CEO 우선
  assert.equal(
    selectPrimaryCeoOfficer([
      { name: "Dr. Gill A. Pratt", title: "Chief Scientist, CEO & Executive Fellow of Toyota Research Institute, Inc." },
      { name: "Mr. Kenta  Kon", title: "President, CEO & Representative Director" },
      { name: "Mr. Nobuhiko Murakami", title: "Senior Managing Officer & CEO of East Asia Region" },
    ]),
    "Mr. Kenta Kon",
  );

  assert.deepEqual(normalizeOfficerNameForWiki("Mr. Elon R. Musk"), ["Elon R. Musk", "Elon Musk"]);
  assert.deepEqual(normalizeOfficerNameForWiki("Mr. Tae-Moon  Roh Ph.D."), ["Tae-Moon Roh"]);
  assert.deepEqual(normalizeOfficerNameForWiki("이재용"), ["이재용"]);

  // HTTPS 인물 사진은 허용, SVG / 로고 / 국기 / HTTP 차단
  const validThumb = "https://upload.wikimedia.org/wikipedia/commons/c/c8/Jensen_Huang.jpg";
  assert.equal(isSafePortraitImageUrl(validThumb), validThumb);
  assert.equal(isSafePortraitImageUrl("https://upload.wikimedia.org/wikipedia/commons/4/44/Samsung_Lions_insignia.svg.png"), null);
  assert.equal(isSafePortraitImageUrl("https://upload.wikimedia.org/wikipedia/commons/a/ab/Company_logo.png"), null);
  assert.equal(isSafePortraitImageUrl("http://upload.wikimedia.org/portrait.jpg"), null);

  // 정상 매칭: 이름 + executive/회사명 확인
  assert.equal(
    verifyCeoWikiCandidate(
      {
        title: "Jensen Huang",
        description: "Taiwanese-American business executive",
        extract: "Jen-Hsun \"Jensen\" Huang is a business executive and CEO of Nvidia.",
        thumbnailUrl: validThumb,
        pageType: "standard",
      },
      "Mr. Jen-Hsun  Huang",
      ["NVIDIA Corporation"],
    ),
    validThumb,
  );

  // 한국어 인물 정상 매칭
  assert.equal(
    verifyCeoWikiCandidate(
      {
        title: "이재용 (기업인)",
        description: "대한민국의 기업인",
        extract: "이재용은 대한민국의 기업인이자 삼성전자 회장이다.",
        thumbnailUrl: "https://upload.wikimedia.org/wikipedia/commons/1/12/Lee_Jae-yong.jpg",
      },
      "이재용",
      ["삼성전자"],
    ),
    "https://upload.wikimedia.org/wikipedia/commons/1/12/Lee_Jae-yong.jpg",
  );

  // 오탐 차단 1: 동명이인 (배우/운동선수 등 CEO/기업인/회사명 없음)
  assert.equal(
    verifyCeoWikiCandidate(
      {
        title: "Koji Sato (actor)",
        description: "Japanese stage actor",
        extract: "Koji Sato is a Japanese actor known for television dramas.",
        thumbnailUrl: "https://upload.wikimedia.org/wikipedia/commons/2/22/Koji_Sato_actor.jpg",
      },
      "Mr. Koji  Sato",
      ["TOYOTA MOTOR CORP"],
    ),
    null,
  );

  // 오탐 차단 2: 검색 결과로 엉뚱한 인물(고동진)이 반환된 경우 이름 불일치로 차단
  assert.equal(
    verifyCeoWikiCandidate(
      {
        title: "Koh Dong-jin",
        description: "South Korean businessman",
        extract: "Koh Dong-jin is a South Korean businessman who led Samsung mobile.",
        thumbnailUrl: "https://upload.wikimedia.org/wikipedia/commons/c/ca/Koh_Dong-jin.png",
      },
      "Mr. Tae-Moon  Roh Ph.D.",
      ["Samsung Electronics"],
    ),
    null,
  );

  // 오탐 차단 3: 동음이의 문서
  assert.equal(
    verifyCeoWikiCandidate(
      {
        title: "Koji Sato",
        description: "Topics referred to by the same term",
        extract: "Koji Sato may refer to...",
        thumbnailUrl: "https://upload.wikimedia.org/wikipedia/commons/e/ea/Disambig.jpg",
        pageType: "disambiguation",
      },
      "Mr. Koji  Sato",
      ["TOYOTA MOTOR CORP"],
    ),
    null,
  );
});

test("extractInfoboxWebsite and buildRuleBasedCompanyProfile fallback fill website and ceoImageUrl cleanly", () => {
  const koBox = `| 이름 = 카카오\n| 웹사이트 = [https://www.kakaocorp.com 공식 홈페이지]\n| 대표 = 정신아`;
  assert.equal(extractInfoboxWebsite(koBox), "https://www.kakaocorp.com");

  const enBox = `| name = Toyota\n| website = {{URL|global.toyota}}`;
  assert.equal(extractInfoboxWebsite(enBox), "https://global.toyota");
  assert.equal(normalizeWebsiteUrl("javascript:alert(1)"), null);

  const profile = buildRuleBasedCompanyProfile(
    "9697.T",
    "캡콤",
    {
      sector: "Communication Services",
      industry: "Electronic Gaming & Multimedia",
      longBusinessSummary: "Capcom Co., Ltd. develops and distributes home video game software.",
      website: null,
      city: "Osaka",
      country: "Japan",
      fullTimeEmployees: 3500,
      ceo: "Mr. Haruhiro  Tsujimoto",
    },
    [
      {
        lang: "ko",
        title: "캡콤",
        extract: "주식회사 캡콤은 일본의 비디오 게임 회사이다. 상업적으로 가장 성공한 작품으로는 레지던트 이블(바이오하자드), 몬스터 헌터, 스트리트 파이터 등이 있다.",
        infoboxProducts: ["대표 제품: 바이오하자드, 몬스터 헌터"],
        infoboxWebsite: "https://www.capcom.co.jp",
      },
    ],
    "https://upload.wikimedia.org/wikipedia/commons/example/Haruhiro.jpg",
  );

  assert.equal(profile.ticker, "9697.T");
  assert.equal(profile.name, "캡콤");
  assert.equal(profile.headquarters, "일본 Osaka");
  assert.equal(profile.website, "https://www.capcom.co.jp");
  assert.equal(profile.ceo, "Mr. Haruhiro Tsujimoto");
  assert.equal(profile.ceoImageUrl, "https://upload.wikimedia.org/wikipedia/commons/example/Haruhiro.jpg");
  assert.ok(profile.oneLiner.includes("비디오 게임 회사"));
  assert.ok(profile.flagshipProducts.includes("바이오하자드"));
  assert.ok(profile.productDetails.some((p) => p.name === "바이오하자드"));
  assert.deepEqual(profile.sources, ["Yahoo Finance", "Wikipedia"]);
});
