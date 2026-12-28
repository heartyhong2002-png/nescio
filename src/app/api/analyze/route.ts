import { after, NextResponse } from "next/server";
import { readSharedCache, writeSharedCache } from "@/lib/ai-shared-cache";
import { analyzeRequestSchema } from "@/lib/api-schemas";
import { requireAuth } from "@/lib/require-auth";
import { serverEnv, resolveGroqModel, resolveGeminiModel } from "@/lib/server-env";
import { getPriceForTicker } from "@/lib/krx";
import { fetchMajorRatesSummary, fetchInternationalRatesSummary } from "@/lib/exim";
import { crossVerifyBriefing } from "@/lib/briefing-cross-verifier";
import { verifyAndEnrichBriefing } from "@/lib/briefing-verifier";
import { formatCurrencyLabel, formatMarketCap, formatPrice } from "@/lib/format";
import { getNewsMultiSource } from "@/lib/news-sources";
import { translateOverseasNewsTitles } from "@/lib/news-translator";
import {
  inferEuropeanCurrencyFromTicker,
  inferEuropeanMarketFromTicker,
  isEuropeanTicker,
} from "@/lib/overseas-news-helpers";
import {
  fetchOverseasPriceSummary,
  inferCurrencyFromTicker,
  inferMarketFromTicker,
  isOverseasTicker,
  normalizeOverseasTicker,
} from "@/lib/overseas-stocks";
import { clientIp, rateLimitDistributed } from "@/lib/rate-limit";
import { maskApiError, verifySameOrigin } from "@/lib/security";
import { fetchStockMultiSignals, formatSignalsForPrompt, StockMultiSignals } from "@/lib/stock-signals";
import { fetchOverseasMultiSignals, formatOverseasSignalsForPrompt } from "@/lib/overseas-signals";
import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";
import { Briefing, Cause, Currency, NewsItem, Price } from "@/lib/types";

export const maxDuration = 60;

// 2단계 LLM 호출(NVIDIA + 오픈소스 모델)이라 요청 1건 비용이 크다. IP당 분당 5회로 제한해
// 스크립트로 캐시를 우회하며 계속 새 종목명을 찔러 API 비용을 태우는 걸 막는다.
const RATE_LIMIT = { limit: 5, windowMs: 60_000 };

// 이 라우트도 내부에서 exim.ts(한국수출입은행 API)를 호출한다. 리전 지정은
// (/api/exchange-rates 상단 주석 참고) 코드가 아니라 Vercel 대시보드 Function Region
// 설정으로 처리한다 — 이 프로젝트 전체가 그 설정 하나를 공유하므로 여기서 별도로
// preferredRegion을 지정할 필요는 없다.

// 같은 종목을 짧은 시간 안에 다시 요청하면 2단계 LLM 파이프라인을 다시 태우지 않는다.
// 메모리 캐시가 없더라도 아래 stock_analyses 영속 캐시에서 최근 결과를 복구한다.
type AnalysisResponseData = {
  stock: { name: string; ticker: string };
  price: Price;
  news: NewsItem[];
  briefing: Briefing;
  generatedAt: string;
};
type CachedAnalysis = { data: AnalysisResponseData; expiresAt: number; state: "fresh" | "stale" };
const ANALYSIS_CACHE = new Map<string, CachedAnalysis>();
const ANALYSIS_CACHE_TTL_MS = 10 * 60 * 1000; // 10분
const ANALYSIS_STALE_TTL_MS = 24 * 60 * 60 * 1000; // 24시간까지는 먼저 보여주고 백그라운드 갱신
const BACKGROUND_REFRESHES = new Map<string, Promise<void>>();
const IN_FLIGHT_ANALYSES = new Map<string, Promise<AnalysisResponseData>>();

// 새 브리핑을 만들 때 같은 종목의 과거 분석(stock_analyses)을 몇 건까지 참고할지.
// 너무 많으면 이력 요약 프롬프트가 길어지고 비용도 늘어나니 최근 것 위주로 적당히만 본다.
const HISTORY_LIMIT = 5;
// 뉴스가 너무 많으면 모델이 읽어야 할 입력량이 급격히 늘어난다. 최신 상위 기사만
// 원인 분석에 쓰고, 전체 뉴스 목록은 기존처럼 화면 응답에 그대로 보낸다.
const MAX_ANALYSIS_NEWS = 10;

// 프론트(CauseCard/CauseDetailView 등)가 이미 이 스키마로 렌더링하고 있어서 그대로 유지한다.
// 2단계(쩐형) 응답도 이 스키마에 맞춰 나오도록 강제한다.
const RESPONSE_SCHEMA = `{
  "oneLiner": string,               // 오늘 시세가 왜 그렇게 움직였는지 한 문장 (쩐형 말투로, 임팩트 있게)
  "causes": [
    {
      "title": string,              // 원인 제목 (예: "공급 계약 체결")
      "impact": "high" | "medium" | "low",
      "summary": string,            // 카드에 보일 2문장 이내 요약
      "conclusion": string,         // "한 줄로 말하면" — 이 원인 하나를 한 문장으로
      "timeline": [{ "title": string, "desc": string }],  // 2~3단계 인과관계, 사실 -> 시장 반응 -> 주가로 이어진 흐름
      "newsIndices": number[],      // 아래 제공된 뉴스 목록 중 이 원인의 근거가 되는 기사의 0-based 인덱스
      "expertOpinions": {
        "bullish": { "count": number, "summary": string },
        "bearish": { "count": number, "summary": string }
      },
      "similarCase": string         // 과거 비슷한 사례 1~2줄 (없으면 빈 문자열)
    }
  ],
  "aiComment": string                // 전체 흐름 3~4문장 정리, 쩐형 캐릭터 톤 유지, 투자 권유 문구 금지
}`;

function coerceBriefing(raw: unknown, news: NewsItem[]): Briefing {
  const data = (raw ?? {}) as Record<string, unknown>;
  const rawCauses = Array.isArray(data.causes) ? data.causes : [];

  const causes: Cause[] = rawCauses.slice(0, 4).map((rawCause, index) => {
    const cause = (rawCause ?? {}) as Record<string, unknown>;
    const impact = cause.impact === "high" || cause.impact === "medium" || cause.impact === "low" ? cause.impact : "medium";
    const rawTimeline = Array.isArray(cause.timeline) ? cause.timeline : [];
    const rawOpinions = (cause.expertOpinions ?? {}) as Record<string, unknown>;
    const bullish = (rawOpinions.bullish ?? {}) as Record<string, unknown>;
    const bearish = (rawOpinions.bearish ?? {}) as Record<string, unknown>;
    const newsIndices = Array.isArray(cause.newsIndices)
      ? cause.newsIndices.filter((value): value is number => typeof value === "number" && value >= 0 && value < news.length)
      : [];

    return {
      id: `cause-${index + 1}`,
      title: typeof cause.title === "string" && cause.title ? cause.title : `원인 ${index + 1}`,
      impact,
      summary: typeof cause.summary === "string" ? cause.summary : "",
      conclusion: typeof cause.conclusion === "string" ? cause.conclusion : "",
      timeline: rawTimeline
        .filter((step): step is Record<string, unknown> => !!step && typeof step === "object")
        .map((step) => ({
          title: typeof step.title === "string" ? step.title : "",
          desc: typeof step.desc === "string" ? step.desc : "",
        })),
      newsIndices,
      expertOpinions: {
        bullish: { count: typeof bullish.count === "number" ? bullish.count : 0, summary: typeof bullish.summary === "string" ? bullish.summary : "" },
        bearish: { count: typeof bearish.count === "number" ? bearish.count : 0, summary: typeof bearish.summary === "string" ? bearish.summary : "" },
      },
      similarCase: typeof cause.similarCase === "string" ? cause.similarCase : "",
    };
  });

  return {
    oneLiner: typeof data.oneLiner === "string" && data.oneLiner ? data.oneLiner : "오늘의 시세 변동 요약을 준비하지 못했어요.",
    causes,
    aiComment: typeof data.aiComment === "string" ? data.aiComment : "",
  };
}

// ---------------------------------------------------------------------------
// LLM 제공자 호출부 — 기본 제공자 실패 시 Gemini로 폴백한다(GEMINI_API_KEY 있을 때만).
// ---------------------------------------------------------------------------

const errMsg = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Vercel 함수의 최대 실행 시간보다 훨씬 앞에서 외부 호출을 끊어야, 플랫폼이 504로
// 강제 종료하기 전에 앱이 정상적인 오류 응답이나 다음 제공자 폴백을 돌려줄 수 있다.
const LLM_REQUEST_TIMEOUT_MS = 6_000;
const PRIMARY_NVIDIA_TIMEOUT_MS = 4_500;
const OPTIONAL_INPUT_TIMEOUT_MS = 4_200;
const PERSISTENT_CACHE_TIMEOUT_MS = 1_800;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      console.warn(`[analyze] ${label} ${timeoutMs}ms 초과(기본값으로 계속)`);
      resolve(fallback);
    }, timeoutMs);

    promise
      .then((value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        console.warn(`[analyze] ${label} 실패(기본값으로 계속):`, error);
        resolve(fallback);
      });
  });
}

/** OpenAI 호환 chat/completions (NVIDIA · Groq 공용). */
async function callOpenAiCompatible(opts: {
  label: string;
  url: string;
  apiKey: string;
  model: string;
  system: string;
  prompt: string;
  temperature: number;
  json?: boolean;
  maxTokens?: number;
  timeoutMs?: number;
  // Groq GPT-OSS처럼 reasoning_effort를 지원하는 모델에서 추론량을 낮춘다.
  reasoningEffort?: "low" | "medium" | "high";
  chatTemplateKwargs?: Record<string, unknown>;
}): Promise<string> {
  const timeoutMs = opts.timeoutMs ?? LLM_REQUEST_TIMEOUT_MS;
  const doFetch = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(opts.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(opts.apiKey ? { Authorization: `Bearer ${opts.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: opts.model,
          temperature: opts.temperature,
          ...(opts.json ? { response_format: { type: "json_object" } } : {}),
          ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
          ...(opts.reasoningEffort ? { reasoning_effort: opts.reasoningEffort } : {}),
          ...(opts.chatTemplateKwargs ? { chat_template_kwargs: opts.chatTemplateKwargs } : {}),
          messages: [
            { role: "system", content: opts.system },
            { role: "user", content: opts.prompt },
          ],
        }),
      cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`${opts.label} API 오류 (${response.status}): ${await response.text()}`);
      const payload = await response.json();
      const choice = payload.choices?.[0];
      const content = choice?.message?.content as string | undefined;
      if (!content) throw new Error(`${opts.label} 응답이 비어 있습니다.`);
      if (choice?.finish_reason === "length") {
        throw new Error(`${opts.label} 응답이 토큰 한도로 중간에 잘렸습니다(finish_reason=length).`);
      }
      return content;
    } catch (error) {
      if (controller.signal.aborted) throw new Error(`${opts.label} 응답 대기 시간이 ${timeoutMs / 1000}초를 초과했습니다.`);
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  };

  // 503을 같은 제공자에 재시도하면 최대 실행 시간만 더 소모한다. 이 경로에서는 즉시
  // 다음 제공자 폴백으로 넘겨 브리핑 응답을 보장한다.
  return doFetch();
}

/**
 * NVIDIA Nemotron — 원본 분석과 과거 이력 요약을 담당한다. 사실관계·근거를 정리하는
 * 단계라서 쩐형 문체 변환과 분리한다.
 */
function callNvidia(
  system: string,
  prompt: string,
  temperature: number,
  opts?: { json?: boolean; maxTokens?: number; modelOverride?: string; timeoutMs?: number },
): Promise<string> {
  const apiKey = serverEnv("NVIDIA_API_KEY");
  if (!apiKey) throw new Error("NVIDIA_API_KEY를 .env에 설정하세요.");
  return callOpenAiCompatible({
    label: "NVIDIA",
    url: "https://integrate.api.nvidia.com/v1/chat/completions",
    apiKey,
    // nvidia/nemotron-3-super-120b-a12b는 NVIDIA NIM에서 404(서비스 종료)를 반환하므로
    // 현역 모델인 nemotron-3.5-super-vl-120b-a12b를 기본값으로 사용하고 추론 토큰 소진을 막는다.
    model: opts?.modelOverride || serverEnv("NVIDIA_MODEL") || "nvidia/nemotron-3.5-super-vl-120b-a12b",
    system,
    prompt,
    temperature,
    json: opts?.json,
    maxTokens: opts?.maxTokens,
    timeoutMs: opts?.timeoutMs,
    chatTemplateKwargs: { enable_thinking: false },
  });
}

/**
 * Groq — 오픈소스(오픈 웨이트) 모델을 자체 칩(LPU)으로 서빙하는 회사. 무료 티어 유지가
 * 한시적 프로모션이 아니라 "속도 자랑용 무료 체험"이라는 사업모델 자체라서, Solar Pro 3
 * 때처럼 어느 날 갑자기 끊길 위험이 적다. 2단계(쩐형 재작성)를 "오픈소스 LLM이 쓴다"는
 * 요구사항에 맞춰 1순위 제공자로 쓴다. 분석 화면의 대기 시간을 줄이기 위해
 * 기본 모델은 Groq에서 저지연으로 제공하는 GPT-OSS로 둔다.
 */
function callExaone(
  system: string,
  prompt: string,
  temperature: number,
  opts?: { json?: boolean; maxTokens?: number },
): Promise<string> {
  const baseUrl = serverEnv("EXAONE_BASE_URL")?.trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("EXAONE_BASE_URL 미설정");
  const apiKey = serverEnv("EXAONE_API_KEY")?.trim() || "";
  const model = serverEnv("EXAONE_MODEL")?.trim() || "exaone3.5-7.8b";
  return callOpenAiCompatible({
    label: "EXAONE",
    url: `${baseUrl}/v1/chat/completions`,
    apiKey,
    model,
    system,
    prompt,
    temperature,
    json: opts?.json,
    maxTokens: opts?.maxTokens,
    timeoutMs: 12_000,
  });
}

function callGroq(
  system: string,
  prompt: string,
  temperature: number,
  opts?: { json?: boolean; maxTokens?: number },
): Promise<string> {
  const apiKey = serverEnv("GROQ_API_KEY");
  if (!apiKey) throw new Error("GROQ_API_KEY를 .env에 설정하세요. (발급: https://console.groq.com/keys)");
  return callOpenAiCompatible({
    label: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    apiKey,
    model: resolveGroqModel(),
    system,
    prompt,
    temperature,
    json: opts?.json,
    maxTokens: opts?.maxTokens,
    // 구조화된 재작성은 깊은 추론이 필요 없으므로 Groq가 지원하는 최저 수준으로 둔다.
    reasoningEffort: "low",
  });
}

async function callGemini(
  system: string,
  prompt: string,
  opts: { temperature: number; json?: boolean; modelOverride?: string },
): Promise<string> {
  const apiKey = serverEnv("GEMINI_API_KEY");
  if (!apiKey) throw new Error("GEMINI_API_KEY를 .env에 설정하세요. (발급: https://aistudio.google.com/apikey)");
  // Gemini 2.5 Flash는 신규 사용자에게 더 이상 제공되지 않아 최신 Flash 모델을 쓴다.
  const model = opts.modelOverride || resolveGeminiModel();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: opts.temperature,
          thinkingConfig: { thinkingLevel: "low" },
          // 짧은 브리핑에 필요한 범위만 생성해 대기 시간을 제한한다.
          maxOutputTokens: 2200,
          ...(opts.json ? { responseMimeType: "application/json" } : {}),
        },
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Gemini API 오류 (${response.status}): ${await response.text()}`);
    const payload = await response.json();
    const finishReason = payload.candidates?.[0]?.finishReason;
    const content = payload.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("") as string | undefined;
    if (!content) {
      const blocked = payload.promptFeedback?.blockReason ?? finishReason;
      throw new Error(`Gemini 응답이 비어 있습니다${blocked ? ` (${blocked})` : ""}.`);
    }
    if (finishReason && finishReason !== "STOP") {
      throw new Error(`Gemini 응답이 온전하지 않습니다 (${finishReason}).`);
    }
    return content;
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`Gemini 응답 대기 시간이 ${LLM_REQUEST_TIMEOUT_MS / 1000}초를 초과했습니다.`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}



/**
 * 제공자를 순서대로 시도하고, 앞선 게 실패하면 다음으로 넘어간다(2단계 쩐형 재작성 전용).
 * API 키가 없는 제공자는 아예 건너뛴다 — 안 쓰는 제공자의 ".env에 설정하세요" 에러가
 * 로그만 채우는 걸 막는다. 전부 실패해야 진짜로 에러를 던진다.
 */
async function withFallbackChain(
  label: string,
  providers: Array<{ name: string; hasKey: boolean; call: () => Promise<string> }>,
): Promise<string> {
  const errors: string[] = [];
  for (const provider of providers) {
    if (!provider.hasKey) continue;
    try {
      return await provider.call();
    } catch (error) {
      errors.push(`${provider.name}: ${errMsg(error)}`);
      console.warn(`[analyze] ${label} — ${provider.name} 실패, 다음 제공자로 폴백:`, errMsg(error));
    }
  }
  throw new Error(`${label} 전체 제공자 실패 — ${errors.join(" / ") || "설정된 API 키 없음"}`);
}

// ---------------------------------------------------------------------------
// 0단계: 과거 분석 이력의 핵심 필드를 짧게 정리해 1단계 프롬프트에 참고 컨텍스트로 얹는다.
// 별도 LLM 호출 없이 처리해 첫 브리핑 응답 시간을 늘리지 않는다. 로그인 사용자만 이력이 있으므로,
// 비로그인이거나 처음 보는 종목이면 rows가 비어 있고 이 단계는 그냥 빈 문자열을 돌려준다.
// ---------------------------------------------------------------------------
type HistoryRow = { stock_name: string; briefing: Briefing; generated_at: string };

async function fetchAnalysisHistory(userId: string, ticker: string): Promise<HistoryRow[]> {
  if (!ticker) return [];
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("stock_analyses")
    .select("stock_name, briefing, generated_at")
    .eq("user_id", userId)
    .eq("ticker", ticker)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);

  if (error) {
    console.warn("[analyze] 과거 이력 조회 실패(컨텍스트 없이 계속 진행):", error);
    return [];
  }
  return (data ?? []) as HistoryRow[];
}

function formatHistoryContext(rows: HistoryRow[]): string {
  // 보조 맥락에 LLM을 한 번 더 호출하면 첫 화면까지의 시간이 늘고 NVIDIA 요청 한도도
  // 함께 소모된다. 이미 저장된 핵심 필드를 그대로 압축해 전달한다.
  return rows
    .slice(0, 3)
    .reverse()
    .map((row, index) => {
      const causeTitles = row.briefing.causes.slice(0, 2).map((cause) => cause.title).join(", ") || "없음";
      return `${index + 1}. 한줄요약: ${row.briefing.oneLiner.slice(0, 140)} / 원인: ${causeTitles}`;
    })
    .join("\n");
}

// ---------------------------------------------------------------------------
// 1단계: NVIDIA Nemotron (폴백 Gemini) — 사실 확인 목적의 원본 분석 (formal한 문체, 캐릭터 없음)
// ---------------------------------------------------------------------------
const OVERSEAS_MARKET_META: Record<string, { label: string; fxHint: string }> = {
  TSE: {
    label: "일본 도쿄증권거래소(TSE, JPY 엔)",
    fxHint: "엔/원 및 달러/엔 환율 흐름이 일본 수출주·내수주 실적과 투자심리에 미치는 영향을 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  SSE: {
    label: "중국 상해증권거래소(SSE, CNY 위안)",
    fxHint: "위안/원 환율, 중국 경기부양·내수 정책 및 글로벌 공급망 이슈와의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  SZSE: {
    label: "중국 심천증권거래소(SZSE, CNY 위안)",
    fxHint: "위안/원 환율, 중국 기술·배터리·제조업 업황 및 글로벌 수요 흐름과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  HKEX: {
    label: "홍콩증권거래소(HKEX, HKD 홍콩달러)",
    fxHint: "홍콩달러(HKD)·위안화 환율, 중국 빅테크 규제·소비 흐름 및 글로벌 자금 유입과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  TWSE: {
    label: "대만증권거래소(TWSE, TWD 대만달러)",
    fxHint: "대만달러(TWD)·달러 환율과 글로벌 AI·반도체·파운드리 업황과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  SGX: {
    label: "싱가포르거래소(SGX, SGD 싱가포르달러)",
    fxHint: "싱가포르달러(SGD) 환율, 글로벌 금리 및 아세안 금융·리츠·무역 허브 업황과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  HOSE: {
    label: "베트남 호치민증권거래소(HOSE, VND 베트남 동)",
    fxHint: "베트남 동(VND) 대형 수치(수만~수십만 VND 단위)를 한국 '원'과 혼동하지 말고, VND/원·달러 환율 및 외국인 수급·제조/소비 경기와 연결해라.",
  },
  IDX: {
    label: "인도네시아증권거래소(IDX, IDR 루피아)",
    fxHint: "인도네시아 루피아(IDR) 대형 수치(수천~수만 IDR 단위)를 한국 '원'과 혼동하지 말고, 루피아 환율·내수 금융·원자재 업황과 연결해라.",
  },
  SET: {
    label: "태국증권거래소(SET, THB 태국 바트)",
    fxHint: "태국 바트(THB) 환율, 에너지·관광·소비 내수 경기 및 글로벌 유가 흐름과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  BURSA: {
    label: "말레이시아거래소(BURSA, MYR 링깃)",
    fxHint: "말레이시아 링깃(MYR) 환율, 아세안 금융·전력 인프라·반도체 후공정 업황과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  NASDAQ: {
    label: "미국 나스닥(NASDAQ, USD 달러)",
    fxHint: "원/달러(USD) 환율 흐름과 미국 정규장(한국시간 밤~새벽 마감, 시차 반영) 기준 시세·빅테크/금리·연준(Fed) 정책과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  NYSE: {
    label: "미국 뉴욕증권거래소(NYSE, USD 달러)",
    fxHint: "원/달러(USD) 환율 흐름과 미국 정규장(한국시간 밤~새벽 마감, 시차 반영) 기준 시세·미국 경기/금리 지표와의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  AMEX: {
    label: "미국 아메리칸증권거래소(AMEX, USD 달러)",
    fxHint: "원/달러(USD) 환율 흐름과 미국 정규장(한국시간 밤~새벽 마감, 시차 반영) 기준 시세·ETF/지수 흐름과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  LSE: {
    label: "영국 런던증권거래소(LSE, GBP 파운드)",
    fxHint: "원/파운드(GBP) 및 파운드/달러 환율, 영란은행(BOE) 통화정책 및 영국·글로벌 제약·에너지·금융 업황과의 연관성이 확인될 때 자연스럽게 연결해라. (GBp 펜스 호가와 GBP 파운드 단위를 혼동하지 마라.)",
  },
  XETRA: {
    label: "독일 프랑크푸르트증권거래소(XETRA, EUR 유로)",
    fxHint: "원/유로(EUR) 환율, 유럽중앙은행(ECB) 통화정책 및 유럽 제조·엔터프라이즈 소프트웨어·자동차 업황과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  PAR: {
    label: "프랑스 파리 유로넥스트(PAR, EUR 유로)",
    fxHint: "원/유로(EUR) 환율, 유럽중앙은행(ECB) 정책 및 글로벌 명품·소비재·항공·에너지 수요 흐름과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  AMS: {
    label: "네덜란드 암스테르담 유로넥스트(AMS, EUR 유로)",
    fxHint: "원/유로(EUR) 환율, 글로벌 반도체 노광장비·AI 설비투자 사이클 및 유럽 기술주 흐름과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
  SIX: {
    label: "스위스증권거래소(SIX, CHF 스위스프랑)",
    fxHint: "원/스위스프랑(CHF) 환율, 스위스중앙은행(SNB) 정책 및 글로벌 헬스케어·필수소비재·금융 업황과의 연관성이 확인될 때 자연스럽게 연결해라.",
  },
};

function buildRawAnalysisPrompt(
  name: string,
  ticker: string,
  price: Price,
  news: NewsItem[],
  fxSummary: string,
  intlRateSummary: string,
  historySummary: string,
  signalsSummary: string,
) {
  const overseas = isOverseasTicker(ticker) || isEuropeanTicker(ticker);
  const currency = (price.currency ?? inferEuropeanCurrencyFromTicker(ticker) ?? inferCurrencyFromTicker(ticker)) as Currency;
  const unitLabel = formatCurrencyLabel(currency);
  const closeStr = price.close !== null ? `${formatPrice(price.close, currency)} ${unitLabel} (${currency})` : "데이터 없음";
  const capStr = price.marketCap !== null ? formatMarketCap(price.marketCap, currency) : "데이터 없음";
  const priceText = `종가: ${closeStr}, 등락률: ${price.changeRate ?? "데이터 없음"}%, 시가총액: ${capStr}`;
  const newsText = news.length
    ? news
        .map((item, index) => {
          const langTag = item.language && item.language !== "ko" ? `[${item.language}] ` : "";
          const headline = item.translatedTitle ? `${item.translatedTitle} (원제: ${item.title})` : item.title;
          return `${index}. ${langTag}${headline} (${item.pubDate})\n${item.description.slice(0, 180)}`;
        })
        .join("\n")
    : "관련 뉴스 없음";
  const fxText = fxSummary || "데이터 없음";
  const intlRateText = intlRateSummary || "데이터 없음";
  const historyText = historySummary
    ? `\n[이 사용자가 과거에 이 종목을 조회했을 때의 분석 이력 요약 — 참고용]\n${historySummary}\n`
    : "";
  const signalsBlock = signalsSummary
    ? `\n[6대 다차원 정량·공시·수급·컨센서스·기술적 시그널]\n${signalsSummary}\n`
    : "";

  if (overseas) {
    const market = inferEuropeanMarketFromTicker(ticker) ?? inferMarketFromTicker(ticker) ?? "TSE";
    const meta = OVERSEAS_MARKET_META[market] ?? {
      label: `해외 거래소(${market}, ${currency})`,
      fxHint: "해당 국가 환율과 글로벌 거시·업종 흐름을 연관성이 확인될 때 자연스럽게 연결해라.",
    };
    const system =
      "너는 아시아·유럽·미국 글로벌 주식 리서치 애널리스트다. 제공된 해외 종목의 현지 통화 시세, 현지어(일본어·중국어·베트남어·인도네시아어·태국어·독일어·프랑스어·네덜란드어)·영문·국문 뉴스, 주요 환율(USD·EUR·GBP·CHF·JPY·CNY 등) 및 국제금리를 종합해 " +
      "한국 투자자가 이해하기 쉽게 한국어로 분석하라. 외국어 기사 원문을 한국어로 정확히 해석하되 확인된 사실만 추출하고, " +
      "특히 VND(동)·IDR(루피아)처럼 0이 많은 현지 통화나 엔(JPY)·위안(CNY)·바트(THB)·싱가포르달러(SGD)·링깃(MYR)·유로(EUR)·파운드(GBP)·스위스프랑(CHF)을 절대 한국 '원'으로 오기하거나 임의 환산하지 마라. " +
      "없는 국내 수급·DART 공시를 지어내지 말고, 확인된 사실과 해석을 구분하며 투자 매수·매도 권유나 확정적 예측은 하지 말라.";
    const prompt = `다음은 ${meta.label} 상장 종목 ${name}(${ticker})의 최근 시세, 6대 다차원 시장 시그널(현지 공시·기술적 위치·동종 업종 흐름), 관련 뉴스(현지어·영문·국문), 그리고 오늘의 주요 환율·국제금리다.

[시세 데이터 (통화: ${currency} / ${unitLabel})]
${priceText}
${signalsBlock}${historyText}
[오늘의 환율(매매기준율, 참고용)]
${fxText}

[오늘의 국제금리(참고용)]
${intlRateText}

[관련 뉴스]
${newsText}

아래 형식으로 한국어 종합 분석을 작성해라.
1. 최근 주가 흐름 (현지 통화 ${unitLabel} 기준 가격과 등락률, 52주 위치·RSI·거래량 배율 정확히 표기)
2. 핵심 뉴스 및 현지 공시(TDnet 등)·실적·업황 이슈 요약 (외국어[ja/zh-CN/zh-TW/vi/id/th/de/fr/nl/en] 기사 원문을 한국어로 정확히 해석하되 확인된 사실만 추출)
3. 주가 변동 원인: 뉴스·현지 공시·동종 업종(Peer) 흐름·기술적 위치·거시/환율 요인을 연결한 원인 분석.
   뉴스가 잠잠한 날이라면 동종 업종(Peer) 동반 등락, 기술적 위치(과매수/과매도·52주 밴드), 환율 흐름 중 확인된 시그널을 원인으로 명확히 짚어라.
   ${meta.fxHint}
4. 긍정 요인과 부정 요인
5. 추가 확인할 리스크와 다음에 관찰할 지표
과거 분석 이력이 주어졌다면, 이번 분석이 그 흐름과 어떻게 이어지는지(반복되는지, 달라졌는지)도 간단히 짚어줘라 — 단, 오늘 데이터가 우선이다.
각 항목은 간결한 bullet로 작성하고, 전체 답변은 1,500자 이내로 끝내라. 근거가 부족하면 '판단 유보'라고 표시해라.`;
    return { system, prompt };
  }

  const system =
    "너는 한국 주식 리서치 애널리스트다. 제공된 뉴스뿐만 아니라 투자자별 수급(외인·기관·개인), 최근 전자공시, 증권사 컨센서스, " +
    "기술적 위치(거래량 배율·52주 밴드·RSI), 동종 업종(Peer) 흐름 및 신용·프로그램 수급 데이터를 종합해 입체적으로 분석하라. " +
    "확인된 사실과 해석을 구분하고, 투자 매수·매도 권유나 확정적인 미래 예측은 하지 말라.";
  const prompt = `다음은 ${name}(${ticker})의 최근 시세, 6대 다차원 시장 시그널(수급·공시·컨센서스·기술지표·동종업종·리스크), 뉴스, 그리고 오늘의 주요 환율·국제금리다.

[시세 데이터]
${priceText}
${signalsBlock}${historyText}
[오늘의 환율(매매기준율, 참고용)]
${fxText}

[오늘의 국제금리(참고용)]
${intlRateText}

[관련 뉴스]
${newsText}

아래 형식으로 한국어 종합 분석을 작성해라.
1. 최근 주가 및 수급·기술적 흐름 (외인·기관 수급, 거래량 배율, 52주 위치, 동종업종 동조화 여부 포함)
2. 핵심 뉴스·공시·리포트 요약: 주가에 영향을 준 뉴스, 최근 전자공시, 증권사 컨센서스 변화
3. 주가 변동 원인: 뉴스·공시·수급(외인/기관/프로그램)·동종업종 흐름·기술적 과열/과매도 신호를 연결한 입체적 원인 분석.
   뉴스가 잠잠한 날이라면 외인·기관 수급이나 동종 업종(Peer) 동반 등락, 기술적 차익실현/저가매수 유입을 핵심 원인으로 명확히 짚어라.
   환율과 국제금리는 해당 업종이나 뉴스에서 실제로 연관성이 확인될 때만 연결해라.
4. 긍정 요인과 부정 요인 (수급·밸류에이션·컨센서스 괴리율·신용/과열 리스크 반영)
5. 추가 확인할 리스크와 다음에 관찰할 지표
과거 분석 이력이 주어졌다면, 이번 분석이 그 흐름과 어떻게 이어지는지(반복되는지, 달라졌는지)도
간단히 짚어줘라 — 단, 이력 자체를 새로운 사실로 취급하지 말고 어디까지나 오늘 데이터가 우선이다.
각 항목은 간결한 bullet로 작성하고, 전체 답변은 1,500자 이내로 끝내라. 근거가 부족하면 '판단 유보'라고 표시해라.`;
  return { system, prompt };
}

async function analyzeRaw(
  name: string,
  ticker: string,
  price: Price,
  news: NewsItem[],
  fxSummary: string,
  intlRateSummary: string,
  historySummary: string,
  signalsSummary: string,
): Promise<string> {
  const { system, prompt } = buildRawAnalysisPrompt(
    name,
    ticker,
    price,
    news,
    fxSummary,
    intlRateSummary,
    historySummary,
    signalsSummary,
  );
  return withFallbackChain("1단계 원본 분석", [
    { name: "NVIDIA-Qwen4", hasKey: !!serverEnv("NVIDIA_API_KEY"), call: () => callNvidia(system, prompt, 0.2, { maxTokens: 1500, modelOverride: "qwen/qwen4-35b-a3b", timeoutMs: PRIMARY_NVIDIA_TIMEOUT_MS }) },
    { name: "NVIDIA", hasKey: !!serverEnv("NVIDIA_API_KEY"), call: () => callNvidia(system, prompt, 0.2, { maxTokens: 1500, timeoutMs: PRIMARY_NVIDIA_TIMEOUT_MS }) },
    { name: "Groq", hasKey: !!serverEnv("GROQ_API_KEY"), call: () => callGroq(system, prompt, 0.2, { maxTokens: 1500 }) },
    { name: "Gemini", hasKey: !!serverEnv("GEMINI_API_KEY"), call: () => callGemini(system, prompt, { temperature: 0.2 }) },
  ]);
}

// ---------------------------------------------------------------------------
// 2단계: Groq GPT-OSS(폴백 Gemini) — "쩐형" 캐릭터로 재작성
// (1단계 사실은 그대로, 톤만 바꾼다). "NVIDIA가 분석하고 오픈소스가 멘트를 쓴다"는
// 1단계(analyzeRaw)는 NVIDIA, 2단계는 Groq를 우선 쓰고, 각 단계가 실패했을 때만
// Gemini로 넘어간다.
// ---------------------------------------------------------------------------
type Tone = "mild" | "medium" | "spicy" | "nuclear";

const TONE_RULES: Record<Tone, string> = {
  mild: "말투 강도: 순한맛. 순화된 감탄사만 써라(헐, 미쳤다, 실화냐). 반말+장난기는 있지만 진짜 욕설은 절대 쓰지 마라.",
  medium: "말투 강도: 중간맛. 인터넷 밈체 허용(개- 접두어, ㅋㅋㅋ). 여전히 진짜 욕설은 쓰지 마라.",
  spicy: "말투 강도: 매운맛. '존나' 같은 순화된 강한 슬랭까지 써도 된다. 단 혐오·비하·특정 대상 조롱은 항상 금지.",
  nuclear:
    "말투 강도: 핵매운맛. 이 캐릭터의 최고 텐션 모드다. '존나', '개-', '미친', '씨발' 같은 표현을 감탄사로 마음껏 섞어 써도 좋다. " +
    "느낌표 남발, 과장된 리액션, 초딩 개그 다 좋다 — 텐션을 최대로 끌어올려라. 단, 아래 공통 금지사항은 강도와 무관하게 항상 지켜야 한다.",
};

// 톤 강도 선택 UI가 아직 없어서 기본값으로 고정 — 사용자 요청에 따라 nuclear(핵매운맛).
const DEFAULT_TONE: Tone = "nuclear";

// 캐릭터 톤과 무관하게 코드에서 항상 붙이는 면책 문구 (모델이 빼먹어도 항상 붙게).
const DISCLAIMER = "이 코멘트는 참고용 설명이며, 투자 판단과 책임은 본인에게 있습니다.";

function buildJeonhyungSystem(tone: Tone): string {
  return `너는 '쩐형'이라는 캐릭터야. 주식 초보 앞에서 능글맞게 훈수 두는 친한 형/누나.
성격: 잘난 척하다가 능청스럽게 넘어감, 가끔 유치한 드립도 침. 절대 고지식하게 안 씀.

${TONE_RULES[tone]}

방향별 리액션 규칙:
- 급등: 살짝 들뜬 톤 + 호들갑
- 급락: 놀란 척하다 침착하게 수습하는 톤
- 횡보: 심드렁하게, "에이 뭐 볼 거 있다고" 식

비유 소재 풀: 연애, 스포츠, 게임, 학교/시험 중 하나를 매번 다르게 골라서 써라.

공통 금지사항 (강도 무관, 항상 지켜라):
- 특정 인물·기업을 비하하거나 조롱하는 표현 금지
- 성별·지역·세대 등 특정 집단을 향한 비하·혐오 표현 금지
- "사야 한다/팔아야 한다" 같은 직접적 투자 지시 문장 금지 — 재미있게 설명하되 판단은 독자 몫으로 남겨라

아래 [1단계 분석]과 [뉴스 목록]에 있는 사실만 근거로 써라. 새로운 사실을 지어내지 마라.
사실과 추론을 구분하고, 근거가 부족한 값은 빈 문자열이나 빈 배열로 둔다. JSON 외의 텍스트는 출력하지 않는다.
원인은 최대 3개, 각 timeline은 최대 2개 단계로 제한하고 모든 문장을 짧게 쓴다.

스키마:
${RESPONSE_SCHEMA}`;
}

function buildRewritePrompt(name: string, ticker: string, rawAnalysis: string, news: NewsItem[]) {
  return `[1단계 분석]
종목: ${name}(${ticker})

${rawAnalysis}

[뉴스 목록 (인덱스: 제목 (게재일))]
${news.length ? news.map((item, index) => `${index}. ${item.translatedTitle || item.title} (${item.pubDate})`).join("\n") : "없음"}`;
}

async function rewritePlain(
  name: string,
  ticker: string,
  rawAnalysis: string,
  news: NewsItem[],
  tone: Tone,
): Promise<Briefing> {
  const system = buildJeonhyungSystem(tone);
  const prompt = buildRewritePrompt(name, ticker, rawAnalysis, news);

  const content = await withFallbackChain("2단계 쩐형 재작성", [
    { name: "EXAONE", hasKey: !!serverEnv("EXAONE_BASE_URL")?.trim(), call: () => callExaone(system, prompt, 0.65, { json: true, maxTokens: 2000 }) },
    { name: "Groq", hasKey: !!serverEnv("GROQ_API_KEY"), call: () => callGroq(system, prompt, 0.6, { json: true, maxTokens: 2000 }) },
    { name: "Gemini", hasKey: !!serverEnv("GEMINI_API_KEY"), call: () => callGemini(system, prompt, { temperature: 0.6, json: true }) },
    { name: "Gemini-Lite", hasKey: !!serverEnv("GEMINI_API_KEY"), call: () => callGemini(system, prompt, { temperature: 0.6, json: true, modelOverride: "gemini-3.5-flash-lite" }) },
    { name: "NVIDIA", hasKey: !!serverEnv("NVIDIA_API_KEY"), call: () => callNvidia(system, prompt, 0.6, { json: true, maxTokens: 2000 }) },
  ]);

  const cleanedContent = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let raw: unknown;
  try {
    raw = JSON.parse(cleanedContent);
  } catch {
    throw new Error(`재작성 응답이 JSON이 아닙니다: ${(content ?? "").slice(0, 300)}`);
  }

  const briefing = coerceBriefing(raw, news);
  briefing.aiComment = briefing.aiComment ? `${briefing.aiComment}\n\n${DISCLAIMER}` : DISCLAIMER;
  return briefing;
}

function buildRuleBasedRawAnalysis(
  name: string,
  price: Price,
  news: NewsItem[],
  signalsSummary: string,
): string {
  const unitLabel = formatCurrencyLabel(price.currency);
  const changeText =
    price.changeRate === null ? "등락률 데이터 없음" : `조회된 등락률 ${price.changeRate > 0 ? "+" : ""}${price.changeRate.toFixed(2)}%`;
  const closeText =
    price.close === null ? "현재가 데이터 없음" : `조회된 기준 가격 ${formatPrice(price.close, price.currency)}${unitLabel}`;
  const newsText = news.length
    ? news.slice(0, 5).map((item) => `- ${item.title} (발행: ${item.pubDate || "시각 미상"})`).join("\n")
    : "관련 뉴스가 수집되지 않았습니다.";

  return `[자동 대체 분석: AI 분석 제공자들이 응답하지 않아 확인된 시세·시그널과 뉴스 입력만 정리]
종목: ${name}
시세: ${closeText}, ${changeText}.
${signalsSummary ? `\n[6대 다차원 시장 시그널]\n${signalsSummary}\n` : ""}
확인된 뉴스:
${newsText}
주의: 이 정보만으로 단일 원인을 확정할 수 없으나, 최근 뉴스와 시장 흐름을 함께 참고하세요.`;
}

function buildRuleBasedBriefing(
  name: string,
  price: Price,
  news: NewsItem[],
  signals: StockMultiSignals | null,
  overseasSignalsSummary?: string,
): Briefing {
  const rate = price.changeRate;
  const move = rate === null ? "등락 방향을 확인할 시세 데이터가 부족해요" :
    rate > 0.15 ? `조회된 기준 시세가 ${rate.toFixed(2)}% 올랐어요` :
      rate < -0.15 ? `조회된 기준 시세가 ${Math.abs(rate).toFixed(2)}% 내렸어요` : "조회된 기준 시세는 보합권이에요";

  const causes: Cause[] = [];

  if (news.length > 0) {
    causes.push({
      id: `cause-${causes.length + 1}`,
      title: "최근 핵심 뉴스 및 시장 이슈",
      impact: "medium",
      summary: `“${news[0].title}” 등 최근 기사가 확인됐어요.`,
      conclusion: "최신 보도 내용과 시장 수급 반응을 함께 점검하세요.",
      timeline: [
        {
          title: "기사 발행",
          desc: `${news[0].pubDate || "최근"}: ${news[0].title}`,
        },
      ],
      newsIndices: [0],
      expertOpinions: {
        bullish: { count: 0, summary: "" },
        bearish: { count: 0, summary: "" },
      },
      similarCase: "",
    });
  }

  if (signals && signals.investorFlow.daily.length > 0) {
    causes.push({
      id: `cause-${causes.length + 1}`,
      title: "외국인·기관 수급 및 프로그램 동향",
      impact: "high",
      summary: signals.investorFlow.summary,
      conclusion: `${signals.riskAndShort.summary}`,
      timeline: [
        {
          title: "최근 5일 수급 집계",
          desc: signals.investorFlow.summary,
        },
        {
          title: "기술적 위치 및 거래량",
          desc: signals.technicals.summary,
        },
      ],
      newsIndices: [],
      expertOpinions: {
        bullish: { count: 0, summary: "" },
        bearish: { count: 0, summary: "" },
      },
      similarCase: "",
    });
  }

  if (signals && (signals.disclosures.items.length > 0 || signals.consensus.avgTargetPrice !== null)) {
    causes.push({
      id: `cause-${causes.length + 1}`,
      title: "전자공시 및 증권사 컨센서스·업종 흐름",
      impact: "medium",
      summary: `${signals.consensus.summary}`,
      conclusion: `${signals.sectorAndMacro.summary}`,
      timeline: [
        {
          title: "최근 공시 내역",
          desc: signals.disclosures.summary,
        },
        {
          title: "동종 업종 및 컨센서스",
          desc: `${signals.sectorAndMacro.summary} / ${signals.consensus.summary}`,
        },
      ],
      newsIndices: [],
      expertOpinions: {
        bullish: { count: 0, summary: "" },
        bearish: { count: 0, summary: "" },
      },
      similarCase: "",
    });
  }

  if (!signals && overseasSignalsSummary?.trim()) {
    const firstLines = overseasSignalsSummary
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 3);
    causes.push({
      id: `cause-${causes.length + 1}`,
      title: "현지 공시·기술적 위치 및 동종 업종 흐름",
      impact: "medium",
      summary: firstLines[0] || "현지 시그널과 동종 업종 흐름이 확인됐어요.",
      conclusion: "개별 뉴스 외에 동종 업종·기술적 위치·환율 흐름을 함께 점검하세요.",
      timeline: firstLines.slice(0, 2).map((line, idx) => ({
        title: idx === 0 ? "시장 시그널" : "보조 지표",
        desc: line,
      })),
      newsIndices: [],
      expertOpinions: {
        bullish: { count: 0, summary: "" },
        bearish: { count: 0, summary: "" },
      },
      similarCase: "",
    });
  }

  const summaryText = signals
    ? "시세와 뉴스, 투자자별 수급(외인·기관·개인), 최근 전자공시, 증권사 컨센서스, 기술적 지표 및 동종 업종 흐름을 종합 정리했어요."
    : "조회된 현지 시세와 최신 뉴스, 현지 공시·동종 업종·환율 흐름을 바탕으로 핵심 이슈를 정리했어요.";
  return {
    oneLiner: `${name}은(는) ${move}. ${signals ? signals.investorFlow.summary : ""}`.trim(),
    causes: causes.slice(0, 3),
    aiComment: `${summaryText}\n\n${DISCLAIMER}`,
  };
}

// ---------------------------------------------------------------------------
// 영속 캐시 — 기존 stock_analyses의 최신 행을 사용자별 캐시로 재사용한다. 10분 이내면 그대로
// 응답하고, 24시간 이내의 오래된 결과는 즉시 응답한 뒤 after()에서 새 버전을 생성한다.
// ---------------------------------------------------------------------------
async function loadPersistentAnalysis(userId: string, ticker: string): Promise<AnalysisResponseData | null> {
  if (!ticker) return null;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("stock_analyses")
    .select("ticker, stock_name, price, news, briefing, generated_at")
    .eq("user_id", userId)
    .eq("ticker", ticker)
    .order("generated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!data || !data.generated_at) return null;
  return {
    stock: { name: data.stock_name, ticker: data.ticker },
    price: data.price as Price,
    news: data.news as NewsItem[],
    briefing: data.briefing as Briefing,
    generatedAt: data.generated_at,
  };
}

async function saveAnalysisForUser(userId: string, ticker: string, name: string, data: AnalysisResponseData) {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("stock_analyses").insert({
    user_id: userId,
    ticker,
    stock_name: name,
    price: data.price,
    news: data.news,
    briefing: data.briefing,
    generated_at: data.generatedAt,
  });
  if (error) throw error;
}

async function generateAnalysis(userId: string, name: string, ticker: string, tone: Tone): Promise<AnalysisResponseData> {
  const overseas = isOverseasTicker(ticker) || isEuropeanTicker(ticker);
  const normalizedTicker = overseas ? normalizeOverseasTicker(ticker) : ticker;
  const fallbackPrice: Price = overseas
    ? {
        close: null,
        changeRate: null,
        marketCap: null,
        currency: (inferEuropeanCurrencyFromTicker(normalizedTicker) ?? inferCurrencyFromTicker(normalizedTicker)) as Currency,
      }
    : { close: null, changeRate: null, marketCap: null };

  // 1단계 파이프라인: 원시 데이터(뉴스·시세·환율·금리·이력·시그널) 병렬 수집 (번역 대기 분리로 수집 타임아웃 방지)
  const [rawNews, price, fxSummary, intlRateSummary, historySummary, multiSignals, overseasPrimarySummary] = await Promise.all([
    withTimeout(
      getNewsMultiSource(name, normalizedTicker, { translate: false }),
      OPTIONAL_INPUT_TIMEOUT_MS,
      "뉴스 수집",
      [] as NewsItem[],
    ),
    withTimeout<Price>(
      overseas ? fetchOverseasPriceSummary(normalizedTicker) : getPriceForTicker(normalizedTicker),
      OPTIONAL_INPUT_TIMEOUT_MS,
      overseas ? "해외 시세 수집" : "시세 수집",
      fallbackPrice,
    ),
    withTimeout(fetchMajorRatesSummary(), OPTIONAL_INPUT_TIMEOUT_MS, "환율 수집", ""),
    withTimeout(fetchInternationalRatesSummary(), OPTIONAL_INPUT_TIMEOUT_MS, "국제금리 수집", ""),
    withTimeout(fetchAnalysisHistory(userId, normalizedTicker).then(formatHistoryContext), OPTIONAL_INPUT_TIMEOUT_MS, "이력 컨텍스트", ""),
    overseas
      ? Promise.resolve(null)
      : withTimeout(fetchStockMultiSignals(normalizedTicker), OPTIONAL_INPUT_TIMEOUT_MS, "6대 멀티시그널 수집", null),
    overseas
      ? withTimeout(
          fetchOverseasMultiSignals(normalizedTicker).then(formatOverseasSignalsForPrompt),
          OPTIONAL_INPUT_TIMEOUT_MS,
          "해외 6대 시그널 수집",
          "",
        )
      : Promise.resolve(""),
  ]);

  // 2단계 파이프라인: 해외/현지어 뉴스 제목 번역과 1단계 사실 분석 LLM을 병렬 실행해 대기시간을 줄인다.
  const signalsSummary = multiSignals ? formatSignalsForPrompt(multiSignals) : overseasPrimarySummary;
  const rawBriefingNews = rawNews.slice(0, MAX_ANALYSIS_NEWS);

  const [news, raw] = await Promise.all([
    rawNews.length
      ? withTimeout(
          translateOverseasNewsTitles(rawNews, { maxItems: 20 }),
          6_500,
          "해외 뉴스 번역",
          rawNews,
        )
      : Promise.resolve(rawNews),
    analyzeRaw(name, ticker, price, rawBriefingNews, fxSummary, intlRateSummary, historySummary, signalsSummary).catch(
      (error) => {
        console.warn("[analyze] 1단계 LLM 전체 실패, 확인된 데이터로 대체 분석:", errMsg(error));
        return buildRuleBasedRawAnalysis(name, price, rawBriefingNews, signalsSummary);
      },
    ),
  ]);

  const briefingNews = news.slice(0, MAX_ANALYSIS_NEWS);

  let briefing: Briefing;
  let fallbackUsed = false;
  try {
    briefing = await rewritePlain(name, ticker, raw, briefingNews, tone);
  } catch (error) {
    console.warn("[analyze] 2단계 LLM 전체 실패, 사실 기반 브리핑으로 대체:", errMsg(error));
    briefing = buildRuleBasedBriefing(name, price, briefingNews, multiSignals, overseasPrimarySummary);
    fallbackUsed = true;
  }

  const hasPrimaryDisclosures = overseas
    ? Boolean(overseasPrimarySummary.trim())
    : Boolean(multiSignals && multiSignals.disclosures.items.length > 0);
  const generatedAt = new Date().toISOString();
  const { briefing: verifiedBriefing, ungroundedPercentages } = verifyAndEnrichBriefing(briefing, {
    rawAnalysis: raw,
    price,
    news: briefingNews,
    overseas,
    hasPrimaryDisclosures,
    hasMultiSignals: Boolean(multiSignals || overseasPrimarySummary.trim()),
    fallbackUsed,
    verifiedAt: generatedAt,
  });
  if (ungroundedPercentages.length > 0) {
    console.warn(`[analyze] 2단계 출력 미근거 % 수치 감지(${normalizedTicker}):`, ungroundedPercentages.join(", "));
  }

  // 응답 경로를 막지 않고 after()에서 이종 모델(llama.cpp -> Ollama -> Gemini-Lite -> Groq) 교차검증 실행
  if (!fallbackUsed) {
    const priceSummary = `${price.close !== null ? `${price.close}` : "N/A"} ${price.currency ?? "KRW"} (${price.changeRate ?? "N/A"}%)`;
    const newsTitles = briefingNews.map((item) => item.translatedTitle || item.title);
    after(async () => {
      const verdict = await crossVerifyBriefing({
        stockName: name,
        ticker: normalizedTicker,
        priceSummary,
        newsTitles,
        rawAnalysis: raw,
        briefing: verifiedBriefing,
      });
      if (verdict && verdict.verdict !== "pass") {
        console.warn(
          `[cross-verify:${verdict.verdict}] ${normalizedTicker} (${verdict.verifierProvider}):`,
          verdict.shortNote || "주의 항목 감지",
          verdict.unsupportedClaims.length ? verdict.unsupportedClaims : "",
          verdict.hasInvestmentAdvice ? "[투자권유 의심]" : "",
        );
      }
    });
  }

  return {
    stock: { name, ticker },
    price,
    news,
    briefing: verifiedBriefing,
    generatedAt,
  };
}

function isRuleBasedFallbackBriefing(briefing: Briefing | undefined | null): boolean {
  if (!briefing) return true;
  if (briefing.provenance?.fallbackUsed) return true;
  if (!Array.isArray(briefing.causes) || briefing.causes.length === 0) return true;
  return typeof briefing.oneLiner === "string" && briefing.oneLiner.includes("조회된 기준 시세가");
}

function refreshInBackground(userId: string, name: string, ticker: string, tone: Tone, cacheKey: string) {
  const active = BACKGROUND_REFRESHES.get(cacheKey);
  if (active) return active;

  const refresh = generateAnalysis(userId, name, ticker, tone)
    .then(async (data) => {
      if (isRuleBasedFallbackBriefing(data.briefing)) return;
      ANALYSIS_CACHE.set(cacheKey, { data, expiresAt: Date.now() + ANALYSIS_CACHE_TTL_MS, state: "fresh" });
      await saveAnalysisForUser(userId, ticker, name, data);
    })
    .catch((error) => {
      console.warn("[analyze] 백그라운드 갱신 실패(기존 캐시 유지):", error);
    })
    .finally(() => {
      BACKGROUND_REFRESHES.delete(cacheKey);
    });
  BACKGROUND_REFRESHES.set(cacheKey, refresh);
  return refresh;
}

function cachedResponse(data: AnalysisResponseData, status: string) {
  return NextResponse.json(data, { headers: { "X-Nescio-Cache": status } });
}

export async function POST(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json({ error: "허용되지 않은 요청 출처입니다." }, { status: 403 });
    }

    const auth = await requireAuth();
    if (auth.response) return auth.response;

    const rawBody = await request.json().catch(() => null);
    const parsed = analyzeRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "잘못된 요청입니다." }, { status: 400 });
    }
    const name = parsed.data.name;
    const requestedTone = parsed.data.tone;
    const tone: Tone =
      typeof requestedTone === "string" && requestedTone in TONE_RULES ? (requestedTone as Tone) : DEFAULT_TONE;
    const forceRefresh = parsed.data.refresh === true;
    const rawTicker = parsed.data.ticker;
    const tickerKey = isOverseasTicker(rawTicker) || isEuropeanTicker(rawTicker)
      ? normalizeOverseasTicker(rawTicker)
      : rawTicker;
    const cacheKey = `${auth.user.id}:${tickerKey || name}:${tone}`;
    const sharedCacheKey = `shared:${tickerKey || name}:${tone}`;

    if (!forceRefresh) {
      const cachedEntry = ANALYSIS_CACHE.get(cacheKey) ?? ANALYSIS_CACHE.get(sharedCacheKey);
      if (cachedEntry && cachedEntry.expiresAt > Date.now() && !isRuleBasedFallbackBriefing(cachedEntry.data.briefing)) {
        const hitSource = ANALYSIS_CACHE.has(cacheKey) ? `memory-${cachedEntry.state}` : `shared-${cachedEntry.state}`;
        if (cachedEntry.state === "stale") after(() => refreshInBackground(auth.user.id, name, tickerKey, tone, cacheKey));
        return cachedResponse(cachedEntry.data, hitSource);
      }

      // stock_analyses에는 tone 컬럼이 없으므로 현재 UI의 기본 톤만 영속 캐시로 재사용한다.
      if (tone === DEFAULT_TONE && tickerKey) {
        const persistent = await withTimeout(
          loadPersistentAnalysis(auth.user.id, tickerKey),
          PERSISTENT_CACHE_TIMEOUT_MS,
          "영속 캐시 조회",
          null,
        );
        if (persistent && !isRuleBasedFallbackBriefing(persistent.briefing)) {
          const ageMs = Date.now() - new Date(persistent.generatedAt).getTime();
          if (ageMs <= ANALYSIS_STALE_TTL_MS) {
            const state = ageMs <= ANALYSIS_CACHE_TTL_MS ? "fresh" : "stale";
            ANALYSIS_CACHE.set(cacheKey, {
              data: persistent,
              expiresAt: Date.now() + (state === "fresh" ? ANALYSIS_CACHE_TTL_MS : 30_000),
              state,
            });
            if (state === "stale") after(() => refreshInBackground(auth.user.id, name, tickerKey, tone, cacheKey));
            return cachedResponse(persistent, `persistent-${state}`);
          }
        }
      }

      // 개인 영속 캐시가 없으면 Supabase 공용 캐시(L2, 모든 사용자/인스턴스 공유)를 확인한다.
      const l2Shared = await readSharedCache<AnalysisResponseData>(sharedCacheKey);
      if (l2Shared && !isRuleBasedFallbackBriefing(l2Shared.payload.briefing)) {
        const entryState = l2Shared.status;
        ANALYSIS_CACHE.set(sharedCacheKey, {
          data: l2Shared.payload,
          expiresAt: Date.now() + (entryState === "fresh" ? ANALYSIS_CACHE_TTL_MS : 30_000),
          state: entryState,
        });
        if (entryState === "stale") {
          after(() => refreshInBackground(auth.user.id, name, tickerKey, tone, sharedCacheKey));
        }
        return cachedResponse(l2Shared.payload, `shared-db-${entryState}`);
      }
    }

    const { ok, retryAfterMs } = await rateLimitDistributed(`analyze:${clientIp(request)}`, RATE_LIMIT.limit, RATE_LIMIT.windowMs);
    if (!ok) {
      return NextResponse.json(
        { error: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    if (!forceRefresh) {
      const inFlight = IN_FLIGHT_ANALYSES.get(cacheKey) ?? IN_FLIGHT_ANALYSES.get(sharedCacheKey);
      if (inFlight) {
        const sharedData = await inFlight;
        return cachedResponse(sharedData, "in-flight");
      }
    }

    const generation = generateAnalysis(auth.user.id, name, tickerKey, tone);
    if (!forceRefresh) {
      IN_FLIGHT_ANALYSES.set(cacheKey, generation);
      IN_FLIGHT_ANALYSES.set(sharedCacheKey, generation);
    }
    const responseData = await generation.finally(() => {
      if (!forceRefresh) {
        IN_FLIGHT_ANALYSES.delete(cacheKey);
        IN_FLIGHT_ANALYSES.delete(sharedCacheKey);
      }
    });
    if (!isRuleBasedFallbackBriefing(responseData.briefing)) {
      const freshEntry: CachedAnalysis = {
        data: responseData,
        expiresAt: Date.now() + ANALYSIS_CACHE_TTL_MS,
        state: "fresh",
      };
      ANALYSIS_CACHE.set(cacheKey, freshEntry);
      ANALYSIS_CACHE.set(sharedCacheKey, freshEntry);
      after(async () => {
        await Promise.allSettled([
          saveAnalysisForUser(auth.user.id, tickerKey, name, responseData).catch((error) => {
            console.warn("[analyze] 영속 캐시 저장 실패:", error);
          }),
          writeSharedCache(sharedCacheKey, responseData, {
            ttlMs: ANALYSIS_CACHE_TTL_MS,
            staleTtlMs: 6 * 60 * 60 * 1000,
          }),
        ]);
      });
    }
    return cachedResponse(responseData, isRuleBasedFallbackBriefing(responseData.briefing) ? "fallback" : "generated");
  } catch (error) {
    const message = maskApiError(error, "분석 중 오류가 발생했습니다.", "api/analyze");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
