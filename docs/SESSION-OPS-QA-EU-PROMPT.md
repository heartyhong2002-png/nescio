# [품질 및 배포 · UI 통합 세션 작업 지시서] 유럽 증시(4대 지수 · 유럽 통합 탭) UI 통합 & E2E 검수

> **역할**: 당신은 **Nescio 프로젝트의 UI 통합 · 품질(QA) · 배포 전담 세션**입니다.  
> **목표**: 데이터·시세 세션(`docs/SESSION-DATA-EU-PROMPT.md`)과 AI 브리핑 세션(`docs/SESSION-BRIEFING-EU-PROMPT.md`)의 유럽 증시 작업을 현재 디자인 시스템(토스+보라 리디자인 포함 최신 `main`)에 깔끔하게 통합하고 E2E 검수를 완료합니다.

---

## 0. 작업 시작 조건 (필수)

- 반드시 **데이터·시세 세션**과 **AI 브리핑 세션**의 유럽 증시 작업(및 진행 중인 리디자인이 있다면 해당 커밋)이 `main`에 반영된 뒤에 시작하세요.
- 작업 전 `git status`, `git log -n 5 --oneline`, `docs/HANDOFF.md`를 먼저 확인하세요.

---

## 1. UI 통합 명세

### ① 홈 화면 `🇪🇺 유럽` 4대 지수 연동 (`src/app/page.tsx`)
1. `/api/market-indices?phase=indices`가 반환하는 유럽 4대 지수(`유로스톡스50`, `영국FTSE`, `독일DAX`, `프랑스CAC`)를 홈 화면 지수 스트립에 연결하세요.
   - 권역 탭(`[국내] [미국] [아시아] [유럽]`)이 있다면 `유럽` 탭에 4개 카드를 배치하고, 기존 레이아웃이라면 4개 카드가 모바일 가로 스크롤/데스크톱 그리드에서 깨지지 않게 표시하세요.
2. 홈 AI 시장 코멘트(`/api/market-indices?phase=comment`)가 유럽 지수 흐름도 자연스럽게 참조하는지 확인하세요.

### ② 관심종목 · 종목 상세 유럽 UI 검수 (`src/app/watchlist/add/page.tsx`, `src/app/stock/[ticker]/page.tsx`, `src/components/CauseDetailView.tsx`)
1. `/watchlist/add`:
   - `🇪🇺 유럽` 단일 통합 탭에서 `AZN.L`, `SAP.DE`, `MC.PA`, `ASML.AS`, `NESN.SW` 등 유럽 대표주가 정상 표시·검색되는지 확인.
2. `/stock/[ticker]` & `CauseDetailView.tsx`:
   - `🇬🇧 런던`, `🇩🇪 프랑크푸르트`, `🇫🇷 파리`, `🇳🇱 암스테르담`, `🇨🇭 스위스` 뱃지 및 `GBP`, `EUR`, `CHF` 통화 표기 확인.
   - `CauseDetailView.tsx`의 `LANGUAGE_BADGES`에 `de: "독일 현지"`, `fr: "프랑스 현지"`, `nl: "네덜란드 현지"` 추가.

### ③ 유럽 증시 프로덕션 E2E 스모크 테스트 (`npm run build && npm run start`)
- `GET /api/market-indices?phase=indices`: 유럽 4대 지수 포함 HTTP `200`
- `AZN.L`, `SAP.DE`, `MC.PA`, `ASML.AS`, `NESN.SW` 대상:
  - `GET /api/price-summary?ticker=AZN.L` (`GBP` **145.xx** 범위 확인 — 펜스 14,500대 오표시 절대 금지!)
  - `GET /api/price-history?ticker=...&range=1개월`
  - `GET /api/valuation?ticker=...`
  - `GET /api/stock/[ticker]/consensus` (`AZN.L` 목표가 파운드 단위 일치 확인!)
  - `GET /api/stock/[ticker]/signals`
- 모두 HTTP `200` (500/502 0건) 확인.

### ④ 최종 품질·보안 게이트 & 문서 최신화
- `npm audit --omit=dev` (0 vulnerabilities), `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과.
- `README.md`, `docs/HANDOFF.md` 최신화 후 `main` 커밋·푸시하세요.
