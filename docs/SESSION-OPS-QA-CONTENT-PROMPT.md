# [품질 및 배포 · UI 통합 세션 작업 지시서] 5대 신규 콘텐츠 UI 조립 · E2E 검증 · 배포 마감

> **역할**: 당신은 **Nescio 프로젝트의 UI 통합 · 품질(QA) · 배포 전담 세션**입니다.  
> **목표**: 데이터·시세 세션(`docs/SESSION-DATA-CONTENT-PROMPT.md`)과 AI 브리핑 세션(`docs/SESSION-BRIEFING-CONTENT-PROMPT.md`)이 구축한 5대 기능의 API·라이브러리를 **실제 화면에 통합하고 E2E 검증 및 배포 마감**을 수행합니다.

---

## 0. 작업 시작 조건 (필수)

- 반드시 **데이터·시세 세션**과 **AI 브리핑 세션**의 작업이 `main`에 반영된 뒤에 실행하세요.
- 작업 전 `git status`, `git log -n 5 --oneline`, `docs/HANDOFF.md` 상단을 읽어 두 세션이 만든 API 경로와 컴포넌트 시그니처를 먼저 확인하세요.

---

## 1. UI 통합 명세

### ① 홈 화면 (`src/app/page.tsx`) — 모닝 브리핑 + 오늘의 퀴즈 + 다가오는 캘린더
1. **밤사이 1분 모닝 브리핑 카드**: `GET /api/morning-briefing` 연동 (로딩 스켈레톤 및 실패 시 조용한 폴백).
2. **다가오는 주요 일정 프리뷰**: `GET /api/calendar` 연동하여 가장 가까운 FOMC/실적/배당 D-Day 최대 3~4건 표시.
3. **오늘의 투자 퀴즈 위젯**: `getDailyQuiz()`를 활용해 홈 하단 또는 사이드에 인터랙티브 1분 퀴즈 카드 배치(정답 클릭 시 즉시 해설 표시).

### ② 종목 상세 화면 (`src/app/stock/[ticker]/page.tsx`) — 글로벌 밸류체인 + 용어 툴팁 + 비교 바로가기
1. **글로벌 밸류체인 카드**: `GET /api/stock/[ticker]/value-chain` 연동하여 연관된 해외/국내 파트너 종목 칩/카드 렌더링 (클릭 시 해당 종목 상세로 바로 이동!).
2. **용어 툴팁 연동**: AI 브리핑 요약/원인 설명 또는 재무지표 라벨(`PER`, `PBR`, `배당수익률` 등)에 `<GlossaryText />`를 적용해 초보자가 모르는 단어를 바로 눌러볼 수 있게 개선.
3. **"다른 종목과 비교하기" 버튼**: 클릭 시 `/compare?tickers={현재티커}`로 이동.

### ③ 종목 맞대결 비교 & 쏠림 진단 페이지 (`src/app/compare/page.tsx` 신설 + 내비게이션 연결)
1. **종목 비교 UI**:
   - 내 관심종목 또는 검색에서 2~3개 종목을 선택하면 `GET /api/compare?tickers=...`와 `POST /api/compare/analyze`를 호출해 나란히 비교표(현재가·수익률·PER/PBR·배당·목표가 상승여력)와 AI 비교평을 표시.
2. **내 관심종목 쏠림 진단 카드**:
   - 현재 로그인/로컬 관심종목 목록을 기반으로 국가별·섹터별 비중 바 + AI 분산 코멘트 표시.
3. **내비게이션 연결 (`src/components/SiteHeader.tsx`, `src/components/BottomNav.tsx`)**:
   - 데스크톱 사이드바 및 모바일 탭/헤더에서 `/compare`("종목 비교") 및 캘린더(`/alerts` 또는 `/compare`)로 자연스럽게 이동할 수 있도록 연결.

### ④ 알림/캘린더 화면 보강 (`src/app/alerts/page.tsx`)
- 기존 알림 화면에 `GET /api/calendar?tickers={관심종목들}`를 연동하여 **내 관심종목 실적 발표·배당락 & FOMC 풀 캘린더**를 확인할 수 있게 확장.

---

## 2. 검증 및 마감 기준 (Acceptance Criteria)

1. **프로덕션 E2E 스모크 테스트 (`npm run build && npm run start`)**:
   - `/`, `/compare`, `/alerts`, `/stock/NVDA`, `/stock/005930` SSR/클라이언트 렌더링 및 신규 API(`/api/stock/NVDA/value-chain`, `/api/calendar`, `/api/compare`, `/api/compare/analyze`, `/api/morning-briefing`) 전체 **HTTP 200 (500/502 0건)** 확인.
2. **4대 품질 게이트 전원 통과**:
   - `npm test`
   - `npm run lint` (0 errors, 0 warnings)
   - `npx tsc --noEmit`
   - `npm run build`
3. **문서 최신화 및 푸시**:
   - `README.md`, `docs/HANDOFF.md`, `docs/PROJECT-STRUCTURE.md`를 5대 신규 기능 포함 상태로 최신화하고 `main`에 커밋·푸시하세요.
