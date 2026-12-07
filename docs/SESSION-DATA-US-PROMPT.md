# [데이터 및 시세 세션 작업 지시서] 미국 증시(NASDAQ · NYSE · AMEX) 시세 · 검색 · 차트 · 3대 지수 구축

> **역할**: 당신은 **Nescio 프로젝트의 데이터 및 시세 파이프라인 전담 세션**입니다.  
> **목표**: 기존 한국·동북아·동남아 시장 구조에 **미국 주식시장(NASDAQ, NYSE, AMEX, `USD`)**과 **미국 3대 지수(`S&P 500`, `나스닥 종합`, `다우존스`)**를 추가합니다.  
> **데이터 전략**: 시세·지수는 **기존 `KIS` 공식 API(1순위) + `yahoo-finance2`(폴백)** 하이브리드 또는 `yahoo-finance2` 안정 경로로 구축하고, 검색·밸류에이션은 `yahoo-finance2`를 활용합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **수정 대상 파일**:
  - `src/lib/types.ts`, `src/lib/format.ts`
  - `src/lib/kis.ts` (미국 개별주/지수 TR 추가 시)
  - `src/lib/overseas-stocks.ts`, `src/lib/overseas-indices.ts`
  - `src/lib/overseas-signals.ts`, `src/lib/overseas-signals-helpers.ts`
  - `src/app/api/stocks/route.ts`, `src/app/api/price-summary/route.ts`, `src/app/api/price-history/route.ts`, `src/app/api/valuation/route.ts`
  - `tests/overseas-stocks.test.mjs`, `tests/cost-apis.test.mjs` (기존 테스트 호환 확인)
- **건드리지 말아야 할 파일**:
  - `src/lib/news-sources.ts`, `src/lib/overseas-news-helpers.ts`, `src/app/api/analyze/route.ts`, `src/app/api/stock/[ticker]/consensus/route.ts` (AI 브리핑 세션 담당)
  - `src/app/page.tsx`, `src/app/watchlist/add/page.tsx`, `src/app/stock/[ticker]/page.tsx` (품질·배포 세션 UI 통합 담당)

---

## 1. 세부 구현 명세

### ① 공용 티커 판별 규칙 개편 (`src/lib/types.ts`, `src/lib/format.ts`, `src/lib/overseas-stocks.ts`)
가장 중요한 계약 변경입니다. 기존에는 **점(`.`)이 있는 아시아 접미사**만 해외 티커로 판별했으나, 미국 주식(`AAPL`, `NVDA`, `BRK.B`)은 영문 1~5자리 형태입니다.
1. `src/lib/types.ts`:
   - `OverseasMarket`에 `"NASDAQ" | "NYSE" | "AMEX"` 추가.
   - `Currency`에 `"USD"` 추가.
   - `MarketIndex["name"]`에 `"S&P500" | "나스닥" | "다우존스"` 추가.
2. `src/lib/format.ts` & `src/lib/overseas-stocks.ts`:
   - `isDomesticTicker(ticker)`: 6자리 숫자(`^\d{6}$`) 또는 신규상장 영숫자(`^\d{4}[A-Z0-9]\d$`, 예: `0161M0`) 판별.
   - `isUsStockTicker(ticker)`: 아시아 접미사(`.T`, `.SS`, `.SZ`, `.HK`, `.TW`, `.TWO`, `.SI`, `.VN`, `.JK`, `.BK`, `.KL`)가 아니면서 영문 티커 규칙(`^[A-Z]{1,5}(\.[A-Z])?$`)에 부합하는 경우 `true`.
   - `isOverseasStockTicker(ticker)` / `isOverseasTicker(ticker)`: 아시아 접미사 티커 **또는** `isUsStockTicker(ticker)`가 `true`이면 해외 티커로 판별!
   - `CountryCode`에 `"US"` 추가, `COUNTRY_FILTERS`에 `{ code: "US", label: "🇺🇸 미국" }` 추가.
   - `getMarketBadgeLabel`: `NASDAQ` → `"🇺🇸 나스닥"`, `NYSE` → `"🇺🇸 뉴욕"`, `AMEX` → `"🇺🇸 아멕스"` (미확정 미국 티커 기본 `"🇺🇸 미국"`).
   - `formatPrice(value, "USD")`, `formatPriceWithUnit(value, "USD")` (`$354.00` 또는 `354.00 USD` — 기존 `overseas-briefing.test.mjs` 패턴과 일관되게 `USD` 단위 유지), `formatMarketCap(value, "USD")` (`3조 5,000억 USD` 등) 지원.

### ② 미국 3대 지수 수집 (`src/lib/overseas-indices.ts`, `src/lib/kis.ts`)
1. `overseas-indices.ts`에서 기존 아시아 지수 함수(`fetchAsiaIndices`)와 별도 또는 함께 호출 가능한 `fetchUsIndices(): Promise<MarketIndex[]>` 추가 (또는 `fetchAsiaIndices`와 병렬로 `/api/market-indices`에서 호출 가능하도록 export):
   - **S&P 500**: KIS `SPX` (1순위) 또는 Yahoo `^GSPC`
   - **나스닥 종합**: Yahoo `^IXIC` (KIS `COMP` 지원 시 우선, 실패 시 Yahoo 폴백)
   - **다우존스**: Yahoo `^DJI` (KIS `DJI` 지원 시 우선, 실패 시 Yahoo 폴백)
   - 4.5초 타임아웃 · 3분 캐시 · 15분 stale 폴백 구조 동일 적용.

### ③ 미국 대표주 큐레이션 + 실시간 검색 (`src/lib/overseas-stocks.ts`, `/api/stocks/route.ts`)
1. `US_FEATURED_STOCKS` (또는 `ASIA_FEATURED_STOCKS`와 합친 `OVERSEAS_FEATURED_STOCKS`)에 서학개미 인기 대표주 **30~40종** 등록 (한글명 + 영문 병기):
   - 빅테크/반도체: `AAPL`(애플), `NVDA`(엔비디아), `MSFT`(마이크로소프트), `GOOGL`(알파벳 A), `AMZN`(아마존), `META`(메타), `TSLA`(테슬라), `AVGO`(브로드컴), `AMD`, `INTC`, `MU`(마이크론), `QCOM`, `ARM`, `TSM`(TSMC ADR)
   - 소프트웨어/성장주: `PLTR`(팔란티어), `NFLX`(넷플릭스), `CRM`, `ORCL`, `SNOW`
   - 헬스케어/소비재/금융: `LLY`(일라이릴리), `BRK.B`(버크셔 해서웨이 B), `COST`(코스트코), `WMT`, `KO`(코카콜라), `SBUX`, `JPM`, `V`(비자)
   - 대표 ETF: `SPY`, `QQQ`, `VOO`, `SCHD`, `SOXX`, `TLT`
2. `searchOverseasStocks(query)`:
   - Yahoo Finance `search(query)` 결과 중 미국 거래소(`NMS`, `NYQ`, `ASE`, `NGM`, `NCM`, `PCX`)의 `EQUITY` 및 `ETF`를 `NASDAQ`/`NYSE`/`AMEX`로 매핑해 반환.
   - `BRK-B` 형태로 오는 Yahoo 심볼은 기존 티커 정규화 규칙과 일관되게 처리(`BRK.B` ↔ `BRK-B` 변환 주의).

### ④ 미국 시세 · 차트 · 밸류에이션 · 6대 시그널 연동
1. `/api/price-summary`, `/api/price-history`, `/api/valuation`:
   - `isOverseasTicker(ticker)`가 미국 티커(`AAPL`, `BRK.B`)에서도 `true`가 되므로 자동으로 해외 파이프라인을 탑니다.
   - `kis.ts`에 미국 주식 현재가상세(`HHDFS76200200`, `EXCD=NAS|NYS|AMS`)를 1순위로 시도하고 실패 시 `yahoo-finance2`로 폴백하는 구조를 적용하세요(또는 `overseas-stocks.ts`에서 KIS 우선 → Yahoo 폴백 래핑).
   - **주의**: Yahoo Finance는 `BRK.B`를 `BRK-B`로 조회해야 하는 경우가 있으므로 Yahoo 호출 직전 티커 변환 헬퍼(`toYahooTicker`)를 두세요.
2. `src/lib/overseas-signals.ts` & `overseas-signals-helpers.ts`:
   - 미국 대표주 Peer 매핑 추가(예: `NVDA` ↔ `AMD`/`AVGO`/`TSM`, `AAPL` ↔ `MSFT`/`GOOGL`, `TSLA` ↔ `GM`/`F` 등).
   - `fetchStockMultiSignals`가 미국 티커에서 `overseasFlow`, `technical`, `valuation`, `overheat`를 정상 산출하는지 실측 확인.

---

## 2. 완료 기준 (Acceptance Criteria)

1. `AAPL`, `NVDA`, `TSLA`, `BRK.B`, `SPY` 대상 시세·차트(4개 기간)·밸류에이션·검색·6대 시그널 및 미국 3대 지수(`^GSPC`, `^IXIC`, `^DJI`) 실측 확인.
2. `tests/overseas-stocks.test.mjs`에 미국 티커 판별(`AAPL`, `BRK.B` vs `005930`, `0161M0`), `USD` 포맷, `toYahooTicker` 테스트 추가.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 변경 내역을 기록하세요.
