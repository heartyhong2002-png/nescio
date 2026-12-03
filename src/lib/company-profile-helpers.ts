export type CompanyProfileData = {
  ticker: string;
  name: string;
  sector: string | null;
  industry: string | null;
  oneLiner: string;
  revenueModel: string;
  flagshipProducts: string[];
  businessSegments: string[];
  ceo: string | null;
  headquarters: string | null;
  employees: number | null;
  website: string | null;
  source: "yahoo+ai" | "yahoo+rule" | "fallback";
};

export type RawYahooCompanyProfile = {
  name?: string | null;
  sector?: string | null;
  industry?: string | null;
  longBusinessSummary?: string | null;
  website?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  fullTimeEmployees?: number | null;
  ceo?: string | null;
};

const SECTOR_KO_MAP: Record<string, string> = {
  Technology: "IT·테크",
  "Consumer Cyclical": "경기소비재",
  "Consumer Defensive": "필수소비재",
  "Communication Services": "커뮤니케이션·미디어",
  "Financial Services": "금융",
  Healthcare: "헬스케어·바이오",
  Industrials: "산업재·제조",
  Energy: "에너지",
  "Basic Materials": "소재·화학",
  Utilities: "유틸리티",
  "Real Estate": "부동산",
};

const COUNTRY_KO_MAP: Record<string, string> = {
  "United States": "미국",
  "South Korea": "대한민국",
  Japan: "일본",
  Taiwan: "대만",
  China: "중국",
  "Hong Kong": "홍콩",
  Singapore: "싱가포르",
  Vietnam: "베트남",
  Indonesia: "인도네시아",
  Thailand: "태국",
  Malaysia: "말레이시아",
  "United Kingdom": "영국",
  Germany: "독일",
  France: "프랑스",
  Netherlands: "네덜란드",
};

const OVERSEAS_SUFFIX_SET = new Set([
  ".T",
  ".SS",
  ".SZ",
  ".HK",
  ".TW",
  ".TWO",
  ".SI",
  ".VN",
  ".JK",
  ".BK",
  ".KL",
]);

export function translateSectorToKorean(sector: string | null | undefined): string | null {
  if (!sector || !sector.trim()) return null;
  const trimmed = sector.trim();
  return SECTOR_KO_MAP[trimmed] ?? trimmed;
}

export function formatHeadquarters(raw: Pick<RawYahooCompanyProfile, "city" | "country">): string | null {
  const countryRaw = raw.country?.trim() ?? "";
  const countryKo = COUNTRY_KO_MAP[countryRaw] ?? countryRaw;
  const city = raw.city?.trim() ?? "";
  if (countryKo && city) return `${countryKo} ${city}`;
  return countryKo || city || null;
}

/**
 * 티커로부터 Yahoo Finance quoteSummary 조회에 사용할 심볼 후보를 생성한다.
 * - 해외 티커: 그대로(미국 클래스주 BRK.B -> BRK-B 변환) 1개 반환
 * - 국내 6자리 티커: KOSPI(.KS)와 KOSDAQ(.KQ) 순으로 시도
 */
export function buildCompanyProfileYahooCandidates(ticker: string): string[] {
  const upper = ticker.trim().toUpperCase();
  if (!upper) return [];

  for (const suffix of OVERSEAS_SUFFIX_SET) {
    if (upper.endsWith(suffix)) {
      return [upper];
    }
  }

  // 국내 6자리 종목코드 (예: 005930, 000660, 0161M0 등)
  if (/^[0-9A-Z]{6}$/.test(upper) && /\d/.test(upper)) {
    return [`${upper}.KS`, `${upper}.KQ`];
  }

  // 미국 주식 클래스주 (BRK.B -> BRK-B)
  if (/^[A-Z]{1,5}\.[A-Z]$/.test(upper)) {
    return [upper.replace(".", "-")];
  }

  return [upper];
}

function extractEnglishProductsFromSummary(summary: string): string[] {
  // "offers ..." / "products include ..." / "operates through ... segments" 등의 구문에서
  // 대문자로 시작하는 주요 제품·브랜드명을 가볍게 추출한다.
  const candidates = new Set<string>();
  const matches = summary.match(/\b[A-Z][A-Za-z0-9+&-]{2,}(?:\s+[A-Z][A-Za-z0-9+&-]{1,}){0,2}\b/g) ?? [];
  const stopWords = new Set([
    "The",
    "This",
    "Company",
    "Corporation",
    "Inc",
    "Ltd",
    "Limited",
    "Group",
    "Holdings",
    "South Korea",
    "United States",
    "Japan",
    "Taiwan",
    "China",
    "Vietnam",
    "North America",
    "Europe",
    "Asia",
    "Asia Pacific",
    "January",
    "December",
  ]);
  for (const m of matches) {
    const clean = m.trim();
    if (stopWords.has(clean) || clean.length < 3 || clean.length > 32) continue;
    candidates.add(clean);
    if (candidates.size >= 5) break;
  }
  return [...candidates];
}

export function buildRuleBasedCompanyProfile(
  ticker: string,
  displayName: string,
  raw: RawYahooCompanyProfile | null,
): CompanyProfileData {
  const name = (displayName || raw?.name || ticker).trim();
  const sectorKo = translateSectorToKorean(raw?.sector);
  const industry = raw?.industry?.trim() || null;
  const sectorDesc = [sectorKo, industry].filter(Boolean).join(" · ") || "글로벌 상장 기업";
  const hq = raw ? formatHeadquarters(raw) : null;
  const summary = raw?.longBusinessSummary?.trim() ?? "";

  const oneLiner = raw
    ? `${name}은(는) ${sectorDesc} 분야에서 핵심 제품과 서비스를 공급하는 기업입니다.`
    : `${name}(${ticker})의 공개 사업 개요 데이터를 불러오는 중이거나 제한적입니다.`;

  const revenueModel = summary
    ? `${sectorDesc} 영역에서 주력 제품 판매 및 관련 서비스·솔루션 공급을 통해 매출을 창출합니다. 세부 사업 비중과 실적은 공시 및 컨센서스 지표에서 함께 확인할 수 있습니다.`
    : `${name}의 세부 수익 구조 정보가 아직 충분히 집계되지 않았습니다. 아래 밸류체인·시그널 카드에서 연관 산업과 재무 흐름을 함께 살펴보세요.`;

  const extracted = summary ? extractEnglishProductsFromSummary(summary) : [];
  const flagshipProducts = extracted.length > 0 ? extracted : industry ? [industry] : [];

  return {
    ticker: ticker.toUpperCase(),
    name,
    sector: sectorKo,
    industry,
    oneLiner,
    revenueModel,
    flagshipProducts,
    businessSegments: sectorKo ? [sectorKo] : [],
    ceo: raw?.ceo?.trim() || null,
    headquarters: hq,
    employees: typeof raw?.fullTimeEmployees === "number" && raw.fullTimeEmployees > 0 ? raw.fullTimeEmployees : null,
    website: raw?.website?.trim() || null,
    source: raw ? "yahoo+rule" : "fallback",
  };
}
