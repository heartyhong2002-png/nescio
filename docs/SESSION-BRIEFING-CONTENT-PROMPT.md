# [AI 브리핑 세션 작업 지시서] 종목 비교 AI · 밤사이 모닝 브리핑 · 초보자 용어 사전/툴팁 & 퀴즈

> **역할**: 당신은 **Nescio 프로젝트의 AI 분석 및 교육 콘텐츠 전담 세션**입니다.  
> **목표**: 5대 신규 콘텐츠 중 **AI 해설·교육 계층 3종**(① 종목 맞대결 비교 & 쏠림 진단 AI, ② 밤사이 글로벌 모닝 브리핑 API, ③ 초보자 용어 사전 + 툴팁 컴포넌트 + 오늘의 퀴즈)을 구축합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **수정/생성 대상 파일 (본 세션 전용)**:
  - `src/lib/compare-analyzer.ts` (신규)
  - `src/app/api/compare/analyze/route.ts` (신규)
  - `src/lib/morning-briefing.ts` (신규)
  - `src/app/api/morning-briefing/route.ts` (신규)
  - `src/lib/glossary.ts` (신규)
  - `src/components/GlossaryText.tsx` (신규 — 클라이언트 용어 하이라이트/팝오버 컴포넌트)
  - `tests/content-ai-features.test.mjs` (신규)
- **절대 건드리지 말아야 할 파일**:
  - 데이터·시세 세션 파일 (`value-chain.ts`, `calendar-events.ts`, `/api/calendar`, `/api/compare/route.ts`, `/api/stock/[ticker]/value-chain`)
  - 기존 페이지 파일 (`src/app/page.tsx`, `src/app/stock/[ticker]/page.tsx`, `src/app/alerts/page.tsx`, `BottomNav.tsx`) — UI 연결은 품질·배포·통합 세션이 담당합니다.

---

## 1. 세부 구현 명세

### ① 종목 맞대결 AI 비교평 & 포트폴리오 쏠림 진단 (`src/lib/compare-analyzer.ts`, `POST /api/compare/analyze`)
1. **비교 분석 (`analyzeStockComparison`)**:
   - 입력: 비교 대상 2~3개 종목의 이름, 티커, 시장, 통화, 현재가, PER/PBR/배당수익률, 목표가 상승여력.
   - 출력 JSON:
     - `headline`: 한 줄 비교 결론 (예: *"성장 폭발력 엔비디아 vs 안정적 배당·가치 삼성전자"*)
     - `summary`: 초보자 눈높이의 3줄 비교 해설 (절대 매수/매도 지시 금지)
     - `highlights`: 종목별 1줄 강점/주의점 포인트
2. **관심종목 쏠림 진단 (`analyzeWatchlistBalance`)**:
   - 입력: 사용자의 관심종목 목록 (`Stock[]`).
   - 국가별 비중(`KR`, `US`, `JP`, `CN`, `TW`, `SEA`)과 섹터 분포를 계산하고, 특정 국가/섹터 비중이 60% 이상일 때 *"현재 관심종목의 X%가 미국 기술주에 집중되어 있어요"* 같은 진단 + AI 분산 조언 2줄을 반환.
3. **LLM 폴백**: `resolveGroqModel()` (`openai/gpt-oss-120b`) → `resolveGeminiModel()` (`gemini-3.5-flash`) → 무중단 룰베이스 폴백 + 30분 캐시.

### ② 밤사이 글로벌 모닝 브리핑 (`src/lib/morning-briefing.ts`, `GET /api/morning-briefing`)
1. **수집 데이터**:
   - 기존 `fetchUsIndices()`, `fetchAsiaIndices()`, `fetchDomesticIndices()`(또는 `overseas-indices.ts`), `fetchLatestExchangeRates()`(`USD`, `JPY`)를 재사용해 밤사이 미국 장 마감 흐름과 원/달러 환율 변화를 요약.
   - 쿼리 파라미터 `?tickers=NVDA,005930`가 있으면 해당 관심종목 시세를 참고해 개인화 포인트 1줄 추가.
2. **출력 스키마 (`MorningBriefing`)**:
   - `greetingTitle`: 예) *"오늘 아침 1분 글로벌 브리핑"*
   - `marketMood`: `"bullish" | "bearish" | "mixed"`
   - `bulletPoints`: 3줄 핵심 요약 (① 간밤 미국 증시, ② 환율·매크로, ③ 오늘 한국/아시아 장 체크포인트)
   - `generatedAt`: ISO timestamp
   - 30분 인메모리 캐시 + 룰베이스 폴백 필수 (외부 API 장애 시에도 절대 500 반환 금지).

### ③ 초보자 용어 사전 · 본문 툴팁 · 오늘의 투자 퀴즈 (`src/lib/glossary.ts`, `src/components/GlossaryText.tsx`)
1. **`src/lib/glossary.ts`**:
   - Nescio 앱 전반에 자주 등장하는 핵심 금융·공시·매크로 용어 **35개 이상** 수록 (`PER`, `PBR`, `EPS`, `ROE`, `시가총액`, `배당수익률`, `배당락`, `컨센서스`, `목표주가`, `공매도`, `의무보유확약`, `수요예측`, `유통가능물량`, `유상증자`, `8-K`, `10-K`, `10-Q`, `TDnet`, `DART`, `VIX`, `장단기 금리차`, `FOMC`, `CPI`, `환율`, `엔캐리 트레이드`, `어닝 서프라이즈` 등).
   - 각 용어: `{ term, aliases, shortDesc, example, category }`.
   - **오늘의 투자 퀴즈 (`getDailyQuiz(dateStr)`)**: 날짜 기반으로 매일 1문제씩 순환 노출되는 객관식 4지선다 퀴즈 15개 이상 수록 (정답 인덱스 + 초보자용 2줄 해설 포함).
2. **`src/components/GlossaryText.tsx` (`"use client"`)**:
   - `<GlossaryText text={...} />` 형태로 텍스트를 넘기면 본문에 포함된 용어를 은은한 점선 밑줄 버튼으로 강조하고, 클릭/탭 시 화면이 깨지지 않는 깔끔한 인라인/모달 툴팁으로 `shortDesc`와 `example`을 보여줍니다.
   - 이미 다른 링크나 UI를 망가뜨리지 않도록 순수 텍스트 렌더링 대체용으로 가볍게 구현하세요.

---

## 2. 완료 기준 (Acceptance Criteria)

1. `tests/content-ai-features.test.mjs`를 작성해 용어 매칭/툴팁 분할, 일일 퀴즈 순환, 쏠림 비중 계산, 모닝 브리핑/비교 분석 룰베이스 폴백을 검증하세요.
2. `/api/morning-briefing` 및 `/api/compare/analyze` 실측 응답을 확인하세요.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 API/컴포넌트 사용법을 기록하세요.
