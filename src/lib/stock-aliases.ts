import type { Stock } from "./types";

/**
 * 국내 주식 줄임말·별칭·영문 표기 매핑.
 * 키는 정규화된 정식 종목명(예: "삼성전자"), 값은 사용자가 입력할 수 있는 대표 별칭들.
 */
export const DOMESTIC_STOCK_ALIASES: ReadonlyArray<{ name: string; aliases: readonly string[] }> = [
  { name: "삼성전자", aliases: ["삼전", "samsung", "sec"] },
  { name: "삼성전자우", aliases: ["삼전우"] },
  { name: "SK하이닉스", aliases: ["하닉", "스닉", "스크하이닉스", "hynix", "skhynix"] },
  { name: "현대차", aliases: ["현차", "현대자동차", "hyundai"] },
  { name: "기아", aliases: ["기아차", "기아자동차", "kia"] },
  { name: "현대모비스", aliases: ["현모", "모비스", "mobis"] },
  { name: "LG에너지솔루션", aliases: ["엔솔", "엘솔", "엘지엔솔", "lg엔솔", "lg에너지", "lgensol"] },
  { name: "삼성SDI", aliases: ["삼디", "삼성에스디아이", "에스디아이", "sdi"] },
  { name: "LG화학", aliases: ["엘화", "엘지화학", "lgchem"] },
  { name: "LG전자", aliases: ["엘전", "엘지전자", "lge"] },
  { name: "NAVER", aliases: ["네이바", "네이버", "naver"] },
  { name: "카카오", aliases: ["카톡", "kakao"] },
  { name: "카카오뱅크", aliases: ["카뱅", "kakaobank"] },
  { name: "카카오페이", aliases: ["카페", "카페이", "kakaopay"] },
  { name: "삼성바이오로직스", aliases: ["삼바", "삼바로", "samsungbio"] },
  { name: "셀트리온", aliases: ["셀트", "celltrion"] },
  { name: "알테오젠", aliases: ["알테", "alteogen"] },
  { name: "에코프로", aliases: ["에코", "ecopro"] },
  { name: "에코프로비엠", aliases: ["에코비엠", "에코프로bm", "ecoprobm"] },
  { name: "POSCO홀딩스", aliases: ["포홀", "포스코홀딩스", "포스코", "posco"] },
  { name: "포스코퓨처엠", aliases: ["포퓨", "포스코퓨처"] },
  { name: "두산에너빌리티", aliases: ["두빌", "두산에너"] },
  { name: "한미반도체", aliases: ["한미반", "hanmi"] },
  { name: "한화에어로스페이스", aliases: ["한화에어로", "한에"] },
  { name: "한화오션", aliases: ["한오", "한화오션"] },
  { name: "크래프톤", aliases: ["크래프", "krafton"] },
  { name: "하이브", aliases: ["hybe"] },
  { name: "KB금융", aliases: ["국민은행", "케이비", "kb"] },
  { name: "신한지주", aliases: ["신한", "신한은행"] },
  { name: "하나금융지주", aliases: ["하나금융", "하나은행"] },
  { name: "삼성생명", aliases: ["삼생"] },
  { name: "삼성화재", aliases: ["삼화"] },
  { name: "삼성물산", aliases: ["삼물"] },
  { name: "삼성전기", aliases: ["삼전기"] },
  { name: "KT", aliases: ["케이티"] },
  { name: "SK텔레콤", aliases: ["에스케이텔레콤", "스크텔레콤", "skt"] },
  { name: "SK이노베이션", aliases: ["스크이노", "에스케이이노", "sk이노"] },
  { name: "SK스퀘어", aliases: ["스크스퀘어", "sk스퀘어"] },
  { name: "HD현대중공업", aliases: ["현대중공업", "현중"] },
  { name: "HMM", aliases: ["현대상선", "에이치엠엠"] },
  { name: "리노공업", aliases: ["리노"] },
  { name: "유한양행", aliases: ["유한"] },
];

/**
 * 클라이언트·서버 공용 해외 주식 대표 줄임말 -> 영문 키워드 매핑.
 */
export const OVERSEAS_SHORT_ALIASES: ReadonlyArray<{ aliases: readonly string[]; keyword: string }> = [
  { aliases: ["엔비", "엔비디아"], keyword: "NVIDIA" },
  { aliases: ["마소", "마이크로소프트"], keyword: "Microsoft" },
  { aliases: ["애플"], keyword: "Apple" },
  { aliases: ["구글", "알파벳"], keyword: "Alphabet" },
  { aliases: ["페북", "페이스북", "메타"], keyword: "Meta" },
  { aliases: ["아마존"], keyword: "Amazon" },
  { aliases: ["테슬", "테슬라"], keyword: "Tesla" },
  { aliases: ["넷플", "넷플릭스"], keyword: "Netflix" },
  { aliases: ["브컴", "브로드컴"], keyword: "Broadcom" },
  { aliases: ["팔란", "팔란티어"], keyword: "Palantir" },
  { aliases: ["스벅", "스타벅스"], keyword: "Starbucks" },
  { aliases: ["코스트", "코스트코"], keyword: "Costco" },
  { aliases: ["버크셔"], keyword: "Berkshire" },
  { aliases: ["소뱅", "소프트뱅크"], keyword: "SoftBank" },
  { aliases: ["도요타", "토요타"], keyword: "Toyota" },
  { aliases: ["소니"], keyword: "Sony" },
  { aliases: ["아스믈", "에이에스엠엘"], keyword: "ASML" },
  { aliases: ["티에스엠", "티에스엠씨", "대만반도체"], keyword: "TSMC" },
  { aliases: ["루이비통", "루이뷔통"], keyword: "LVMH" },
];

export function compactSearchText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, "");
}

/**
 * 국내 줄임말·별칭을 정식 종목명으로 확장한다.
 * 예: "삼전" -> ["삼성전자"], "현차" -> ["현대차"], "하닉" -> ["SK하이닉스"]
 */
export function expandDomesticSearchAliases(query: string): string[] {
  const compact = compactSearchText(query);
  if (compact.length < 2) return [];

  const exactMatches: string[] = [];
  const prefixMatches: string[] = [];

  for (const entry of DOMESTIC_STOCK_ALIASES) {
    const normalizedAliases = entry.aliases.map(compactSearchText);
    if (normalizedAliases.includes(compact)) {
      exactMatches.push(entry.name);
      continue;
    }
    if (normalizedAliases.some((alias) => alias.startsWith(compact))) {
      prefixMatches.push(entry.name);
    }
  }

  const list = exactMatches.length > 0 ? exactMatches : prefixMatches;
  return [...new Set(list)].slice(0, 3);
}

/**
 * 종목명·티커 대소문자/공백 무시 부분 일치 + 국내 약칭 매칭을 수행한다.
 */
export function matchesStockQuery(stock: Pick<Stock, "ticker" | "name">, query: string): boolean {
  const compact = compactSearchText(query);
  if (!compact) return false;

  const compactName = compactSearchText(stock.name);
  const compactTicker = compactSearchText(stock.ticker);
  if (compactName.includes(compact) || compactTicker.includes(compact)) {
    return true;
  }

  const expandedNames = expandDomesticSearchAliases(query);
  if (expandedNames.length > 0 && expandedNames.some((official) => compactName.includes(compactSearchText(official)))) {
    return true;
  }

  for (const entry of OVERSEAS_SHORT_ALIASES) {
    if (entry.aliases.some((alias) => compactSearchText(alias) === compact || compactSearchText(alias).startsWith(compact))) {
      if (compactName.includes(compactSearchText(entry.keyword)) || compactTicker.includes(compactSearchText(entry.keyword))) {
        return true;
      }
    }
  }

  return false;
}

function scoreStockMatch(stock: Stock, query: string): number {
  const compact = compactSearchText(query);
  const compactTicker = compactSearchText(stock.ticker);
  const compactName = compactSearchText(stock.name);
  const expandedNames = expandDomesticSearchAliases(query).map(compactSearchText);

  if (compactTicker === compact) return 0;
  if (expandedNames.some((official) => compactName === official)) return 1;
  if (compactName === compact) return 2;
  if (compactTicker.startsWith(compact)) return 3;
  if (expandedNames.some((official) => compactName.startsWith(official))) return 4;
  if (compactName.startsWith(compact)) return 5;
  if (stock.market !== "ETF" && stock.market !== "ETN") return 6;
  return 7;
}

/**
 * 티커 정확 일치(대소문자 무시) 및 별칭 정식 종목명 일치를 최상단으로 정렬한다.
 */
export function rankStockSearchResults(stocks: Stock[], query: string): Stock[] {
  const trimmed = query.trim();
  if (!trimmed || stocks.length <= 1) return stocks;
  return [...stocks].sort((a, b) => scoreStockMatch(a, trimmed) - scoreStockMatch(b, trimmed));
}
