import assert from "node:assert/strict";
import test from "node:test";
import {
  mapKisDailyPriceRows,
  mapKisNewsRows,
  mapKisPriceDetailToPrice,
  mapKisPriceDetailToValuation,
  mapKisRightsRows,
  resolveKisOverseasParams,
} from "../src/lib/kis-overseas-helpers.ts";

test("resolveKisOverseasParams maps KIS-supported 5 markets (US/JP/HK/CN/VN) and rejects unsupported ones", () => {
  assert.deepEqual(resolveKisOverseasParams("BRK.B", "NYSE"), {
    ncod: "US",
    excdOrder: ["NYS", "NAS", "AMS"],
    symbOrder: ["BRK/B"],
    currency: "USD",
  });
  assert.deepEqual(resolveKisOverseasParams("7203.T"), {
    ncod: "JP",
    excdOrder: ["TSE"],
    symbOrder: ["7203"],
    currency: "JPY",
  });
  assert.deepEqual(resolveKisOverseasParams("0700.HK"), {
    ncod: "HK",
    excdOrder: ["HKS"],
    symbOrder: ["00700", "0700"],
    currency: "HKD",
  });
  assert.deepEqual(resolveKisOverseasParams("600519.SS"), {
    ncod: "CN",
    excdOrder: ["SHS"],
    symbOrder: ["600519"],
    currency: "CNY",
  });
  assert.deepEqual(resolveKisOverseasParams("VIC.VN"), {
    ncod: "VN",
    excdOrder: ["HSX", "HNX"],
    symbOrder: ["VIC"],
    currency: "VND",
  });

  // 국내 및 KIS 미지원 권역(유럽·대만·싱가포르)은 null 반환
  assert.equal(resolveKisOverseasParams("005930"), null);
  assert.equal(resolveKisOverseasParams("ASML.AS"), null);
  assert.equal(resolveKisOverseasParams("AZN.L"), null);
  assert.equal(resolveKisOverseasParams("2330.TW"), null);
  assert.equal(resolveKisOverseasParams("D05.SI"), null);
});

test("mapKisPriceDetailToPrice and mapKisPriceDetailToValuation parse HHDFS76200200 output cleanly", () => {
  const sampleOut = {
    last: "185.50",
    base: "180.00",
    rate: "",
    tomv: "2850000000000",
    perx: "31.4",
    pbrx: "12.8",
    epsx: "5.91",
    bpsx: "14.49",
  };

  const price = mapKisPriceDetailToPrice(sampleOut, "USD");
  assert.deepEqual(price, {
    close: 185.5,
    changeRate: 3.06,
    marketCap: 2_850_000_000_000,
    currency: "USD",
    source: "KIS",
  });

  const val = mapKisPriceDetailToValuation(sampleOut);
  assert.deepEqual(val, {
    per: 31.4,
    pbr: 12.8,
    eps: 5.91,
    bps: 14.49,
    marketCap: 2_850_000_000_000,
    dividendYield: null,
  });
});

test("mapKisDailyPriceRows filters by cutoffYmd and sorts ascending", () => {
  const rows = [
    { xymd: "20261204", clos: "140.5", open: "139.0", high: "141.2", low: "138.5", tvol: "123456" },
    { xymd: "20261101", clos: "120.0", open: "119.0", high: "121.0", low: "118.0", tvol: "99999" },
    { xymd: "20261202", clos: "138.0", open: "", high: "", low: "", tvol: "100000" },
  ];
  const points = mapKisDailyPriceRows(rows, "20261115");
  assert.equal(points.length, 2);
  assert.equal(points[0].date, "20261202");
  assert.equal(points[0].open, 138);
  assert.equal(points[1].date, "20261204");
  assert.equal(points[1].volume, 123456);
});

test("mapKisNewsRows and mapKisRightsRows format KIS Korean news and dividend/rights dates", () => {
  const news = mapKisNewsRows(
    [
      { title: "엔비디아, AI 칩 수요 견조", source: "연합인포맥스", data_dt: "20261207", data_tm: "093000", symb_name: "엔비디아" },
    ],
    [
      { hts_pbnt_titl_cntt: "엔비디아, AI 칩 수요 견조", dorg: "뉴스핌", data_dt: "20261207", data_tm: "093100", kor_isnm1: "엔비디아" },
      { hts_pbnt_titl_cntt: "미 연준 금리 동결 시사", dorg: "이데일리", data_dt: "20261207", data_tm: "080000" },
    ],
    10,
  );
  assert.equal(news.length, 2);
  assert.equal(news[0].source, "KIS · 연합인포맥스");
  assert.equal(news[0].language, "ko");
  assert.equal(news[1].title, "미 연준 금리 동결 시사");

  const rights = mapKisRightsRows([
    {
      anno_dt: "20261201",
      ca_title: "현금배당",
      div_lock_dt: "20261215",
      pay_dt: "20270105",
      record_dt: "20261216",
    },
  ]);
  assert.equal(rights.length, 1);
  assert.equal(rights[0].caTitle, "현금배당");
  assert.equal(rights[0].divLockDate, "2026-12-15");
  assert.equal(rights[0].payDate, "2027-01-05");
});
