import YahooFinance from "yahoo-finance2";
import { getNewsFromLocalMedia } from "./local-media-feeds";
import { preprocessAndRankNews } from "./news-preprocessor";
import { translateOverseasNewsTitles } from "./news-translator";
import {
  extractEnglishSearchName,
  extractExpertOpinionConfig,
  extractKoreanSearchName,
  extractLocalNewsConfig,
  extractMajorMediaSiteConfig,
  isEuropeanTicker,
  LOCAL_NAME_MAP,
  type NewsLanguage,
} from "./overseas-news-helpers";
import { fetchResearchPapersAndReports, researchItemsToNewsItems } from "./research-papers";
import { isOverseasTicker, isUsTicker, normalizeOverseasTicker, toYahooTicker } from "./overseas-stocks";
import { serverEnv } from "./server-env";
import { NewsItem } from "./types";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
const YAHOO_NEWS_TIMEOUT_MS = 4_500;
const PER_SOURCE_TIMEOUT_MS = 3_500;
const ENGLISH_NAME_RESOLVE_TIMEOUT_MS = 1_800;

/**
 * 뉴스 소스 다중화.
 *
 * 이전 버전은 "네이버 -> 한국경제 RSS -> 아시아경제 RSS" 순으로 첫 번째 성공한 소스 하나만
 * 썼다(폴백 체인). 이번 버전은 시도 가능한 소스를 전부 병렬로 호출해서 결과를 합치는
 * "집계(aggregation)" 방식으로 바꿨다 — 국내 소스 하나가 막혀도 다른 소스로 계속 커버되고,
 * 여러 소스의 관점이 같이 들어가 원인 분석(1단계 LLM)의 근거가 더 풍부해진다.
 *
 * 국내 소스: 네이버 뉴스 API, 카카오의 Daum 검색 웹문서 API(다음 뉴스 도메인 한정),
 * 한국경제 증권 RSS, 아시아경제 증권 RSS(제목에 종목명이 들어간 것만 필터링, 최후 보조용).
 * 해외 소스: Google News RSS(API 키 불필요) — 한국어 쿼리로 한 번, 종목의 영문명이
 * GLOBAL_NAME_MAP에 있으면 영어 쿼리로 한 번 더 돌려서 "SK Hynix", "Micron", "Nvidia" 같은
 * 해외 반도체 업계 동향까지 잡는다. 매핑이 없는 종목은 영문 쿼리를 건너뛴다(무리하게 한글
 * 종목명을 영어 로케일로 검색해봐야 관련 없는 결과만 나옴).
 *
 * 소스 하나가 실패해도(Promise.allSettled) 나머지로 계속 진행하고, 전부 실패하면 빈 배열을
 * 돌려준다 — 뉴스가 없어도 브리핑 자체는 계속 진행되게(환율/국제금리와 동일한 방어 패턴).
 *
 * 주의(Daum): Kakao 공식 검색 API에는 현재 별도 "뉴스 검색" 엔드포인트가 없어서 공식 웹문서
 * 검색에 `site:v.daum.net` 조건을 붙인다. 따라서 다음 뉴스 전용 API가 아니라 Daum 뉴스 문서
 * 검색 결과라는 점을 UI/운영 문서에 명시한다. REST API 키가 없으면 이 소스는 건너뛴다.
 * 주의(아시아경제): RSS 안내 페이지에 "비상업적 이용만 허용"이라는 문구가 있다 — 최후 보조로만
 * 쓴다. 주의(Google News RSS): 공개 피드이지만 Google의 이용약관 범위를 벗어나는 대량/상업적
 * 스크래핑은 별도 검토가 필요하다 — 서비스가 커지면 정식 뉴스 API(Alpha Vantage, Finnhub 등)로
 * 교체하거나 Google에 별도 문의하는 게 안전하다.
 */

const NAVER_URL = "https://openapi.naver.com/v1/search/news.json";
const HANKYUNG_FINANCE_RSS = "https://www.hankyung.com/feed/finance"; // 한국경제 증권 섹션
const ASIAE_STOCK_RSS = "https://view.asiae.co.kr/rss/stock.htm"; // 아시아경제 증권 섹션 — 비상업 용도 한정, 최후 보조 전용
const GOOGLE_NEWS_RSS = "https://news.google.com/rss/search";
const DAUM_SEARCH_URL = "https://dapi.kakao.com/v2/search/web";

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
};

// 전체 소스를 합친 뒤 최종적으로 자르는 개수 — 너무 많으면 1단계 LLM 프롬프트가 길어지고
// 비용도 늘어난다. 합치기 전 소스별 개수는 각 fetch 함수 안에서 개별적으로 제한한다.
const MAX_MERGED_NEWS = 40;

// 영문명 매핑(GLOBAL_NAME_MAP) 및 검색어 추출 헬퍼는 overseas-news-helpers.ts에서 관리한다.

function clean(value: string) {
  return value
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function getNewsFromNaver(query: string): Promise<NewsItem[]> {
  const clientId = serverEnv("NAVER_CLIENT_ID");
  const clientSecret = serverEnv("NAVER_CLIENT_SECRET");
  if (!clientId || !clientSecret) throw new Error("NAVER_CLIENT_ID와 NAVER_CLIENT_SECRET을 .env에 설정하세요.");
  const response = await fetch(`${NAVER_URL}?query=${encodeURIComponent(query)}&display=100&sort=date`, {
    headers: { "X-Naver-Client-Id": clientId, "X-Naver-Client-Secret": clientSecret },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`네이버 뉴스 API 오류 (${response.status})`);
  const items = (await response.json()).items ?? [];
  return items.map((item: { title: string; description: string; link: string; pubDate: string }) => ({
    title: clean(item.title),
    description: clean(item.description),
    link: item.link,
    pubDate: item.pubDate,
    // 네이버 검색 API 응답에는 언론사명이 직접 없다. 링크가 n.news.naver.com으로 가는
    // 경우가 많아 도메인만으로는 원 언론사를 알 수 없고, 정확한 매핑을 하려면 네이버의
    // 언론사 코드 표를 공식 문서로 확인해야 한다(추측으로 채우면 오귀속 위험이 있어 보류) —
    // 그래서 일단 "네이버뉴스"로 표시한다.
    source: "네이버뉴스",
    language: "ko" as const,
  }));
}

async function getNewsFromDaum(name: string): Promise<NewsItem[]> {
  const restApiKey = serverEnv("KAKAO_REST_API_KEY");
  if (!restApiKey) throw new Error("KAKAO_REST_API_KEY가 없어 다음 검색을 건너뜁니다.");

  const params = new URLSearchParams({
    query: `${name} site:v.daum.net`,
    sort: "recency",
    size: "10",
  });
  const response = await fetch(`${DAUM_SEARCH_URL}?${params}`, {
    headers: { Authorization: `KakaoAK ${restApiKey}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`다음 검색 API 오류 (${response.status})`);
  const payload = (await response.json()) as {
    documents?: Array<{ title?: string; contents?: string; url?: string; datetime?: string }>;
  };
  return (payload.documents ?? []).map((item) => ({
    title: clean(item.title ?? ""),
    description: clean(item.contents ?? ""),
    link: item.url ?? "",
    pubDate: item.datetime ?? "",
    source: "다음뉴스",
    language: "ko" as const,
  })).filter((item) => item.title && item.link);
}

type RssItem = { title: string; link: string; pubDate: string; description: string; source?: string };

/**
 * 외부 RSS 파싱 라이브러리 없이 정규식으로 최소 파싱한다 — title/link/pubDate/description
 * (+ Google News의 <source> 태그) 정도만 있으면 되고, 언론사 RSS는 포맷이 비교적 안정적이라
 * 이걸로 충분하다.
 */
function parseRssItems(xml: string): RssItem[] {
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/g) ?? [];
  return itemMatches.map((raw) => {
    const pick = (tag: string) => {
      const cdata = raw.match(new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*<\\/${tag}>`));
      if (cdata) return cdata[1];
      const plain = raw.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
      return plain ? plain[1] : "";
    };
    const sourceTag = pick("source").trim();
    return {
      title: clean(pick("title")),
      link: pick("link").trim(),
      pubDate: pick("pubDate").trim(),
      description: clean(pick("description")),
      source: sourceTag || undefined,
    };
  });
}

async function fetchRssFeed(url: string): Promise<RssItem[]> {
  const response = await fetch(url, {
    cache: "no-store",
    headers: { ...FETCH_HEADERS, Accept: "application/rss+xml, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(YAHOO_NEWS_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`RSS 피드 오류 (${response.status}): ${url}`);
  const xml = await response.text();
  return parseRssItems(xml);
}

/** 증권 섹션 전체 피드에서 종목명이 제목에 들어간 기사만 골라낸다. */
function filterByName(items: RssItem[], name: string, limit: number, source: string, language: "ko" | "en"): NewsItem[] {
  return items
    .filter((item) => item.title.includes(name))
    .slice(0, limit)
    .map((item) => ({ title: item.title, description: item.description, link: item.link, pubDate: item.pubDate, source, language }));
}

async function getNewsFromHankyung(name: string): Promise<NewsItem[]> {
  const items = await fetchRssFeed(HANKYUNG_FINANCE_RSS);
  return filterByName(items, name, 5, "한국경제", "ko");
}

async function getNewsFromAsiae(name: string): Promise<NewsItem[]> {
  const items = await fetchRssFeed(ASIAE_STOCK_RSS);
  return filterByName(items, name, 5, "아시아경제", "ko");
}

/**
 * Google News RSS 검색. API 키가 필요 없고, 결과 각 항목에 <source> 태그로 실제 언론사명이
 * 들어있어 정확한 출처 표시가 된다. hl/gl/ceid로 언어·국가 로케일을 지정한다 — 한국어
 * 로케일로는 국내 언론사 중심, 영어 로케일 + 영문 종목명으로는 해외 언론사 중심 결과가 나온다.
 *
 * 검증 상태: 이 파싱 로직(<source> 태그, "헤드라인 - 언론사명" 제목 형식)은 Google News RSS의
 * 알려진 공개 포맷을 기준으로 작성했다. 이 세션은 조직 네트워크 정책상 news.google.com에 직접
 * 접속해 실제 응답으로 확인하지 못했다(egress 프록시가 차단) — KIS 현재가 연동 때와 동일한
 * 제약. `npm run dev`로 실행한 뒤 아무 종목이나 분석해서 응답의 news 배열에 구글뉴스 항목의
 * title이 " - 언론사명"으로 안 잘리고 깔끔한지, source가 채워지는지 직접 확인해 달라. 포맷이
 * 다르면 이 함수의 <source> 파싱/제목 자르기 로직만 손보면 된다.
 */
async function getNewsFromGoogleNewsWithLocale(
  query: string,
  locale: { hl: string; gl: string; ceid: string },
  language: NewsLanguage,
  limit: number,
): Promise<NewsItem[]> {
  const url = `${GOOGLE_NEWS_RSS}?q=${encodeURIComponent(query)}&hl=${locale.hl}&gl=${locale.gl}&ceid=${locale.ceid}`;
  const items = await fetchRssFeed(url);
  return items.slice(0, limit).map((item) => {
    // Google News 제목은 보통 "실제 헤드라인 - 언론사명" 형태로 나온다. <source> 태그에서
    // 언론사명을 이미 뽑았으니, 제목 끝에 중복으로 붙은 " - 언론사명"은 잘라낸다.
    const source = item.source || undefined;
    const title = source && item.title.endsWith(` - ${source}`) ? item.title.slice(0, -(source.length + 3)) : item.title;
    return { title, description: item.description, link: item.link, pubDate: item.pubDate, source, language };
  });
}

export async function getNewsFromGoogleNews(query: string, language: "ko" | "en", limit: number): Promise<NewsItem[]> {
  const locale = language === "ko" ? { hl: "ko", gl: "KR", ceid: "KR:ko" } : { hl: "en-US", gl: "US", ceid: "US:en" };
  return getNewsFromGoogleNewsWithLocale(query, locale, language, limit);
}

function withTimeoutPromise<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 시간 초과 (${timeoutMs}ms)`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function resolveOverseasEnglishName(ticker: string): Promise<string | undefined> {
  try {
    const yahooTicker = toYahooTicker(ticker);
    const quote = (await withTimeoutPromise(
      yahooFinance.quote(yahooTicker),
      ENGLISH_NAME_RESOLVE_TIMEOUT_MS,
      `Yahoo 영문명 조회(${yahooTicker})`,
    )) as { shortName?: string; longName?: string } | null | undefined;
    const raw = (quote?.shortName || quote?.longName || "").trim();
    return raw || undefined;
  } catch {
    return undefined;
  }
}

function formatYahooPublishDate(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString();
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  if (typeof raw === "string" && raw.trim()) {
    const dt = new Date(raw);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  return "";
}

async function getNewsFromYahooFinance(query: string): Promise<NewsItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const result = await withTimeoutPromise(
    yahooFinance.search(trimmed, { newsCount: 10, quotesCount: 0 }),
    YAHOO_NEWS_TIMEOUT_MS,
    `Yahoo Finance 뉴스(${trimmed})`,
  );
  const items = Array.isArray(result?.news) ? result.news : [];
  return items
    .map((raw) => {
      const item = raw as {
        title?: string;
        link?: string;
        publisher?: string;
        providerPublishTime?: Date | number | string;
        type?: string;
      };
      const title = clean(item.title ?? "");
      const link = (item.link ?? "").trim();
      const source = (item.publisher ?? "Yahoo Finance").trim() || "Yahoo Finance";
      return {
        title,
        description: title,
        link,
        pubDate: formatYahooPublishDate(item.providerPublishTime),
        source,
        language: "en" as const,
      };
    })
    .filter((item) => item.title && item.link);
}

/**
 * 시도 가능한 모든 뉴스 소스를 병렬로 호출해 합친다.
 * - 국내 종목: 네이버·다음·구글뉴스(국내)·한경 RSS·아경 RSS (+ GLOBAL_NAME_MAP 시 구글뉴스 해외)
 * - 해외 종목(.T/.SS/.SZ/.HK/.TW/.TWO): 네이버(한글명)·다음(한글명)·구글뉴스(국내)·구글뉴스(현지어 ja/zh-TW/zh-CN/zh-HK)·구글뉴스(영문)·Yahoo Finance 뉴스 병렬 집계
 */
export async function getNewsMultiSource(
  name: string,
  ticker?: string,
  options?: { translate?: boolean },
): Promise<NewsItem[]> {
  const overseas = !!ticker && (isOverseasTicker(ticker) || isEuropeanTicker(ticker));
  const usStock = !!ticker && isUsTicker(ticker);
  const normalizedTicker = ticker ? normalizeOverseasTicker(ticker) : undefined;
  const yahooTicker = normalizedTicker ? toYahooTicker(normalizedTicker) : undefined;
  const koQuery = overseas ? extractKoreanSearchName(name, normalizedTicker) : name;

  let englishName = extractEnglishSearchName(name, normalizedTicker);
  if (overseas && !englishName && normalizedTicker) {
    englishName = await resolveOverseasEnglishName(normalizedTicker);
  }
  const localNewsConfig = overseas
    ? extractLocalNewsConfig(name, normalizedTicker, englishName)
    : null;
  const majorMediaSiteConfig = overseas
    ? extractMajorMediaSiteConfig(name, normalizedTicker, englishName)
    : null;
  const expertOpinionConfig = overseas
    ? extractExpertOpinionConfig(name, normalizedTicker, englishName)
    : null;

  const taskEntries: Array<{ label: string; promise: Promise<NewsItem[]> }> = overseas
    ? [
        { label: "네이버", promise: getNewsFromNaver(koQuery) },
        { label: "다음뉴스", promise: getNewsFromDaum(koQuery) },
        { label: "구글뉴스(국내)", promise: getNewsFromGoogleNews(koQuery, "ko", 6) },
        ...(normalizedTicker
          ? [
              {
                label: "현지 언론사 직접 피드",
                promise: getNewsFromLocalMedia(normalizedTicker, LOCAL_NAME_MAP[normalizedTicker], englishName),
              },
              {
                label: "KIS 해외뉴스·속보",
                promise: import("./kis").then(({ fetchOverseasNewsKis }) =>
                  fetchOverseasNewsKis(normalizedTicker, null, 8),
                ),
              },
            ]
          : []),
        ...(localNewsConfig
          ? [
              {
                label: localNewsConfig.label,
                promise: getNewsFromGoogleNewsWithLocale(
                  localNewsConfig.query,
                  { hl: localNewsConfig.hl, gl: localNewsConfig.gl, ceid: localNewsConfig.ceid },
                  localNewsConfig.language,
                  10,
                ),
              },
            ]
          : []),
        ...(majorMediaSiteConfig
          ? [
              {
                label: majorMediaSiteConfig.label,
                promise: getNewsFromGoogleNewsWithLocale(
                  majorMediaSiteConfig.query,
                  {
                    hl: majorMediaSiteConfig.hl,
                    gl: majorMediaSiteConfig.gl,
                    ceid: majorMediaSiteConfig.ceid,
                  },
                  majorMediaSiteConfig.language,
                  8,
                ),
              },
            ]
          : []),
        ...(expertOpinionConfig
          ? [
              {
                label: expertOpinionConfig.label,
                promise: getNewsFromGoogleNewsWithLocale(
                  expertOpinionConfig.query,
                  {
                    hl: expertOpinionConfig.hl,
                    gl: expertOpinionConfig.gl,
                    ceid: expertOpinionConfig.ceid,
                  },
                  expertOpinionConfig.language,
                  8,
                ),
              },
            ]
          : []),
        ...(englishName && !usStock ? [{ label: "구글뉴스(해외)", promise: getNewsFromGoogleNews(englishName, "en", 10) }] : []),
        ...(englishName
          ? [
              {
                label: "학술논문·싱크탱크 보고서",
                promise: fetchResearchPapersAndReports(englishName, {
                  paperLimit: 2,
                  reportLimit: 3,
                  includeArxiv: true,
                }).then(researchItemsToNewsItems),
              },
            ]
          : []),
        ...(yahooTicker || englishName
          ? [{ label: "Yahoo Finance 뉴스", promise: getNewsFromYahooFinance(yahooTicker || englishName!) }]
          : []),
      ]
    : [
        { label: "네이버", promise: getNewsFromNaver(name) },
        { label: "다음뉴스", promise: getNewsFromDaum(name) },
        { label: "구글뉴스(국내)", promise: getNewsFromGoogleNews(name, "ko", 8) },
        {
          label: "국내 증권사 리포트·전문가 의견",
          promise: getNewsFromGoogleNews(`${name} (증권사 OR 리포트 OR 목표주가 OR 투자의견 OR 애널리스트)`, "ko", 6),
        },
        { label: "한국경제 RSS", promise: getNewsFromHankyung(name) },
        { label: "아시아경제 RSS", promise: getNewsFromAsiae(name) },
        ...(englishName ? [{ label: "구글뉴스(해외)", promise: getNewsFromGoogleNews(englishName, "en", 6) }] : []),
        ...(englishName
          ? [
              {
                label: "학술논문·싱크탱크 보고서",
                promise: fetchResearchPapersAndReports(englishName, {
                  paperLimit: 2,
                  reportLimit: 3,
                  includeArxiv: true,
                }).then(researchItemsToNewsItems),
              },
            ]
          : []),
      ];

  const results = await Promise.allSettled(
    taskEntries.map((entry) => withTimeoutPromise(entry.promise, PER_SOURCE_TIMEOUT_MS, entry.label)),
  );
  const merged: NewsItem[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      merged.push(...result.value);
    } else {
      console.warn(`[news] ${taskEntries[index]?.label ?? "소스"} 실패:`, result.reason);
    }
  });

  // NFKC 정규화·언론사 접미사 제거·저품질 노이즈 감점·유사 기사 클러스터링·관련성+최신순 랭킹 전처리 적용
  const preprocessed = preprocessAndRankNews(merged, {
    koName: koQuery,
    localName: normalizedTicker ? LOCAL_NAME_MAP[normalizedTicker] : undefined,
    englishName,
    overseas,
    maxItems: MAX_MERGED_NEWS,
  });
  // 해외/현지어 뉴스 제목이 포함되어 있으면 1회 배치 호출로 한국어 번역 제목을 덧붙인다(실패 시 원문 유지).
  if (options?.translate === false) {
    return preprocessed;
  }
  return translateOverseasNewsTitles(preprocessed);
}
