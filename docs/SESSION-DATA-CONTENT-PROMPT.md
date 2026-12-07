# [데이터 및 시세 세션 작업 지시서] 글로벌 밸류체인 · 실적/배당/매크로 캘린더 · 종목 비교 데이터 API

> **역할**: 당신은 **Nescio 프로젝트의 데이터 및 시세 백엔드 전담 세션**입니다.  
> **목표**: 5대 신규 콘텐츠 중 **데이터·API 계층 3종**(① 글로벌 밸류체인 맵 API, ② 실적·배당·FOMC 캘린더 API, ③ 다중 종목 비교 집계 API)을 구축합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **수정/생성 대상 파일 (본 세션 전용)**:
  - `src/lib/value-chain.ts` (신규)
  - `src/app/api/stock/[ticker]/value-chain/route.ts` (신규)
  - `src/lib/calendar-events.ts` (신규)
  - `src/app/api/calendar/route.ts` (신규)
  - `src/app/api/compare/route.ts` (신규)
  - `tests/content-data-apis.test.mjs` (신규)
- **절대 건드리지 말아야 할 파일**:
  - AI 브리핑 세션 파일 (`src/lib/compare-analyzer.ts`, `morning-briefing.ts`, `glossary.ts`, `/api/compare/analyze`, `/api/morning-briefing`, `GlossaryText.tsx`)
  - UI/페이지 파일 (`src/app/page.tsx`, `src/app/stock/[ticker]/page.tsx`, `src/app/alerts/page.tsx`, `src/app/compare/page.tsx`, `BottomNav.tsx`, `SiteHeader.tsx`)

---

## 1. 세부 구현 명세

### ① 국경 없는 글로벌 밸류체인 맵 (`src/lib/value-chain.ts`, `GET /api/stock/[ticker]/value-chain`)
1. **글로벌 밸류체인 그래프 (`VALUE_CHAIN_MAP`)**:
   - 한국·미국·일본·대만·중국·동남아 상장사를 국경 없이 연결하는 핵심 산업군/공급망 매핑 구축:
     - **AI 반도체**: `NVDA` ↔ `2330.TW`(TSMC), `000660`(SK하이닉스), `005930`(삼성전자), `8035.T`(도쿄일렉트론), `6857.T`(어드반테스트), `AMD`, `AVGO`
     - **모바일·빅테크 생태계**: `AAPL` ↔ `2317.TW`(폭스콘), `005930`(삼성전자), `6758.T`(소니), `0981.HK`(SMIC)
     - **전기차·배터리**: `TSLA` ↔ `300750.SZ`(CATL), `373220`(LG에너지솔루션), `002594.SZ`(BYD), `005380`(현대차), `7203.T`(도요타), `VIC.VN`(빈그룹)
     - **글로벌 이커머스·플랫폼**: `AMZN` ↔ `9988.HK`(알리바바), `0700.HK`(텐센트), `035420`(네이버)
     - **동남아·글로벌 금융**: `JPM` ↔ `D05.SI`(DBS), `BBCA.JK`(BCA), `1155.KL`(메이뱅크), `8306.T`(MUFG)
   - 각 연결 노드에는 `{ ticker, name, market, relationLabel }` 포함 (예: `"파운드리 핵심 파트너"`, `"HBM 메모리 공급"`, `"글로벌 경쟁사"`).
2. **API (`GET /api/stock/[ticker]/value-chain`)**:
   - 연관 종목 최대 6개의 현재가·등락률·통화(`currency`)를 기존 시세 조회 함수(`getPriceForTicker`, `fetchOverseasPriceSummary`)로 병렬 조회해 반환 (5분 인메모리 캐시, 부분 실패 시 해당 노드 시세만 `null` 처리).
   - 매핑에 없는 종목이면 빈 배열 `{ ticker, related: [] }`을 HTTP 200으로 반환.

### ② 실적 발표 · 배당락 · FOMC 캘린더 (`src/lib/calendar-events.ts`, `GET /api/calendar`)
1. **거시 일정 팩트 DB (`MACRO_EVENTS_2026_2027`)**:
   - 2026년 12월 ~ 2027년 상반기 주요 FOMC 회의, 미국 CPI 발표, 한국은행 금통위 등 주요 매크로 일정과 초보자용 한 줄 관전 포인트 제공.
2. **종목별 실적·배당 일정 (`fetchStockCalendarEvents(tickers)`)**:
   - 해외/미국 티커(`isOverseasTicker(ticker)`)에 대해 `yahooFinance.quoteSummary(toYahooTicker(ticker), { modules: ["calendarEvents"] })`를 호출해 `earningsDate`(실적 발표 예정일), `exDividendDate`(배당락일), `earningsAverage`(예상 EPS) 추출(6시간 캐시, 실패 시 빈 배열).
3. **API (`GET /api/calendar?tickers=NVDA,AAPL,005930`)**:
   - 오늘 기준 다가오는 순(`D-Day` 계산 포함)으로 매크로 이벤트 + 종목 실적/배당 이벤트를 합쳐 반환 (`{ events: CalendarEventItem[] }`).

### ③ 다중 종목 맞대결 비교 집계 (`GET /api/compare?tickers=005930,NVDA,2330.TW`)
1. 최대 3개 티커를 받아 각 종목의:
   - 기본 정보(`ticker`, `name`, `market`, `currency`)
   - 현재가·등락률·시가총액 (`Price`)
   - 밸류에이션 (`PER`, `PBR`, `배당수익률`)
   - 최근 1개월·1년 주가 수익률 (`price-history` 기반 계산)
   - 애널리스트 평균 목표가 및 상승여력 (`upsidePercent`)
   를 병렬로 집계하여 반환 (`Promise.allSettled`, 개별 종목 실패가 전체 비교를 막지 않도록 방어).

---

## 2. 완료 기준 (Acceptance Criteria)

1. `tests/content-data-apis.test.mjs`를 작성해 밸류체인 매핑 조회, 캘린더 D-Day 정렬/병합, 비교 수익률 계산 로직을 검증하세요.
2. 실제 종목(`NVDA`, `AAPL`, `005930`, `2330.TW`)으로 `/api/stock/NVDA/value-chain`, `/api/calendar?tickers=NVDA,AAPL`, `/api/compare?tickers=005930,NVDA,2330.TW` 실측 응답을 확인하세요.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 API 스펙을 기록하세요.
