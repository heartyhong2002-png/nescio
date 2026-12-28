import type { NewsItem } from "./types";

/**
 * 다국어(한국·일본·중국·대만·홍콩·영문) 증시 뉴스 전용 전처리 파이프라인.
 *
 * 1. 유니코드 NFKC 정규화 & 10진/16진 HTML 엔티티 디코딩 (전각 문자/기호 정리)
 * 2. 언론사별 반복 접미사(`| ビジネス | 東洋経済オンライン` 등) 및 Google News 중복 description 제거
 * 3. 종목 직접 언급 + 증시 핵심 키워드(실적·수주·목표가·배당·외인수급) + 최신성 기반 관련성 랭킹
 * 4. 번역 결과 Sanity Check (깨진 유니코드 기호 `℉㎝` 및 엔화→원화 오역 탐지)
 */

const DIRECT_MEDIA_SOURCES = new Set([
  "한국경제",
  "아시아경제",
  "NHK 경제",
  "朝日新聞(아사히 경제)",
  "時事通信(지지통신)",
  "東洋経済(동양경제)",
  "Yahoo!ニュース",
  "Nikkei Asia",
  "鉅亨網(거형망)",
  "中央社(CNA)",
  "自由時報(LTN)",
  "新浪财经(시나재경)",
  "SCMP Business",
  "BBC Business",
  "The Guardian Business",
  "DW Business",
  "Financial Times",
  "Wall Street Journal",
  "Bloomberg",
  "Reuters",
  "Barron's",
  "CNBC",
  "OpenAlex 논문",
  "arXiv 논문",
]);

function isTrustedSource(source?: string): boolean {
  if (!source) return false;
  return DIRECT_MEDIA_SOURCES.has(source) || source.endsWith("보고서");
}

function isResearchKind(item: NewsItem): "paper" | "report" | "news" {
  if (item.title.startsWith("[논문]") || item.source === "OpenAlex 논문" || item.source === "arXiv 논문") {
    return "paper";
  }
  if (item.title.startsWith("[보고서]") || Boolean(item.source?.endsWith("보고서"))) {
    return "report";
  }
  return "news";
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

const HIGH_SIGNAL_KEYWORDS =
  /실적|영업이익|매출|수주|공급계약|목표가|목표주가|투자의견|애널리스트|리포트|배당|자사주|유상증자|외국인|기관|공매도|가이던스|어닝|신고가|급등|급락|관세|금리|제재|業績|営業利益|上方修正|下方修正|決算|配当|自社株|受注|目標株価|レーティング|アナリスト|増益|減益|财报|財報|营收|營收|净利润|淨利|分红|分紅|目标价|目標價|研报|研報|评级|評級|外资|外資|法说会|法說會|订单|訂單|业绩|業績|cổ phiếu|lợi nhuận|doanh thu|cổ tức|khối ngoại|saham|laba|pendapatan|dividen|หุ้น|กำไร|รายได้|ปันผล|earnings|revenue|profit|guidance|target|price target|dividend|buyback|upgrade|downgrade|forecast|margin|surge|plunge|analyst|outlook|valuation|consensus|tariff|sanction|rate/i;

const LOW_SIGNAL_NOISE_PATTERN =
  /\[(특징주|마감시황|장중시황|시황|표|인사|부고|포토|게시판|카드뉴스|영상|동영상)\]|외\s*\d+\s*종목|관련주\s*(강세|급등|약세|들썩|주목)|테마주|live updates|stock price today|share price quote|market size forecast 20/i;

const INVISIBLE_CHARS_REGEX = /[\u0000-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\uFEFF]/g;

const WIRE_PREFIX_REGEX =
  /^(?:\s*(?:\[(?:속보|단독|종합|업데이트|1보|2보|3보|긴급|Exclusive|Breaking|Update)\]|(?:BREAKING|EXCLUSIVE|CORRECTED|RPT|UPDATE\s*\d*)\s*[:\-–—]))+\s*/i;

const DESC_BOILERPLATE_REGEX =
  /(?:무단\s*전재\s*(?:및\s*)?재배포\s*금지.*$|저작권자\s*©.*$|Copyright\s*©.*$|All\s+rights\s+reserved\.?.*$|Read\s+more\s*(?:at|on)?\s*\S*\.?$|(?:Click\s+here|Subscribe\s+to)\s+.*$)/i;

const WORD_STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "has", "have", "had", "will", "into", "over", "after", "about", "amid", "as",
  "its", "their", "new", "says", "said", "report", "news",
]);

const TRACKING_QUERY_PARAMS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
  "fbclid", "gclid", "mc_cid", "mc_eid", "ref", "ncid", "oc", "sr_share",
]);

/** 트래킹 쿼리·해시를 제거한 정규화 URL (동일 기사 URL 중복 차단용) */
export function canonicalizeNewsUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = "";
    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (lower.startsWith("utm_") || TRACKING_QUERY_PARAMS.has(lower)) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.searchParams.sort();
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    }
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

/** 통신사/속보 접두어 제거 (중복 비교용; [논문]/[보고서] 태그는 보존) */
export function stripWirePrefixes(title: string): string {
  if (title.startsWith("[논문]") || title.startsWith("[보고서]")) return title;
  return title.replace(WIRE_PREFIX_REGEX, "").trim();
}

/** 영문·유럽어 어순 변경 중복 탐지용 단어 토큰 집합 (불용어 제외) */
export function buildTitleWords(title: string): Set<string> {
  const cleaned = stripWirePrefixes(normalizeNewsText(title))
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .toLowerCase();
  const words = new Set<string>();
  for (const w of cleaned.split(/\s+/)) {
    if (w.length >= 2 && !WORD_STOPWORDS.has(w)) {
      words.add(w);
    }
  }
  return words;
}

/** 제목 유사도 클러스터링용 2-gram 집합 (한국어·영문·일본어·중국어 공용) */
export function buildTitleBigrams(title: string): Set<string> {
  const cleaned = stripWirePrefixes(normalizeNewsText(title))
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, "")
    .toLowerCase();
  const bigrams = new Set<string>();
  if (cleaned.length < 2) {
    if (cleaned) bigrams.add(cleaned);
    return bigrams;
  }
  for (let i = 0; i < cleaned.length - 1; i++) {
    bigrams.add(cleaned.slice(i, i + 2));
  }
  return bigrams;
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const token of smaller) {
    if (larger.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/** HTML 제거 + 엔티티 디코딩 + 제어/제로폭 문자 제거 + NFKC 전각→반각 정규화 + 공백 정리 */
export function normalizeNewsText(raw: string): string {
  if (!raw) return "";
  return decodeHtmlEntities(raw.replace(/<[^>]+>/g, " "))
    .replace(INVISIBLE_CHARS_REGEX, " ")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}

/** 제목 끝의 언론사/섹션 중복 접미사 제거 */
export function stripMediaNoise(rawTitle: string, source?: string): string {
  let title = normalizeNewsText(rawTitle);
  if (!title) return "";

  if (source) {
    const normalizedSource = normalizeNewsText(source);
    if (normalizedSource && title.endsWith(` - ${normalizedSource}`)) {
      title = title.slice(0, -(normalizedSource.length + 3)).trim();
    }
  }

  // 예: "... | ビジネス | 東洋経済オンライン", "... | 證券 | 工商時報"
  title = title.replace(/\s*\|\s*[^|]{1,24}\s*\|\s*[^|]{1,30}$/, "").trim();
  // 끝의 단독 언론사 파이프 접미사 (예: " ... | 東洋経済オンライン", " ... | Barron's")
  title = title
    .replace(
      /\s*\|\s*(?:東洋経済オンライン|日本経済新聞|朝日新聞|Yahoo!ニュース|Nikkei Asia|工商時報|經濟日報|鉅亨網|Barron's|Reuters|Bloomberg|Financial Times|WSJ|CNBC|BBC|The Guardian)$/i,
      "",
    )
    .trim();

  return title;
}

/** 중복 키 생성용(속보 접두어·공백·기호 제거 소문자) */
export function dedupeTitleKey(title: string): string {
  return stripWirePrefixes(normalizeNewsText(title))
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
}

/** Google News RSS 등에서 description이 제목 반복·광고 보일러플레이트에 불과할 때 제거해 LLM 토큰 절약 */
export function cleanNewsDescription(rawDescription: string, cleanTitle: string): string {
  const desc = normalizeNewsText(rawDescription)
    .replace(DESC_BOILERPLATE_REGEX, "")
    .trim();
  if (!desc) return "";

  const titleKey = dedupeTitleKey(cleanTitle);
  const descKey = dedupeTitleKey(desc);
  // 요약이 제목과 같거나 제목 뒤에 언론사명 정도만 붙은 경우(길이 차이 20자 이내) 중복 요약으로 제거
  if (titleKey && (descKey === titleKey || (descKey.startsWith(titleKey) && descKey.length - titleKey.length <= 20))) {
    return "";
  }
  return desc.length > 240 ? `${desc.slice(0, 240).trim()}…` : desc;
}

export type NewsRankContext = {
  koName?: string;
  localName?: string;
  englishName?: string;
  overseas?: boolean;
  nowMs?: number;
};

function stripCorporateSuffix(name?: string): string {
  if (!name) return "";
  return name
    .replace(/,?\s*\b(?:Inc\.?|Corp\.?|Corporation|Co\.?,?\s*Ltd\.?|Ltd\.?|Limited|Holdings|Group|PLC|AG|SE|SA|N\.?V\.?)\b\.?$/i, "")
    .trim();
}

function hasDirectTargetMention(item: NewsItem, context: NewsRankContext): boolean {
  const titleLower = item.title.toLowerCase();
  const descLower = item.description.toLowerCase();
  const cleanEn = stripCorporateSuffix(context.englishName);
  const nameTokens = [
    context.koName?.trim(),
    context.localName?.trim(),
    cleanEn,
    cleanEn.split(/\s+/)[0],
  ].filter((t): t is string => !!t && t.length >= 2);

  return nameTokens.some((token) => {
    const lower = token.toLowerCase();
    return titleLower.includes(lower) || descLower.includes(lower);
  });
}

/** 종목 직접 언급 + 증시 핵심 키워드 + 저품질 노이즈 감점 + 1차 언론사/논문/보고서 + 최신성 가중치 점수 */
export function scoreNewsRelevance(item: NewsItem, context: NewsRankContext): number {
  let score = 0;
  const titleLower = item.title.toLowerCase();
  const combined = `${item.title} ${item.description}`;

  // 1. 종목명 직접 언급 (+3)
  const cleanEn = stripCorporateSuffix(context.englishName);
  const nameTokens = [
    context.koName?.trim(),
    context.localName?.trim(),
    cleanEn.split(/\s+/)[0],
  ].filter((t): t is string => !!t && t.length >= 2);

  if (nameTokens.some((token) => titleLower.includes(token.toLowerCase()))) {
    score += 3;
  }

  // 2. 핵심 증시/실적/수급/정책/리포트 키워드 (+2)
  if (HIGH_SIGNAL_KEYWORDS.test(combined)) {
    score += 2;
  }

  // 2-1. 저품질/단순 시황·특징주·SEO 스팸 노이즈 감점 (-2)
  if (LOW_SIGNAL_NOISE_PATTERN.test(item.title)) {
    score -= 2;
  }

  // 3. 현지/국내 1차 언론사 직접 피드 및 싱크탱크·학술논문 보너스 (+1)
  if (isTrustedSource(item.source)) {
    score += 1;
  }

  // 4. 최신성 보정 (-1 ~ +2)
  const nowMs = context.nowMs ?? Date.now();
  const pubMs = new Date(item.pubDate).getTime();
  if (!Number.isNaN(pubMs)) {
    const ageHours = (nowMs - pubMs) / (1000 * 60 * 60);
    if (ageHours <= 24) score += 2;
    else if (ageHours <= 72) score += 1;
    else if (ageHours > 24 * 7) score -= 1;
  }

  return score;
}

/**
 * 수집된 뉴스 배열을 정규화·노이즈 제거·중복 병합·관련성+최신순 랭킹으로 전처리한다.
 */
export function preprocessAndRankNews(
  items: NewsItem[],
  context: NewsRankContext & { maxItems?: number } = {},
): NewsItem[] {
  const byKey = new Map<string, NewsItem>();
  const seenUrls = new Set<string>();

  for (const raw of items) {
    const title = stripMediaNoise(raw.title, raw.source);
    if (!title || title.length < 4 || title.includes("\uFFFD")) continue;
    if (!raw.link || !isSafeHttpUrl(raw.link)) continue;
    const canonicalUrl = canonicalizeNewsUrl(raw.link);
    const description = cleanNewsDescription(raw.description, title);
    const cleaned: NewsItem = {
      ...raw,
      title,
      link: canonicalUrl,
      description,
    };

    const key = dedupeTitleKey(title);
    if (!key) continue;

    // URL 중복(트래킹 파라미터만 다른 동일 기사)도 병합
    const existing = byKey.get(key);
    if (!existing && seenUrls.has(canonicalUrl)) continue;
    if (!existing) {
      byKey.set(key, cleaned);
      seenUrls.add(canonicalUrl);
    } else {
      // 동일 기사라면 description이 더 풍부하거나 1차/신뢰 소스인 항목을 우선 보존
      const existingDirect = isTrustedSource(existing.source);
      const candidateDirect = isTrustedSource(cleaned.source);
      if ((!existingDirect && candidateDirect) || (!existing.description && cleaned.description)) {
        byKey.set(key, cleaned);
      }
    }
  }

  const nowMs = context.nowMs ?? Date.now();
  const MAX_NEWS_AGE_MS = 30 * 24 * 60 * 60 * 1000;
  const MAX_RESEARCH_AGE_MS = 365 * 24 * 60 * 60 * 1000;
  const MAX_FUTURE_SKEW_MS = 24 * 60 * 60 * 1000;

  const scoredAll = [...byKey.values()].map((item) => {
    const rawPubMs = new Date(item.pubDate).getTime();
    // 미래 시각 이상치(clock skew)가 최상단에 고정되지 않도록 nowMs로 보정
    const pubMs = !Number.isNaN(rawPubMs) && rawPubMs > nowMs + MAX_FUTURE_SKEW_MS ? nowMs : rawPubMs;
    return {
      item,
      kind: isResearchKind(item),
      score: scoreNewsRelevance(item, context),
      pubMs,
      directMention: hasDirectTargetMention(item, context),
      bigrams: buildTitleBigrams(item.title),
      words: buildTitleWords(item.title),
    };
  });

  // 오래된 기사 컷오프 (일반 뉴스 30일, 논문/기관보고서 365일 — 단 유효 건수가 3건 미만이면 전체 폴백)
  const freshOnly = scoredAll.filter((entry) => {
    if (Number.isNaN(entry.pubMs)) return true;
    const maxAge = entry.kind === "news" ? MAX_NEWS_AGE_MS : MAX_RESEARCH_AGE_MS;
    return nowMs - entry.pubMs <= maxAge;
  });
  const scored = freshOnly.length >= 3 ? freshOnly : scoredAll;

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aValid = !Number.isNaN(a.pubMs);
    const bValid = !Number.isNaN(b.pubMs);
    if (aValid && bValid && b.pubMs !== a.pubMs) return b.pubMs - a.pubMs;
    if (aValid && !bValid) return -1;
    if (!aValid && bValid) return 1;
    return 0;
  });

  // 해외 종목은 직접 언급 기사가 3건 이상 확보되면 무관 기사(경쟁사 중심 등)를 제외한다.
  const directCount = scored.filter((entry) => entry.directMention).length;
  const candidates =
    context.overseas && directCount >= 3 ? scored.filter((entry) => entry.directMention) : scored;

  // 2-gram Jaccard(>= 0.55) + 영문/유럽어 단어 Jaccard(>= 0.65) 기반 유사 기사 클러스터링 + 소스 다양성 상한
  const maxItems = context.maxItems ?? 40;
  const SIMILARITY_THRESHOLD = 0.55;
  const WORD_SIMILARITY_THRESHOLD = 0.65;
  const isDuplicateOfAny = (entry: (typeof scored)[number], list: typeof scored) =>
    list.some(
      (kept) =>
        jaccardSimilarity(entry.bigrams, kept.bigrams) >= SIMILARITY_THRESHOLD ||
        (entry.words.size >= 4 &&
          kept.words.size >= 4 &&
          jaccardSimilarity(entry.words, kept.words) >= WORD_SIMILARITY_THRESHOLD),
    );
  const MAX_PER_SOURCE = 3;
  const MAX_PAPERS = 2;
  const MAX_REPORTS = 3;
  const selected: typeof scored = [];
  const deferred: typeof scored = [];
  const sourceCounts = new Map<string, number>();
  let paperCount = 0;
  let reportCount = 0;

  for (const entry of candidates) {
    if (isDuplicateOfAny(entry, selected)) continue;

    const srcKey = (entry.item.source || "").trim().toLowerCase();
    const srcCount = srcKey ? (sourceCounts.get(srcKey) ?? 0) : 0;
    const hitsCap =
      (srcKey && srcCount >= MAX_PER_SOURCE) ||
      (entry.kind === "paper" && paperCount >= MAX_PAPERS) ||
      (entry.kind === "report" && reportCount >= MAX_REPORTS);

    if (hitsCap) {
      deferred.push(entry);
      continue;
    }

    selected.push(entry);
    if (srcKey) sourceCounts.set(srcKey, srcCount + 1);
    if (entry.kind === "paper") paperCount++;
    if (entry.kind === "report") reportCount++;
    if (selected.length >= maxItems) break;
  }

  // 전체 항목 수가 maxItems에 못 미치면 보류했던 후보로 중복 없이 보충
  if (selected.length < maxItems) {
    for (const entry of deferred) {
      if (isDuplicateOfAny(entry, selected)) continue;
      selected.push(entry);
      if (selected.length >= maxItems) break;
    }
  }

  return selected.map((entry) => entry.item);
}

/**
 * 번역 출력 후처리 검증(Sanity Check).
 * - 깨진 유니코드 기호(℉, ㎝,  등 Letterlike/CJK Compatibility 이상 토큰) 차단
 * - 일본어 원문(億円/兆円)이 한국어 '원'으로 오역된 경우 차단
 * - 최소 1자 이상의 한글 포함 여부 확인
 */
export function isValidKoreanTranslation(translated: string, original: string): boolean {
  const ko = translated.trim();
  const orig = original.trim();
  if (!ko || ko === orig) return false;
  if (!/[가-힣]/.test(ko)) return false;
  // 깨진 특수문자 / CJK 호환 단위 기호(℉, ㎝ 등) / replacement char() 차단
  if (/[\u2100-\u214F\u3300-\u33FF\uFFFD]/.test(ko)) return false;
  // 일본 엔화(億円/兆円)가 한국 '원'으로 오역되고 '엔' 표기가 빠진 경우 차단
  if (/[億兆万]円/.test(orig) && /[억조만]\s*원/.test(ko) && !ko.includes("엔")) {
    return false;
  }
  return true;
}
