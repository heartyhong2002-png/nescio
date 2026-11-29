# [AI 브리핑 세션 작업 지시서] 해외 주식(일본 · 중국 · 홍콩 · 대만) 뉴스 수집 · AI 원인 분석 · 상세 화면 연동

> **역할**: 당신은 **Nescio 프로젝트의 AI 브리핑 및 뉴스 파이프라인 전담 세션**입니다.  
> **선행 조건**: 데이터·시세 세션([`docs/ASIA-STOCKS-DATA-PROMPT.md`](ASIA-STOCKS-DATA-PROMPT.md))에서 구축하는 해외 주식 시세·검색·차트·밸류에이션 계층(`src/lib/overseas-stocks.ts`, `isOverseasTicker`, `Currency` 등)과 이어지는 작업입니다.  
> (아직 `overseas-stocks.ts`가 머지되지 않았다면 티커 접미사 `.T`, `.SS`, `.SZ`, `.HK`, `.TW`, `.TWO` 기반 헬퍼를 재사용 가능하게 분리해 충돌을 피하세요.)

---

## 0. 작업 범위 및 경계

- **포함 범위**:
  1. 해외 종목 다중 뉴스 수집 확장 (`src/lib/news-sources.ts`)
  2. 해외 종목 시세 + 통화/환율 맥락을 반영한 AI 브리핑 (`/api/analyze`)
  3. 종목 상세 페이지 및 국내 전용 보조 카드(`/api/stock/[ticker]/consensus`, `/api/stock/[ticker]/signals`, `src/app/stock/[ticker]/page.tsx`)의 해외 종목 안전 처리
- **제외 범위**:
  - `src/app/api/price-summary`, `price-history`, `valuation`, `stocks`의 시세/차트 수집 로직은 데이터·시세 세션 담당이므로 건드리지 마세요.

---

## 1. 세부 구현 명세

### ① 해외 종목 다국어 뉴스 수집 확장 (`src/lib/news-sources.ts`)
1. **국가별 로케일 Google News RSS 병렬 수집 (실측 검증 완료)**:
   - 기존 한국어(`hl=ko&gl=KR`) · 영어(`hl=en-US&gl=US`) 외에, 해외 티커의 거래소 접미사에 따라 **현지 언어 Google News RSS**를 병렬 호출합니다:
     - 🇯🇵 일본 (`.T`): `hl=ja&gl=JP&ceid=JP:ja` (예: `トヨタ OR 7203`)
     - 🇹🇼 대만 (`.TW`, `.TWO`): `hl=zh-TW&gl=TW&ceid=TW:zh-Hant` (예: `台積電 OR 2330`)
     - 🇨🇳 중국 본토 (`.SS`, `.SZ`): `hl=zh-CN&gl=CN&ceid=CN:zh-Hans` (예: `贵州茅台 OR 600519`)
     - 🇭🇰 홍콩 (`.HK`): `hl=zh-HK&gl=HK&ceid=HK:zh-Hant` (예: `騰訊 OR 0700`)
   - 주요 대표주에 대해 영문명(`GLOBAL_NAME_MAP`)과 현지명(`LOCAL_NAME_MAP`)을 매핑하고, 매핑에 없는 해외 종목은 티커 숫자/코드 + 영문명(`shortName`)으로 자동 쿼리합니다.
   - 현지어(일본어·중국어 간체/번체) 헤드라인은 그대로 `NewsItem`에 담아 1단계·2단계 LLM에 전달하면 LLM이 한국어로 자연스럽게 해석·요약합니다(`language` 필드에 `"ja" | "zh-CN" | "zh-TW" | "en" | "ko"` 표기).
2. **Yahoo Finance 뉴스 보강 (병렬)**:
   - `yahooFinance.search(ticker, { newsCount: 10 })`의 `news` 배열을 `NewsItem`으로 변환해 Google News RSS와 병합(제목 중복 제거, 타임아웃 4.5초).
3. **기존 국내 종목 동작 보존**:
   - 국내 티커는 기존 네이버·Daum·한경·아경·Google News 병렬 집계를 그대로 유지.

### ② 해외 종목 AI 원인 분석 (`/api/analyze/route.ts`)
1. **시세 조회 분기**:
   - 현재 `getPriceForTicker(ticker)`(KRX 전용)만 호출하고 있으므로, 해외 티커(`.T`, `.SS`, `.SZ`, `.HK`, `.TW`, `.TWO`)인 경우 `fetchOverseasPriceSummary(ticker)`(또는 Yahoo `quote`)로 시세를 가져오도록 분기.
2. **통화 · 환율 · 다국어 뉴스 컨텍스트 반영 (`buildRawAnalysisPrompt`)**:
   - 시세 표기 시 `"원"` 대신 해당 종목의 통화 단위(`JPY 엔`, `CNY 위안`, `HKD 홍콩달러`, `TWD 대만달러`)를 정확히 표기.
   - 현지어(일어/중문/영문) 뉴스가 섞여 들어오므로 1단계 프롬프트에 *"외국어 기사 원문을 한국어로 정확히 해석하되 사실만 추출"* 지침을 추가.
   - 기존 `fetchMajorRatesSummary()`의 수출입은행 환율(엔/원, 위안/원, 홍콩달러/원 등)을 해외 종목 분석 맥락에 자연스럽게 연결.
3. **2단계 쩐형 재작성 & 폴백 체인 유지**:
   - `NVIDIA (nemotron-3.5-super-vl-120b-a12b)` → `NVIDIA-Lightning` → `Groq (openai/gpt-oss-120b)` → `Gemini (gemini-3.8-flash)` 폴백 체인 및 영속 캐시(`stock_analyses`) 구조 그대로 유지 (`stock_analyses.ticker`는 `text` 컬럼이라 마이그레이션 불필요).

### ③ 해외 종목 전문가 컨센서스 연동 & 국내 전용 보조 기능 안전 처리
1. **`/api/stock/[ticker]/consensus` — Yahoo `quoteSummary` 기반 해외 컨센서스 지원 (실측 검증 완료)**:
   - 국내 티커는 기존 네이버 증권 리서치 크롤러를 그대로 유지합니다.
   - 해외 티커(`.T`, `.SS`, `.SZ`, `.HK`, `.TW`, `.TWO`)인 경우, `yahooFinance.quoteSummary(ticker, { modules: ["financialData", "recommendationTrend"] })`를 호출해 글로벌/현지 애널리스트 통합 컨센서스를 반환합니다:
     - `averageTargetPrice` (`financialData.targetMeanPrice`), `highTargetPrice` (`targetHighPrice`), `lowTargetPrice` (`targetLowPrice`), `currency`
     - `analystCount` (`financialData.numberOfAnalystOpinions`), `recommendationKey` (`strong_buy` / `buy` / `hold` / `sell`)
     - `recommendationTrend` (`strongBuy`, `buy`, `hold`, `sell`, `strongSell` 건수 분포)
   - 개별 PDF 리포트 목록(`reports`)은 빈 배열 `[]`로 두되, 위 정량 컨센서스 수치를 바탕으로 LLM(또는 룰베이스)이 *"글로벌·현지 애널리스트 N명의 평균 목표가는 X이며 매수 의견이 우세합니다"* 형태의 3줄 AI 요약을 생성합니다.
   - **주의**: 기존 `tests/cost-apis.test.mjs`의 영숫자 정규식 테스트를 깨지 않도록 티커 검증 시 `.` 허용 여부와 테스트 호환성을 반드시 확인하세요.
2. **`/api/stock/[ticker]/signals` — 국내 전용 기능 안전 우회**:
   - KRX 수급/DART 공시 전용이므로 해외 티커는 400/500 오류 대신 지원 안 됨 상태(`isOverseasUnsupported: true` 등)를 안전하게 반환해 화면 깨짐 방지.
3. **종목 상세 화면 (`src/app/stock/[ticker]/page.tsx`, `src/components/StockConsensusCard.tsx`)**:
   - 해외 종목일 때 상단에 시장 뱃지(`🇯🇵 도쿄`, `🇨🇳 상해/심천`, `🇭🇰 홍콩`, `🇹🇼 대만`) 및 현지 통화 가격 표시.
   - `StockConsensusCard`: 해외 종목일 때 개별 리포트 목록 대신 **애널리스트 참여 수 · 평균 목표가/범위 · 매수/중립/매도 비율 바 + AI 요약**을 표시.
   - 6대 시그널 카드는 해외 종목일 때 에러 배너 대신 깔끔하게 비노출 또는 안내 문구로 처리.

---

## 2. 완료 기준 (Acceptance Criteria)

1. **실측 확인**:
   - `7203.T`(도요타), `0700.HK`(텐센트), `2330.TW`(TSMC) 등 해외 종목으로 `/api/analyze` 호출 시 현지 통화 시세 + 해외/국내 뉴스를 근거로 한 AI 브리핑 JSON이 정상 반환되는지 확인.
   - 해외 종목 상세 페이지 진입 시 컨센서스/시그널 카드에서 콘솔 에러나 400/500 배너가 뜨지 않는지 확인.
2. **품질 게이트 전원 통과**:
   - `npm test`
   - `npm run lint`
   - `npx tsc --noEmit`
   - `npm run build`
3. **인수인계 기록**:
   - 변경 파일, 프롬프트/스키마 영향, 검증 결과를 `docs/HANDOFF.md` 상단에 기록하세요.
