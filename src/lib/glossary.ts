export type GlossaryCategory = "밸류에이션" | "수급·매매" | "공시·리포트" | "공모주" | "거시·환율";

export interface GlossaryEntry {
  term: string;
  aliases: string[];
  shortDesc: string;
  example: string;
  category: GlossaryCategory;
}

export interface DailyQuiz {
  id: string;
  question: string;
  options: [string, string, string, string];
  answerIndex: 0 | 1 | 2 | 3;
  explanation: string;
  relatedTerm: string;
}

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  {
    term: "PER",
    aliases: ["주가수익비율", "P/E"],
    shortDesc: "주가가 1주당 순이익의 몇 배인지 보여주는 대표적인 고평가·저평가 지표예요.",
    example: "PER이 10배라면 지금 이익 수준으로 10년 벌면 시가총액만큼 번다는 뜻이에요.",
    category: "밸류에이션",
  },
  {
    term: "PBR",
    aliases: ["주가순자산비율", "P/B"],
    shortDesc: "주가가 회사의 순자산(장부가치) 대비 몇 배에 거래되는지 나타내요.",
    example: "PBR이 1배 미만이면 회사를 청산했을 때 가치보다 주가가 싸게 거래된다는 의미예요.",
    category: "밸류에이션",
  },
  {
    term: "EPS",
    aliases: ["주당순이익"],
    shortDesc: "회사가 1년 동안 번 순이익을 전체 주식 수로 나눈 값이에요.",
    example: "EPS가 꾸준히 늘고 있다면 회사의 수익성이 좋아지고 있다는 신호예요.",
    category: "밸류에이션",
  },
  {
    term: "ROE",
    aliases: ["자기자본이익률"],
    shortDesc: "회사가 자기자본을 굴려 1년에 몇 %의 순이익을 냈는지 보여주는 효율성 지표예요.",
    example: "ROE가 15%라면 내 돈 100원으로 1년에 15원을 벌어들였다는 뜻이에요.",
    category: "밸류에이션",
  },
  {
    term: "시가총액",
    aliases: ["시총"],
    shortDesc: "현재 주가에 전체 발행 주식 수를 곱한 회사의 전체 시장 가치예요.",
    example: "주가 5만 원짜리 주식이 1억 주 있으면 시가총액은 5조 원이에요.",
    category: "밸류에이션",
  },
  {
    term: "배당수익률",
    aliases: ["배당률"],
    shortDesc: "현재 주가로 주식을 샀을 때 1년간 받을 것으로 기대되는 배당금의 비율이에요.",
    example: "주가 10만 원 종목이 1년에 4천 원을 배당하면 배당수익률은 4%예요.",
    category: "밸류에이션",
  },
  {
    term: "배당락",
    aliases: ["배당락일"],
    shortDesc: "배당을 받을 권리가 사라지는 날로, 보통 배당금만큼 주가가 하락 출발해요.",
    example: "배당락일 이후에 주식을 사면 이번 분기 배당금은 받을 수 없어요.",
    category: "밸류에이션",
  },
  {
    term: "컨센서스",
    aliases: ["시장 컨센서스", "실적 컨센서스"],
    shortDesc: "여러 증권사 애널리스트가 예측한 실적이나 목표주가의 평균값이에요.",
    example: "실제 영업이익이 컨센서스보다 높게 나오면 주가가 긍정적으로 반응하는 경우가 많아요.",
    category: "공시·리포트",
  },
  {
    term: "목표주가",
    aliases: ["목표가"],
    shortDesc: "증권사 애널리스트가 향후 6~12개월 내 적정하다고 추정하는 주가 수준이에요.",
    example: "현재가보다 평균 목표주가가 높으면 애널리스트들이 상승 여력이 있다고 본 거예요.",
    category: "공시·리포트",
  },
  {
    term: "공매도",
    aliases: ["숏", "Short"],
    shortDesc: "주식을 빌려서 먼저 판 뒤, 나중에 주가가 떨어지면 싸게 사서 갚아 차익을 내는 기법이에요.",
    example: "공매도 잔고가 급증하면 하락에 베팅하는 투자자가 많아졌다는 뜻이에요.",
    category: "수급·매매",
  },
  {
    term: "의무보유확약",
    aliases: ["확약 비율", "락업"],
    shortDesc: "공모주를 배정받은 기관이 상장 후 일정 기간(15일~6개월) 팔지 않겠다고 약속하는 거예요.",
    example: "의무보유확약 비율이 높을수록 상장 첫날 기관 매도 물량 부담이 줄어들어요.",
    category: "공모주",
  },
  {
    term: "수요예측",
    aliases: ["기관 수요예측"],
    shortDesc: "공모주 상장 전 기관 투자자들이 희망 가격과 수량을 적어 내어 공모가를 정하는 절차예요.",
    example: "수요예측 경쟁률이 1,000:1을 넘으면 기관 관심이 매우 뜨겁다는 신호예요.",
    category: "공모주",
  },
  {
    term: "유통가능물량",
    aliases: ["유통물량"],
    shortDesc: "상장 첫날 시장에서 실제로 사고팔 수 있는 주식의 비중이나 금액이에요.",
    example: "유통가능물량이 적을수록 적은 매수세에도 주가가 크게 움직일 수 있어요.",
    category: "공모주",
  },
  {
    term: "유상증자",
    aliases: ["유증"],
    shortDesc: "회사가 새 주식을 발행해 투자자에게 돈을 받고 파는 자금 조달 방식이에요.",
    example: "주식 수가 늘어나 기존 주주 지분이 희석되기 때문에 단기 악재로 반응하는 경우가 많아요.",
    category: "공시·리포트",
  },
  {
    term: "무상증자",
    aliases: ["무증"],
    shortDesc: "회사가 잉여금을 자본금으로 옮겨 기존 주주에게 공짜로 새 주식을 나눠주는 거예요.",
    example: "회사 가치 자체는 변하지 않지만 거래가 활발해질 기대감에 단기 주목을 받기도 해요.",
    category: "공시·리포트",
  },
  {
    term: "자사주 매입",
    aliases: ["자사주 소각", "바이백"],
    shortDesc: "회사가 자기 회사 주식을 시장에서 직접 사들이는 대표적인 주주환원 정책이에요.",
    example: "사들인 자사주를 소각하면 전체 주식 수가 줄어 주당 가치가 높아져요.",
    category: "공시·리포트",
  },
  {
    term: "8-K",
    aliases: ["Form 8-K"],
    shortDesc: "미국 상장사가 실적 발표, M&A, 경영진 교체 등 중대한 사건이 생겼을 때 수시로 올리는 공시예요.",
    example: "미국 종목이 갑자기 급등락했다면 SEC 8-K 공시가 떴는지 먼저 확인해요.",
    category: "공시·리포트",
  },
  {
    term: "10-K",
    aliases: ["Form 10-K"],
    shortDesc: "미국 상장사가 1년에 한 번 제출하는 공식 연간 사업보고서예요.",
    example: "10-K에는 회사의 연간 매출, 리스크 요인, 사업 구조가 가장 상세하게 담겨 있어요.",
    category: "공시·리포트",
  },
  {
    term: "10-Q",
    aliases: ["Form 10-Q"],
    shortDesc: "미국 상장사가 분기마다 제출하는 공식 분기 실적 보고서예요.",
    example: "10-Q를 통해 직전 분기 매출과 영업이익이 어떻게 변했는지 확인할 수 있어요.",
    category: "공시·리포트",
  },
  {
    term: "TDnet",
    aliases: ["적시공시"],
    shortDesc: "일본 도쿄증권거래소(TSE) 상장사들이 결산, 배당, 자사주 등 주요 소식을 올리는 공식 공시망이에요.",
    example: "도요타나 소니의 실적 가이던스 수정은 TDnet 적시공시로 가장 먼저 발표돼요.",
    category: "공시·리포트",
  },
  {
    term: "DART",
    aliases: ["전자공시", "다트"],
    shortDesc: "금융감독원이 운영하는 대한민국 상장사 공식 전자공시시스템이에요.",
    example: "국내 기업의 실적, 공급계약, 유상증자, 공모주 증권신고서는 모두 DART에 올라와요.",
    category: "공시·리포트",
  },
  {
    term: "VIX",
    aliases: ["공포지수", "변동성 지수"],
    shortDesc: "미국 S&P 500 옵션 가격을 바탕으로 향후 30일간 시장 변동성 기대치를 나타낸 지수예요.",
    example: "VIX가 30을 넘으면 시장 참여자들의 불안 심리가 매우 커졌다는 신호로 봐요.",
    category: "거시·환율",
  },
  {
    term: "장단기 금리차",
    aliases: ["금리 역전"],
    shortDesc: "장기 국채(보통 10년물) 금리에서 단기 국채(2년물) 금리를 뺀 값이에요.",
    example: "단기 금리가 장기 금리보다 높아지는 역전이 길어지면 경기 둔화 신호로 해석하곤 해요.",
    category: "거시·환율",
  },
  {
    term: "FOMC",
    aliases: ["연준 회의"],
    shortDesc: "미국 연방준비제도(Fed)가 기준금리와 통화정책을 결정하는 연 8회 정례 회의예요.",
    example: "FOMC에서 금리 인하 신호가 나오면 성장주와 글로벌 증시가 민감하게 반응해요.",
    category: "거시·환율",
  },
  {
    term: "CPI",
    aliases: ["소비자물가지수"],
    shortDesc: "일반 소비자가 사는 상품과 서비스의 가격 변동을 측정한 대표 인플레이션 지표예요.",
    example: "미국 CPI가 예상보다 높게 나오면 금리 인하 기대가 약해져 증시가 흔들릴 수 있어요.",
    category: "거시·환율",
  },
  {
    term: "PCE",
    aliases: ["개인소비지출 물가"],
    shortDesc: "미국 연준(Fed)이 기준금리 결정 시 가장 중시하는 소비 기반 물가지표예요.",
    example: "근원 PCE가 연준 목표치인 2%에 가까워지면 금리 인하 기대감이 커져요.",
    category: "거시·환율",
  },
  {
    term: "환율",
    aliases: ["원/달러 환율", "매매기준율"],
    shortDesc: "두 나라 화폐의 교환 비율로, 수출기업 실적과 외국인 수급에 큰 영향을 줘요.",
    example: "원/달러 환율이 오르면 달러로 매출을 올리는 국내 수출기업의 원화 환산 이익이 늘 수 있어요.",
    category: "거시·환율",
  },
  {
    term: "엔캐리 트레이드",
    aliases: ["엔캐리"],
    shortDesc: "금리가 낮은 일본 엔화를 빌려 금리가 높거나 수익률이 높은 해외 자산에 투자하는 전략이에요.",
    example: "일본이 금리를 올리고 엔화가 급등하면 엔캐리 자금이 청산되며 글로벌 증시가 흔들릴 수 있어요.",
    category: "거시·환율",
  },
  {
    term: "어닝 서프라이즈",
    aliases: ["실적 서프라이즈"],
    shortDesc: "회사가 발표한 실제 실적이 시장 예상치(컨센서스)를 크게 웃도는 현상이에요.",
    example: "매출과 영업이익 모두 어닝 서프라이즈를 기록하면 목표주가 상향이 뒤따르는 경우가 많아요.",
    category: "공시·리포트",
  },
  {
    term: "어닝 쇼크",
    aliases: ["실적 쇼크"],
    shortDesc: "실제 실적이 시장 예상치(컨센서스)를 크게 밑돌아 투자 심리가 급랭하는 현상이에요.",
    example: "어닝 쇼크가 발생하면 단기적으로 외국인·기관 매도세가 집중될 수 있어요.",
    category: "공시·리포트",
  },
  {
    term: "가이던스",
    aliases: ["실적 가이던스", "전망치"],
    shortDesc: "기업 경영진이 다음 분기나 올해 매출·이익 목표를 직접 제시하는 공식 전망치예요.",
    example: "지난 분기 실적이 좋아도 다음 분기 가이던스를 낮추면 주가가 하락할 수 있어요.",
    category: "공시·리포트",
  },
  {
    term: "RSI",
    aliases: ["상대강도지수"],
    shortDesc: "최근 일정 기간(보통 14일)의 상승폭과 하락폭을 비교해 과매수·과매도 상태를 보는 지표예요.",
    example: "보통 RSI 70 이상은 단기 과열(과매수), 30 이하는 과매도 구간으로 참고해요.",
    category: "수급·매매",
  },
  {
    term: "이동평균선",
    aliases: ["이평선", "20일선", "5일선"],
    shortDesc: "최근 N일 동안의 종가를 평균 내어 선으로 이은 추세 지표예요.",
    example: "주가가 20일 이동평균선 위에 있으면 단기 상승 추세가 유지된다고 해석해요.",
    category: "수급·매매",
  },
  {
    term: "괴리율",
    aliases: ["목표가 괴리율", "이격도"],
    shortDesc: "현재 주가와 기준값(목표주가 또는 이동평균선) 사이의 차이를 백분율로 나타낸 값이에요.",
    example: "목표주가 괴리율이 +30%라면 현재가 대비 목표가까지 30% 여유가 있다는 뜻이에요.",
    category: "밸류에이션",
  },
  {
    term: "외국인 순매수",
    aliases: ["외인 순매수", "외국인 수급"],
    shortDesc: "외국인 투자자가 매수한 금액(또는 수량)에서 매도한 금액을 뺀 순유입 규모예요.",
    example: "대형주에서 외국인 순매수가 며칠 연속 이어지면 주가 상승 동력이 강해지는 편이에요.",
    category: "수급·매매",
  },
  {
    term: "프로그램 매매",
    aliases: ["프로그램 수급"],
    shortDesc: "미리 정해진 조건이나 지수 추종 알고리즘에 따라 컴퓨터가 자동으로 대량 주문을 내는 거래예요.",
    example: "선물·현물 가격 차이나 패시브 자금 유입에 따라 프로그램 매수가 한꺼번에 들어오기도 해요.",
    category: "수급·매매",
  },
  {
    term: "리밸런싱",
    aliases: ["지수 리밸런싱", "MSCI 리밸런싱"],
    shortDesc: "포트폴리오나 주가지수(MSCI 등)의 종목 비중을 정기적으로 다시 맞추는 작업이에요.",
    example: "MSCI 지수에 새로 편입되면 리밸런싱 날짜에 글로벌 패시브 자금이 유입돼요.",
    category: "수급·매매",
  },
  {
    term: "밸류에이션",
    aliases: ["기업가치 평가"],
    shortDesc: "회사의 실적·자산·성장성을 바탕으로 현재 주가가 비싼지 싼지 평가하는 과정이에요.",
    example: "동종 업종 평균보다 PER이 낮다면 밸류에이션 부담이 적다고 표현해요.",
    category: "밸류에이션",
  },
  {
    term: "모멘텀",
    aliases: ["상승 모멘텀"],
    shortDesc: "주가가 한 방향으로 계속 움직이게 만드는 힘이나 새로운 촉매(호재)를 말해요.",
    example: "신제품 출시나 대형 수주 소식은 주가의 강력한 상승 모멘텀이 될 수 있어요.",
    category: "수급·매매",
  },
  {
    term: "펀더멘털",
    aliases: ["기초체력"],
    shortDesc: "매출, 영업이익, 부채비율, 기술 경쟁력 등 기업 본연의 기초 체력을 뜻해요.",
    example: "단기 주가가 흔들려도 펀더멘털이 탄탄한 기업은 회복력이 높은 편이에요.",
    category: "밸류에이션",
  },
];

export interface GlossaryTextSegment {
  type: "text" | "term";
  text: string;
  entry?: GlossaryEntry;
}

type MatchPattern = {
  keyword: string;
  entry: GlossaryEntry;
  isAscii: boolean;
};

const MATCH_PATTERNS: MatchPattern[] = (() => {
  const list: MatchPattern[] = [];
  for (const entry of GLOSSARY_ENTRIES) {
    const keys = [entry.term, ...entry.aliases];
    for (const kw of keys) {
      const trimmed = kw.trim();
      if (!trimmed) continue;
      list.push({
        keyword: trimmed,
        entry,
        isAscii: /^[A-Za-z0-9\-/]+$/.test(trimmed),
      });
    }
  }
  // 긴 키워드부터 우선 매칭 (예: "배당수익률"이 "배당"보다 먼저)
  return list.sort((a, b) => b.keyword.length - a.keyword.length);
})();

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isAsciiWordChar(ch: string | undefined): boolean {
  return !!ch && /[A-Za-z0-9_]/.test(ch);
}

/**
 * 본문 텍스트에서 용어 사전에 등록된 금융 용어를 찾아 텍스트/용어 세그먼트로 분할한다.
 * 영문 약어(PER, ROE 등)는 앞뒤가 영문/숫자가 아닐 때만 매칭해 오탐(SUPER 등)을 방지한다.
 */
export function tokenizeGlossaryText(text: string): GlossaryTextSegment[] {
  if (!text) return [];

  const combinedRegex = new RegExp(
    MATCH_PATTERNS.map((p) => escapeRegExp(p.keyword)).join("|"),
    "gi",
  );
  const patternByLower = new Map<string, MatchPattern>();
  for (const p of MATCH_PATTERNS) {
    const lower = p.keyword.toLowerCase();
    if (!patternByLower.has(lower)) patternByLower.set(lower, p);
  }

  const segments: GlossaryTextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = combinedRegex.exec(text)) !== null) {
    const matchedText = match[0];
    const start = match.index;
    const end = start + matchedText.length;
    const pattern = patternByLower.get(matchedText.toLowerCase());
    if (!pattern) continue;

    // 영문/숫자 약어는 단어 경계 확인 (예: "SUPER" 내부의 "PER" 제외)
    if (pattern.isAscii) {
      const prevChar = start > 0 ? text[start - 1] : undefined;
      const nextChar = end < text.length ? text[end] : undefined;
      if (isAsciiWordChar(prevChar) || isAsciiWordChar(nextChar)) {
        continue;
      }
    }

    if (start > lastIndex) {
      segments.push({ type: "text", text: text.slice(lastIndex, start) });
    }
    segments.push({ type: "term", text: matchedText, entry: pattern.entry });
    lastIndex = end;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", text: text.slice(lastIndex) });
  }
  return segments;
}

export function findGlossaryEntry(termOrAlias: string): GlossaryEntry | null {
  const lower = termOrAlias.trim().toLowerCase();
  if (!lower) return null;
  return (
    GLOSSARY_ENTRIES.find(
      (e) =>
        e.term.toLowerCase() === lower ||
        e.aliases.some((a) => a.toLowerCase() === lower),
    ) ?? null
  );
}

export const DAILY_QUIZZES: DailyQuiz[] = [
  {
    id: "quiz-01",
    question: "A 기업의 현재 주가가 50,000원이고 주당순이익(EPS)이 5,000원이라면, 이 기업의 PER은 몇 배일까요?",
    options: ["5배", "10배", "15배", "20배"],
    answerIndex: 1,
    explanation: "PER은 '주가 ÷ 주당순이익(EPS)'으로 계산해요. 50,000원 ÷ 5,000원 = 10배이며, 현재 이익 수준을 10년 유지하면 시가총액만큼 번다는 뜻이에요.",
    relatedTerm: "PER",
  },
  {
    id: "quiz-02",
    question: "PBR이 0.7배인 기업에 대한 설명으로 가장 알맞은 것은 무엇인가요?",
    options: [
      "주가가 장부상 순자산 가치보다 낮게 거래되고 있다",
      "매년 주가의 70%를 배당으로 준다",
      "부채가 자산보다 70% 더 많다",
      "상장 후 7개월간 매도가 금지되어 있다",
    ],
    answerIndex: 0,
    explanation: "PBR 1배는 주가와 회사의 순자산 가치가 같다는 뜻이에요. 0.7배는 장부상 순자산보다 주가가 30% 낮게 평가받고 있음을 의미해요.",
    relatedTerm: "PBR",
  },
  {
    id: "quiz-03",
    question: "공모주 청약에서 '의무보유확약 비율'이 높을수록 상장 첫날에 어떤 효과가 기대될까요?",
    options: [
      "공모가가 자동으로 2배 높아진다",
      "기관 투자자의 단기 매도 물량 부담이 줄어든다",
      "개인 투자자는 주식을 팔 수 없게 된다",
      "배당수익률이 2배로 올라간다",
    ],
    answerIndex: 1,
    explanation: "의무보유확약은 기관이 일정 기간 주식을 팔지 않겠다고 약속하는 제도예요. 확약 비율이 높으면 상장일 유통 물량이 줄어 가격 방어에 유리해요.",
    relatedTerm: "의무보유확약",
  },
  {
    id: "quiz-04",
    question: "미국 상장사가 실적 발표나 M&A 같은 중대한 사건이 생겼을 때 SEC에 수시로 제출하는 공시는?",
    options: ["10-K", "10-Q", "8-K", "TDnet"],
    answerIndex: 2,
    explanation: "10-K는 연간 보고서, 10-Q는 분기 보고서이며, 8-K는 중대한 이벤트가 발생했을 때 즉시 알리는 수시 공시예요.",
    relatedTerm: "8-K",
  },
  {
    id: "quiz-05",
    question: "기업이 발표한 영업이익이 시장 예상치(컨센서스)를 크게 웃도는 현상을 무엇이라고 부를까요?",
    options: ["어닝 쇼크", "어닝 서프라이즈", "배당락", "유상증자"],
    answerIndex: 1,
    explanation: "실제 실적이 애널리스트 평균 예상치(컨센서스)를 크게 상회하면 '어닝 서프라이즈'라고 해요. 반대로 크게 밑돌면 '어닝 쇼크'예요.",
    relatedTerm: "어닝 서프라이즈",
  },
  {
    id: "quiz-06",
    question: "원/달러 환율이 상승(원화 약세)할 때 일반적으로 단기 실적 수혜가 기대되는 업종은?",
    options: [
      "원자재를 전량 달러로 수입해 국내에만 파는 내수 기업",
      "매출의 대부분을 달러로 벌어들이는 국내 수출 기업",
      "해외 매출이 전혀 없는 국내 유틸리티 기업",
      "엔화 대출 비중이 매우 높은 기업",
    ],
    answerIndex: 1,
    explanation: "달러로 매출을 올리는 수출 기업은 환율이 오르면 같은 달러를 벌어도 원화로 환산한 매출과 이익이 늘어나는 환율 효과를 얻을 수 있어요.",
    relatedTerm: "환율",
  },
  {
    id: "quiz-07",
    question: "미국 증시의 '공포지수'로 불리며 향후 30일간 시장 변동성 기대치를 나타내는 지표는?",
    options: ["CPI", "RSI", "VIX", "ROE"],
    answerIndex: 2,
    explanation: "VIX는 S&P 500 옵션 가격으로 산출하는 변동성 지수예요. 수치가 급등하면 투자자들의 불안 심리가 커졌다는 뜻으로 해석해요.",
    relatedTerm: "VIX",
  },
  {
    id: "quiz-08",
    question: "기술적 지표인 RSI(14)가 75를 넘어섰을 때 일반적으로 어떻게 해석할까요?",
    options: [
      "단기 과매수(과열) 구간에 진입해 숨 고르기 가능성을 점검한다",
      "회사가 파산 직전이라는 뜻이다",
      "배당금이 75% 늘어난다는 신호다",
      "외국인이 주식을 전혀 보유하지 않았다는 뜻이다",
    ],
    answerIndex: 0,
    explanation: "RSI는 보통 70 이상을 단기 과매수, 30 이하를 과매도 구간으로 참고해요. 다만 강한 상승 추세에서는 과매수 상태가 이어질 수도 있어 다른 지표와 함께 봐야 해요.",
    relatedTerm: "RSI",
  },
  {
    id: "quiz-09",
    question: "회사가 새 주식을 발행해 투자자에게 돈을 받고 파는 자금 조달 방식은 무엇인가요?",
    options: ["자사주 소각", "무상증자", "유상증자", "배당락"],
    answerIndex: 2,
    explanation: "유상증자는 새 주식을 발행해 현금을 조달하는 방식이에요. 전체 주식 수가 늘어나 기존 주주 지분이 희석되기 때문에 단기 주가에 부담을 줄 수 있어요.",
    relatedTerm: "유상증자",
  },
  {
    id: "quiz-10",
    question: "일본 도쿄증권거래소(TSE) 상장사들이 결산·배당·자사주 공시를 가장 먼저 올리는 공식 채널은?",
    options: ["DART", "TDnet", "FOMC", "MSCI"],
    answerIndex: 1,
    explanation: "한국은 DART, 미국은 SEC EDGAR, 일본 도쿄증권거래소는 TDnet을 통해 상장사의 공식 적시공시가 발표돼요.",
    relatedTerm: "TDnet",
  },
  {
    id: "quiz-11",
    question: "지난 분기 실적은 좋았는데도 발표 직후 주가가 하락하는 가장 흔한 이유는 무엇일까요?",
    options: [
      "시가총액이 짝수여서",
      "경영진이 제시한 다음 분기 가이던스(전망치)가 시장 기대보다 낮아서",
      "배당수익률이 존재해서",
      "거래량이 늘어나서",
    ],
    answerIndex: 1,
    explanation: "주가는 과거 실적보다 미래 이익을 먼저 반영해요. 직전 분기 실적이 좋아도 다음 분기 가이던스가 기대에 못 미치면 주가가 조정받을 수 있어요.",
    relatedTerm: "가이던스",
  },
  {
    id: "quiz-12",
    question: "회사가 시장에서 자기 주식을 직접 사들여 없애는 '자사주 매입·소각'이 주가에 긍정적인 이유는?",
    options: [
      "전체 주식 수가 줄어 1주당 가치(EPS)가 높아지기 때문에",
      "회사의 부채가 자동으로 사라지기 때문에",
      "공매도가 영구적으로 금지되기 때문에",
      "환율이 자동으로 하락하기 때문에",
    ],
    answerIndex: 0,
    explanation: "자사주를 매입해 소각하면 유통 주식 수가 줄어들어 기존 주주의 지분율과 주당순이익(EPS)이 올라가는 주주환원 효과가 있어요.",
    relatedTerm: "자사주 매입",
  },
  {
    id: "quiz-13",
    question: "미국 연방준비제도(Fed)가 기준금리를 결정하는 정례 회의의 약자는 무엇인가요?",
    options: ["GDP", "FOMC", "ETF", "IPO"],
    answerIndex: 1,
    explanation: "FOMC(연방공개시장위원회)는 연 8회 열리며 미국의 기준금리와 통화정책 방향을 결정해 전 세계 금융시장에 큰 영향을 미쳐요.",
    relatedTerm: "FOMC",
  },
  {
    id: "quiz-14",
    question: "배당을 받을 권리가 사라지는 '배당락일'에 주가가 주로 어떻게 출발하는 경향이 있을까요?",
    options: [
      "배당금만큼 하락해 출발하는 경우가 많다",
      "무조건 상한가로 출발한다",
      "거래가 하루 동안 정지된다",
      "시가총액이 2배가 된다",
    ],
    answerIndex: 0,
    explanation: "배당락일 이후 매수자는 이번 배당을 받을 수 없기 때문에, 이론적으로 주당 배당금만큼 주가가 낮아져 출발하는 경우가 일반적이에요.",
    relatedTerm: "배당락",
  },
  {
    id: "quiz-15",
    question: "일본의 저금리 엔화를 빌려 해외 고수익 자산에 투자하는 전략을 무엇이라고 부를까요?",
    options: ["리밸런싱", "엔캐리 트레이드", "프로그램 매매", "수요예측"],
    answerIndex: 1,
    explanation: "엔캐리 트레이드는 싼 이자로 엔화를 빌려 미국 주식이나 채권 등에 투자하는 전략이에요. 일본 금리가 오르면 이 자금이 회수되며 변동성이 커질 수 있어요.",
    relatedTerm: "엔캐리 트레이드",
  },
  {
    id: "quiz-16",
    question: "현재 주가가 100달러이고 애널리스트 평균 목표주가가 120달러라면, 목표가 괴리율(상승 여력)은?",
    options: ["+10%", "+20%", "-20%", "+120%"],
    answerIndex: 1,
    explanation: "목표가 괴리율은 '(목표주가 - 현재가) ÷ 현재가 × 100'으로 계산해요. (120 - 100) ÷ 100 × 100 = +20%예요.",
    relatedTerm: "괴리율",
  },
];

/**
 * 날짜 문자열(YYYY-MM-DD, 미지정 시 한국 시간 오늘)에 따라 매일 1문제씩 결정론적으로 퀴즈를 순환 반환한다.
 */
export function getDailyQuiz(dateStr?: string): DailyQuiz {
  const targetDate =
    dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
      ? dateStr
      : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

  const [y, m, d] = targetDate.split("-").map(Number);
  const utcDayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const index = ((utcDayNumber % DAILY_QUIZZES.length) + DAILY_QUIZZES.length) % DAILY_QUIZZES.length;
  return DAILY_QUIZZES[index];
}
