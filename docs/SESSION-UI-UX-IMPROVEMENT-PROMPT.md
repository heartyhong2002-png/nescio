# 화면·사용성 개선 세션 인수인계 프롬프트

Nescio 프로젝트의 **화면(UI) 완성도와 사용자 경험(UX)**을 전반적으로 개선해 주세요.
이번 세션의 작업 범위는 **프론트엔드 화면, 레이아웃, 인터랙션, 내비게이션, CSS 디자인 시스템**입니다.

## 필수 제약사항 (반드시 준수)
1. **백엔드·데이터 수집·AI·보안 로직은 수정하지 마세요**: `src/app/api/**` 라우트 핸들러, 뉴스·공시·리포트 수집기, LLM 프롬프트/분석기, DB 마이그레이션, `src/lib/security.ts`(`safeExternalUrl`, `isValidTicker`, `rateLimit`)의 계약을 변경하지 마세요.
2. **기존 보안·품질 규칙 유지**:
   - `dangerouslySetInnerHTML` 사용 금지.
   - 모든 외부 링크(`href`)는 기존처럼 `safeExternalUrl()` 검증을 거치고 `rel="noopener noreferrer"`를 유지하세요.
   - 금액·주가·등락률 표시에는 기존 `src/lib/format.ts`의 포매터(`formatPriceWithUnit`, `changeDirection`, `changeArrow`, `getMarketBadgeLabel`, `getStockCountry`)와 `tabular-nums`를 그대로 사용하세요.
   - `tests/security-hardening.test.mjs`를 포함한 전체 테스트를 깨뜨리지 마세요.

---

## 현재 화면 구조 및 주요 개선 포인트

### 1. 종목 상세 페이지 (`/stock/[ticker]`, `src/app/stock/[ticker]/page.tsx`) 정보 계층·탐색성 개선
현재 메인 컬럼(`.stock-main-column`)에 아래 카드들이 세로로 길게 일렬 배치되어 스크롤 피로도가 높습니다.
- `StockHeader` (시세 + `PriceChart` 1일/1주/1개월/1년)
- `오늘의 변동 요인` (`CauseCardButton`)
- `MetricsRow` (시가총액, PER, PBR, 배당수익률 + AI 지표 해석)
- `AI가 정리해줬어요` (`aiComment` + `BriefingFeedbackBar`)
- `CompanyProfileCard` (`src/components/CompanyProfileCard.tsx` — 기업 개요·수익 모델·직접 판매/서비스하는 대표 상품/IP(`productDetails`) 카드 그리드·CEO/본사/임직원·자료 출처)
- `ValueChainCard` (`src/components/ValueChainCard.tsx` — 글로벌 밸류체인 연관 종목)
- `StockMultiSignalCard` (`src/components/StockMultiSignalCard.tsx` — 6대 시그널)
- `StockConsensusCard` (`src/components/StockConsensusCard.tsx` — 애널리스트/월가 IB 컨센서스 + 현지 1차 공시)
- 우측 사이드바(`.stock-aside`): `CauseDetailView`

**개선 요구사항**:
1. **섹션 빠른 이동 탭 / Sticky 앵커 네비게이션** 도입 (`오늘 브리핑` · `기업·밸류체인` · `6대 시그널` · `컨센서스·공시`)으로 원하는 정보에 즉시 점프할 수 있게 하세요.
2. **데스크톱 2컬럼 균형 개선**: 우측 `.stock-aside`(`CauseDetailView`)가 스크롤 시 너무 빨리 지나가 여백이 남지 않도록 `position: sticky` 배치 및 패딩·카드 간격 리듬을 정리하세요.
3. **모바일 반응형·초기 뷰포트 최적화**: 차트 + 오늘의 변동 요인 + 핵심 지표가 360px~390px 모바일 화면에서도 겹치거나 가로 스크롤이 새지 않도록 정비하세요.

### 2. 신규 `CompanyProfileCard` (`src/components/CompanyProfileCard.tsx`) 시각화 고도화 & 카드 디자인 토큰 통일 (`src/app/globals.css`)
최근 추가된 카드들(`CompanyProfileCard.tsx`, `ValueChainCard.tsx`, `HomeContentWidgets.tsx`, `StockMultiSignalCard.tsx`, `StockConsensusCard.tsx`) 사이에 스타일 편차가 있습니다.
- **신규 기업 개요 API 계약 (`GET /api/stock/[ticker]/profile?name=...`)**:
  ```ts
  // 200 OK
  {
    ticker: string;
    name: string;
    sector: string | null;
    industry: string | null;
    oneLiner: string;           // 뭐 하는 회사인지 1~2문장
    revenueModel: string;       // 어떻게 돈을 버는지(수익 모델) 2~3문장
    productDetails: Array<{     // 직접 판매·서비스하는 대표 상품/브랜드/IP (예: 캡콤 -> 바이오하자드·몬스터 헌터)
      name: string;
      category?: string;
      description: string;
    }>;
    flagshipProducts: string[];
    businessSegments: string[];
    ceo: string | null;
    headquarters: string | null;
    employees: number | null;
    website: string | null;
    sources?: string[];         // ["Yahoo Finance", "Wikipedia"] 등
  }
  ```
- **시각화 개선 포인트**:
  1. `CompanyProfileCard`가 현재 기본 inline style 기반 `.card`로 작성되어 있어 `StockConsensusCard`(`.stock-consensus-panel`) 등과 톤이 다릅니다. `globals.css`의 `.intelligence-page` 다크 테마 토큰을 기준으로 **공통 패널/카드 클래스, `eyebrow`, 칩/태그, 제품 미니카드 그리드, 외부 링크 색상을 하나로 통일**하세요(하드코딩 `#fd83bf`, `rgba(...)` 정리).
  2. `productDetails`가 많을 때(예: 5~6개) 모바일 세로 길이가 과도하게 늘어나지 않도록 **모바일 컴팩트 그리드 / 최대 표시·더보기 토글 또는 2열 요약 배치**로 시인성을 높이고, `수익 모델`과 `대표 상품·IP`가 한눈에 구분되도록 타이포그래피·배경 계층을 다듬으세요.
  3. 스켈레톤 로딩(`skeleton`) 높이와 실제 데이터 렌더링 후 높이 차이로 인한 레이아웃 흔들림(CLS)을 최소화하고, 부분 실패/빈 데이터 상태 문구를 친절하고 과하지 않게 다듬으세요.
  4. 텍스트 대비(WCAG AA 이상)와 `tabular-nums` 숫자 정렬이 모든 표·배지·카드에서 일관되게 유지되도록 점검하세요.

### 3. 홈 대시보드 (`/`, `src/app/page.tsx`, `src/components/HomeContentWidgets.tsx`) 및 글로벌 탐색성 개선
홈에는 현재 `MorningBriefingCard`, 국내·미국·아시아·동남아 시장 지수, `DashboardIntradayChart`, 관심종목 리스트(11개국 국가 필터), `UpcomingCalendarCard`, `DailyQuizCard`가 모두 배치되어 있습니다.

**개선 요구사항**:
1. **상단 내비게이션 & 빠른 종목 검색 접근성**:
   - 현재 종목 검색을 하려면 `SiteHeader`의 `관심종목 담기`(`/watchlist/add`)로 이동해야 합니다.
   - 기존 `/api/stocks?q=...` 엔드포인트를 활용해 헤더 또는 홈 상단에서 바로 종목(국내·해외 티커/한글 별칭 포함)을 검색해 `/stock/[ticker]`로 이동할 수 있는 **빠른 종목 검색창(또는 검색 모달)** 추가를 검토·구현하세요.
2. **PC(`SiteHeader.tsx`) ↔ 모바일(`BottomNav.tsx`) 내비게이션 일관성**:
   - `SiteHeader`에는 7개 메뉴(`브리핑`, `종목 비교`, `관심종목 담기`, `공모주`, `글로벌`, `알림·일정`, `마이`)가 있고, `BottomNav`(`intelligence` 변형)에는 6개(`브리핑`, `종목`, `비교`, `관심`, `글로벌`, `마이`)만 있어 모바일에서 `/ipo`, `/alerts` 접근성이 떨어집니다.
   - 모바일에서도 공모주/알림·일정 등 주요 메뉴에 자연스럽게 접근할 수 있도록 상단 보조 링크 또는 모바일 메뉴 동선을 개선하세요.
3. **홈 섹션 밀도 & 시선 흐름 정리**:
   - 4개 권역(국내·미국·아시아·동남아) 시장 지수와 관심종목·모닝 브리핑·일정·퀴즈의 여백과 카드 그룹핑을 다듬어 정보 과부하 없이 한눈에 들어오게 개선하세요.

### 4. 금융 용어 툴팁 (`GlossaryText.tsx`) & 보조 페이지 (`/compare`, `/alerts`, `/exchange-rates`, `/ipo`) 사용성 다듬기
1. `GlossaryText` 팝오버/툴팁이 모바일 화면 좌우 가장자리에서 잘리지 않도록 뷰포트 경계 보정 및 터치 인터랙션(바깥 클릭/ESC 닫기)을 점검하세요.
2. `/compare`, `/alerts` 등 최근 추가된 페이지들이 모바일 폭(360px~430px)에서 표·차트·필터 탭이 깔끔하게 줄바꿈 또는 가로 스크롤되도록 다듬고, 빈 관심종목 상태에서의 안내 CTA(종목 담기/인기 종목 바로가기)를 직관적으로 연결하세요.
3. 버튼·탭·링크의 터치 영역(최소 40~44px 권장), 키보드 포커스 링(`:focus-visible`), `aria-label` 등 접근성을 보완하세요.

---

## 검증 및 완료 조건
1. 데스크톱(`1280px+`)과 모바일(`360px~390px`) 뷰포트에서 아래 페이지들의 레이아웃, 로딩 스켈레톤, 빈 데이터/오류 상태, 가로 넘침 여부를 점검하세요:
   - `/` (홈)
   - `/stock/005930`, `/stock/NVDA`, `/stock/9697.T`, `/stock/7203.T`, `/stock/2330.TW` (국내·해외 종목 상세 및 기업 개요·대표 상품/IP 카드)
   - `/compare`, `/alerts`, `/exchange-rates`, `/ipo`
2. 아래 명령어가 모두 에러 없이 통과해야 합니다:
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npm test`
   - `npm run build`
3. 작업 완료 후 `docs/HANDOFF.md` 상단에 수정 파일, 주요 UI/UX 개선 사항, 화면별 검증 결과를 기록하세요.
