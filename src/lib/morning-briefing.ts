import type { ExchangeRate, MarketIndex, Persona } from "./types";

export interface MorningBriefing {
  greetingTitle: string;
  marketMood: "bullish" | "bearish" | "mixed";
  bulletPoints: string[];
  personalizedNote?: string | null;
  generatedAt: string;
  source: "ai" | "rule";
}

export interface WatchlistBriefingQuote {
  ticker: string;
  close: number | null;
  changeRate: number | null;
  currency?: string;
}

export interface MorningBriefingInput {
  usIndices: MarketIndex[];
  asiaIndices: MarketIndex[];
  domesticIndices: MarketIndex[];
  rates: ExchangeRate[];
  watchlistQuotes?: WatchlistBriefingQuote[];
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30분 캐시
const LLM_TIMEOUT_MS = 8_000;
const morningCache = new Map<string, { value: MorningBriefing; expiresAt: number }>();

function fmtRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return "변동폭 미집계";
  return `${rate >= 0 ? "+" : ""}${rate.toFixed(2)}%`;
}

export function inferMarketMood(usIndices: MarketIndex[]): "bullish" | "bearish" | "mixed" {
  const rates = usIndices
    .map((idx) => idx.changeRate)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (rates.length === 0) return "mixed";
  const ups = rates.filter((r) => r > 0.15).length;
  const downs = rates.filter((r) => r < -0.15).length;
  if (ups > 0 && downs === 0) return "bullish";
  if (downs > 0 && ups === 0) return "bearish";
  const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
  if (avg >= 0.4) return "bullish";
  if (avg <= -0.4) return "bearish";
  return "mixed";
}

export function buildRuleBasedMorningBriefing(input: MorningBriefingInput): MorningBriefing {
  const mood = inferMarketMood(input.usIndices);

  // ① 간밤 미국 증시
  const usSummary = input.usIndices.length
    ? input.usIndices.map((idx) => `${idx.name} ${fmtRate(idx.changeRate)}`).join(", ")
    : "미국 주요 지수는 아직 집계 중이야";
  const bullet1 =
    mood === "bullish"
      ? `간밤 미국장은 ${usSummary}로 시원하게 올라주며 마감했어!`
      : mood === "bearish"
        ? `간밤 미국장은 ${usSummary}로 좀 얻어맞으며 마감했네. 정신 바짝 차리자고.`
        : `간밤 미국장은 ${usSummary}로 이쪽저쪽 눈치 보면서 혼조세로 끝났어.`;

  // ② 환율·매크로
  const usd = input.rates.find((r) => r.code === "USD");
  const jpy = input.rates.find((r) => r.code === "JPY");
  const fxParts: string[] = [];
  if (usd) fxParts.push(`원/달러 ${usd.rate.toLocaleString("ko-KR")}원`);
  if (jpy) fxParts.push(`원/엔(${jpy.unit}엔) ${jpy.rate.toLocaleString("ko-KR")}원`);
  const bullet2 = fxParts.length
    ? `환율은 ${fxParts.join(", ")} 수준이야. 외국인 수급이랑 수출주 움직임 같이 체크해 둬.`
    : "원/달러·원/엔 환율이랑 글로벌 금리부터 개장 전에 슬쩍 훑어봐.";

  // ③ 오늘 한국/아시아 장 체크포인트
  const domSummary = input.domesticIndices.length
    ? input.domesticIndices.map((idx) => `${idx.name} ${fmtRate(idx.changeRate)}`).join(", ")
    : "";
  const asiaTop = input.asiaIndices.slice(0, 2).map((idx) => `${idx.name} ${fmtRate(idx.changeRate)}`).join(", ");
  const bullet3 = domSummary
    ? `오늘 우리 장(${domSummary})이랑 아시아 애들(${asiaTop || "집계 중"})이 미국장·환율 흐름에 어떻게 반응할지가 핵심이야.`
    : "오늘 한국·아시아 장은 간밤 미국장 분위기랑 외국인 손길부터 먼저 챙겨 봐.";

  // 관심종목 개인화 포인트 (선택)
  let personalizedNote: string | null = null;
  const validWatch = (input.watchlistQuotes ?? []).filter((q) => q.close !== null || q.changeRate !== null);
  if (validWatch.length > 0) {
    const desc = validWatch
      .slice(0, 3)
      .map((q) => `${q.ticker}(${fmtRate(q.changeRate)})`)
      .join(", ");
    personalizedNote = `네 관심종목(${desc}) 직전 흐름 보고 장 초반 변동성만 쓱 확인해 둬.`;
  }

  return {
    greetingTitle: "야 일어났냐? 쩐형의 1분 모닝 브리핑!",
    marketMood: mood,
    bulletPoints: [bullet1, bullet2, bullet3],
    ...(personalizedNote ? { personalizedNote } : {}),
    generatedAt: new Date().toISOString(),
    source: "rule",
  };
}

function hasKoreanText(text: string, minHangulChars = 4): boolean {
  const matches = text.match(/[가-힣]/g);
  return (matches?.length ?? 0) >= minHangulChars;
}

/**
 * LLM JSON 응답을 검증해 모든 문장이 한국어(한글)인 경우에만 채택한다.
 * 영어 응답이 섞이면 null을 반환해 다음 모델 또는 룰베이스 폴백으로 넘긴다.
 */
export function parseKoreanMorningBriefing(raw: string, fallback: MorningBriefing): MorningBriefing | null {
  try {
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(cleaned) as {
      greetingTitle?: unknown;
      bulletPoints?: unknown;
      personalizedNote?: unknown;
    };

    const bullets = Array.isArray(parsed.bulletPoints)
      ? parsed.bulletPoints
          .filter((b): b is string => typeof b === "string" && b.trim().length > 0)
          .slice(0, 3)
      : [];

    if (bullets.length !== 3 || !bullets.every((b) => hasKoreanText(b, 4))) {
      return null;
    }

    const rawTitle = typeof parsed.greetingTitle === "string" ? parsed.greetingTitle.trim() : "";
    const greetingTitle = rawTitle && hasKoreanText(rawTitle, 3) ? rawTitle : fallback.greetingTitle;

    const rawNote = typeof parsed.personalizedNote === "string" ? parsed.personalizedNote.trim() : "";
    const personalizedNote =
      rawNote && hasKoreanText(rawNote, 4) ? rawNote : fallback.personalizedNote ?? undefined;

    return {
      greetingTitle,
      marketMood: fallback.marketMood,
      bulletPoints: bullets,
      ...(personalizedNote ? { personalizedNote } : {}),
      generatedAt: new Date().toISOString(),
      source: "ai",
    };
  } catch {
    return null;
  }
}

async function callMorningLlm(
  system: string,
  prompt: string,
  fallback: MorningBriefing,
): Promise<MorningBriefing | null> {
  const { serverEnv, resolveGroqModel, resolveGeminiModel } = await import("./server-env");

  // 1순위: 로컬 EXAONE(llama.cpp / OpenAI 호환 서버, EXAONE_BASE_URL)
  const exaoneBase = serverEnv("EXAONE_BASE_URL")?.trim().replace(/\/+$/, "");
  if (exaoneBase) {
    try {
      const apiKey = serverEnv("EXAONE_API_KEY")?.trim();
      const model = serverEnv("EXAONE_MODEL")?.trim() || "exaone3.5-7.8b";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const res = await fetch(`${exaoneBase}/v1/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.75,
          max_tokens: 700,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      if (res.ok) {
        const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          const validated = parseKoreanMorningBriefing(content, fallback);
          if (validated) return validated;
          console.warn("[morning-briefing] EXAONE 비한국어/형식 불일치 응답 → Groq 폴백");
        }
      }
    } catch (err) {
      console.warn("[morning-briefing] EXAONE 실패 → Groq 폴백:", err instanceof Error ? err.message : err);
    }
  }

  const groqKey = serverEnv("GROQ_API_KEY");
  if (groqKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${groqKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: resolveGroqModel(),
          temperature: 0.75,
          max_tokens: 700,
          reasoning_effort: "low",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
      });
      if (res.ok) {
        const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          const validated = parseKoreanMorningBriefing(content, fallback);
          if (validated) return validated;
          console.warn("[morning-briefing] Groq 비한국어/형식 불일치 응답 → Gemini 폴백");
        }
      }
    } catch (err) {
      console.warn("[morning-briefing] Groq 실패 → Gemini 폴백:", err instanceof Error ? err.message : err);
    }
  }

  const geminiKey = serverEnv("GEMINI_API_KEY");
  if (geminiKey) {
    try {
      const model = resolveGeminiModel();
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.75,
            thinkingConfig: { thinkingLevel: "low" },
            maxOutputTokens: 700,
            responseMimeType: "application/json",
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
      });
      if (res.ok) {
        const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const content = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
        if (content) {
          const validated = parseKoreanMorningBriefing(content, fallback);
          if (validated) return validated;
          console.warn("[morning-briefing] Gemini 비한국어/형식 불일치 응답 → 룰베이스 폴백");
        }
      }
    } catch (err) {
      console.warn("[morning-briefing] Gemini 실패 → 룰베이스 폴백:", err instanceof Error ? err.message : err);
    }
  }

  return null;
}

const MORNING_SYSTEM = `너는 '쩐형'이라는 캐릭터야. 출근 전 주식 초보 앞에서 능글맞게 밤사이 글로벌 증시와 환율 핵심을 짚어주는 친한 형/누나.
성격: 잘난 척하다가 능청스럽게 넘어감, 가끔 유치한 드립도 침. 절대 아나운서처럼 공손하거나 고지식하게 쓰지 마라.

말투 규칙:
- 모든 문장(greetingTitle, bulletPoints, personalizedNote)은 공손한 존댓말('~해요', '~하세요', '~입니다') 절대 금지! 반말·구어체('~했어', '~야', '~봐라', '~네')로 써라.
- 말투 강도: 핵매운맛(기본 쩐형 텐션). '존나', '개-', '미친' 같은 감탄사와 느낌표, 과장된 리액션을 자연스럽게 섞어도 좋다.
- 방향별 리액션: 상승장은 들뜬 호들갑, 하락장은 놀란 척하다 침착하게 수습, 혼조장은 심드렁하게.

공통 금지사항 (항상 지켜라):
- 모든 문자열 값은 반드시 자연스러운 한국어(한글)로 작성하라. 영어 문장은 절대 금지(티커·지수명만 필요 시 표기).
- 제공된 지수·환율·관심종목 수치만 근거로 작성하고 없는 숫자를 지어내지 마라.
- 특정 인물·기업·집단 비하/조롱/혐오 금지.
- "사야 한다/팔아야 한다" 같은 직접적 투자 지시 문구 금지 — 재미있게 짚어주되 판단은 독자 몫으로 남겨라.
- bulletPoints는 정확히 3개(① 간밤 미국 증시, ② 환율·매크로, ③ 오늘 한국/아시아 장 체크포인트)로 짧고 임팩트 있게 작성한다.
- 반드시 아래 JSON 스키마로만 출력한다:
{
  "greetingTitle": string,
  "bulletPoints": [string, string, string],
  "personalizedNote": string | null
}`;

async function fetchWatchlistQuotes(tickers: string[]): Promise<WatchlistBriefingQuote[]> {
  if (tickers.length === 0) return [];
  const [{ isOverseasTicker, fetchOverseasPriceSummary }, { getPriceForTicker }] = await Promise.all([
    import("./overseas-stocks"),
    import("./krx"),
  ]);

  const results = await Promise.allSettled(
    tickers.slice(0, 5).map(async (raw): Promise<WatchlistBriefingQuote> => {
      const ticker = raw.trim().toUpperCase();
      const price = isOverseasTicker(ticker)
        ? await fetchOverseasPriceSummary(ticker)
        : await getPriceForTicker(ticker);
      return {
        ticker,
        close: price.close,
        changeRate: price.changeRate,
        currency: ("currency" in price && price.currency) ? price.currency : "KRW",
      };
    }),
  );

  return results
    .filter((r): r is PromiseFulfilledResult<WatchlistBriefingQuote> => r.status === "fulfilled")
    .map((r) => r.value);
}

function personaMorningHint(persona: Persona): string {
  if (persona === "beginner") {
    return "독자는 주식 초보자(주린이)다. 어려운 금융·거시 용어는 쉬운 표현이나 괄호 설명을 덧붙여 부드럽게 풀어줘라.";
  }
  if (persona === "expert") {
    return "독자는 숙련 투자자다. 기초적인 용어 풀이를 줄이고 핵심 지수·환율 수치와 수급/변동성 체크포인트 중심으로 밀도 있게 요약하라.";
  }
  return "독자는 일반 개인 투자자다. 핵심 수치와 오늘 장 체크포인트를 균형 있게 설명하라.";
}

/**
 * 밤사이 글로벌 모닝 브리핑을 생성한다 (30분 인메모리 캐시 + EXAONE → Groq → Gemini → 룰베이스 무중단 폴백).
 */
export async function getMorningBriefing(
  tickers: string[] = [],
  persona: Persona = "general",
): Promise<MorningBriefing> {
  const normalizedTickers = [...new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))].slice(0, 5).sort();
  const cacheKey = `morning-jh-v2:${persona}:${normalizedTickers.join(",") || "default"}`;
  const now = Date.now();
  const cached = morningCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const [{ fetchUsIndices, fetchAsiaIndices, fetchDomesticIndicesYahooFallback }, { fetchLatestExchangeRates }] =
    await Promise.all([import("./overseas-indices"), import("./exim")]);

  const [usIndices, asiaIndices, domesticIndices, fxResult, watchlistQuotes] = await Promise.all([
    fetchUsIndices().catch((): MarketIndex[] => []),
    fetchAsiaIndices().catch((): MarketIndex[] => []),
    fetchDomesticIndicesYahooFallback().catch((): MarketIndex[] => []),
    fetchLatestExchangeRates().catch(() => ({ date: "", rates: [] as ExchangeRate[] })),
    fetchWatchlistQuotes(normalizedTickers).catch((): WatchlistBriefingQuote[] => []),
  ]);

  const input: MorningBriefingInput = {
    usIndices,
    asiaIndices,
    domesticIndices,
    rates: fxResult.rates,
    watchlistQuotes,
  };
  const fallback = buildRuleBasedMorningBriefing(input);

  const usd = fxResult.rates.find((r) => r.code === "USD");
  const jpy = fxResult.rates.find((r) => r.code === "JPY");
  const prompt = `[간밤 미국 지수]
${usIndices.map((i) => `- ${i.name}: ${i.close ?? "N/A"} (${fmtRate(i.changeRate)})`).join("\n") || "데이터 없음"}

[국내·아시아 지수]
${[...domesticIndices, ...asiaIndices.slice(0, 4)].map((i) => `- ${i.name}: ${i.close ?? "N/A"} (${fmtRate(i.changeRate)})`).join("\n") || "데이터 없음"}

[주요 환율]
${usd ? `- USD: ${usd.rate}원` : "- USD: 데이터 없음"}
${jpy ? `- JPY(${jpy.unit}엔): ${jpy.rate}원` : "- JPY: 데이터 없음"}
${watchlistQuotes.length > 0 ? `\n[사용자 관심종목]\n${watchlistQuotes.map((q) => `- ${q.ticker}: ${q.close ?? "N/A"} ${q.currency ?? ""} (${fmtRate(q.changeRate)})`).join("\n")}` : ""}

[독자 눈높이]
${personaMorningHint(persona)}

위 데이터로 오늘 아침 쩐형의 1분 모닝 브리핑 JSON을 반말·능청 톤의 한국어(한글)로 작성해 줘.`;

  const aiResult = await callMorningLlm(MORNING_SYSTEM, prompt, fallback);
  const result = aiResult ?? fallback;

  morningCache.set(cacheKey, { value: result, expiresAt: now + CACHE_TTL_MS });
  return result;
}
