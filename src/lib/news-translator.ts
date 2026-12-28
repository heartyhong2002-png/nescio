import type { NewsItem } from "./types";

async function loadEnvHelpers(): Promise<typeof import("./server-env")> {
  try {
    return await import("./server-env");
  } catch {
    const tsSpec = "./server-env" + ".ts";
    return (await import(/* webpackIgnore: true */ tsSpec)) as typeof import("./server-env");
  }
}

/**
 * 해외/현지어 뉴스 제목 배치 번역기
 * (DeepL 번역 특화 API -> Groq GPT-OSS 120B -> Gemini 3.5 Flash-Lite/Flash -> Ollama TranslateGemma/Qwen2.5).
 *
 * - DEEPL_API_KEY가 설정된 환경에서는 영문·일문·중문·유럽어(de/fr/nl) 배치를 DeepL API로 1순위 번역한다.
 *   (태국어·베트남어 등 DeepL 미지원/제한 스크립트는 자동으로 다국어 LLM 체인으로 우회)
 * - OLLAMA_BASE_URL이 설정된 환경(로컬 개발 또는 터널링)에서는 TranslateGemma/Qwen2.5 등 로컬 모델을 사용할 수 있으며,
 *   OLLAMA_TRANSLATE_PRIORITY=primary 설정 시 최우선으로 동작한다.
 * - 금융/증시 현지 용어를 자연스러운 한국 증시 표현으로 의역하고 통화 오역을 차단한다.
 * - 번역 결과는 제목 기준으로 6시간 인메모리 캐시하여 중복 호출을 막고,
 *   전체 실패 시에도 원문 그대로 반환하는 무중단 폴백을 보장한다.
 */

const OLLAMA_TIMEOUT_MS = 10_000;
const TRANSLATE_TIMEOUT_MS = 7_500;
const DEFAULT_OLLAMA_TRANSLATE_MODEL = "qwen2.5:7b";
const CACHE_TTL_MS = 6 * 60 * 60_000;
const MAX_CACHE_ENTRIES = 500;
const DEFAULT_MAX_TRANSLATE = 20;
const TRANSLATE_CHUNK_SIZE = 8;

type CacheEntry = { value: string; expiresAt: number };
const translationCache = new Map<string, CacheEntry>();

function pruneCacheIfNeeded() {
  if (translationCache.size <= MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [key, entry] of translationCache.entries()) {
    if (entry.expiresAt <= now) translationCache.delete(key);
  }
  while (translationCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey === undefined) break;
    translationCache.delete(oldestKey);
  }
}

export function needsKoreanTranslation(item: Pick<NewsItem, "title" | "language" | "translatedTitle">): boolean {
  if (!item.title || !item.title.trim()) return false;
  if (item.translatedTitle && item.translatedTitle.trim()) return false;
  if (item.language === "ko") return false;
  if (item.language && item.language !== "ko") return true;
  // language 미표기 시 한글이 전혀 없고 영문·일문·중문·태국어(\u0E00-\u0E7F)·베트남어 성조(\u00C0-\u024F\u1E00-\u1EFF) 등 외국어 문자가 있으면 번역 대상
  return (
    !/[가-힣]/.test(item.title) &&
    /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF\u0E00-\u0E7F\u3040-\u30ff\u4e00-\u9fff]/.test(item.title)
  );
}

export function isSaneKoreanTranslation(translated: string, original: string): boolean {
  const ko = translated.trim();
  const orig = original.trim();
  if (!ko || ko === orig) return false;
  if (!/[가-힣]/.test(ko)) return false;
  // 깨진 특수문자 / CJK 호환 단위 기호(℉, ㎝ 등) / replacement char 차단
  if (/[\u2100-\u214F\u3300-\u33FF\uFFFD]/.test(ko)) return false;

  const hasKrwAmount = /(?:\d|억|조|만|천|백)\s*원/.test(ko);
  // 일본 엔화(億円/兆円)가 한국 '원'으로 오역되고 '엔' 표기가 빠진 경우 차단
  if (/[億兆万]円/.test(orig) && /[억조만]\s*원/.test(ko) && !ko.includes("엔")) {
    return false;
  }
  // 베트남 동(VND/đồng) 오역 차단
  if ((/\b(?:VND|tỷ\s*đồng|triệu\s*đồng|nghìn\s*đồng|đồng)\b/i.test(orig) || /₫/.test(orig)) && hasKrwAmount && !/(?:동|VND)/i.test(ko)) {
    return false;
  }
  // 인도네시아 루피아(IDR/Rp/rupiah) 오역 차단
  if (/\b(?:IDR|rupiah|triliun\s*rupiah|miliar\s*rupiah)\b|\bRp\.?\s*\d/i.test(orig) && hasKrwAmount && !/(?:루피아|IDR)/i.test(ko)) {
    return false;
  }
  // 태국 바트(THB/บาท/ลบ.) 오역 차단
  if (/บาท|\bTHB\b|\d[\d,.]*\s*ลบ\.?/i.test(orig) && hasKrwAmount && !/(?:바트|THB)/i.test(ko)) {
    return false;
  }
  // 싱가포르달러(SGD/S$)·말레이시아 링깃(MYR/RM) 오역 차단
  if ((/\bSGD\b|S\$\s*\d/i.test(orig)) && hasKrwAmount && !/(?:싱가포르\s*달러|싱달러|SGD)/i.test(ko)) {
    return false;
  }
  if ((/\bMYR\b|\bRM\s*\d/i.test(orig)) && hasKrwAmount && !/(?:링깃|MYR)/i.test(ko)) {
    return false;
  }
  // 유럽 통화(EUR 유로, GBP/GBp/GBX 파운드/펜스, CHF 스위스프랑) 오역 차단
  if ((/\bEUR\b|€|\beuro/i.test(orig)) && hasKrwAmount && !/(?:유로|EUR)/i.test(ko)) {
    return false;
  }
  if ((/\b(?:GBP|GBp|GBX)\b|£|\bpounds?\b|\bpence\b/i.test(orig)) && hasKrwAmount && !/(?:파운드|펜스|GBP)/i.test(ko)) {
    return false;
  }
  if ((/\bCHF\b|\bFr\.?\s*\d|\bswiss\s*franc/i.test(orig)) && hasKrwAmount && !/(?:프랑|CHF)/i.test(ko)) {
    return false;
  }
  return true;
}

export function parseTranslationBatch(raw: string, expectedCount: number): string[] | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { translations?: unknown }).translations)
        ? (parsed as { translations: unknown[] }).translations
        : null;
    if (!arr || arr.length !== expectedCount) return null;
    return arr.map((entry) => (typeof entry === "string" ? entry.trim() : ""));
  } catch {
    return null;
  }
}

const SYSTEM_PROMPT =
  "너는 아시아(일본·중국·대만·홍콩·싱가포르·베트남·인도네시아·태국·말레이시아), 유럽(영국·독일·프랑스·네덜란드·스위스) 및 글로벌 증시 뉴스 전문 번역가다. " +
  "입력으로 주어지는 외국어 뉴스 제목 배열을 자연스러운 한국어 증시 헤드라인으로 번역하라. " +
  "현지 증시 용어를 한국 투자자가 바로 이해할 수 있게 의역하라: " +
  "(중·대만) 重訊→공시, 外資提款→외국인 순매도, 下方修正→실적 하향, 破發→공모가 하회, 目標價→목표주가; " +
  "(독일) Umsatz→매출, Gewinn→순이익/이익, Dividende→배당, Kursziel→목표주가, Quartalszahlen→분기 실적; " +
  "(프랑스) chiffre d'affaires→매출, bénéfice→순이익/이익, dividende→배당, objectif de cours→목표주가; " +
  "(네덜란드) omzet→매출, winst→순이익/이익, dividend→배당, koersdoel→목표주가; " +
  "(베트남) cổ phiếu→주식/주가, lợi nhuận→순이익/이익, doanh thu→매출, cổ tức→배당, khối ngoại→외국인 수급, tăng trần→상한가; " +
  "(인도네시아) saham→주식/주가, laba bersih→순이익, pendapatan→매출, dividen→배당; " +
  "(태국) หุ้น→주식/주가, กำไร→이익/순이익, รายได้→매출, ปันผล→배당, ลบ.→백만 바트. " +
  "통화 단위(億円→억 엔, 兆円→조 엔, 元/人民币→위안, TWD/新台幣→대만달러, HKD→홍콩달러, VND/tỷ đồng→동/억 동(VND), IDR/Rp/rupiah→루피아(IDR), THB/บาท→바트(THB), SGD/S$→싱가포르달러(SGD), MYR/RM→링깃(MYR), EUR/€→유로(EUR), GBP/£→파운드(GBP), GBp/pence→펜스(또는 파운드), CHF→스위스프랑(CHF))를 절대 '원'으로 바꾸지 말고 현지 통화 그대로 표기하라. " +
  '반드시 {"translations": ["번역1", "번역2", ...]} JSON 형식으로만 응답하고, 배열 길이는 입력과 정확히 일치시켜라.';

async function callOllamaTranslate(titles: string[]): Promise<string> {
  const { serverEnv } = await loadEnvHelpers();
  const baseUrl = serverEnv("OLLAMA_BASE_URL")?.trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("OLLAMA_BASE_URL 미설정");
  const model = serverEnv("OLLAMA_TRANSLATE_MODEL")?.trim() || DEFAULT_OLLAMA_TRANSLATE_MODEL;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OLLAMA_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        options: { temperature: 0.1 },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify({ titles }) },
        ],
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Ollama 번역 오류 (${response.status})`);
    const payload = (await response.json()) as {
      message?: { content?: string };
    };
    const content = payload.message?.content;
    if (!content) throw new Error("Ollama 번역 응답 비어 있음");
    return content;
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqTranslate(titles: string[]): Promise<string> {
  const { resolveGroqModel, serverEnv } = await loadEnvHelpers();
  const apiKey = serverEnv("GROQ_API_KEY");
  if (!apiKey) throw new Error("GROQ_API_KEY 미설정");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: resolveGroqModel(),
        temperature: 0.1,
        max_tokens: 2000,
        reasoning_effort: "low",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify({ titles }) },
        ],
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Groq 번역 오류 (${response.status})`);
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("Groq 번역 응답 비어 있음");
    return content;
  } finally {
    clearTimeout(timer);
  }
}

export function resolveDeepLEndpoint(apiKey: string, overrideUrl?: string): string {
  const trimmedOverride = overrideUrl?.trim();
  if (trimmedOverride) return trimmedOverride;
  return apiKey.trim().endsWith(":fx")
    ? "https://api-free.deepl.com/v2/translate"
    : "https://api.deepl.com/v2/translate";
}

/**
 * 태국어(\u0E00-\u0E7F)나 베트남어 고유 성조 모음(\u1EA0-\u1EF9) 등
 * DeepL이 공식 미지원하거나 품질이 불안정한 스크립트가 포함됐는지 판별한다.
 */
export function hasDeepLUnsupportedScript(titles: string[]): boolean {
  return titles.some((title) => /[\u0E00-\u0E7F\u1EA0-\u1EF9]/.test(title));
}

async function callLocalQwenTranslate(titles: string[]): Promise<string> {
  const { serverEnv } = await loadEnvHelpers();
  const baseUrl = (serverEnv("QWEN_BASE_URL") || serverEnv("LLAMA_BASE_URL"))?.trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("QWEN_BASE_URL 미설정");
  const model = serverEnv("QWEN_MODEL")?.trim() || "qwen2.5-7b-instruct";
  const apiKey = (serverEnv("QWEN_API_KEY") || serverEnv("LLAMA_API_KEY"))?.trim();

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OLLAMA_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 1200,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify({ titles }) },
        ],
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`로컬 Qwen 번역 오류 (${response.status})`);
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("로컬 Qwen 번역 응답 비어 있음");
    return content;
  } finally {
    clearTimeout(timer);
  }
}

async function callDeepLTranslate(titles: string[]): Promise<string> {
  const { serverEnv } = await loadEnvHelpers();
  const apiKey = serverEnv("DEEPL_API_KEY")?.trim();
  if (!apiKey) throw new Error("DEEPL_API_KEY 미설정");
  if (hasDeepLUnsupportedScript(titles)) {
    throw new Error("DeepL 미지원 언어 스크립트 포함 -> 다국어 LLM 폴백");
  }

  const endpoint = resolveDeepLEndpoint(apiKey, serverEnv("DEEPL_API_URL"));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `DeepL-Auth-Key ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: titles,
        target_lang: "KO",
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`DeepL 번역 오류 (${response.status})`);
    const payload = (await response.json()) as {
      translations?: Array<{ text?: string }>;
    };
    const translated = (payload.translations ?? []).map((item) => (item.text ?? "").trim());
    if (translated.length !== titles.length) {
      throw new Error("DeepL 번역 배열 길이 불일치");
    }
    return JSON.stringify({ translations: translated });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiTranslate(titles: string[]): Promise<string> {
  const { resolveGeminiModel, serverEnv } = await loadEnvHelpers();
  const apiKey = serverEnv("GEMINI_API_KEY");
  if (!apiKey) throw new Error("GEMINI_API_KEY 미설정");

  const primaryModel = serverEnv("GEMINI_TRANSLATE_MODEL")?.trim() || "gemini-3.5-flash-lite";
  const fallbackModel = resolveGeminiModel();
  const candidates = primaryModel === fallbackModel ? [primaryModel] : [primaryModel, fallbackModel];

  let lastError: unknown = null;
  for (const model of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ role: "user", parts: [{ text: JSON.stringify({ titles }) }] }],
            generationConfig: {
              temperature: 0.1,
              thinkingConfig: { thinkingLevel: "low" },
              maxOutputTokens: 2000,
              responseMimeType: "application/json",
            },
          }),
          cache: "no-store",
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        lastError = new Error(`Gemini 번역 오류 (${model}: ${response.status})`);
        continue;
      }
      const payload = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const content = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
      if (content) return content;
      lastError = new Error(`Gemini 번역 응답 비어 있음 (${model})`);
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Gemini 번역 실패");
}

async function translateChunkWithProviders(
  chunkTitles: string[],
  customTranslator?: (titles: string[]) => Promise<string[] | null>,
): Promise<string[] | null> {
  if (customTranslator) {
    try {
      return await customTranslator(chunkTitles);
    } catch {
      return null;
    }
  }

  const { serverEnv } = await loadEnvHelpers();
  const localQwenProvider = {
    hasKey: !!(serverEnv("QWEN_BASE_URL") || serverEnv("LLAMA_BASE_URL"))?.trim(),
    call: () => callLocalQwenTranslate(chunkTitles),
  };
  const ollamaProvider = {
    hasKey: !!serverEnv("OLLAMA_BASE_URL"),
    call: () => callOllamaTranslate(chunkTitles),
  };
  const cloudProviders = [
    { hasKey: !!serverEnv("DEEPL_API_KEY")?.trim(), call: () => callDeepLTranslate(chunkTitles) },
    { hasKey: !!serverEnv("GEMINI_API_KEY"), call: () => callGeminiTranslate(chunkTitles) },
    { hasKey: !!serverEnv("GROQ_API_KEY"), call: () => callGroqTranslate(chunkTitles) },
  ];
  // 로컬 Qwen(llama.cpp) 설정 시 1순위로 사용하고, 미설정/실패 시 DeepL -> Gemini -> Groq -> Ollama 순으로 폴백한다.
  const preferOllama = serverEnv("OLLAMA_TRANSLATE_PRIORITY")?.toLowerCase() === "primary";
  const providers = preferOllama
    ? [ollamaProvider, localQwenProvider, ...cloudProviders]
    : [localQwenProvider, ...cloudProviders, ollamaProvider];

  for (const provider of providers) {
    if (!provider.hasKey) continue;
    try {
      const raw = await provider.call();
      const parsed = parseTranslationBatch(raw, chunkTitles.length);
      if (parsed) {
        const validCount = parsed.filter((ko, idx) => isSaneKoreanTranslation(ko, chunkTitles[idx])).length;
        if (validCount >= 1) {
          return parsed;
        }
        console.warn("[news-translator] 번역 품질 검증 탈락(유효 번역 0건), 다음 제공자로 폴백");
      }
    } catch (error) {
      console.warn(
        "[news-translator] 배치 번역 실패, 폴백 시도:",
        error instanceof Error ? error.message : error,
      );
    }
  }
  return null;
}

export async function translateOverseasNewsTitles(
  items: NewsItem[],
  options?: {
    maxItems?: number;
    translator?: (titles: string[]) => Promise<string[] | null>;
  },
): Promise<NewsItem[]> {
  if (items.length === 0) return items;

  const maxItems = options?.maxItems ?? DEFAULT_MAX_TRANSLATE;
  const now = Date.now();
  const pendingTitles: string[] = [];
  const pendingSet = new Set<string>();

  for (const item of items) {
    if (pendingTitles.length >= maxItems) break;
    if (!needsKoreanTranslation(item)) continue;
    const hit = translationCache.get(item.title);
    if (hit && hit.expiresAt > now) continue;
    if (!pendingSet.has(item.title)) {
      pendingSet.add(item.title);
      pendingTitles.push(item.title);
    }
  }

  if (pendingTitles.length > 0) {
    const chunks: string[][] = [];
    for (let i = 0; i < pendingTitles.length; i += TRANSLATE_CHUNK_SIZE) {
      chunks.push(pendingTitles.slice(i, i + TRANSLATE_CHUNK_SIZE));
    }

    const chunkResults = await Promise.allSettled(
      chunks.map((chunk) => translateChunkWithProviders(chunk, options?.translator)),
    );

    const expiresAt = Date.now() + CACHE_TTL_MS;
    chunkResults.forEach((result, chunkIdx) => {
      if (result.status !== "fulfilled" || !result.value) return;
      const chunk = chunks[chunkIdx];
      const translatedChunk = result.value;
      if (translatedChunk.length !== chunk.length) return;
      chunk.forEach((orig, idx) => {
        const ko = translatedChunk[idx];
        if (ko && (options?.translator ? ko !== orig : isSaneKoreanTranslation(ko, orig))) {
          translationCache.set(orig, { value: ko, expiresAt });
        }
      });
    });
    pruneCacheIfNeeded();
  }

  return items.map((item) => {
    if (!needsKoreanTranslation(item)) return item;
    const hit = translationCache.get(item.title);
    if (hit && hit.expiresAt > Date.now()) {
      return { ...item, translatedTitle: hit.value };
    }
    return item;
  });
}
