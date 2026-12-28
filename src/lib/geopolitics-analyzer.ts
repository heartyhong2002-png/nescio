/**
 * 8개 주요국(US, CN, JP, EU, UK, IN, RU, KR) 정부 정책·지도자 동향·정치 이슈 심층 분석 엔진.
 *
 * 원칙:
 * 1. 제3자 관찰자(국제경제연구소·글로벌 매크로 애널리스트) 관점의 묵직하고 격식 있는 리포트 톤 유지.
 *    ('쩐형' 말투, 반말, 슬랭, 농담, 과도한 이모지 절대 금지)
 * 2. Fact-Only & 출처 명시: 수집된 최신 기사(GeopoliticsNewsItem[])에 근거해 서술하고
 *    언론사/공식 기관명을 source 필드에 명시.
 * 3. 정치적 중립성: 찬반이 갈리는 쟁점은 추진/옹호 측 논거와 우려/반대 측 시각을 균형 있게 병기.
 * 4. 무중단 폴백: Groq(openai/gpt-oss-120b) -> NVIDIA(nemotron-3.5-super-vl-120b-a12b)
 *    -> Gemini(gemini-3.5-flash) -> Gemini Lite(gemini-3.5-flash-lite) -> 룰베이스 리포트.
 * 5. 60분 인메모리 캐시 + 동일 국가 동시 요청 in-flight deduplication.
 *
 * 참고: node --test(tests/geopolitics-analyzer.test.mjs)에서 직접 import되므로
 *       런타임 모듈(./server-env)은 동적 import로 지연 로드한다.
 */

export type CountryKey =
  | "US"
  | "CN"
  | "JP"
  | "EU"
  | "UK"
  | "IN"
  | "RU"
  | "KR"
  | "TW"
  | "ME"
  | "ASEAN"
  | "NA"
  | "LATAM"
  | "AF"
  | "OC"
  | "CA";

export const VALID_GEOPOLITICS_COUNTRIES: readonly CountryKey[] = [
  "US",
  "CN",
  "JP",
  "EU",
  "UK",
  "IN",
  "RU",
  "KR",
  "TW",
  "ME",
  "ASEAN",
  "NA",
  "LATAM",
  "AF",
  "OC",
  "CA",
] as const;

const VALID_COUNTRY_SET = new Set<string>(VALID_GEOPOLITICS_COUNTRIES);

export interface CountryMetadata {
  code: CountryKey;
  nameKo: string;
  nameEn: string;
  centralBank: string;
  defaultIndexName: string;
}

export const COUNTRY_META: Record<CountryKey, CountryMetadata> = {
  US: { code: "US", nameKo: "미국", nameEn: "United States", centralBank: "연방준비제도(Fed)", defaultIndexName: "S&P 500" },
  CN: { code: "CN", nameKo: "중국", nameEn: "China", centralBank: "중국인민은행(PBOC)", defaultIndexName: "상해종합" },
  JP: { code: "JP", nameKo: "일본", nameEn: "Japan", centralBank: "일본은행(BOJ)", defaultIndexName: "니케이 225" },
  EU: { code: "EU", nameKo: "유럽연합", nameEn: "European Union", centralBank: "유럽중앙은행(ECB)", defaultIndexName: "Euro Stoxx 50" },
  UK: { code: "UK", nameKo: "영국", nameEn: "United Kingdom", centralBank: "영란은행(BOE)", defaultIndexName: "FTSE 100" },
  IN: { code: "IN", nameKo: "인도", nameEn: "India", centralBank: "인도중앙은행(RBI)", defaultIndexName: "Nifty 50" },
  RU: { code: "RU", nameKo: "러시아", nameEn: "Russia", centralBank: "러시아중앙은행(CBR)", defaultIndexName: "러시아 증시" },
  KR: { code: "KR", nameKo: "한국", nameEn: "South Korea", centralBank: "한국은행(BOK)", defaultIndexName: "코스피" },
  TW: { code: "TW", nameKo: "대만", nameEn: "Taiwan", centralBank: "대만중앙은행(CBC)", defaultIndexName: "가권지수" },
  ME: { code: "ME", nameKo: "중동·OPEC+", nameEn: "Middle East & OPEC+", centralBank: "OPEC+·주요 산유국", defaultIndexName: "OPEC+·에너지 지표" },
  ASEAN: { code: "ASEAN", nameKo: "아세안", nameEn: "ASEAN", centralBank: "아세안 주요 중앙은행", defaultIndexName: "싱가포르 STI" },
  NA: { code: "NA", nameKo: "북미·USMCA", nameEn: "North America (USMCA)", centralBank: "캐나다은행(BOC)·Banxico", defaultIndexName: "캐나다 TSX" },
  LATAM: { code: "LATAM", nameKo: "중남미", nameEn: "Latin America", centralBank: "브라질중앙은행(BCB)", defaultIndexName: "브라질 보베스파" },
  AF: { code: "AF", nameKo: "아프리카", nameEn: "Africa", centralBank: "남아공중앙은행(SARB)·역내 중앙은행", defaultIndexName: "아프리카 자원·FX 지표" },
  OC: { code: "OC", nameKo: "오세아니아", nameEn: "Oceania", centralBank: "호주중앙은행(RBA)·RBNZ", defaultIndexName: "호주 ASX 200" },
  CA: { code: "CA", nameKo: "중앙아시아", nameEn: "Central Asia", centralBank: "카자흐스탄·우즈베키스탄 중앙은행", defaultIndexName: "중앙아시아 자원·FX 지표" },
};

export interface GeopoliticsMarketSnapshot {
  indexName: string;
  indexValue: number | null;
  indexChangeRate: number | null;
  currency: string;
  fxLabel: string;
  fxValue: string | number | null;
  extraIndicatorLabel?: string;
  extraIndicatorValue?: string | number | null;
  feedNotice?: string;
}

export interface GeopoliticsNewsItem {
  title: string;
  link: string;
  pubDate: string;
  source: string;
  category: "policy" | "leader" | "economy";
  language?: string;
}

export interface GeopoliticsPolicyItem {
  title: string;
  detail: string;
  affectedSectors: string[];
  source: string;
}

export interface GeopoliticsLeadershipItem {
  actorOrIssue: string;
  statusSummary: string;
  balancedContext: string;
  source: string;
}

export interface GeopoliticsSourceItem {
  title: string;
  source: string;
  link: string;
  pubDate: string;
}

export interface GeopoliticsBriefing {
  country: CountryKey;
  headline: string;
  marketOverview: string;
  governmentPolicies: GeopoliticsPolicyItem[];
  leadershipAndPolitics: GeopoliticsLeadershipItem[];
  marketImpact: string[];
  sources: GeopoliticsSourceItem[];
  generatedAt: string;
  analysisSource?: "ai" | "rule";
  provider?: string;
}

export interface AnalyzeGeopoliticsOptions {
  bypassCache?: boolean;
  /** 단위 테스트용 커스텀 LLM 호출기 (실제 네트워크 호출 차단용) */
  llmCaller?: (
    system: string,
    prompt: string,
    country?: CountryKey,
  ) => Promise<{ raw: string; provider: string } | null>;
}

const AI_CACHE_TTL_MS = 60 * 60 * 1000; // 60분 캐시
const RULE_CACHE_TTL_MS = 60 * 1000; // 룰베이스 폴백은 1분만 유지(일시 장애 시 빠른 복구)
const LLM_TIMEOUT_MS = 8_500;
const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const GROQ_QWEN_MODEL = "qwen/qwen3.8-27b";
// Groq 무료 티어의 Qwen3.8-27B는 분당 출력 토큰(OTPM) 한도가 1,000이라 max_tokens를 넘기면 429로 거절된다.
const QWEN_GROQ_MAX_TOKENS = 950;
const DEFAULT_EXAONE_MODEL = "exaone3.5:7.8b";

type ProviderAttempt =
  | { kind: "deepseek"; model: string }
  | { kind: "exaone"; model: string }
  | { kind: "groq"; model: string; reasoningEffort?: "low" | "none"; maxTokens?: number }
  | { kind: "nvidia"; model: string }
  | { kind: "gemini"; model: string };

/**
 * 국가/권역별 최적 모델 라우팅 정책.
 * - CN: DeepSeek(키 설정 시) -> Groq Qwen3.8-27B -> NVIDIA GLM-5.3-Flash -> Groq GPT-OSS-120B -> Gemini
 * - JP: Groq Qwen3.8-27B(CJK·일본어 문맥 우수) -> Gemini Flash -> NVIDIA Nemotron -> Gemini Lite
 * - KR / RU: EXAONE(EXAONE_BASE_URL 또는 OLLAMA_BASE_URL 설정 시) -> Groq GPT-OSS-120B -> NVIDIA Nemotron -> Gemini
 * - 기타(US, EU, UK, IN): Groq GPT-OSS-120B -> NVIDIA Nemotron -> Gemini -> Gemini Lite
 */
export function getCountryProviderChain(
  country: CountryKey,
  groqDefaultModel: string,
  nvidiaDefaultModel: string,
  geminiDefaultModel: string,
): ProviderAttempt[] {
  if (country === "CN") {
    return [
      { kind: "deepseek", model: "deepseek-chat" },
      { kind: "groq", model: GROQ_QWEN_MODEL, reasoningEffort: "none", maxTokens: QWEN_GROQ_MAX_TOKENS },
      { kind: "nvidia", model: "qwen/qwen4-35b-a3b" },
      { kind: "groq", model: groqDefaultModel, reasoningEffort: "low" },
      { kind: "nvidia", model: nvidiaDefaultModel },
      { kind: "gemini", model: geminiDefaultModel },
    ];
  }
  if (country === "JP" || country === "TW") {
    return [
      { kind: "groq", model: GROQ_QWEN_MODEL, reasoningEffort: "none", maxTokens: QWEN_GROQ_MAX_TOKENS },
      { kind: "nvidia", model: nvidiaDefaultModel },
      { kind: "groq", model: groqDefaultModel, reasoningEffort: "low" },
      { kind: "gemini", model: "gemini-3.5-flash-lite" },
      { kind: "gemini", model: geminiDefaultModel },
    ];
  }
  if (country === "KR" || country === "RU") {
    return [
      { kind: "exaone", model: DEFAULT_EXAONE_MODEL },
      { kind: "groq", model: groqDefaultModel, reasoningEffort: "low" },
      { kind: "nvidia", model: nvidiaDefaultModel },
      { kind: "gemini", model: geminiDefaultModel },
      { kind: "gemini", model: "gemini-3.5-flash-lite" },
    ];
  }
  return [
    { kind: "groq", model: groqDefaultModel, reasoningEffort: "low" },
    { kind: "nvidia", model: nvidiaDefaultModel },
    { kind: "gemini", model: geminiDefaultModel },
    { kind: "gemini", model: "gemini-3.5-flash-lite" },
  ];
}

interface CacheEntry {
  value: GeopoliticsBriefing;
  expiresAt: number;
}

const briefingCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<GeopoliticsBriefing>>();

export function clearGeopoliticsCache(): void {
  briefingCache.clear();
  inFlightRequests.clear();
}

export function hasFreshGeopoliticsCache(country: CountryKey): boolean {
  const cached = briefingCache.get(country);
  return Boolean(cached && cached.expiresAt > Date.now());
}

/**
 * 엄격한 국가 코드 화이트리스트 검증 (US, CN, JP, EU, UK, IN, RU, KR).
 */
export function isValidCountryKey(value: unknown): value is CountryKey {
  return typeof value === "string" && VALID_COUNTRY_SET.has(value);
}

/**
 * 쿼리 파라미터를 대문자 정규화한 뒤 화이트리스트에 속하면 CountryKey, 아니면 null을 반환한다.
 */
export function parseCountryKey(raw: string | null | undefined): CountryKey | null {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().toUpperCase();
  return isValidCountryKey(normalized) ? normalized : null;
}

const INFORMAL_TONE_PATTERN =
  /(?:ㅋㅋ|ㅎㅎ|ㅠㅠ|ㅜㅜ|존나|개쩐|쩐형|형이야|형이\s|야!|대박|미쳤|꿀팁|가즈아|떡상|떡락|개미들|솔직히\s*말해서)/;

export function hasInformalTone(text: string): boolean {
  return INFORMAL_TONE_PATTERN.test(text);
}

function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "미집계";
  return value.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
}

function formatChangeRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return "변동폭 미집계";
  return `${rate >= 0 ? "+" : ""}${rate.toFixed(2)}%`;
}

function formatIndicatorValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "미집계";
  if (typeof value === "number") return formatNumber(value);
  return value.trim();
}

function normalizeSources(news: GeopoliticsNewsItem[]): GeopoliticsSourceItem[] {
  const seen = new Set<string>();
  const sources: GeopoliticsSourceItem[] = [];
  for (const item of news) {
    const title = (item.title ?? "").trim();
    if (!title) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push({
      title,
      source: (item.source ?? "").trim() || "외신·공식 보도",
      link: (item.link ?? "").trim(),
      pubDate: (item.pubDate ?? "").trim(),
    });
    if (sources.length >= 12) break;
  }
  return sources;
}

function inferSectorsFromText(text: string, country: CountryKey): string[] {
  const lower = text.toLowerCase();
  const sectors: string[] = [];
  if (/(?:semiconductor|chip|ai|tech|반도체|인공지능|첨단|수출통제)/i.test(lower)) sectors.push("반도체·AI");
  if (/(?:tariff|trade|export|import|관세|무역|수출|공급망)/i.test(lower)) sectors.push("수출·무역");
  if (/(?:oil|gas|energy|brent|원유|에너지|천연가스|전력|원전)/i.test(lower)) sectors.push("에너지·원자재");
  if (/(?:bank|rate|inflation|yield|fed|ecb|boj|pboc|boe|rbi|금리|물가|중앙은행|환율|통화)/i.test(lower)) sectors.push("금융·외환");
  if (/(?:ev|battery|auto|차|배터리|전기차|제조|산업)/i.test(lower)) sectors.push("자동차·2차전지");
  if (/(?:defense|sanction|military|제재|안보|방산|지정학)/i.test(lower)) sectors.push("방산·지정학");

  if (sectors.length === 0) {
    if (country === "RU" || country === "ME" || country === "CA") return ["에너지·원자재", "해운·방산·인플레"];
    if (country === "LATAM" || country === "AF" || country === "OC") return ["원자재·광물·금", "환율·신흥국·수출"];
    if (country === "US" || country === "KR" || country === "TW") return ["반도체·수출주", "금융·외환"];
    if (country === "NA") return ["자동차·니어쇼어링", "관세·에너지"];
    if (country === "ASEAN") return ["공급망·제조업", "수출·외환"];
    return ["거시경제·외환", "주요 수출 산업"];
  }
  return Array.from(new Set(sectors)).slice(0, 3);
}

/**
 * 무중단 룰베이스 지정학·정책 심층 리포트 생성기.
 * 제3자 관찰자 입장의 격식체(~했습니다, ~로 분석됩니다, ~가 주요 변수입니다)만 사용하며,
 * 수집된 뉴스의 출처(source)를 그대로 보존한다.
 */
export function buildRuleBasedGeopoliticsBriefing(
  country: CountryKey,
  snapshot: GeopoliticsMarketSnapshot,
  news: GeopoliticsNewsItem[],
): GeopoliticsBriefing {
  const meta = COUNTRY_META[country];
  const sources = normalizeSources(news);

  const indexText =
    snapshot.indexValue !== null && Number.isFinite(snapshot.indexValue)
      ? `${snapshot.indexName}는 ${formatNumber(snapshot.indexValue)} (${formatChangeRate(snapshot.indexChangeRate)}) 수준을 기록했습니다.`
      : snapshot.feedNotice
        ? `${snapshot.indexName}는 ${snapshot.feedNotice}`
        : `${snapshot.indexName} 실시간 지수 데이터는 현재 집계 중입니다.`;

  const fxText =
    snapshot.fxValue !== null && snapshot.fxValue !== undefined && snapshot.fxValue !== ""
      ? `${snapshot.fxLabel}는 ${formatIndicatorValue(snapshot.fxValue)} 수준에서 형성되었습니다.`
      : `${snapshot.fxLabel} 지표는 최신 고시 기준을 확인 중입니다.`;

  const extraText =
    snapshot.extraIndicatorLabel && snapshot.extraIndicatorValue !== null && snapshot.extraIndicatorValue !== undefined
      ? ` 아울러 ${snapshot.extraIndicatorLabel}는 ${formatIndicatorValue(snapshot.extraIndicatorValue)}로 파악됩니다.`
      : "";

  const marketOverview = `${meta.nameKo}(${meta.nameEn}) 금융시장은 ${indexText} ${fxText}${extraText} 정책 당국과 ${meta.centralBank}의 스탠스 변화가 자산 가격의 핵심 변수로 작용하고 있습니다.`;

  const policyNews = news.filter((item) => item.category === "policy");
  const leaderNews = news.filter((item) => item.category === "leader");
  const economyNews = news.filter((item) => item.category === "economy");

  const pickedPolicies = [...policyNews, ...economyNews].slice(0, 3);
  const governmentPolicies: GeopoliticsPolicyItem[] =
    pickedPolicies.length > 0
      ? pickedPolicies.slice(0, 2).map((item) => ({
          title: item.title,
          detail: `${item.source || "외신"} 보도에 따르면 ${meta.nameKo} 정부의 경제·산업 정책 의제와 관련해 "${item.title}" 사안이 부각되고 있습니다. 세부 집행 강도와 대외 통상 파급 여부를 지속 점검할 필요가 있습니다.`,
          affectedSectors: inferSectorsFromText(item.title, country),
          source: item.source || "외신·공식 보도",
        }))
      : [
          {
            title: `${meta.nameKo} 주요 경제·산업 정책 기조 점검`,
            detail: `현재 시점에서 신규 수집된 ${meta.nameKo} 정책 관련 속보가 제한적입니다. ${meta.centralBank} 및 재정 당국의 공식 발표 일정을 중심으로 정책 방향성을 확인하는 구간으로 분석됩니다.`,
            affectedSectors: inferSectorsFromText("", country),
            source: "공식 지표 종합",
          },
        ];

  const pickedLeaders = [...leaderNews, ...economyNews.slice(2), ...policyNews.slice(2)].slice(0, 3);
  const leadershipAndPolitics: GeopoliticsLeadershipItem[] =
    pickedLeaders.length > 0
      ? pickedLeaders.slice(0, 2).map((item) => ({
          actorOrIssue: item.title,
          statusSummary: `${item.source || "외신"} 보도를 통해 ${meta.nameKo} 지도부 및 ${meta.centralBank}·정치권과 맞물린 핵심 의제로 "${item.title}" 동향이 확인되었습니다.`,
          balancedContext: `정책 추진·옹호 측에서는 대내외 경제 안정과 전략적 이익 확보를 강조하는 반면, 우려·반대 측에서는 재정 부담 확대와 통상·금융 변동성 심화 가능성을 경계하는 시각이 병존합니다.`,
          source: item.source || "외신·공식 보도",
        }))
      : [
          {
            actorOrIssue: `${meta.nameKo} 정책 결정 기구 및 정치 일정 동향`,
            detail: undefined,
            statusSummary: `수집된 최신 기사 수가 제한되어 ${meta.nameKo} 지도부 및 ${meta.centralBank}의 공식 발표 일정과 주요 거시 지표를 중심으로 현황을 관찰하고 있습니다.`,
            balancedContext: `경기 부양 및 성장 우선 기조를 지지하는 입장과 물가·재정 건전성 및 대외 리스크 관리를 우선시하는 입장이 균형을 이루며 향후 정책 경로의 주요 변수로 작용합니다.`,
            source: "공식 지표 종합",
          },
        ].map(({ actorOrIssue, statusSummary, balancedContext, source }) => ({
          actorOrIssue,
          statusSummary,
          balancedContext,
          source,
        }));

  const topHeadlineSource = news[0]?.source ? ` (${news[0].source})` : "";
  const headline = news[0]?.title
    ? `${meta.nameKo} 정세는 '${news[0].title}'${topHeadlineSource} 등 정책·거시 변수를 중심으로 금융시장에 영향을 미치고 있습니다.`
    : `${meta.nameKo} 금융시장은 ${meta.centralBank} 통화정책과 주요 정부 정책 기조를 주시하며 방향성을 탐색하고 있습니다.`;

  const marketImpact: string[] = [
    `환율·금리 경로: ${meta.nameKo}의 ${snapshot.fxLabel}(${formatIndicatorValue(snapshot.fxValue)}) 흐름과 ${meta.centralBank} 정책 기대가 글로벌 자금 이동 및 원/달러 환율 변동성의 주요 변수입니다.`,
    `한국 증시 및 수출 산업: 반도체·자동차·2차전지 등 한국 주력 수출 업종은 ${meta.nameKo}의 통상·산업 정책과 수요 전망 변화에 민감하게 반응할 것으로 분석됩니다.`,
    `원자재·공급망 리스크: 에너지 및 핵심 원자재 가격과 대외 제재·관세 이슈의 전개 속도가 글로벌 인플레이션 경로와 섹터별 수익성에 구조적 영향을 미칠 전망입니다.`,
  ];

  return {
    country,
    headline,
    marketOverview,
    governmentPolicies,
    leadershipAndPolitics,
    marketImpact,
    sources,
    generatedAt: new Date().toISOString(),
    analysisSource: "rule",
    provider: "rule-based",
  };
}

const GEOPOLITICS_SYSTEM_PROMPT = [
  "당신은 국제경제연구소 소속 글로벌 매크로·지정학 수석 애널리스트입니다.",
  "제공된 국가의 시장 지표와 최신 기사 목록만을 근거로, 제3자 관찰자 입장의 묵직하고 격식 있는 한국어 심층 리포트를 JSON으로 작성하세요.",
  "",
  "[절대 준수 원칙]",
  "1. 톤앤매너: 격식 있는 한국어 보고서 어조('~했습니다', '~로 분석됩니다', '~가 주요 변수입니다')만 사용하세요. 반말, 슬랭('ㅋㅋ', '존나', '대박' 등), 농담, 이모지, '쩐형' 캐릭터 말투를 일절 금지합니다.",
  "2. 사실 기반(Fact-Only) & 출처 명시: 지도자 이름·직책·최근 행보와 정부 정책은 반드시 입력된 기사 목록에 명시된 사실만 서술하세요. 입력 기사에 없는 현직 지도자나 과거 정책을 자체 기억으로 추측하거나, 기사에 명시되지 않은 직함('전 대통령' 등)을 임의로 덧붙이지 마세요. 각 항목의 source 필드에는 반드시 입력 기사의 언론사명(예: Reuters, Bloomberg, 연합뉴스)을 정확히 표기하세요.",
  "3. 정치적 중립성·균형 서술: 특정 지도자·정당·국가를 우호적/비판적으로 평가하거나 순위를 매기지 마세요. 찬반이 갈리는 쟁점은 leadershipAndPolitics의 balancedContext 필드에 '추진/옹호 측 논거'와 '우려/반대 측 시각'을 제3자 시점에서 나란히 서술하세요.",
  "4. 시장 파급 경로: marketImpact 배열은 정확히 3개의 문장으로 구성하며, 한국 증시 및 글로벌 주요 섹터(반도체, 2차전지, 에너지, 수출주, 환율 등)에 미치는 구조적 파급 경로만 냉정하게 정리하세요.",
  "5. 모든 출력 텍스트는 한자('向' 등)를 섞지 않은 자연스러운 한국어로 작성하세요(외국어 기사 제목을 인용하거나 요약할 때도 한국어로 번역·정리하고, source 언론사명은 원문 그대로 유지).",
  "",
  "[출력 JSON 스키마]",
  "{",
  '  "headline": "묵직한 1문장 핵심 요약",',
  '  "marketOverview": "현재 지수·환율·금리/원자재 흐름이 반영하는 시장 맥락 (2~3문장)",',
  '  "governmentPolicies": [',
  '    { "title": "정책 제목", "detail": "사실 중심 상세 요약 (2문장)", "affectedSectors": ["관련 섹터1", "관련 섹터2"], "source": "언론사명" }',
  "  ],",
  '  "leadershipAndPolitics": [',
  '    { "actorOrIssue": "지도자·중앙은행 또는 핵심 정치 쟁점", "statusSummary": "기사에 근거한 현황 요약 (1~2문장)", "balancedContext": "추진/옹호 측 논거 vs 우려/반대 측 시각을 균형 있게 서술 (2문장)", "source": "언론사명" }',
  "  ],",
  '  "marketImpact": ["파급 경로 1", "파급 경로 2", "파급 경로 3"]',
  "}",
].join("\n");

function buildUserPrompt(
  country: CountryKey,
  snapshot: GeopoliticsMarketSnapshot,
  news: GeopoliticsNewsItem[],
): string {
  const meta = COUNTRY_META[country];
  const lines: string[] = [
    `[대상 국가/권역] ${meta.nameKo} (${meta.nameEn}, 코드: ${country}) / 중앙은행: ${meta.centralBank}`,
    `[시장 스냅샷]`,
    `- 대표 지수: ${snapshot.indexName} = ${snapshot.indexValue !== null ? `${formatNumber(snapshot.indexValue)} (${formatChangeRate(snapshot.indexChangeRate)})` : "미제공"}`,
    `- 통화/환율: ${snapshot.fxLabel} = ${formatIndicatorValue(snapshot.fxValue)} (통화: ${snapshot.currency})`,
  ];
  if (snapshot.extraIndicatorLabel) {
    lines.push(`- 보조 지표: ${snapshot.extraIndicatorLabel} = ${formatIndicatorValue(snapshot.extraIndicatorValue)}`);
  }
  if (snapshot.feedNotice) {
    lines.push(`- 데이터 유의사항: ${snapshot.feedNotice}`);
  }

  lines.push("", `[수집된 최신 기사 목록 (${Math.min(news.length, 14)}건 — 이 기사들에 근거해 사실만 작성할 것)]`);
  if (news.length === 0) {
    lines.push("- (수집된 기사 없음: 추측하지 말고 시장 지표 중심으로 보수적 현황 요약만 작성)");
  } else {
    news.slice(0, 14).forEach((item, idx) => {
      lines.push(
        `${idx + 1}. [${item.category}] [${item.source || "외신"}] ${item.title}${item.pubDate ? ` (${item.pubDate})` : ""}`,
      );
    });
  }

  lines.push(
    "",
    "위 자료만을 바탕으로 governmentPolicies 2~3건, leadershipAndPolitics 2~3건, marketImpact 정확히 3문장을 포함한 JSON 객체를 출력하세요.",
  );
  return lines.join("\n");
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // 중괄호 구간만 재추출 시도
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        const parsed = JSON.parse(cleaned.slice(first, last + 1)) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function coerceAiBriefing(
  raw: string,
  country: CountryKey,
  snapshot: GeopoliticsMarketSnapshot,
  news: GeopoliticsNewsItem[],
  provider: string,
): GeopoliticsBriefing | null {
  const parsed = extractJsonObject(raw);
  if (!parsed) return null;

  const fallback = buildRuleBasedGeopoliticsBriefing(country, snapshot, news);
  const headline = typeof parsed.headline === "string" && parsed.headline.trim() ? parsed.headline.trim() : "";
  const marketOverview =
    typeof parsed.marketOverview === "string" && parsed.marketOverview.trim() ? parsed.marketOverview.trim() : "";

  if (!headline || !marketOverview) return null;

  const rawPolicies = Array.isArray(parsed.governmentPolicies) ? parsed.governmentPolicies : [];
  const governmentPolicies: GeopoliticsPolicyItem[] = rawPolicies
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .slice(0, 3)
    .map((item) => ({
      title: typeof item.title === "string" ? item.title.trim() : "",
      detail: typeof item.detail === "string" ? item.detail.trim() : "",
      affectedSectors: Array.isArray(item.affectedSectors)
        ? item.affectedSectors
            .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
            .map((s) => s.trim())
            .slice(0, 4)
        : [],
      source: typeof item.source === "string" && item.source.trim() ? item.source.trim() : "외신 종합",
    }))
    .filter((item) => item.title.length > 0 && item.detail.length > 0);

  const rawLeadership = Array.isArray(parsed.leadershipAndPolitics) ? parsed.leadershipAndPolitics : [];
  const leadershipAndPolitics: GeopoliticsLeadershipItem[] = rawLeadership
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .slice(0, 3)
    .map((item) => ({
      actorOrIssue: typeof item.actorOrIssue === "string" ? item.actorOrIssue.trim() : "",
      statusSummary: typeof item.statusSummary === "string" ? item.statusSummary.trim() : "",
      balancedContext: typeof item.balancedContext === "string" ? item.balancedContext.trim() : "",
      source: typeof item.source === "string" && item.source.trim() ? item.source.trim() : "외신 종합",
    }))
    .filter((item) => item.actorOrIssue.length > 0 && item.statusSummary.length > 0);

  const rawImpact = Array.isArray(parsed.marketImpact)
    ? parsed.marketImpact
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 3)
    : [];

  const combinedText = [
    headline,
    marketOverview,
    ...governmentPolicies.flatMap((p) => [p.title, p.detail]),
    ...leadershipAndPolitics.flatMap((l) => [l.actorOrIssue, l.statusSummary, l.balancedContext]),
    ...rawImpact,
  ].join(" ");

  // 비격식/슬랭 톤이 섞였으면 응답을 폐기하고 다음 폴백으로 넘긴다.
  if (hasInformalTone(combinedText)) {
    return null;
  }

  return {
    country,
    headline,
    marketOverview,
    governmentPolicies: governmentPolicies.length > 0 ? governmentPolicies : fallback.governmentPolicies,
    leadershipAndPolitics: leadershipAndPolitics.length > 0 ? leadershipAndPolitics : fallback.leadershipAndPolitics,
    marketImpact: rawImpact.length >= 2 ? rawImpact : fallback.marketImpact,
    sources: normalizeSources(news),
    generatedAt: new Date().toISOString(),
    analysisSource: "ai",
    provider,
  };
}

async function loadServerEnv(): Promise<typeof import("./server-env")> {
  try {
    return await import("./server-env");
  } catch {
    const tsSpec = "./server-env" + ".ts";
    return (await import(/* webpackIgnore: true */ tsSpec)) as typeof import("./server-env");
  }
}

async function callOpenAiCompatibleJson(params: {
  url: string;
  apiKey?: string;
  model: string;
  system: string;
  prompt: string;
  maxTokens?: number;
  extraBody?: Record<string, unknown>;
}): Promise<string | null> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (params.apiKey) headers.Authorization = `Bearer ${params.apiKey}`;
  const res = await fetch(params.url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: params.model,
      temperature: 0.2,
      max_tokens: params.maxTokens ?? 1800,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: params.system },
        { role: "user", content: params.prompt },
      ],
      ...(params.extraBody ?? {}),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
  });
  if (!res.ok) {
    console.warn(`[geopolitics-analyzer] ${params.model} HTTP ${res.status} -> 다음 폴백`);
    return null;
  }
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = json.choices?.[0]?.message?.content || null;
  // 토큰 한도로 잘린 불완전 JSON은 다음 모델로 넘긴다.
  return content && extractJsonObject(content) ? content : null;
}

async function callGeopoliticsLlmChain(
  system: string,
  prompt: string,
  country: CountryKey = "US",
): Promise<{ raw: string; provider: string } | null> {
  const { serverEnv, resolveGroqModel, resolveGeminiModel } = await loadServerEnv();

  const groqDefault = resolveGroqModel();
  const configuredNvidia = serverEnv("NVIDIA_MODEL");
  const nvidiaDefault =
    !configuredNvidia || configuredNvidia === "nvidia/nemotron-3-super-120b-a12b"
      ? DEFAULT_NVIDIA_MODEL
      : configuredNvidia;
  const geminiDefault = resolveGeminiModel();

  const chain = getCountryProviderChain(country, groqDefault, nvidiaDefault, geminiDefault);

  for (const attempt of chain) {
    try {
      if (attempt.kind === "deepseek") {
        const deepseekKey = serverEnv("DEEPSEEK_API_KEY");
        if (!deepseekKey) continue;
        const content = await callOpenAiCompatibleJson({
          url: "https://api.deepseek.com/v1/chat/completions",
          apiKey: deepseekKey,
          model: serverEnv("DEEPSEEK_MODEL") || attempt.model,
          system,
          prompt,
        });
        if (content) return { raw: content, provider: `deepseek:${serverEnv("DEEPSEEK_MODEL") || attempt.model}` };
      } else if (attempt.kind === "exaone") {
        const exaoneBase = serverEnv("EXAONE_BASE_URL")?.trim().replace(/\/+$/, "");
        const exaoneKey = serverEnv("EXAONE_API_KEY");
        const ollamaBase = serverEnv("OLLAMA_BASE_URL")?.trim().replace(/\/+$/, "");
        const model = serverEnv("EXAONE_MODEL")?.trim() || attempt.model;

        if (exaoneBase) {
          const content = await callOpenAiCompatibleJson({
            url: `${exaoneBase}/v1/chat/completions`,
            apiKey: exaoneKey || undefined,
            model,
            system,
            prompt,
          });
          if (content) return { raw: content, provider: `exaone:${model}` };
        } else if (ollamaBase && serverEnv("EXAONE_MODEL")?.trim()) {
          const content = await callOpenAiCompatibleJson({
            url: `${ollamaBase}/v1/chat/completions`,
            model,
            system,
            prompt,
          });
          if (content) return { raw: content, provider: `ollama-exaone:${model}` };
        }
      } else if (attempt.kind === "groq") {
        const groqKey = serverEnv("GROQ_API_KEY");
        if (!groqKey) continue;
        const extraBody = attempt.reasoningEffort ? { reasoning_effort: attempt.reasoningEffort } : {};
        const content = await callOpenAiCompatibleJson({
          url: "https://api.groq.com/openai/v1/chat/completions",
          apiKey: groqKey,
          model: attempt.model,
          system,
          prompt,
          maxTokens: attempt.maxTokens,
          extraBody,
        });
        if (content) return { raw: content, provider: `groq:${attempt.model}` };
      } else if (attempt.kind === "nvidia") {
        const nvidiaKey = serverEnv("NVIDIA_API_KEY");
        if (!nvidiaKey) continue;
        const content = await callOpenAiCompatibleJson({
          url: "https://integrate.api.nvidia.com/v1/chat/completions",
          apiKey: nvidiaKey,
          model: attempt.model,
          system,
          prompt,
          extraBody: { chat_template_kwargs: { enable_thinking: false } },
        });
        if (content) return { raw: content, provider: `nvidia:${attempt.model}` };
      } else if (attempt.kind === "gemini") {
        const geminiKey = serverEnv("GEMINI_API_KEY");
        if (!geminiKey) continue;
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${attempt.model}:generateContent`,
          {
            method: "POST",
            headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: system }] },
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.2,
                thinkingConfig: { thinkingLevel: "low" },
                maxOutputTokens: 1800,
                responseMimeType: "application/json",
              },
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
          },
        );
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const content = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
          if (content) return { raw: content, provider: `gemini:${attempt.model}` };
        }
      }
    } catch (err) {
      console.warn(
        `[geopolitics-analyzer] ${country} ${attempt.kind}(${attempt.model}) 실패 -> 다음 폴백:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  return null;
}

/**
 * 8개국 지정학·정부정책·지도자 동향 심층 분석 메인 함수.
 * - 60분 인메모리 캐시(AI 결과) 및 동일 국가 동시 요청 in-flight deduplication 적용.
 * - 모든 LLM 실패 시에도 격식 있는 룰베이스 리포트를 반환해 무중단 응답을 보장한다.
 */
export async function analyzeGeopolitics(
  country: CountryKey,
  snapshot: GeopoliticsMarketSnapshot,
  news: GeopoliticsNewsItem[],
  options?: AnalyzeGeopoliticsOptions,
): Promise<GeopoliticsBriefing> {
  const bypassCache = options?.bypassCache ?? false;
  const cacheKey = country;
  const now = Date.now();

  if (!bypassCache) {
    const cached = briefingCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    const pending = inFlightRequests.get(cacheKey);
    if (pending) {
      return pending;
    }
  }

  const run = async (): Promise<GeopoliticsBriefing> => {
    const prompt = buildUserPrompt(country, snapshot, news);
    const caller = options?.llmCaller ?? callGeopoliticsLlmChain;

    try {
      const llmResult = await caller(GEOPOLITICS_SYSTEM_PROMPT, prompt, country);
      if (llmResult?.raw) {
        const coerced = coerceAiBriefing(llmResult.raw, country, snapshot, news, llmResult.provider);
        if (coerced) {
          if (!bypassCache) {
            briefingCache.set(cacheKey, { value: coerced, expiresAt: Date.now() + AI_CACHE_TTL_MS });
          }
          return coerced;
        }
      }
    } catch (err) {
      console.warn("[geopolitics-analyzer] AI 분석 예외 -> 룰베이스 폴백:", err instanceof Error ? err.message : err);
    }

    const fallback = buildRuleBasedGeopoliticsBriefing(country, snapshot, news);
    if (!bypassCache) {
      briefingCache.set(cacheKey, { value: fallback, expiresAt: Date.now() + RULE_CACHE_TTL_MS });
    }
    return fallback;
  };

  const promise = run().finally(() => {
    if (!bypassCache && inFlightRequests.get(cacheKey) === promise) {
      inFlightRequests.delete(cacheKey);
    }
  });

  if (!bypassCache) {
    inFlightRequests.set(cacheKey, promise);
  }

  return promise;
}
