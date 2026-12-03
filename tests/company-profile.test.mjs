import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCompanyProfileYahooCandidates,
  buildRuleBasedCompanyProfile,
  formatHeadquarters,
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

test("buildRuleBasedCompanyProfile creates safe Korean fallback with products and metadata", () => {
  const profile = buildRuleBasedCompanyProfile("AAPL", "애플", {
    sector: "Technology",
    industry: "Consumer Electronics",
    longBusinessSummary:
      "Apple Inc. designs, manufactures, and markets smartphones, personal computers, and wearables including iPhone, Mac, and Apple Watch.",
    website: "https://www.apple.com",
    city: "Cupertino",
    country: "United States",
    fullTimeEmployees: 167000,
    ceo: "Tim Cook",
  });

  assert.equal(profile.ticker, "AAPL");
  assert.equal(profile.name, "애플");
  assert.equal(profile.sector, "IT·테크");
  assert.equal(profile.headquarters, "미국 Cupertino");
  assert.equal(profile.ceo, "Tim Cook");
  assert.equal(profile.employees, 167000);
  assert.equal(profile.source, "yahoo+rule");
  assert.ok(profile.oneLiner.includes("애플"));
  assert.ok(profile.revenueModel.length > 10);
  assert.ok(profile.flagshipProducts.length > 0);
});
