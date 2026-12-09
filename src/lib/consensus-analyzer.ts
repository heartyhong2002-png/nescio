import { serverEnv, resolveGroqModel, resolveGeminiModel } from "./server-env";
import {
  AnalystReport,
  calculateOverseasConsensusScore,
  ConsensusAiReport,
  OverseasConsensusSummary,
} from "./consensus-types";
import { formatPriceWithUnit } from "./format";
import type { NewsItem, Persona } from "./types";

function personaConsensusHint(persona: Persona = "general"): string {
  if (persona === "beginner") {
    return "독자는 주식 초보자(주린이)다. 목표가·투자의견 용어를 쉽게 풀어서 설명하라.";
  }
  if (persona === "expert") {
    return "독자는 숙련 투자자다. 기초 설명을 생략하고 목표가 괴리율·의견 분포·실적 추정치 변화 중심으로 간결하게 요약하라.";
  }
  return "독자는 일반 개인 투자자다. 핵심 수치와 배경을 균형 있게 요약하라.";
}

// 인메모리 캐시 (TTL 2시간)
const ANALYSIS_CACHE = new Map<string, { analysis: ConsensusAiReport; expiresAt: number }>();
const CACHE_TTL_MS = 2 * 60 * 60 * 1000;

const PROMPT_VERSION = "consensus-v1-20260929";

function getCacheKey(ticker: string, reports: AnalystReport[], currentPrice: number): string {
  // ticker, 최신 리포트 nid 목록(보고서 식별자), 100원 단위 반올림 현재가, 모델/프롬프트 버전
  const reportIds = reports.map((r) => r.nid).join(",");
  const roundedPrice = Math.round(currentPrice / 100) * 100;
  return `${ticker}|${reportIds}|${roundedPrice}|${PROMPT_VERSION}`;
}

/**
 * 정량적 수치를 바탕으로 투자의견 평점(1~5점)을 산출한다.
 * (한국 증권사 리포트는 '매수(Buy)' 편향이 강하므로 이를 보정하여 현실적인 점수 부여)
 */
function calculateConsensusScore(reports: AnalystReport[]): number {
  if (reports.length === 0) return 3.0; // 기본 중립
  let total = 0;
  let count = 0;
  for (const r of reports) {
    const op = r.opinion.toUpperCase();
    // 강력 매수
    if (op.includes("STRONG") || op.includes("강력")) total += 5.0;
    // 일반 매수 / Outperform
    else if (op.includes("BUY") || op.includes("매수") || op.includes("OUTPERFORM") || op.includes("시장수익률상회")) total += 4.0;
    // Trading Buy / 단기 매수
    else if (op.includes("TRADING") || op.includes("단기")) total += 3.5;
    // 중립 (한국 시장에서 중립은 사실상 부정적 시그널)
    else if (op.includes("HOLD") || op.includes("중립") || op.includes("MARKET")) total += 2.5;
    // 비중축소 / 매도
    else if (op.includes("SELL") || op.includes("매도") || op.includes("축소") || op.includes("UNDER")) total += 1.0;
    else continue;
    count++;
  }
  if (count === 0) return 3.0; // 해석 불가능한 의견들뿐이면 중립 처리
  return Math.round((total / count) * 10) / 10;
}

/**
 * 리포트 미발행 종목(스몰캡 등)을 위한 룰베이스 폴백 엔진
 */
function generateRuleBasedAnalysis(reports: AnalystReport[], currentPrice: number): ConsensusAiReport {
  const avgTargetPrice = reports.length > 0
    ? Math.round(reports.reduce((acc, r) => acc + (r.targetPrice || currentPrice), 0) / reports.length)
    : currentPrice;
  const score = calculateConsensusScore(reports);
  const upsidePercent = currentPrice > 0 ? Math.round(((avgTargetPrice - currentPrice) / currentPrice) * 1000) / 10 : 0;

  let summary = "";
  let keyDrivers: string[] = [];

  if (reports.length === 0) {
    summary = "최근 발간된 증권사 리포트가 없는 종목입니다. 대형 증권사의 커버리지가 부족한 중소형주일 가능성이 높습니다. 실시간 뉴스나 공시 정보를 함께 참고해 주세요.";
    keyDrivers = ["공식 리포트 미발간", "실적 발표 및 최신 공시 주목"];
  } else {
    summary = `최근 ${reports.length}개 증권사에서 리포트를 발간했으며, 평균 목표가는 ${avgTargetPrice.toLocaleString()}원입니다. `;
    if (upsidePercent > 15) {
      summary += "현재가 대비 상승 여력이 충분하다고 판단하는 의견이 많습니다. ";
    } else if (upsidePercent < 0) {
      summary += "현재 주가가 목표가를 상회하여 단기적 가격 부담이 있을 수 있습니다. ";
    } else {
      summary += "단기적으로는 현재가 부근에서 등락을 거듭할 것으로 예상됩니다. ";
    }
    summary += "세부적인 실적 추정치는 각 증권사 리포트 원문을 참고하세요.";
    keyDrivers = reports.map((r) => `${r.brokerName}: ${r.title}`).slice(0, 3);
  }

  return {
    consensusScore: score,
    averageTargetPrice: avgTargetPrice,
    upsidePercent,
    summary,
    keyDrivers,
  };
}

async function callOpenAiFormat(opts: { url: string; apiKey: string; model: string; system: string; prompt: string }): Promise<string> {
  const res = await fetch(opts.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts.model,
      temperature: 0.2,
      reasoning_effort: "low",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.prompt },
      ],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`LLM Error ${res.status}: ${text}`);
  }
  const json = await res.json();
  return json.choices?.[0]?.message?.content || "";
}

async function callGeminiFormat(opts: { apiKey: string; model: string; system: string; prompt: string }): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${opts.model}:generateContent?key=${opts.apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: opts.system }] },
      contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
      generationConfig: {
        response_mime_type: "application/json",
        temperature: 0.2,
        thinkingConfig: { thinkingLevel: "low" },
      },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini Error ${res.status}: ${text}`);
  }
  const json = await res.json();
  return json.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

const SYSTEM_PROMPT = `너는 여의도 증권가 리서치 센터의 전문가 뷰를 주식 초보자 친구에게 설명해 주는 친절한 분석가다.
입력으로 주어진 증권사 리포트 요약본과 목표주가, 투자의견을 종합하여 초보자가 한눈에 이해할 수 있도록 쉽게 풀어서 3줄로 요약해 주어야 한다. 12M Fwd P/E, CAPEX, 컨센서스 상회 등 어려운 전문 용어는 초보자 눈높이에 맞춰 일상적인 표현으로 변경하라.

주의사항 (투자의견 평점 - consensusScore):
한국 증권사 리포트들은 관행상 대부분 'BUY(매수)'를 외치며 점수 인플레이션이 심하다. 
따라서 무조건 5.0을 주지 말고 다음 기준을 엄격히 적용하라:
- 강력 매수(Strong Buy) 또는 엄청난 모멘텀 확신: 5.0
- 일반적인 매수(Buy) / 긍정적 뷰: 4.0
- 단기 매수(Trading Buy): 3.5
- 중립(Hold): 한국 시장에서 Hold는 사실상 부정적 시그널이므로 2.0 ~ 2.5 부여
- 매도(Sell) / 비중축소: 1.0 ~ 1.5

반드시 아래 JSON 스키마로만 출력해야 한다. (마크다운 백틱 없이 순수 JSON만 반환)

{
  "consensusScore": number, // (1.0 ~ 5.0) 엄격하게 보정된 투자의견 평점
  "averageTargetPrice": number, // 제시된 리포트들의 목표주가 평균 (정수 원)
  "summary": string, // 전문가들의 시각을 종합한 친절한 3문장 이내의 요약문 (초보자용 톤앤매너)
  "keyDrivers": string[] // 전문가들이 가장 주목하는 2~3가지 핵심 성장 요인 또는 리스크 요인
}`;

export async function analyzeConsensus(
  ticker: string,
  reports: AnalystReport[],
  currentPrice: number,
  persona: Persona = "general",
): Promise<ConsensusAiReport> {
  // 1. 리포트가 없으면 룰베이스 즉시 반환
  if (!reports || reports.length === 0) {
    return generateRuleBasedAnalysis(reports, currentPrice);
  }

  // 2. 캐시 확인
  const cacheKey = `${persona}|${getCacheKey(ticker, reports, currentPrice)}`;
  const cached = ANALYSIS_CACHE.get(cacheKey);
  const now = Date.now();
  if (cached && now < cached.expiresAt) {
    return cached.analysis;
  }

  // 3. 분석용 입력 데이터 구성
  const promptData = {
    ticker,
    currentPrice,
    reports: reports.map((r) => ({
      broker: r.brokerName,
      title: r.title,
      targetPrice: r.targetPrice,
      opinion: r.opinion,
      contentSnippet: r.content.substring(0, 300), // 앞부분 300자만 추출하여 토큰 절약
    })),
  };
  const prompt = `현재 주가는 ${currentPrice}원입니다. [독자 눈높이: ${personaConsensusHint(persona)}]\n다음은 최근 발간된 증권사 리포트 메타데이터와 핵심 내용입니다:\n${JSON.stringify(promptData, null, 2)}`;

  let aiResultText = "";

  // 4-1. Groq (GPT-OSS 120B) 우선 호출
  const groqKey = serverEnv("GROQ_API_KEY");
  if (groqKey) {
    try {
      aiResultText = await callOpenAiFormat({
        url: "https://api.groq.com/openai/v1/chat/completions",
        apiKey: groqKey,
        model: resolveGroqModel(),
        system: SYSTEM_PROMPT,
        prompt,
      });
    } catch (e) {
      console.warn(`[ConsensusAnalyzer] Groq failed, fallback to Gemini. Error: ${e}`);
    }
  }

  // 4-2. Gemini Fallback
  if (!aiResultText) {
    const geminiKey = serverEnv("GEMINI_API_KEY");
    if (geminiKey) {
      try {
        aiResultText = await callGeminiFormat({
          apiKey: geminiKey,
          model: resolveGeminiModel(),
          system: SYSTEM_PROMPT,
          prompt,
        });
      } catch (e) {
        console.warn(`[ConsensusAnalyzer] Gemini failed, fallback to Rule-based. Error: ${e}`);
      }
    }
  }

  // 5. 파싱 및 상승여력 추가 연산
  let aiReport: ConsensusAiReport;
  try {
    if (!aiResultText) throw new Error("No AI output");
    const parsed = JSON.parse(aiResultText.replace(/```json/g, "").replace(/```/g, "").trim());
    const upsidePercent = currentPrice > 0 ? Math.round(((parsed.averageTargetPrice - currentPrice) / currentPrice) * 1000) / 10 : 0;
    
    aiReport = {
      consensusScore: Number(parsed.consensusScore) || calculateConsensusScore(reports),
      averageTargetPrice: Number(parsed.averageTargetPrice) || currentPrice,
      upsidePercent,
      summary: parsed.summary || "",
      keyDrivers: Array.isArray(parsed.keyDrivers) ? parsed.keyDrivers : [],
    };
  } catch (e) {
    console.error("[ConsensusAnalyzer] Failed to parse AI result, using Rule-based.", e);
    aiReport = generateRuleBasedAnalysis(reports, currentPrice);
  }

  ANALYSIS_CACHE.set(cacheKey, { analysis: aiReport, expiresAt: now + CACHE_TTL_MS });
  return aiReport;
}

export { calculateOverseasConsensusScore };

function generateOverseasRuleBasedAnalysis(summary: OverseasConsensusSummary): ConsensusAiReport {
  const score = calculateOverseasConsensusScore(summary);
  const avgTarget = summary.averageTargetPrice !== null ? Math.round(summary.averageTargetPrice * 100) / 100 : 0;
  const current = summary.currentPrice ?? 0;
  const upsidePercent =
    current > 0 && avgTarget > 0 ? Math.round(((avgTarget - current) / current) * 1000) / 10 : 0;

  const trend = summary.recommendationTrend;
  const buyTotal = trend ? trend.strongBuy + trend.buy : 0;
  const holdTotal = trend ? trend.hold : 0;
  const sellTotal = trend ? trend.sell + trend.strongSell : 0;
  const trendTotal = buyTotal + holdTotal + sellTotal;
  const analystCount = summary.analystCount ?? (trendTotal > 0 ? trendTotal : null);

  const opinionPhrase =
    trendTotal > 0
      ? buyTotal >= holdTotal && buyTotal >= sellTotal
        ? `매수 의견(${buyTotal}/${trendTotal}명)이 우세합니다.`
        : holdTotal >= sellTotal
          ? `중립 의견(${holdTotal}/${trendTotal}명)이 중심을 이루고 있습니다.`
          : `보수적·매도 의견(${sellTotal}/${trendTotal}명) 비중이 높은 편입니다.`
      : "투자의견 분포는 집계 중입니다.";

  const targetPart =
    avgTarget > 0
      ? `평균 목표가는 ${formatPriceWithUnit(avgTarget, summary.currency)}이며, 현재가 대비 ${upsidePercent >= 0 ? `+${upsidePercent}%` : `${upsidePercent}%`} 수준입니다.`
      : "집계된 목표가 정보가 아직 충분하지 않습니다.";

  const summaryText = analystCount
    ? `글로벌·현지 애널리스트 ${analystCount}명의 의견을 종합하면 ${opinionPhrase} ${targetPart} 목표가와 의견은 기관별 가정에 따라 달라질 수 있어 참고 지표로만 확인하세요.`
    : `공개된 글로벌 애널리스트 컨센서스 데이터가 제한적입니다. ${targetPart}`;

  const keyDrivers: string[] = [];
  if (trendTotal > 0) {
    keyDrivers.push(`의견 분포: 매수 ${buyTotal}명 · 중립 ${holdTotal}명 · 매도 ${sellTotal}명`);
  }
  if (summary.lowTargetPrice !== null && summary.highTargetPrice !== null) {
    keyDrivers.push(
      `목표가 범위: ${formatPriceWithUnit(summary.lowTargetPrice, summary.currency)} – ${formatPriceWithUnit(summary.highTargetPrice, summary.currency)}`,
    );
  }
  if (avgTarget > 0 && current > 0) {
    keyDrivers.push(`현재가 대비 괴리율: ${upsidePercent >= 0 ? `+${upsidePercent}%` : `${upsidePercent}%`}`);
  }

  return {
    consensusScore: score,
    averageTargetPrice: avgTarget,
    upsidePercent,
    summary: summaryText,
    keyDrivers: keyDrivers.slice(0, 3),
  };
}

const OVERSEAS_CONSENSUS_SYSTEM_PROMPT = `너는 글로벌·아시아 증시 애널리스트 컨센서스를 주식 초보자에게 쉽게 풀어주는 안내자다.
주어진 해외 종목의 애널리스트 참여 수, 목표가(평균·최고·최저), 현재가, 매수/중립/매도 의견 분포만 근거로 3문장 이내로 간결하게 요약하라.

규칙:
- 주어진 수치에 없는 실적·뉴스·목표가를 절대 지어내지 마라.
- 통화는 반드시 제공된 현지 통화 단위(JPY 엔, CNY 위안, HKD, TWD, SGD, VND, IDR, THB, MYR, EUR 유로, GBP 파운드, CHF 스위스프랑) 그대로 표기하고, 특히 VND·IDR 같은 큰 수치를 한국 '원'으로 혼동하거나 임의 환산하지 마라.
- "사야 한다/팔아야 한다" 같은 매매 권유 문구는 절대 쓰지 마라.
- 반드시 아래 JSON 스키마로만 출력한다(마크다운 백틱 금지):
{
  "summary": string,
  "keyDrivers": string[]
}`;

/**
 * 해외 종목 Yahoo quoteSummary 기반 정량 컨센서스를 초보자용 3줄 AI 요약으로 변환한다.
 * Groq -> Gemini -> 룰베이스 폴백을 거치며, 정량 수치(점수/평균목표가/상승여력)는 코드에서 확정한다.
 */
export async function analyzeOverseasConsensus(
  ticker: string,
  summary: OverseasConsensusSummary,
  context?: { reports?: AnalystReport[]; analystNews?: NewsItem[]; persona?: Persona },
): Promise<ConsensusAiReport> {
  const persona: Persona = context?.persona ?? "general";
  const ruleBased = generateOverseasRuleBasedAnalysis(summary);
  if (summary.averageTargetPrice === null && !summary.recommendationTrend && !(context?.reports?.length)) {
    return ruleBased;
  }

  const roundedTarget = summary.averageTargetPrice !== null ? Math.round(summary.averageTargetPrice) : 0;
  const roundedCur = summary.currentPrice !== null ? Math.round(summary.currentPrice) : 0;
  const latestIbKey = context?.reports?.[0] ? `${context.reports[0].brokerName}:${context.reports[0].writeDate}` : "";
  const cacheKey = `overseas|${persona}|${ticker}|${summary.analystCount ?? 0}|${roundedTarget}|${roundedCur}|${latestIbKey}|${PROMPT_VERSION}`;
  const now = Date.now();
  const cached = ANALYSIS_CACHE.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return cached.analysis;
  }

  const ibLines = (context?.reports ?? [])
    .slice(0, 6)
    .map(
      (r) =>
        `- ${r.writeDate} ${r.brokerName}: ${r.title}${r.targetPrice ? ` (목표가 ${formatPriceWithUnit(r.targetPrice, summary.currency)})` : ""}`,
    )
    .join("\n");
  const newsLines = (context?.analystNews ?? [])
    .slice(0, 5)
    .map((n) => `- ${n.title} (${n.source || "외신"})`)
    .join("\n");

  const prompt = `종목: ${ticker} (통화: ${summary.currency})
현재가: ${formatPriceWithUnit(summary.currentPrice, summary.currency)}
평균 목표가: ${formatPriceWithUnit(summary.averageTargetPrice, summary.currency)} (현재가 대비 ${ruleBased.upsidePercent >= 0 ? `+${ruleBased.upsidePercent}%` : `${ruleBased.upsidePercent}%`})
목표가 범위: ${formatPriceWithUnit(summary.lowTargetPrice, summary.currency)} ~ ${formatPriceWithUnit(summary.highTargetPrice, summary.currency)}
참여 애널리스트 수: ${summary.analystCount ?? "미집계"}명
통합 의견 키: ${summary.recommendationKey ?? "없음"}
의견 분포: ${
    summary.recommendationTrend
      ? `강력매수 ${summary.recommendationTrend.strongBuy}, 매수 ${summary.recommendationTrend.buy}, 중립 ${summary.recommendationTrend.hold}, 매도 ${summary.recommendationTrend.sell}, 강력매도 ${summary.recommendationTrend.strongSell}`
      : "없음"
  }${ibLines ? `\n\n[최근 글로벌/월가 IB 투자의견 이력]\n${ibLines}` : ""}${newsLines ? `\n\n[최근 애널리스트 목표가·의견 관련 뉴스]\n${newsLines}` : ""}

[독자 눈높이] ${personaConsensusHint(persona)}

위 수치와 IB 의견·뉴스 근거만 바탕으로 3문장 이내 요약(summary)과 핵심 포인트 2~3개(keyDrivers)를 한국어 JSON으로 작성해줘.`;

  let aiText = "";
  const groqKey = serverEnv("GROQ_API_KEY");
  if (groqKey) {
    try {
      aiText = await callOpenAiFormat({
        url: "https://api.groq.com/openai/v1/chat/completions",
        apiKey: groqKey,
        model: resolveGroqModel(),
        system: OVERSEAS_CONSENSUS_SYSTEM_PROMPT,
        prompt,
      });
    } catch (e) {
      console.warn(`[ConsensusAnalyzer:Overseas] Groq failed, fallback to Gemini:`, e);
    }
  }

  if (!aiText) {
    const geminiKey = serverEnv("GEMINI_API_KEY");
    if (geminiKey) {
      try {
        aiText = await callGeminiFormat({
          apiKey: geminiKey,
          model: resolveGeminiModel(),
          system: OVERSEAS_CONSENSUS_SYSTEM_PROMPT,
          prompt,
        });
      } catch (e) {
        console.warn(`[ConsensusAnalyzer:Overseas] Gemini failed, fallback to Rule-based:`, e);
      }
    }
  }

  let report: ConsensusAiReport = ruleBased;
  if (aiText) {
    try {
      const parsed = JSON.parse(aiText.replace(/```json/g, "").replace(/```/g, "").trim()) as {
        summary?: unknown;
        keyDrivers?: unknown;
      };
      const parsedSummary = typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim() : ruleBased.summary;
      const parsedDrivers = Array.isArray(parsed.keyDrivers)
        ? parsed.keyDrivers.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 3)
        : ruleBased.keyDrivers;
      report = {
        ...ruleBased,
        summary: parsedSummary,
        keyDrivers: parsedDrivers.length > 0 ? parsedDrivers : ruleBased.keyDrivers,
      };
    } catch (e) {
      console.warn(`[ConsensusAnalyzer:Overseas] Failed to parse JSON, using rule-based:`, e);
    }
  }

  ANALYSIS_CACHE.set(cacheKey, { analysis: report, expiresAt: now + CACHE_TTL_MS });
  return report;
}
