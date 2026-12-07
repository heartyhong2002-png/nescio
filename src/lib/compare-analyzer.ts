import type { Currency, Market, Stock } from "./types";

export interface CompareStockInput {
  name: string;
  ticker: string;
  market?: Market;
  currency?: Currency;
  currentPrice?: number | null;
  per?: number | null;
  pbr?: number | null;
  dividendYield?: number | null;
  targetUpsidePercent?: number | null;
  sector?: string | null;
}

export interface CompareStockHighlight {
  ticker: string;
  name: string;
  strength: string;
  caution: string;
}

export interface StockComparisonResult {
  headline: string;
  summary: string;
  highlights: CompareStockHighlight[];
  generatedAt: string;
  source: "ai" | "rule";
}

export type WatchlistRegionCode = "KR" | "US" | "JP" | "CN" | "TW" | "SEA";

export interface WatchlistBalanceResult {
  totalCount: number;
  countryBreakdown: Array<{ region: WatchlistRegionCode; label: string; count: number; percent: number }>;
  sectorBreakdown: Array<{ sector: string; count: number; percent: number }>;
  isConcentrated: boolean;
  concentrationAlert: string | null;
  advice: string[];
  generatedAt: string;
  source: "ai" | "rule";
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30분 캐시
const LLM_TIMEOUT_MS = 8_000;
const DISCLAIMER = "이 비교·진단 내용은 공개 지표 기반의 참고 해설이며, 특정 종목의 매수·매도 권유가 아닙니다.";

const compareCache = new Map<string, { value: StockComparisonResult; expiresAt: number }>();
const balanceCache = new Map<string, { value: WatchlistBalanceResult; expiresAt: number }>();

const REGION_LABELS: Record<WatchlistRegionCode, string> = {
  KR: "한국",
  US: "미국",
  JP: "일본",
  CN: "중국·홍콩",
  TW: "대만",
  SEA: "동남아",
};

const CURRENCY_UNIT: Record<Currency, string> = {
  KRW: "원",
  USD: "USD",
  JPY: "엔",
  CNY: "위안",
  HKD: "HKD",
  TWD: "TWD",
  SGD: "SGD",
  VND: "VND",
  IDR: "IDR",
  THB: "THB",
  MYR: "MYR",
  EUR: "EUR",
  GBP: "GBP",
  CHF: "CHF",
};

function formatCompactPrice(price: number | null | undefined, currency?: Currency): string {
  if (price === null || price === undefined || !Number.isFinite(price)) return "—";
  const c = currency ?? "KRW";
  const unit = CURRENCY_UNIT[c] ?? c;
  const formatted = c === "KRW" ? Math.round(price).toLocaleString("ko-KR") : price.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
  return c === "KRW" || c === "JPY" || c === "CNY" ? `${formatted}${unit}` : `${formatted} ${unit}`;
}

export function classifyStockRegion(stock: Pick<Stock, "ticker" | "market">): WatchlistRegionCode {
  const upper = stock.ticker.trim().toUpperCase();
  const market = stock.market;
  if (market === "TSE" || upper.endsWith(".T")) return "JP";
  if (market === "SSE" || market === "SZSE" || market === "HKEX" || upper.endsWith(".SS") || upper.endsWith(".SZ") || upper.endsWith(".HK")) {
    return "CN";
  }
  if (market === "TWSE" || upper.endsWith(".TW") || upper.endsWith(".TWO")) return "TW";
  if (
    market === "SGX" ||
    market === "HOSE" ||
    market === "IDX" ||
    market === "SET" ||
    market === "BURSA" ||
    upper.endsWith(".SI") ||
    upper.endsWith(".VN") ||
    upper.endsWith(".JK") ||
    upper.endsWith(".BK") ||
    upper.endsWith(".KL")
  ) {
    return "SEA";
  }
  if (market === "NASDAQ" || market === "NYSE" || market === "AMEX" || /^[A-Z]{1,5}(\.[A-Z])?$/.test(upper)) {
    return "US";
  }
  return "KR";
}

export function inferStockSector(stock: { ticker: string; name: string; sector?: string | null }): string {
  if (stock.sector && stock.sector.trim()) return stock.sector.trim();
  const text = `${stock.ticker} ${stock.name}`.toLowerCase();
  if (/spy|qqq|etf|지수|s&p|나스닥/.test(text)) return "ETF·지수";
  if (/nvda|nvidia|엔비디아|tsmc|2330|005930|삼성전자|000660|하이닉스|avgo|broadcom|amd|intc|mu|8035|6857|2454|반도체/.test(text)) {
    return "반도체·AI";
  }
  if (/aapl|apple|애플|msft|microsoft|마이크로소프트|meta|메타|googl|구글|amzn|아마존|pltr|0700|텐센트|9988|알리바바|035420|네이버|035720|카카오|소프트웨어|플랫폼/.test(text)) {
    return "빅테크·플랫폼";
  }
  if (/tsla|테슬라|byd|비야디|catl|300750|373220|lg에너지|006400|005380|현대차|000270|기아|7203|도요타|자동차|배터리/.test(text)) {
    return "전기차·모빌리티";
  }
  if (/jpm|brk|버크셔|d05|dbs|8306|mufg|bbca|1155|maybank|vcb|은행|금융|보험|증권|카드|visa|\bv\b/.test(text)) {
    return "금융·은행";
  }
  if (/lly|릴리|207940|바이오|제약|헬스|의료|mindray/.test(text)) return "바이오·헬스케어";
  if (/cost|코스트코|wmt|월마트|600519|모태|마오타이|9983|유니클로|cpall|소비|유통|식품/.test(text)) return "소비재·유통";
  if (/ptt|에너지|전력|광업|정유/.test(text)) return "에너지·인프라";
  return "기타 산업";
}

export function computeWatchlistDistribution(
  stocks: Array<{ ticker: string; name: string; market?: Market; sector?: string | null }>,
): Pick<WatchlistBalanceResult, "totalCount" | "countryBreakdown" | "sectorBreakdown" | "isConcentrated" | "concentrationAlert"> {
  const totalCount = stocks.length;
  if (totalCount === 0) {
    return {
      totalCount: 0,
      countryBreakdown: [],
      sectorBreakdown: [],
      isConcentrated: false,
      concentrationAlert: null,
    };
  }

  const countryCounts = new Map<WatchlistRegionCode, number>();
  const sectorCounts = new Map<string, number>();

  for (const s of stocks) {
    const region = classifyStockRegion({ ticker: s.ticker, market: s.market ?? "KOSPI" });
    countryCounts.set(region, (countryCounts.get(region) ?? 0) + 1);
    const sector = inferStockSector(s);
    sectorCounts.set(sector, (sectorCounts.get(sector) ?? 0) + 1);
  }

  const countryBreakdown = [...countryCounts.entries()]
    .map(([region, count]) => ({
      region,
      label: REGION_LABELS[region],
      count,
      percent: Math.round((count / totalCount) * 100),
    }))
    .sort((a, b) => b.count - a.count);

  const sectorBreakdown = [...sectorCounts.entries()]
    .map(([sector, count]) => ({
      sector,
      count,
      percent: Math.round((count / totalCount) * 100),
    }))
    .sort((a, b) => b.count - a.count);

  const topCountry = countryBreakdown[0];
  const topSector = sectorBreakdown[0];
  const countryConcentrated = totalCount >= 2 && topCountry.percent >= 60;
  const sectorConcentrated = totalCount >= 2 && topSector.percent >= 60;
  const isConcentrated = countryConcentrated || sectorConcentrated;

  let concentrationAlert: string | null = null;
  if (countryConcentrated && sectorConcentrated) {
    concentrationAlert = `현재 관심종목의 ${topCountry.percent}%가 ${topCountry.label} 시장, ${topSector.percent}%가 ${topSector.sector} 분야에 집중되어 있어요.`;
  } else if (countryConcentrated) {
    concentrationAlert = `현재 관심종목의 ${topCountry.percent}%가 ${topCountry.label} 시장에 집중되어 있어요.`;
  } else if (sectorConcentrated) {
    concentrationAlert = `현재 관심종목의 ${topSector.percent}%가 ${topSector.sector} 섹터에 집중되어 있어요.`;
  }

  return {
    totalCount,
    countryBreakdown,
    sectorBreakdown,
    isConcentrated,
    concentrationAlert,
  };
}

export function buildRuleBasedComparison(stocks: CompareStockInput[]): StockComparisonResult {
  const names = stocks.map((s) => s.name).join(" vs ");
  const withPer = stocks.filter((s) => typeof s.per === "number" && s.per > 0);
  const withDiv = stocks.filter((s) => typeof s.dividendYield === "number" && s.dividendYield > 0);
  const lowestPer = withPer.sort((a, b) => (a.per ?? 999) - (b.per ?? 999))[0];
  const highestDiv = withDiv.sort((a, b) => (b.dividendYield ?? 0) - (a.dividendYield ?? 0))[0];

  const headline =
    lowestPer && highestDiv && lowestPer.ticker !== highestDiv.ticker
      ? `밸류에이션 부담이 낮은 ${lowestPer.name} vs 배당 매력이 돋보이는 ${highestDiv.name}`
      : `${names} 핵심 지표 맞대결 요약`;

  const lines: string[] = [];
  if (lowestPer?.per) {
    lines.push(`비교 종목 중 ${lowestPer.name}의 PER이 ${lowestPer.per.toFixed(1)}배로 이익 대비 가격 부담이 가장 낮은 편이에요.`);
  }
  if (highestDiv?.dividendYield) {
    lines.push(`배당수익률 측면에서는 ${highestDiv.name}(${highestDiv.dividendYield.toFixed(2)}%)이 현금 흐름 매력이 상대적으로 높아요.`);
  }
  if (lines.length < 2) {
    lines.push(`${names}의 현재가와 밸류에이션·목표가 괴리율을 함께 비교해 각 기업의 성격 차이를 확인해 보세요.`);
  }
  lines.push(DISCLAIMER);

  const highlights: CompareStockHighlight[] = stocks.map((s) => {
    const strengthParts: string[] = [];
    const cautionParts: string[] = [];

    if (typeof s.dividendYield === "number" && s.dividendYield >= 2.5) {
      strengthParts.push(`배당수익률 ${s.dividendYield.toFixed(2)}%`);
    }
    if (typeof s.targetUpsidePercent === "number" && s.targetUpsidePercent > 10) {
      strengthParts.push(`목표가 괴리율 +${s.targetUpsidePercent.toFixed(1)}%`);
    }
    if (typeof s.per === "number" && s.per > 0 && s.per <= 15) {
      strengthParts.push(`PER ${s.per.toFixed(1)}배로 밸류에이션 부담 낮음`);
    }
    if (typeof s.per === "number" && s.per >= 35) {
      cautionParts.push(`PER ${s.per.toFixed(1)}배로 높은 성장 기대가 선반영됨`);
    }
    if (typeof s.targetUpsidePercent === "number" && s.targetUpsidePercent < 0) {
      cautionParts.push(`현재가가 평균 목표가 대비 ${Math.abs(s.targetUpsidePercent).toFixed(1)}% 상회`);
    }

    return {
      ticker: s.ticker,
      name: s.name,
      strength: strengthParts.join(" · ") || `현재가 ${formatCompactPrice(s.currentPrice, s.currency)} 기준 핵심 지표 확인 가능`,
      caution: cautionParts.join(" · ") || "업황 변동성과 환율·실적 발표 일정을 함께 점검하세요",
    };
  });

  return {
    headline,
    summary: lines.join(" "),
    highlights,
    generatedAt: new Date().toISOString(),
    source: "rule",
  };
}

export function buildRuleBasedWatchlistBalance(
  stocks: Array<{ ticker: string; name: string; market?: Market; sector?: string | null }>,
): WatchlistBalanceResult {
  const dist = computeWatchlistDistribution(stocks);
  const advice: string[] = [];

  if (dist.totalCount === 0) {
    advice.push("아직 등록된 관심종목이 없어요. 한국·미국·아시아 대표주를 2~3개 담아 흐름을 비교해 보세요.");
  } else if (dist.isConcentrated) {
    advice.push("특정 국가나 업종에 비중이 높으면 금리·환율·정책 이벤트 한 번에 전체 관심종목이 같이 흔들릴 수 있어요.");
    advice.push("서로 다른 통화권(예: 한국·미국·일본)이나 배당·방어 성격의 업종을 참고용으로 함께 관찰하면 시장 균형을 보기 쉬워요.");
  } else {
    advice.push("관심종목이 여러 국가와 업종으로 비교적 고르게 분산되어 있어요.");
    advice.push("각 시장의 환율 흐름과 실적 시즌 일정을 함께 챙겨 보시면 전체 포트폴리오 흐름을 파악하는 데 도움이 돼요.");
  }

  return {
    ...dist,
    advice,
    generatedAt: new Date().toISOString(),
    source: "rule",
  };
}

async function callCompareLlm(system: string, prompt: string): Promise<string | null> {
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
          max_tokens: 900,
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
      console.warn("[compare-analyzer] Groq 실패 → Gemini 폴백:", err instanceof Error ? err.message : err);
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
            maxOutputTokens: 900,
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
      console.warn("[compare-analyzer] Gemini 실패 → 룰베이스 폴백:", err instanceof Error ? err.message : err);
    }
  }

  return null;
}

const COMPARE_SYSTEM = `너는 주식 초보자에게 2~3개 종목의 재무·밸류에이션 차이를 알기 쉽게 비교해 주는 리서치 해설가다.
규칙:
- 주어진 수치만 근거로 비교하고 없는 숫자를 지어내지 마라.
- "사라/팔라/더 좋다" 같은 직접적 매수·매도 권유는 절대 금지한다.
- 현지 통화 단위를 원화로 임의 환산하지 마라.
- 반드시 아래 JSON 스키마로만 출력한다:
{
  "headline": string,
  "summary": string,
  "highlights": [{ "ticker": string, "name": string, "strength": string, "caution": string }]
}`;

export async function analyzeStockComparison(stocks: CompareStockInput[]): Promise<StockComparisonResult> {
  const safeStocks = stocks.slice(0, 3);
  const fallback = buildRuleBasedComparison(safeStocks);
  if (safeStocks.length < 2) return fallback;

  const cacheKey = safeStocks
    .map((s) => `${s.ticker}:${Math.round(s.currentPrice ?? 0)}:${Math.round((s.per ?? 0) * 10)}`)
    .sort()
    .join("|");
  const now = Date.now();
  const cached = compareCache.get(cacheKey);
  if (cached && cached.expiresAt > now) return cached.value;

  const prompt = `다음 ${safeStocks.length}개 종목을 초보자 눈높이로 비교해 줘(headline 1줄, summary 3문장 이내, 종목별 strength/caution 각 1줄):\n${JSON.stringify(safeStocks, null, 2)}`;
  const raw = await callCompareLlm(COMPARE_SYSTEM, prompt);

  let result = fallback;
  if (raw) {
    try {
      const parsed = JSON.parse(raw.replace(/```json/g, "").replace(/```/g, "").trim()) as {
        headline?: unknown;
        summary?: unknown;
        highlights?: unknown;
      };
      const headline = typeof parsed.headline === "string" && parsed.headline.trim() ? parsed.headline.trim() : fallback.headline;
      const summaryBody = typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim() : fallback.summary;
      const highlights = Array.isArray(parsed.highlights)
        ? safeStocks.map((s, idx) => {
            const h = (parsed.highlights as Array<Record<string, unknown>>).find(
              (item) => typeof item?.ticker === "string" && item.ticker.toUpperCase() === s.ticker.toUpperCase(),
            ) ?? (parsed.highlights as Array<Record<string, unknown>>)[idx];
            return {
              ticker: s.ticker,
              name: s.name,
              strength: typeof h?.strength === "string" && h.strength.trim() ? h.strength.trim() : fallback.highlights[idx].strength,
              caution: typeof h?.caution === "string" && h.caution.trim() ? h.caution.trim() : fallback.highlights[idx].caution,
            };
          })
        : fallback.highlights;

      result = {
        headline,
        summary: summaryBody.includes("매수·매도 권유가 아닙니다") ? summaryBody : `${summaryBody}\n${DISCLAIMER}`,
        highlights,
        generatedAt: new Date().toISOString(),
        source: "ai",
      };
    } catch {
      result = fallback;
    }
  }

  compareCache.set(cacheKey, { value: result, expiresAt: now + CACHE_TTL_MS });
  return result;
}

const BALANCE_SYSTEM = `너는 주식 초보자의 관심종목 국가·섹터 편중도를 진단해 주는 리서치 도우미다.
규칙:
- 주어진 국가·섹터 비중 수치만 근거로 2줄의 객관적 분산 관찰 조언을 작성하라.
- 특정 종목 매수·매도 권유 문구는 절대 금지한다.
- 반드시 {"advice": ["조언1", "조언2"]} JSON으로만 출력한다.`;

export async function analyzeWatchlistBalance(
  stocks: Array<{ ticker: string; name: string; market?: Market; sector?: string | null }>,
): Promise<WatchlistBalanceResult> {
  const fallback = buildRuleBasedWatchlistBalance(stocks);
  if (stocks.length < 2) return fallback;

  const cacheKey = stocks
    .map((s) => `${s.ticker.toUpperCase()}:${s.market ?? ""}`)
    .sort()
    .join(",");
  const now = Date.now();
  const cached = balanceCache.get(cacheKey);
  if (cached && cached.expiresAt > now) return cached.value;

  const prompt = `관심종목 총 ${fallback.totalCount}개
국가 비중: ${fallback.countryBreakdown.map((c) => `${c.label} ${c.percent}%`).join(", ")}
섹터 비중: ${fallback.sectorBreakdown.map((s) => `${s.sector} ${s.percent}%`).join(", ")}
집중 경고: ${fallback.concentrationAlert ?? "없음"}
위 분포를 바탕으로 초보자를 위한 2줄 분산 관찰 조언을 JSON으로 작성해 줘.`;

  const raw = await callCompareLlm(BALANCE_SYSTEM, prompt);
  let result = fallback;
  if (raw) {
    try {
      const parsed = JSON.parse(raw.replace(/```json/g, "").replace(/```/g, "").trim()) as { advice?: unknown };
      const advice = Array.isArray(parsed.advice)
        ? parsed.advice.filter((line): line is string => typeof line === "string" && line.trim().length > 0).slice(0, 2)
        : [];
      if (advice.length > 0) {
        result = {
          ...fallback,
          advice,
          generatedAt: new Date().toISOString(),
          source: "ai",
        };
      }
    } catch {
      result = fallback;
    }
  }

  balanceCache.set(cacheKey, { value: result, expiresAt: now + CACHE_TTL_MS });
  return result;
}
