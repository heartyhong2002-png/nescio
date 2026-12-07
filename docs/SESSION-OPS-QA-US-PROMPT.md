# [품질 및 배포 세션 작업 지시서] 미국 증시 UI 통합 · E2E 스모크 검증 · 운영 배포 점검

> **역할**: 당신은 **Nescio 프로젝트의 품질(QA) 및 배포 전담 세션**입니다.  
> **목표**: 데이터·시세 세션(`docs/SESSION-DATA-US-PROMPT.md`)과 AI 브리핑 세션(`docs/SESSION-BRIEFING-US-PROMPT.md`)의 미국 증시 작업을 최종 검수하고, **홈 화면 미국 3대 지수 UI, 관심종목/상세 `🇺🇸 미국` UI, 프로덕션 E2E 스모크 테스트 및 운영 상태**를 마무리합니다.

---

## 0. 작업 순서 (필수)

- 반드시 데이터·시세 세션과 AI 브리핑 세션 작업이 `main`에 반영(또는 워킹 트리에 통합)된 뒤에 시작하세요.
- 작업 시작 전 `git status`, `git log -n 5 --oneline`으로 선행 작업 반영 여부를 먼저 확인하세요.

---

## 1. 세부 검증 및 작업 명세

### ① 홈 화면 미국 3대 지수 UI 통합 (`src/app/page.tsx`)
1. `/api/market-indices?phase=indices`가 반환하는 미국 지수(`S&P500`, `나스닥`, `다우존스`)를 홈 화면 상단 지수 영역에 **"미국 시장"** (`🇺🇸 S&P 500 · 나스닥 · 다우존스`) 섹션으로 배치하세요.
   - 기존 `국내 시장(2)` + `아시아 시장(동북아 4 + 동남아 5)`과 함께 모바일 가로 스크롤 및 데스크톱 그리드가 깨지지 않는지 확인하세요.
2. 홈 AI 시장 코멘트(`/api/market-indices?phase=comment`)가 국내·아시아에 더해 미국 장세 흐름도 자연스럽게 녹여내는지 확인하세요.

### ② 관심종목 · 종목 상세 미국 UI 검수 (`src/app/watchlist/add/page.tsx`, `src/app/stock/[ticker]/page.tsx`)
1. `/watchlist/add` 화면:
   - `🇺🇸 미국` 국가 탭에서 대표 미국 주식(`AAPL`, `NVDA`, `TSLA`, `BRK.B`, `SPY`, `QQQ`)이 정상 필터링되는지 확인.
   - 한글(`애플`, `엔비디아`) 또는 영문/티커(`PLTR`, `Palantir`) 검색 시 Yahoo 실시간 검색과 병합되어 `+ 담기`가 동작하는지 확인.
2. `/stock/[ticker]` 화면:
   - 미국 종목(`NVDA`, `BRK.B`) 진입 시 `🇺🇸 나스닥` / `🇺🇸 뉴욕` 뱃지, `USD` 현재가·시총·밸류에이션, `StockConsensusCard`(월가 IB 의견 이력 + 목표가), `StockMultiSignalCard`(6대 시그널), `BriefingFeedbackBar`가 에러 없이 모두 렌더링되는지 확인.

### ③ 미국 증시 프로덕션 E2E 스모크 테스트 (`npm run build && npm run start`)
로컬 프로덕션 서버를 띄운 뒤 아래 엔드포인트가 모두 **HTTP 200 (500/502 0건)**으로 응답하는지 검증하세요:
- `GET /api/market-indices?phase=indices` (국내 + 아시아 + 미국 3대 지수 포함 확인)
- `AAPL`, `NVDA`, `TSLA`, `BRK.B`, `SPY` 대상:
  - `GET /api/price-summary?ticker=...`
  - `GET /api/price-history?ticker=...&range=1개월`
  - `GET /api/valuation?ticker=...`
  - `GET /api/stock/[ticker]/consensus`
  - `GET /api/stock/[ticker]/signals`

### ④ 최종 품질 게이트 & 문서 동기화
1. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 4대 게이트 오류·경고 0건 통과.
2. `README.md`와 `docs/HANDOFF.md`를 한국 + 동북아(4) + 동남아(5) + **미국(NASDAQ/NYSE/AMEX)** 지원 상태로 최신화.
3. 모든 변경 사항을 `main`에 커밋·푸시하고, 남은 운영 확인 항목(Supabase 마이그레이션, Vercel 환경변수/배포 상태)을 보고하세요.
