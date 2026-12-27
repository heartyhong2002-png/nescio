// 종목의 해외 보도를 찾기 위한 영문명 매핑 (국내 대표주 + 아시아 4개국 대표주 35종).
export const GLOBAL_NAME_MAP: Record<string, string> = {
  // 국내 주요 대표주
  "000660": "SK Hynix",
  "005930": "Samsung Electronics",
  "035420": "Naver Corporation",
  "035720": "Kakao Corp",
  "373220": "LG Energy Solution",
  "005380": "Hyundai Motor",
  "000270": "Kia Corporation",
  "051910": "LG Chem",
  "006400": "Samsung SDI",
  "207940": "Samsung Biologics",

  // 일본 (TSE)
  "7203.T": "Toyota Motor",
  "6758.T": "Sony Group",
  "7974.T": "Nintendo",
  "8035.T": "Tokyo Electron",
  "9984.T": "SoftBank Group",
  "6861.T": "Keyence",
  "8306.T": "Mitsubishi UFJ MUFG",
  "9983.T": "Fast Retailing Uniqlo",
  "6857.T": "Advantest",
  "6501.T": "Hitachi",

  // 중국 상해 (SSE)
  "600519.SS": "Kweichow Moutai",
  "601398.SS": "ICBC Industrial Commercial Bank China",
  "601318.SS": "Ping An Insurance",
  "600036.SS": "China Merchants Bank",
  "601899.SS": "Zijin Mining",
  "600900.SS": "China Yangtze Power",

  // 중국 심천 (SZSE)
  "300750.SZ": "CATL Contemporary Amperex",
  "002594.SZ": "BYD Company",
  "000333.SZ": "Midea Group",
  "000858.SZ": "Wuliangye",
  "300760.SZ": "Mindray",

  // 홍콩 (HKEX)
  "0700.HK": "Tencent",
  "9988.HK": "Alibaba",
  "1810.HK": "Xiaomi",
  "1211.HK": "BYD Company",
  "3690.HK": "Meituan",
  "9618.HK": "JD.com",
  "0981.HK": "SMIC Semiconductor",
  "1299.HK": "AIA Group",

  // 대만 (TWSE)
  "2330.TW": "TSMC Taiwan Semiconductor",
  "2317.TW": "Foxconn Hon Hai",
  "2454.TW": "MediaTek",
  "2308.TW": "Delta Electronics",
  "2382.TW": "Quanta Computer",
  "2303.TW": "UMC United Microelectronics",

  // 싱가포르 (SGX)
  "D05.SI": "DBS Group Bank",
  "O39.SI": "OCBC Bank Singapore",
  "U11.SI": "UOB United Overseas Bank",
  "Z74.SI": "Singtel Singapore Telecommunications",
  "C6L.SI": "Singapore Airlines",

  // 베트남 (HOSE)
  "VIC.VN": "Vingroup Vietnam",
  "FPT.VN": "FPT Corporation Vietnam",
  "VCB.VN": "Vietcombank Vietnam",
  "HPG.VN": "Hoa Phat Group",
  "VNM.VN": "Vinamilk Vietnam",

  // 인도네시아 (IDX)
  "BBCA.JK": "Bank Central Asia BCA",
  "BBRI.JK": "Bank Rakyat Indonesia BRI",
  "BMRI.JK": "Bank Mandiri Indonesia",
  "TLKM.JK": "Telkom Indonesia",

  // 태국 (SET)
  "PTT.BK": "PTT Thailand",
  "CPALL.BK": "CP ALL Thailand",
  "AOT.BK": "Airports of Thailand AOT",
  "ADVANC.BK": "Advanced Info Service AIS",

  // 말레이시아 (BURSA)
  "1155.KL": "Maybank Malayan Banking",
  "1295.KL": "Public Bank Malaysia",
  "5347.KL": "Tenaga Nasional Malaysia",

  // 미국 주요 대표주 & ETF (NASDAQ / NYSE / AMEX)
  AAPL: "Apple",
  NVDA: "Nvidia",
  MSFT: "Microsoft",
  TSLA: "Tesla",
  AMZN: "Amazon",
  META: "Meta Platforms",
  GOOGL: "Alphabet Google",
  GOOG: "Alphabet Google",
  AVGO: "Broadcom",
  PLTR: "Palantir",
  LLY: "Eli Lilly",
  "BRK.B": "Berkshire Hathaway",
  SPY: "S&P 500 SPY",
  QQQ: "Nasdaq 100 QQQ",
  AMD: "AMD Advanced Micro Devices",
  INTC: "Intel",
  NFLX: "Netflix",
  V: "Visa",
  COST: "Costco",
  MU: "Micron Technology",
  JPM: "JPMorgan Chase",
  WMT: "Walmart",
  DIS: "Disney",
  BA: "Boeing",

  // 영국 (LSE)
  "AZN.L": "AstraZeneca",
  "SHEL.L": "Shell",
  "HSBA.L": "HSBC",
  "ULVR.L": "Unilever",
  "BP.L": "BP",
  "RIO.L": "Rio Tinto",

  // 독일 (XETRA)
  "SAP.DE": "SAP",
  "SIE.DE": "Siemens",
  "ALV.DE": "Allianz",
  "DTE.DE": "Deutsche Telekom",
  "MBG.DE": "Mercedes-Benz",
  "BMW.DE": "BMW",

  // 프랑스 (PAR)
  "MC.PA": "LVMH",
  "RMS.PA": "Hermes",
  "OR.PA": "L'Oreal",
  "TTE.PA": "TotalEnergies",
  "SAN.PA": "Sanofi",
  "AIR.PA": "Airbus",

  // 네덜란드 (AMS)
  "ASML.AS": "ASML",
  "INGA.AS": "ING Groep",
  "ADYEN.AS": "Adyen",
  "PHIA.AS": "Philips",

  // 스위스 (SIX)
  "NESN.SW": "Nestle",
  "NOVN.SW": "Novartis",
  "ROG.SW": "Roche",
  "UBSG.SW": "UBS",
  "ABBN.SW": "ABB",
};

const US_KO_NAME_MAP: Record<string, string> = {
  AAPL: "애플",
  NVDA: "엔비디아",
  MSFT: "마이크로소프트",
  TSLA: "테슬라",
  AMZN: "아마존",
  META: "메타",
  GOOGL: "구글 알파벳",
  GOOG: "구글 알파벳",
  AVGO: "브로드컴",
  PLTR: "팔란티어",
  LLY: "일라이 릴리",
  "BRK.B": "버크셔 해서웨이",
  SPY: "S&P 500",
  QQQ: "나스닥 100",
  AMD: "AMD",
  INTC: "인텔",
  NFLX: "넷플릭스",
  V: "비자",
  COST: "코스트코",
  MU: "마이크론",

  // 유럽 주요 대표주
  "AZN.L": "아스트라제네카",
  "SHEL.L": "쉘",
  "HSBA.L": "HSBC",
  "SAP.DE": "SAP",
  "SIE.DE": "지멘스",
  "ALV.DE": "알리안츠",
  "MC.PA": "LVMH 루이비통",
  "RMS.PA": "에르메스",
  "OR.PA": "로레알",
  "TTE.PA": "토탈에너지스",
  "ASML.AS": "ASML",
  "NESN.SW": "네슬레",
  "NOVN.SW": "노바티스",
  "ROG.SW": "로슈",
};

function hasHangul(value: string): boolean {
  return /[가-힣]/.test(value);
}

/** "도요타자동차 (Toyota)" 같은 표시명에서 한국어 검색용 이름을 추린다. */
export function extractKoreanSearchName(name: string, ticker?: string): string {
  const trimmed = name.trim();
  const withoutParen = trimmed.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  if (withoutParen && hasHangul(withoutParen)) return withoutParen;
  if (ticker) {
    const koMapped = US_KO_NAME_MAP[ticker.trim().toUpperCase()];
    if (koMapped) return koMapped;
  }
  return trimmed;
}

/**
 * 영문 Google News 검색어를 결정한다.
 * 1) GLOBAL_NAME_MAP 우선
 * 2) "도요타자동차 (Toyota)" 형태의 괄호 안 영문명 추출
 * 3) 한글이 없는 영문 종목명 자체 사용
 */
export function extractEnglishSearchName(name: string, ticker?: string): string | undefined {
  if (ticker) {
    const normalized = ticker.trim().toUpperCase();
    if (GLOBAL_NAME_MAP[normalized]) return GLOBAL_NAME_MAP[normalized];
  }
  const parenMatch = name.match(/\(([A-Za-z0-9&.\-\s]{2,})\)/);
  if (parenMatch?.[1]?.trim()) {
    return parenMatch[1].trim();
  }
  const trimmed = name.trim();
  if (trimmed && !hasHangul(trimmed) && /[A-Za-z]{2,}/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

// 아시아 4개국 대표주 35종의 현지 언어 종목명 매핑 (Google News 현지 로케일 RSS 검색용)
export const LOCAL_NAME_MAP: Record<string, string> = {
  // 일본 (TSE — 일본어)
  "7203.T": "トヨタ",
  "6758.T": "ソニー",
  "7974.T": "任天堂",
  "8035.T": "東京エレクトロン",
  "9984.T": "ソフトバンクグループ",
  "6861.T": "キーエンス",
  "8306.T": "三菱UFJ",
  "9983.T": "ファーストリテイリング",
  "6857.T": "アドバンテスト",
  "6501.T": "日立製作所",

  // 중국 상해 (SSE — 중국어 간체)
  "600519.SS": "贵州茅台",
  "601398.SS": "工商银行",
  "601318.SS": "中国平安",
  "600036.SS": "招商银行",
  "601899.SS": "紫金矿业",
  "600900.SS": "长江电力",

  // 중국 심천 (SZSE — 중국어 간체)
  "300750.SZ": "宁德时代",
  "002594.SZ": "比亚迪",
  "000333.SZ": "美的集团",
  "000858.SZ": "五粮液",
  "300760.SZ": "迈瑞医疗",

  // 홍콩 (HKEX — 중국어 번체)
  "0700.HK": "騰訊",
  "9988.HK": "阿里巴巴",
  "1810.HK": "小米",
  "1211.HK": "比亞迪",
  "3690.HK": "美團",
  "9618.HK": "京東",
  "0981.HK": "中芯國際",
  "1299.HK": "友邦保險",

  // 대만 (TWSE — 중국어 번체)
  "2330.TW": "台積電",
  "2317.TW": "鴻海",
  "2454.TW": "聯發科",
  "2308.TW": "台達電",
  "2382.TW": "廣達",
  "2303.TW": "聯電",

  // 싱가포르 (SGX — 영어)
  "D05.SI": "DBS Group",
  "O39.SI": "OCBC",
  "U11.SI": "UOB",
  "Z74.SI": "Singtel",
  "C6L.SI": "Singapore Airlines",

  // 베트남 (HOSE — 베트남어)
  "VIC.VN": "Vingroup",
  "FPT.VN": "FPT",
  "VCB.VN": "Vietcombank",
  "HPG.VN": "Hòa Phát",
  "VNM.VN": "Vinamilk",

  // 인도네시아 (IDX — 인도네시아어)
  "BBCA.JK": "Bank Central Asia",
  "BBRI.JK": "Bank Rakyat Indonesia",
  "BMRI.JK": "Bank Mandiri",
  "TLKM.JK": "Telkom Indonesia",

  // 태국 (SET — 태국어/영문)
  "PTT.BK": "ปตท",
  "CPALL.BK": "ซีพี ออลล์",
  "AOT.BK": "ท่าอากาศยานไทย",
  "ADVANC.BK": "แอดวานซ์ อินโฟร์",

  // 말레이시아 (BURSA — 영어)
  "1155.KL": "Maybank",
  "1295.KL": "Public Bank",
  "5347.KL": "Tenaga Nasional",

  // 유럽 5대 거래소 (.L / .DE / .PA / .AS / .SW)
  "AZN.L": "AstraZeneca",
  "SHEL.L": "Shell",
  "SAP.DE": "SAP",
  "SIE.DE": "Siemens",
  "MC.PA": "LVMH",
  "RMS.PA": "Hermès",
  "OR.PA": "L'Oréal",
  "ASML.AS": "ASML",
  "NESN.SW": "Nestlé",
  "NOVN.SW": "Novartis",
};

export type NewsLanguage =
  | "ko"
  | "en"
  | "ja"
  | "zh-CN"
  | "zh-TW"
  | "vi"
  | "id"
  | "th"
  | "de"
  | "fr"
  | "nl";

const EU_SUFFIX_META: Record<
  string,
  { market: "LSE" | "XETRA" | "PAR" | "AMS" | "SIX"; currency: "GBP" | "EUR" | "CHF" }
> = {
  ".L": { market: "LSE", currency: "GBP" },
  ".DE": { market: "XETRA", currency: "EUR" },
  ".PA": { market: "PAR", currency: "EUR" },
  ".AS": { market: "AMS", currency: "EUR" },
  ".SW": { market: "SIX", currency: "CHF" },
};

export function isEuropeanTicker(ticker: string): boolean {
  const normalized = ticker.trim().toUpperCase();
  return Object.keys(EU_SUFFIX_META).some((suffix) => normalized.endsWith(suffix));
}

export function inferEuropeanMarketFromTicker(
  ticker: string,
): "LSE" | "XETRA" | "PAR" | "AMS" | "SIX" | null {
  const normalized = ticker.trim().toUpperCase();
  for (const [suffix, meta] of Object.entries(EU_SUFFIX_META)) {
    if (normalized.endsWith(suffix)) return meta.market;
  }
  return null;
}

export function inferEuropeanCurrencyFromTicker(ticker: string): "GBP" | "EUR" | "CHF" | null {
  const normalized = ticker.trim().toUpperCase();
  for (const [suffix, meta] of Object.entries(EU_SUFFIX_META)) {
    if (normalized.endsWith(suffix)) return meta.currency;
  }
  return null;
}

/**
 * 영국 LSE(.L) 종목의 Yahoo Finance 펜스(GBp/GBX) 단위 호가·목표가를 파운드(GBP)로 정규화할지 판별한다.
 */
export function shouldScaleUkPenceToGbp(params: {
  ticker: string;
  quoteCurrency?: string | null;
  quoteRegularMarketPrice?: number | null;
  fdCurrentPrice?: number | null;
}): boolean {
  const normalized = params.ticker.trim().toUpperCase();
  if (!normalized.endsWith(".L")) return false;
  const qCur = (params.quoteCurrency ?? "").trim();
  if (qCur === "GBp" || qCur === "GBX") return true;
  if (
    typeof params.quoteRegularMarketPrice === "number" &&
    params.quoteRegularMarketPrice > 0 &&
    typeof params.fdCurrentPrice === "number" &&
    params.fdCurrentPrice > 0
  ) {
    const ratio = params.fdCurrentPrice / params.quoteRegularMarketPrice;
    if (ratio >= 80 && ratio <= 125) return true;
  }
  return false;
}

/**
 * 영국 .L 종목 펜스(GBp) 기준 현재가·목표가를 100으로 나누어 파운드(GBP) 단위로 정규화한다.
 */
export function normalizeUkPencePrices<
  T extends {
    currentPrice: number | null;
    averageTargetPrice: number | null;
    highTargetPrice: number | null;
    lowTargetPrice: number | null;
  },
>(summary: T, scaleToGbp: boolean): T {
  if (!scaleToGbp) return summary;
  const div100 = (v: number | null) => (v !== null ? Math.round((v / 100) * 100) / 100 : null);
  return {
    ...summary,
    currentPrice: div100(summary.currentPrice),
    averageTargetPrice: div100(summary.averageTargetPrice),
    highTargetPrice: div100(summary.highTargetPrice),
    lowTargetPrice: div100(summary.lowTargetPrice),
  };
}

export type LocalNewsLocaleConfig = {
  query: string;
  hl: string;
  gl: string;
  ceid: string;
  language: NewsLanguage;
  label: string;
};

/**
 * 해외 티커(.T/.SS/.SZ/.HK/.TW/.TWO/.SI/.VN/.JK/.BK/.KL)에 대응하는 현지 언어 Google News RSS 로케일과 검색 쿼리를 반환한다.
 * - 매핑된 대표주: "{현지명} OR {코드}" (예: "トヨタ OR 7203", "台積電 OR 2330")
 * - 미등록 해외 종목: "{영문명/shortName} OR {코드}" 또는 "{코드}"
 */
export function extractLocalNewsConfig(
  name: string,
  ticker?: string,
  shortName?: string,
): LocalNewsLocaleConfig | null {
  if (!ticker) return null;
  const normalized = ticker.trim().toUpperCase();

  // 미국 주식/ETF (접미사 없음 또는 클래스주 .A/.B 형태): 미국 영문 Google News RSS
  if (!isEuropeanTicker(normalized) && /^[A-Z]{1,5}(\.[A-Z])?$/.test(normalized)) {
    const englishName = (shortName || extractEnglishSearchName(name, normalized) || "").trim();
    const query = englishName ? `${englishName} OR ${normalized} stock` : `${normalized} stock`;
    return {
      hl: "en-US",
      gl: "US",
      ceid: "US:en",
      language: "en",
      label: "구글뉴스(미국)",
      query,
    };
  }

  const dotIdx = normalized.lastIndexOf(".");
  if (dotIdx <= 0) return null;

  const code = normalized.slice(0, dotIdx);
  const suffix = normalized.slice(dotIdx);

  let locale: Omit<LocalNewsLocaleConfig, "query"> | null = null;
  if (suffix === ".T") {
    locale = { hl: "ja", gl: "JP", ceid: "JP:ja", language: "ja", label: "구글뉴스(일본어)" };
  } else if (suffix === ".TW" || suffix === ".TWO") {
    locale = { hl: "zh-TW", gl: "TW", ceid: "TW:zh-Hant", language: "zh-TW", label: "구글뉴스(대만어)" };
  } else if (suffix === ".SS" || suffix === ".SZ") {
    locale = { hl: "zh-CN", gl: "CN", ceid: "CN:zh-Hans", language: "zh-CN", label: "구글뉴스(중국어)" };
  } else if (suffix === ".HK") {
    locale = { hl: "zh-HK", gl: "HK", ceid: "HK:zh-Hant", language: "zh-TW", label: "구글뉴스(홍콩어)" };
  } else if (suffix === ".SI") {
    locale = { hl: "en-SG", gl: "SG", ceid: "SG:en", language: "en", label: "구글뉴스(싱가포르)" };
  } else if (suffix === ".VN") {
    locale = { hl: "vi", gl: "VN", ceid: "VN:vi", language: "vi", label: "구글뉴스(베트남어)" };
  } else if (suffix === ".JK") {
    locale = { hl: "id", gl: "ID", ceid: "ID:id", language: "id", label: "구글뉴스(인도네시아어)" };
  } else if (suffix === ".BK") {
    locale = { hl: "th", gl: "TH", ceid: "TH:th", language: "th", label: "구글뉴스(태국어)" };
  } else if (suffix === ".KL") {
    locale = { hl: "en-MY", gl: "MY", ceid: "MY:en", language: "en", label: "구글뉴스(말레이시아)" };
  } else if (suffix === ".L") {
    locale = { hl: "en-GB", gl: "GB", ceid: "GB:en", language: "en", label: "구글뉴스(영국)" };
  } else if (suffix === ".DE") {
    locale = { hl: "de", gl: "DE", ceid: "DE:de", language: "de", label: "구글뉴스(독일어)" };
  } else if (suffix === ".PA") {
    locale = { hl: "fr", gl: "FR", ceid: "FR:fr", language: "fr", label: "구글뉴스(프랑스어)" };
  } else if (suffix === ".AS") {
    locale = { hl: "nl", gl: "NL", ceid: "NL:nl", language: "nl", label: "구글뉴스(네덜란드어)" };
  } else if (suffix === ".SW") {
    locale = { hl: "de-CH", gl: "CH", ceid: "CH:de", language: "de", label: "구글뉴스(스위스)" };
  }
  if (!locale) return null;

  const localName = LOCAL_NAME_MAP[normalized];
  if (localName) {
    return { ...locale, query: `${localName} OR ${code}` };
  }
  const rawFallback = (shortName || extractEnglishSearchName(name, normalized) || "").trim();
  const fallbackName = rawFallback
    .replace(/,?\s*\bCo\.?,?\s*Ltd\.?$/i, "")
    .replace(/,?\s*\bLimited\.?$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const query = fallbackName ? `${fallbackName} OR ${code}` : code;
  return { ...locale, query };
}

/**
 * 직접 RSS가 없는 메이저 언론사(일본 요미우리·닛케이·로이터JP, 미국 CNN·Reuters, 대만 공상시보 등)를
 * 종목별로 정밀 타겟팅하기 위한 Google News site: 필터 설정을 반환한다.
 */
export function extractMajorMediaSiteConfig(
  name: string,
  ticker?: string,
  shortName?: string,
): LocalNewsLocaleConfig | null {
  const base = extractLocalNewsConfig(name, ticker, shortName);
  if (!base || !ticker) return null;
  const normalized = ticker.trim().toUpperCase();

  let sitesQuery = "";
  let label = "메이저 언론 지정";
  if (!isEuropeanTicker(normalized) && /^[A-Z]{1,5}(\.[A-Z])?$/.test(normalized)) {
    sitesQuery =
      "(site:cnn.com OR site:reuters.com OR site:wsj.com OR site:bloomberg.com OR site:barrons.com OR site:marketwatch.com OR site:cnbc.com OR site:economist.com OR site:forbes.com OR site:ft.com)";
    label = "미국 메이저 경제지(WSJ/Bloomberg/Barron's/FT/CNBC)";
  } else if (normalized.endsWith(".T")) {
    sitesQuery =
      "(site:nikkei.com OR site:yomiuri.co.jp OR site:asahi.com OR site:mainichi.jp OR site:diamond.jp OR site:toyokeizai.net OR site:kabutan.jp OR site:minkabu.jp OR site:bloomberg.co.jp OR site:jp.reuters.com)";
    label = "일본 메이저 경제지·투자지(닛케이/다이아몬드/카부탄/로이터JP)";
  } else if (normalized.endsWith(".TW") || normalized.endsWith(".TWO")) {
    sitesQuery = "(site:money.udn.com OR site:ctee.com.tw OR site:digitimes.com.tw OR site:cw.com.tw OR site:businesstoday.com.tw OR site:cna.com.tw)";
    label = "대만 메이저 경제지(경제일보/공상시보/디지타임스/천하)";
  } else if (normalized.endsWith(".SS") || normalized.endsWith(".SZ") || normalized.endsWith(".HK")) {
    sitesQuery = "(site:scmp.com OR site:caixin.com OR site:yicai.com OR site:cls.cn OR site:stcn.com OR site:21jingji.com OR site:aastocks.com OR site:hkej.com)";
    label = "중화권 메이저 경제지(SCMP/차이신/증권시보/AAStocks)";
  } else if (normalized.endsWith(".SI")) {
    sitesQuery = "(site:straitstimes.com OR site:channelnewsasia.com OR site:businesstimes.com.sg)";
    label = "싱가포르 메이저 언론(ST/CNA/BT)";
  } else if (normalized.endsWith(".VN")) {
    sitesQuery = "(site:vnexpress.net OR site:tuoitre.vn OR site:cafef.vn OR site:vietnamnews.vn)";
    label = "베트남 메이저 언론(VnExpress/TuoiTre)";
  } else if (normalized.endsWith(".JK")) {
    sitesQuery = "(site:kompas.com OR site:kontan.co.id OR site:cnbcindonesia.com OR site:thejakartapost.com)";
    label = "인니 메이저 언론(Kompas/Kontan)";
  } else if (normalized.endsWith(".BK")) {
    sitesQuery = "(site:bangkokpost.com OR site:nationthailand.com OR site:kaohoon.com)";
    label = "태국 메이저 언론(BangkokPost/Nation)";
  } else if (normalized.endsWith(".KL")) {
    sitesQuery = "(site:thestar.com.my OR site:nst.com.my OR site:theedgemalaysia.com)";
    label = "말련 메이저 언론(TheStar/NST/TheEdge)";
  } else if (normalized.endsWith(".L")) {
    sitesQuery = "(site:ft.com OR site:reuters.com OR site:economist.com OR site:cityam.com OR site:bbc.com OR site:theguardian.com)";
    label = "영국 메이저 경제지(FT/Economist/CityAM/Reuters)";
  } else if (normalized.endsWith(".DE")) {
    sitesQuery = "(site:handelsblatt.com OR site:faz.net OR site:manager-magazin.de OR site:boersen-zeitung.de OR site:boerse-online.de)";
    label = "독일 메이저 경제지(Handelsblatt/FAZ/Börsen-Zeitung)";
  } else if (normalized.endsWith(".PA")) {
    sitesQuery = "(site:lesechos.fr OR site:lefigaro.fr OR site:boursier.com OR site:zonebourse.com OR site:boursorama.com)";
    label = "프랑스 메이저 경제지(LesEchos/Zonebourse/Boursier)";
  } else if (normalized.endsWith(".AS")) {
    sitesQuery = "(site:fd.nl OR site:nu.nl OR site:nos.nl)";
    label = "네덜란드 메이저 언론(FD/NU)";
  } else if (normalized.endsWith(".SW")) {
    sitesQuery = "(site:nzz.ch OR site:swissinfo.ch OR site:fuw.ch OR site:cash.ch)";
    label = "스위스 메이저 경제지(NZZ/FuW/Cash)";
  }

  if (!sitesQuery) return null;
  return {
    ...base,
    query: `${sitesQuery} (${base.query})`,
    label,
  };
}

/**
 * 현지 증권사 리포트 · 애널리스트 투자의견 · 전문가 분석을 타겟팅하는 Google News 쿼리를 반환한다.
 */
export function extractExpertOpinionConfig(
  name: string,
  ticker?: string,
  shortName?: string,
): LocalNewsLocaleConfig | null {
  const base = extractLocalNewsConfig(name, ticker, shortName);
  if (!base || !ticker) return null;
  const normalized = ticker.trim().toUpperCase();

  let opinionTerms = "";
  let label = "증권사 리포트·전문가 의견";
  if (normalized.endsWith(".T")) {
    opinionTerms = "(目標株価 OR レーティング OR アナリスト OR 証券 OR 野村 OR 大和 OR analyst OR \"price target\")";
    label = "일본 증권사 리포트·전문가 의견";
  } else if (normalized.endsWith(".TW") || normalized.endsWith(".TWO")) {
    opinionTerms = "(目標價 OR 外資 OR 評等 OR 法人 OR 報告 OR analyst OR \"price target\")";
    label = "대만 증권사·외국계 리포트";
  } else if (normalized.endsWith(".SS") || normalized.endsWith(".SZ") || normalized.endsWith(".HK")) {
    opinionTerms = "(研报 OR 目标价 OR 评级 OR 券商 OR 机构 OR analyst OR \"price target\")";
    label = "중화권 증권사 리포트·전문가 의견";
  } else {
    opinionTerms =
      "(analyst OR \"price target\" OR \"research report\" OR upgrade OR downgrade OR Goldman OR \"Morgan Stanley\" OR JPMorgan OR UBS OR Nomura OR Barclays)";
    label = "글로벌 IB·전문가 리포트";
  }

  return {
    ...base,
    query: `(${base.query}) ${opinionTerms}`,
    label,
  };
}
