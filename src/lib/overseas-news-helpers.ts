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
};

function hasHangul(value: string): boolean {
  return /[가-힣]/.test(value);
}

/** "도요타자동차 (Toyota)" 같은 표시명에서 한국어 검색용 이름을 추린다. */
export function extractKoreanSearchName(name: string): string {
  const trimmed = name.trim();
  const withoutParen = trimmed.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  return withoutParen && hasHangul(withoutParen) ? withoutParen : trimmed;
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
