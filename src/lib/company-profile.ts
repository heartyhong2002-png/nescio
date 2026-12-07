import YahooFinance from "yahoo-finance2";
import {
  buildCompanyProfileYahooCandidates,
  buildRuleBasedCompanyProfile,
  buildWikiSearchQueries,
  extractInfoboxProducts,
  extractInfoboxWebsite,
  formatHeadquarters,
  isLikelyCorporateExtract,
  normalizeOfficerNameForWiki,
  normalizeWebsiteUrl,
  selectPrimaryCeoOfficer,
  stripCorporateLegalSuffix,
  translateSectorToKorean,
  verifyCeoWikiCandidate,
  type CompanyProductDetail,
  type CompanyProfileData,
  type RawYahooCompanyProfile,
  type WikipediaCompanyContext,
} from "./company-profile-helpers";
import { resolveGeminiModel, resolveGroqModel, serverEnv } from "./server-env";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const PROFILE_CACHE = new Map<string, { data: CompanyProfileData; expiresAt: number }>();
const PROFILE_IN_FLIGHT = new Map<string, Promise<CompanyProfileData>>();
const CEO_IMAGE_CACHE = new Map<string, { url: string | null; expiresAt: number }>();
const PROFILE_CACHE_TTL_MS = 24 * 60 * 60_000;
const CEO_IMAGE_TTL_MS = 6 * 60 * 60_000;
const YAHOO_TIMEOUT_MS = 5000;
const WIKI_TIMEOUT_MS = 3500;
const CEO_WIKI_TIMEOUT_MS = 3000;
const LLM_TIMEOUT_MS = 9500;
const WIKI_USER_AGENT = "Nescio/1.0 (https://github.com/heartyhong2002-png/nescio)";

const SYSTEM_PROMPT = `너는 주식 초보자에게 기업의 정체와 실제 판매 제품·서비스·IP를 아주 쉽게 알려주는 금융 에디터다.
제공된 Yahoo Finance 사업 개요와 Wikipedia 문서(본문·인포박스)를 종합해 아래 JSON 스키마만 정확히 출력하라. 마크다운 코드블록 없이 순수 JSON만 반환하라.

핵심 규칙:
1. 반드시 제공된 자료에 근거한 사실만 작성하고, 자료에 없는 제품명·브랜드·수치를 지어내지 마라.
2. 추상적인 회계 분류명(예: "Digital Contents Business")만 나열하지 말고, 자료에 등장하는 **실제 대중적 제품·브랜드·서비스·프랜차이즈/IP 이름**을 최우선으로 담아라.
   - 예) 게임사(캡콤): "바이오하자드 (Resident Evil)", "몬스터 헌터", "스트리트 파이터" 등
   - 예) 테크(애플/삼성전자): "iPhone / Galaxy 스마트폰", "HBM·DRAM 메모리 반도체", "iCloud / App Store" 등
3. oneLiner: "이 회사가 뭐 하는 회사인지" 초보자가 3초 만에 이해할 수 있는 한국어 1~2문장.
4. revenueModel: "어떻게 돈을 버는지(주요 수익원과 사업 구조)"를 한국어 2~3문장으로 명확히 설명.
5. productDetails: 회사가 직접 판매·서비스하는 대표 상품·브랜드·IP 3~6개 (객체 배열):
   - name: 상품/브랜드/서비스/IP 이름 (한국어 사용자에게 익숙한 표기 + 필요 시 영문 병기)
   - category: 짧은 분류 라벨 (예: "대표 게임 IP", "주력 스마트폰", "AI 반도체", "클라우드·구독")
   - description: 초보자도 이해하는 1문장 역할·특징 설명 (최대 65자)
6. flagshipProducts: 위 productDetails의 핵심 제품명 3~6개 짧은 문자열 배열.
7. businessSegments: 회사의 주요 사업부문 2~4개 한국어 요약 배열.
8. industryKo: 세부 산업명을 자연스러운 한국어로 번역.

출력 JSON 형식:
{
  "oneLiner": string,
  "revenueModel": string,
  "productDetails": [{ "name": string, "category": string, "description": string }],
  "flagshipProducts": string[],
  "businessSegments": string[],
  "industryKo": string
}`;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

async function fetchRawYahooProfile(ticker: string): Promise<RawYahooCompanyProfile | null> {
  const candidates = buildCompanyProfileYahooCandidates(ticker);
  for (const sym of candidates) {
    try {
      const result = await withTimeout(
        yahooFinance.quoteSummary(sym, { modules: ["assetProfile", "price"] }),
        YAHOO_TIMEOUT_MS,
      );
      const ap = result?.assetProfile;
      const price = result?.price;
      if (ap && (ap.longBusinessSummary || ap.sector || ap.industry)) {
        const officers = Array.isArray(ap.companyOfficers) ? ap.companyOfficers : [];
        const ceoName = selectPrimaryCeoOfficer(officers);

        return {
          name: price?.shortName ?? price?.longName ?? null,
          sector: ap.sector ?? null,
          industry: ap.industry ?? null,
          longBusinessSummary: ap.longBusinessSummary ?? null,
          website: ap.website ?? null,
          city: ap.city ?? null,
          state: ap.state ?? null,
          country: ap.country ?? null,
          fullTimeEmployees: typeof ap.fullTimeEmployees === "number" ? ap.fullTimeEmployees : null,
          ceo: ceoName,
        };
      }
    } catch {
      // 다음 심볼 후보 시도 (.KS 실패 시 .KQ 등)
    }
  }
  return null;
}

type WikiPageRaw = {
  index?: number;
  title?: string;
  extract?: string;
  revisions?: Array<{ slots?: { main?: { "*"?: string } } }>;
  langlinks?: Array<{ lang?: string; "*"?: string }>;
};

async function fetchWikiContextForLang(
  lang: "ko" | "en",
  queries: string[],
): Promise<{ context: WikipediaCompanyContext | null; koLangLinkTitle: string | null }> {
  for (const query of queries) {
    if (!query) continue;
    try {
      const extraProps = lang === "en" ? "extracts|revisions|langlinks&lllang=ko" : "extracts|revisions";
      const url =
        `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search` +
        `&gsrsearch=${encodeURIComponent(query)}&gsrlimit=3` +
        `&prop=${extraProps}&exintro=1&explaintext=1&rvprop=content&rvsection=0&rvslots=main&format=json&origin=*`;

      const res = await fetch(url, {
        headers: {
          "User-Agent": WIKI_USER_AGENT,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(WIKI_TIMEOUT_MS),
      });

      if (!res.ok) continue;
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) continue;

      const json = (await res.json()) as { query?: { pages?: Record<string, WikiPageRaw> } };
      const pages = Object.values(json.query?.pages ?? {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

      for (const page of pages) {
        const extract = (page.extract ?? "").trim();
        if (!extract || !isLikelyCorporateExtract(lang, extract)) continue;

        const wikitext = page.revisions?.[0]?.slots?.main?.["*"] ?? "";
        const infoboxProducts = extractInfoboxProducts(wikitext);
        const infoboxWebsite = extractInfoboxWebsite(wikitext);
        const koLangLinkTitle =
          lang === "en" ? page.langlinks?.find((l) => l.lang === "ko")?.["*"] ?? null : null;

        return {
          context: {
            lang,
            title: page.title ?? query,
            extract: extract.slice(0, 1200),
            infoboxProducts,
            infoboxWebsite,
          },
          koLangLinkTitle,
        };
      }
    } catch {
      // 타임아웃/네트워크 오류 시 다음 쿼리 또는 스킵
    }
  }
  return { context: null, koLangLinkTitle: null };
}

async function fetchWikiExactTitle(lang: "ko" | "en", title: string): Promise<WikipediaCompanyContext | null> {
  try {
    const url =
      `https://${lang}.wikipedia.org/w/api.php?action=query` +
      `&titles=${encodeURIComponent(title)}` +
      `&prop=extracts|revisions&exintro=1&explaintext=1&rvprop=content&rvsection=0&rvslots=main&format=json&origin=*`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": WIKI_USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(WIKI_TIMEOUT_MS),
    });

    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) return null;

    const json = (await res.json()) as { query?: { pages?: Record<string, WikiPageRaw> } };
    const page = Object.values(json.query?.pages ?? {})[0];
    const extract = (page?.extract ?? "").trim();
    if (!extract || !isLikelyCorporateExtract(lang, extract)) return null;

    const wikitext = page?.revisions?.[0]?.slots?.main?.["*"] ?? "";
    return {
      lang,
      title: page?.title ?? title,
      extract: extract.slice(0, 1200),
      infoboxProducts: extractInfoboxProducts(wikitext),
      infoboxWebsite: extractInfoboxWebsite(wikitext),
    };
  } catch {
    return null;
  }
}

async function fetchCompanyWikipediaContexts(
  ticker: string,
  displayName?: string | null,
  englishName?: string | null,
): Promise<WikipediaCompanyContext[]> {
  const queries = buildWikiSearchQueries(ticker, displayName, englishName);
  const [koResult, enResult] = await Promise.all([
    fetchWikiContextForLang("ko", queries.ko),
    fetchWikiContextForLang("en", queries.en),
  ]);

  let koCtx = koResult.context;
  const enCtx = enResult.context;

  // 영문 Wikipedia의 한국어 인터위키 링크(예: Capcom -> 캡콤)로 한국어 설명 추가 확보
  if (!koCtx && enResult.koLangLinkTitle) {
    koCtx = await fetchWikiExactTitle("ko", enResult.koLangLinkTitle);
  }

  return [koCtx, enCtx].filter((c): c is WikipediaCompanyContext => c !== null);
}

type WikiRestSummaryResponse = {
  type?: string;
  title?: string;
  description?: string;
  extract?: string;
  thumbnail?: { source?: string };
};

type WikiSearchImagePage = {
  index?: number;
  title?: string;
  description?: string;
  extract?: string;
  thumbnail?: { source?: string };
};

async function fetchCeoRestSummary(
  lang: "ko" | "en",
  title: string,
  ceoName: string,
  companyNames: string[],
  signal: AbortSignal,
): Promise<string | null> {
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`;
  const res = await fetch(url, {
    headers: { "User-Agent": WIKI_USER_AGENT, Accept: "application/json" },
    signal,
  });
  if (!res.ok) return null;
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return null;

  const data = (await res.json()) as WikiRestSummaryResponse;
  return verifyCeoWikiCandidate(
    {
      title: data.title,
      description: data.description,
      extract: data.extract,
      thumbnailUrl: data.thumbnail?.source,
      pageType: data.type,
    },
    ceoName,
    companyNames,
  );
}

async function fetchCeoSearchThumbnail(
  lang: "ko" | "en",
  query: string,
  ceoName: string,
  companyNames: string[],
  signal: AbortSignal,
): Promise<string | null> {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(query)}&gsrlimit=3` +
    `&prop=pageimages|extracts|description&piprop=thumbnail&pithumbsize=400&exintro=1&explaintext=1&format=json&origin=*`;
  const res = await fetch(url, {
    headers: { "User-Agent": WIKI_USER_AGENT, Accept: "application/json" },
    signal,
  });
  if (!res.ok) return null;
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return null;

  const data = (await res.json()) as { query?: { pages?: Record<string, WikiSearchImagePage> } };
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  for (const page of pages) {
    const verified = verifyCeoWikiCandidate(
      {
        title: page.title,
        description: page.description,
        extract: page.extract,
        thumbnailUrl: page.thumbnail?.source,
      },
      ceoName,
      companyNames,
    );
    if (verified) return verified;
  }
  return null;
}

async function fetchCeoPortraitUrl(
  ceoName: string | null | undefined,
  companyNames: string[],
): Promise<string | null> {
  const variants = normalizeOfficerNameForWiki(ceoName);
  if (variants.length === 0) return null;

  const cleanCompany = companyNames
    .map((n) => stripCorporateLegalSuffix(n).trim())
    .find((n) => n.length >= 2) ?? "";
  const cacheKey = `${variants[0].toLowerCase()}:${cleanCompany.toLowerCase()}`;
  const now = Date.now();
  const cached = CEO_IMAGE_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.url;
  }

  const lookupPromise = (async (): Promise<string | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CEO_WIKI_TIMEOUT_MS);
    try {
      const hasHangul = /[가-힣]/.test(variants[0]);
      const primaryLang: "ko" | "en" = hasHangul ? "ko" : "en";

      // 1단계: REST Summary API 병렬 조회 (리다이렉트 지원: "Jen-Hsun Huang" -> "Jensen Huang")
      const restSettled = await Promise.allSettled(
        variants.map((v) => fetchCeoRestSummary(primaryLang, v, ceoName ?? v, companyNames, controller.signal)),
      );
      for (const r of restSettled) {
        if (r.status === "fulfilled" && r.value) return r.value;
      }

      // 2단계: 동명이인/모호성 해소 또는 404 시 CEO명 + 회사명 검색 (예: "Koji Sato Toyota")
      const searchQuery = cleanCompany ? `${variants[0]} ${cleanCompany}` : variants[0];
      const fallbackLangs: Array<"ko" | "en"> = hasHangul ? ["ko", "en"] : ["en"];
      const searchSettled = await Promise.allSettled(
        fallbackLangs.map((lang) =>
          fetchCeoSearchThumbnail(lang, searchQuery, ceoName ?? variants[0], companyNames, controller.signal),
        ),
      );
      for (const r of searchSettled) {
        if (r.status === "fulfilled" && r.value) return r.value;
      }

      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  })();

  const result = (await withTimeout(lookupPromise, CEO_WIKI_TIMEOUT_MS)) ?? null;
  CEO_IMAGE_CACHE.set(cacheKey, { url: result, expiresAt: Date.now() + CEO_IMAGE_TTL_MS });
  return result;
}

async function callGroqProfile(prompt: string): Promise<string> {
  const apiKey = serverEnv("GROQ_API_KEY");
  if (!apiKey) throw new Error("GROQ_API_KEY 미설정");

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: resolveGroqModel(),
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
  });

  if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Groq 빈 응답");
  return text;
}

async function callGeminiProfile(prompt: string): Promise<string> {
  const apiKey = serverEnv("GEMINI_API_KEY");
  if (!apiKey) throw new Error("GEMINI_API_KEY 미설정");

  const model = resolveGeminiModel();
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    },
  );

  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini 빈 응답");
  return text;
}

function sanitizeProductDetails(raw: unknown): CompanyProductDetail[] {
  if (!Array.isArray(raw)) return [];
  const items: CompanyProductDetail[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as { name?: unknown; category?: unknown; description?: unknown };
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    const description = typeof obj.description === "string" ? obj.description.trim() : "";
    const category = typeof obj.category === "string" && obj.category.trim() ? obj.category.trim() : undefined;
    if (!name || !description) continue;
    items.push({ name, category, description });
    if (items.length >= 6) break;
  }
  return items;
}

async function enrichWithAi(
  ticker: string,
  displayName: string,
  raw: RawYahooCompanyProfile | null,
  wikis: WikipediaCompanyContext[],
  ceoImageUrl: string | null,
): Promise<CompanyProfileData> {
  const fallback = buildRuleBasedCompanyProfile(ticker, displayName, raw, wikis, ceoImageUrl);
  const hasAnyText = Boolean(raw?.longBusinessSummary || wikis.length > 0);
  if (!hasAnyText) {
    return fallback;
  }

  const wikiSection = wikis
    .map((w) => {
      const box = w.infoboxProducts.length > 0 ? `\n[인포박스 제품/서비스]\n${w.infoboxProducts.join("\n")}` : "";
      return `=== Wikipedia (${w.lang.toUpperCase()}: ${w.title}) ===\n${w.extract}${box}`;
    })
    .join("\n\n");

  const prompt = [
    `종목명: ${displayName || raw?.name || ticker} (${ticker})`,
    raw?.sector ? `섹터: ${raw.sector}` : "",
    raw?.industry ? `세부산업: ${raw.industry}` : "",
    raw?.country ? `본사 국가: ${raw.country}` : "",
    raw?.longBusinessSummary ? `=== Yahoo Finance 사업 개요 ===\n${raw.longBusinessSummary.slice(0, 1800)}` : "",
    wikiSection,
  ]
    .filter(Boolean)
    .join("\n\n");

  let rawText: string | null = null;
  if (serverEnv("GROQ_API_KEY")) {
    try {
      rawText = await callGroqProfile(prompt);
    } catch {
      // Gemini로 폴백
    }
  }
  if (!rawText && serverEnv("GEMINI_API_KEY")) {
    try {
      rawText = await callGeminiProfile(prompt);
    } catch {
      // 규칙 기반 폴백
    }
  }

  if (!rawText) return fallback;

  try {
    const cleaned = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(cleaned) as {
      oneLiner?: unknown;
      revenueModel?: unknown;
      productDetails?: unknown;
      flagshipProducts?: unknown;
      businessSegments?: unknown;
      industryKo?: unknown;
    };

    const oneLiner =
      typeof parsed.oneLiner === "string" && parsed.oneLiner.trim() ? parsed.oneLiner.trim() : fallback.oneLiner;
    const revenueModel =
      typeof parsed.revenueModel === "string" && parsed.revenueModel.trim()
        ? parsed.revenueModel.trim()
        : fallback.revenueModel;

    const parsedDetails = sanitizeProductDetails(parsed.productDetails);
    const productDetails = parsedDetails.length > 0 ? parsedDetails : fallback.productDetails;

    const rawFlagships = Array.isArray(parsed.flagshipProducts)
      ? parsed.flagshipProducts
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .map((v) => v.trim())
          .slice(0, 6)
      : [];
    const flagshipProducts =
      rawFlagships.length > 0
        ? rawFlagships
        : productDetails.length > 0
          ? productDetails.map((p) => p.name)
          : fallback.flagshipProducts;

    const businessSegments = Array.isArray(parsed.businessSegments)
      ? parsed.businessSegments
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .map((v) => v.trim())
          .slice(0, 5)
      : fallback.businessSegments;
    const industry =
      typeof parsed.industryKo === "string" && parsed.industryKo.trim()
        ? parsed.industryKo.trim()
        : fallback.industry;

    const sources: string[] = [];
    if (raw) sources.push("Yahoo Finance");
    if (wikis.length > 0) sources.push("Wikipedia");

    const resolvedWebsite =
      normalizeWebsiteUrl(raw?.website) ??
      wikis.map((w) => w.infoboxWebsite).find((url): url is string => Boolean(url)) ??
      null;

    return {
      ticker: ticker.toUpperCase(),
      name: (displayName || raw?.name || ticker).trim(),
      sector: translateSectorToKorean(raw?.sector),
      industry,
      oneLiner,
      revenueModel,
      flagshipProducts,
      productDetails,
      businessSegments,
      ceo: raw?.ceo?.replace(/\s+/g, " ").trim() || null,
      ceoImageUrl,
      headquarters: raw ? formatHeadquarters(raw) : null,
      employees: typeof raw?.fullTimeEmployees === "number" && raw.fullTimeEmployees > 0 ? raw.fullTimeEmployees : null,
      website: resolvedWebsite,
      sources,
      source: "yahoo+ai",
    };
  } catch {
    return fallback;
  }
}

export async function getCompanyProfile(ticker: string, displayName?: string): Promise<CompanyProfileData> {
  const normalized = ticker.trim().toUpperCase();
  const cacheKey = `${normalized}:${(displayName ?? "").trim()}`;
  const now = Date.now();

  const cached = PROFILE_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const existing = PROFILE_IN_FLIGHT.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<CompanyProfileData> => {
    const raw = await fetchRawYahooProfile(normalized);
    const effectiveName = (displayName || raw?.name || normalized).trim();
    const companyNames = [raw?.name, displayName, normalized].filter((v): v is string => Boolean(v && v.trim()));

    const [wikisSettled, ceoImgSettled] = await Promise.allSettled([
      fetchCompanyWikipediaContexts(normalized, displayName ?? effectiveName, raw?.name),
      fetchCeoPortraitUrl(raw?.ceo, companyNames),
    ]);
    const wikis = wikisSettled.status === "fulfilled" ? wikisSettled.value : [];
    const ceoImageUrl = ceoImgSettled.status === "fulfilled" ? ceoImgSettled.value : null;

    const result =
      raw || wikis.length > 0
        ? await enrichWithAi(normalized, effectiveName, raw, wikis, ceoImageUrl)
        : buildRuleBasedCompanyProfile(normalized, effectiveName, null, [], ceoImageUrl);

    const ttl = result.source === "fallback" ? 5 * 60_000 : PROFILE_CACHE_TTL_MS;
    PROFILE_CACHE.set(cacheKey, { data: result, expiresAt: Date.now() + ttl });
    return result;
  })().finally(() => {
    PROFILE_IN_FLIGHT.delete(cacheKey);
  });

  PROFILE_IN_FLIGHT.set(cacheKey, task);
  return task;
}
