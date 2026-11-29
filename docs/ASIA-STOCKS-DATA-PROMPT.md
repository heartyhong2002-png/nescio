# [개발 세션 작업 지시서] 해외 주식(일본 · 중국 · 홍콩 · 대만) 데이터 및 시세 파이프라인 구축

> **역할**: 당신은 **Nescio 프로젝트의 데이터 및 시세 파이프라인 전담 개발 세션**입니다.  
> **목표**: 기존 국내(KRX) 전용으로 설계된 종목 목록/검색, 시세 요약, 가격 이력(차트), 밸류에이션 API에 **일본(`.T`), 중국 본토(`.SS`/`.SZ`), 홍콩(`.HK`), 대만(`.TW`/`.TWO`)** 개별 주식 연동을 추가합니다.  
> **제약**: 현지 증권사 API가 아니라 이미 프로젝트에 설치된 **`yahoo-finance2` v4**를 메인 데이터 소스로 사용합니다. (별도 API 키 불필요)

---

## 0. 작업 시작 전 필수 확인

1. 현재 워킹 트리에 다른 세션의 작업 파일(`src/lib/kis.ts`, `src/lib/stock-signals.ts`, `src/app/api/stock/[ticker]/signals/`)이 남아 있을 수 있습니다. **`git status`를 먼저 확인하고, 본인 작업 범위 외 파일은 건드리지 마세요.**
2. 이번 세션의 범위는 **데이터 및 시세 계층(타입·포맷·Yahoo Finance 수집·API 라우트 분기·테스트)**까지입니다.  
   - LLM 뉴스/브리핑(`/api/analyze`)과 대대적인 UI 디자인 변경은 후속 세션에서 이어받을 예정이므로, **기존 국내 API 응답 계약과 100% 하위 호환**을 유지하세요.

---

## 1. 대상 시장 및 티커 규칙

| 시장 | 국가 | 거래소 코드 (`Market`) | Yahoo 티커 접미사 | 통화 (`Currency`) | 대표 종목 예시 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| 일본 | 🇯🇵 | `"TSE"` | `.T` | `"JPY"` | `7203.T` (도요타), `6758.T` (소니), `7974.T` (닌텐도), `8035.T` (도쿄일렉트론) |
| 중국 상해 | 🇨🇳 | `"SSE"` | `.SS` | `"CNY"` | `600519.SS` (귀주모태주), `601398.SS` (공상은행), `601318.SS` (중국평안) |
| 중국 심천 | 🇨🇳 | `"SZSE"` | `.SZ` | `"CNY"` | `300750.SZ` (CATL), `002594.SZ` (BYD), `000333.SZ` (메이디그룹) |
| 홍콩 | 🇭🇰 | `"HKEX"` | `.HK` | `"HKD"` | `0700.HK` (텐센트), `9988.HK` (알리바바), `1810.HK` (샤오미), `1211.HK` (비야디) |
| 대만 | 🇹🇼 | `"TWSE"` | `.TW`, `.TWO` | `"TWD"` | `2330.TW` (TSMC), `2317.TW` (폭스콘), `2454.TW` (미디어텍), `2308.TW` (델타) |

---

## 2. 세부 구현 명세

### ① 공용 타입 및 포맷 계약 확장 (`src/lib/types.ts`, `src/lib/format.ts`)
1. `src/lib/types.ts`:
   - `Market` 유니온 타입에 `"TSE" | "SSE" | "SZSE" | "HKEX" | "TWSE"` 추가.
   - `export type Currency = "KRW" | "JPY" | "CNY" | "HKD" | "TWD";` 추가.
   - `Price` 타입에 선택 필드 `currency?: Currency;` 추가 (기존 국내 코드 수정 없이 하위 호환 유지).
2. `src/lib/format.ts`:
   - `formatPrice(value: number | null, currency?: Currency)`:
     - `currency`가 없거나 `"KRW"`면 기존과 동일하게 `value.toLocaleString("ko-KR")`.
     - 해외 통화(`JPY`, `CNY`, `HKD`, `TWD`)일 때는 소수점이 있는 경우 최대 2자리까지 표시(`maximumFractionDigits: 2`), 필요 시 통화 기호/단위 헬퍼(`formatCurrencyLabel(currency)` 등) 제공.
   - `formatMarketCap(value: number | null, currency?: Currency)`:
     - `"KRW"`는 기존 `조/억` 표기 유지, 해외 통화는 해당 통화 단위(`조 엔`, `억 위안`, `억 HKD`, `억 TWD` 또는 `T`/`B` 등)로 오해 없게 표기.

### ② 해외 주식 수집 엔진 신설 (`src/lib/overseas-stocks.ts`)
- 기존 `src/lib/overseas-indices.ts`와 동일하게 `new YahooFinance({ suppressNotices: ["yahooSurvey"] })` 사용.
- **모든 외부 호출에 타임아웃(4.5~6초) 및 짧은 인메모리 캐시 + in-flight deduplication** 적용.
- 구현할 핵심 함수:
  1. **티커 유틸**:
     - `isOverseasTicker(ticker: string): boolean` — `.T`, `.SS`, `.SZ`, `.HK`, `.TW`, `.TWO` 대소문자 구분 없이 판별.
     - `inferMarketFromTicker(ticker: string): Market | null`
     - `inferCurrencyFromTicker(ticker: string): Currency`
  2. **큐레이션 대표 종목 (`ASIA_FEATURED_STOCKS: Stock[]`)**:
     - 일본·중국(상해/심천)·홍콩·대만별 한국 투자자 선호 대표주 최소 20~30개 이상(한글명 + 영문/원어 검색 키워드 병기 또는 한글명 표준화) 정적 목록 제공.
  3. **실시간 종목 검색 (`searchOverseasStocks(query: string): Promise<Stock[]>`)**:
     - `yahooFinance.search(query)` 호출 후 심볼이 `.T`, `.SS`, `.SZ`, `.HK`, `.TW`, `.TWO`로 끝나고 `quoteType === "EQUITY"`인 항목만 추출하여 `Stock[]`로 매핑. (5분 캐시)
  4. **현재가/시세 요약 (`fetchOverseasPriceSummary(ticker: string): Promise<Price>`)**:
     - `yahooFinance.quote(ticker)`에서 `regularMarketPrice`, `regularMarketChangePercent`(없으면 전일 종가 대비 직접 계산), `marketCap`, `currency` 추출. (1~3분 캐시)
  5. **차트 가격 이력 (`fetchOverseasPriceHistory(ticker: string, range: string)`)**:
     - 기존 `src/app/api/price-history/route.ts`와 동일한 포인트 형식(`fetchKisPriceHistory` 반환 구조: `{ date, close, open, high, low, volume }`)으로 매핑.
     - `range` 매핑:
       - `"1일"`: 최근 1~2일 분봉 (`interval: "5m"` 또는 `"15m"`)
       - `"1주"`: 최근 7~10일 일봉 (`interval: "1d"`)
       - `"1개월"`: 최근 35일 일봉 (`interval: "1d"`)
       - `"1년"`: 최근 365일 일봉 (`interval: "1d"`)
  6. **밸류에이션 지표 (`fetchOverseasValuation(ticker: string)`)**:
     - `fetchValuation` (`src/lib/kis.ts`)과 동일한 반환 객체(`{ per, pbr, dividend, marketCap }`) 생성.
     - `yahooFinance.quote(ticker)` 및 필요 시 `quoteSummary(ticker, { modules: ["summaryDetail", "defaultKeyStatistics"] })`에서 `trailingPE`/`forwardPE`, `priceToBook`, `dividendYield`(백분율 정규화 주의: Yahoo는 소수 0.025 또는 퍼센트 2.5로 올 수 있으므로 실측 확인 필수!), `marketCap` 추출.

### ③ 기존 API 라우트 분기 연결
1. **`src/app/api/stocks/route.ts`**:
   - 기존 KRX 종목 + 신규상장주 목록에 `ASIA_FEATURED_STOCKS`를 병합하여 반환.
   - 선택적으로 `?q=...` 쿼리 파라미터가 오면 `searchOverseasStocks(q)`를 함께 호출해 실시간 해외 검색 결과를 병합할 수 있도록 지원(기존 파라미터 없는 전체 목록 요청 동작은 100% 유지).
2. **`src/app/api/price-summary/route.ts`**:
   - `isOverseasTicker(ticker)`가 `true`이면 KRX/Naver/KIS를 거치지 않고 바로 `fetchOverseasPriceSummary(ticker)` 호출 후 `{ stock: { name, ticker }, price }` 반환.
3. **`src/app/api/price-history/route.ts`**:
   - `isOverseasTicker(ticker)`가 `true`이면 `fetchOverseasPriceHistory(ticker, range)` 호출 후 `{ points }` 반환.
4. **`src/app/api/valuation/route.ts`**:
   - `isOverseasTicker(ticker)`가 `true`이면 `fetchOverseasValuation(ticker)` 호출 후 `{ valuation }` 반환.

---

## 3. 주의해야 할 함정 (컨트롤타워 체크리스트)

- **배당수익률(`dividendYield`) 단위 확인**: Yahoo Finance `quote` / `summaryDetail`에서 배당수익률이 `2.45`(%)로 오는지 `0.0245`로 오는지 반드시 실제 종목(`7203.T`, `2330.TW`, `0700.HK`)으로 실측해 `%` 단위로 정규화하세요.
- **장 휴장/빈 값 처리**: 해외 시장은 시차와 공휴일이 다르므로 `regularMarketPrice`가 `null`이거나 `chart` quotes에 `close: null` 항목이 섞여 올 수 있습니다. `null` 포인트는 필터링하고, 시세가 없으면 임의의 `0`을 넣지 말고 `null`을 반환하세요.
- **기존 테스트 회귀 금지**: `tests/`의 기존 20개 테스트가 모두 계속 통과해야 합니다.

---

## 4. 완료 기준 (Acceptance Criteria)

1. **실측 스크립트 또는 API 검증**:
   - `7203.T`(도요타), `600519.SS`(마오타이), `300750.SZ`(CATL), `0700.HK`(텐센트), `2330.TW`(TSMC)에 대해 시세 요약, 4개 기간 차트(`1일`/`1주`/`1개월`/`1년`), 밸류에이션, 검색이 정상 반환되는지 실측 확인.
2. **자동화 테스트 추가**:
   - `tests/overseas-stocks.test.mjs`를 작성하여 티커 판별, 시장/통화 추론, `formatPrice`/`formatMarketCap` 다중 통화 포맷, null 데이터 방어 로직 검증.
3. **품질 게이트 전원 통과**:
   - `npm test`
   - `npm run lint`
   - `npx tsc --noEmit`
   - `npm run build`
4. **보고**:
   - 변경 파일 목록, 공용 계약 변경점, 실측 검증 결과, 다음 세션(뉴스/AI 브리핑 및 UI 연동)에 넘길 사항을 `docs/HANDOFF.md` 상단에 짧게 기록하세요.
