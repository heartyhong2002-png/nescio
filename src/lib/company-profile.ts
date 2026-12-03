import YahooFinance from "yahoo-finance2";
import {
  buildCompanyProfileYahooCandidates,
  buildRuleBasedCompanyProfile,
  formatHeadquarters,
  translateSectorToKorean,
  type CompanyProfileData,
  type RawYahooCompanyProfile,
} from "./company-profile-helpers";
import { resolveGeminiModel, resolveGroqModel, serverEnv } from "./server-env";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const PROFILE_CACHE = new Map<string, { data: CompanyProfileData; expiresAt: number }>();
const PROFILE_IN_FLIGHT = new Map<string, Promise<CompanyProfileData>>();
const PROFILE_CACHE_TTL_MS = 24 * 60 * 60_000;
const YAHOO_TIMEOUT_MS = 5000;
const LLM_TIMEOUT_MS = 9000;

const SYSTEM_PROMPT = `너는 초보 주식 투자자에게 기업을 쉽고 정확하게 소개하는 친절한 금융 에디터다.
주어진 기업의 영문/원문 사업 개요(longBusinessSummary), 업종, 본사 정보를 바탕으로 아래 JSON 스키마만 정확히 출력하라. 마크다운 코드블록 없이 순수 JSON만 반환하라.

규칙:
1. 제공된 원문에 없는 제품·매출 수치·고객사를 절대 지어내지 마라.
2. oneLiner: "이 회사가 뭐 하는 회사인지" 비전공자도 바로 이해할 수 있는 한국어 1~2문장.
3. revenueModel: "어떻게 돈을 버는지(수익 모델·주요 수익원)"를 한국어 2~3문장으로 명확하게 설명.
4. flagshipProducts: 원문에 언급된 대표 제품·서비스·플랫폼 이름 3~5개 (배열). 고유 브랜드명(예: iPhone, CUDA, Galaxy, Azure)은 원어 또는 친숙한 표기 유지.
5. businessSegments: 원문에 언급된 주요 사업부문 2~4개 한국어 요약 (배열).
6. industryKo: 세부 산업명을 자연스러운 한국어로 번역 (예: "Semiconductors" -> "반도체", "Auto Manufacturers" -> "완성차 제조").

출력 JSON 형식:
{
  "oneLiner": string,
  "revenueModel": string,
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
        const ceoOfficer =
          officers.find((o) => typeof o?.title === "string" && /\b(CEO|Chief Executive|President)\b/i.test(o.title)) ??
          officers[0];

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
          ceo: typeof ceoOfficer?.name === "string" ? ceoOfficer.name : null,
        };
      }
    } catch {
      // 다음 심볼 후보 시도 (예: .KS 실패 시 .KQ)
    }
  }
  return null;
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

async function enrichWithAi(
  ticker: string,
  displayName: string,
  raw: RawYahooCompanyProfile,
): Promise<CompanyProfileData> {
  const fallback = buildRuleBasedCompanyProfile(ticker, displayName, raw);
  if (!raw.longBusinessSummary) {
    return fallback;
  }

  const prompt = [
    `종목명: ${displayName || raw.name || ticker} (${ticker})`,
    raw.sector ? `섹터: ${raw.sector}` : "",
    raw.industry ? `세부산업: ${raw.industry}` : "",
    raw.country ? `본사 국가: ${raw.country}` : "",
    `사업 개요 원문:\n${raw.longBusinessSummary.slice(0, 2200)}`,
  ]
    .filter(Boolean)
    .join("\n");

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
    const flagshipProducts = Array.isArray(parsed.flagshipProducts)
      ? parsed.flagshipProducts
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .map((v) => v.trim())
          .slice(0, 6)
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

    return {
      ticker: ticker.toUpperCase(),
      name: (displayName || raw.name || ticker).trim(),
      sector: translateSectorToKorean(raw.sector),
      industry,
      oneLiner,
      revenueModel,
      flagshipProducts,
      businessSegments,
      ceo: raw.ceo?.trim() || null,
      headquarters: formatHeadquarters(raw),
      employees: typeof raw.fullTimeEmployees === "number" && raw.fullTimeEmployees > 0 ? raw.fullTimeEmployees : null,
      website: raw.website?.trim() || null,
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
    const result = raw
      ? await enrichWithAi(normalized, effectiveName, raw)
      : buildRuleBasedCompanyProfile(normalized, effectiveName, null);

    // fallback이 아닐 때는 24시간, fallback일 때는 5분만 캐싱
    const ttl = result.source === "fallback" ? 5 * 60_000 : PROFILE_CACHE_TTL_MS;
    PROFILE_CACHE.set(cacheKey, { data: result, expiresAt: Date.now() + ttl });
    return result;
  })().finally(() => {
    PROFILE_IN_FLIGHT.delete(cacheKey);
  });

  PROFILE_IN_FLIGHT.set(cacheKey, task);
  return task;
}
