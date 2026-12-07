export type CompanyProductDetail = {
  name: string;
  category?: string;
  description: string;
};

export type CompanyProfileData = {
  ticker: string;
  name: string;
  sector: string | null;
  industry: string | null;
  oneLiner: string;
  revenueModel: string;
  flagshipProducts: string[];
  productDetails: CompanyProductDetail[];
  businessSegments: string[];
  ceo: string | null;
  ceoImageUrl?: string | null;
  headquarters: string | null;
  employees: number | null;
  website: string | null;
  sources?: string[];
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

export type WikipediaCompanyContext = {
  lang: "ko" | "en";
  title: string;
  extract: string;
  infoboxProducts: string[];
  infoboxWebsite?: string | null;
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

export function stripCorporateLegalSuffix(name: string): string {
  return name
    .replace(/\(주\)|주식회사|（주）/g, "")
    .replace(/,?\s*\b(?:Co\.,?\s*Ltd\.?|Corp(?:oration)?\.?|Inc\.?|Ltd\.?|Limited|PLC|plc|N\.V\.|S\.A\.|Holdings?|Group|Joint\s+Stock\s+Company|Public\s+Company\s+Limited)\b\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildWikiSearchQueries(
  ticker: string,
  displayName?: string | null,
  englishName?: string | null,
): { ko: string[]; en: string[] } {
  const koSet = new Set<string>();
  const enSet = new Set<string>();

  const cleanKo = displayName ? stripCorporateLegalSuffix(displayName) : "";
  const cleanEn = englishName ? stripCorporateLegalSuffix(englishName) : "";

  if (cleanKo && /[가-힣]/.test(cleanKo)) {
    koSet.add(`${cleanKo} (기업)`);
    koSet.add(cleanKo);
  }
  if (cleanEn && cleanEn.toUpperCase() !== ticker.toUpperCase()) {
    koSet.add(cleanEn);
  }

  if (englishName && englishName.trim()) {
    enSet.add(englishName.trim());
  }
  if (cleanEn) {
    enSet.add(cleanEn);
  }
  if (cleanKo && !/[가-힣]/.test(cleanKo) && cleanKo.toUpperCase() !== ticker.toUpperCase()) {
    enSet.add(cleanKo);
  }

  return {
    ko: [...koSet].slice(0, 3),
    en: [...enSet].slice(0, 3),
  };
}

export function isLikelyCorporateExtract(lang: "ko" | "en", extract: string): boolean {
  const head = extract.slice(0, 500).trim();
  if (!head) return false;
  if (lang === "ko") {
    return /(기업|회사|법인|주식회사|제조|플랫폼|서비스업|반도체|게임|비디오 게임|금융|은행|자동차|제약|바이오|유통|통신|포털|IT|테크|상장|지주회사|자회사)/.test(
      head,
    );
  }
  return /(company|corporation|multinational|conglomerate|designs|manufactures|develops|provides|provider|operates|headquartered|franchise|subsidiaries|enterprise|Inc\.|Co\.|Ltd\.)/i.test(
    head,
  );
}

export function cleanWikitextBlock(raw: string): string {
  let text = raw
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<br\s*\/?>/gi, ", ");

  for (let i = 0; i < 3; i++) {
    text = text.replace(
      /\{\{\s*(?:ublist|flatlist|plainlist|unbulleted list|hlist|nowrap|lang|llang)\s*\|([^{}]+)\}\}/gi,
      "$1",
    );
  }

  return text
    .replace(/\{\{\*\}\}/g, ", ")
    .replace(/\{\{[^}]*\}\}/g, " ")
    .replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/^\s*\*\s*/gm, ", ")
    .replace(/\|/g, ", ")
    .replace(/\s+/g, " ")
    .replace(/(?:,\s*){2,}/g, ", ")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .trim();
}

export function normalizeWebsiteUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  let candidate = raw.trim().replace(/^<|>$/g, "");
  if (!candidate || /^(?:javascript|data|vbscript|file):/i.test(candidate)) return null;
  if (candidate.startsWith("//")) candidate = `https:${candidate}`;
  else if (!/^https?:\/\//i.test(candidate) && /^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!parsed.hostname || /^(?:localhost|127\.|10\.|192\.168\.|0\.0\.0\.0)/i.test(parsed.hostname)) {
      return null;
    }
    return parsed.toString().replace(/\/$/, "") === `${parsed.protocol}//${parsed.hostname}`
      ? `${parsed.protocol}//${parsed.hostname}`
      : parsed.toString();
  } catch {
    return null;
  }
}

export function extractInfoboxWebsite(wikitext: string): string | null {
  if (!wikitext) return null;
  const lines = wikitext.split(/\r?\n/);
  for (const line of lines) {
    const fieldMatch = line.match(
      /^\|\s*(?:website|homepage|url|웹사이트|홈페이지|공식\s*웹사이트|공식\s*홈페이지)\s*=\s*(.+)$/i,
    );
    if (!fieldMatch) continue;
    const rawVal = fieldMatch[1]
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
      .trim();

    // {{URL|https://example.com}} 또는 {{official website|example.com}}
    const tmplMatch = rawVal.match(/\{\{\s*(?:URL|Official website|Official URL)\s*\|\s*(?:1=)?([^|}]+)/i);
    if (tmplMatch) {
      const normalized = normalizeWebsiteUrl(tmplMatch[1]);
      if (normalized) return normalized;
    }

    // [https://example.com label] 또는 일반 URL 텍스트
    const urlMatch = rawVal.match(/https?:\/\/[^\s\]|<>"']+|\bwww\.[a-z0-9.-]+\.[a-z]{2,}[^\s\]|<>"']*/i);
    if (urlMatch) {
      const normalized = normalizeWebsiteUrl(urlMatch[0]);
      if (normalized) return normalized;
    }
  }
  return null;
}

export function selectPrimaryCeoOfficer(
  officers: Array<{ name?: unknown; title?: unknown }>,
): string | null {
  if (!Array.isArray(officers) || officers.length === 0) return null;
  const valid = officers.filter(
    (o): o is { name: string; title?: string } => typeof o?.name === "string" && o.name.trim().length > 0,
  );
  if (valid.length === 0) return null;

  const pick = (pred: (title: string) => boolean) =>
    valid.find((o) => typeof o.title === "string" && pred(o.title));

  // 1순위: 그룹 전체 CEO (자회사/지역법인/연구소 CEO 제외)
  const topCeo =
    pick(
      (t) =>
        /\b(?:CEO|Chief Executive Officer)\b/i.test(t) &&
        !/\b(?:Region|Division|Group|Research Institute|Business Group|Subsidiary)\b/i.test(t),
    ) ??
    // 2순위: 임의 CEO / Chief Executive 직함
    pick((t) => /\b(?:CEO|Chief Executive)\b/i.test(t)) ??
    // 3순위: 부사장(Vice President / VP)이 아닌 단독 President
    pick((t) => /\bPresident\b/i.test(t) && !/\b(?:Vice\s+President|Senior\s+VP|Executive\s+VP|VP)\b/i.test(t)) ??
    // 4순위: 회장 / 의장
    pick((t) => /\b(?:Executive Chairman|Chairman)\b/i.test(t)) ??
    valid[0];

  return topCeo.name.replace(/\s+/g, " ").trim() || null;
}

export function normalizeOfficerNameForWiki(ceoName: string | null | undefined): string[] {
  if (!ceoName || typeof ceoName !== "string") return [];
  const cleaned = ceoName
    .replace(/\b(?:Mr|Ms|Mrs|Dr|Prof|Sir)\.?\s+/gi, "")
    .replace(/,?\s*\b(?:Ph\.?D\.?|M\.?D\.?|Jr\.?|Sr\.?|II|III|IV)\b\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];

  const variants = new Set<string>([cleaned]);
  const withoutMiddle = cleaned.replace(/\s+[A-Z]\.?\s+/g, " ").replace(/\s+/g, " ").trim();
  if (withoutMiddle && withoutMiddle !== cleaned) {
    variants.add(withoutMiddle);
  }
  return [...variants];
}

export function isSafePortraitImageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
  } catch {
    return null;
  }
  const lower = trimmed.toLowerCase();
  if (/\.svg(?:$|[?#])/i.test(lower)) return null;
  if (
    /(?:flag|icon|logo|insignia|crest|coat_of_arms|map|headquarter|campus|factory|wordmark|symbol|emblem|no_image|placeholder)/i.test(
      lower,
    )
  ) {
    return null;
  }
  return trimmed;
}

export type CeoWikiCandidate = {
  title?: string | null;
  description?: string | null;
  extract?: string | null;
  thumbnailUrl?: string | null;
  pageType?: string | null;
};

const EXECUTIVE_ROLE_PATTERN =
  /\b(?:CEO|chief executive|business(?:person|man|woman)?|executive|chairman|chairperson|industrialist|entrepreneur|president|founder|co-?founder|managing director)\b/i;
const EXECUTIVE_ROLE_KO_PATTERN = /기업인|기업가|경영|회장|사장|대표이사|부회장|창업자|CEO/;
const DISAMBIGUATION_PATTERN =
  /may refer to|topics referred to by the same term|동음이의/i;

function matchesTargetCeoName(text: string, cleanedCeoName: string): boolean {
  const lowerText = text.toLowerCase();
  if (/[가-힣]{2,}/.test(cleanedCeoName)) {
    return text.includes(cleanedCeoName);
  }

  const tokens = cleanedCeoName
    .split(/[\s-]+/)
    .map((t) => t.replace(/[^a-z0-9]/gi, "").toLowerCase())
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return false;

  const surname = tokens[tokens.length - 1];
  if (!lowerText.includes(surname)) return false;
  if (tokens.length === 1) return true;

  const otherTokens = tokens.slice(0, -1);
  return otherTokens.some((tok) => lowerText.includes(tok));
}

export function verifyCeoWikiCandidate(
  candidate: CeoWikiCandidate,
  ceoName: string | null | undefined,
  companyNames: string[] = [],
): string | null {
  if (!ceoName) return null;
  if (candidate.pageType === "disambiguation") return null;

  const safeThumb = isSafePortraitImageUrl(candidate.thumbnailUrl);
  if (!safeThumb) return null;

  const title = (candidate.title ?? "").trim();
  const desc = (candidate.description ?? "").trim();
  const extract = (candidate.extract ?? "").trim();
  const combined = `${desc} ${extract}`.trim();
  if (!combined || DISAMBIGUATION_PATTERN.test(desc) || DISAMBIGUATION_PATTERN.test(extract.slice(0, 140))) {
    return null;
  }

  const nameVariants = normalizeOfficerNameForWiki(ceoName);
  const nameMatches = nameVariants.some((variant) => matchesTargetCeoName(`${title} ${extract.slice(0, 200)}`, variant));
  if (!nameMatches) return null;

  const hasExecKeyword = EXECUTIVE_ROLE_PATTERN.test(combined) || EXECUTIVE_ROLE_KO_PATTERN.test(combined);
  const cleanedCompanies = companyNames
    .map((n) => stripCorporateLegalSuffix(n).trim())
    .filter((n) => n.length >= 2);
  const hasCompanyKeyword = cleanedCompanies.some((comp) =>
    combined.toLowerCase().includes(comp.toLowerCase()),
  );

  if (!hasExecKeyword && !hasCompanyKeyword) {
    return null;
  }

  return safeThumb;
}

export function extractInfoboxProducts(wikitext: string): string[] {
  if (!wikitext) return [];
  const fields: string[] = [];
  const lines = wikitext.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(
      /^\|\s*(products|services|brands|franchises|대표\s*제품|주요\s*제품|주요\s*서비스|제품|서비스)\s*=\s*(.*)$/i,
    );
    if (!match) continue;

    let buf = match[2];
    let braceDepth = (buf.match(/\{\{/g) || []).length - (buf.match(/\}\}/g) || []).length;

    while (
      i + 1 < lines.length &&
      (braceDepth > 0 || /^\s*\*/.test(lines[i + 1]) || !/^\s*[|}]/.test(lines[i + 1]))
    ) {
      if (/^\s*\|[^=]+=/.test(lines[i + 1]) && braceDepth <= 0) break;
      i++;
      buf += ` ${lines[i]}`;
      braceDepth += (lines[i].match(/\{\{/g) || []).length - (lines[i].match(/\}\}/g) || []).length;
      if (lines[i].trim() === "}}" && braceDepth <= 0) break;
    }

    const cleaned = cleanWikitextBlock(buf);
    if (cleaned && cleaned.length > 1 && !/^Complete list/i.test(cleaned)) {
      fields.push(`${match[1]}: ${cleaned}`);
    }
  }

  return fields.slice(0, 6);
}

function extractEnglishProductsFromSummary(summary: string): string[] {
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
  wikis: WikipediaCompanyContext[] = [],
  ceoImageUrl: string | null = null,
): CompanyProfileData {
  const name = (displayName || raw?.name || ticker).trim();
  const sectorKo = translateSectorToKorean(raw?.sector);
  const industry = raw?.industry?.trim() || null;
  const sectorDesc = [sectorKo, industry].filter(Boolean).join(" · ") || "글로벌 상장 기업";
  const hq = raw ? formatHeadquarters(raw) : null;
  const summary = raw?.longBusinessSummary?.trim() ?? "";

  const koWiki = wikis.find((w) => w.lang === "ko");
  const enWiki = wikis.find((w) => w.lang === "en");

  const firstKoSentence = koWiki?.extract
    ? koWiki.extract
        .split(/(?<=[.?!다요])\s+/)
        .slice(0, 2)
        .join(" ")
        .trim()
    : "";

  const oneLiner = firstKoSentence
    ? firstKoSentence
    : raw
      ? `${name}은(는) ${sectorDesc} 분야에서 핵심 제품과 서비스를 공급하는 기업입니다.`
      : `${name}(${ticker})의 공개 사업 개요 데이터를 불러오는 중이거나 제한적입니다.`;

  const revenueModel = summary
    ? `${sectorDesc} 영역에서 주력 제품 판매 및 관련 서비스·솔루션 공급을 통해 매출을 창출합니다. 세부 사업 비중과 실적은 공시 및 컨센서스 지표에서 함께 확인할 수 있습니다.`
    : `${name}의 세부 수익 구조 정보가 아직 충분히 집계되지 않았습니다. 아래 밸류체인·시그널 카드에서 연관 산업과 재무 흐름을 함께 살펴보세요.`;

  const infoboxItems = wikis
    .flatMap((w) => w.infoboxProducts)
    .flatMap((line) => line.replace(/^[^:]+:\s*/, "").split(/,\s*/))
    .map((item) => item.trim())
    .filter((item) => item.length >= 2 && item.length <= 36 && item !== "등");

  const extractedEn = extractEnglishProductsFromSummary(`${enWiki?.extract ?? ""} ${summary}`.trim());
  const combinedProducts = [...new Set([...infoboxItems, ...extractedEn])].slice(0, 6);
  const flagshipProducts = combinedProducts.length > 0 ? combinedProducts : industry ? [industry] : [];

  const productDetails: CompanyProductDetail[] = flagshipProducts.map((item) => ({
    name: item,
    category: sectorKo ?? undefined,
    description: `${name}이(가) 공급·서비스하는 주요 제품 또는 사업 영역입니다.`,
  }));

  const sources: string[] = [];
  if (raw) sources.push("Yahoo Finance");
  if (wikis.length > 0) sources.push("Wikipedia");

  const resolvedWebsite =
    normalizeWebsiteUrl(raw?.website) ??
    wikis.map((w) => w.infoboxWebsite).find((url): url is string => Boolean(url)) ??
    null;

  return {
    ticker: ticker.toUpperCase(),
    name,
    sector: sectorKo,
    industry,
    oneLiner,
    revenueModel,
    flagshipProducts,
    productDetails,
    businessSegments: sectorKo ? [sectorKo] : [],
    ceo: raw?.ceo?.replace(/\s+/g, " ").trim() || null,
    ceoImageUrl,
    headquarters: hq,
    employees: typeof raw?.fullTimeEmployees === "number" && raw.fullTimeEmployees > 0 ? raw.fullTimeEmployees : null,
    website: resolvedWebsite,
    sources,
    source: raw ? "yahoo+rule" : "fallback",
  };
}
