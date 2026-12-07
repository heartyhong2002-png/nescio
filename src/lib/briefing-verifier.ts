import type { AnalysisProvenance, Briefing, Cause, EvidenceType, NewsItem, Price } from "./types";

const DISCLOSURE_KEYWORD_PATTERN =
  /공시|전자공시|DART|TDnet|TWSE|월간\s*매출|실적\s*발표|배당\s*공시|공고|증권신고서|잠정\s*실적/i;

const FLOW_TECHNICAL_KEYWORD_PATTERN =
  /외국인|기관|수급|프로그램|거래량|RSI|52주|이동평균|기술적|과열|과매도|공매도|신용|동종\s*업종|컨센서스|목표가/i;

export const EVIDENCE_BADGE_META: Record<EvidenceType, { label: string; color: string; bg: string }> = {
  disclosure: {
    label: "공시·1차자료 확인",
    color: "#059669",
    bg: "rgba(16, 185, 129, 0.12)",
  },
  multi_news: {
    label: "복수 보도 확인",
    color: "var(--accent)",
    bg: "var(--accent-soft)",
  },
  single_news: {
    label: "단독 보도 기반",
    color: "var(--ink)",
    bg: "var(--surface-sunken)",
  },
  flow_technical: {
    label: "수급·지표 분석",
    color: "#7c3aed",
    bg: "rgba(124, 58, 237, 0.10)",
  },
  uncertain: {
    label: "근거 제한적",
    color: "var(--muted)",
    bg: "var(--surface-sunken)",
  },
};

export type VerifyBriefingOptions = {
  rawAnalysis: string;
  price: Price;
  news: NewsItem[];
  overseas: boolean;
  hasPrimaryDisclosures: boolean;
  hasMultiSignals: boolean;
  fallbackUsed?: boolean;
  verifiedAt?: string;
};

export type VerifyBriefingResult = {
  briefing: Briefing;
  ungroundedPercentages: string[];
};

function extractPercentageTokens(text: string): string[] {
  const matches = text.match(/\d+(?:\.\d+)?%/g) ?? [];
  return [...new Set(matches)];
}

function inferEvidenceType(
  cause: Cause,
  opts: { hasPrimaryDisclosures: boolean; hasMultiSignals: boolean },
): EvidenceType {
  const combined = `${cause.title} ${cause.summary} ${cause.conclusion}`;
  if (opts.hasPrimaryDisclosures && DISCLOSURE_KEYWORD_PATTERN.test(combined)) {
    return "disclosure";
  }
  if (cause.newsIndices.length >= 2) {
    return "multi_news";
  }
  if (cause.newsIndices.length === 1) {
    return "single_news";
  }
  if (opts.hasMultiSignals && FLOW_TECHNICAL_KEYWORD_PATTERN.test(combined)) {
    return "flow_technical";
  }
  return "uncertain";
}

/**
 * 2단계 재작성 브리핑의 사후 검증 및 근거 메타데이터 보강:
 * 1) newsIndices 범위 검증 및 중복 제거
 * 2) 실제 근거(공시/복수 보도/단독 보도/수급·지표/제한적)에 기반한 evidenceType 자동 판정
 * 3) 1단계 원문·시세·뉴스에 존재하지 않는 퍼센트(%) 수치 탐지(관측·경고용)
 * 4) 데이터 출처·기준시각(provenance) 부착
 */
export function verifyAndEnrichBriefing(
  briefing: Briefing,
  opts: VerifyBriefingOptions,
): VerifyBriefingResult {
  const newsLength = opts.news.length;

  const verifiedCauses: Cause[] = briefing.causes.map((cause) => {
    const validIndices = [...new Set(cause.newsIndices)].filter(
      (idx) => Number.isInteger(idx) && idx >= 0 && idx < newsLength,
    );
    const cleanedCause: Cause = {
      ...cause,
      newsIndices: validIndices,
    };
    return {
      ...cleanedCause,
      evidenceType: inferEvidenceType(cleanedCause, {
        hasPrimaryDisclosures: opts.hasPrimaryDisclosures,
        hasMultiSignals: opts.hasMultiSignals,
      }),
    };
  });

  // 근거 원문(1단계 분석 + 시세 등락률 + 뉴스 제목/요약)에 등장한 퍼센트(%) 집합
  const sourceCorpusParts = [
    opts.rawAnalysis,
    opts.price.changeRate !== null ? `${Math.abs(opts.price.changeRate).toFixed(2)}% ${Math.abs(opts.price.changeRate).toFixed(1)}%` : "",
    ...opts.news.map((item) => `${item.translatedTitle ?? ""} ${item.title} ${item.description}`),
  ];
  const sourcePercentSet = new Set(extractPercentageTokens(sourceCorpusParts.join(" ")));

  const outputText = [
    briefing.oneLiner,
    ...verifiedCauses.map((c) => `${c.title} ${c.summary} ${c.conclusion}`),
  ].join(" ");
  const outputPercents = extractPercentageTokens(outputText);
  const ungroundedPercentages = outputPercents.filter((pct) => !sourcePercentSet.has(pct));

  const provenance: AnalysisProvenance = {
    priceSource: opts.overseas ? (opts.price.source === "KIS" ? "KIS" : "Yahoo Finance") : "KRX·KIS",
    newsCount: newsLength,
    hasPrimaryDisclosures: opts.hasPrimaryDisclosures,
    hasMultiSignals: opts.hasMultiSignals,
    fallbackUsed: opts.fallbackUsed ?? false,
    verifiedAt: opts.verifiedAt ?? new Date().toISOString(),
  };

  return {
    briefing: {
      ...briefing,
      causes: verifiedCauses,
      provenance,
    },
    ungroundedPercentages,
  };
}
