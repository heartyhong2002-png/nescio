import type { ExchangeRate, MarketIndex } from "./types";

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
    : "미국 주요 지수 데이터를 집계 중이에요";
  const bullet1 =
    mood === "bullish"
      ? `간밤 미국 증시는 ${usSummary}로 강세 흐름을 보이며 마감했어요.`
      : mood === "bearish"
        ? `간밤 미국 증시는 ${usSummary}로 약세 흐름을 보이며 마감했어요.`
        : `간밤 미국 증시는 ${usSummary}로 혼조세 흐름을 보였어요.`;

  // ② 환율·매크로
  const usd = input.rates.find((r) => r.code === "USD");
  const jpy = input.rates.find((r) => r.code === "JPY");
  const fxParts: string[] = [];
  if (usd) fxParts.push(`원/달러 ${usd.rate.toLocaleString("ko-KR")}원`);
  if (jpy) fxParts.push(`원/엔(${jpy.unit}엔) ${jpy.rate.toLocaleString("ko-KR")}원`);
  const bullet2 = fxParts.length
    ? `주요 환율은 ${fxParts.join(", ")} 수준으로, 외국인 수급과 수출주 흐름을 함께 점검할 구간이에요.`
    : "주요 환율(원/달러·원/엔) 변동과 글로벌 금리 흐름을 개장 전 함께 확인해 보세요.";

  // ③ 오늘 한국/아시아 장 체크포인트
  const domSummary = input.domesticIndices.length
    ? input.domesticIndices.map((idx) => `${idx.name} ${fmtRate(idx.changeRate)}`).join(", ")
    : "";
  const asiaTop = input.asiaIndices.slice(0, 2).map((idx) => `${idx.name} ${fmtRate(idx.changeRate)}`).join(", ");
  const bullet3 = domSummary
    ? `국내 증시(${domSummary})와 아시아 주요 지수(${asiaTop || "집계 중"})가 미국 기술주·환율 흐름에 어떻게 반응하는지가 오늘의 핵심 체크포인트예요.`
    : "오늘 한국·아시아 장에서는 간밤 미국 증시 마감 분위기와 외국인 수급 방향성을 우선 확인해 보세요.";

  // 관심종목 개인화 포인트 (선택)
  let personalizedNote: string | null = null;
  const validWatch = (input.watchlistQuotes ?? []).filter((q) => q.close !== null || q.changeRate !== null);
  if (validWatch.length > 0) {
    const desc = validWatch
      .slice(0, 3)
      .map((q) => `${q.ticker}(${fmtRate(q.changeRate)})`)
      .join(", ");
    personalizedNote = `관심종목 체크: ${desc}의 직전 등락 흐름을 바탕으로 개장 초반 변동성을 점검해 보세요.`;
  }

  return {
    greetingTitle: "오늘 아침 1분 글로벌 브리핑",
    marketMood: mood,
    bulletPoints: [bullet1, bullet2, bullet3],
    ...(personalizedNote ? { personalizedNote } : {}),
    generatedAt: new Date().toISOString(),
    source: "rule",
  };
}

async function callMorningLlm(system: string, prompt: string): Promise<string | null> {
  const { serverEnv, resolveGroqModel, resolveGeminiModel } = await import("./server-env");

  const groqKey = serverEnv("GROQ_API_KEY");
  if (groqKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${groqKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: resolveGroqModel(),
          temperature: 0.3,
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
        if (content) return content;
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
            temperature: 0.3,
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
        if (content) return content;
      }
    } catch (err) {
      console.warn("[morning-briefing] Gemini 실패 → 룰베이스 폴백:", err instanceof Error ? err.message : err);
    }
  }

  return null;
}

const MORNING_SYSTEM = `너는 한국 개인 투자자에게 출근 전 1분 만에 밤사이 글로벌 증시와 환율 핵심을 짚어주는 친절한 모닝 브리핑 아나운서다.
규칙:
- 제공된 지수·환율·관심종목 수치만 근거로 작성하고 없는 숫자를 지어내지 마라.
- 매수·매도 권유나 확정적 예측 문구는 절대 금지한다.
- bulletPoints는 정확히 3개(① 간밤 미국 증시, ② 환율·매크로, ③ 오늘 한국/아시아 장 체크포인트)로 작성한다.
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

/**
 * 밤사이 글로벌 모닝 브리핑을 생성한다 (30분 인메모리 캐시 + Groq → Gemini → 룰베이스 무중단 폴백).
 */
export async function getMorningBriefing(tickers: string[] = []): Promise<MorningBriefing> {
  const normalizedTickers = [...new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))].slice(0, 5).sort();
  const cacheKey = `morning:${normalizedTickers.join(",") || "default"}`;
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

위 데이터로 오늘 아침 1분 글로벌 브리핑 JSON을 작성해 줘.`;

  const raw = await callMorningLlm(MORNING_SYSTEM, prompt);
  let result = fallback;
  if (raw) {
    try {
      const parsed = JSON.parse(raw.replace(/```json/g, "").replace(/```/g, "").trim()) as {
        greetingTitle?: unknown;
        bulletPoints?: unknown;
        personalizedNote?: unknown;
      };
      const bullets = Array.isArray(parsed.bulletPoints)
        ? parsed.bulletPoints.filter((b): b is string => typeof b === "string" && b.trim().length > 0).slice(0, 3)
        : [];
      if (bullets.length === 3) {
        result = {
          greetingTitle:
            typeof parsed.greetingTitle === "string" && parsed.greetingTitle.trim()
              ? parsed.greetingTitle.trim()
              : fallback.greetingTitle,
          marketMood: fallback.marketMood,
          bulletPoints: bullets,
          ...(typeof parsed.personalizedNote === "string" && parsed.personalizedNote.trim()
            ? { personalizedNote: parsed.personalizedNote.trim() }
            : fallback.personalizedNote
              ? { personalizedNote: fallback.personalizedNote }
              : {}),
          generatedAt: new Date().toISOString(),
          source: "ai",
        };
      }
    } catch {
      result = fallback;
    }
  }

  morningCache.set(cacheKey, { value: result, expiresAt: now + CACHE_TTL_MS });
  return result;
}
