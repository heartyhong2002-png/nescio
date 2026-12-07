# [AI 브리핑 세션 작업 지시서] 미국 증시 영문 뉴스 · 월가 IB 투자의견 이력 · AI 원인 분석 구축

> **역할**: 당신은 **Nescio 프로젝트의 AI 브리핑 및 월가 컨센서스 전담 세션**입니다.  
> **목표**: 미국 주식(`AAPL`, `NVDA`, `TSLA`, `BRK.B`, `SPY` 등)에 대해 **영문/한국어 뉴스 다중 수집, 월가 IB 개별 투자의견·목표가 이력(`upgradeDowngradeHistory`) 연동, AI 원인 분석 브리핑**을 구축합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **수정 대상 파일**:
  - `src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`, `src/lib/news-preprocessor.ts`
  - `src/lib/consensus-types.ts`, `src/lib/consensus-analyzer.ts`
  - `src/app/api/stock/[ticker]/consensus/route.ts`
  - `src/app/api/analyze/route.ts`
  - `src/components/StockConsensusCard.tsx` (월가 IB 의견 이력 표시 보강 시)
  - `tests/overseas-briefing.test.mjs`, `tests/news-preprocessor.test.mjs`
- **건드리지 말아야 할 파일**:
  - `src/lib/overseas-indices.ts`, `src/lib/kis.ts`, `src/lib/overseas-signals.ts`, `/api/stocks`, `price-summary`, `price-history`, `valuation` (데이터·시세 세션 담당)
  - `src/app/page.tsx`, `src/app/watchlist/add/page.tsx` (품질·배포 세션 담당)

---

## 1. 세부 구현 명세

### ① 미국 종목 뉴스 다중 수집 (`src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`)
1. `GLOBAL_NAME_MAP` 확장:
   - 주요 미국 대표주(`AAPL` → `"Apple"`, `NVDA` → `"Nvidia"`, `MSFT` → `"Microsoft"`, `TSLA` → `"Tesla"`, `AMZN` → `"Amazon"`, `META` → `"Meta Platforms"`, `GOOGL` → `"Alphabet Google"`, `AVGO` → `"Broadcom"`, `PLTR` → `"Palantir"`, `LLY` → `"Eli Lilly"`, `BRK.B` → `"Berkshire Hathaway"`, `SPY` → `"S&P 500 SPY"`, `QQQ` → `"Nasdaq 100 QQQ"` 등) 등록.
2. 미국 종목 뉴스 병렬 쿼리:
   - **미국 영문 Google News RSS (`hl=en-US&gl=US&ceid=US:en`)**: `"{영문명} OR {티커} stock"`
   - **한국 서학개미 보도 (`hl=ko&gl=KR` + 네이버/다음)**: `"{한글명}"` (예: `"엔비디아"`, `"테슬라"`)
   - **Yahoo Finance 종목 뉴스**: `yahooFinance.search(toYahooTicker(ticker), { newsCount: 10 })`
   - **해외 무관 기사 필터링**: `AAPL`, `V`, `COST`, `MU`처럼 일반 영어 단어와 겹치는 짧은 티커는 종목명(`Apple`, `Visa`, `Costco`, `Micron`) 기반 필터로 오탐을 방지하세요.

### ② 월가 IB 투자의견 이력 + 컨센서스 연동 (`/api/stock/[ticker]/consensus/route.ts`, `consensus-analyzer.ts`)
*(실측 확인 완료: 미국 종목은 Yahoo `quoteSummary`의 `upgradeDowngradeHistory`에 `JP Morgan`, `Bernstein`, `UBS`, `CLSA` 등 개별 IB의 투자의견·목표가·발표일이 실제로 들어옵니다.)*
1. `yahoo-finance2` `quoteSummary(toYahooTicker(ticker), { modules: ["financialData", "recommendationTrend", "upgradeDowngradeHistory"] })` 호출.
2. `upgradeDowngradeHistory.history`에서 최신 5~8건을 추출해 `AnalystReport[]` (또는 `ibActions`) 형식으로 매핑:
   - `brokerName`: `firm` (예: `JP Morgan`, `Bernstein`, `CLSA`)
   - `date`: `epochGradeDate` (`YYYY-MM-DD`)
   - `opinion`: `toGrade` (`Buy`, `Overweight`, `Outperform`, `Neutral`, `Hold` 등)
   - `targetPrice`: `currentPriceTarget` (`USD`, null 가능)
   - `title`: `action` 기반 요약 문구 생성 (예: `up` → `"투자의견 상향 (Outperform)"`, `main` → `"투자의견 유지 (Buy)"`, `init` → `"커버리지 개시 (Buy)"`, 목표가 변동 포함)
3. **월가 리포트 해설 뉴스 보강**:
   - Google News RSS(`"{영문명} analyst price target OR upgrade OR downgrade"`) 3~5건을 추가로 읽어 `consensus-analyzer.ts`에 전달하면, AI가 *"모건스탠리·JP모건 등이 목표가를 상향한 이유"*까지 3줄 요약에 반영할 수 있습니다.
4. `StockConsensusCard.tsx`에서 `reports`에 IB 이력이 들어올 때 PDF 링크가 없어도 깔끔하게 카드 행으로 렌더링되도록 확인하세요.

### ③ 미국 주식 AI 브리핑 (`/api/analyze/route.ts`)
1. `OVERSEAS_MARKET_META`에 `NASDAQ`, `NYSE`, `AMEX` (`USD` / `달러`) 추가.
2. 시세 조회 시 데이터·시세 세션의 `fetchOverseasPriceSummary(ticker)`(또는 Yahoo 폴백)와 연결되고, 1단계 프롬프트에 **원/달러(`USD`) 환율 맥락 + 미국 증시 시차/정규장 기준** 지침을 포함하세요.
3. *(선택 보강 — 가능 시)* 미국 **SEC EDGAR (`data.sec.gov`)** 무료 공식 API(`User-Agent` 헤더 필수)로 최근 `10-K`/`10-Q`/`8-K` 공시 제목만 보조 주입할 수 있으나, 1차는 Yahoo + Google News 완결성을 최우선으로 하세요.

---

## 2. 완료 기준 (Acceptance Criteria)

1. `AAPL`, `NVDA`, `TSLA`, `BRK.B` 대상:
   - 다국어 뉴스 수집 → 한국어 배치 번역(`news-translator.ts`) → `/api/analyze` 브리핑 JSON 정상 생성 확인.
   - `/api/stock/NVDA/consensus` 호출 시 `upgradeDowngradeHistory` 기반 IB 리포트 목록과 3줄 AI 요약 정상 반환 확인.
2. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 기록하세요.
