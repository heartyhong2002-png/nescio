"use client";
/* eslint-disable @next/next/no-img-element -- logo URLs are dynamically resolved per ticker/domain and cannot use static next/image hosts. */

import { useMemo, useState } from "react";
import { safeExternalUrl } from "@/lib/security";

interface LogoCandidate {
  url: string;
  fit: "fill" | "contain";
  isVector?: boolean;
}

const KNOWN_DOMAINS_BY_NAME: Record<string, string> = {
  "엘리스그룹": "elice.io",
  "엘리스": "elice.io",
  "삼성전자": "samsung.com",
  "SK하이닉스": "skhynix.com",
  "NAVER": "navercorp.com",
  "카카오": "kakaocorp.com",
  "현대차": "hyundai.com",
  "기아": "kia.com",
  "LG에너지솔루션": "lgensol.com",
  "엔비디아": "nvidia.com",
  "애플": "apple.com",
  "마이크로소프트": "microsoft.com",
  "테슬라": "tesla.com",
  "캡콤": "capcom.co.jp",
};

const KNOWN_DOMAINS_BY_TICKER: Record<string, string> = {
  // 국내 KRX 주요 종목
  "005930": "samsung.com",
  "000660": "skhynix.com",
  "000990": "dbhitek.com",
  "058470": "leeno.co.kr",
  "042700": "hanmisemi.com",
  "373220": "lgensol.com",
  "006400": "samsungsdi.com",
  "051910": "lgchem.com",
  "247540": "ecoprobm.co.kr",
  "003670": "poscofuturem.com",
  "207940": "samsungbiologics.com",
  "068270": "celltrion.com",
  "000100": "yuhan.co.kr",
  "196170": "alteogen.com",
  "302440": "skbioscience.com",
  "105560": "kbfg.com",
  "055550": "shinhangroup.com",
  "086790": "hanafn.com",
  "000810": "samsungfire.com",
  "006800": "securities.miraeasset.com",
  "005380": "hyundai.com",
  "000270": "kia.com",
  "012330": "mobis.co.kr",
  "018880": "hanonsystems.com",
  "035420": "navercorp.com",
  "035720": "kakaocorp.com",
  "012510": "douzone.com",
  "259960": "krafton.com",
  "352820": "hybecorp.com",
  "035900": "jype.com",
  "035760": "cjenm.com",
  "253450": "studiodragon.net",
  // 미국 대표주 & ETF
  AAPL: "apple.com",
  NVDA: "nvidia.com",
  MSFT: "microsoft.com",
  GOOGL: "google.com",
  GOOG: "google.com",
  AMZN: "amazon.com",
  META: "meta.com",
  TSLA: "tesla.com",
  AVGO: "broadcom.com",
  AMD: "amd.com",
  INTC: "intel.com",
  MU: "micron.com",
  QCOM: "qualcomm.com",
  ARM: "arm.com",
  TSM: "tsmc.com",
  PLTR: "palantir.com",
  NFLX: "netflix.com",
  CRM: "salesforce.com",
  ORCL: "oracle.com",
  SNOW: "snowflake.com",
  LLY: "lilly.com",
  "BRK.B": "berkshirehathaway.com",
  COST: "costco.com",
  WMT: "walmart.com",
  KO: "coca-colacompany.com",
  SBUX: "starbucks.com",
  JPM: "jpmorganchase.com",
  V: "visa.com",
  SPY: "ssga.com",
  QQQ: "invesco.com",
  VOO: "vanguard.com",
  SCHD: "schwabassetmanagement.com",
  SOXX: "ishares.com",
  TLT: "ishares.com",
  // 아시아·동남아 대표주
  "7203.T": "global.toyota",
  "6758.T": "sony.com",
  "7974.T": "nintendo.com",
  "8035.T": "tel.com",
  "9984.T": "group.softbank",
  "6861.T": "keyence.com",
  "8306.T": "mufg.jp",
  "9983.T": "fastretailing.com",
  "6857.T": "advantest.com",
  "6501.T": "hitachi.com",
  "9697.T": "capcom.co.jp",
  "600519.SS": "moutaichina.com",
  "601398.SS": "icbc.com.cn",
  "601318.SS": "pingan.com",
  "600036.SS": "cmbchina.com",
  "601899.SS": "zjky.cn",
  "600900.SS": "cypc.com.cn",
  "300750.SZ": "catl.com",
  "002594.SZ": "byd.com",
  "000333.SZ": "midea.com",
  "000858.SZ": "wuliangye.com.cn",
  "300760.SZ": "mindray.com",
  "0700.HK": "tencent.com",
  "9988.HK": "alibabagroup.com",
  "1810.HK": "mi.com",
  "1211.HK": "byd.com",
  "3690.HK": "meituan.com",
  "9618.HK": "jd.com",
  "0981.HK": "smics.com",
  "1299.HK": "aia.com",
  "2330.TW": "tsmc.com",
  "2317.TW": "foxconn.com",
  "2454.TW": "mediatek.com",
  "2308.TW": "deltaww.com",
  "2382.TW": "quantatw.com",
  "2303.TW": "umc.com",
  "D05.SI": "dbs.com",
  "O39.SI": "ocbc.com",
  "U11.SI": "uobgroup.com",
  "Z74.SI": "singtel.com",
  "C6L.SI": "singaporeair.com",
  "VIC.VN": "vingroup.net",
  "FPT.VN": "fpt.com",
  "VCB.VN": "vietcombank.com.vn",
  "HPG.VN": "hoaphat.com.vn",
  "VNM.VN": "vinamilk.com.vn",
  "BBCA.JK": "bca.co.id",
  "BBRI.JK": "bri.co.id",
  "BMRI.JK": "bankmandiri.co.id",
  "TLKM.JK": "telkom.co.id",
  "PTT.BK": "pttplc.com",
  "CPALL.BK": "cpall.co.th",
  "AOT.BK": "airportthai.co.th",
  "ADVANC.BK": "ais.th",
  "1155.KL": "maybank.com",
  "1295.KL": "publicbankgroup.com",
  "5347.KL": "tnb.com.my",
  // 유럽 대표주 (영국·독일·프랑스·네덜란드·스위스)
  "AZN.L": "astrazeneca.com",
  "SHEL.L": "shell.com",
  "HSBA.L": "hsbc.com",
  "SAP.DE": "sap.com",
  "SIE.DE": "siemens.com",
  "ALV.DE": "allianz.com",
  "MC.PA": "lvmh.com",
  "RMS.PA": "hermes.com",
  "OR.PA": "loreal.com",
  "ASML.AS": "asml.com",
  "NESN.SW": "nestle.com",
  "NOVN.SW": "novartis.com",
  "ROG.SW": "roche.com",
};

function pushCandidate(list: LogoCandidate[], rawUrl: string, fit: "fill" | "contain", isVector = false) {
  const safe = safeExternalUrl(rawUrl);
  if (!safe) return;
  if (!list.some((item) => item.url === safe)) {
    list.push({ url: safe, fit, isVector });
  }
}

function pushDomainFavicons(list: LogoCandidate[], domainOrUrl: string) {
  try {
    const url = new URL(domainOrUrl.startsWith("http") ? domainOrUrl : `https://${domainOrUrl}`);
    const domain = url.hostname;
    pushCandidate(list, `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`, "contain");
    pushCandidate(list, `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`, "contain");
  } catch {
    // 무시
  }
}

function buildCandidates(name: string, ticker?: string | null, homepage?: string | null): LogoCandidate[] {
  const list: LogoCandidate[] = [];
  const normalizedTicker = ticker?.trim().toUpperCase() ?? "";

  // 1) 국내 6자리 종목: 고해상도 원형 fill 로고(480x480) + Parqet 벡터 폴백
  const krMatch = normalizedTicker.match(/^(\d{6})(?:\.(?:KS|KQ))?$/);
  if (krMatch) {
    const code6 = krMatch[1];
    pushCandidate(list, `https://static.toss.im/png-icons/securities/icn-sec-fill-${code6}.png`, "fill");
    pushCandidate(list, `https://assets.parqet.com/logos/symbol/${code6}.KS?format=svg`, "contain", true);
    pushCandidate(list, `https://assets.parqet.com/logos/symbol/${code6}.KQ?format=svg`, "contain", true);
  } else if (normalizedTicker) {
    // 2) 미국·아시아·동남아 상장 종목: 정식 심볼 로고 PNG/SVG 우선
    pushCandidate(
      list,
      `https://financialmodelingprep.com/image-stock/${encodeURIComponent(normalizedTicker)}.png`,
      "contain",
    );
    const parqetTicker = /^[A-Z]{1,4}\.[A-Z]$/.test(normalizedTicker)
      ? normalizedTicker.replace(".", "-")
      : normalizedTicker;
    pushCandidate(
      list,
      `https://assets.parqet.com/logos/symbol/${encodeURIComponent(parqetTicker)}?format=svg`,
      "contain",
      true,
    );
  }

  // 3) 공식 홈페이지 / 검증된 도메인 고해상도 파비콘 폴백 (32px 미만 저화질은 onLoad에서 차단)
  if (homepage) pushDomainFavicons(list, homepage);
  if (normalizedTicker && KNOWN_DOMAINS_BY_TICKER[normalizedTicker]) {
    pushDomainFavicons(list, KNOWN_DOMAINS_BY_TICKER[normalizedTicker]);
  }
  const cleanName = name.trim();
  if (KNOWN_DOMAINS_BY_NAME[cleanName]) {
    pushDomainFavicons(list, KNOWN_DOMAINS_BY_NAME[cleanName]);
  }

  return list;
}

function CompanyLogoInner({
  name,
  candidates,
  size,
  shape,
}: {
  name: string;
  candidates: LogoCandidate[];
  size: number;
  shape: "squircle" | "circle";
}) {
  const [failed, setFailed] = useState(false);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const active = !failed ? candidates[candidateIndex] : undefined;
  const isFill = active?.fit === "fill";
  const imgSize = isFill ? size : Math.max(18, Math.round(size * 0.68));
  const shapeClass = shape === "circle" ? " company-logo--circle" : "";

  const advanceOrFail = () => {
    if (candidateIndex < candidates.length - 1) {
      setCandidateIndex((index) => index + 1);
    } else {
      setFailed(true);
    }
  };

  return (
    <span
      className={`company-logo${shapeClass}${
        active ? (isFill ? " company-logo--fill-img" : " company-logo--has-img") : " company-logo--monogram"
      }`}
      style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.36)) }}
      aria-label={`${name} 로고`}
    >
      {active ? (
        <img
          src={active.url}
          alt=""
          width={imgSize}
          height={imgSize}
          className={isFill ? "company-logo-img--fill" : undefined}
          onLoad={(e) => {
            if (active.isVector) return;
            const img = e.currentTarget;
            // 16x16 기본 지구본 아이콘·저화질 파비콘을 걸러 다음 고해상도 후보 또는 모노그램으로 넘깁니다.
            if (img.naturalWidth < 32 || img.naturalHeight < 32) {
              advanceOrFail();
            }
          }}
          onError={advanceOrFail}
        />
      ) : (
        <strong>{name.trim().slice(0, 1) || "N"}</strong>
      )}
    </span>
  );
}

export default function CompanyLogo({
  name,
  ticker,
  homepage,
  size = 42,
  shape = "circle",
}: {
  name: string;
  ticker?: string | null;
  homepage?: string | null;
  size?: number;
  shape?: "squircle" | "circle";
}) {
  const candidates = useMemo(() => buildCandidates(name, ticker, homepage), [name, ticker, homepage]);
  const key = `${ticker ?? ""}:${name}:${homepage ?? ""}`;
  return <CompanyLogoInner key={key} name={name} candidates={candidates} size={size} shape={shape} />;
}
