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
};

export type NewsLanguage = "ko" | "en" | "ja" | "zh-CN" | "zh-TW" | "vi" | "id" | "th";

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
  if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(normalized)) {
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
  }
  if (!locale) return null;

  const localName = LOCAL_NAME_MAP[normalized];
  if (localName) {
    return { ...locale, query: `${localName} OR ${code}` };
  }
  const fallbackName = (shortName || extractEnglishSearchName(name, normalized) || "").trim();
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
  if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(normalized)) {
    sitesQuery =
      "(site:cnn.com OR site:reuters.com OR site:wsj.com OR site:bloomberg.com OR site:nytimes.com OR site:apnews.com)";
    label = "미국 메이저 언론(CNN/Reuters/WSJ)";
  } else if (normalized.endsWith(".T")) {
    sitesQuery =
      "(site:yomiuri.co.jp OR site:nikkei.com OR site:asahi.com OR site:mainichi.jp OR site:jp.reuters.com)";
    label = "일본 메이저 언론(요미우리/닛케이/아사히/마이니치)";
  } else if (normalized.endsWith(".TW") || normalized.endsWith(".TWO")) {
    sitesQuery = "(site:money.udn.com OR site:ctee.com.tw OR site:udn.com OR site:cna.com.tw)";
    label = "대만 메이저 언론(경제일보/공상시보)";
  } else if (normalized.endsWith(".SS") || normalized.endsWith(".SZ") || normalized.endsWith(".HK")) {
    sitesQuery = "(site:scmp.com OR site:caixin.com OR site:yicai.com OR site:cls.cn)";
    label = "중화권 메이저 언론(SCMP/차이신/이차이)";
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
  }

  if (!sitesQuery) return null;
  return {
    ...base,
    query: `${sitesQuery} (${base.query})`,
    label,
  };
}
