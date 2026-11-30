import { Agent, fetch as undiciFetch } from "undici";
import YahooFinance from "yahoo-finance2";
import { serverEnv } from "./server-env";
import { ExchangeRate } from "./types";
import { MAJOR_CURRENCY_CODES_CLIENT } from "./exchange-rate-constants";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

/**
 * 한국수출입은행 Open API — 환율정보 (매매기준율 등).
 * https://oapi.koreaexim.go.kr — 무료, authkey 발급 필요, 일일 1000회 제한.
 * KRX/KIS처럼 영업일에만 데이터가 나온다(주말·공휴일은 빈 배열) — 그래서 최근 영업일까지
 * 며칠 거슬러 올라가며 값이 있는 날을 찾는 패턴을 그대로 재사용한다.
 *
 * 이 API가 제공하는 통화는 약 40개(주요국 + 아시아·중동·아프리카 일부 지역통화)로, 이게 "공식
 * 무료 API로 받을 수 있는 사실상 전체 범위"다 — 전 세계 모든 나라(약 190개) 통화를 다 주는
 * 무료 공식 소스는 없다시피 해서, 이 API가 커버하는 목록이 최대치라고 보면 된다.
 *
 * 주의: 요청 도메인이 www.koreaexim.go.kr에서 oapi.koreaexim.go.kr로 바뀌었다(구 도메인
 * 병행 가동은 2026.4.30 종료 — 한국수출입은행 홈페이지 공지사항 확인). 하지만 신규 도메인도
 * 여전히 TLS 핸드셰이크 시 중간 인증서 체인을 완전히 안 보내주고 있어서, Node.js 런타임(Vercel
 * 서버리스 함수 포함)에서 표준 fetch로 호출하면 매번 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`로
 * 실패한다 — Vercel Runtime Logs에서 직접 확인한 실제 원인(리전/방화벽 문제가 아니었음).
 * 브라우저는 OS 신뢰 저장소·체인 보완 로직이 있어 문제없이 열리지만 Node fetch는 엄격하게
 * 검증한다. 그래서 아래 undici Agent로 "이 API 호출에 한해서만" 인증서 검증을 끈다 — 응답이
 * 공개된 환율 숫자일 뿐 민감정보가 아니라 실질적 보안 리스크는 낮지만, 이 우회는 이 파일
 * 안에서만 국소적으로 적용하고 앱의 다른 fetch에는 전혀 영향을 주지 않는다.
 */

const insecureEximAgent = new Agent({ connect: { rejectUnauthorized: false } });

type EximRow = {
  result: number;
  cur_unit?: string; // "USD", "JPY(100)"처럼 100단위 통화는 괄호로 표시됨
  cur_nm?: string; // 한글 통화명
  ttb?: string; // 전신환 매입율
  tts?: string; // 전신환 매도율
  deal_bas_r?: string; // 매매기준율
};

// result 코드(공지사항 기준): 1=성공, 2=데이터코드 오류, 3=인증키 오류(개인정보 보유기간 만료로
// 파기된 키일 가능성 높음 — 재발급 필요), 4=일일 호출 한도(1000회) 초과. 환율(exchangeJSON)·
// 국제금리(internationalJSON) 두 엔드포인트가 동일한 코드 체계를 쓴다(공지사항 확인).
const RESULT_MESSAGES: Record<number, string> = {
  2: "EXIM_AUTH_KEY 요청이 올바르지 않아요. 발급받은 키를 다시 확인해주세요.",
  3: "EXIM_AUTH_KEY가 유효하지 않아요. 개인정보 보유기간(2년) 만료로 키가 파기됐을 수 있어요 — koreaexim.go.kr에서 재발급받아 EXIM_AUTH_KEY를 갱신해주세요.",
  4: "한국수출입은행 환율 API 일일 호출 한도(1,000회)를 초과했어요. 내일 다시 시도해주세요.",
};

const EXIM_BASE_URL = "https://oapi.koreaexim.go.kr/site/program/financial/exchangeJSON";
// 국제금리 — 환율과는 다른 전용 엔드포인트(internationalJSON)를 쓴다. data=AP03이 국제금리
// (AP01=환율, AP02=대출금리는 이 앱에서 안 씀). 응답 스키마: RESULT/CUR_FUND(통화)/
// SFLN_INTRC_NM(기간)/INT_R(금리) — 사용자가 API 공식 명세서를 직접 확인해서 알려준 필드명.
const EXIM_INTERNATIONAL_URL = "https://oapi.koreaexim.go.kr/site/program/financial/internationalJSON";

function toNumber(value: string | undefined): number | null {
  if (!value) return null;
  const cleaned = value.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * 공식 명세서는 응답 필드명을 대문자(RESULT, CUR_FUND ...)로 문서화하지만, 이 API 계열의
 * 실제 JSON 응답은 소문자(result, cur_unit ...)로 오는 경우가 흔하다고 알려져 있다 — 문서와
 * 실제 응답 표기가 다를 수 있어서, 대소문자를 가리지 않고 필드를 찾는 헬퍼로 이 불확실성을
 * 흡수한다(국제금리처럼 아직 실제 응답을 눈으로 확인 못 한 새 엔드포인트에 특히 중요).
 */
function pickField(row: Record<string, unknown>, key: string): string {
  const found = Object.keys(row).find((k) => k.toLowerCase() === key.toLowerCase());
  const value = found ? row[found] : undefined;
  return value === undefined || value === null ? "" : String(value);
}

/** "JPY(100)" -> { code: "JPY", unit: 100 }, "USD" -> { code: "USD", unit: 1 } */
function parseCurUnit(curUnit: string): { code: string; unit: number } {
  const match = curUnit.match(/^([A-Z]+)(?:\((\d+)\))?/);
  if (!match) return { code: curUnit, unit: 1 };
  return { code: match[1], unit: match[2] ? Number(match[2]) : 1 };
}

function dateString(offset: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

async function fetchRatesForDate(basDd: string, key: string): Promise<ExchangeRate[]> {
  const url = `${EXIM_BASE_URL}?authkey=${encodeURIComponent(key)}&searchdate=${basDd}&data=AP01`;
  // 일부 공공기관 서버는 User-Agent가 없는 요청(자동화 도구로 의심)을 방화벽 단에서
  // 끊어버리는 경우가 있어, 브라우저처럼 보이는 User-Agent를 명시적으로 보낸다.
  const response = await undiciFetch(url, {
    cache: "no-store",
    dispatcher: insecureEximAgent,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
      Accept: "application/json, text/plain, */*",
    },
  });
  if (!response.ok) throw new Error(`수출입은행 환율 API 오류 (${response.status})`);
  const rows = ((await response.json()) ?? []) as EximRow[];

  // 키 오류(2/3)나 호출 한도 초과(4)는 그날 영업일 여부와 무관하게 모든 row가 동일한
  // result 코드로 오므로, 첫 row에서 바로 판별해 구체적인 원인을 알려준다. 이걸 안 하면
  // "그날은 데이터 없음"으로 오인해 8일치를 다 헛돌고 나서야 빈 결과를 반환하게 된다.
  if (rows.length > 0 && rows[0].result !== 1 && RESULT_MESSAGES[rows[0].result]) {
    throw new Error(RESULT_MESSAGES[rows[0].result]);
  }

  return rows
    .filter((row) => row.result === 1 && row.cur_unit && row.cur_nm && row.deal_bas_r)
    .map((row) => {
      const { code, unit } = parseCurUnit(row.cur_unit!);
      return {
        code,
        name: row.cur_nm!,
        unit,
        rate: toNumber(row.deal_bas_r) ?? 0,
        ttb: toNumber(row.ttb),
        tts: toNumber(row.tts),
      };
    })
    .filter((rate) => rate.rate > 0);
}

// 짧은 인메모리 캐시 — 환율은 하루 한 번만 바뀌므로 요청마다 새로 부를 필요가 없다.
let cache: { date: string; rates: ExchangeRate[]; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30 * 60_000; // 30분

/**
 * 한국수출입은행 Open API에서 누락되는 베트남 동(VND) 환율을 USD 기준 교차 환산(Yahoo VND=X)으로 보완한다.
 * 실패 시 기존 환율 목록에 영향을 주지 않고 그대로 통과한다.
 */
async function appendMissingSeaCurrencies(rates: ExchangeRate[]): Promise<ExchangeRate[]> {
  if (rates.some((r) => r.code === "VND")) return rates;
  const usd = rates.find((r) => r.code === "USD" && r.rate > 0);
  if (!usd) return rates;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2_500);
    const quote = await Promise.race([
      yahooFinance.quote("VND=X"),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () => reject(new Error("VND=X timeout")));
      }),
    ]).finally(() => clearTimeout(timer));

    const usdVnd = typeof quote?.regularMarketPrice === "number" ? quote.regularMarketPrice : null;
    if (usdVnd && Number.isFinite(usdVnd) && usdVnd > 0) {
      const rate100 = Math.round((usd.rate / usdVnd) * 100 * 100) / 100;
      if (rate100 > 0) {
        return [
          ...rates,
          {
            code: "VND",
            name: "베트남 동",
            unit: 100,
            rate: rate100,
            ttb: null,
            tts: null,
          },
        ];
      }
    }
  } catch {
    // 보조 환율 실패 시 무시
  }
  return rates;
}

/** 최근 영업일(최대 8일 전까지)의 환율 스냅샷을 반환한다. */
export async function fetchLatestExchangeRates(): Promise<{ date: string; rates: ExchangeRate[] }> {
  if (cache && Date.now() < cache.expiresAt) return { date: cache.date, rates: cache.rates };

  const key = serverEnv("EXIM_AUTH_KEY");
  if (!key) throw new Error("EXIM_AUTH_KEY를 .env에 설정하세요.");

  for (let offset = 0; offset < 8; offset += 1) {
    const basDd = dateString(offset);
    const rawRates = await fetchRatesForDate(basDd, key);
    if (rawRates.length > 0) {
      const rates = await appendMissingSeaCurrencies(rawRates);
      cache = { date: basDd, rates, expiresAt: Date.now() + CACHE_TTL_MS };
      return { date: basDd, rates };
    }
  }
  return { date: "", rates: [] };
}

/** AI 브리핑 프롬프트에 넣을 짧은 텍스트 한 줄. 실패해도 브리핑 자체는 죽지 않도록 호출부에서 try/catch로 감싸 쓴다. */
export async function fetchMajorRatesSummary(): Promise<string> {
  const { rates } = await fetchLatestExchangeRates();
  const seen = new Set<string>();
  // 위안화는 중국 본토가 공식 역내환율(CNY)을 직접 공급하지 않아 수출입은행도 역외위안화(CNH)로
  // 표기하는데, 혹시 API가 CNY로 줄 수도 있어 둘 다 후보에 넣어둔다(먼저 매칭되는 쪽 사용).
  const majors = MAJOR_CURRENCY_CODES_CLIENT.map((code) => rates.find((rate) => rate.code === code)).filter(
    (rate): rate is ExchangeRate => {
      if (!rate || seen.has(rate.code)) return false;
      seen.add(rate.code);
      return true;
    },
  );
  if (majors.length === 0) return "";
  return majors
    .map((rate) => `${rate.code}${rate.unit > 1 ? `(${rate.unit})` : ""} ${rate.rate.toLocaleString("ko-KR")}원`)
    .join(", ");
}

// ---------------------------------------------------------------------------
// 국제금리 (data=AP03) — 종목 브리핑 프롬프트 참고용으로만 쓴다. 환율과 달리 별도 화면은
// 없음(사용자가 "국제금리는 브리핑에만 참고하도록" 명시적으로 범위를 좁혀 요청함).
// ---------------------------------------------------------------------------

type InternationalRate = { currency: string; term: string; rate: number };

async function fetchInternationalRatesForDate(basDd: string, key: string): Promise<InternationalRate[]> {
  const url = `${EXIM_INTERNATIONAL_URL}?authkey=${encodeURIComponent(key)}&searchdate=${basDd}&data=AP03`;
  const response = await undiciFetch(url, {
    cache: "no-store",
    dispatcher: insecureEximAgent,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
      Accept: "application/json, text/plain, */*",
    },
  });
  if (!response.ok) throw new Error(`수출입은행 국제금리 API 오류 (${response.status})`);
  const rows = ((await response.json()) ?? []) as Record<string, unknown>[];

  if (rows.length > 0) {
    const resultCode = Number(pickField(rows[0], "result"));
    if (resultCode && resultCode !== 1 && RESULT_MESSAGES[resultCode]) {
      throw new Error(RESULT_MESSAGES[resultCode]);
    }
  }

  return rows
    .map((row) => ({
      currency: pickField(row, "cur_fund"),
      term: pickField(row, "sfln_intrc_nm"),
      rate: toNumber(pickField(row, "int_r")) ?? NaN,
    }))
    .filter((rate) => rate.currency && rate.term && Number.isFinite(rate.rate));
}

let internationalCache: { date: string; rates: InternationalRate[]; expiresAt: number } | null = null;

/** 최근 영업일(최대 8일 전까지)의 국제금리 스냅샷을 반환한다. */
async function fetchLatestInternationalRates(): Promise<{ date: string; rates: InternationalRate[] }> {
  if (internationalCache && Date.now() < internationalCache.expiresAt) {
    return { date: internationalCache.date, rates: internationalCache.rates };
  }

  const key = serverEnv("EXIM_AUTH_KEY");
  if (!key) throw new Error("EXIM_AUTH_KEY를 .env에 설정하세요.");

  for (let offset = 0; offset < 8; offset += 1) {
    const basDd = dateString(offset);
    const rates = await fetchInternationalRatesForDate(basDd, key);
    if (rates.length > 0) {
      internationalCache = { date: basDd, rates, expiresAt: Date.now() + CACHE_TTL_MS };
      return { date: basDd, rates };
    }
  }
  return { date: "", rates: [] };
}

/** AI 브리핑 프롬프트에 넣을 짧은 텍스트 한 줄. 실패해도 브리핑 자체는 죽지 않도록 호출부에서 try/catch로 감싸 쓴다. */
export async function fetchInternationalRatesSummary(): Promise<string> {
  const { rates } = await fetchLatestInternationalRates();
  if (rates.length === 0) return "";
  // 몇 개 항목이 올지 실제로 확인 전이라 프롬프트가 지나치게 길어지지 않도록 상위 12개까지만.
  return rates
    .slice(0, 12)
    .map((rate) => `${rate.currency} ${rate.term} ${rate.rate}%`)
    .join(", ");
}
