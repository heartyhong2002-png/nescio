# [데이터 및 시세 세션 작업 지시서] 유럽 증시(영국·독일·프랑스·네덜란드·스위스) 시세·차트·4대 지수 구축

> **역할**: 당신은 **Nescio 프로젝트의 데이터 및 시세 백엔드 전담 세션**입니다.  
> **목표**: 기존 한국·아시아·미국 시장 구조에 **유럽 5대 거래소(`.L`, `.DE`, `.PA`, `.AS`, `.SW`)**와 **유럽 핵심 4대 지수(`Euro Stoxx 50`, `FTSE 100`, `DAX`, `CAC 40`)**를 추가합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **수정 대상 파일**:
  - `src/lib/types.ts`, `src/lib/format.ts`
  - `src/lib/overseas-stocks.ts`, `src/lib/overseas-indices.ts`
  - `src/lib/overseas-signals.ts`, `src/lib/overseas-signals-helpers.ts`
  - `src/lib/value-chain.ts` (ASML·LVMH·SAP·아스트라제네카 등 유럽 밸류체인 보강 시)
  - `tests/overseas-stocks.test.mjs`
- **건드리지 말아야 할 파일**:
  - `src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`, `src/app/api/analyze/route.ts`, `src/app/api/stock/[ticker]/consensus/route.ts` (AI 브리핑 세션 담당)
  - `src/app/**/page.tsx`, `src/app/globals.css`, `src/components/**` (UI 통합 / 리디자인 세션 담당)

---

## 1. 대상 거래소 · 지수 · 실측 주의사항

### ① 거래소 & 통화 (`src/lib/types.ts`, `src/lib/format.ts`, `src/lib/overseas-stocks.ts`)
| 국가 | 거래소(`OverseasMarket`) | 접미사 | 통화(`Currency`) | 타임존 | 대표 종목 예시 |
| :---: | :--- | :---: | :---: | :--- | :--- |
| 🇬🇧 영국 | `"LSE"` | `.L` | `"GBP"` | `Europe/London` | `AZN.L`(아스트라제네카), `SHEL.L`(쉘), `HSBA.L`(HSBC), `ULVR.L`(유니레버) |
| 🇩🇪 독일 | `"XETRA"` | `.DE` | `"EUR"` | `Europe/Berlin` | `SAP.DE`(SAP), `SIE.DE`(지멘스), `MBG.DE`(벤츠), `ALV.DE`(알리안츠) |
| 🇫🇷 프랑스 | `"PAR"` | `.PA` | `"EUR"` | `Europe/Paris` | `MC.PA`(LVMH), `OR.PA`(로레알), `AIR.PA`(에어버스), `RMS.PA`(에르메스) |
| 🇳🇱 네덜란드 | `"AMS"` | `.AS` | `"EUR"` | `Europe/Amsterdam` | `ASML.AS`(ASML), `ADYEN.AS`(아디엔) |
| 🇨🇭 스위스 | `"SIX"` | `.SW` | `"CHF"` | `Europe/Zurich` | `NESN.SW`(네슬레), `NOVN.SW`(노바티스), `ROG.SW`(로슈) |

- **UI 필터 그룹핑**: `CountryCode`에 `"EU"` 추가, `COUNTRY_FILTERS`에 `{ code: "EU", label: "🇪🇺 유럽" }` 1개 통합 탭만 추가해 필터 과밀을 방지하세요. (`getStockCountry`에서 위 5개 거래소/접미사를 모두 `"EU"`로 반환, `getMarketBadgeLabel`은 `🇬🇧 런던` / `🇩🇪 프랑크푸르트` / `🇫🇷 파리` / `🇳🇱 암스테르담` / `🇨🇭 스위스` 구분 반환)

### ② 🚨 치명적 실측 함정: 영국(`.L`) `GBp` 펜스 단위 정규화 필수
컨트롤타워 실측 결과:
- Yahoo Finance에서 영국 종목(`AZN.L`, `SHEL.L`)의 `quote.currency`는 대문자 `GBP`가 아니라 **소문자 `p`인 `"GBp"`(Pence, 1/100 파운드)**로 반환됩니다 (`AZN.L`: `14568 GBp` = `145.68 GBP`).
- `normalizeOverseasQuoteToPrice`, `normalizeOverseasChartQuotes` (`open`, `high`, `low`, `close`), `fetchOverseasValuation`에서 원천 통화가 `"GBp"` 또는 `"GBX"`(대소문자 구분 체크 주의!)인 경우 **가격을 반드시 `/ 100` 하여 `"GBP"`(파운드)로 정규화**하세요. (단, `marketCap`은 이미 파운드 총액이므로 나누지 마세요!)

### ③ 유럽 핵심 4대 지수 (`src/lib/overseas-indices.ts`, `src/lib/types.ts`)
- `MarketIndex["name"]`에 `"유로스톡스50" | "영국FTSE" | "독일DAX" | "프랑스CAC"` 추가.
- `fetchEuropeIndices(): Promise<MarketIndex[]>` 구현 (`^STOXX50E`, `^FTSE`, `^GDAXI`, `^FCHI` — 4.5초 타임아웃 · 3분 캐시 · 15분 stale 폴백 구조 동일 적용).
- `/api/market-indices/route.ts`에서 기존 국내·미국·아시아와 함께 `europe` 지수도 병렬 반환(하위 호환 유지).

### ④ 유럽 대표주 큐레이션 + 실시간 검색 + 6대 시그널
- `EU_FEATURED_STOCKS` 20종 이상 등록 및 `searchOverseasStocks`에서 유럽 거래소(`LSE`, `GER`, `PAR`, `AMS`, `EBS`) `EQUITY`/`ETF` 필터 허용.
- `overseas-signals-helpers.ts`에 유럽 대표주 Peer 매핑 추가(예: `ASML.AS` ↔ `NVDA`/`2330.TW`/`8035.T`, `MC.PA` ↔ `RMS.PA`/`OR.PA`, `SAP.DE` ↔ `MSFT`/`CRM`).

---

## 2. 완료 기준 (Acceptance Criteria)

1. `AZN.L`, `SAP.DE`, `MC.PA`, `ASML.AS`, `NESN.SW` 및 유럽 4대 지수(`^STOXX50E`, `^FTSE`, `^GDAXI`, `^FCHI`) 실측 확인 — 특히 `AZN.L`이 `145.xx GBP`(펜스 `14568` 아님)로 정상 환산되는지 반드시 검증.
2. `tests/overseas-stocks.test.mjs`에 유럽 5개 접미사 판별, `GBp -> GBP (/ 100)` 정규화, `EUR`/`GBP`/`CHF` 포맷 테스트 추가.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 변경 내역을 기록하세요.
