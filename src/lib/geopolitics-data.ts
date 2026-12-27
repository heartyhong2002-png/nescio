import YahooFinance from "yahoo-finance2";
import { fetchLatestExchangeRates } from "./exim";
import {
  COUNTRY_KEYS,
  GEOPOLITICS_COUNTRY_META,
  RUSSIA_FEED_NOTICE,
  buildAfricaMarketSnapshot,
  buildCentralAsiaMarketSnapshot,
  buildMiddleEastMarketSnapshot,
  buildRussiaMarketSnapshot,
  dedupeGeopoliticsNews,
  normalizeCountryKey,
  parseGoogleNewsRssItems,
  type CountryKey,
  type DedupeGeopoliticsOptions,
  type GeopoliticsBriefing,
  type GeopoliticsBriefingSource,
  type GeopoliticsCountryMeta,
  type GeopoliticsMarketSnapshot,
  type GeopoliticsNewsCategory,
  type GeopoliticsNewsItem,
} from "./geopolitics-types";
import { fetchNaverDomesticIndices } from "./naver-stock";
import { buildThinkTankReportQuery } from "./research-papers";
import { fetchDomesticIndicesYahooFallback } from "./overseas-indices";
import type { ExchangeRate, MarketIndex } from "./types";

export {
  COUNTRY_KEYS,
  GEOPOLITICS_COUNTRY_META,
  RUSSIA_FEED_NOTICE,
  buildAfricaMarketSnapshot,
  buildCentralAsiaMarketSnapshot,
  buildMiddleEastMarketSnapshot,
  buildRussiaMarketSnapshot,
  dedupeGeopoliticsNews,
  normalizeCountryKey,
  parseGoogleNewsRssItems,
};
export type {
  CountryKey,
  DedupeGeopoliticsOptions,
  GeopoliticsBriefing,
  GeopoliticsBriefingSource,
  GeopoliticsCountryMeta,
  GeopoliticsMarketSnapshot,
  GeopoliticsNewsCategory,
  GeopoliticsNewsItem,
};

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const REQUEST_TIMEOUT_MS = 4_500;
const SNAPSHOT_CACHE_TTL_MS = 5 * 60_000;
const NEWS_CACHE_TTL_MS = 30 * 60_000;
const GOOGLE_NEWS_RSS = "https://news.google.com/rss/search";

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
  Accept: "application/rss+xml, application/xml, text/xml, */*",
};

const SNAPSHOT_CACHE = new Map<CountryKey, { data: GeopoliticsMarketSnapshot; expiresAt: number }>();
const SNAPSHOT_IN_FLIGHT = new Map<CountryKey, Promise<GeopoliticsMarketSnapshot>>();

const NEWS_CACHE = new Map<string, { data: GeopoliticsNewsItem[]; expiresAt: number }>();
const NEWS_IN_FLIGHT = new Map<string, Promise<GeopoliticsNewsItem[]>>();
let eximInFlight: Promise<ExchangeRate[]> | null = null;

type SimpleQuote = {
  value: number;
  changeRate: number | null;
  asOf: string;
};

function withTimeout<T>(promise: Promise<T>, label: string, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 시간 초과 (${ms}ms)`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function fetchYahooQuoteValue(symbol: string | null | undefined): Promise<SimpleQuote | null> {
  if (!symbol) return null;
  try {
    const quote = await withTimeout(yahooFinance.quote(symbol), `Yahoo ${symbol}`);
    const value = finiteOrNull(quote?.regularMarketPrice);
    if (value === null || value <= 0) return null;

    const directRate = finiteOrNull(quote?.regularMarketChangePercent);
    const prevClose = finiteOrNull(quote?.regularMarketPreviousClose);
    const computedRate =
      directRate ?? (prevClose && prevClose > 0 ? ((value - prevClose) / prevClose) * 100 : null);

    const asOf = quote?.regularMarketTime
      ? new Date(quote.regularMarketTime).toISOString()
      : new Date().toISOString();

    return { value, changeRate: computedRate, asOf };
  } catch {
    return null;
  }
}

async function fetchEximRatesSafe(): Promise<ExchangeRate[]> {
  if (eximInFlight) return eximInFlight;
  eximInFlight = (async () => {
    try {
      const res = await withTimeout(fetchLatestExchangeRates(), "수출입은행 환율");
      return Array.isArray(res?.rates) ? res.rates : [];
    } catch {
      return [];
    }
  })().finally(() => {
    eximInFlight = null;
  });
  return eximInFlight;
}

function findEximRate(rates: ExchangeRate[], code: "USD" | "CNH" | "JPY" | "EUR" | "GBP"): number | null {
  const row = rates.find((item) => item.code === code) ?? (code === "CNH" ? rates.find((item) => item.code === "CNY") : undefined);
  return row && Number.isFinite(row.rate) && row.rate > 0 ? row.rate : null;
}

async function fetchDomesticKrSnapshot(eximRates: ExchangeRate[]): Promise<GeopoliticsMarketSnapshot> {
  const meta = GEOPOLITICS_COUNTRY_META.KR;
  const byName = new Map<string, MarketIndex>();

  const naverResult = await Promise.allSettled([withTimeout(fetchNaverDomesticIndices(), "네이버 국내지수")]);
  if (naverResult[0].status === "fulfilled") {
    for (const item of naverResult[0].value) {
      if (item.name === "코스피" || item.name === "코스닥") {
        byName.set(item.name, item);
      }
    }
  }

  const missing = (["코스피", "코스닥"] as const).filter((name) => !byName.has(name));
  if (missing.length > 0) {
    try {
      const yahooItems = await withTimeout(fetchDomesticIndicesYahooFallback([...missing]), "Yahoo 국내지수");
      for (const item of yahooItems) {
        if (!byName.has(item.name)) {
          byName.set(item.name, item);
        }
      }
    } catch {
      // 국내 보조 지수 실패 시 부분 결과로 진행
    }
  }

  const kospi = byName.get("코스피") ?? null;
  const kosdaq = byName.get("코스닥") ?? null;

  const eximUsd = findEximRate(eximRates, "USD");
  const yahooUsd = await fetchYahooQuoteValue("KRW=X");
  const fxValue = eximUsd ?? yahooUsd?.value ?? null;

  const sources = new Set<string>();
  if (kospi?.source) sources.add(kospi.source === "Naver" ? "네이버 금융" : kospi.source);
  if (eximUsd !== null) sources.add("수출입은행");
  else if (yahooUsd !== null) sources.add("Yahoo Finance FX");

  return {
    country: "KR",
    countryName: meta.nameKo,
    flag: meta.flag,
    indexName: meta.indexName,
    indexValue: kospi?.close ?? null,
    indexChangeRate: kospi?.changeRate ?? null,
    secondaryIndexName: kosdaq ? "코스닥" : null,
    secondaryIndexValue: kosdaq?.close ?? null,
    secondaryIndexChangeRate: kosdaq?.changeRate ?? null,
    currency: meta.currency,
    fxLabel: "USD/KRW",
    fxValue,
    fxChangeRate: yahooUsd?.changeRate ?? null,
    asOf: kospi?.asOf ?? yahooUsd?.asOf ?? new Date().toISOString(),
    source: sources.size > 0 ? [...sources].join(" · ") : "데이터 연결 대기",
  };
}

async function fetchCountrySnapshotUncached(country: CountryKey): Promise<GeopoliticsMarketSnapshot> {
  const meta = GEOPOLITICS_COUNTRY_META[country];
  const eximRates =
    country === "KR" || country === "US" || country === "CN" || country === "JP" || country === "EU" || country === "UK"
      ? await fetchEximRatesSafe()
      : [];

  if (country === "KR") {
    return fetchDomesticKrSnapshot(eximRates);
  }

  if (country === "AF") {
    const [zarQuote, goldQuote, brentQuote] = await Promise.all([
      fetchYahooQuoteValue("ZAR=X"),
      fetchYahooQuoteValue("GC=F"),
      fetchYahooQuoteValue("BZ=F"),
    ]);

    return buildAfricaMarketSnapshot({
      zarFxValue: zarQuote?.value ?? null,
      zarFxChangeRate: zarQuote?.changeRate ?? null,
      goldPrice: goldQuote?.value ?? null,
      goldChangeRate: goldQuote?.changeRate ?? null,
      brentPrice: brentQuote?.value ?? null,
      brentChangeRate: brentQuote?.changeRate ?? null,
      asOf: goldQuote?.asOf ?? zarQuote?.asOf ?? new Date().toISOString(),
    });
  }

  if (country === "CA") {
    const [kztQuote, brentQuote, goldQuote] = await Promise.all([
      fetchYahooQuoteValue("KZT=X"),
      fetchYahooQuoteValue("BZ=F"),
      fetchYahooQuoteValue("GC=F"),
    ]);

    return buildCentralAsiaMarketSnapshot({
      kztFxValue: kztQuote?.value ?? null,
      kztFxChangeRate: kztQuote?.changeRate ?? null,
      brentPrice: brentQuote?.value ?? null,
      brentChangeRate: brentQuote?.changeRate ?? null,
      goldPrice: goldQuote?.value ?? null,
      goldChangeRate: goldQuote?.changeRate ?? null,
      asOf: brentQuote?.asOf ?? kztQuote?.asOf ?? new Date().toISOString(),
    });
  }

  if (country === "ME") {
    const [brentQuote, wtiQuote, goldQuote] = await Promise.all([
      fetchYahooQuoteValue("BZ=F"),
      fetchYahooQuoteValue("CL=F"),
      fetchYahooQuoteValue("GC=F"),
    ]);

    return buildMiddleEastMarketSnapshot({
      brentPrice: brentQuote?.value ?? null,
      brentChangeRate: brentQuote?.changeRate ?? null,
      wtiPrice: wtiQuote?.value ?? null,
      wtiChangeRate: wtiQuote?.changeRate ?? null,
      goldPrice: goldQuote?.value ?? null,
      goldChangeRate: goldQuote?.changeRate ?? null,
      asOf: brentQuote?.asOf ?? wtiQuote?.asOf ?? new Date().toISOString(),
    });
  }

  if (country === "RU") {
    const [rubQuote, brentQuote, ngQuote] = await Promise.all([
      fetchYahooQuoteValue("RUB=X"),
      fetchYahooQuoteValue("BZ=F"),
      fetchYahooQuoteValue("NG=F"),
    ]);

    return buildRussiaMarketSnapshot({
      rubFxValue: rubQuote?.value ?? null,
      rubFxChangeRate: rubQuote?.changeRate ?? null,
      brentPrice: brentQuote?.value ?? null,
      brentChangeRate: brentQuote?.changeRate ?? null,
      naturalGasPrice: ngQuote?.value ?? null,
      naturalGasChangeRate: ngQuote?.changeRate ?? null,
      asOf: brentQuote?.asOf ?? rubQuote?.asOf ?? new Date().toISOString(),
    });
  }

  const [primaryQuote, secondaryQuote, fxQuote, extraQuote] = await Promise.all([
    fetchYahooQuoteValue(meta.indexTicker),
    fetchYahooQuoteValue(meta.secondaryIndexTicker),
    fetchYahooQuoteValue(meta.fxTicker),
    fetchYahooQuoteValue(meta.extraIndicatorTicker),
  ]);

  let fxLabel = meta.fxLabel;
  let fxValue: number | null = fxQuote?.value ?? null;
  const fxChangeRate: number | null = fxQuote?.changeRate ?? null;
  let extraLabel: string | null = meta.extraIndicatorLabel ?? null;
  let extraValue: number | null = extraQuote?.value ?? null;
  let extraUnit: string | null = meta.extraIndicatorUnit ?? null;
  let extraChangeRate: number | null = extraQuote?.changeRate ?? null;

  const sources = new Set<string>();
  if (primaryQuote || fxQuote || extraQuote) {
    sources.add("Yahoo Finance");
  }

  if (meta.eximCode) {
    const eximRate = findEximRate(eximRates, meta.eximCode);
    if (eximRate !== null) {
      sources.add("수출입은행");
      if (country === "EU" || country === "UK") {
        // 유럽·영국은 EURUSD=X / GBPUSD=X 를 주 환율로 유지하고, 원화 환율을 보조 지표로 병행 표시
        if (!extraLabel) {
          extraLabel = `${meta.eximCode}/KRW`;
          extraValue = eximRate;
          extraUnit = "KRW";
          extraChangeRate = null;
        }
      } else {
        fxValue = eximRate;
        fxLabel = meta.fxLabel;
      }
    } else if (country === "CN" && fxQuote !== null) {
      fxLabel = "USD/CNY";
    } else if (country === "JP" && fxQuote !== null) {
      fxLabel = "USD/JPY";
    }
  }

  return {
    country,
    countryName: meta.nameKo,
    flag: meta.flag,
    indexName: meta.indexName,
    indexValue: primaryQuote?.value ?? null,
    indexChangeRate: primaryQuote?.changeRate ?? null,
    secondaryIndexName: secondaryQuote ? meta.secondaryIndexName ?? null : null,
    secondaryIndexValue: secondaryQuote?.value ?? null,
    secondaryIndexChangeRate: secondaryQuote?.changeRate ?? null,
    currency: meta.currency,
    fxLabel,
    fxValue,
    fxChangeRate,
    extraIndicatorLabel: extraValue !== null && extraLabel ? extraLabel : undefined,
    extraIndicatorValue: extraValue !== null ? extraValue : undefined,
    extraIndicatorUnit: extraValue !== null && extraUnit ? extraUnit : undefined,
    extraIndicatorChangeRate: extraValue !== null ? extraChangeRate : undefined,
    feedNotice: undefined,
    asOf: primaryQuote?.asOf ?? fxQuote?.asOf ?? new Date().toISOString(),
    source: sources.size > 0 ? [...sources].join(" · ") : "데이터 연결 대기",
  };
}

/**
 * 8개 주요국(US, CN, JP, EU, UK, IN, RU, KR) 시장 스냅샷(대표지수·환율·보조 거시지표)을 조회한다.
 * - 5분 인메모리 캐시 + 동시 요청 중복 제거(in-flight deduplication)
 * - 러시아(RU)는 Yahoo 지수 미제공이므로 임의 수치를 생성하지 않고 indexValue: null + feedNotice 반환
 */
export async function fetchCountryMarketSnapshot(country: CountryKey): Promise<GeopoliticsMarketSnapshot> {
  const now = Date.now();
  const cached = SNAPSHOT_CACHE.get(country);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const pending = SNAPSHOT_IN_FLIGHT.get(country);
  if (pending) return pending;

  const task = fetchCountrySnapshotUncached(country)
    .then((snapshot) => {
      SNAPSHOT_CACHE.set(country, {
        data: snapshot,
        expiresAt: Date.now() + SNAPSHOT_CACHE_TTL_MS,
      });
      return snapshot;
    })
    .finally(() => {
      SNAPSHOT_IN_FLIGHT.delete(country);
    });

  SNAPSHOT_IN_FLIGHT.set(country, task);
  return task;
}

/** 8개 주요국 전체 시장 스냅샷을 병렬로 조회한다. */
export async function fetchAllCountriesMarketSnapshots(): Promise<Record<CountryKey, GeopoliticsMarketSnapshot>> {
  const entries = await Promise.all(
    COUNTRY_KEYS.map(async (key) => [key, await fetchCountryMarketSnapshot(key)] as const),
  );
  return Object.fromEntries(entries) as Record<CountryKey, GeopoliticsMarketSnapshot>;
}

type CountryNewsQuerySpec = {
  category: GeopoliticsNewsCategory;
  language: "ko" | "en";
  query: string;
  limit?: number;
};

const COUNTRY_NEWS_QUERIES: Record<CountryKey, CountryNewsQuerySpec[]> = {
  US: [
    { category: "policy", language: "en", query: "(US OR White House) (tariff OR industrial policy OR subsidy OR budget OR tax) economy", limit: 6 },
    { category: "leader", language: "en", query: "(Trump OR White House OR Congress) OR (Federal Reserve OR Jerome Powell interest rate)", limit: 6 },
    { category: "economy", language: "en", query: "(US politics OR sanctions OR trade war OR supply chain) market economy", limit: 5 },
    { category: "policy", language: "ko", query: "미국 트럼프 백악관 관세 연준 금리 정책", limit: 5 },
  ],
  CN: [
    { category: "policy", language: "en", query: "(China OR Beijing OR State Council) (stimulus OR tariff OR subsidy OR tech policy) economy", limit: 6 },
    { category: "leader", language: "en", query: "(Xi Jinping OR Li Qiang OR PBOC) China economic policy rate", limit: 6 },
    { category: "economy", language: "en", query: "(China geopolitics OR US China trade OR export controls OR manufacturing) market", limit: 5 },
    { category: "policy", language: "ko", query: "중국 시진핑 국무원 부양책 인민은행 미중 관세", limit: 5 },
  ],
  JP: [
    { category: "policy", language: "en", query: "(Japan government OR Tokyo) (stimulus OR tariff OR chip subsidy OR wage) economy when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(Japan prime minister OR Bank of Japan OR Kazuo Ueda) yen rate policy when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(Japan politics OR election OR yen OR export trade) Nikkei economy when:14d", limit: 5 },
    { category: "policy", language: "ko", query: "일본 총리 일본은행 BOJ 금리 엔화 경제정책", limit: 5 },
  ],
  EU: [
    { category: "policy", language: "en", query: "(European Union OR Brussels OR EU Commission) (tariff OR industrial policy OR AI Act OR green deal) economy", limit: 6 },
    { category: "leader", language: "en", query: "(Ursula von der Leyen OR Christine Lagarde OR ECB) Europe rate policy", limit: 6 },
    { category: "economy", language: "en", query: "(Eurozone OR Germany OR France politics election budget sanctions) economy", limit: 5 },
    { category: "policy", language: "ko", query: "유럽연합 EU ECB 라가르드 금리 관세 산업정책", limit: 5 },
  ],
  UK: [
    { category: "policy", language: "en", query: "(UK government OR Downing Street OR Treasury) (budget OR tax OR industrial strategy) economy", limit: 6 },
    { category: "leader", language: "en", query: "(Keir Starmer OR Rachel Reeves OR Bank of England OR Andrew Bailey) UK rate policy", limit: 6 },
    { category: "economy", language: "en", query: "(UK politics OR Brexit trade OR gilt OR UK inflation) FTSE economy", limit: 5 },
    { category: "policy", language: "ko", query: "영국 스타머 총리 영란은행 BOE 금리 예산 경제", limit: 5 },
  ],
  IN: [
    { category: "policy", language: "en", query: "(India government OR New Delhi) (PLI scheme OR tariff OR budget OR manufacturing OR infrastructure) economy", limit: 6 },
    { category: "leader", language: "en", query: "(Narendra Modi OR Reserve Bank of India OR RBI) India policy interest rate", limit: 6 },
    { category: "economy", language: "en", query: "(India geopolitics OR supply chain OR US India trade OR Nifty) economy", limit: 5 },
    { category: "policy", language: "ko", query: "인도 모디 정부 중앙은행 RBI 공급망 제조업 경제", limit: 5 },
  ],
  RU: [
    { category: "policy", language: "en", query: "(Russia OR Moscow) (sanctions OR oil price cap OR budget OR wartime economy OR ruble)", limit: 6 },
    { category: "leader", language: "en", query: "(Vladimir Putin OR Kremlin OR Central Bank of Russia OR Nabiullina) rate policy", limit: 6 },
    { category: "economy", language: "en", query: "(Russia Ukraine geopolitics OR OPEC energy gas export ruble)", limit: 5 },
    { category: "economy", language: "ko", query: "러시아 푸틴 크렘린 제재 루블 원유 천연가스", limit: 5 },
  ],
  KR: [
    { category: "policy", language: "ko", query: "(정부 OR 기재부) (경제정책 OR 관세 OR 반도체 OR 수출)", limit: 6 },
    { category: "leader", language: "ko", query: "(한국은행 OR 금통위) (기준금리 OR 환율 OR 물가)", limit: 6 },
    { category: "economy", language: "ko", query: "(국회 OR 대통령 OR 코스피) (경제 OR 밸류업 OR 공급망 OR 증시)", limit: 6 },
    { category: "economy", language: "en", query: "(South Korea OR Bank of Korea OR Seoul) (tariff OR economy OR interest rate OR chip)", limit: 5 },
  ],
  TW: [
    { category: "policy", language: "en", query: "(Taiwan government OR Taipei) (semiconductor OR chip export OR tariff OR subsidy OR energy) economy when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(Lai Ching-te OR Taiwan president OR Central Bank of Taiwan) cross-strait policy rate when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(TSMC OR Taiwan Strait OR US China Taiwan) supply chain economy market when:14d", limit: 5 },
    { category: "policy", language: "ko", query: "대만 라이칭더 TSMC 반도체 양안 관세 경제", limit: 5 },
  ],
  ME: [
    { category: "policy", language: "en", query: "(OPEC OR OPEC+ OR Saudi Arabia) (production cut OR output OR oil price OR energy policy) when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(Middle East OR Iran OR Israel OR Saudi Aramco) (oil OR Strait of Hormuz OR Red Sea shipping) when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(Brent crude OR WTI oil OR Middle East conflict) inflation shipping market economy when:14d", limit: 5 },
    { category: "economy", language: "ko", query: "중동 OPEC 원유 감산 국제유가 호르무즈 홍해 지정학", limit: 5 },
  ],
  ASEAN: [
    { category: "policy", language: "en", query: "(ASEAN OR Vietnam OR Indonesia OR Singapore) (tariff OR trade OR supply chain OR nickel OR subsidy) economy when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(ASEAN summit OR Bank Indonesia OR MAS Singapore OR Vietnam government) rate policy when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(Southeast Asia OR Thailand OR Malaysia) (China plus one OR manufacturing OR exports) market when:14d", limit: 5 },
    { category: "policy", language: "ko", query: "아세안 베트남 인도네시아 싱가포르 공급망 관세 경제", limit: 5 },
  ],
  NA: [
    { category: "policy", language: "en", query: "(Canada OR Mexico OR USMCA) (tariff OR trade OR auto OR nearshoring OR energy) economy when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(Bank of Canada OR Banxico OR Canada prime minister OR Mexico president) rate policy when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(TSX OR Canadian dollar OR Mexican peso) North America trade economy when:14d", limit: 5 },
    { category: "policy", language: "ko", query: "캐나다 멕시코 USMCA 북미 관세 자동차 경제", limit: 5 },
  ],
  LATAM: [
    { category: "policy", language: "en", query: "(Brazil OR Argentina OR Chile OR Latin America) (tariff OR lithium OR copper OR fiscal OR reform) economy when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(Lula OR Brazil central bank OR Milei OR Argentina) interest rate inflation policy when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(Bovespa OR Brazilian real OR Latin America commodities) market economy when:14d", limit: 5 },
    { category: "policy", language: "ko", query: "중남미 브라질 아르헨티나 칠레 리튬 구리 원자재 경제", limit: 5 },
  ],
  AF: [
    { category: "policy", language: "en", query: "(Africa OR South Africa OR Nigeria OR Egypt) (mining OR energy OR trade OR IMF OR tariff) economy when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(African Union OR South African Reserve Bank OR SARB OR Ramaphosa) rate policy when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(African critical minerals OR cobalt OR gold OR South African rand) economy when:14d", limit: 5 },
    { category: "economy", language: "ko", query: "아프리카 남아공 이집트 나이지리아 핵심광물 원자재 경제", limit: 5 },
  ],
  OC: [
    { category: "policy", language: "en", query: "(Australia OR New Zealand) (iron ore OR lithium OR LNG OR China trade OR tariff) economy when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(Reserve Bank of Australia OR RBA OR RBNZ OR Australia prime minister) rate policy when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(ASX 200 OR Australian dollar) mining commodities economy when:14d", limit: 5 },
    { category: "policy", language: "ko", query: "호주 뉴질랜드 오세아니아 리튬 철광석 RBA 금리 경제", limit: 5 },
  ],
  CA: [
    { category: "policy", language: "en", query: "(Central Asia OR Kazakhstan OR Uzbekistan) (oil OR uranium OR critical minerals OR pipeline OR trade) economy when:14d", limit: 6 },
    { category: "leader", language: "en", query: "(Kazakhstan president OR Uzbekistan OR Central Asia China Russia) diplomacy economy when:14d", limit: 6 },
    { category: "economy", language: "en", query: "(Middle Corridor OR Caspian OR tenge OR Central Asia) supply chain economy when:14d", limit: 5 },
    { category: "economy", language: "ko", query: "중앙아시아 카자흐스탄 우즈베키스탄 우라늄 원유 공급망 경제", limit: 5 },
  ],
};

async function fetchGoogleNewsRssQuery(spec: CountryNewsQuerySpec): Promise<GeopoliticsNewsItem[]> {
  const locale =
    spec.language === "ko"
      ? { hl: "ko", gl: "KR", ceid: "KR:ko" }
      : { hl: "en-US", gl: "US", ceid: "US:en" };

  const url = `${GOOGLE_NEWS_RSS}?q=${encodeURIComponent(spec.query)}&hl=${locale.hl}&gl=${locale.gl}&ceid=${locale.ceid}`;
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`Google News RSS HTTP ${res.status}`);
  }

  const xml = await res.text();
  return parseGoogleNewsRssItems(xml, spec.category, spec.language, spec.limit ?? 6);
}

/**
 * 국가별 정부 경제·산업 정책, 지도자·중앙은행 동향, 주요 정치·지정학 뉴스를 병렬 수집한다.
 * - 원문 기사 제목과 언론사명(`source`)을 보존하고 중복 제거 후 최신 12~15건 반환
 * - 30분 인메모리 캐시 + 4.5초 타임아웃 적용
 */
export async function fetchCountryPoliticalNews(
  country: CountryKey,
  limit = 15,
): Promise<GeopoliticsNewsItem[]> {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const cacheKey = `${country}:${safeLimit}`;
  const now = Date.now();

  const cached = NEWS_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const pending = NEWS_IN_FLIGHT.get(cacheKey);
  if (pending) return pending;

  const task = (async () => {
    const meta = GEOPOLITICS_COUNTRY_META[country];
    const baseSpecs = COUNTRY_NEWS_QUERIES[country] ?? [];
    const thinkTankQuery = buildThinkTankReportQuery(meta.nameEn);
    const specs: CountryNewsQuerySpec[] = thinkTankQuery
      ? [
          ...baseSpecs,
          { category: "policy", language: "en", query: thinkTankQuery, limit: 4 },
        ]
      : baseSpecs;
    const settled = await Promise.allSettled(specs.map((spec) => fetchGoogleNewsRssQuery(spec)));
    const collected: GeopoliticsNewsItem[] = [];

    for (const result of settled) {
      if (result.status === "fulfilled") {
        collected.push(...result.value);
      }
    }

    const deduped = dedupeGeopoliticsNews(collected, safeLimit);
    NEWS_CACHE.set(cacheKey, {
      data: deduped,
      expiresAt: Date.now() + NEWS_CACHE_TTL_MS,
    });
    return deduped;
  })().finally(() => {
    NEWS_IN_FLIGHT.delete(cacheKey);
  });

  NEWS_IN_FLIGHT.set(cacheKey, task);
  return task;
}

/** 8개 주요국 전체 정책·정치 뉴스를 병렬로 조회한다. */
export async function fetchAllCountriesPoliticalNews(
  limitPerCountry = 12,
): Promise<Record<CountryKey, GeopoliticsNewsItem[]>> {
  const entries = await Promise.all(
    COUNTRY_KEYS.map(async (key) => [key, await fetchCountryPoliticalNews(key, limitPerCountry)] as const),
  );
  return Object.fromEntries(entries) as Record<CountryKey, GeopoliticsNewsItem[]>;
}
