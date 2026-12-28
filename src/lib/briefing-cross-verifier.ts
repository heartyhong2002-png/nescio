import type { Briefing } from "./types";

/**
 * AI 브리핑 사후 이종 모델 교차검증기 (응답 경로 비차단 · after() 백그라운드 전용).
 *
 * 우선순위:
 * 1) LLAMA_BASE_URL (로컬 llama.cpp / llama.exe OpenAI 호환 서버, 예: http://127.0.0.1:8080)
 * 2) OLLAMA_BASE_URL + OLLAMA_VERIFY_MODEL (로컬 Ollama, 예: llama3.1:8b / qwen2.5:7b)
 * 3) GEMINI_API_KEY (gemini-3.5-flash-lite — 배포 환경 고속 폴백)
 * 4) GROQ_API_KEY (resolveGroqModel())
 *
 * 참고: node --test(tests/briefing-cross-verifier.test.mjs)에서 직접 import되므로
 *       server-env는 동적 import로 지연 로드한다.
 */

export type CrossVerifyVerdict = "pass" | "warn" | "fail";

export interface CrossVerifyResult {
  verdict: CrossVerifyVerdict;
  unsupportedClaims: string[];
  hasInvestmentAdvice: boolean;
  shortNote: string;
  verifierProvider: string;
  checkedAt: string;
}

export interface CrossVerifyInput {
  stockName: string;
  ticker: string;
  priceSummary: string;
  newsTitles: string[];
  rawAnalysis: string;
  briefing: Pick<Briefing, "oneLiner" | "aiComment" | "causes">;
}

const LOCAL_TIMEOUT_MS = 12_000;
const CLOUD_TIMEOUT_MS = 6_000;

async function loadEnvHelpers(): Promise<typeof import("./server-env")> {
  try {
    return await import("./server-env");
  } catch {
    const tsSpec = "./server-env" + ".ts";
    return (await import(/* webpackIgnore: true */ tsSpec)) as typeof import("./server-env");
  }
}

const VERIFIER_SYSTEM_PROMPT = `너는 금융 리서치 팩트체커(교차검증기)다.
제공된 [원천 데이터]와 [AI 브리핑]을 대조하여 사실 불일치, 근거 없는 수치, 직접적 매수·매도 권유 여부를 검사하라.
반드시 아래 JSON 스키마로만 응답하라(마크다운 백틱 금지):
{
  "verdict": "pass" | "warn" | "fail",
  "unsupportedClaims": [string],
  "hasInvestmentAdvice": boolean,
  "shortNote": string
}`;

export function parseCrossVerifyJson(raw: string, verifierProvider: string): CrossVerifyResult | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  if (!cleaned) return null;

  let parsed: Record<string, unknown> | null = null;
  try {
    const obj = JSON.parse(cleaned) as unknown;
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      parsed = obj as Record<string, unknown>;
    }
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        const obj = JSON.parse(cleaned.slice(first, last + 1)) as unknown;
        if (obj && typeof obj === "object" && !Array.isArray(obj)) {
          parsed = obj as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }

  if (!parsed) return null;

  const verdict: CrossVerifyVerdict =
    parsed.verdict === "pass" || parsed.verdict === "warn" || parsed.verdict === "fail"
      ? parsed.verdict
      : "warn";

  const unsupportedClaims = Array.isArray(parsed.unsupportedClaims)
    ? parsed.unsupportedClaims
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 5)
    : [];

  const hasInvestmentAdvice = parsed.hasInvestmentAdvice === true;
  const shortNote = typeof parsed.shortNote === "string" ? parsed.shortNote.trim().slice(0, 200) : "";

  return {
    verdict,
    unsupportedClaims,
    hasInvestmentAdvice,
    shortNote,
    verifierProvider,
    checkedAt: new Date().toISOString(),
  };
}

function buildCrossVerifyPrompt(input: CrossVerifyInput): string {
  const newsBlock = input.newsTitles.length
    ? input.newsTitles.slice(0, 8).map((t, i) => `${i}. ${t}`).join("\n")
    : "(뉴스 없음)";
  const causesBlock = input.briefing.causes
    .slice(0, 3)
    .map((c, i) => `${i + 1}. ${c.title}: ${c.summary} / 결론: ${c.conclusion}`)
    .join("\n");

  return [
    `[원천 데이터]`,
    `종목: ${input.stockName} (${input.ticker})`,
    `시세: ${input.priceSummary}`,
    `뉴스 목록:`,
    newsBlock,
    input.rawAnalysis ? `1단계 사실 분석 요약:\n${input.rawAnalysis.slice(0, 900)}` : "",
    ``,
    `[AI 브리핑]`,
    `한줄 요약: ${input.briefing.oneLiner}`,
    causesBlock ? `원인 요약:\n${causesBlock}` : "",
    input.briefing.aiComment ? `종합 코멘트: ${input.briefing.aiComment}` : "",
    ``,
    `위 원천 데이터에 없는 수치·사실이나 매수/매도 지시 문구가 있는지 검증해 JSON으로 출력하라.`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function callOpenAiCompatible(params: {
  url: string;
  apiKey?: string;
  model: string;
  prompt: string;
  timeoutMs: number;
  jsonMode?: boolean;
}): Promise<string | null> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (params.apiKey) headers.Authorization = `Bearer ${params.apiKey}`;
  const res = await fetch(params.url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: params.model,
      temperature: 0.0,
      max_tokens: 450,
      ...(params.jsonMode !== false ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: VERIFIER_SYSTEM_PROMPT },
        { role: "user", content: params.prompt },
      ],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(params.timeoutMs),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return json.choices?.[0]?.message?.content || null;
}

async function callDefaultVerifierChain(prompt: string): Promise<{ raw: string; provider: string } | null> {
  const { serverEnv, resolveGroqModel } = await loadEnvHelpers();

  // 1순위: 로컬 Qwen(llama.cpp / llama.exe OpenAI 호환 서버, QWEN_BASE_URL 또는 LLAMA_BASE_URL)
  const qwenBase = (serverEnv("QWEN_BASE_URL") || serverEnv("LLAMA_BASE_URL"))?.trim().replace(/\/+$/, "");
  if (qwenBase) {
    try {
      const model =
        serverEnv("QWEN_VERIFY_MODEL")?.trim() ||
        serverEnv("QWEN_MODEL")?.trim() ||
        serverEnv("LLAMA_VERIFY_MODEL")?.trim() ||
        "qwen2.5-7b-instruct";
      const content = await callOpenAiCompatible({
        url: `${qwenBase}/v1/chat/completions`,
        apiKey: (serverEnv("QWEN_API_KEY") || serverEnv("LLAMA_API_KEY"))?.trim(),
        model,
        prompt,
        timeoutMs: LOCAL_TIMEOUT_MS,
      });
      if (content) return { raw: content, provider: `qwen-local:${model}` };
    } catch {
      /* 다음 폴백으로 이동 */
    }
  }

  // 2순위: 로컬 Ollama (OLLAMA_BASE_URL + OLLAMA_VERIFY_MODEL)
  const ollamaBase = serverEnv("OLLAMA_BASE_URL")?.trim().replace(/\/+$/, "");
  const ollamaModel = serverEnv("OLLAMA_VERIFY_MODEL")?.trim();
  if (ollamaBase && ollamaModel) {
    try {
      const content = await callOpenAiCompatible({
        url: `${ollamaBase}/v1/chat/completions`,
        model: ollamaModel,
        prompt,
        timeoutMs: LOCAL_TIMEOUT_MS,
      });
      if (content) return { raw: content, provider: `ollama:${ollamaModel}` };
    } catch {
      /* 다음 폴백으로 이동 */
    }
  }

  // 3순위: Gemini 3.5 Flash-Lite (클라우드 배포 환경 고속 검증)
  const geminiKey = serverEnv("GEMINI_API_KEY");
  if (geminiKey) {
    try {
      const model = serverEnv("GEMINI_VERIFY_MODEL")?.trim() || "gemini-3.5-flash-lite";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: VERIFIER_SYSTEM_PROMPT }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.0,
              thinkingConfig: { thinkingLevel: "low" },
              maxOutputTokens: 450,
              responseMimeType: "application/json",
            },
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS),
        },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const content = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
        if (content) return { raw: content, provider: `gemini:${model}` };
      }
    } catch {
      /* 다음 폴백으로 이동 */
    }
  }

  // 4순위: Groq
  const groqKey = serverEnv("GROQ_API_KEY");
  if (groqKey) {
    try {
      const model = resolveGroqModel();
      const content = await callOpenAiCompatible({
        url: "https://api.groq.com/openai/v1/chat/completions",
        apiKey: groqKey,
        model,
        prompt,
        timeoutMs: CLOUD_TIMEOUT_MS,
      });
      if (content) return { raw: content, provider: `groq:${model}` };
    } catch {
      /* 검증 실패 시 null */
    }
  }

  return null;
}

/**
 * AI 브리핑 초안과 원천 데이터를 이종 모델로 교차검증한다.
 * 어떤 오류가 발생해도 예외를 던지지 않고 null을 반환한다.
 */
export async function crossVerifyBriefing(
  input: CrossVerifyInput,
  options?: {
    caller?: (prompt: string) => Promise<{ raw: string; provider: string } | null>;
  },
): Promise<CrossVerifyResult | null> {
  try {
    const prompt = buildCrossVerifyPrompt(input);
    const caller = options?.caller ?? callDefaultVerifierChain;
    const response = await caller(prompt);
    if (!response?.raw) return null;
    return parseCrossVerifyJson(response.raw, response.provider);
  } catch {
    return null;
  }
}
