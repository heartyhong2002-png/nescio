# Handoff notes (2026-12-28) — DB Backup 워크플로 인증 실패 장애 [복구 완료]

## 장애 및 복구 현황
- **워크플로**: `.github/workflows/db-backup.yml` (`DB Backup`)
- **발생 시각**: 2026-12-28 00:12, 00:16 KST (`52128191339`, `52128699672` — 2회 실패)
- **실패 단계 / 에러**: `Dump public schema` 단계에서 `pg_dump`가 `password authentication failed for user postgres`로 종료
- **복구 확인**: 2026-12-28 13:09 KST 수동 실행(`52222059460`) **성공 (26s)** — `db-backups` 브랜치에 `backups/2026-12-28.sql` (**4,345,661 bytes**) 정상 생성 확인 (직전 정상 `2026-12-20.sql`: 4,264,870 bytes)
- **주의사항**: `backups/2026-12-27.sql` (**905 bytes**)은 테이블이 비어 있는 스텁 파일(`CREATE SCHEMA public;`만 존재)이므로 복구 시 **사용 금지** (`2026-12-28.sql` 이후 정상 백업 사용)
- **참고(비차단 경고)**: `actions/checkout@v4` Node.js 20 deprecation 안내 출력 중 — 추후 `v5` 이상 업그레이드 검토 가능

---

# Handoff notes (2026-12-07) — 유럽 증시(4대 지수 · 유럽 통합 탭) UI 통합 & E2E 검수

## 최신 인계 — 유럽 4대 지수 홈 탭 · 현지 뉴스 배지 · 차트 통화/직접 URL 수정 & 프로덕션 E2E (2026-12-07)

- **홈 유럽 4대 지수 탭 (`src/app/page.tsx`)**:
  - `MarketRegionTab` / `MARKET_REGION_TABS`에 `"EU"` (`유럽`) 탭을 추가하고, `EU_ORDER` (`유로스톡스50`, `영국FTSE`, `독일DAX`, `프랑스CAC`) 및 권역 메타(`유로존`·`영국`·`독일`·`프랑스`)를 기존 4카드 지수 스트립에 연결.
- **언어 배지·로고·차트 통화·직접 URL 보완**:
  - `src/components/CauseDetailView.tsx`: `LANGUAGE_BADGES`에 `de: "독일 현지"`, `fr: "프랑스 현지"`, `nl: "네덜란드 현지"` 추가.
  - `src/app/watchlist/add/page.tsx`: `🇪🇺 유럽` 단일 통합 탭 안내 문구 보완.
  - `src/components/CompanyLogo.tsx`: 유럽 5개국 주요 종목(`AZN.L`, `SAP.DE`, `MC.PA`, `ASML.AS`, `NESN.SW` 등) 도메인 폴백 매핑 보강.
  - `src/components/PriceChart.tsx`: `inferCurrency()`에 `LSE` → `GBP`, `XETRA`/`PAR`/`AMS` → `EUR`, `SIX` → `CHF`를 추가해 유럽 종목 차트 요약/현재가가 `"원"` 대신 현지 통화로 표기되도록 수정.
  - `src/lib/stock-name.ts`: `resolveStockName()`이 전체 목록 조회 실패/미포함 시 `/api/stocks?q=` 단건 검색으로 폴백하도록 개선해 `?name=` 없는 `/stock/AZN.L`, `/stock/ASML.AS` 직접 URL 진입도 정상 로드되도록 수정.
- **검증 결과**:
  - `npm audit --omit=dev` (0 vulnerabilities), `npm test` (99/99 통과), `npm run lint`, `npx tsc --noEmit`, `npm run build` (30/30 라우트) 통과.
  - 프로덕션(`npm run start`) E2E 스모크: `/api/market-indices?phase=indices` 유럽 4대 지수 HTTP 200, `AZN.L` (`145.68 GBP`)·`SAP.DE` (`191.06 EUR`)·`MC.PA` (`396.65 EUR`)·`ASML.AS` (`1235 EUR`)·`NESN.SW` (`88.34 CHF`) 대상 `price-summary`, `price-history`, `valuation`, `consensus`, `signals` 전원 HTTP 200 확인.
  - 브라우저 UI 검수: `AZN.L`(`🇬🇧 런던`, `145.68 GBP`, 목표가 `GBP`) 및 `ASML.AS` 375px 모바일(`🇳🇱 암스테르담`, `1,235 EUR`, 가로 넘침 0건) 확인.

---

# Handoff notes (2026-12-07) — 토스(Toss) 스타일 + 시그니처 보라색 전면 UI/UX 리디자인

## 최신 인계 — 미니멀 딥 슬레이트·바이올렛 디자인 시스템 · `Pretendard` · 로고/CEO 프로필 적용 (2026-12-07)

- **디자인 시스템 & 타이포그래피 (`src/app/layout.tsx`, `src/app/fonts/PretendardVariable.woff2`, `src/app/globals.css`)**:
  - `next/font/local`로 `PretendardVariable.woff2`를 자체 호스팅(`font-src 'self'` CSP 유지) 적용하고, 기존 Google Fonts/`Caveat` 장식 폰트 제거, `tabular-nums` 및 `line-height: 1.6~1.65` 가독성 기준 통일.
  - `.intelligence-page` 다크 토큰을 핑크-퍼플 네온에서 정제된 **딥 슬레이트 + 시그니처 바이올렛**으로 재구성:
    - `--bg: #0f1117`, `--surface: #171a23`, `--surface-sunken: #12151d`, `--surface-elevated: #1e222e`
    - `--ink: #f4f6fa`, `--ink-soft: #d1d6e2`, `--muted: #8b95a5`, `--line: rgba(255, 255, 255, 0.08)`, `--line-strong: rgba(255, 255, 255, 0.15)`
    - `--accent: #8b5cf6`, `--accent-dark: #7c3aed`, `--accent-soft: rgba(139, 92, 246, 0.14)`, `--intel-accent-text: #c4b5fd`, `--intel-accent-border: rgba(167, 139, 250, 0.28)`
    - `--up: #f05a65`, `--down: #5ca2f5`
  - 네온 그라데이션·겹친 테두리·불필요한 장식 이모지/알약 배지를 전 화면에서 대폭 절제하고 넉넉한 여백(`20px~24px` 반경, `24px` 패딩) 적용.
- **회사 로고(`CompanyLogo.tsx`) 및 CEO 프로필(`CompanyProfileCard.tsx`)**:
  - `src/components/CompanyLogo.tsx`: 주요 국내/미국/아시아 대표 티커 도메인 매핑 + `homepage` 우선 조회 + `safeExternalUrl()` 검증 + 키 기반 상태 리셋 + 바이올렛 모노그램 폴백을 적용해 종목 상세 헤더(`StockHeader`), 홈 관심종목, 상단 검색(`AppShell.tsx`), 관심종목 담기(`/watchlist/add`), 종목 비교(`/compare`), 밸류체인(`ValueChainCard.tsx`), 알림(`/alerts`) 전반에 원형 로고 배치.
  - `src/components/CompanyProfileCard.tsx`: `useCompanyProfile` 훅 공유를 통해 `StockHeader`와 데이터 중복 요청 없이 연동하고, `ceoImageUrl` 기반 `54px` 원형 프로필 사진(`onError` 시 이니셜 모노그램 아바타 즉시 폴백)과 1~2줄 쉬운 기업 소개를 카드 상단에 배치.
- **화면 구조 단순화 & 전체 톤 통일**:
  - 홈(`/`, `src/app/page.tsx`, `src/components/HomeContentWidgets.tsx`): **3단 집중 구조**(① 지수 탭 전환 `국내`·`미국`·`아시아`·`동남아` + AI 시장 한 줄 + 1분 모닝 브리핑 → ② 로고 기반 관심종목 리스트 → ③ 핵심 일정 최대 3건 & 접기/펼치기 가능 1분 퀴즈).
  - 종목 상세(`/stock/[ticker]`, `src/app/stock/[ticker]/page.tsx`): 상단 핵심 요약(로고·현재가·1줄 AI 이유) + 차트(`PriceChart.tsx` 딥 슬레이트 정렬) 아래 Sticky 미니 요약 및 **3개 탭(`[오늘의 이유]` · `[회사 · 밸류체인]` · `[전문가 · 시그널]`)** 전환 구조.
  - 보조 화면·내비게이션(`src/components/BottomNav.tsx`, `SiteHeader.tsx`, `GlossaryText.tsx`, `CauseCard.tsx`, `CauseDetailView.tsx`, `BriefingFeedbackBar.tsx`, `StockMultiSignalCard.tsx`, `StockConsensusCard.tsx`, `src/app/compare/page.tsx`, `src/app/geopolitics/page.tsx`, `src/app/exchange-rates/page.tsx`, `src/app/ipo/page.tsx`, `src/app/ipo/[corpCode]/page.tsx`, `src/app/watchlist/add/page.tsx`, `src/app/alerts/page.tsx`, `src/app/my/page.tsx`, `src/app/stock/[ticker]/cause/[causeId]/page.tsx`) 전반에 동일 토큰 적용 및 공모주 최소 증거금 `"원원"` 중복 표기 수정.

---

# Handoff notes (2026-12-07) — KIS Open API 해외주식 5개국 시세 · 차트 · 밸류에이션 · 뉴스 · 권리 전면 확장

## 최신 인계 — KIS 해외주식 Open API 최대 활용 (`src/lib/kis.ts`, `src/lib/kis-overseas-helpers.ts`)

- **지원 5개국 확대 (`US` · `JP` · `HK` · `CN` · `VN`)**:
  - `resolveKisOverseasParams()`: 미국(`NAS`/`NYS`/`AMS`), 일본(`TSE`), 홍콩(`HKS`, 5자리 패딩 및 원본 병행), 중국(`SHS`/`SZS`), 베트남(`HSX`/`HNX`) 매핑 (유럽·대만·아세안 일부·국내는 `null`로 즉시 Yahoo/기존 경로 유지).
- **KIS 신규 해외 엔드포인트 구현 (`src/lib/kis.ts`)**:
  - `fetchOverseasStockPriceKis()` (`HHDFS76200200` 현재가상세): 기존 미국 전용에서 5개국으로 확대 (`overseas-stocks.ts` 1순위 시세, 미설정·미지원 시 Yahoo 폴백).
  - `fetchOverseasValuationKis()` (`HHDFS76200200`): `perx`, `pbrx`, `epsx`, `bpsx`, `tomv` 추출해 `fetchOverseasValuation`에서 Yahoo 지표와 병합 보완.
  - `fetchOverseasDailyChartKis()` (`HHDFS76240000` 기간별시세): `1주`/`1개월`/`1년` 차트 1순위 조회 (`overseas-stocks.ts`, 실패 시 Yahoo `chart()` 폴백).
  - `fetchOverseasNewsKis()` (`HHPSTH60100C1` 해외뉴스종합 + `FHKST01011801` 해외속보): 한국어 해외뉴스·속보를 `news-sources.ts`(`getNewsMultiSource`) 병렬 소스로 편입.
  - `fetchOverseasRightsKis()` (`HHDFS78330900` 해외주식 권리종합): 향후 배당락·권리락·분할 일정을 `calendar-events.ts`(`fetchStockCalendarEvents`)에 보조 보완.
- **테스트 (`tests/kis-overseas.test.mjs`)**: KIS 5개국 파라미터 매핑, `price-detail`, `dailyprice`, `news-title`/`brknews-title`, `rights-by-ice` 매퍼 단위 테스트 4건 추가.

---

# Handoff notes (2026-12-07) — 유럽 5대 거래소(`.L`, `.DE`, `.PA`, `.AS`, `.SW`) · 4대 지수 · `GBp → GBP` 정규화 구축

## 최신 인계 — 유럽 증시 데이터·시세·차트·4대 지수·시그널·밸류체인 구축

- **거래소·통화·국가 필터 (`src/lib/types.ts`, `src/lib/format.ts`, `src/lib/compare-analyzer.ts`)**:
  - `OverseasMarket`에 `"LSE" | "XETRA" | "PAR" | "AMS" | "SIX"` 추가, `Currency`에 `"EUR" | "GBP" | "CHF"` 추가.
  - `CountryCode` / `COUNTRY_FILTERS`에 단일 통합 탭 `{ code: "EU", label: "🇪🇺 유럽" }` 추가 (`getStockCountry`는 5개 거래소·접미사를 모두 `"EU"`로 반환, `getMarketBadgeLabel`은 `🇬🇧 런던` · `🇩🇪 프랑크푸르트` · `🇫🇷 파리` · `🇳🇱 암스테르담` · `🇨🇭 스위스` 구분 반환).
- **시세·차트·검색·`GBp → GBP` 정규화 (`src/lib/overseas-stocks.ts`)**:
  - `.L`(영국), `.DE`(독일), `.PA`(프랑스), `.AS`(네덜란드), `.SW`(스위스) 접미사·타임존·통화 매핑 및 `EU_FEATURED_STOCKS` 22종 + 한글 별칭 추가, `searchOverseasStocks`에서 유럽 5개 거래소(`LSE`, `GER`, `PAR`, `AMS`, `EBS`) `EQUITY`/`ETF` 허용.
  - 영국 `.L` 종목의 `GBp`/`GBX` 펜스 단위를 `normalizeOverseasQuoteToPrice`와 `normalizeOverseasChartQuotes`(OHLC)에서 `/ 100` 하여 `GBP` 파운드로 정규화(`marketCap`, `eps`, `bps`는 이미 파운드 기준이므로 미나눔, 대문자 `GBP`도 미나눔).
- **유럽 4대 지수 (`src/lib/overseas-indices.ts`, `src/lib/types.ts`, `src/app/api/market-indices/route.ts`)**:
  - `MarketIndex["name"]`에 `"유로스톡스50" | "영국FTSE" | "독일DAX" | "프랑스CAC"` 추가, `fetchEuropeIndices()`(`^STOXX50E`, `^FTSE`, `^GDAXI`, `^FCHI`) 신설 및 `/api/market-indices` 해외 병렬 조회에 통합.
- **유럽 피어·밸류체인 (`src/lib/overseas-signals-helpers.ts`, `src/lib/overseas-signals.ts`, `src/lib/value-chain.ts`)**:
  - `ASML.AS`, `MC.PA`, `SAP.DE`, `AZN.L`, `SHEL.L`, `SIE.DE` 등 유럽 피어 매핑·`GBp` 시그널 가격 정규화·유럽 밸류체인 클러스터 보강.
- **실측 & 검증**:
  - `AZN.L` (`145.68 GBP`, 차트 `145.68`, `eps: 5.27`), `SAP.DE` (`191.06 EUR`), `MC.PA` (`396.65 EUR`), `ASML.AS` (`1235 EUR`), `NESN.SW` (`88.34 CHF`) 및 유럽 4대 지수(`^STOXX50E 6201.54`, `^FTSE 10976.26`, `^GDAXI 25917.05`, `^FCHI 8347.4`) 실측 확인.
  - `tests/overseas-stocks.test.mjs` 유럽 5개 거래소·`GBp → GBP (/ 100)`·`EUR`/`GBP`/`CHF` 포맷 테스트 추가 및 `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` 통과.

---

# Handoff notes (2026-12-07) — 기업 프로필 CEO 공식 인물 사진(`ceoImageUrl`) & `website` 보강

## 최신 인계 — `CompanyProfileData` CEO 인물 사진 & 공식 홈페이지 보강 (`src/lib/company-profile.ts`, `src/lib/company-profile-helpers.ts`)

- **타입 및 API 계약 (`GET /api/stock/[ticker]/profile`)**:
  - `CompanyProfileData`에 `ceoImageUrl?: string | null;` 추가 (`src/app/api/stock/[ticker]/profile/route.ts` 응답에 자동 포함).
- **CEO 선발 및 Wikipedia 인물 사진 안전 수집**:
  - `selectPrimaryCeoOfficer()`: `"Senior Vice President"`·지역법인 CEO를 제외하고 그룹 본사 `CEO`/`Chief Executive Officer`를 최우선 선별(예: `AAPL` → `Mr. John Ternus`, `7203.T` → `Mr. Kenta Kon`).
  - `fetchCeoPortraitUrl()`: Wikipedia REST Summary API(리다이렉트 지원) → 동명이인/미검색 시 `generator=search`(`"{CEO명} {회사명}"`) 순으로 3초 타임아웃·6시간 캐시 조회.
  - `verifyCeoWikiCandidate()` & `isSafePortraitImageUrl()`: 동명이인 문서/SVG/국기/로고/사옥 이미지를 차단하고, 대상 인물명 일치 + 설명/요약 내 CEO·기업인·경영·회장 또는 회사명 키워드 확인 시에만 `https://` URL 채택, 불확실 시 `null` 반환.
- **공식 홈페이지(`website`) 커버리지 보강**:
  - Yahoo `assetProfile.website`가 비어있는 종목도 Wikipedia 인포박스(`extractInfoboxWebsite()`)와 `normalizeWebsiteUrl()` 정규화로 안전 보완 (`javascript:`/`data:` 차단).
- **검증 결과**:
  - 실측 5종: `NVDA`(`Jensen Huang`), `AAPL`(`John Ternus`), `TSLA`(`Elon Musk`) 인물 사진 정상 반환, `005930`·`7203.T` 오탐 없이 안전한 `null` 반환 및 5종 모두 `website` 확보.
  - `tests/company-profile.test.mjs` 단위 테스트 5건 통과, `npx tsc --noEmit` / `npm run lint` / `npm test` / `npm run build` 통과 확인.

---

# Handoff notes (2026-12-07) — Figma 양방향 디자인 동기화 및 다크 UI 토큰·대비 통일

## 최신 인계 — Figma (`xM9AK3kizeFqCjR4P6UbWt`) ↔ Nescio 코드베이스 양방향 동기화 (2026-12-07)

- **Figma 전체 화면 및 컴포넌트 체계 완성 (`https://www.figma.com/design/xM9AK3kizeFqCjR4P6UbWt`)**:
  - `🎨 Foundations & Tokens` (`0:1`): `Nescio Primitives` (`21` vars), `Nescio Intelligence Tokens` (`31` vars), `Noto Sans KR` 텍스트 스타일, Foundations Specimen (`2:67`).
  - `🧩 Components` (`2:2`): `Nav/CountryPill` (`3:6`), `Nav/WorkspaceItem` (`3:18`), `Market/IndexCard` (`3:19`), `Stock/MetricTile` (`3:27`), `Company/ProductTile` (`3:30`), `Stock/CauseCard` (`3:44`), `Geo/PolicyCard` (`3:45`), `App/Topbar` (`3:54`), `App/Sidebar` (`3:68`), `App/MobileBottomNav` (`3:133`) — `student` 플랜 제약으로 MCP `add_code_connect_map` 대신 10개 마스터 컴포넌트 `description`에 React 소스 경로 및 CSS 선택자 메타데이터 기록.
  - `📱 Nescio UI Screens` (`2:3`): Desktop 7종 (`4:2` 홈, `4:234` 종목 상세 `9697.T`, `5:283` 8대국 정세·정책, `7:585` 종목 비교, `7:721` 공모주 캘린더, `7:843` 글로벌 매크로·환율, `7:974` 알림·일정) + Mobile 3종 (`5:455` 홈, `5:523` 종목 프로필, `5:595` 정세 `RU`) — 전 화면 `Noto Sans KR` (`406`개 텍스트 노드, 미일치 `0`건) 검증 완료.
- **리포지토리 디자인 동기화 설정 & 문서 추가**:
  - [`figma.config.json`](../figma.config.json) (`parser: "react"`, `@/components/*`, `@/app/*` 매핑) 및 [`docs/FIGMA-DESIGN-SYNC.md`](./FIGMA-DESIGN-SYNC.md) 신설.
- **코드베이스 다크 테마 토큰 & 대비 정렬**:
  - [`src/app/globals.css`](../src/app/globals.css): `.stock-consensus-*` 하드코딩 색상(`#1a141d`, `#211924`, `#392b3e`, `#a898a7`, `#f7eef5`)을 `.intelligence-page` CSS 변수(`--surface`, `--surface-sunken`, `--line`, `--line-strong`, `--muted`, `--ink`, `--intel-accent`, `--intel-accent-text`, `--intel-accent-soft`, `--intel-accent-border`) 및 `16px`/`12px`/`8px` 반경으로 통일.
  - [`src/components/StockMultiSignalCard.tsx`](../src/components/StockMultiSignalCard.tsx): 다크 표면 위 긍정/숏커버 배지 텍스트 색상을 `#059669` → `#34d399`로 개선.
  - [`src/app/ipo/page.tsx`](../src/app/ipo/page.tsx): 다크 `.intelligence-page` 환경에 맞춰 `#059669` → `#34d399`, `#d97706` → `#fbbf24`, `var(--accent-dark)` → `var(--intel-accent-text, #ff9ed0)`로 고대비 통일.

---

# Handoff notes (2026-12-07) — 8개 주요국 정세·정책 대시보드 UI 통합 및 E2E·보안 검증 완료

## 최신 인계 — `/geopolitics` UI 통합 · 내비게이션 연결 · 프로덕션 E2E & UI/UX 마감 (2026-12-07)

- **8개국 정세 · 정책 대시보드 화면 신설 (`src/app/geopolitics/page.tsx`, `src/app/globals.css`)**:
  - 8개국 선택 바(`🇺🇸 US`, `🇨🇳 CN`, `🇯🇵 JP`, `🇪🇺 EU`, `🇬🇧 UK`, `🇮🇳 IN`, `🇷🇺 RU`, `🇰🇷 KR`) 및 URL `?country=` 연동 (`GET /api/geopolitics?country=...`).
  - 국가별 시장 스냅샷 바(대표 지수·보조 지수·환율·추가 지표 `tabular-nums` 정렬, 러시아 `indexValue: null` + `feedNotice` 제재 안내 배너, 일시 미집계 시 `"미집계"` 구분 표기).
  - 제3자 격식체 리포트 레이아웃: 헤드라인·거시 맥락(`<GlossaryText />`), 정부 핵심 경제·산업 정책 카드(영향 섹터 칩·출처 배지), 지도자·중앙은행 동향 & 정치 쟁점 카드(`balancedContext` 양측 균형 시각 박스), 한국·글로벌 증시 파급 경로 3줄 요약.
  - **보안**: 모든 근거 원문 기사 링크에 `src/lib/security.ts`의 `safeExternalUrl()` 적용 + `rel="noopener noreferrer"`(`https://`/`http://` 외 차단).
- **전역 내비게이션 & `/exchange-rates` 전환 탭 연결 (`src/app/exchange-rates/page.tsx`, `src/components/SiteHeader.tsx`, `src/components/AppShell.tsx`, `src/components/BottomNav.tsx`)**:
  - `/exchange-rates`와 `/geopolitics` 상단에 `[🌐 원자재·환율 매크로]` ↔ `[🏛️ 8대국 정세·정책]` 전환 바(`.global-mode-switcher`) 추가.
  - PC 상단(`SiteHeader.tsx`), 좌측 사이드바(`AppShell.tsx` `INTELLIGENCE_NAV`), 모바일 하단 바(`BottomNav.tsx` `INTELLIGENCE_ITEMS`)에 `/geopolitics` 원클릭 이동 추가.
- **UI/UX 완성도 고도화 변경 통합 (`CompanyProfileCard.tsx`, `StockMultiSignalCard.tsx`, `src/app/page.tsx`, `src/app/stock/[ticker]/page.tsx`, `src/app/compare/page.tsx`, `src/app/ipo/page.tsx`)**:
  - `CompanyProfileCard` 디자인 토큰 통일(`.intel-card`, `.company-product-grid`), 4개 초과 시 더보기/접기 토글, 구조화 CLS 스켈레톤 적용; 종목 상세 `.stock-section-nav` 활성 섹션 추적; 홈 권역/국가 필터 및 `.dashboard-aside` 모바일 노출; `IntelligenceTopbar` 인기 종목 바로가기.
- **프로덕션 E2E & 품질·보안 게이트 결과 (`npm run build && npm run start` on `:3198`)**:
  - SSR 페이지 HTTP `200`: `/geopolitics`, `/exchange-rates`, `/compare`, `/ipo`.
  - API 8개국 전체 HTTP `200` (500/502 **0건**): `US`, `CN`, `JP`, `EU`(Groq 120B 정상), `UK`(룰베이스 폴백 정상), `IN`·`RU`·`KR`(외부 네트워크 일시 지연/단절 구간에서도 룰베이스 폴백 `200` + `RU` `indexValue: null`/`feedNotice: true` 정상). 잘못된 코드 `?country=XX` HTTP `400` 확인.
  - `npm audit --omit=dev`: **0 vulnerabilities**, `npx tsc --noEmit`: 통과, `npm run lint`: 통과(0 errors, 0 warnings), `npm test`: **92/92 통과**(`tests/security-hardening.test.mjs` 포함), `npm run build`: 30개 라우트 빌드 완료.

---

# Handoff notes (2026-12-07) — 유럽 5대 거래소 다국어 뉴스 · 컨센서스(GBp 보정) · AI 원인 분석 구축

## 최신 인계 — 유럽 증시(`.L`, `.DE`, `.PA`, `.AS`, `.SW`) 다국어 뉴스·컨센서스·AI 브리핑

### 1. 유럽 다국어 뉴스 수집·번역 (`src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`, `src/lib/news-translator.ts`)
- **`GLOBAL_NAME_MAP` / `LOCAL_NAME_MAP` / 한글명 매핑 확장**: 영국(`AZN.L`, `SHEL.L` 등), 독일(`SAP.DE`, `SIE.DE` 등), 프랑스(`MC.PA`, `RMS.PA`, `OR.PA` 등), 네덜란드(`ASML.AS` 등), 스위스(`NESN.SW`, `NOVN.SW` 등) 대표주 등록.
- **유럽 로케일 Google News RSS & 메이저 언론사 필터 추가**:
  - `.L` (`en-GB`, `FT/Reuters/BBC`), `.DE` (`de`, `Handelsblatt/FAZ`), `.PA` (`fr`, `LesEchos/LeFigaro`), `.AS` (`nl`, `FD/NU`), `.SW` (`de-CH`, `NZZ/Swissinfo`).
  - 미국 클래스주 정규식(`/^[A-Z]{1,5}(\.[A-Z])?$/`)이 영국 `.L` 티커(`AZN.L` 등)를 오매칭하던 엣지케이스를 `!isEuropeanTicker(normalized)` 가드로 수정.
- **`NewsLanguage` & 통화 오역 차단**: `de`, `fr`, `nl` 언어 지원 및 `EUR(유로)`, `GBP/GBp/GBX(파운드·펜스)`, `CHF(스위스프랑)`이 한국 `'원'`으로 오역되는 것을 차단하는 가드 추가.

### 2. 유럽 애널리스트 컨센서스 & 영국 `GBp` 목표가 보정 (`src/app/api/stock/[ticker]/consensus/route.ts`, `src/lib/consensus-analyzer.ts`)
- **유럽 티커(`LSE`, `XETRA`, `PAR`, `AMS`, `SIX`) 지원**: `Yahoo quoteSummary`(`financialData`, `recommendationTrend`, `earningsTrend`) + Google News 애널리스트 목표가/투자의견 뉴스를 결합해 한국어 3줄 AI 컨센서스 생성.
- **영국 `.L` 종목 `GBp`/`GBX` → `GBP` 정규화 (`shouldScaleUkPenceToGbp`, `normalizeUkPencePrices`)**:
  - `yahooFinance.quote(ticker)`의 `currency`가 `"GBp"`/`"GBX"`이거나 `fd.currentPrice / quote.regularMarketPrice`가 100배 범위(80~125)일 때 `currentPrice`, `targetMeanPrice`, `targetHighPrice`, `targetLowPrice`를 `/ 100`하여 파운드(`GBP`) 단위로 정규화.
  - 실측 확인: `AZN.L` (`GBp` 원시 `14568` / 목표 `16475.55` → `145.68 GBP` / 목표 `164.77 GBP`, 애널리스트 22명 `buy`).

### 3. 유럽 주식 AI 원인 분석 (`src/app/api/analyze/route.ts`)
- `OVERSEAS_MARKET_META`에 `LSE(GBP 파운드)`, `XETRA(EUR 유로)`, `PAR(EUR 유로)`, `AMS(EUR 유로)`, `SIX(CHF 스위스프랑)` 추가 및 1단계 프롬프트에 `de`/`fr`/`nl` 기사 해석·유럽 환율(원/유로, 원/파운드, 원/스위스프랑) 맥락 반영.

### 4. 테스트 및 품질 게이트
- `tests/overseas-briefing.test.mjs`: 유럽 5대 거래소 로케일·메이저 언론·통화 추론, `de`/`fr`/`nl` 번역 대상·유럽 통화 원화 오역 차단, 영국 `.L` `GBp → GBP` `/100` 정규화 단위 테스트 추가 (6/6 통과).
- 실측 확인: `AZN.L` (`GBP`), `SAP.DE` (`EUR`), `MC.PA` (`EUR`), `ASML.AS` (`EUR`), `NESN.SW` (`CHF`) 뉴스·번역·컨센서스 검증 완료.
- `npm test` / `npm run lint` / `npx tsc --noEmit` / `npm run build` 전부 통과.

---

# Handoff notes (2026-12-07) — 8개 주요국 정부 정책·지도자 동향·정치 이슈 중립 심층 분석 API (`/api/geopolitics`)

## 최신 인계 — 글로벌 8개국 지정학 심층 분석 엔진 및 API (`src/lib/geopolitics-analyzer.ts`, `src/app/api/geopolitics/route.ts`)

### 1. API 엔드포인트 스펙 (`GET /api/geopolitics`)
- **경로**: `GET /api/geopolitics?country=US` (`country` 미지정 시 기본 `US` 반환)
- **허용 국가 화이트리스트 (`CountryKey`)**: `US`, `CN`, `JP`, `EU`, `UK`, `IN`, `RU`, `KR` (대소문자 정규화 지원, 이외 값은 **HTTP `400`** 반환)
- **보안 및 레이트리밋**:
  - `rateLimit("geopolitics:<ip>", 15, 60_000)` — IP당 분당 15회 제한 (초과 시 `429` + `Retry-After`)
  - `maskApiError()` 적용 — 내부 오류 스택/키/URL 노출 차단
- **데이터 계층 연동**: `src/lib/geopolitics-data.ts`의 `fetchCountryMarketSnapshot(country)` + `fetchCountryPoliticalNews(country, 15)` 병렬 호출
- **응답 JSON 구조**:
  ```json
  {
    "country": "US",
    "meta": { "code": "US", "nameKo": "미국", "nameEn": "United States", "centralBank": "연방준비제도(Fed)", "defaultIndexName": "S&P 500" },
    "supportedCountries": [ /* 8개국 메타 목록 */ ],
    "snapshot": { /* GeopoliticsMarketSnapshot */ },
    "briefing": {
      "country": "US",
      "headline": "묵직한 1문장 핵심 요약",
      "marketOverview": "지수·환율·금리/원자재 시장 맥락 (2~3문장)",
      "governmentPolicies": [
        { "title": "정책명", "detail": "사실 중심 요약", "affectedSectors": ["반도체", "수출주"], "source": "Reuters" }
      ],
      "leadershipAndPolitics": [
        { "actorOrIssue": "지도자·중앙은행 또는 쟁점", "statusSummary": "기사 근거 현황", "balancedContext": "추진/옹호 측 논거 vs 우려/반대 측 시각", "source": "Bloomberg" }
      ],
      "marketImpact": ["파급 경로 1", "파급 경로 2", "파급 경로 3"],
      "sources": [{ "title": "원문 제목", "source": "언론사명", "link": "https://...", "pubDate": "..." }],
      "generatedAt": "ISO-8601",
      "analysisSource": "ai | rule",
      "provider": "groq:openai/gpt-oss-120b | nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b | gemini:... | rule-based"
    }
  }
  ```

### 2. 심층 분석 엔진 (`src/lib/geopolitics-analyzer.ts`)
- **톤앤매너 & 저널리즘 가드레일**:
  - 제3자 관찰자(국제경제연구소·글로벌 매크로 애널리스트) 격식체(`~했습니다`, `~로 분석됩니다`, `~가 주요 변수입니다`)만 허용.
  - `hasInformalTone()` 후처리 검증으로 '쩐형' 말투·반말·슬랭(`ㅋㅋ`, `존나` 등)이 감지되면 해당 AI 응답을 폐기하고 안전 폴백.
  - Fact-Only 원칙: 수집된 `GeopoliticsNewsItem[]` 기사 근거 및 `source`(언론사명) 보존, 찬반 쟁점 양측 시각 균형 서술.
- **LLM 폴백 체인 & 캐시**:
  - `Groq (openai/gpt-oss-120b)` → `NVIDIA (nvidia/nemotron-3.5-super-vl-120b-a12b)` → `Gemini (resolveGeminiModel())` → `Gemini Lite (gemini-3.5-flash-lite)` → 무중단 격식체 룰베이스(`buildRuleBasedGeopoliticsBriefing`).
  - AI 결과 **60분 인메모리 캐시** + 동일 국가 동시 요청 **in-flight deduplication** 적용 (룰베이스 폴백은 1분 단기 캐시로 일시 장애 후 빠른 복구 보장).

### 3. 검증 및 품질 게이트 결과
- **단위 테스트**: `tests/geopolitics-analyzer.test.mjs` 5/5 통과 (8개국 화이트리스트 검증, 룰베이스 스키마·출처 보존·격식체 검증, 러시아 `indexValue: null` + `feedNotice` 처리, 비격식 톤 차단 폴백, 5건 동시 요청 in-flight deduplication 및 60분 캐시 적중). `tests/security-hardening.test.mjs` API 라우트 수 `25 -> 26` 갱신 완료.
- **실측 검증 (`US`, `CN`, `JP`, `RU`, `KR`)**:
  - `US` (3.26s, `groq:openai/gpt-oss-120b`), `CN` (2.97s, `groq`), `JP` (2.97s, `groq`), `RU` (8.58s, `nvidia:nemotron-3.5-super-vl-120b-a12b` 자동 폴백), `KR` (3.44s, `groq`) — 5개국 모두 `InformalTone: false`, 언론사 출처 명시, 찬반 균형 서술 확인.
- **전역 품질 게이트**: `npm test` (92/92 통과), `npm run lint` (0 errors), `npx tsc --noEmit` (0 errors), `npm run build` 통과.

---

# Handoff notes (2026-12-07) — 글로벌 8개국 정세·정책·거시지표 & 외신 수집 계층 구현

## 최신 인계 — 글로벌 8개국 시장 스냅샷 & 정책·지도자 뉴스 수집기 (`src/lib/geopolitics-types.ts`, `src/lib/geopolitics-data.ts`)

### 1. 공용 타입 (`src/lib/geopolitics-types.ts`)
- **`CountryKey`**: `"US" | "CN" | "JP" | "EU" | "UK" | "IN" | "RU" | "KR"` (`COUNTRY_KEYS`, `GEOPOLITICS_COUNTRY_META`)
- **`GeopoliticsNewsCategory`**: `"policy" | "leader" | "economy"`
- **`GeopoliticsMarketSnapshot`**: `{ country, countryName, flag, indexName, indexValue, indexChangeRate, secondaryIndexName?, secondaryIndexValue?, secondaryIndexChangeRate?, currency, fxLabel, fxValue, fxChangeRate?, extraIndicatorLabel?, extraIndicatorValue?, extraIndicatorUnit?, extraIndicatorChangeRate?, feedNotice?, asOf, source }`
- **`GeopoliticsNewsItem`**: `{ title, link, pubDate, source, category: GeopoliticsNewsCategory, language: "ko" | "en" }`
- **`GeopoliticsBriefingSource`**: `{ title, source, link, pubDate?, category? }`
- **`GeopoliticsBriefing`**: `{ country, countryName, flag, headline, overview, economicPolicies, leaderAndCentralBank, politicalIssues, marketImpact, sources: GeopoliticsBriefingSource[], snapshot, generatedAt, source: "ai" | "rule" }`
- **순수 헬퍼**:
  - `normalizeCountryKey(input: string | null | undefined): CountryKey | null`
  - `buildRussiaMarketSnapshot(params): GeopoliticsMarketSnapshot` (`indexValue: null`, `feedNotice: RUSSIA_FEED_NOTICE`, `USD/RUB` + `브렌트유` + `천연가스(Henry Hub)`)
  - `parseGoogleNewsRssItems(xml: string, category: GeopoliticsNewsCategory, language: "ko" | "en", limit?: number): GeopoliticsNewsItem[]`
  - `dedupeGeopoliticsNews(items: GeopoliticsNewsItem[], limit?: number): GeopoliticsNewsItem[]`

### 2. 수집 함수 시그니처 (`src/lib/geopolitics-data.ts`)
- `fetchCountryMarketSnapshot(country: CountryKey): Promise<GeopoliticsMarketSnapshot>` — Yahoo Finance + 수출입은행(`exim.ts`) + 네이버 금융(`naver-stock.ts`) 결합, 5분 인메모리 캐시 + 인플라이트 중복 제거 + 4.5초 타임아웃
- `fetchAllCountriesMarketSnapshots(): Promise<Record<CountryKey, GeopoliticsMarketSnapshot>>` — 8개국 병렬 스냅샷 조회
- `fetchCountryPoliticalNews(country: CountryKey, limit?: number): Promise<GeopoliticsNewsItem[]>` — Google News RSS(`en-US` + `ko`) 3대 축(정책·지도자/중앙은행·정치/경제) 병렬 수집, 30분 캐시 + 4.5초 타임아웃 + 제목 중복 제거 후 최대 15건 반환
- `fetchAllCountriesPoliticalNews(limitPerCountry?: number): Promise<Record<CountryKey, GeopoliticsNewsItem[]>>` — 8개국 병렬 뉴스 조회

### 3. 검증 내역 및 타 세션 연동 주의사항
- `node --test tests/geopolitics-data.test.mjs`: 4/4 통과 (8개국 메타 매핑, 러시아 지수 미제공 안전 폴백, `<source>` 보존, 중복 제거)
- `npm run lint`: 통과 (에러 0, 경고 0)
- **8개국 실측 확인 완료**: `US`(S&P500·나스닥·미10Y국채), `CN`(상해·심천·CNH/KRW), `JP`(니케이225·JPY/KRW), `EU`(Euro Stoxx 50·EUR/USD·EUR/KRW), `UK`(FTSE100·GBP/USD·GBP/KRW), `IN`(Nifty 50·INR/USD), `RU`(`indexValue: null` + 제재 안내 + `USD/RUB`·브렌트유·천연가스), `KR`(코스피·코스닥·USD/KRW) 모두 정상 스냅샷 + 15건씩 뉴스 수집 확인.
- **전체 `tsc`/`npm test`/`next build` 현황 (타 세션 미완료 연동 안내)**:
  - 본 세션 신규 파일(`src/lib/geopolitics-types.ts`, `src/lib/geopolitics-data.ts`, `tests/geopolitics-data.test.mjs`) 자체의 TypeScript/ESLint 오류는 **0건**이며, `GeopoliticsMarketSnapshot` 선택 필드(`extraIndicatorLabel?`, `feedNotice?`)도 `src/lib/geopolitics-analyzer.ts`와 구조 호환되도록 맞췄습니다.
  - 다만 워크트리의 타 세션 작성 파일 `src/app/api/geopolitics/route.ts`에서 미존재 import(`@/lib/exim`의 `fetchMajorRates`, `@/lib/krx`의 `fetchDomesticMarketIndices`) 및 암묵적 `any` 5건이 남아 있고, 26번째 API 라우트 추가로 인해 `tests/security-hardening.test.mjs`(`Expected 25 API routes, found 26`)가 실패해 전역 `npx tsc --noEmit`, `npm test`, `npm run build`가 해당 타 세션 파일에서 중단됩니다. 타 세션 소유 파일 수정 금지 규칙에 따라 해당 파일은 수정하지 않았습니다.

---

# Handoff notes (2026-12-03) — `CompanyProfileCard`·홈·종목 상세·보조 페이지 UI/UX 완성도 고도화

## 최신 인계 — 화면 완성도·디자인 토큰 통일·탐색성 고도화 (2026-12-03)

- **`CompanyProfileCard` 시각화 고도화 & 디자인 토큰 통일 (`src/components/CompanyProfileCard.tsx`, `src/app/globals.css`)**:
  - `.intel-card`, `.company-revenue-box`, `.company-product-grid`, `.company-product-card`, `.company-product-category`, `.company-product-toggle`, `.company-segment-tag`, `.company-meta-grid`, `.company-sources-note` 클래스를 적용해 다크 테마 토큰(`--intel-accent`, `--intel-accent-text` 등 WCAG AA 대비)으로 통일하고 하드코딩 `#fd83bf`를 제거.
  - `productDetails` 5개 이상 시 기본 4개 노출 + `"전체 N개 보기 / 접기"` 토글 버튼(`aria-expanded`, `:focus-visible`)으로 모바일 세로 길이 과부하 방지.
  - 실제 카드 레이아웃 높이에 맞춘 구조화된 다단 로딩 스켈레톤 및 부분 실패 안내 상태 정리, `word-break: keep-all` 적용.
- **종목 상세 탐색성 & 접근성 강화 (`src/app/stock/[ticker]/page.tsx`, `src/components/StockMultiSignalCard.tsx`, `src/app/globals.css`)**:
  - `.stock-section-nav` Sticky 빠른 이동 탭에 `IntersectionObserver` 기반 현재 섹션 활성 추적(`.active`, `aria-current="location"`) 추가.
  - `StockMultiSignalCard` 탭에 `role="tablist"`/`role="tab"`/`aria-selected`, 최소 40px 터치 타겟 적용 및 `.stock-hero-note` `word-break: keep-all` 보완.
  - `.stock-price-row`, `.metric-tile .metric-value`, `.stock-consensus-summary strong`에 `tabular-nums` 일괄 적용.
- **홈 대시보드·글로벌 빠른 검색·보조 페이지 개선 (`src/app/page.tsx`, `src/components/AppShell.tsx`, `src/app/compare/page.tsx`, `src/app/exchange-rates/page.tsx`, `src/app/ipo/page.tsx`)**:
  - 홈 시장 지수에 권역 필터(`전체 4개 권역`·`국내`·`미국`·`아시아`·`동남아`) 및 관심종목 11개국 국가 필터 탭 추가, 모바일에서도 `.dashboard-aside`(오늘의 요약·다가오는 일정·투자 퀴즈)가 표시되도록 `.dashboard-aside` CSS 수정.
  - `IntelligenceTopbar` 빠른 검색창 포커스 시 인기 종목 바로가기(`005930`, `NVDA`, `9697.T`, `7203.T`, `2330.TW`) 및 `/watchlist/add` 링크 제공.
  - `/compare` 포트폴리오 쏠림 진단 카드를 `.intel-card` + `.intel-card-link`로 통일하고 빈 관심종목 CTA(`/watchlist/add`) 추가, `/compare` 표·`/exchange-rates` 수치에 `tabular-nums` 적용, `/ipo` 상단 탭 스위처에 `role="tablist"`/`aria-selected` 및 40px 터치 타겟 적용.
- **검증**:
  - `npx tsc --noEmit`, `npm run lint` (0 errors, 0 warnings), `npm test` (`83/83` 통과), `npm run build` (29개 라우트 빌드 완료) 전부 통과.
  - 로컬 프로덕션 서버(`http://localhost:3005`) 브라우저 점검: 데스크톱 `1280x800`에서 `/stock/9697.T` HTTP 200 직접 렌더링 및 가로 넘침 없음(`html`/`body` 폭 1265px)을 스크린샷으로 확인. 이후 `webview_browser` 호스트의 script 모드 연결 종료로 나머지 라우트 및 `375x812` 모바일 뷰포트 실브라우저 확인은 미완료.

---

# Handoff notes (2026-12-03) — 프론트엔드 UI/UX 전반 개선 및 디자인 시스템 통일

## 최신 인계 — 화면 완성도·탐색성·반응형 UX 개선 (2026-12-03)

- **종목 상세 탐색성 개선 (`src/app/stock/[ticker]/page.tsx`, `src/app/globals.css`)**:
  - `.stock-section-nav` Sticky 섹션 빠른 이동 탭(`오늘 브리핑` · `기업·밸류체인` · `6대 시그널` · `컨센서스·공시`) 및 `scroll-margin-top` 앵커(`.stock-section-anchor`) 추가.
  - `.stock-intelligence` `overflow-x: clip` 및 모바일(`max-width: 599px`) `.stock-price-hero` 세로 정렬 보완으로 360px~390px 가로 넘침 방지.
- **다크 테마 카드 토큰 통일 & CLS 완화 (`src/app/globals.css`, `src/components/CompanyProfileCard.tsx`, `src/components/ValueChainCard.tsx`, `src/components/StockMultiSignalCard.tsx`, `src/components/HomeContentWidgets.tsx`)**:
  - `.intel-card`, `.intel-card--compact`, `.intel-card--briefing`, `.intel-card-head`, `.intel-card-title`, `.intel-card-link`, `.intel-badge` 공통 클래스 도입 및 인라인 카드 스타일·하드코딩 링크 색상(`#fd83bf`) 정리.
  - `ValueChainCard` 로딩 중 스켈레톤 상태 추가로 비동기 마운트 시 레이아웃 흔들림(CLS) 완화.
- **글로벌 빠른 종목 검색 & PC·모바일 내비게이션 정렬 (`src/components/AppShell.tsx`, `src/components/BottomNav.tsx`)**:
  - `IntelligenceTopbar`를 정적 링크에서 `/api/stocks?q=...` 기반 실시간 종목 검색 드롭다운(`role="combobox"`, `Escape`/바깥 클릭 닫기, `/stock/[ticker]` 바로 이동)으로 업그레이드하고, 상태 배지를 `한국 · 미국 · 아시아 시장`으로 개선.
  - 모바일 `BottomNav`(`intelligence` 변형)에 `공모주(/ipo)`를 포함해 PC/모바일 주요 메뉴 동선 정렬(알림 `/alerts`는 상단 벨 아이콘, 검색·추가는 상단 검색바 및 홈 `+ 종목 추가`로 연결).
- **용어 툴팁·보조 페이지·접근성 다듬기 (`src/components/GlossaryText.tsx`, `src/app/alerts/page.tsx`, `src/app/compare/page.tsx`)**:
  - `GlossaryText` 모달에 `max-height: calc(100dvh - 32px)`, `overflow-y: auto`, `40px` 터치 타겟 닫기 버튼(`.glossary-close-btn`), `:focus-visible` 스타일 적용.
  - `/alerts`에서 네트워크 오류(재시도 버튼 포함)와 빈 관심종목 상태(`/watchlist/add` CTA)를 분리해 안내 개선.
  - `/compare` 비교 테이블을 `.compare-table-wrap`(`overflow-x: auto`)으로 감싸 모바일 표 넘침 정리.
- **검증**: `npx tsc --noEmit`, `npm run lint`, `npm test`(82/82 통과), `npm run build` 전부 통과.

---

# Handoff notes (2026-12-03) — 기업 개요 · 수익 모델 · 주력 제품 카드 추가

## 최신 인계 — 종목 상세 기업 개요(`/api/stock/[ticker]/profile`) · 대표 상품/IP 수집 강화 (2026-12-03)

- **백엔드 (`src/lib/company-profile.ts`, `src/lib/company-profile-helpers.ts`, `src/app/api/stock/[ticker]/profile/route.ts`)**:
  - 국내(`.KS`/`.KQ`) 및 글로벌(미국·일본·대만·중국/홍콩·동남아) 전 종목에 대해 **Yahoo Finance `quoteSummary(assetProfile, price)`**와 **한국어·영문 Wikipedia(도입부 요약 + 인포박스 `products`/`services`/`대표 제품` + 인터위키 `langlinks`)**를 병렬 수집(24시간 캐시 + 인플라이트 중복 제거).
  - 동음이의어 필터(`isLikelyCorporateExtract`)를 거쳐 기업 문서만 선별하며, Groq → Gemini 폴백으로 초보자 눈높이의 한국어 `oneLiner`(뭐 하는 회사인지), `revenueModel`(어떻게 돈을 버는지), `productDetails`(캡콤의 바이오하자드·몬스터 헌터처럼 직접 서비스·판매하는 대표 상품/IP별 1줄 설명), `flagshipProducts`, `businessSegments` JSON 생성(미가용 시 규칙 기반 폴백).
- **프론트엔드 (`src/components/CompanyProfileCard.tsx`, `src/app/stock/[ticker]/page.tsx`)**:
  - `productDetails` 기반 대표 상품·IP 카드 그리드, 수익 모델 박스, 기업 기본정보 메타 그리드 및 `sources` 출처 표시, `<GlossaryText />` / `safeExternalUrl()` 적용.
- **테스트 (`tests/company-profile.test.mjs`)**: 티커별 Yahoo 심볼 후보 생성, Wikipedia 검색·기업 필터·인포박스 위키텍스트 파싱, `Yahoo + Wikipedia` 병합 규칙 기반 폴백 단위 테스트 추가.

---

# Handoff notes (2026-12-03) — Nescio 전수 보안 감사 및 하드닝 완료

## 최신 인계 — 보안 감사 및 하드닝 (2026-12-03)

상세 감사 내역과 잔여 위험/운영 체크리스트는 [SECURITY-AUDIT-2026-12.md](file:///c:/Users/홍준기/Desktop/nescio/docs/SECURITY-AUDIT-2026-12.md)에 정리되어 있습니다.

### 1. 핵심 조치 요약
- **공급망 패치**: `npm audit fix --force` 없이 비파괴 `npm audit fix` 적용 → `yahoo-finance2@^4.0.2` 유지 상태에서 `npm audit --omit=dev` **0 vulnerabilities** 달성.
- **24개 API 라우트 전수 하드닝**:
  - 미적용 9개 라우트(`account/delete`, `stock/[ticker]/signals`, `stocks`, `price-summary`, `price-history`, `valuation`, `ipos`, `ipos/listings`, `exchange-rates`) 포함 **24개 전체 API 라우트**에 `rateLimit` 적용.
  - `src/lib/security.ts` 신설: `isValidTicker()`, `parseTickerList()`, `maskApiError()`, `safeExternalUrl()`, `sanitizeRedirectPath()`.
  - `compare/analyze`(`watchlist` 최대 50개·`stocks` 최대 3개), `stocks?q=`(80자), `analyze`/`interpret`/`price-summary` 입력 길이·티커 형식 검증 및 전 API `catch` 블록 에러 마스킹 적용.
- **XSS · 외부 링크 · 보안 헤더**:
  - `src/app/my/security/page.tsx`: `dangerouslySetInnerHTML` 제거 → `<img>` + `data:image/svg+xml` 렌더링으로 교체(`src/` 내 `dangerouslySetInnerHTML` 0건).
  - `CauseDetailView.tsx`, `StockConsensusCard.tsx`, `StockMultiSignalCard.tsx`, `src/app/ipo/page.tsx`, `src/app/ipo/[corpCode]/page.tsx`: 모든 외부 링크에 `safeExternalUrl()` 적용(`https://`/`http://`만 허용).
  - `next.config.ts`: `Strict-Transport-Security`, `X-DNS-Prefetch-Control: off`, `Content-Security-Policy` 추가.
- **회귀 테스트**: `tests/security-hardening.test.mjs` 추가.

---

# Handoff notes (2026-12-02) — 5대 신규 콘텐츠 기능 통합 UI · 프로덕션 E2E 스모크 검증 완료

## 최신 인계 — 5대 콘텐츠 UI 통합 및 프로덕션 E2E 마감 (2026-12-02)

### 1. 통합 UI 연결 내역
- **홈 (`/`, `src/app/page.tsx`, `src/components/HomeContentWidgets.tsx`)**:
  - `MorningBriefingCard`: `GET /api/morning-briefing?tickers=...` 연동(직접 응답 및 래핑 응답 모두 안전 처리), 밤사이 1분 모닝 브리핑 + 시장 분위기 배지 + `<GlossaryText />` 적용.
  - `UpcomingCalendarCard`: `GET /api/calendar?tickers=...` 연동, 다가오는 주요 일정 상위 4건 + D-Day 배지 + `/alerts` 전체 일정 링크.
  - `DailyQuizCard`: `getDailyQuiz()` 기반 매일 1문제 4지선다 투자 퀴즈 + 정답·해설 인터랙션.
  - 요약 카드에 `/compare` ("종목 비교 · 비중 진단") 바로가기 추가.
- **종목 상세 (`/stock/[ticker]`, `src/app/stock/[ticker]/page.tsx`, `src/components/ValueChainCard.tsx`, `src/components/CauseDetailView.tsx`)**:
  - `ValueChainCard`: `GET /api/stock/[ticker]/value-chain` 연동, 글로벌 밸류체인 테마·관련 종목 실시간 등락 카드 + `/compare?tickers=...` 원클릭 비교 버튼.
  - 상단 액션바에 `"⚖️ 다른 종목과 비교"` 링크 추가.
  - `oneLiner`, `aiComment`, `MetricsRow`(PER·PBR·배당수익률·시가총액 및 AI 지표 해설), `CauseDetailView`(결론·타임라인 설명)에 `<GlossaryText />` 인라인 용어 툴팁 적용.
- **종목 비교 & 관심종목 쏠림 진단 (`/compare`, `src/app/compare/page.tsx` 신설)**:
  - `<Suspense>` 래핑 + 프리셋·관심종목 칩·실시간 종목 검색(`/api/stocks?q=...`)으로 최대 3종목 선택.
  - `GET /api/compare?tickers=...` 나란히 비교표(현재가·1개월/1년 수익률·PER·PBR·배당수익률·컨센서스 목표가 괴리율) + `POST /api/compare/analyze` (`mode: "compare"`) AI 비교평 + `POST /api/compare/analyze` (`mode: "balance"`) 관심종목 국가·섹터 쏠림 진단.
  - `AppShell.tsx`, `SiteHeader.tsx`, `BottomNav.tsx` 전역 내비게이션에 `/compare` ("종목 비교" / "비교") 추가.
- **알림 · 경제 일정 (`/alerts`, `src/app/alerts/page.tsx`)**:
  - 기존 관심종목 뉴스 알림 아래에 `GET /api/calendar?tickers=...` 기반 풀 캘린더(`전체` / `거시경제` / `실적 발표` / `배당락` 카테고리 필터 + D-Day 배지 + 종목 상세 링크) 통합.

### 2. 프로덕션 E2E 스모크 테스트 (`npm run build && npm run start` on `:3199`)
- 페이지: `/` (`200`), `/compare` (`200`), `/alerts` (`307` → `/onboarding/login` 보호 경로 정상), `/stock/NVDA` (`200`), `/stock/005930` (`200`).
- 신규 API (500/502 **0건**):
  - `GET /api/stock/NVDA/value-chain`: `200` (글로벌 AI 반도체 공급망, 6종목)
  - `GET /api/stock/005930/value-chain`: `200` (글로벌 AI 반도체 공급망, 6종목)
  - `GET /api/calendar?tickers=NVDA,AAPL,005930`: `200` (15건)
  - `GET /api/compare?tickers=NVDA,005930`: `200` (2종목)
  - `POST /api/compare/analyze` (`compare`): `200` (헤드라인·요약·포인트 정상)
  - `POST /api/compare/analyze` (`balance`): `200` (국가·섹터 비중 및 60% 초과 쏠림 경고 정상)
  - `GET /api/morning-briefing?tickers=NVDA,005930`: `200` (시장 분위기·3대 체크포인트·개인화 노트 정상)
- E2E 중 발견·수정 사항: `/api/morning-briefing`이 최상위 JSON으로 `MorningBriefing`을 직접 반환함을 확인해 `HomeContentWidgets.tsx`의 응답 파싱을 수정 및 재검증.

---

# Handoff notes (2026-12-02) — 종목 비교/쏠림 진단 AI · 밤사이 모닝 브리핑 · 초보자 용어 사전/툴팁 & 오늘의 퀴즈

## 최신 인계 — AI 해설·교육 콘텐츠 3종 API 및 컴포넌트 구축 완료 (2026-12-02)

### 1. 신규 생성 파일 목록 (타 세션 담당 파일 및 기존 UI 페이지 미접촉 확인)
- **종목 맞대결 비교 & 관심종목 쏠림 진단 AI**: `src/lib/compare-analyzer.ts`, `src/app/api/compare/analyze/route.ts`
- **밤사이 글로벌 모닝 브리핑**: `src/lib/morning-briefing.ts`, `src/app/api/morning-briefing/route.ts`
- **초보자 용어 사전 · 본문 툴팁 · 오늘의 투자 퀴즈**: `src/lib/glossary.ts`, `src/components/GlossaryText.tsx`
- **단위 테스트**: `tests/content-ai-features.test.mjs`

### 2. API 및 컴포넌트 사용법 (통합 UI 세션 인계용)
1. **종목 비교 & 쏠림 진단 (`POST /api/compare/analyze`)**:
   - **종목 비교 모드**: `{ mode: "compare", stocks: CompareStockInput[] }` (2~3개 종목의 `name`, `ticker`, `market`, `currency`, `currentPrice`, `per`, `pbr`, `dividendYield`, `targetUpsidePercent`) → `{ comparison: { headline, summary, highlights[], generatedAt, source } }` 반환.
   - **쏠림 진단 모드**: `{ mode: "balance", watchlist: Stock[] }` → `{ balance: { totalCount, countryBreakdown[], sectorBreakdown[], isConcentrated, concentrationAlert, advice[], generatedAt, source } }` 반환 (국가 또는 섹터 비중 60% 이상 시 경고).
   - **폴백/캐시**: `resolveGroqModel()` → `resolveGeminiModel()` → 무중단 룰베이스 폴백 + 30분 인메모리 캐시.
2. **밤사이 글로벌 모닝 브리핑 (`GET /api/morning-briefing`)**:
   - 선택 쿼리 `?tickers=NVDA,005930` (최대 5개) 전달 시 관심종목 직전 등락 개인화 포인트(`personalizedNote`) 포함.
   - 응답(`MorningBriefing`): `{ greetingTitle, marketMood: "bullish" | "bearish" | "mixed", bulletPoints: [미국증시, 환율·매크로, 한국·아시아 체크포인트], personalizedNote?, generatedAt, source }`.
   - **폴백/캐시**: 30분 캐시 + `resolveGroqModel()` → `resolveGeminiModel()` → 룰베이스 폴백 (외부 API 장애 시에도 500 미반환).
3. **초보자 용어 사전 · 툴팁 · 오늘의 퀴즈 (`src/lib/glossary.ts`, `src/components/GlossaryText.tsx`)**:
   - `GLOSSARY_ENTRIES`: 핵심 금융·공시·매크로 용어 **40개** 수록 (`PER`, `PBR`, `EPS`, `ROE`, `의무보유확약`, `8-K`, `10-K`, `10-Q`, `TDnet`, `DART`, `VIX`, `FOMC`, `CPI`, `엔캐리 트레이드` 등).
   - `<GlossaryText text={briefingText} />`: 본문 내 용어를 점선 밑줄 버튼으로 강조, 클릭 시 다크 테마 팝오버로 쉬운 설명과 예시 표시 (`SUPER` 등 영문 단어 내부 오탐 방지).
   - `getDailyQuiz(dateStr?)`: **16개** 4지선다 투자 퀴즈를 날짜(KST 기준)별로 매일 1문제씩 결정론적 순환 반환.

### 3. 검증 결과 (2026-12-02)
- `npm test`: **67/67 통과** (`tests/content-ai-features.test.mjs` 5개 스위트 포함)
- `npm run lint`: **0 errors** 통과
- `npx tsc --noEmit`: **0 errors** 통과
- `npm run build`: Next.js 16.3.7 프로덕션 빌드 성공 (`/api/compare/analyze`, `/api/morning-briefing` 라우트 등록 확인)

---

# Handoff notes (2026-12-01) — 미국 증시 UI 통합 · E2E 스모크 검증 및 최종 배포 점검

## 최신 인계 — 미국 증시(NASDAQ·NYSE·AMEX) 통합 QA 및 프로덕션 검증 완료 (2026-12-01)

### 1. 통합 UI 및 시장 코멘트 보강
- **홈 미국 3대 지수 섹션 (`src/app/page.tsx`)**: 국내(2) + **미국(3: 🇺🇸 S&P 500 · 나스닥 · 다우존스)** + 동북아(4) + 동남아(5) 총 14개 지수 섹션을 통합했습니다.
- **홈 AI 시장 코멘트 (`src/lib/market-comment.ts`)**: `Yahoo` 출처 표기(`Yahoo Finance`) 및 미국·아시아 장세 흐름이 코스피·코스닥 코멘트와 자연스럽게 연결되도록 프롬프트를 보강했습니다.
- **종목 상세 해외 6대 시그널 노출 (`src/app/stock/[ticker]/page.tsx`)**: 해외/미국 종목(`NVDA`, `BRK.B` 등)에서도 국내 전용 안내 대신 `StockMultiSignalCard`와 `StockConsensusCard`(월가 IB 의견 이력 + 목표가)가 함께 렌더링되도록 통합했습니다.
- **관심종목 탐색 (`src/app/watchlist/add/page.tsx`)**: `미국 · 아시아` 탭 라벨 정비, 기본 국가를 `🇺🇸 미국`으로 배치, 검색 안내에 미국 티커 예시(`NVDA`, `AAPL`, `BRK.B`) 추가 및 `sessionStorage` 캐시 키(`nescio.stocks-cache-v5`)를 갱신했습니다.

### 2. 프로덕션 E2E 스모크 테스트 (`npm run build && npm run start` on `:3199`)
- `GET /api/market-indices?phase=indices`: HTTP `200`, 14개 지수(`코스피, 코스닥, S&P500, 나스닥, 다우존스, 니케이225, 상해종합, 심천종합, 대만가권, 스트레이츠타임스, 베트남VN30, 자카르타종합, SET지수, KLCI`) 전체 정상 수신.
- `GET /api/market-indices?phase=comment`: HTTP `200`, 국내·미국(나스닥·S&P)·아시아 흐름 반영 코멘트 생성 확인.
- `GET /api/stocks?q=엔비디아|PLTR|Palantir`: 모두 HTTP `200` 정상 매칭(`NVDA`, `PLTR` 등).
- 미국 대표 5종목 (`AAPL`, `NVDA`, `TSLA`, `BRK.B`, `SPY`) 대상 `price-summary` / `price-history(1개월)` / `valuation` / `consensus` / `signals` 전 엔드포인트 **HTTP 200 응답 (500/502 0건)** 확인.
- 페이지 SSR(`/`, `/stock/NVDA`, `/stock/BRK.B`) 정상 렌더링(HTTP 200) 및 비로그인 `/watchlist/add` 로그인 리다이렉트(HTTP 307) 확인.
- 4대 품질 게이트(`npm test` 57건, `npx tsc --noEmit`, `npm run lint`, `npm run build`) 에러·경고 0건 통과.

### 3. 비고 (워킹 트리 보존)
- 인증·보안 관련 로컬 미커밋 변경(`src/app/my/security/page.tsx`, `src/app/onboarding/login/page.tsx`, `src/lib/auth-context.tsx`, `src/lib/storage.ts`)은 기존 작업분으로 보존했습니다.

---

# Handoff notes (2026-11-30) — 범아시아 10개국 통합 QA · E2E 스모크 검증 및 뉴스 번역 분리

## 최신 인계 — 범아시아 10개국 품질·배포 최종 점검 완료 (2026-11-30)

### 1. 통합 점검 및 추가 반영 사항
- **홈 동남아 시장 UI 확인**: `src/app/page.tsx`에 국내(2) + 동북아(4) + 동남아(5: 싱가포르 STI · 베트남 VN30 · 인도네시아 IDX · 태국 SET · 말레이시아 KLCI) 총 11개 지수 카드가 이미 통합되어 있음을 확인했습니다.
- **해외 뉴스 번역 파이프라인 분리 (`src/app/api/analyze/route.ts`, `src/lib/news-sources.ts`, `src/lib/news-translator.ts`, `src/lib/briefing-verifier.ts`)**:
  - `getNewsMultiSource(..., { translate: false })`로 수집 단계에서 번역 대기를 분리하고, `translateOverseasNewsTitles(rawNews, { maxItems: 20 })`를 8초 타임아웃 예산으로 별도 실행해 수집 타임아웃을 방지했습니다.
  - 1·2단계 프롬프트 및 사후 검증기(`verifyAndEnrichBriefing`)가 `translatedTitle`을 함께 참조하도록 보강했습니다.
- **문서 최신화**: `README.md`에 범아시아 10개국(한국 + 동북아 4 + 동남아 5) 시장 지수·개별 종목·다국어 뉴스 지원 현황을 반영했습니다.

### 2. 범아시아 10개국 프로덕션 E2E 스모크 테스트 (`npm run start` on `:3199`)
- `GET /api/market-indices?phase=indices`: HTTP `200`, 11개 지수 전체 정상 수신
- 10개국 대표 종목 (`005930`, `7203.T`, `300750.SZ`, `0700.HK`, `2330.TW`, `D05.SI`, `VIC.VN`, `BBCA.JK`, `PTT.BK`, `1155.KL`) 대상 `price-summary` / `price-history` / `valuation` / `consensus` / `signals` 전 엔드포인트 **HTTP 200 응답 (500/502 에러 0건)** 확인.
- 4대 품질 게이트(`npm test` 53건, `npx tsc --noEmit`, `npm run lint`, `npm run build`) 에러·경고 0건 통과.

### 3. 남은 운영 확인 항목
- `docs/migrations/v002_briefing_feedback.sql`: Supabase 운영 DB에 아직 `briefing_feedback` 테이블이 미적용 상태입니다(현재 `/api/feedback/briefing`은 구조화 로그 폴백으로 500 없이 정상 동작). DB 영구 저장을 위해 Supabase SQL Editor에서 1회 실행이 필요합니다.

---

# Handoff notes (2026-12-01) — 미국 증시 영문/한국어 뉴스 · 월가 IB 투자의견 이력 · AI 원인 분석 구축

## 최신 인계 — 미국 주식 뉴스·월가 IB 컨센서스(`upgradeDowngradeHistory`)·AI 브리핑 연동 (2026-12-01)

### 1. 변경 파일 목록 (데이터·시세 세션 담당 파일 및 `page.tsx`/`watchlist/add` 미접촉 확인)
- **미국 대표주 영문/한글 매핑 & 미국 Google News RSS 로케일**: `src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`
- **월가 IB 투자의견 이력(`upgradeDowngradeHistory`) + AI 3줄 요약**: `src/app/api/stock/[ticker]/consensus/route.ts`, `src/lib/consensus-analyzer.ts`
- **미국 3대 거래소(`NASDAQ`/`NYSE`/`AMEX`) 시세·원/달러 환율·시차 맥락**: `src/app/api/analyze/route.ts`
- **상세 컨센서스 카드 IB 이력 UI 보강**: `src/components/StockConsensusCard.tsx`
- **단위 테스트**: `tests/overseas-briefing.test.mjs`

### 2. 핵심 구현 내용
- **미국 증시 다중 뉴스 수집 (`overseas-news-helpers.ts`, `news-sources.ts`)**:
  - `GLOBAL_NAME_MAP` 및 `US_KO_NAME_MAP`에 미국 주요 대표주·ETF(`AAPL`, `NVDA`, `MSFT`, `TSLA`, `AMZN`, `META`, `GOOGL`, `AVGO`, `PLTR`, `LLY`, `BRK.B`, `SPY`, `QQQ` 등 24종)를 등록했습니다.
  - 미국 종목(`isUsTicker`) 판별 시 `"{영문명} OR {티커} stock"` 미국 영문 Google News RSS(`hl=en-US&gl=US&ceid=US:en`), 네이버/다음/국문 Google News(`"{한글명}"`), `yahooFinance.search(toYahooTicker(ticker))`를 병렬 수집하고 2단계 청크 번역 파이프라인으로 한국어 제목을 생성합니다(`BRK.B` → `BRK-B` 자동 변환 포함).
- **월가 IB 컨센서스 & 3줄 AI 요약 (`/api/stock/[ticker]/consensus`, `consensus-analyzer.ts`)**:
  - 미국 티커 요청 시 `yahooFinance.quoteSummary(toYahooTicker(ticker), { modules: ["financialData", "recommendationTrend", "earningsTrend", "upgradeDowngradeHistory"] })`를 호출하고 `extractUsIbReports`로 최신 IB 투자의견·목표가 변동 이력 최대 6건을 `AnalystReport[]`로 매핑합니다.
  - `"{영문명} analyst price target OR upgrade OR downgrade"` Google News RSS(5건)와 IB 이력을 함께 `analyzeOverseasConsensus`에 전달해 월가 IB 의견·목표가 조정 배경을 담은 초보자용 3줄 AI 요약을 생성합니다(`StockConsensusCard.tsx`에서 `attachUrl` 없는 IB 행의 불필요한 외부 링크 화살표 제거 및 이전 목표가 표기).
- **미국 주식 AI 브리핑 (`/api/analyze`)**:
  - `OVERSEAS_MARKET_META`에 `NASDAQ`, `NYSE`, `AMEX` (`USD 달러`)를 추가해 원/달러(`USD`) 환율 흐름과 미국 정규장 시차(한국시간 밤~새벽 마감) 기준 지침을 1단계 프롬프트에 반영했습니다.

### 3. 실측 및 품질 게이트 검증 결과 (2026-12-01)
- **실제 미국 종목 4종 실측 (`AAPL`, `NVDA`, `TSLA`, `BRK.B`)**:
  - `AAPL`: 애널리스트 38명(목표가 `$347.36`), IB 이력 3건+(China Renaissance Buy `$425`, Bernstein Buy `$380`, JP Morgan Overweight `$355`), 뉴스 `15 → 6`건 `6/6` 번역(`719ms`).
  - `NVDA`: 애널리스트 59명(목표가 `$242.26`), IB 이력 3건+(StoneX Buy `$270`, Rosenblatt Buy `$300`, Needham Buy `$200`), 뉴스 `16 → 6`건 `6/6` 번역(`730ms`).
  - `TSLA`: 애널리스트 41명(목표가 `$421.98`), IB 이력 3건+(CLSA Outperform `$520`, UBS Neutral `$430`, Seaport Global Buy `$475`), 뉴스 `16 → 6`건 `6/6` 번역(`888ms`).
  - `BRK.B` (`yahoo=BRK-B`): 애널리스트 3명(목표가 `$564.67`), IB 이력 3건+(Argus Research Hold, UBS Buy `$628`), 뉴스 `13 → 6`건 `6/6` 번역(`758ms`).
- `npm test`: **57/57 통과**
- `npm run lint`: **0 errors** 통과
- `npx tsc --noEmit`: **0 errors** 통과
- `npm run build`: Next.js 16.3.7 프로덕션 빌드 성공

---

# Handoff notes (2026-11-30) — 동북아·동남아 다국어 뉴스 전용 번역 파이프라인 분리 및 동남아 언어·통화 방어 고도화

## 최신 인계 — 수집·번역·분석 3단계 분리 및 동남아 5개국 번역·브리핑 품질 고도화 (2026-11-30)

### 1. 변경 파일 목록 (타 세션 담당 `overseas-indices.ts`, `exim.ts`, `stock-signals.ts`, `src/app/page.tsx` 미접촉 확인)
- **전용 배치 번역 파이프라인 및 동남아 언어·통화 방어**: `src/lib/news-translator.ts`
- **뉴스 수집/번역 단계 분리**: `src/lib/news-sources.ts`
- **다국어 증시 키워드 보강**: `src/lib/news-preprocessor.ts`
- **3단계 파이프라인(`/api/analyze`) & 동남아 5개국 시장/통화 메타**: `src/app/api/analyze/route.ts`, `src/lib/briefing-verifier.ts`
- **해외 컨센서스 통화 지침 보강**: `src/lib/consensus-analyzer.ts`
- **단위 테스트 보강**: `tests/overseas-news-local.test.mjs`, `tests/news-preprocessor.test.mjs`, `tests/overseas-briefing.test.mjs`

### 2. 핵심 구현 내용
- **수집 → 청크 병렬 번역 → 분석 3단계 분리**:
  - `getNewsMultiSource(name, ticker, { translate: false })`로 순수 수집만 6초 타임아웃 내에서 완료하고, 직후 `translateOverseasNewsTitles(..., { maxItems: 20 })`를 독립 단계(8초 예산, 8건 단위 `Promise.allSettled` 청크 병렬 번역, `max_tokens: 2000`)로 실행해 대량 번역 시 JSON 잘림이나 수집 타임아웃으로 원문이 노출되던 문제를 해결했습니다.
  - 1단계·2단계 분석 프롬프트(`buildRawAnalysisPrompt`, `buildRewritePrompt`) 및 `verifyAndEnrichBriefing`이 번역된 한국어 제목(`translatedTitle`)을 우선 참조합니다.
- **동남아 언어·통화 오역 방어 (`news-translator.ts`, `news-preprocessor.ts`, `analyze/route.ts`)**:
  - `needsKoreanTranslation`에 **태국어(`\u0E00-\u0E7F`)** 및 **베트남어 성조 문자(`\u00C0-\u024F\u1E00-\u1EFF`)** 정규식을 추가해 `language` 필드 누락 시에도 자동 감지합니다.
  - `isSaneKoreanTranslation`에 일본 엔화(`億円`)뿐 아니라 **베트남 동(`VND`/`tỷ đồng`), 인도네시아 루피아(`IDR`/`Rp`), 태국 바트(`THB`/`บาท`/`ลบ.`), 싱가포르달러(`SGD`/`S$`), 말레이시아 링깃(`MYR`/`RM`)**의 한국 `'원'` 오역 차단 규칙을 추가했습니다.
  - `OVERSEAS_MARKET_META`에 `SGX`, `HOSE`, `IDX`, `SET`, `BURSA` 5개 동남아 거래소와 `VND`/`IDR` 대형 수치 통화 혼동 방지 지침을 추가했습니다.

### 3. 실측 및 품질 게이트 검증 결과 (2026-11-30)
- **동남아 3개 대표주 실측 (`VIC.VN`, `D05.SI`, `PTT.BK`)**:
  - `VIC.VN` (빈그룹): 뉴스 `16 → 8`건 랭킹, `8/8`건 `1,006ms` 번역 (`12.000 tỷ đồng` → `12조 동 규모` 오역 없음), `quoteSummary` 정상.
  - `D05.SI` (DBS 그룹): 뉴스 `16 → 8`건 랭킹, `8/8`건 `1,678ms` 번역 (`S$59`/`S$77.60` 보존), `quoteSummary` 17명(`78.27 SGD`) 정상.
  - `PTT.BK` (PTT): 뉴스 `16 → 8`건 랭킹, `6/8`건 `1,106ms` 통과 (`PTT` 태국어 기사 100% 관련성 확보), `quoteSummary` 18명(`43.26 THB`) 정상.
- `npm test`: **53/53 통과** (동남아 태국어·베트남어 판별 및 5개국 통화 오역 차단 테스트 추가)
- `npm run lint`: **0 errors** 통과
- `npx tsc --noEmit`: **0 errors** 통과
- `npm run build`: Next.js 16.3.7 프로덕션 빌드 성공

---

# Handoff notes (2026-11-30) — 서비스 품질 고도화 1·2·3단계 (뉴스 정제 · 근거 신뢰성 검증 · 해외 관심종목 요약 & 피드백)

## 최신 인계 — 서비스 품질 고도화 1·2·3단계 완료 (2026-11-30)

### 1. 뉴스 데이터 정제 고도화 (`src/lib/news-preprocessor.ts`, `src/lib/news-sources.ts`)
- **유사 기사 클러스터링**: 제목 2-gram Jaccard 유사도(`>= 0.55`)로 동일 사건의 반복 보도를 최고 점수 대표 기사 1건으로 병합해 LLM 입력 슬롯의 정보 다양성을 확보했습니다.
- **저품질 노이즈 감점**: `[특징주]`, `[마감시황]`, `[장중시황]`, `[표]`, `[인사]`, `[부고]`, `"외 N종목"`, `"관련주"` 패턴을 `-2` 감점해 실적·수주·공시 기사가 우선 노출되도록 조정했습니다.
- **해외 무관 기사 필터링**: `overseas: true`일 때 직접 언급 기사가 3건 이상이면 경쟁사 중심 등 무관 기사를 자동 제외합니다.

### 2. 정보 신뢰성·근거 투명화·사후 검증 (`src/lib/briefing-verifier.ts`, `src/app/api/analyze/route.ts`, `src/lib/types.ts`, `CauseCard.tsx`, `CauseDetailView.tsx`, `stock/[ticker]/page.tsx`)
- **2단계 재작성 Temperature 하향**: `0.9` → `0.6`으로 조정해 쩐형 톤은 유지하되 수치·인과 과장 리스크를 낮췄습니다.
- **사후 검증기(`verifyAndEnrichBriefing`)**: `newsIndices` 범위/중복 정제, 실제 근거 기반 `evidenceType`(`공시·1차자료 확인` / `복수 보도 확인` / `단독 보도 기반` / `수급·지표 분석` / `근거 제한적`) 자동 판정, 원문에 없는 `%` 수치 탐지 로그, 데이터 출처·기준시각(`provenance`) 부착.
- **UI 반영**: 원인 카드/상세 헤더에 근거 배지 표시, 종목 상세 화면에 데이터 출처·분석 뉴스 건수·기준 시각 스트립 추가.

### 3. 해외 관심종목 홈 요약 통합 & 1클릭 피드백 (`src/app/api/watchlist-summary/route.ts`, `src/app/page.tsx`, `src/app/api/feedback/briefing/route.ts`, `src/components/BriefingFeedbackBar.tsx`, `docs/migrations/v002_briefing_feedback.sql`)
- **관심종목 요약 해외 통합**: `/api/watchlist-summary`가 해외 티커(`.T`/`.SS`/`.SZ`/`.HK`/`.TW`/`.TWO`)를 `fetchOverseasPriceSummary`로 병렬 조회해 현지 통화(`currency`)와 시세를 반환하고, 홈 대시보드(`TODAY'S MOVE` 및 관심종목 행)에서 `엔`/`위안`/`HKD`/`TWD` 통화 단위를 정확히 표기합니다.
- **1클릭 브리핑 피드백**: 종목 상세 AI 코멘트 하단에 `👍 정확해요 / 👎 사실과 달라요(사유 선택)` 피드백 바 및 `/api/feedback/briefing` API를 추가했습니다. (`briefing_feedback` 테이블 마이그레이션 `docs/migrations/v002_briefing_feedback.sql` 미적용 시에도 서버 구조화 로그로 안전 폴백)

---

# Handoff notes (2026-12-02) — 글로벌 밸류체인 · 실적/배당/FOMC 캘린더 · 다중 종목 비교 API 구축

## 최신 인계 — 5대 신규 콘텐츠 백엔드 API 3종 완성 (2026-12-02)

### 1. 변경/신규 파일 목록 (비담당 AI 브리핑·UI 페이지 파일 미접촉 확인)
- **글로벌 메이저 종합·경제 언론 대폭 확장**: `src/lib/local-media-feeds.ts`, `src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`
  - **직접 RSS/Atom 피드 확장(실측 `200 OK`)**: 미국(WSJ Markets/Business, Bloomberg, NYT, NPR, Fox Business, ABC News, CBS MoneyWatch, NBC News, TechCrunch, The Verge), 일본(NHK 종합, 아사히신문 경제/종합, 마이니치신문, 지지통신, ITmedia), 홍콩/중국(SCMP Business), 대만(UDN 경제일보/연합보, PTS 공시), 동남아 5개국(CNA News, Tuổi Trẻ, Dân Trí, Detik Finance, Tempo Bisnis, Matichon, Free Malaysia Today) 추가 및 Atom `<entry>` 파싱 지원.
  - **메이저 언론 `site:` 정밀 타겟팅(`extractMajorMediaSiteConfig`)**: 직접 RSS 미제공 메이저 매체(일본 요미우리·닛케이·로이터JP, 미국 CNN·Reuters, 대만 공상시보, 인니 Kompas, 말련 The Star/NST 등)를 종목별 Google News 로케일 피드로 정밀 수집.
- **미국 월가 IB 리서치 & 실적 서프라이즈 싱크탱크**: `src/lib/us-wallstreet-reports.ts`, `src/lib/overseas-signals.ts`, `src/lib/overseas-signals-helpers.ts` (Yahoo `upgradeDowngradeHistory` · `earningsHistory` · `financialData` 연동, 월가 20여 개 IB 한글화, 최근 분기 EPS 서프라이즈·매출성장률·영업이익률을 6대 시그널 및 AI 브리핑 근거로 주입)
- **글로벌 밸류체인 맵**: `src/lib/value-chain.ts`, `src/app/api/stock/[ticker]/value-chain/route.ts`
- **실적·배당락·FOMC 캘린더**: `src/lib/calendar-events.ts`, `src/app/api/calendar/route.ts`
- **다중 종목 비교 집계**: `src/lib/compare-data.ts`, `src/app/api/compare/route.ts`
- **단위 테스트**: `tests/content-data-apis.test.mjs`

### 2. 신규 API 스펙 요약 (UI·브리핑 세션 연동용)

#### ① `GET /api/stock/[ticker]/value-chain`
- **지원 범위**: AI 반도체(`NVDA`), 모바일·빅테크(`AAPL`), 전기차·배터리(`TSLA`), 글로벌 이커머스(`AMZN`), 글로벌·아세안 금융(`JPM`) 등 5대 클러스터. 앵커뿐 아니라 구성 종목(`2330.TW`, `000660`, `005930`, `300750.SZ` 등)으로 호출해도 역방향 연결 노드를 자동 산출(최대 6개, 5분 캐시, 부분 시세 실패 시 `null` 유지). 미등록 종목은 `related: []` HTTP 200 반환.
- **응답 JSON**:
  ```ts
  {
    ticker: string;
    themeLabel: string | null;
    related: Array<{
      ticker: string; name: string; market: Market; relationLabel: string;
      close: number | null; changeRate: number | null; currency: Currency;
    }>;
  }
  ```

#### ② `GET /api/calendar?tickers=NVDA,AAPL,005930`
- **동작**: `MACRO_EVENTS_2026_2027`(2026.12~2027.06 FOMC·미국 CPI·한국은행 금통위) + 종목별 `calendarEvents`(`earningsDate`, `exDividendDate`, `earningsAverage`, 6시간 캐시, 국내 `.KS` 및 해외 `toYahooTicker` 지원)를 오늘(KST) 기준 `dDay >= 0` 오름차순으로 병합·정렬합니다.
- **응답 JSON**:
  ```ts
  {
    baseDate: string; // YYYY-MM-DD (KST)
    events: Array<{
      id: string; date: string; dDay: number;
      category: "macro" | "earnings" | "dividend";
      title: string; subtitle: string; ticker?: string;
      importance?: "high" | "medium"; epsEstimate?: number | null;
    }>;
  }
  ```

#### ③ `GET /api/compare?tickers=005930,NVDA,2330.TW`
- **동작**: 최대 3개 티커(국내·해외 혼합 가능)의 기본 정보, 시세(`Price`), 밸류에이션(`PER/PBR/배당수익률`), `return1m`/`return1y`, 애널리스트 평균 목표가·상승여력을 병렬 집계(3분 캐시, `Promise.allSettled` 격리).
- **응답 JSON**:
  ```ts
  {
    tickers: string[];
    items: Array<{
      ticker: string; name: string; market: Market; currency: Currency;
      price: Price; valuation: Valuation | null;
      return1m: number | null; return1y: number | null;
      consensus: { averageTargetPrice: number | null; upsidePercent: number | null; analystCount: number | null };
      error: string | null;
    }>;
  }
  ```

---

# Handoff notes (2026-12-01) — 미국 증시(NASDAQ · NYSE · AMEX) 시세 · 검색 · 차트 · 3대 지수 · 6대 시그널 구축

## 최신 인계 — 미국 증시 데이터·시세·검색·3대 지수 파이프라인 완성 (2026-12-01)

### 1. 변경 파일 목록 (비담당 파일 미접촉 확인: `news-sources.ts`, `/api/analyze`, `/api/stock/[ticker]/consensus`, `src/app/page.tsx`, `watchlist/add`, `stock/[ticker]`)
- **공용 타입 · 티커 판별 · USD 포맷**: `src/lib/types.ts`, `src/lib/format.ts`
- **KIS 미국 공식 API(HHDFS76200200 · FHKST03030200)**: `src/lib/kis.ts`
- **미국 3대 지수 & API 연동**: `src/lib/overseas-indices.ts`, `src/app/api/market-indices/route.ts`
- **미국 대표주 33종 · 실시간 검색 · 시세/차트/밸류에이션(`toYahooTicker`)**: `src/lib/overseas-stocks.ts`, `src/app/api/stocks/route.ts`
- **미국 6대 시그널 Peer 매핑 및 심볼 변환 + SEC EDGAR 공시**: `src/lib/overseas-signals.ts`, `src/lib/overseas-signals-helpers.ts`, `src/lib/sec-edgar.ts` (미국 SEC 공식 `8-K`/`10-K`/`10-Q`/`6-K`/`20-F` 공시 수집 및 원문 링크 연결)
- **주식 차트 전용 라이브러리 전환 (`lightweight-charts` v5)**: `package.json`, `src/components/PriceChart.tsx` (1,021줄 커스텀 캔버스를 TradingView `lightweight-charts` v5 기반 캔들/에어리어·거래량 히스토그램·MA5/20/60/120·크로스헤어·줌/팬·반응형 리사이즈로 교체하고, 해외 종목 현지 통화 단위 표기까지 반영)
- **미국 현지 경제지 직접 RSS 피드 & 정제**: `src/lib/local-media-feeds.ts`, `src/lib/news-sources.ts` (Yahoo Finance 종목 RSS, Seeking Alpha 종목 RSS, CNBC Top/Investing, MarketWatch + `&apos;`·숫자/16진수 HTML 엔티티 디코딩 + 종합 피드 `titleOnly` 정밀 매칭)
- **해외 1차 공시·리포트 한글 정제 보강**: `src/lib/twse-monthly-revenue.ts`(대만 TWSE 공식 비고 `備註` 한국어 번역·6시간 캐시), `src/lib/eastmoney-reports.ts`(중국 주요 증권사 30여곳 한글 병기), `src/lib/vndirect-reports.ts`(베트남 주요 증권사 및 집계 출처 한글화)
- **단위 테스트 확장**: `tests/overseas-stocks.test.mjs`, `tests/asia-local-primary.test.mjs`

### 2. 주요 계약 변경 및 구현 내용 (100% 하위 호환)
- **티커 판별 규칙 개편**:
  - `OverseasMarket`에 `"NASDAQ" | "NYSE" | "AMEX"`, `Currency`에 `"USD"`, `CountryCode`에 `"US"`(`🇺🇸 미국`), `MarketIndex["name"]`에 `"S&P500" | "나스닥" | "다우존스"`를 추가했습니다.
  - `isDomesticTicker` (`^\d{6}$` 또는 `^\d{4}[A-Z0-9]\d$`)와 `isUsTicker` / `isUsStockTicker` (아시아 접미사가 아닌 `^[A-Z]{1,5}(\.[A-Z])?$`)를 분리하고, `isOverseasTicker` / `isOverseasStockTicker`가 아시아 접미사 + 미국 티커 모두 `true`를 반환하도록 확장했습니다.
  - `toYahooTicker("BRK.B") -> "BRK-B"` / `fromYahooTicker("BRK-B") -> "BRK.B"` 변환 헬퍼를 적용해 클래스 주식도 Yahoo Finance에서 정상 조회됩니다.
- **KIS 1순위 + Yahoo Finance 폴백 하이브리드**:
  - `kis.ts`: 미국 3대 지수(`fetchUsIndicesKis`, `FHKST03030200`: `SPX`/`COMP`/`DJI`) 및 미국 주식 현재가상세(`fetchUsStockPriceKis`, `HHDFS76200200`: `EXCD=NAS|NYS|AMS`, `BRK.B`→`BRK/B`)를 추가했습니다.
  - `overseas-indices.ts`: `fetchUsIndices()`를 신설해 KIS 우선 조회 후 누락/실패 지수만 Yahoo(`^GSPC`, `^IXIC`, `^DJI`)로 폴백(3분 캐시 · 15분 stale 폴백)하며 `/api/market-indices`에 병렬 연결했습니다.
  - `overseas-stocks.ts`: `US_FEATURED_STOCKS` 33종(빅테크·반도체·성장주·소비재/금융·대표 ETF) + `OVERSEAS_FEATURED_STOCKS`를 추가하고, `searchOverseasStocks`에서 미국 정규 거래소(`NASDAQ`/`NYSE`/`AMEX`)의 `EQUITY` 및 `ETF`를 반환합니다.

### 3. 실측 및 품질 게이트 검증 결과 (2026-12-01)
- **미국 3대 지수 실측**: `^GSPC` (`7344.73`, `+0.65%`), `^IXIC` (`24479.21`, `+1.45%`), `^DJI` (`50823.73`, `+0.10%`).
- **미국 5개 대표 종목 실측**:
  - `AAPL`: `$354.00` (`-1.27%`, PER `39.42`, 1일 357봉/1년 251봉, 목표가 `347.36`, 기관 `66.5%`)
  - `NVDA`: `$152.55` (`+1.37%`, PER `16.39`, 1일 360봉/1년 251봉, 목표가 `242.26`, 기관 `71.6%`)
  - `TSLA`: `$413.73` (`+3.43%`, PER `454.65`, 1일 360봉/1년 251봉, 목표가 `421.98`, 기관 `44.8%`)
  - `BRK.B`(`BRK-B`): `$574.12` (`-1.15%`, PER `16.07`, 1일 255봉/1년 251봉, 목표가 `564.67`, 기관 `67.5%`)
  - `SPY`(ETF): `$732.92` (`+0.63%`, PER `23.32`, 1일 353봉/1년 251봉, `targetMean/instHeld: null` 안전 처리)

---

# Handoff notes (2026-11-30) — 범아시아(동북아·동남아) 지수 · 환율 · 6대 시그널 호환성 완성

## 최신 인계 — 동남아 5개국 지수 · 환율(`VND(100)` 보완) · 6대 시그널 Peer 매핑 완성 (2026-11-30)

### 1. 변경 파일 목록 (비담당 파일 미접촉 확인: `news-translator.ts`, `news-preprocessor.ts`, `/api/analyze`, `src/app/page.tsx`)
- **동남아 5개국 10대 현지 경제지 직접 피드 확장**: `src/lib/local-media-feeds.ts` (싱가포르 CNA/Straits Times, 베트남 CafeF/VnExpress/Vietstock, 인도네시아 Kontan/CNBC Indonesia, 태국 Bangkok Post/Kaohoon, 말레이시아 Malay Mail + 3자리 대문자 심볼 경계 매칭)
- **베트남 현지 증권사 리포트 수집(신규)**: `src/lib/vndirect-reports.ts`, `src/app/api/stock/[ticker]/consensus/route.ts`, `src/lib/overseas-signals.ts`, `src/components/StockConsensusCard.tsx` (VNDIRECT finfo API, 천 동→VND 자동 환산, 30분 캐시·5초 타임아웃)
- **동남아 동종업종(Peer) & 6대 시그널 보강**: `src/lib/overseas-signals-helpers.ts`
- **동남아 누락 환율(`VND`) 교차 환산 보완**: `src/lib/exim.ts`
- **단위 테스트 확장**: `tests/asia-local-primary.test.mjs`

### 2. `MarketIndex` 타입 및 아시아 지수 현황 (품질·배포 세션 홈 UI 연동 참고)
- `src/lib/types.ts`의 `MarketIndex["name"]`에는 기존 동북아(`"코스피" | "코스닥" | "니케이225" | "상해종합" | "심천종합" | "대만가권" | "항셍지수"`)에 더해 동남아 5종(`"스트레이츠타임스" | "베트남VN30" | "자카르타종합" | "SET지수" | "KLCI"`)이 정의되어 있습니다.
- `src/lib/overseas-indices.ts` (`fetchAsiaIndices`)에서 동북아 4종(`^N225`, `000001.SS`, `399001.SZ`, `^TWII`) + 동남아 5종(`^STI`, `E1VFVN30.VN`, `^JKSE`, `^SET.BK`, `^KLSE`)을 4.5초 타임아웃·부분 실패 격리 구조로 병렬 조회합니다.
- **실측 결과 (2026-11-30)**:
  - `^STI` (`5007.98`, `+0.26%`), `^JKSE` (`5379.555`, `+0.77%`), `^SET.BK` (`1471.02`, `+2.13%`), `^KLSE` (`1600.9`, `+0.73%`), `E1VFVN30.VN` (`31670`, `+0.38%`) 모두 정상 응답 확인 (`^VNINDEX`는 Yahoo 미지원으로 `E1VFVN30.VN` 사용).

### 3. 동남아 5개국 환율(`EXIM_AUTH_KEY` 실측) 및 6대 시그널 호환성
- **한국수출입은행 `EXIM_AUTH_KEY` 실측**: 23개 통화 중 `SGD`(`1,038.93원`), `IDR(100)`(`7.33원`), `THB`(`39.54원`), `MYR`(`325.31원`)은 정상 제공되며, `VND`만 미제공으로 확인되었습니다.
  - `src/lib/exim.ts`에 `appendMissingSeaCurrencies`를 추가하여 `VND` 누락 시 `USD` 매매기준율과 Yahoo `VND=X`(실측 `25,825`)를 2.5초 제한으로 교차 환산해 `VND(100)`을 자동 보완합니다(실패 시 무중단 무시).
- **동남아 5개 대표 종목(`D05.SI`, `VIC.VN`, `BBCA.JK`, `PTT.BK`, `1155.KL`) 6대 시그널 실측**:
  - 5종목 모두 Yahoo `chart`(82~86일봉) + `quoteSummary`(`targetMeanPrice`, `institutionsPercentHeld`, `insidersPercentHeld`) 정상 응답 확인.
  - `src/lib/overseas-signals-helpers.ts`에 동남아 5개 시장(`SGX`, `HOSE`, `IDX`, `SET`, `BURSA`) 및 아세안 금융·통신/에너지 Peer 그룹을 추가해 `HKEX`로 fallback되던 문제를 해소했습니다.

---

# Handoff notes (2026-11-30) — 아시아 현지 증권사 리포트(Eastmoney) · TWSE 공식 월별 매출 · 글로벌 EPS 수정 동향 통합

## 최신 인계 — 아시아 현지 1차 데이터(중국 증권사 리포트 · 대만 TWSE 월별 매출 · 글로벌 실적 수정) 연동 (2026-11-30)

### 1. 변경 파일 목록
- **해외 6대 다차원 시그널 엔진(신규)**: `src/lib/overseas-signals.ts`, `src/app/api/stock/[ticker]/signals/route.ts`, `src/components/StockMultiSignalCard.tsx` (일본·중국·홍콩·대만 전 종목 대상 기관/내부자/거래량 수급 · 현지 1차 공시 · 글로벌 컨센서스 · 52주/이평/RSI 기술적 지표 · 동종업종 Peer 실시간 비교 · 과열/변동성/공매도 리스크 제공)
- **일본 도쿄증권거래소 적시공시(TDnet) 수집(신규)**: `src/lib/tdnet-disclosures.ts` (`webapi.yanoshin.jp/webapi/tdnet/list/{code}.json`, 30분 캐시, 5초 타임아웃, 공시 유형 자동 분류, 공식 `release.tdnet.info` PDF URL 추출, 한국어 제목 번역 + 원제 보존)
- **중국 현지 증권사 리포트 수집(신규)**: `src/lib/eastmoney-reports.ts` (`reportapi.eastmoney.com`, 30분 캐시, 5초 타임아웃, 한국어 제목 번역 + 원문 폴백)
- **중국 상장사 공식 공시 수집(신규)**: `src/lib/cn-disclosures.ts` (`np-anotice-stock.eastmoney.com`, 30분 캐시, 5초 타임아웃, 공시 카테고리 분류, 한국어 제목 번역 + 원제 보존)
- **대만 TWSE 공식 월별 매출 공시 수집(신규)**: `src/lib/twse-monthly-revenue.ts` (`openapi.twse.com.tw/v1/opendata/t187ap05_L`, 6시간 캐시, 5초 타임아웃, ROC 연월·일자 서기 변환)
- **대만 TWSE 공식 배당 공시 수집(신규)**: `src/lib/twse-dividend.ts` (`openapi.twse.com.tw/v1/opendata/t187ap45_L`, 6시간 캐시, 5초 타임아웃, 최신 배당 결의 추출)
- **컨센서스 스키마·API·UI 확장**: `src/lib/consensus-types.ts`, `src/app/api/stock/[ticker]/consensus/route.ts`, `src/components/StockConsensusCard.tsx`
- **해외 AI 브리핑 1차 근거 주입**: `src/app/api/analyze/route.ts`
- **단위 테스트(신규)**: `tests/asia-local-primary.test.mjs`

### 2. 주요 구현 내용 (100% 하위 호환 & 무중단 폴백)
- **중국 현지 증권사 리포트 (`src/lib/eastmoney-reports.ts`)**:
  - `.SS`/`.SZ` 종목에 대해 Eastmoney 공개 리서치 API에서 최근 180일 현지 증권사 리포트(증권사명, 투자의견, 목표가, 당해/익년 예상 EPS·PER, 애널리스트명, 원문 링크)를 수집해 `AnalystReport[]`로 매핑합니다.
  - 중국어 투자의견(`买入`/`增持`/`强烈推荐`/`中性`/`减持`)을 한국어 표준 레이블로 정규화하고, `news-translator.ts`를 통해 리포트 제목을 한국어로 번역합니다(실패 시 원문 유지).
- **대만 TWSE 공식 월별 매출 (`src/lib/twse-monthly-revenue.ts`)**:
  - `.TW` 종목에 대해 TWSE OpenAPI 전체 상장사 월별 매출 테이블(~1,091종목)을 6시간 인메모리 캐시하여 O(1)로 조회합니다.
  - 중화민국 연도(`11510` → `2026-10`, `1151117` → `2026-11-17`)를 서기로 변환하고, 당월 매출(`억 TWD`/`만 TWD`), 전월 대비(MoM %), 전년 동월 대비(YoY %), 당해 누적 YoY %, 기업 공식 비고(`備註`)를 구조화합니다.
- **글로벌 애널리스트 실적 추정치 수정 동향 (`earningsTrend`)**:
  - 실측 결과 Yahoo `upgradeDowngradeHistory`는 일본·홍콩·대만 아시아 종목에서 미제공(`No fundamentals data found`)으로 확인되어, 전 아시아 4개국에서 동작하는 `earningsTrend` 모듈을 안전하게 병합해 최근 30일 애널리스트 EPS 상향/하향 건수와 분기 이익 성장률 전망을 `overseasSummary.earningsRevision`으로 노출합니다(`earningsTrend` 실패 시 기본 모듈만으로 자동 재시도).
- **종목 상세 UI (`StockConsensusCard.tsx`) & AI 브리핑 (`/api/analyze`)**:
  - 해외 컨센서스 카드에서 최근 30일 실적 추정치 변화 배너, TWSE 공식 월별 매출 4칸 카드(대만 종목), 중국 현지 증권사 리포트 리스트(중국 A주)를 표시합니다.
  - `/api/analyze` 해외 종목 분석 시 Eastmoney 리포트 요약과 TWSE 공식 월별 매출 요약을 병렬 수집해 1단계 프롬프트 근거로 주입합니다.

### 3. 실측 및 품질 게이트 검증 결과 (2026-11-30)
- **실측 확인**: `7203.T`(도요타, TDnet 결산단신·IR 자료·자사주 공시 등 3건), `600519.SS`(귀주모태주, 중우증권 매수 리포트 등 3건 + 이사회/분배 공시 3건), `300750.SZ`(CATL, 태평양증권 매수 리포트 등 3건 + 기업 공시 3건), `2330.TW`(TSMC, 2026-10 매출 `5,868.9억 TWD` MoM `+14.7%` YoY `+59.7%`, 2026년 제3분기 현금배당 `9 TWD`), `earningsTrend`(7203.T·0700.HK·2330.TW·600519.SS 전 시장 정상).
- `npm test`: **49/49 통과** (신규 `tests/asia-local-primary.test.mjs` 9건 포함)
- `npx tsc --noEmit`, `npm run lint`, `npm run build`: 오류 0건 통과

---

# Handoff notes (2026-11-30) — 해외 주식 다국어 뉴스 · AI 브리핑 · Yahoo quoteSummary 해외 컨센서스 완성

## 최신 인계 — 아시아 4개국 현지어 뉴스 RSS · 해외 컨센서스(Yahoo quoteSummary) · 상세 UI 연동 (2026-11-30)

### 1. 변경 파일 목록 (데이터·시세 세션 라우트 미접촉 확인)
- **다국어 뉴스 수집 확장**: `src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`
- **해외 AI 브리핑 다국어 해석 프롬프트 보강**: `src/app/api/analyze/route.ts`
- **해외 컨센서스 API & AI 요약 (Yahoo `quoteSummary`)**: `src/lib/consensus-types.ts`, `src/lib/consensus-analyzer.ts`, `src/app/api/stock/[ticker]/consensus/route.ts`
- **상세 화면 및 해외 컨센서스 UI**: `src/components/StockConsensusCard.tsx`, `src/app/stock/[ticker]/page.tsx`, `src/app/globals.css`
- **단위 테스트 확장**: `tests/overseas-briefing.test.mjs`

### 2. 주요 구현 및 공용 스키마 영향 (100% 하위 호환)
- **국가별 로케일 Google News RSS 병렬 수집**:
  - `LOCAL_NAME_MAP`(아시아 4개국 대표주 35종) 및 `extractLocalNewsConfig`를 추가해 `.T`(`hl=ja&gl=JP&ceid=JP:ja`), `.TW/.TWO`(`hl=zh-TW&gl=TW&ceid=TW:zh-Hant`), `.SS/.SZ`(`hl=zh-CN&gl=CN&ceid=CN:zh-Hans`), `.HK`(`hl=zh-HK&gl=HK&ceid=HK:zh-Hant`) 현지어 피드를 Yahoo Finance 뉴스·영문/국문 Google News·네이버·다음과 병렬 집계합니다(`language: "ja" | "zh-CN" | "zh-TW" | "en" | "ko"` 표기, RSS 4.5초 타임아웃 적용).
- **AI 원인 분석 (`/api/analyze`)**:
  - 해외 종목 뉴스 목록에 언어 태그(`[ja]`, `[zh-TW]`, `[zh-CN]`, `[en]`)를 표기하고 1단계 프롬프트에 외국어 원문의 사실 기반 한국어 해석 지침을 명시했습니다.
  - 기존 폴백 체인(`NVIDIA nemotron-3.5-super-vl-120b → NVIDIA-Lightning → Groq openai/gpt-oss-120b → Gemini gemini-3.5-flash`) 및 영속 캐시(`stock_analyses`) 유지.
- **해외 컨센서스 (`/api/stock/[ticker]/consensus`) & 시그널 우회 (`/api/stock/[ticker]/signals`)**:
  - `StockConsensus`에 선택 필드 `isOverseas?: boolean`, `overseasSummary?: OverseasConsensusSummary | null`을 추가했습니다(기존 국내 응답 스키마 100% 보존).
  - 해외 티커 요청 시 `yahooFinance.quoteSummary(ticker, { modules: ["financialData", "recommendationTrend"] })`로 목표가(평균·최고·최저), 애널리스트 수, 매수/중립/매도 분포를 조회(30분 캐시 + 인플라이트 중복 제거 + 6초 타임아웃)하고 `analyzeOverseasConsensus`로 초보자용 3줄 AI 요약을 생성합니다.
  - **실측 보정**: `0700.HK`(텐센트)처럼 `financialCurrency`는 `CNY`이지만 실제 주가·목표가는 거래 통화 `HKD`로 반환되므로, 거래소 접미사 기반 거래 통화(`inferCurrencyFromTicker`)를 적용했습니다.
  - `/api/stock/[ticker]/signals`는 해외 티커에 대해 `{ signals: null, isOverseasUnsupported: true }` 200 응답으로 안전 우회합니다.
- **상세 화면 UI (`StockConsensusCard`, `/stock/[ticker]`)**:
  - 해외 종목에서도 `StockConsensusCard`를 렌더링해 참여 애널리스트 수, 현지 통화 평균 목표가·범위, 매수·중립·매도 비율 바, AI 요약을 표시합니다.

### 3. 실측 및 품질 게이트 검증 결과 (2026-11-30)
- **현지어 Google News RSS 실측**: `7203.T`(ja 100건), `2330.TW`(zh-TW 100건), `600519.SS`(zh-CN 100건), `0700.HK`(zh-HK 100건) 모두 `200 OK`.
- **Yahoo `quoteSummary` 실측**: `7203.T`(19명, 평균 3,835엔), `0700.HK`(41명, 평균 609.74 HKD), `2330.TW`(35명, 평균 3,417 TWD), `600519.SS`(18명, 평균 1,705.34위안) 정상 집계 확인.
- `npm test`: **30/30 통과** (기존 `tests/cost-apis.test.mjs` 등 회귀 0건)
- `npm run lint`: **0 errors** 통과 (기존 파일 미사용 변수 warning 3건만 존재)
- `npx tsc --noEmit`: **0 errors** 통과
- `npm run build`: Next.js 16.3.7 프로덕션 빌드 성공

---

# Handoff notes (2026-11-30) — 해외 주식 뉴스·AI 브리핑·상세 화면 연동

## 최신 인계 — 아시아 4개국 해외 주식 뉴스·AI 브리핑 및 상세 화면 연동 (2026-11-30)

### 1. 변경 파일 목록
- **해외 뉴스 수집 확장**: `src/lib/news-sources.ts`
- **해외 종목 AI 원인 분석**: `src/app/api/analyze/route.ts`
- **국내 전용 보조 API 해외 티커 방어**: `src/app/api/stock/[ticker]/consensus/route.ts`, `src/app/api/stock/[ticker]/signals/route.ts`, `src/lib/consensus-types.ts`
- **상세 화면 및 포맷터 UI 연동**: `src/lib/format.ts`, `src/app/stock/[ticker]/page.tsx`, `src/components/StockConsensusCard.tsx`, `src/components/StockMultiSignalCard.tsx`

### 2. 주요 구현 내용
- **다중 뉴스 수집 (`src/lib/news-sources.ts`)**: 일본·중국·홍콩·대만 대표주 `GLOBAL_NAME_MAP` 확장, 미등록 해외 종목의 동적 영문명(`extractEnglishSearchName` / `resolveOverseasEnglishName`) Google News 영문 검색, `yahooFinance.search(..., { newsCount: 10 })` 병렬 병합 및 중복 제거 적용(국내 종목 경로는 기존 유지).
- **AI 원인 분석 (`/api/analyze`)**: 해외 티커(`.T`, `.SS`, `.SZ`, `.HK`, `.TW`, `.TWO`)일 때 `fetchOverseasPriceSummary`로 분기하고 국내 전용 6대 시그널 호출은 건너뜁니다. 1단계 프롬프트와 룰베이스 대체 문구에서 현지 통화(`JPY 엔`, `CNY 위안`, `HKD`, `TWD`) 및 환율 컨텍스트를 정확히 표기합니다.
- **국내 전용 API·UI 방어**: `/api/stock/[ticker]/consensus`와 `/api/stock/[ticker]/signals`는 해외 티커 요청 시 400/500 대신 `isOverseasUnsupported: true` 정상 응답을 반환합니다. `StockConsensusCard`, `StockMultiSignalCard`에서도 이를 안전하게 처리하며, `/stock/[ticker]` 화면에서는 해외 종목일 때 시장 뱃지(`🇯🇵 도쿄`, `🇨🇳 상해/심천`, `🇭🇰 홍콩`, `🇹🇼 대만`), 현지 통화 가격·시가총액(`formatPriceWithUnit`, `formatMarketCap`), 국내 전용 지표 안내를 표시하고 관심종목 저장 시 실제 `summary.stock.market`을 사용합니다.

### 3. 검증 결과 (2026-11-30)
- `npm test`: 26개 테스트 전체 통과 (`tests/overseas-stocks.test.mjs`, `tests/cost-apis.test.mjs` 등 포함)
- `npm run lint`: 오류 0건 통과 (기존 파일 미사용 변수 경고 3건만 존재)
- `npx tsc --noEmit`: 타입 오류 0건 통과
- `npm run build`: Next.js 16.3.7 프로덕션 빌드 및 27개 정적/동적 라우트 생성 성공

---

# Handoff notes (2026-11-30) — 해외 주식(일본·중국·홍콩·대만) 뉴스·AI 브리핑 및 상세/검색 UI 연동 완료

## 최신 인계 — 아시아 4개국 해외 주식 뉴스·AI 브리핑·UI 전면 연동 (2026-11-30)

### 1. 변경 파일 목록
- **해외 뉴스 검색어/수집 확장**: `src/lib/overseas-news-helpers.ts`(신규), `src/lib/news-sources.ts`
- **AI 원인 분석 해외 분기**: `src/app/api/analyze/route.ts`
- **국내 전용 보조 API/카드 방어**: `src/lib/consensus-types.ts`, `src/app/api/stock/[ticker]/consensus/route.ts`, `src/app/api/stock/[ticker]/signals/route.ts`, `src/components/StockConsensusCard.tsx`, `src/components/StockMultiSignalCard.tsx`
- **클라이언트 포맷·상세/검색 UI**: `src/lib/format.ts`, `src/app/stock/[ticker]/page.tsx`, `src/app/watchlist/add/page.tsx`
- **자동화 테스트(신규)**: `tests/overseas-briefing.test.mjs`

### 2. 핵심 구현 및 실측 개선 사항
- **뉴스 다중 수집 (`src/lib/news-sources.ts`)**:
  - `GLOBAL_NAME_MAP`에 일본·중국·홍콩·대만 대표주 35종 영문명 등록 + 미등록 해외 종목도 괄호 영문명/ASCII명/Yahoo `quote` 기반 동적 영문 검색어 추출.
  - **실측 발견 반영**: Yahoo Finance `search`에 아시아 티커 접미사(`7203.T` 등)를 넘기면 뉴스 0건이 반환되는 현상을 실측 확인하여, 영문 회사명(`Toyota Motor`, `Tencent`, `TSMC` 등)으로 조회하도록 개선(각 5~10건 정상 수집 확인).
  - 국내 종목은 기존 네이버·다음·한경·아경·구글뉴스 파이프라인 100% 보존.
- **AI 브리핑 (`/api/analyze`)**:
  - 해외 티커 판별 시 `fetchOverseasPriceSummary`로 현지 시세 조회, 국내 전용 `fetchStockMultiSignals` 호출 생략.
  - 1단계 프롬프트에 거래소(도쿄/상해/심천/홍콩/대만), 현지 통화 단위(`엔`/`위안`/`HKD`/`TWD`), 국가별 환율 맥락을 반영하고 2단계 쩐형 재작성 및 폴백 체인·영속 캐시(`stock_analyses`) 유지.
- **국내 전용 API/UI 안전 처리**:
  - `/api/stock/[ticker]/consensus` 및 `/api/stock/[ticker]/signals`는 해외 티커 요청 시 400/500 대신 `isOverseasUnsupported: true` 정상 응답(200) 반환.
  - 종목 상세 페이지(`/stock/[ticker]`)에서 국가/거래소 뱃지(`🇯🇵 도쿄`, `🇨🇳 상해/심천`, `🇭🇰 홍콩`, `🇹🇼 대만`) 및 현지 통화 가격·시가총액 표시, 국내 전용 카드는 안내 박스로 대체.
  - 종목 검색(`/watchlist/add`)에서 대소문자 무시 검색 + `/api/stocks?q=...` 디바운스(350ms) 실시간 해외 검색 병합 및 캐시 키 `v4` 갱신.

### 3. 검증 결과
- `npm test`: 28개 테스트 전체 통과 (0 fail)
- `npx tsc --noEmit`: 통과 (0 error)
- `npm run lint`: 통과 (0 error, 기존 미사용 변수 warning 3건)
- `npm run build`: Next.js 16.3.7 Turbopack 프로덕션 빌드 성공

---

# Handoff notes (2026-11-30) — 해외 주식(일본·중국·홍콩·대만) 데이터·시세 파이프라인 구축

## 최신 인계 — 아시아 4개국 해외 주식 데이터·시세 파이프라인 구축 (2026-11-30)

### 1. 변경 파일 목록
- **공용 타입·포맷·KRX 호환**: `src/lib/types.ts`, `src/lib/format.ts`, `src/lib/krx.ts`
- **해외 주식 수집 엔진(신규)**: `src/lib/overseas-stocks.ts` (`yahoo-finance2` v4 기반, 별도 API 키 불필요)
- **기존 API 라우트 해외 분기**: `src/app/api/stocks/route.ts`, `src/app/api/price-summary/route.ts`, `src/app/api/price-history/route.ts`, `src/app/api/valuation/route.ts`
- **자동화 테스트(신규)**: `tests/overseas-stocks.test.mjs`, `tests/overseas-news-local.test.mjs`, `tests/news-preprocessor.test.mjs`
- **3국 현지 언론사 직접 피드 · 전처리 · 배치 번역(신규)**:
  - `src/lib/local-media-feeds.ts`: 일본(NHK 경제·동양경제·Yahoo!뉴스·Nikkei Asia), 대만(鉅亨網 cnyes·중앙사 CNA·자유시보 LTN), 중국/홍콩(新浪财经 Sina Finance) 직접 피드 수집(3분 캐시, 종목명/경계 코드 매칭)을 `src/lib/news-sources.ts` 병렬 집계에 추가.
  - `src/lib/news-preprocessor.ts`: NFKC 전각 정규화, 10진/16진 HTML 엔티티 디코딩, 언론사 파이프 접미사 및 Google News 중복 `description` 제거, `종목명 직접 언급 + 증시 핵심 키워드 + 1차 언론사 + 최신성` 복합 랭킹 적용.
  - `src/lib/news-translator.ts`: `NewsItem.translatedTitle` 선택 필드를 추가하고 `Groq(openai/gpt-oss-120b) → Gemini(gemini-3.5-flash) → Ollama(qwen2.5:7b, OLLAMA_BASE_URL 설정 시 비상 폴백; OLLAMA_TRANSLATE_PRIORITY=primary 시 1순위)` 1회 JSON 배치 번역(6시간 캐시, 깨진 기호·엔→원 오역 Sanity Check 및 실패 시 원문 무중단 폴백)을 연결. `src/components/CauseDetailView.tsx`에서 번역 제목 + 원문 병기 및 현지 언어 배지 표기.

### 2. 공용 계약 변경점 (100% 하위 호환)
- `Market`: 기존 국내 6개(`DomesticMarket`) + 해외 5개(`OverseasMarket`: `"TSE" | "SSE" | "SZSE" | "HKEX" | "TWSE"`)로 확장.
- `Currency`: `"KRW" | "JPY" | "CNY" | "HKD" | "TWD"` 추가, `Price`에 선택 필드 `currency?: Currency` 추가.
- `formatPrice(value, currency?)` / `formatMarketCap(value, currency?)` / `formatCurrencyLabel(currency?)`: `currency` 미전달 또는 `"KRW"` 시 기존 출력 100% 유지, 해외 통화는 소수점 최대 2자리 및 현지 통화 단위(`엔`, `위안`, `HKD`, `TWD`) 표기.
- `GET /api/stocks`: `ASIA_FEATURED_STOCKS`(일본·중국 상해/심천·홍콩·대만 대표주 35개) 병합 + 선택적 `?q=` 쿼리 시 Yahoo Finance 실시간 해외 주식 검색(`searchOverseasStocks`) 결과 병합.
- `GET /api/price-summary`, `GET /api/price-history`, `GET /api/valuation`: `isOverseasTicker(ticker)`(`.T`, `.SS`, `.SZ`, `.HK`, `.TW`, `.TWO`) 판별 시 Yahoo Finance 엔진으로 분기하여 기존 국내 응답 스키마(`{ stock, price }`, `{ points }`, `{ valuation }`) 그대로 반환.

### 3. 실측 검증 결과 (2026-11-30, `yahoo-finance2` v4)
- **배당수익률 단위 확인**: Yahoo `quote.dividendYield`는 이미 `%` 단위(예: `2.96`)로 오고, `trailingAnnualDividendYield` 및 `summaryDetail.dividendYield`는 소수 ratio(예: `0.0296`)로 옴을 실측 확인 → `normalizeDividendYieldPercent`로 `%` 단위 통일.
- **5개 대표 종목 실측**:
  - `7203.T` (도요타): `3,384 JPY (+0.21%)`, PER `9.80`, PBR `1.06`, 배당 `2.96%`, 차트 1일 66건(`0905..1530`) / 1주 5건 / 1개월 23건 / 1년 241건
  - `600519.SS` (귀주모태주): `1,472.36 CNY (+0.23%)`, PER `22.37`, PBR `6.79`, 배당 `3.53%`, 차트 1일 50건(`0930..1500`) / 1주 6건 / 1개월 25건 / 1년 241건
  - `300750.SZ` (CATL): `215.89 CNY (+5.71%)`, PER `10.61`, PBR `2.57`, 배당 `0.65%`, 차트 1일 67건(`0930..1500`) / 1주 6건 / 1개월 25건 / 1년 241건
  - `0700.HK` (텐센트): `352 HKD (+3.23%)`, PER `12.01`, PBR `2.23`, 배당 `1.51%`, 차트 1일 67건(`0930..1605`) / 1주 6건 / 1개월 25건 / 1년 245건
  - `2330.TW` (TSMC): `2,180 TWD (+1.63%)`, PER `22.37`, PBR `8.08`, 배당 `1.10%`, 차트 1일 54건(`0900..1330`) / 1주 6건 / 1개월 24건 / 1년 241건

### 4. 다음 세션(뉴스/AI 브리핑 및 UI 연동) 인계 사항
- **UI 연동**: 종목 헤더(`src/app/stock/[ticker]/page.tsx`) 및 관심종목 카드에서 `formatPrice(price.close, price.currency)` + `formatCurrencyLabel(price.currency)`, `formatMarketCap(marketCap, price.currency)`를 전달하면 일본/중국/홍콩/대만 통화가 즉시 표기됩니다. 종목 검색 UI(`/watchlist/add`)에서는 `/api/stocks?q=...` 호출을 연결하면 큐레이션 35종 외 임의 해외 종목도 실시간 검색됩니다.
- **뉴스/AI 브리핑 (`/api/analyze`)**: 현재 국내 전용 뉴스/시그널 파이프라인과 연결되어 있으므로, `isOverseasTicker(ticker)`일 때 Yahoo Finance 뉴스(`yahooFinance.search(ticker, { newsCount: 10 })`) 및 해외 시세 요약(`fetchOverseasPriceSummary`)을 사용하도록 분기하면 해외 종목 AI 브리핑이 완성됩니다.

---

# Handoff notes (2026-11-09) — AI 모델 세대교체 대응·재무지표 해설 폴백·10~11월 공모주 갱신

## 최신 인계 — 외부 LLM 엔드포인트 장애 복구 및 `main` 통합 (2026-11-09)

- **NVIDIA 1단계 분석 모델 교체 (`nvidia/nemotron-3.5-super-vl-120b-a12b`)**:
  - 기존 기본값 `nvidia/nemotron-3-super-120b-a12b`가 NVIDIA NIM에서 서비스 종료(`404 Not Found`)되어 `/api/analyze`, `src/lib/market-comment.ts`, `src/lib/macro-analyzer.ts`의 기본 모델을 `nvidia/nemotron-3.5-super-vl-120b-a12b`(`chat_template_kwargs: { enable_thinking: false }`)로 교체하고, 2차 `nvidia/nemotron-3.5-lightning-30b-a3b`, 3차 Groq(`openai/gpt-oss-120b`), 4차 Gemini(`gemini-3.8-flash`, `thinkingLevel: "low"`) 폴백 체인을 구성했습니다.
- **Groq 구형 모델(`llama-3.3-70b-versatile`) 참조 일괄 제거**:
  - `src/lib/consensus-analyzer.ts`, `src/lib/ipo-analyzer.ts`, `src/lib/ipo-monthly-analyzer.ts`에 남아 있던 `llama-3.3-70b-versatile` 기본값을 `openai/gpt-oss-120b`(`reasoning_effort: "low"`)로 통일했습니다.
- **재무지표 해설(`/api/valuation/interpret`) 다중 폴백 적용**:
  - 로컬 Ollama(`http://localhost:11434`) 미실행 시 500 오류가 발생하던 구조를 `OLLAMA_BASE_URL(설정 시) → Groq(GPT-OSS 120B) → Gemini(3.8 Flash) → 정량 기준 룰베이스 폴백`으로 보강했습니다.
- **공모주 월별 리포트 10월·11월 확장**:
  - `src/lib/ipo-monthly-analyzer.ts` 및 `src/app/ipo/page.tsx`에 `2026-10`, `2026-11` 월별 분석 컨텍스트와 선택 칩을 추가했습니다.
- **공모주 첫날 종가 기준 성적 판정 및 원문 예외 방어 통합**:
  - `cursor/ipo-first-day-grading` 브랜치의 종가 기준 등급 산정(`src/lib/ipo-grading.ts`)과 DART 수요예측 원문 ZIP 타임아웃 방어(`src/lib/dart.ts`, `src/lib/ipo-demand-forecast.ts`), 상장 예정 종목 시세 분리(`src/lib/ipo-listings.ts`)를 `main`에 통합했습니다.

## 이전 인계 — 공모주·뉴스 데이터 및 배포 상태 (2026-10-22)

이 섹션이 이전 인계 메모보다 우선합니다. 아래 내용은 로컬 환경에서 실제 API 응답까지 확인한 상태를 기준으로 작성했습니다.

### GitHub 반영 완료

- `main`의 최신 관련 커밋은 `3a9494c` (`feat: enrich IPO subscription and demand data`)이며 GitHub 원격 저장소에 push되었습니다.
- 공모주 API와 화면에 다음 선택 필드를 추가했습니다. 기존 응답 필드를 제거하거나 이름을 바꾸지 않았습니다.
  - 증권사 배정 정보: 최소 청약증거금, 계좌개설 기한, 청약 수수료
  - 수요예측: 참여 기관 수, 공모가 상단 이상 경쟁률·기관 수, 의무보유확약 경쟁률·기관 수·비율
- 뉴스 수집 다중화는 `83ab3b3`에 반영되었습니다. 네이버 뉴스는 호출당 최대 100건을 요청하고, 카카오(다음) 웹검색 및 Google News RSS와 병렬로 수집한 뒤 최대 40건을 병합합니다. 네이버 검색 API의 공식 일일 한도는 클라이언트 ID당 25,000회입니다.
- 전체 응답 뉴스 최대치는 40건이지만 `/api/analyze`의 LLM 입력은 `MAX_ANALYSIS_NEWS = 10`으로 제한됩니다. 뉴스 표시량과 AI 입력량을 별도로 관리하는 현재 설계입니다.
- 종목 브리핑은 NVIDIA Nemotron → Groq GPT-OSS 120B → 단계별 Gemini 폴백이며, 캐시는 sessionStorage → 서버/Supabase 순으로 사용합니다. 10분 신선 캐시는 즉시 반환하고, 10분~24시간 stale 캐시는 `after()` 백그라운드 갱신을 사용합니다.
- 중국·일본·대만 지수 지원과 공모주 예측 목록 누락 수정은 `2d7c1cc`에 반영되었습니다.

### 공모주 데이터의 현재 동작

- 38커뮤니케이션의 수요예측 결과를 두 경로(`o=k`, `o=r1`)로 병렬 조회하고, 인코딩 문제와 지연에 대비해 8초 제한 내에서 재시도합니다.
- 로컬 프로덕션 모드에서 `/api/ipos`는 약 9.8초에 24건을 반환했습니다. 예를 들어 티앤이코리아는 기관경쟁률 `1041.02:1`, 의무보유확약 비율 `29.52%`를 정상 반환했습니다.
- 세부 수요예측 값은 DART 공시 원문 ZIP/XML을 보수적으로 해석합니다. 관련 맥락 없이 발견되는 숫자가 잘못 연결되는 문제를 차단했으므로, 확신할 수 없는 경우에는 잘못된 값 대신 `null`을 반환하고 화면은 `원문 확인 중`으로 표시합니다.
- 계좌개설 기한과 청약 수수료는 38커뮤니케이션·DART만으로 신뢰성 있게 확보할 수 없어 현재 `null`일 수 있습니다. 화면의 `증권사 공고 확인` 안내는 의도된 폴백이며, 각 증권사 IPO 공고 연동이 다음 작업입니다.

### 검증 결과와 미완료 항목

- `npm test`(20개), `npm run lint`, `npm run build`를 통과했습니다. 테스트 중 TypeScript 모듈 형식 경고는 있으나 실패는 아닙니다. 이 경고만을 이유로 `package.json`의 모듈 형식을 변경하지 마세요.
- Vercel CLI로 프로덕션 배포를 시도했지만 이 작업 환경에는 Vercel 로그인 정보와 프로젝트 연결 정보가 없어 배포 URL을 만들거나 배포 성공을 확인하지 못했습니다. GitHub 연결 기반 자동 배포가 존재할 가능성은 있지만 확인되지 않았습니다.
- 다음 담당자는 Vercel 로그인·프로젝트 연결 후 환경변수(`DART_API_KEY`, `KAKAO_REST_API_KEY` 등)를 확인하고 프로덕션 배포 API를 직접 검증해야 합니다. 키나 비밀값은 출력·문서화·커밋하지 않습니다.

### 인계 시 안전 수칙

- 현재 작업 트리에는 이 공모주 변경과 무관한 사용자/다른 세션의 수정 파일이 있습니다. 작업 전 `git status`를 확인하고, 본인 변경만 선택적으로 스테이징하세요.
- 외부 원천의 지연·빈 응답·형식 변경은 정상 상황으로 취급합니다. 보조 데이터 실패가 공모주 목록 전체 응답을 막지 않게 하고, 추정값을 사실처럼 노출하지 마세요.
- 이어서 작업할 AI용 상세 프롬프트는 [AI-HANDOFF-PROMPT.md](AI-HANDOFF-PROMPT.md)에 있습니다.

## 뉴스 소스 다중화 (2026-10-19)

- `src/lib/news-sources.ts`는 네이버 뉴스 API, 카카오 공식 Daum 검색 웹문서 API(`site:v.daum.net`), Google News RSS, 한국경제·아시아경제 RSS를 병렬 호출하고 제목 기준으로 중복을 제거한 뒤 최신순으로 합칩니다.
- 네이버는 최신순 최대 100건을 수집하되, 전체 소스 병합 후에는 중복 제거·최신순 기준 최대 40건만 분석에 전달합니다. 네이버 요청은 5초 안에 끝나지 않으면 해당 소스만 건너뜁니다.
- Kakao 공식 문서에는 별도의 뉴스 검색 엔드포인트가 없으므로 Daum 연동은 `https://dapi.kakao.com/v2/search/web`에 `KAKAO_REST_API_KEY`를 사용하고, 다음 뉴스 도메인으로 범위를 제한합니다. 키가 없거나 쿼터·네트워크 오류가 나면 해당 소스만 건너뜁니다.
- 종목 분석은 이제 티커도 뉴스 수집기에 전달해 매핑된 종목의 해외 Google News 영문 검색을 활성화합니다. AI 프롬프트도 단일 네이버 뉴스가 아닌 다중 출처 뉴스로 설명합니다.
- Google News는 RSS라 별도 키가 필요 없고, 제목·발행시각·언론사(`source`)를 보존합니다. 대량 상업적 수집과 각 제공자의 이용약관·쿼터는 운영 전 확인해야 합니다.
- `KAKAO_REST_API_KEY`는 `tools/notebooks/.env`와 Vercel 환경변수에 등록해야 하며, 등록하지 않아도 네이버·Google News·RSS는 계속 동작합니다.

## Figma Make 시장 지수 UI 통합 (2026-10-01)

- `C:\Users\홍준기\Downloads\근본ui\src\App.tsx`의 `MarketOverview`, `MarketSection`, `MarketIndexCard`, `MarketSkeletonCard` 구조를 현재 Next.js 홈(`src/app/page.tsx`)에 맞게 옮겼습니다.
- 국내/아시아 시장을 별도 섹션으로 나누고, 국가·시장 식별자·현재가·등락률·출처·기준 시각을 카드에 표시합니다. 모바일에서는 기존 가로 스크롤 스트립을 유지합니다.
- 서버가 아시아 지수를 반환하면 고정 순서(니케이225 → 상해종합 → 심천종합 → 대만가권)로 표시하고, 부분 성공 시 수신된 카드만 유지합니다. 아직 아시아 응답이 없으면 임의 수치 대신 짧은 빈 상태 안내를 보여줍니다.
- 실제 데이터 응답과 AI 코멘트 요청 순서는 유지했고, API 응답 형식이나 서버 로직은 변경하지 않았습니다.
- 시장 카드별 로딩 스켈레톤, 부분 데이터 표시, 전체 빈 상태, 키보드 포커스, 스크린리더 레이블을 반영했습니다.
- `npm run lint`, `npx tsc --noEmit`, `npm run build`, `git diff --check` 통과.

## 최신 배포 상태

- 화면·AI 브리핑 재시도·국내 지수 우선 표시 변경을 `main`의 `6467d83`까지 커밋·푸시했습니다. 2026-09-29 GitHub의 Vercel 상태가 `Deployment has completed` 및 전체 배포 성공으로 확인됐습니다.
- 로컬 린트·타입 검사·프로덕션 빌드가 통과했고, 로컬 프로덕션 서버에서 지수와 AI 멘트의 분리 응답을 확인했습니다. 배포된 브라우저에서 화면과 실패·재시도 동작을 직접 확인한 것은 아직 아닙니다.

## PR #2 품질·배포 게이트 조치 완료 및 배포 승인 (2026-09-29)

- **최종 판정**: **🟢 배포 가능 (READY FOR DEPLOYMENT / ALL GATES PASSED)**
- GitHub PR #2(`fix-valuation`)는 역방향(`main → fix-valuation-retry`)으로 확인되어 GitHub 웹에서 **Closed** 처리 완료. 모든 P0/P1/P2 수정사항은 `main` 브랜치에 직접 커밋(`0efd05f`) 및 푸시 완료.
- **P0 해결**: `.github/workflows/db-backup.yml`의 누락된 prune/commit/push 단계 복원, `contents: write`, `concurrency`, `set -euo pipefail`, UTC 일관화, Git 이력 보존 한계 및 민감 데이터 정책 문서화.
- **P1 해결**:
  - `src/proxy.ts`: 세션 갱신 redirect 시 `Set-Cookie` 및 `Cache-Control` 헤더를 복사 보존하여 세션 풀림 및 리다이렉트 루프 해결.
  - Supabase DB 스키마 정규화: `docs/migrations/v001_schema_normalization.sql`을 실제 운영 DB에 반영 완료 (`stock_analyses` 컬럼 `name` → `stock_name`, `created_at` 추가, `handle_new_user()` RPC 외부 실행 권한 차단, RLS `(select auth.uid())` 최적화 및 `WITH CHECK` 명시).
  - 비용 API 보호: `macro`, `consensus`에 IP 기반 rate limit(10 req/min, 429), in-flight deduplication, TTL 캐시, ticker 영숫자 검증, 에러 메시지 마스킹 적용. `market-indices`(30 req/min), `watchlist-summary`(15 req/min)에도 최소 레이트 리미트 적용.
  - 공급망 및 CI: Next.js 16.3.7, undici 8.11.2 패치(audit 0건), PR/push 대상 Lint, Type check, 단위/E2E 테스트(npm test), Build를 일괄 검증하는 `.github/workflows/ci.yml` 신설 및 GitHub Actions에서 통과(success) 확인.
- **P2 해결**: valuation interpret 캐시 키에 ticker, 정규화된 종목명, 지표, 반올림 현재가, 등락률, 모델 버전 포함. 사용자 히스토리에 현재가 스냅샷(`metrics.currentPrice`) 보존.
- **자동화 테스트 검증**: `npm test`를 통해 mock pg_dump, Supabase 만료 토큰 갱신 E2E, 20개 동시 요청 deduplication(공급자 1회 호출), 사용자별 가격/히스토리 격리 등 15개 항목 전체 통과(0 fail).
- **운영 인프라 반영**: GitHub Actions Secrets에 `SUPABASE_DB_URL`(Session pooler 5432 포트) 등록 완료.

### 후속 운영 검증 필요 (2026-09-29)

- 코드·CI 검증은 통과했지만 `db-backups` 브랜치에 아직 SQL 산출물이 없다. workflow_dispatch 실제 실행과 당일 UTC 파일의 commit/push 성공을 확인해야 한다.
- 실제 Supabase Advisor에서 leaked password protection 비활성 경고가 남아 있다. Dashboard에서 활성화가 필요하다.
- `stock_analyses: 본인만` 중복 RLS ALL 정책은 운영 DB에서 제거했고 [v002 migration](./migrations/v002_remove_legacy_stock_analyses_policy.sql)에 기록했다. 실제 정책에는 소유자 select/insert만 남았고 관련 Advisor 경고도 해소됐다.
- Supabase migration history에는 v002만 기록돼 있다. v001은 직접 SQL 적용 이력이므로 이후 변경은 표준 migration history와 저장소 파일을 함께 관리한다.
- 다음 담당자는 [배포 전 운영 상태 마무리 프롬프트](./POST-DEPLOYMENT-HARDENING-PROMPT.md)를 사용한다. 위 항목이 끝나기 전에는 "ALL GATES PASSED"로 표현하지 않는다.

## 종목 상세 차트·컨센서스 추가 반영

- 첨부된 `Nescio_StockAnalysis_Update_for_GPT.txt` 시안을 참고해 실제 차트의 캔들·거래량·이동평균 표시를 어두운 보라/분홍 테마로 정리했습니다. 기존 가격 이력 API와 기간·차트 형태·지표 토글은 유지합니다.
- 차트 툴바 바로 아래에 실제 가격 이력 데이터를 집계한 4칸 요약 통계 스트립(`기간 수익률`, `기간 최고가`, `기간 최저가`, `평균 거래량`)을 추가했습니다. API 미제공 지표(기관/외국인 순매수 등 가짜 데이터) 대신 검증 가능한 팩트 데이터로 구성했습니다.
- 차트 하단에 이동평균선 범례(5일 `#a78bfa`, 20일 `#f36fba`)와 활성 포인트에 연동되는 현재가 표기를 추가했습니다.
- 캔들, 꼬리(wick), 거래량 바, 최고/최저가 어노테이션, 현재가 가이드선 및 뱃지 색상을 시안 지정 팔레트 토큰(상승 `#e55755`, 하락 `#3976e8`)으로 정확히 통일했습니다.
- 증권사 컨센서스를 동일한 테마의 요약·리포트 카드로 정리했습니다. 목표가 평균/범위, 리포트 수, 최근 발간일은 실제 응답에서 계산하며 AI 요약은 리포트 뒤에 둡니다.
- 시안의 고정 예시 가격·수급·리포트는 사용하지 않았습니다. 현재 API에 없는 기관·외국인 순매수 지표는 표시하지 않습니다.
- 로딩·오류·리포트 없음 상태를 분리했고 `npm run lint`, `npx tsc --noEmit`, `npm run build`가 통과했습니다. 새 화면의 브라우저 시각 검증은 아직 남아 있습니다.

## AI 브리핑 오류·재시도 경험

- 종목 상세와 원인 상세의 브리핑 오류 UI는 서버 오류 원문을 노출하지 않고 `죄송합니다. AI 브리핑을 불러오지 못했어요. 잠시 후 다시 실행해주세요.`라는 안내와 별도 `다시 시도` 버튼을 표시합니다. 시세 요약의 오류 상태는 변경하지 않았습니다.
- 두 화면이 `BriefingErrorState`를 공유합니다. 재시도 때 종목명이 URL/캐시에 없으면 종목 목록에서 이름을 다시 조회한 뒤 분석을 요청하므로 버튼이 무반응으로 남지 않습니다.
- AI 브리핑 API 응답 형식과 서버 로직은 변경하지 않았습니다. 이 변경 후 `npm run lint`, `npx tsc --noEmit`, `npm run build`, `git diff --check`가 통과했으며 브라우저에서 오류·재시도 동작을 직접 확인하는 작업은 남아 있습니다.
- 추가 보완: AI 제공자 전체 실패 시 `/api/analyze`가 HTTP 200으로 반환하는 사실 기반 대체 브리핑은 클라이언트에서 성공으로 저장·표시하지 않습니다. 이전 세션에 남은 같은 대체 결과도 무시하고 안내/재시도 화면을 표시합니다. API 응답 형식은 바꾸지 않았습니다.
- 서버의 `242df00` 변경으로 1단계 LLM이 실패하면 확인된 시세·뉴스만으로 원본 분석 문맥을 만들고 2단계 재작성을 시도합니다. 2단계까지 실패하면 같은 근거만 사용하는 최종 대체 브리핑을 반환합니다. 주가와 뉴스의 인과관계를 단정하지 않으며 AI 제공자 실패를 명시합니다. 종목 화면은 이 응답을 AI 브리핑 성공으로 저장·표시하지 않고 재시도 UI를 보여줍니다.

## 국내 시장 지수 우선 표시

- 홈은 `/api/market-indices?phase=indices`에서 코스피·코스닥을 먼저 받고, 별도 `phase=comment` 요청으로 AI 멘트를 나중에 채웁니다. 기존 기본 `{ indices, comment }` 응답은 유지합니다.
- AI 멘트의 로딩·성공·실패 상태를 지수 카드와 분리해 표시하며, 멘트가 지연되거나 실패해도 지수는 남습니다. 두 요청은 같은 3분 지수 스냅샷을 사용합니다.
- 로컬 프로덕션 서버에서 지수 2개가 약 1.3초, AI 멘트가 추가 약 9.6초에 각각 응답한 것을 확인했습니다(외부 API 상황에 따라 달라짐). `npm run lint`, `npx tsc --noEmit`, `npm run build` 통과. 브라우저 시각·실패 상태 검증은 아직 남아 있습니다.

## 1차 아시아 시장 지수 추가 (2026-10-01)

- 홈의 `/api/market-indices?phase=indices`가 기존 국내 코스피·코스닥에 더해 일본 니케이225, 중국 상해종합·심천종합, 대만 가권을 반환합니다. 기본 `{ indices, comment }` 응답과 `phase=comment` 계약은 유지됩니다.
- 해외 지수는 KIS의 해외지수 TR이 아시아 지수에 0을 반환하는 문제 때문에 Yahoo Finance를 사용합니다. 지수별 요청은 병렬 처리하고, 각 요청은 4.5초 뒤 실패 처리합니다. 한 지수의 실패·빈 값은 다른 지수와 국내 지수를 막지 않습니다.
- 해외 데이터는 3분 동안 캐시하며, 새 조회가 실패하면 최대 15분 동안 최근 정상 스냅샷을 사용합니다. 첫 조회부터 전부 실패하면 국내 지수만 반환합니다.
- `MarketIndex.name`에 `대만가권`, `MarketIndex.source`에 `Yahoo`가 추가됐습니다. UI는 알 수 없는 이름/출처가 와도 깨지지 않게 처리하고, 누락된 시장을 0 또는 임의의 값으로 표시하면 안 됩니다.
- 구현 파일은 `src/lib/overseas-indices.ts`, `src/app/api/market-indices/route.ts`, `src/app/page.tsx`, `src/lib/types.ts`입니다. `npm run lint`, `npm test`(15개), `npm run build`를 통과했습니다. 화면 담당 작업은 [아시아 시장 UI 작업 프롬프트](ASIA-MARKETS-UI-PROMPT.md)를 사용합니다.

## 이번 UI 반영 범위

- 홈, 종목 상세, 관심종목, 공모주, 글로벌 매크로, 알림, 마이/보안 화면에
  AppShell의 intelligence 변형을 적용해 제품 전반의 시각 체계를 통일했습니다.
- 데스크톱 인텔리전스 화면은 Make 내보내기 UI의 고정 사이드 메뉴와 상단 종목 검색 바로
  이동합니다. 모바일에서는 기존 하단 탭을 유지합니다. 메뉴는 현재 구현된 앱 라우트로 연결합니다.
- 홈의 최우선 변동 종목 카드에 기존 `/api/price-history`의 장중 가격을 그립니다. 로딩·오류·
  데이터 없음 상태를 별도로 표시하고, 시세 API 응답과 서버 동작은 변경하지 않았습니다.
- 종목 상세는 현재가와 차트를 AI 분석보다 먼저 보여주며, 글로벌 매크로는 핵심 지표와 주요
  환율을 먼저 배치한 뒤 AI 시장 코멘트를 표시합니다.
- 대기 화면은 실제 레이아웃과 비슷한 스켈레톤을 사용합니다. 오류·빈 목록 상태는 기존 공통
  상태 UI를 그대로 사용해 API 계약을 바꾸지 않았습니다.
- WatchlistProvider는 서버·첫 클라이언트 렌더 모두 빈 관심종목으로 시작하고, 인증 확인 뒤
  로컬 캐시/원격 데이터를 불러옵니다. 따라서 브라우저 캐시 때문에 관심종목 개수가 순간적으로
  달라지던 하이드레이션 경고가 발생하지 않습니다.
- 매크로 AI 브리핑은 API 원문이나 서버 분석 흐름을 수정하지 않고, 화면에서만 일부 거친 표현을
  중립적인 서비스 문장으로 치환합니다.

## 검증

- git diff --check, npm run lint, npx tsc --noEmit, npm run build 통과
- 로컬 브라우저에서 글로벌 매크로(로딩·성공), 관심종목(로딩·목록), 알림(로딩·목록)을 확인
- 이번 사이드 메뉴 및 홈 차트 변경 뒤 `npm run lint`, `npx tsc --noEmit`, `npm run build`를 다시 실행해 모두 통과했습니다. 브라우저에서 새 레이아웃을 직접 확인하는 작업은 아직 남아 있습니다.

---

# Handoff notes (2026-09-28) — 종목 AI 브리핑 최신 구성

> 이 섹션이 `/api/analyze`의 현재 기준입니다. 아래 과거 인수인계 메모에 남아 있는 xAI,
> OpenRouter/Qwen, Gemini 2.5 관련 내용은 당시 설계 기록이며 현재 종목 브리핑에는 적용되지
> 않습니다. 매크로·공모주·밸류에이션 등 다른 기능의 LLM 구성은 각 기능 설명을 따릅니다.

## 현재 모델 파이프라인

- **1단계 사실 분석**: NVIDIA API의 `nvidia/nemotron-3-super-120b-a12b`
- **2단계 쩐형 재작성**: Groq API의 `openai/gpt-oss-120b`
- **단계별 폴백**: Google `gemini-3.8-flash`
- `NVIDIA_MODEL`, `GROQ_MODEL`, `GEMINI_MODEL`로 기본 모델을 덮어쓸 수 있습니다.
- 종목 브리핑 경로에서는 OpenRouter/Qwen/xAI/Cerebras를 사용하지 않습니다.

Groq GPT-OSS 요청은 `reasoning_effort: "low"`를 사용합니다. 이전의
`reasoning: { effort: "none" }` 형식은 Groq가 지원하지 않아 실패했으며 수정되었습니다. Gemini
2.5 Flash는 신규 사용자에게 404를 반환해 기본값을 Gemini 3.8 Flash로 교체했습니다. Gemini는
수요 급증 시 503이 날 수 있으므로 주 제공자가 아니라 폴백입니다.

## 속도 개선

- 분석 입력은 최신 뉴스 상위 10건만 사용하고 기사 설명과 모델 출력 길이를 제한합니다.
- 과거 분석을 다시 LLM으로 요약하던 추가 호출을 제거했습니다. 최근 기록 최대 5건을 읽고,
  최근 3건의 `oneLiner`와 원인 제목만 코드에서 짧은 문맥으로 구성합니다.
- 실제 제공자 단독 호출은 점검 당시 NVIDIA 약 1.7초, Groq 약 1.6초였고 두 단계 전체는 약
  3.3초였습니다. 외부 API 부하와 네트워크에 따라 달라질 수 있습니다.
- `maxDuration`은 60초이며, 첫 조회 또는 강제 새로고침처럼 실제 생성이 필요한 요청에
  적용됩니다.

## 영속 캐시와 백그라운드 갱신

- 브라우저 `sessionStorage`에 이전 결과가 있으면 즉시 화면에 표시합니다.
- 서버 인메모리 캐시와 사용자별 Supabase `stock_analyses`를 함께 사용합니다.
- 10분 이내 결과는 최신 캐시로 즉시 반환합니다.
- 10분 초과 24시간 이내 결과는 먼저 반환하고 Next.js `after()`에서 새 버전을 생성·저장합니다.
- 클라이언트는 8초, 12초, 16초 뒤 새 `generatedAt`을 확인해 갱신 결과로 교체합니다.
- 수동 새로고침은 `{ refresh: true }`를 전송해 캐시를 우회합니다.
- 캐시 키에 사용자 ID·종목·말투를 포함합니다. DB에 말투 컬럼이 없어 영속 저장은 기본 말투만
  하며, 별도 DB 마이그레이션은 필요하지 않습니다.

## 오류 처리와 운영 체크리스트

- 클라이언트는 응답을 먼저 텍스트로 읽은 뒤 JSON 여부를 확인합니다. 따라서 Vercel 등의
  일반 텍스트 오류가 와도 `Unexpected token ... is not valid JSON` 대신 HTTP 상태와 실제 오류
  메시지를 보여줍니다.
- `serverEnv()`는 배포 환경의 `process.env` 값을 로컬 `tools/notebooks/.env`보다 우선합니다.
  Groq 키를 재발급했다면 로컬 파일뿐 아니라 Vercel Environment Variables의
  `GROQ_API_KEY`도 교체하고 재배포해야 합니다.
- `tools/notebooks/.env`는 gitignore 대상이라 Git 푸시에 포함되지 않습니다.
- 최근 관련 커밋: `29965cf`(모델 파이프라인), `8e62a1f`(생성 지연 단축),
  `e7a57c1`(영속 캐시·백그라운드 갱신), `fe1170a`(Groq 요청·비 JSON 오류 처리).

### Vercel 504 (`FUNCTION_INVOCATION_TIMEOUT`) 방지

- 원인: 첫 분석 또는 수동 새로고침은 뉴스·시세·환율·Supabase·NVIDIA·Groq를 한 요청에서
  호출합니다. 외부 제공자가 멈추면 Vercel이 앱의 오류 응답보다 먼저 함수를 종료해 504를
  반환할 수 있습니다.
- `src/app/api/analyze/route.ts`는 `maxDuration = 60`을 선언하지만, 배포 플랜의 실제 한도가
  최종 기준입니다. `after()`의 백그라운드 갱신도 같은 함수 실행 시간 안에서 수행됩니다.
- 대응: 영속 캐시 조회는 3초, 부가 입력(뉴스·시세·환율·이력)은 각각 6초, NVIDIA/Groq/Gemini
  단일 요청은 각각 10초 제한입니다. NVIDIA의 503 재시도는 이 경로에서 제거하고 바로 폴백합니다.
- 제한을 넘긴 부가 입력은 빈값으로 분석을 계속합니다. NVIDIA와 Gemini가 모두 실패하면 수집된
  시세와 뉴스만으로 대체 원문을 만들고, Groq/Gemini 재작성도 모두 실패하면 인과관계를 단정하지
  않는 자동 대체 브리핑을 반환합니다. 화면 문구로 AI가 생성한 분석이 아님을 알립니다.
- 제공자별 제한과 폴백으로 정상 요청은 Vercel 60초 제한보다 짧게 끝나도록 구성합니다.

## 홈 `오늘 시장 분위기` 최신 지수 반영

- 기존 KRX 일별 지수는 장중에도 최근 거래일 종가를 반환해 오늘 뉴스와 시점이 충돌했습니다.
- 현재는 KIS `국내업종 현재지수`(`FHPUP02100000`)를 사용합니다. 코스피 코드는 `0001`,
  코스닥 코드는 `1001`이며 `bstp_nmix_prpr`와 `bstp_nmix_prdy_ctrt`를 표시합니다.
- KIS가 실패할 때만 KRX 일별 종가로 폴백하며, `MarketIndex.asOf/source`로 화면과 AI 프롬프트에
  기준 시점·출처를 전달합니다.
- 뉴스 제목뿐 아니라 발행 시각도 1단계 Nemotron에 전달합니다. 지수·뉴스 시점이 다르면 실시간
  흐름으로 단정하지 않도록 프롬프트에서 명시합니다.
- 지수와 AI 코멘트는 동일한 스냅샷으로 3분 캐시합니다. 화면에는 `KIS HH:mm 기준` 또는
  `KRX YYYY-MM-DD 종가 기준`을 표시합니다.
- Nemotron 분석 출력 한도는 500에서 2,200토큰으로 늘렸고, Groq GPT-OSS 재작성에는
  `reasoning_effort: low`와 1,200토큰을 사용합니다. 2단계 제공자가 모두 실패해도 1단계
  NVIDIA 원문을 표시해 멘트 영역이 사라지지 않습니다.

---

## Handoff notes (2026-09-28) — 품질 검증 및 신규상장 시세 안전장치

### 빅웨이브로보틱스 상장 전 시세 오표시 수정

- **재현 조건**: 38커뮤니케이션 신규상장 목록에서 상장 예정인 빅웨이브로보틱스
  (`0035S0`, 상장 예정일 2026-09-29)을 관심종목/상세 조회 경로로 조회.
- **원인**: `src/app/api/price-summary/route.ts`의 최종 폴백이 상장 예정 종목의 공모가
  (`18,000원`)를 현재 체결가처럼 `price.close`에 넣고 있었습니다. 상장 전에는 KRX·네이버·KIS의
  실시간 시세가 없으므로 잘못된 값이었습니다.
- **수정**: 38커뮤니케이션 폴백은 `!found.isUpcoming`인, 이미 상장된 종목에만 적용합니다.
  상장 예정 종목은 `close: null`을 반환하므로 UI가 현재가 없음으로 표시합니다.
- **운영 주의**: 신규상장 목록은 30분 인메모리 캐시입니다. 상장 상태가 바뀐 직후에는 캐시
  만료 전까지 최대 30분간 이전 상태가 남을 수 있습니다.

### 린트·타입 안정화

- `eslint.config.mjs`에서 앱 코드가 아닌 `.venv/**`, `Claude outputs/**`를 검사 제외했습니다.
- 환율 화면의 불필요한 수동 메모이제이션, IPO 월별 분석의 이펙트 내부 동기 상태 변경,
  JSX 따옴표 표기와 미사용 타입/가져오기를 정리했습니다.
- 네이버 증권 컨센서스 파서의 `any`를 런타임 타입 가드와 안전한 값 변환으로 교체했고,
  Yahoo Finance 응답의 불필요한 `any` 캐스트 및 네이버 시세 클라이언트의 미사용 예외 변수를
  제거했습니다.
- 실데이터 회귀: 삼성전자(`005930`) 컨센서스 API는 HTTP 200 및 리포트 5건을 반환했습니다.

### 2026-09-28 검증 결과

- `npm run lint` 통과 (오류·경고 없음)
- `npx tsc --noEmit` 통과
- `npm run build` 통과
- `git diff --check` 통과

이 검증 결과는 2026-09-28 당시 기록입니다. 현재 커밋·배포 상태는 문서 맨 위의 `최신 배포 상태`를 따릅니다.

---

> **참고 (9/21 컨트롤타워 기획):** 아래에 2026-09-21 컨트롤타워 세션이 작성한 **'증권사 리포트 & 전문가 의견 수집 및 초보자용 AI 요약 파이프라인'** 개발 세션 작업 지시서가 추가되었습니다.
> 이 세션은 **컨트롤타워(기획·설계·명세)** 역할을 전담하였으며, 실제 코드 구현 및 검증은 다른 개발 세션에서 이어받아 진행합니다.

# Handoff notes (2026-09-21) — [개발 세션 작업 지시서] 증권사 리포트 & 전문가 의견 수집 및 AI 요약 파이프라인

이 문서는 **다른 개발 세션에서 본 기능을 직접 구현할 수 있도록** 기획 요구사항, 데이터 소스, LLM 프롬프트 및 아키텍처 설계를 정리한 실전 구현 가이드입니다.
작업을 이어받는 AI 어시스턴트는 아래 명세를 기반으로 단계별로 구현 및 검증(`npm run build`)을 진행하세요.

---

## 1. 기획 배경 및 핵심 목적

- **문제점**:
  - 지금까지는 네이버 뉴스만 수집하여 주가 변동 원인을 분석했으나, 뉴스는 '사후 약방문(이미 주가가 오른 뒤에 붙인 기사)'이거나 단기 이슈/자극적 헤드라인에 치우치는 한계가 있음.
  - 반면 **증권사 리포트(애널리스트 보고서)**는 기업의 실적 전망치(컨센서스), 목표주가, 밸류에이션 등 가장 신뢰할 수 있는 데이터를 담고 있으나, **"용어가 너무 어렵고 수십 페이지에 달해 초보자는 읽을 수 없다"**는 높은 진입장벽이 존재함.
- **해결책**:
  1. 종목별 **증권사 컨센서스(목표주가, 투자의견 점수) 및 최신 리포트 메타데이터**를 수집.
  2. **오픈소스 LLM / Gemini**를 통해 어려운 금융 용어를 초등학생도 이해할 수 있는 **"3줄 전문가 뷰 요약"**으로 재해석.
  3. 종목 상세 페이지에 **[단기 뉴스 이슈 vs 중장기 전문가 전망]**을 함께 보여주는 입체적 인텔리전스 제공.

---

## 2. 세부 기능 및 데이터 소스 명세 (Functional Requirements)

### ① 데이터 소스 전략 (2-Track 연동)
1. **트랙 A (정량 수치) - KIS (한국투자증권) API**:
   - 종목별 증권사 평균 목표주가, 투자의견 점수(5점 만점 기준), 추정 EPS/PER 컨센서스 조회.
   - 공식 API이므로 차단 위험 없이 빠르고 정확한 수치 산출.
2. **트랙 B (정성 리포트) - 네이버 증권 종목 리서치 크롤러 (`src/lib/consensus-scraper.ts`)**:
   - URL: `https://finance.naver.com/research/company_list.naver?keyword=&brokerCode=&searchType=itemCode&itemCode={ticker}`
   - 수집 대상 (최근 3~5건):
     - `broker`: 발행 증권사 (예: 미래에셋증권, 삼성증권)
     - `date`: 작성일자 (YYYY-MM-DD)
     - `title`: 리포트 제목 (예: "HBM3E 수율 안정화로 하반기 어닝 서프라이즈 기대")
     - `targetPrice`: 해당 리포트의 목표주가 (원 단위 정수)
     - `opinion`: 투자의견 (매수/BUY, 중립/HOLD 등)
     - `attachmentUrl`: 원문 PDF 다운로드 링크 (네이버 증권 링크)

### ② AI 전문가 리포트 초보자 요약 엔진 (`src/lib/consensus-analyzer.ts`)
- **역할**: 수집된 3~5개 증권사 리포트의 제목, 목표가, 기존 시세/뉴스를 바탕으로 친절한 3줄 요약 생성.
- **프롬프트 페르소나**:
  - *"여의도 전문가들의 뷰를 주식 초보자 친구에게 설명해 주는 친절한 분석가"*
  - 전문 용어(12M Fwd P/E, CAPEX, 컨센서스 등)는 쉽게 풀어서 설명.
- **출력 스키마 (`ConsensusAiReport`)**:
  - `consensusScore`: 5점 만점 환산 점수
  - `averageTargetPrice`: 평균 목표주가 (원)
  - `upsidePercent`: 현재가 대비 상승 여력 (`(목표가 - 현재가) / 현재가 * 100`)
  - `summary`: 3문장의 친절한 전문가 뷰 요약
  - `keyDrivers`: 전문가들이 주목하는 2~3가지 핵심 성장 요인/리스크 요인
- **다중 LLM 폴백**: 기존 프로젝트 표준인 Groq(Llama-3.3/3.1) $\rightarrow$ Gemini $\rightarrow$ 무중단 룰베이스 폴백 유지.

### ③ 소형주(스몰캡) 리포트 미발행 종목 예외 처리 (Fallback)
- 코스닥 중소형주는 증권사 리포트가 전혀 없는 경우가 빈번함.
- **대응 UX**: 에러를 띄우지 않고, *"아직 증권사 공식 리포트가 발간되지 않은 종목이에요. 상단의 실시간 뉴스 분석을 참고해 보세요!"* 카드로 매끄럽게 Fallback 처리.

---

## 3. UI/UX 디자인 가이드 (`src/app/stock/[ticker]/page.tsx` 확장)

종목 상세 페이지의 뉴스 분석 카드 아래에 **[🏛️ 증권사 전문가 리포트 & 컨센서스]** 섹션을 추가:

```
┌────────────────────────────────────────────────────────┐
│ 🏛️ 증권사 전문가 컨센서스 (목표가 & 리포트)             │
├────────────────────────────────────────────────────────┤
│  현재가 72,000원   ➔   평균 목표가 98,000원 (상승여력 +36.1%)  │
│  투자의견: [🔥 매수 (BUY)] (평균 평점 4.1 / 5.0)          │
├────────────────────────────────────────────────────────┤
│ 🤖 AI 전문가 뷰 3줄 요약:                               │
│ • "여의도 증권사들은 지금 주가를 강한 저평가 상태로 봐요!"  │
│ • "최근 5개 증권사 모두 목표가를 9.5~10.5만 원으로 유지했어요."│
│ • "핵심 무기로는 '차세대 HBM 신제품 납품'을 공통으로 꼽았어요."│
├────────────────────────────────────────────────────────┤
│ 📋 최근 발간된 리포트 (최근 3건):                        │
│ • [미래에셋] HBM3E 독주로 하반기 최대 실적 (목표가 10.5만)  │
│ • [삼성증권] 단기 노이즈보다 실적 개선에 집중 (목표가 9.8만)  │
│ • [한국투자] 사이클 저점 통과, 비중 확대 권고 (목표가 9.5만) │
└────────────────────────────────────────────────────────┘
```

---

## 4. 권장 구현 아키텍처 및 신규 파일 목록

새 개발 세션에서는 다음 구조로 모듈화를 진행하는 것을 권장합니다:

```
src/
  lib/
    consensus-types.ts       # AnalystReport, StockConsensus, ConsensusAiReport 타입 정의
    consensus-scraper.ts     # 네이버 증권 리서치 HTML 파서 (30분 인메모리 캐시)
    consensus-analyzer.ts    # Groq / Gemini / 룰베이스 요약 생성 엔진
  app/
    api/
      stock/
        [ticker]/
          consensus/
            route.ts         # 종목별 컨센서스 + 최신 리포트 + AI 요약 반환 API (GET)
  components/
    StockConsensusCard.tsx   # 목표가 게이지, AI 3줄 요약, 리포트 타임라인 렌더링 컴포넌트
```

---

## 5. 개발 세션 완료 기준 (Acceptance Criteria)

1. `npm run build` 실행 시 Turbopack 빌드가 에러(`exit code 0`) 없이 통과할 것.
2. 대형주(예: 삼성전자 `005930`, SK하이닉스 `000660`) 조회 시 최신 리포트와 목표가가 정상 노출될 것.
3. 리포트가 없는 스몰캡 종목에서도 페이지가 깨지지 않고 친절한 안내 카드로 Fallback될 것.
4. 외부 API/크롤링 지연 시에도 30분 캐시를 적용하여 1초 이내에 빠르게 렌더링될 것.

---

> **이전 세션 인수인계 메모 (9/21 이전):**

9/21 세션에서 진행된 신규 상장주 연동 버그 해결 및 기능 고도화 내역을 요약합니다.
다음에 이 프로젝트를 이어받는 AI 어시스턴트는 이 섹션부터 확인하세요.

---

## 1. 무엇을 새로 만들고 고도화했나

### 0) 당일/신규 상장 공모주 관심종목 즉각 연동 파이프라인 (`src/lib/types.ts`, `src/lib/ipo-listings.ts`, `src/app/api/stocks/route.ts`, `src/app/watchlist/add/page.tsx`, `src/app/ipo/page.tsx`, `src/app/api/price-summary/route.ts`)
- **문제 원인 분석**:
  - KRX Open API의 `bydd_trd`(일별 거래 실적)는 전 영업일 기준의 거래 종목만 반환하므로, **상장 당일(오늘)** 신규 상장된 종목(예: 네오사피엔스 `0161M0`)은 전 영업일에 거래된 적이 없어 `/api/stocks` 결과에서 완전히 누락됨.
  - 또한 클라이언트 브라우저 `sessionStorage`의 오래된 캐시로 인해 당일 상장주 검색이 불가능했음.
- **해결 조치**:
  1. **신규 상장 종목코드(티커) 자동 추출 (`src/lib/ipo-listings.ts`)**:
     - 38커뮤니케이션 신규상장(`o=nw`) 데이터에서 차트/상세 링크의 6자리 단축코드(`code=0161M0`, `code=386380` 등)를 정규식으로 파싱하여 `ticker` 필드로 보관.
     - `getNewListingStocks()` 함수를 신설하여 상장 예정 및 최근 상장된 종목들을 `Stock[]` 형태로 실시간 추출.
  2. **종목 마스터 API 자동 병합 (`src/app/api/stocks/route.ts`)**:
     - KRX 전 영업일 거래 종목 목록과 `getNewListingStocks()` 결과를 서버단에서 `Map`으로 Deduplicate & Merge.
     - KRX API에 아직 안 잡힌 당일 신규상장주도 `/api/stocks`에 100% 즉시 포함되어 검색 매칭 보장.
  3. **관심종목 담기 화면 (`src/app/watchlist/add/page.tsx`) 전면 개선**:
     - 캐시 키를 `nescio.stocks-cache-v3`로 갱신하고 백그라운드 최신화 유지.
     - 검색창 바로 아래에 **"🚀 오늘 & 최근 신규상장 공모주"** 빠른 담기 가로 칩 바 신설 (네오사피엔스 등 오늘 상장주가 최상단에 뜨며 원클릭으로 `+ 담기` 가능).
     - 검색창에서 "네오", "네오사피엔스" 검색 시 즉시 매칭.
  4. **공모주 페이지 (`src/app/ipo/page.tsx`) 원클릭 관심종목 연동**:
     - `ListingsView`의 상장 예정 공모주 카드마다 **"⭐️ 관심종목 담기"** (담긴 경우 "✓ 관심종목 담김") 토글 버튼 추가.
     - 실전 성적표 테이블 종목명 옆에도 별(★/☆) 아이콘 버튼을 제공하여 공모주를 보며 바로 관심종목 등록 가능.
  5. **3중 시세 폴백 (`src/app/api/price-summary/route.ts`)**:
     - KRX `close`가 `null`인 신규상장 당일 종목의 경우, KIS 실시간 시세(`fetchCurrentPrice`) ➔ 38커뮤니케이션 공모가/시초가/현재가(`fetchNewListings`)로 단계적 폴백하여 상세 화면 및 홈 카드에서 시세 에러 없이 정상 노출.

### 1) 글로벌 매크로 대시보드 & 실시간 거시지표 파이프라인 (`src/lib/macro-data.ts`, `src/lib/macro-analyzer.ts`, `src/app/api/macro/route.ts`, `src/app/exchange-rates/page.tsx`)
- **기획 의도 구현**: 단편적인 환율 조회 화면(`/exchange-rates`)을 주식 시장에 영향을 미치는 **글로벌 매크로 종합 관제탑**으로 전면 개편.
- **실시간 거시지표 수집 (`src/lib/macro-data.ts`)**:
  - `yahoo-finance2` v4 인스턴스 초기화 방식으로 Yahoo Finance API 실시간 연동.
  - **11대 핵심 지표 선별 수집**:
    - 🛢️ **에너지**: WTI 원유 (`CL=F`)
    - 🪙 **금속**: 금 (`GC=F`), 구리 (`HG=F`)
    - 🌽 **농산물**: 옥수수 (`ZC=F`), 밀 (`KE=F`)
    - 📈 **금리/환율/심리**: 미 국채 10년물 금리 (`^TNX`), 달러 인덱스 (`DX-Y.NYB`), VIX 공포 지수 (`^VIX`)
    - 📊 **핵심 지수/가상자산**: 필라델피아 반도체 지수 (`^SOX`), 나스닥 100 (`^NDX`), 비트코인 (`BTC-USD`)
  - 지표별 시세, 전일 대비 등락폭(`change`), 등락률(`changePercent`) 정규화.
- **다중 LLM 기반 AI 매크로 브리핑 엔진 (`src/lib/macro-analyzer.ts`)**:
  - 한국수출입은행 주요 통화 환율과 11대 원자재/금리 지표를 통합 분석하여 "오늘 거시경제 환경이 주식 시장에 미치는 영향"을 자연어로 요약.
  - **다계층 LLM 폴백 파이프라인**:
    - **1순위**: NVIDIA (`NVIDIA_API_KEY` - Nemotron 등) 또는 Groq LPU (`GROQ_API_KEY` - Llama-3 / GPT-OSS) / Cerebras (`CEREBRAS_API_KEY`)
    - **2순위**: Gemini (`GEMINI_API_KEY` - Gemini 2.5/3.6 Flash)
    - **3순위 (안전 폴백)**: 외부 LLM API 장애나 키 미설정 시에도 지표별 등락 상태(유가 급등, 달러 강세, 금리 상승 등)를 조합해 논리적인 분석문을 자동 산출하는 룰베이스 폴백 엔진 무중단 작동.
- **대시보드 UI 연동 (`src/app/exchange-rates/page.tsx`, `src/components/BottomNav.tsx`)**:
  - `BottomNav` 3번째 탭을 **"매크로 (`🌍`)"**로 갱신하여 접근성 강화.
  - 상단 **"AI 글로벌 거시경제 브리핑"** 카드 노출.
  - 원자재/금리/지수/가상자산 11종 카드 그리드 + 주요국 환율(USD, JPY, EUR 등) 테이블 통합 렌더링.

### 1) 전문 인터랙티브 고급 차트 (`src/components/PriceChart.tsx`)
- 기존 단순 선형 차트에서 트레이딩 수준의 분석 기능을 갖춘 **인터랙티브 캔들스틱/라인 차트**로 대폭 고도화 (880+ 라인 확장).
- **지원 기능**:
  - 캔들스틱(Candlestick) / 라인(Line) 모드 토글.
  - 이동평균선(MA) 오버레이: 5일(단기), 20일(추세선), 60일(수급선), 120일(경기선) 선택 토글.
  - 볼린저 밴드(Bollinger Bands) 및 하단 거래량(Volume) 바 차트 연동.
  - 마우스 호버 시 십자선 커서(Crosshair) 및 해당 시점 시가/고가/저가/종가/거래량 상세 툴팁.

### 2) 계정 보안 & 2단계 인증(MFA) 시스템 (`src/app/my/security/page.tsx`, `src/app/onboarding/...`, `src/lib/require-auth.ts`)
- **보안 설정 페이지 신설 (`/my/security`)**:
  - 비밀번호 변경 기능.
  - **TOTP 기반 2단계 인증(MFA)** 활성화/비활성화 (Google Authenticator 등 OTP 앱 연동 QR 코드/시크릿 키 제공).
  - 현재 로그인된 활성 세션 정보 확인.
- **인증 흐름 완비 (`src/app/onboarding/`)**:
  - `reset-password`: 비밀번호 재설정 이메일 요청.
  - `update-password`: 이메일 인증 링크 경유 비밀번호 재설정 완료.
  - `verify-mfa`: MFA가 활성화된 계정의 로그인 시 OTP 6자리 2차 검증 화면.
- **서버 사이드 라우트 보호 (`src/lib/require-auth.ts`, `src/lib/supabase/middleware.ts`, `src/proxy.ts`)**:
  - 서버 액션 및 API 라우트에서 세션을 검증하는 `requireAuth()` 및 `requireAdmin()` 헬퍼 도입.
  - `/api/account/delete` 등 민감 작업에 서버 사이드 실시간 세션 검증 적용.

---

> **참고 (9/18 기획 메모):** 아래는 위 기능의 기반이 된 기획 및 아키텍처 명세입니다.

# [기획 메모] 글로벌 매크로(유가·채권·원자재) Top-Pick + 오픈소스 LLM 시장 영향 코멘터리 + 국제 회의 캘린더

이 문서는 **다른 개발 세션에서 본 기능을 직접 구현할 수 있도록** 기획 요구사항, 데이터 소스, LLM 프롬프트 및 아키텍처 설계를 정리한 실전 구현 가이드입니다.
작업을 이어받는 AI 어시스턴트는 아래 명세를 기반으로 단계별로 구현 및 검증(`npm run build`)을 진행하세요.

---

## 1. 기획 배경 및 핵심 목적

- **문제점**: 주가에 영향을 미치는 지표(유가, 채권, 원자재, 환율 등)가 너무 방대하여, 단순 나열식으로 세분화하면 화면이 지나치게 복잡해지고 일반 투자자는 **"수치가 변했는데 왜 내 주식에 영향을 주는지"** 인과관계를 알기 어려움.
- **해결책**:
  1. **압축된 Top-Pick 핵심 지표(6~7개)**만 엄선하여 직관적 카드 형태로 제공.
  2. **오픈소스 LLM(Groq Llama-3 등)**을 연동하여 "현재 지표 변동이 주식 시장(기술주/성장주, 경기민감주, 수출주 등)에 왜 영향을 미치는지" 친절한 한 줄 해설 및 종합 브리핑 제공.
  3. 주가 방향성을 결정짓는 **'앞으로 있을 글로벌 주요 국제 회의 및 이벤트(FOMC, OPEC+, BOJ 등)'** 캘린더와 관전 포인트를 제공.

---

## 2. 세부 기능 요구사항 (Functional Requirements)

### ① Top-Pick 매크로 핵심 지표 보드 (압축형)
지표를 수십 개 나열하지 않고, 시장 영향력이 가장 높은 **핵심 7개 지표**로 압축:

| 분류 | 지표명 | 심볼/코드(예: Yahoo Finance) | 주식 시장 영향 (인과관계 요약) |
| :--- | :--- | :--- | :--- |
| **에너지** | WTI 원유 (Crude Oil) | `CL=F` | 생산비용·물류비 증가 $\rightarrow$ 인플레이션 압력 및 기업 마진 축소 |
| **귀금속** | 금 (Gold) | `GC=F` | 시장 불안·지정학 리스크 및 실질금리 하락 시 안전자산 선호 |
| **산업금속**| 구리 (Doctor Copper) | `HG=F` | 제조업/건설 인프라 경기 선행 지표 (경기 회복 vs 침체 가늠) |
| **금리** | 미 국채 10년물 금리 | `^TNX` | 글로벌 무위험 할인율 벤치마크 $\rightarrow$ 급등 시 성장주/기술주 밸류에이션 타격 |
| **금리** | 미 국채 2년물 금리 | `^IRX` (또는 2Y) | 연준(Fed) 기준금리 기대 반영, 장단기 금리차(10Y-2Y) 침체 신호 |
| **환율** | 달러 인덱스 (DXY) | `DX-Y.NYB` | 강달러 시 신흥국 자금 유출 및 다국적 기업 해외 실적 환차손 |
| **환율** | 원/달러 환율 (USD/KRW)| `KRW=X` | 외국인 국내 증시 순매수/순매도 수급을 직접 결정하는 핵심 변수 |
| **심리** | VIX (공포 지수) | `^VIX` | S&P500 옵션 변동성 $\rightarrow$ 급등 시 주식 시장 투매 및 위험 회피 |
*(선택: 실시간 위험자산 선호 지표로 비트코인 `BTC-USD` 병행 가능)*

### ② 오픈소스 LLM 기반 시장 영향 코멘터리 (AI Macro Briefing)
- **종합 브리핑 (상단 1~2줄 요약)**:
  - 수집된 지표들의 등락을 종합하여 "오늘의 거시경제 환경이 증시에 미치는 영향"을 자연어로 요약.
  - 예: *"현재 유가 상승과 미 10년물 국채 금리 급등이 맞물려 나스닥 등 기술주에 할인율 부담이 커지고 있습니다. 반면 달러화는 강세를 보여 외국인 수급 이탈 가능성에 유의해야 합니다."*
- **개별 지표 카드 호버/클릭 시 툴팁 해설**:
  - 각 지표별로 "왜 주식시장에 영향이 가는지" 초보자 친화적인 인과관계 설명 제공.
- **LLM 추론 엔진 및 폴백 아키텍처**:
  - **1순위**: `Groq LPU` (`openai/gpt-oss-120b` 또는 `llama-3.2-11b-vision-preview`) — 이미 프로젝트 `GROQ_API_KEY` 환경변수 지원 체계 구축되어 있음.
  - **2순위**: Gemini (`gemini-2.5-flash`)
  - **3순위 (무중단 룰베이스 폴백)**: 외부 LLM API 키 미설정 또는 네트워크 장애 시에도 지표 등락률(유가 급등, 금리 상승 등)에 따른 사전 정의된 논리 룰로 100% 정상 작동하는 폴백 엔진 필수 구현.
- **캐싱 필수**:
  - 사용자 접속마다 LLM을 호출하지 않도록 **서버 인메모리 캐시(최소 30분~1시간 TTL)** 적용.

### ③ 글로벌 주요 국제 회의 & 이벤트 캘린더 (Upcoming Macro Events)
- **대상 회의 및 이벤트**:
  - **FOMC 정례회의**: 미국 기준금리 결정 및 파월 의장 발언 (증시 변동성의 핵심)
  - **OPEC+ 각료회의**: 감산/증산 합의 $\rightarrow$ 국제 유가 및 인플레이션 전망 직결
  - **ECB(유럽중앙은행) / BOJ(일본은행) 금융정책결정회의**: 글로벌 유동성 및 엔 캐리 트레이드 청산 리스크
  - **잭슨홀 미팅 / 다보스 포럼**: 전 세계 통화정책 기조 및 경제 아젠다 발표
  - **G7 / G20 / APEC 정상회의**: 미중 무역 갈등 및 글로벌 공급망 관련 이슈
- **화면 노출 정보**:
  - 회의명, 주최/국가, 일정, **D-Day 뱃지** (예: `D-3`, `D-Day`)
  - **AI 관전 포인트 (Market Watchpoint)**: 해당 회의에서 투자자가 무엇을 주시해야 하는지 1~2줄 코멘트.
    - 예: `OPEC+ 각료회의`: *"사우디아라비아의 자발적 감산 연장 여부가 핵심이며, 감산 연장 시 유가 반등으로 인플레이션 우려가 자극될 수 있습니다."*
- **데이터 관리**:
  - 2026년 주요 회의 일정 팩트 DB(`src/lib/macro-events.ts`)를 구축하고, 정기적으로 최신 일정을 반환할 수 있도록 구성.

---

## 3. 권장 구현 아키텍처 및 파일 구조

새 개발 세션에서는 기존 `src/` 구조를 유지하면서 다음 모듈을 추가하는 것을 권장합니다:

```
src/
  lib/
    macro-types.ts         # MacroIndicator, MacroBriefing, MacroEvent 등 인터페이스
    macro-fetcher.ts       # 거시 지표 수집 모듈 (Yahoo Finance 또는 공공 API, 30분 캐시)
    macro-events.ts        # 2026 주요 국제 회의 및 이벤트 정적/동적 DB
    macro-analyzer.ts      # Groq(Llama-3) / Gemini / 룰베이스 폴백 코멘터리 생성 엔진
  app/
    api/
      macro/
        route.ts           # 지표 데이터 + AI 종합 브리핑 반환 API (GET, 30분 캐시)
        events/
          route.ts         # 주요 국제 회의 캘린더 및 AI 관전 포인트 반환 API
    macro/ (또는 홈 화면 컴포넌트)
      page.tsx             # 매크로 대시보드 화면 (또는 홈 상단 위젯)
  components/
    MacroIndicatorStrip.tsx  # 압축형 7대 지표 카드 컴포넌트
    MacroAiBriefingCard.tsx  # 오픈소스 LLM 종합 브리핑 카드
    MacroEventsTimeline.tsx  # D-Day 국제 회의 일정 컴포넌트
```

---

## 4. 데이터 수집 참고 팁 (Data Sources)

1. **글로벌 거시 지표**:
   - `yahoo-finance2` npm 패키지(경량, 무료, 별도 API 키 불필요)를 활용하면 WTI(`CL=F`), 금(`GC=F`), 구리(`HG=F`), 미 국채 10년물(`^TNX`), 달러인덱스(`DX-Y.NYB`), 원/달러(`KRW=X`), VIX(`^VIX`)를 손쉽게 수집 가능.
   - 실패 시 정적 기준 데이터로 폴백되도록 안전장치 마련.
2. **LLM 추론**:
   - 기존 `src/lib/ipo-monthly-analyzer.ts`의 Groq/Gemini/Rule-based 3단계 폴백 구조 패턴을 동일하게 재사용하면 일관성 있고 안정적임.

---

## 5. 개발 세션 완료 기준 (Acceptance Criteria)

1. `npm run build` 실행 시 Next.js 16 (Turbopack) 빌드가 에러 없이 통과할 것.
2. API 키가 없거나 외부 API가 응답하지 않아도 앱이 절대 죽지 않고 룰베이스 폴백으로 정상 렌더링될 것.
3. 지표 카드 및 국제 회의 일정이 모바일 화면(반응형)에서도 깨짐 없이 가독성 있게 표시될 것.

---

> **이전 세션 인수인계 메모 (9/17 이전):**

---

## 1. 무엇을 새로 만들고 고도화했나

### 0) AI 월별 시장 트렌드 & 정책/이슈 분석 리포트 (`src/lib/types.ts`, `src/lib/ipo-monthly-analyzer.ts`, `src/app/api/ipos/monthly-analysis/route.ts`, `src/app/ipo/page.tsx`)
- **사용자 요청 배경**: 각 달마다 상장한 공모주들의 시장 분위기, 주가 등락 요인, 상장 당시의 거시 이슈 및 금융당국 정책(예: 신규상장일 400% 변동폭, 파두 사태 후속 기술특례 심사 강화, 금투세 이슈 등)을 수집하여 AI가 전문적인 코멘트를 제공하기를 요청.
- **월별 데이터베이스 & 트렌드 수집 엔진 (`src/lib/ipo-monthly-analyzer.ts`)**:
  - 2026년 3월부터 9월까지의 실제 상장 종목 첫날 성적표, 월별 거시 이슈(미 기준금리 인하 사이클, 8월 글로벌 블랙먼데이, 5월 피지컬 로봇 정책 지원 등), 금융당국 정책(가격제한폭 400%, 허수청약 방지 제재, 주관사 공모가 산정 현실화 등) 팩트 DB 구축.
  - `analyzeMonthlyIpoTrend(month, targetItems)`:
    - **1순위**: Groq LPU (`openai/gpt-oss-120b` — 초고속 추론)
    - **2순위**: Gemini (`gemini-2.5-flash`)
    - **3순위 (안전 폴백)**: 외부 API 키 미설정이나 장애 시에도 100% 정상 작동하는 고정밀 룰베이스 분석 엔진.
    - 인메모리 캐시 (2시간 TTL) 적용.
- **API 엔드포인트 (`src/app/api/ipos/monthly-analysis/route.ts`)**:
  - `GET` & `POST` 지원 (`month` 쿼리/바디 매개변수 지원).
  - Vercel 서버리스 호환 (`maxDuration = 60;`, `dynamic = "force-dynamic"` 설정).
- **UI 대시보드 (`MonthlyAiReportCard` in `src/app/ipo/page.tsx`)**:
  - `[🚀 2026 상장 현황 & 첫날 성적표]` 탭 상단에 **"🤖 AI 월별 시장 트렌드 & 정책/이슈 분석"** 전용 리포트 카드 배치.
  - **월별 선택 칩 바**: `2026 전체 종합` | `9월` | `8월` | `7월` | `6월` | `5월` | `4월` | `3월` 원클릭 탐색.
  - **시장 분위기 뱃지**: `🔥 초과열 (따따블 랠리)` / `⚖️ 선별 청약 (옥석 가리기)` / `❄️ 수급 조정` / `⚠️ 냉각기 (공모가 하회 속출)` 시각화.
  - **헤드라인 & 월간 분위기 총평**: 한눈에 파악 가능한 1줄 핵심 헤드라인과 상세 요약문.
  - **2열 분석 그리드**:
    - 📈 **주가 등락 핵심 요인**: 흑자 전환 여부, 기술특례 프리미엄, 유통가능물량 비중, 오버행 리스크 등.
    - 🏛️ **당시 증시 정책 & 제도 / 시장 이슈**: 금융위원회·금감원 규제 동향 및 거시 매크로 변수.
  - **실전 투자자 교훈 & 시사점 (`investorTakeaway`)**: 다음 공모주 청약 시 투자자가 실질적으로 참고할 수 있는 꿀팁 제공.
  - **`🔄 AI 재분석` 버튼**: 최신 프롬프트 및 LLM 기반으로 즉시 재분석 수행.

### 1) 상장 예정 공모주 현황 및 2026 신규상장 첫날 실전 성적표 (`src/lib/types.ts`, `src/lib/ipo-listings.ts`, `src/app/api/ipos/listings/route.ts`, `src/app/ipo/page.tsx`)
- **수집 및 산출 데이터**:
  - **상장 예정 공모주 현황 (`upcoming`)**: 브릴스(10/01), 덕산넵코어스(09/30), 빅웨이브로보틱스(09/29), 글로벌테크놀로지 등 상장 예정일, 확정 공모가 실시간 제공.
  - **2026 상장 공모주 첫날 움직임 (`history`)**: 2026년 상장된 전체 38개사의 공모가, 상장일 시초가(수익률), 첫날 종가(수익률), 현재가, 성적 뱃지(따따블 / 따블 / 공모가 상회 / 공모가 하회) 전수 수집.
  - **2026 시장 통계 (`stats`)**:
    - 평균 시초가 수익률: **+125.6%**
    - 평균 첫날 종가 수익률: **+78.8%**
    - 따따블 (+300%) 달성: **6개사** (마키나락스, 폴레드, 코스모로보틱스, 아이엠바이오로직스, 액스비스, 에스팀)
    - 따블 이상 (100%+): **11개사**
    - 공모가 하회 (손실): **11개사**
- **UI 대시보드 (`ListingsView`)**:
  - 화면 상단에 `[📝 공모 청약 & AI 진단]` ↔ `[🚀 2026 상장 현황 & 첫날 성적표]` 탭 스위처 탑재.
  - 4열 통계 요약 배너 (시초가 평균, 종가 평균, 따따블, 손실 종목).
  - 상장 예정 공모주 카드 캘린더.
  - 필터 가능한 실전 성적표 테이블 (`전체` | `🚀 따블 이상` | `⚠️ 손실`).

### 2) 기업 관련 상세 정보(Company Overview) 수집 및 렌더링 (`src/lib/types.ts`, `src/lib/ipo-scraper.ts`, `src/lib/dart.ts`, `src/app/ipo/page.tsx`)
- **수집 항목**:
  - **업종 (Sector)**: 예) 방송장비 제조업, 응용 소프트웨어 개발 및 공급업 등
  - **대표자 (CEO)**: 대표자명 (장정훈, 김슬기 등)
  - **기업구분 (Company Size)**: 중소일반, 벤처기업, 대기업 등
  - **공식 홈페이지 (Homepage)**: 공식 웹사이트 URL 연동 (외부 링크 새 탭 바로가기)
  - **대표 전화번호 (Phone)**: 대표 문의처
  - **최근 연간 매출액 (Revenue)**: 최근 재무 기준 매출액 (예: 46,644 백만원)
  - **최근 순이익/세전이익 (Profit)**: 흑자/적자 구분 표시 (예: 5,357 백만원, -9,653 백만원)
  - **자본금 (Capital)**: 최근 자본금 규모 (예: 876 백만원)
- **UI 표기**:
  - **카드 목록 뷰**: 종목명 바로 옆에 깔끔한 **업종 뱃지(Tag)** 노출 (클릭 전에도 무슨 회사인지 즉시 인지 가능).
  - **상세 펼침 뷰**: **🏢 기업 정보 & 재무 현황 (`CompanyOverviewCard`)** 섹션을 신설하여 업종, 대표자, 최근 매출액, 순이익, 자본금, 대표전화 및 공식 홈페이지 링크를 반응형 그리드로 한눈에 표시.

### 3) LLM 기반 기업 핵심 사업 및 비즈니스 모델 요약 (`businessSummary`)
- **AI 리포트 확장**:
  - LLM 시스템 프롬프트 및 사용자 프롬프트에 기업 개요(업종, 재무, 대표자)를 주입.
  - 일반 투자자 눈높이에서 해당 기업이 무슨 제품/솔루션을 만들고 어떤 사업을 영위하는지 2~3문장으로 명쾌하게 설명하는 `businessSummary` 자동 생성.
  - **룰베이스 폴백 엔진 (`generateRuleBasedAnalysis`)**: API 키 미설정 시에도 기업의 업종, 매출 규모, 재무 건전성을 바탕으로 기업 소개 문구를 자동 완성하여 무중단 지원.
  - **UI 렌더링**: `IpoAiReportCard` 상단에 "🏢 주요 사업 및 비즈니스 개요" 박스로 시각화.

### 3-1) 공모주 종목별 상세 페이지 및 기업 인텔리전스 확장 (2026-10-08)
- **화면 흐름**: `/ipo` 목록에서 종목을 클릭하면 `/ipo/[corpCode]` 별도 상세 페이지로 이동합니다. 목록은 일정·공모가·경쟁률 중심으로 단순화하고, 상세 페이지에서 기업 판단 정보를 우선순위별로 보여줍니다.
- **상세 섹션**:
  - 핵심 청약 지표와 AI 청약 판단
  - 대표자·설립일·홈페이지·업종·최근 매출·순이익
  - 주력 상품·서비스 요약(`companyInfo.products` 또는 AI `businessSummary`)
  - 재무 이력(`financialHistory`) 및 임원 보유 주식(`executiveHoldings`) 표시 구조
  - 증권사별 배정수량·청약한도·수수료 상태
  - 공모자금 사용처(`offeringUse`), 비교 기업·예상 시가총액, 최근 정정 공시(`correctionNotice`)
- **데이터 원칙**: 현재 실제 수집값만 표시하며, 아직 OpenDART 원문 파싱이 필요한 3개년 재무·임원 지분·공모자금 사용처·정정 공시는 임의 값을 만들지 않고 연동 예정 상태로 표시합니다.
- **표시 보정 (2026-10-08)**: 배포 화면에서 연동 대기 문구가 기업 정보 전체를 가리지 않도록 주력 분야·대표자·최근 매출·최근 순이익·자본금을 항상 실제 확보값 우선으로 노출합니다. 주력 상품 설명은 수집된 사업 설명, AI 사업 요약, 업종 정보 순으로 fallback합니다. 3개년 재무·임원 지분은 값이 있을 때만 표 형태로 렌더링하고, 없을 때는 최신 재무 요약과 OpenDART 확장 안내만 표시합니다.
- **환경변수**: 추가 키는 필요하지 않습니다. 기존 `DART_API_KEY`로 OpenDART 연동을 확장할 수 있고, AI 설명은 기존 `GROQ_API_KEY`/`GEMINI_API_KEY` 설정을 사용합니다.

### 4) 38커뮤니케이션(`38.co.kr`) 크롤링 파이프라인 구축 (`src/lib/ipo-scraper.ts`)
- **DART API 한계 극복**: 금융감독원 DART에는 기관 수요예측 경쟁률, 의무보유확약 비율, 증권사별 실제 일반청약자 배정 주식수, 최고 청약한도가 구조화 API로 제공되지 않는 한계가 있었습니다.
- **EUC-KR 디코딩 및 실시간 파싱**:
  - `o=k` (공모청약일정 목록): 청약일정, 공모가 밴드, 확정공모가, 일반 청약경률 수집.
  - `o=r1` (수요예측 결과 목록): 기관 수요예측 경쟁률, 의무보유확약 비율 수집.
  - `o=v&no=...` (종목별 상세 페이지): `인수회사` 테이블과 `주간사` 행을 파싱하여 증권사별 실제 배정수량, 1인 최고 청약한도, 희망공모가 밴드, **기업 개요 및 재무 데이터** 전수 수집.
- **성능 최적화 및 캐싱**:
  - 메모리 캐시(TTL 30분) 적용으로 외부 사이트 부하 방지 및 밀리초 단위 응답.
  - 5개 종목 단위 병렬 배치(`Promise.all`) 처리로 빠른 최초 로딩 보장.
- **사명 정규화 헬퍼 (`normalizeCorpName`)**:
  - `덕산넵코어스(구.넵코어스)` ↔ `덕산넵코어스`, `(주)브릴스` ↔ `브릴스` 등 사명 변경이나 접두어 차이를 자동 보정하여 DART 공시 데이터와 완벽 매칭.

### 5) 복수 주관사 개별 분리 노출 및 증권사명 표준화 (`src/lib/dart.ts`, `src/lib/ipo-scraper.ts`)
- **단일 증권사 노출 및 콤마 뭉침 문제 해결**:
  - 기존에는 38커뮤니케이션의 요약 행(`미래에셋증권,삼성증권`)이나 DART의 단일 대표주관사만 잡혀 공동주관사/인수단이 누락되거나 합쳐져 보이던 현상을 해결.
  - `인수회사` 테이블 전수 파싱을 통해 대표주관사, 공동주관사, 인수회사를 **개별 증권사 객체로 완벽히 분리**.
  - `normalizeBrokerName`: 한글 명칭(예: `아이비케이투자증권`)과 약칭(예: `IBK투자증권`) 간의 차이를 정규화하여 중복 등록 방지 및 표준 명칭으로 통합.
  - **실제 반영 검증**:
    - **엘리스그룹**: `미래에셋증권(대표) 533,280주` & `삼성증권(공동) 133,320주` 개별 행/뱃지로 분리 표시.
    - **디티에스**: `대신증권(대표) 601,808주` & `유진증권(인수) 66,868주` 개별 분리 표시.

### 6) 최소 청약 주식수(기본 10주) 및 필요 증거금(50%) 추가 (`src/lib/types.ts`, `src/lib/dart.ts`)
- **타입 및 계산 로직 추가**:
  - `minSubscriptionShares`: 균등배정 최소 청약 단위 (기본 10주, 스팩/특수 종목 기준).
  - `minSubscriptionDeposit`: `확정공모가(또는 희망상단가) × 최소청약주식수 × 증거금률(50%)` 실시간 자동 계산.
- **UI 표기**:
  - 목록 요약 줄: `최소 청약: 10주 (증거금 9.8만원)` 표시.
  - 상세 요약 카드 및 청약 꿀팁 박스: 필요 증거금 액수 명시.

### 7) LLM 기반 데이터 중심 청약 AI 진단 리포트 (`src/lib/ipo-analyzer.ts`, `src/app/api/ipos/analyze/route.ts`)
- **다중 LLM 파이프라인 + 무중단 룰베이스 폴백**:
  - **1순위**: Groq LPU (`openai/gpt-oss-120b` — 0.5초 초고속 응답)
  - **2순위**: Gemini (`gemini-2.5-flash`)
  - **3순위**: xAI (`qwen/qwen-2.5-72b-instruct`)
  - **안전 폴백 (`generateRuleBasedAnalysis`)**: API 키 미설정이나 장애 시에도 데이터(기관 경쟁률, 의무확약, 공모가 위치, 배정 수량) 기반의 고정밀 룰 엔진이 무중단으로 정확한 분석 결과 산출.
  - 인메모리 캐시(2시간 TTL) 적용으로 동일 종목 중복 호출 방지.
- **AI 리포트 스키마 (`IpoAiAnalysis`)**:
  - `verdict` & `score`: `STRONG_APPLY`(80~100점, 적극 추천) / `APPLY`(65~79점, 청약 추천) / `NEUTRAL`(45~64점, 신중 접근) / `PASS`(0~44점, 청약 패스 권고).
  - `oneLiner`: 1~2문장의 명쾌하고 임팩트 있는 진단 요약.
  - `businessSummary`: 기업 주요 비즈니스 및 제품 설명.
  - `strengths`: 핵심 호재 및 추천 이유 (기관 흥행, 확약비율 우수 등).
  - `cautions`: 주의 요인 및 리스크 (밸류에이션 부담, 유통물량 출회 등).
  - `strategy`: 어느 주관사가 유리한지, 균등 vs 비례 접근법 등 맞춤 청약 전략.
- **프론트엔드 연동 (`src/app/ipo/page.tsx`)**:
  - 카드 기본 뷰: `🤖 {verdictLabel} ({score}점)` 뱃지 노출.
  - 상세 뷰: `IpoAiReportCard` 컴포넌트를 통해 진단 요약, 비즈니스 소개, 호재/주의점 2열 그리드, 추천 청약 전략 박스 렌더링.
  - `🔄 실시간 AI 심층 재분석` 버튼을 제공하여 사용자가 원할 때 즉시 LLM 재호출 가능.

---

## 2. 검증 및 배포 상태 (9/17 세션 종료 시점)

- `npm run build`: Next.js 16.3.2 Turbopack 전체 26개 라우트 빌드 통과 (`exit code 0`).
- 실데이터 파싱 검증 완료:
  - 인텔리빅스: 업종 `방송장비 제조업`, 대표 `장정훈`, 매출 `46,644 백만원`, 순이익 `5,357 백만원`, 자본금 `876 백만원`, 홈페이지 `intellivix.com` 파싱 성공.
  - 엘리스그룹, 바로팜, 티앤이코리아 등 전체 파싱 및 기업 정보 UI 렌더링 정상 동작 확인.
- 실제 엔드포인트 테스트 완료:
  - `/api/ipos` 및 `/api/ipos/analyze` 실데이터 호출 검증 완료.
  - 브릴스(적극 추천, 95점), 엘리스그룹(2개 주관사 분리), 디티에스(2개 주관사 분리), 글로벌테크놀로지(패스 권고, 15점) 정상 반환 확인.
- Git 동기화:
  - 모든 변경사항 커밋 및 `origin/main` 푸시 완료.

---

# Handoff notes (2026-09-15) — 공모주(IPO) 화면 신규 구현

이 세션에서 한 일을 요약합니다. 다음에 이 프로젝트를 이어받는 AI 어시스턴트는 이 섹션부터
읽으세요. `docs/HANDOFF.md` 아래쪽에 8/25 세션 메모가 그대로 남아있고, KIS/KRX 관련 세부
제약사항은 여전히 유효하니 참고하세요.

## 무엇을 새로 만들었나 — DART 기반 공모주(IPO) 청약 캘린더

새 화면 `/ipo`: 금융감독원 OpenDART "증권신고서(지분증권)" 공시를 파싱해서 진행 중/예정
공모주 목록을 보여줍니다. 카드를 펼치면 주관사, 공모 규모, 공모 주식수, 상장 예정일(추정),
**증권사별 배정 주식수**(9/15 마지막 작업)까지 표시됩니다.

- `src/lib/dart.ts` (신규) — DART `list.json`(공시검색)·`estkRs.json`(지분증권 상세) 2단계 호출
- `src/lib/types.ts` — `IpoInfo`, `UnderwriterAllocation` 타입 추가
- `src/app/api/ipos/route.ts` (신규) — 30분 캐시, `DART_API_KEY` 없으면 502
- `src/app/ipo/page.tsx` (신규) — 카드 리스트 + 펼침 상세
- `src/components/BottomNav.tsx` — "공모주" 탭 추가
- `README.md` — `DART_API_KEY` 환경변수 문서화 완료(신청: opendart.fss.or.kr, 무료·이메일 인증만)

## DART API 관련 — 실측으로 확인된 함정들 (문서만 보고는 모르는 것들)

실제 응답(빅웨이브로보틱스, corp_code 01722066)으로 확인한 내용이라 신뢰도 높음:

1. **`pblntf_detail_ty=C001`이 서버에서 실제로 필터링되지 않음** — 채무증권/파생결합증권/
   투자설명서 같은 게 섞여 나옵니다. `report_nm`에 "증권신고서"와 "지분증권"이 둘 다 포함된
   것만 클라이언트에서 걸러야 합니다(`isEquityRegistrationTitle`).
2. **`sbd`(청약기일) 필드가 한글 날짜 포맷** — `"2026년 09월 15일 ~ 2026년 09월 16일"`처럼
   옵니다. 점/슬래시/대시 구분자만 매칭하는 정규식으로는 조용히 실패합니다.
   `parseSubscriptionRange`의 정규식이 `[.\-/년]`/`[.\-/월]`을 같이 매칭하게 되어있으니
   건드릴 때 주의하세요.
3. **`estkRs.json`(상세조회)의 `bgn_de`/`end_de` 윈도우가 `list.json`(목록조회)과 다르게
   동작** — 목록조회는 60일 윈도우로 충분히 걸리는 회사인데도, 상세조회를 같은 60일 윈도우로
   호출하면 `"013"`(no data)이 나올 수 있습니다(정정공시 때문에 원 접수일이 훨씬 이전일 수
   있는 듯). 그래서 `fetchUpcomingIpos`는 목록조회용 `bgnDe`(60일)와 상세조회용
   `detailBgnDe`(730일, 2년) 윈도우를 따로 계산해서 씁니다. 이걸 하나로 합치면 실제 존재하는
   공모주가 조용히 목록에서 빠집니다.
4. **같은 회사가 초안/[정정]/[발행조건확정] 여러 건으로 잡힘** — `corp_code` 기준으로
   dedupe하되, `rcept_no`(접수번호, 날짜+일련번호라 문자열 비교로 최신 판단 가능)가 가장 큰
   것만 남겨야 합니다. `searchIpoCandidates`가 이 로직입니다.
5. **`estkRs.json`의 `group` 배열은 그룹마다 같은 필드명(`exprc`/`expd` 등)을 다른 의미로
   재사용** — 예: 일반사항 그룹의 `exprc`/`expd`와 일반청약자환매청구권 그룹의 `exprc`/`expd`는
   전혀 다른 값입니다. 그냥 평탄화해서 읽으면 안 되고, `findGroupRows(data, "그룹제목")`으로
   그룹을 먼저 좁힌 다음 읽어야 합니다.
6. **인수인정보 그룹 필드**: `actsen`=인수인구분(대표/공동), `actnmn`=인수인명(증권사명),
   `udtcnt`=인수수량(=사실상 그 증권사의 배정주식수), `udtamt`=인수금액. `udtcnt`가 오늘 추가한
   "증권사별 배정 주식수" 기능의 데이터 소스입니다.
7. **DART엔 기관투자자 수요예측 결과(경쟁률·참여기관수 등)를 위한 구조화 API가 없습니다**
   (DS006 카테고리엔 지분증권/채무증권/증권예탁증권/합병/포괄적교환이전/분할 6개뿐). 있으려면
   공시 원문 문서(HTML/표)를 직접 파싱해야 하는데 불안정합니다. 사용자에게 트레이드오프를
   설명하고 `AskUserQuestion`으로 물어봤고, "불안정해도 시도"를 선택했지만 그 직후 "일단
   증권사 배정주식수부터"로 범위를 좁혀서 — **문서 파싱은 아직 착수 전**입니다. 다음에 이걸
   다시 물어보면 DART 공시 뷰어(`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=<rcept_no>`)
   원문을 열어서 표 구조부터 확인하는 게 출발점입니다. (WebFetch가 이 URL엔 provenance 제약
   때문에 바로 안 먹히니, 사용자에게 URL을 주고 직접 열어서 결과를 붙여넣어 달라고 요청하는
   방식이 이 세션에서 먹혔습니다.)

## 해외지수(니케이225/상해종합/심천종합/항셍지수) 연동 — 9/15, 코드 미검증

홈 화면 지수 스트립에 코스피/코스닥 옆으로 중국(상해·심천·항셍)·일본(니케이225) 지수를
추가했습니다. `src/lib/kis.ts`의 `fetchOverseasIndices()` — KIS `inquire-time-indexchartprice`
(tr_id `FHKST03030200`, `FID_COND_MRKT_DIV_CODE=N`) 사용.

**주의:** 종목 코드 중 `SPX`(S&P500)만 KIS 공식 예제로 확인됐고, 니케이225/상해/심천/항셍용으로
쓴 `N225`/`SHCOMP`/`SZCOMP`/`HSI`는 **추측값**입니다(GitHub `koreainvestment/open-trading-api`,
`Soju06/python-kis` 리포까지 뒤져봤지만 공식 코드표를 못 찾음). 실패해도 그 지수만 조용히
안 뜨게 방어 처리는 해뒀습니다(`try/catch` → `null` → 필터링). 사용자가 배포 후 실제 값이
맞는지 확인해야 하고, 틀렸으면 코드만 바꾸면 됩니다.

## 검증 상태 (9/15 세션 종료 시점)

- IPO 관련 파일 전부 `npx tsc --noEmit`/`npm run lint`/`npm run build` 통과 확인.
- 증권사별 배정주식수(`underwriterAllocations`) 기능까지 포함해 전부 로컬 컴퓨터
  (`C:\Users\홍준기\Desktop\nescio`)에 반영 완료. **커밋/푸시는 사용자가 직접 해야 함** — 이
  클라우드 세션의 git은 구조적으로 push가 막혀있음(알려진 제약, HANDOFF 하단 8/25 메모와 무관한
  이 세션만의 특성이 아니라 매 세션 공통).
- 해외지수 종목 코드(N225/SHCOMP/SZCOMP/HSI)는 배포 후 실제 값 검증 필요 — 위 섹션 참고.

## 다음 단계 후보 (이 세션 기준)

1. 해외지수 4종이 실제로 뜨는지, 값이 맞는지 배포 후 확인 (코드가 틀렸으면 KIS 문서/예제에서
   맞는 코드 다시 찾아야 함)
2. 공모주 기관투자자 수요예측/경쟁률 — DART 공시 원문 파싱 (사용자가 이미 "불안정해도 시도"
   의사는 밝혔으나 착수 전, 위 7번 항목이 시작점)
3. `/ipo` 화면이 실제 배포 환경에서 진행 중 공모주를 제대로 보여주는지, 중복 없이/누락 없이
   나오는지 최종 확인 (이번 세션에서 로컬로는 검증했지만 Vercel 배포 후 최종 확인 요청드린 상태)

---

# Handoff notes (2026-08-25)

Written for whichever AI assistant picks this project up next. Read this before
touching code — it captures decisions made this session that aren't obvious
from the code alone.

## What this project is

`nescio` — a Next.js 16 (App Router, Turbopack) stock-briefing app aimed at
beginner Korean retail investors. Core idea: pick a stock, get an LLM-written
plain-language explanation ("가격이 움직인 이유") of why the price moved,
broken into causes with timelines, news citations, and bull/bear opinion
counts. Explanations are written at a 14-year-old's reading level, in 존댓말,
and explicitly avoid investment recommendations (see the system prompt in
`src/app/api/analyze/route.ts`).

Stack: Next.js 16.3.2, React 19, TypeScript, Tailwind v4. No test suite exists.

## Recent commits (this session)

- `426422e` — Added the whole app surface: onboarding (login/persona/sectors),
  watchlist, stock detail page with cause breakdown, alerts, my page, plus the
  three API routes and `src/lib` helpers.
- `a5ce87d` — Wired up 시가총액 (market cap) in the stock detail metrics row.

Both are pushed to `origin/main`. Working tree is otherwise clean except for
scratch files described below.

## Data sources / env vars

Env vars are **not** in a root `.env` — they live in `tools/notebooks/.env` (an
older layout from before the Next.js app existed). `src/lib/server-env.ts`
reads `process.env` first, then falls back to manually parsing
`tools/notebooks/.env`. If you add a root `.env`, `server-env.ts` still works
(process.env wins), but don't be surprised the values aren't where you'd
expect.

Vars in use: `NAVER_CLIENT_ID`/`NAVER_CLIENT_SECRET` (news search),
`OPENROUTER_API_KEY`/`OPENROUTER_MODEL` (LLM analysis, default model
`qwen/qwen-2.5-72b-instruct`), `KRX_AUTH_KEY` (KRX Open API).

**Important KRX API constraint**: the current `KRX_AUTH_KEY` is only
authorized for the `sto/stk_bydd_trd` endpoint (유가증권/코스닥 일별매매정보 —
daily close price, change rate, market cap). We confirmed by direct curl call
that `sto/stk_isu_base_info` returns `401 Unauthorized API Call` on this key,
and there is no dedicated PER/PBR/배당수익률 endpoint in KRX's official Open
API service list at all (checked openapi.krx.co.kr's service listing). The
only known way to get PER/PBR/dividend yield is the unofficial
`data.krx.co.kr` JSON endpoint that `pykrx` scrapes (no auth key, not an
official API, could break anytime) — the user explicitly declined to use that
approach for now. **Do not silently wire up PER/PBR from an unofficial
scrape** — ask first if you're picking this back up.

## Known gaps

**Update (2026-08-27): the two gaps below are now wired via the KIS
(한국투자증권) Open API — `src/lib/kis.ts`.** `KIS_APP_KEY`/`KIS_APP_SECRET`
were already in `tools/notebooks/.env`. KIS is an official authenticated API (not
the unofficial `data.krx.co.kr` scrape the earlier note warned against), so
the "ask first" concern doesn't apply.

1. **Price chart** — DONE. `src/components/PriceChart.tsx` renders a Recharts
   area chart for all four tabs. `GET /api/price-history?ticker&range`:
   - `1일` → KIS 분봉 `inquire-time-dailychartprice` (FHKST03010230), 4
     paginated calls (120 one-min bars each, anchors 11:00/13:00/15:00/15:30).
     This endpoint also serves past-day minute bars (KIS keeps ~1yr), so
     `fetchIntradayHistory` walks back up to 5 days to show the **last
     trading day** on weekends/holidays instead of an empty chart.
   - `1주`/`1개월` → KIS `inquire-daily-itemchartprice` (FHKST03010100),
     daily candles, one call. `1년` → same endpoint, weekly candles (the
     100-row/call cap rules out a year of dailies). Falls back to the old
     KRX per-weekday loop if KIS fails.
2. **PER / PBR / 배당 / 시가총액** in `MetricsRow` — DONE via
   `GET /api/valuation?ticker`:
   - `inquire-price` (FHKST01010100): `per`, `pbr`, `eps`, `bps`,
     `hts_avls` (시가총액, 억원 → ×1e8), `stck_prpr` (현재가).
   - 배당수익률: `inquire-price` has no dividend field, so
     `fetchDividendYield` sums per-share cash dividends **paid in the last
     12 months** from `ksdinfo/dividend` (TR `HHKDB669102C0`, filtered by
     `SHT_CD`) and divides by `stck_prpr`. KIS's own `divi_rate` is a
     par-value ratio, not a yield — don't use it. Rows with an empty
     `divi_pay_dt` (amount-TBD announcements, `per_sto_divi_amt` "0") are
     skipped. Non-fatal: any failure → `null` → renders `—`.
   Note: the live KIS dataset this was tested against has inflated prices
   (Samsung ~266k, SK Hynix ~1.77M) so some computed yields look tiny — the
   math is right; real-priced tickers (Kia 5.4%, KB 2.9%) check out.

KIS notes: OAuth token (`/oauth2/tokenP`) lasts 24h, issue limited to ~1/min
— cached in memory + `.kis_token_cache.json` (gitignored). Per-appkey
"초당 거래건수" limit (EGW00201) is strict; all calls are serialized through
a ~300ms throttle in `kis.ts` with retry/backoff. Responses cached in-memory
60s (charts) / 10min (valuation). Cold `1일` load ≈ 1.7s; everything else <1s.

## What IS wired up

`MKTCAP` was already present in the `stk_bydd_trd` response we fetch for
price data — it was just unused. `src/lib/krx.ts` now parses it into
`marketCap` on the `Price` type (`src/lib/types.ts`), and
`src/lib/format.ts` has `formatMarketCap()` (조/억 formatting). Flows through
`getPriceForTicker`, `getPricesForTickers`, the `/api/analyze` route, and
`MetricsRow` in the stock detail page.

## Files that exist locally but are deliberately NOT committed

- `session_cell_2.py`, `session_cell_3.py`, `session_cell_4.py` (repo root) —
  scratch copies of the SK Hynix stock-analysis code (KIS/Naver/xAI), content
  duplicates what's already in `prototype/1st prototype.ipynb`. Left alone at
  the user's choice; not part of the app.
- `prototype/1st prototype.ipynb.py` — **not source code**. It's a JSON dump
  of Antigravity editor's language-server diagnostics/state, which happens to
  be named like a notebook export. Safe to delete if it's in the way; do not
  treat it as real code.
- `prototype/__pycache__/` — Python bytecode cache, now gitignored.

## Verifying changes

- `npx tsc --noEmit` — type check
- `npx next build` — full build (also runs TS)
- `npm run lint` — 전체 앱 린트. `.venv/**`와 `Claude outputs/**`는 ESLint 설정에서
  제외돼 있어, 저장소 루트에서 실행해도 벤더/보관 파일의 오탐이 발생하지 않는다.

## Style/process notes from this session

- The user reviews what's staged before committing; untracked files that look
  like editor artifacts or scratch work get flagged and excluded rather than
  bulk-added.
- Ambiguous data-source or architecture decisions (e.g. official API vs.
  unofficial scrape) were surfaced as explicit questions rather than assumed
  — keep doing that for judgment calls with real tradeoffs (reliability,
  ToS risk).


## Handoff notes (2026-09-28) - Nescio Architecture & Feature Overview

### 1. Role & Project Overview
- **프로젝트 명**: Nescio (주식 초보자를 위한 주식·공모주·매크로 인텔리전스 웹 서비스)
- **핵심 목표**: 딱딱한 공시/차트를 넘어 '왜 올랐지? 왜 내렸지?'를 뉴스·거시지표와 엮어 친절히 설명. 공모주(IPO) 올인원 분석 및 글로벌 거시경제 관제탑 제공.
- **Tech Stack**: Next.js 16 (App Router), TS 5, React 19, Vanilla CSS Variables, Supabase (Auth, TOTP MFA).
- **Deployment**: Vercel Serverless (maxDuration=60, force-dynamic 필수).
- **데이터 소스**: KRX (마감), KIS (실시간/차트), 네이버 증권 모바일 API (무인증 0.1초 실시간), 38커뮤니케이션 (IPO 수집), Yahoo Finance (11대 글로벌 매크로), EXIM (환율).
- **LLM Engine**: Groq, Gemini, NVIDIA, xAI 등 무중단 룰베이스 폴백 탑재.

### 2. 구현 완료 핵심 기능 명세
1. **공모주(IPO) 올인원 시스템 (/ipo)**
   - 실시간 청약/수요예측 데이터, 기업 재무 개요, AI 진단 리포트(100점 만점 및 STRONG_APPLY 판정), 월별 시장 트렌드, 2026 실전 성적표.
2. **당일 신규 상장주 4단계 무중단 시세 아키텍처**
   - 상장 D-3 티커 확보 -> 장중 네이버 실시간 엔진 즉시 투입 -> 보조 KIS/38커뮤 3중 폴백 -> 관심종목 즉시 매칭.
3. **글로벌 매크로 대시보드 (/exchange-rates)**
   - `yahoo-finance2` v4 활용 (WTI, 금, 구리, 미 국채 10년물, VIX, 비트코인 등 11개 핵심 지표 병렬 수집).
   - **2-step Pipeline**: NVIDIA API(객관적 원인/파급 분석) -> Groq/Gemini('쩐형' 캐릭터 한 줄 요약).
   - 환율(EXIM) + 매크로 데이터 병합 및 반응형 UI 그리드 처리.
4. **인터랙티브 차트**: 캔들스틱, 이동평균선(MA), 볼린저 밴드 등.
5. **계정 보안**: Supabase TOTP MFA 연동.

### 3. 데이터·시세 세션 작업 원칙 (Market Data Engineer Constraints)
- **Zero-Downtime & Graceful Degradation**: 외부 API 장애(KRX, KIS, Yahoo 등) 및 LLM 장애 발생 시에도 메인 UI 렌더링을 블로킹하지 않으며 룰베이스 폴백 엔진이 대신 작동함.
- **Concurrency**: 독립적 데이터 소스는 무조건 `Promise.all` 병렬 처리.
- **Security**: API 키 및 민감 정보는 `serverEnv()` 기반의 `process.env` 통제 및 절대 출력/커밋 금지.
- **Autonomous Validation**: 자율 즉시 실행 원칙에 따라 코드 반영 후 500 에러, 타임아웃 상황을 방지하고 `npm run build` 검증 후 커밋/푸시를 마무리함.
# 현재 인계 상태 (2026-10-22)

## 프로젝트 방향과 협업 방식

- Nescio는 투자 초보자가 주가·공시·뉴스를 빠르게 이해하도록 돕는 한국어 주식/공모주 인텔리전스 웹앱입니다. 시세와 확인된 데이터가 AI 해석보다 먼저 보여야 하며, 없는 데이터는 추측해 채우지 않습니다.
- 사용자는 빠르게 실제 화면에 적용하고 이후 다듬는 방식을 선호합니다. 변경 요청이 분명하면 영향 범위 안에서 구현하고 적절히 검증합니다. 사용자가 커밋·푸시를 요청하지 않았다면 자동으로 커밋하거나 푸시하지 않습니다.
- 변경 전 `git status`로 사용자의 기존 작업을 확인하고 보존합니다. API 응답 계약·서버 로직·공용 컴포넌트는 사용처와 영향 범위를 확인한 뒤 바꿉니다.
- 프로젝트의 실제 규칙은 `AGENTS.md`와 `CLAUDE.md`를 확인합니다. 현재 Next.js 에이전트 규칙에 따르면 코드를 수정하기 전 `node_modules/next/dist/docs/`에서 변경 대상에 해당하는 가이드를 읽어야 합니다.

## 최근 커밋된 작업

- `3a9494c feat: enrich IPO subscription and demand data` (2026-10-21): DART 증권신고서 원문 ZIP에서 수요예측 세부 항목을 제한적으로 파싱하고, 청약 증거금 정보를 증권사별 정보에도 전달합니다. 원문 조회는 38커뮤니케이션에 수요예측 정보가 있는 후보 중 최대 5건만 수행하며 실패 시 공모주 목록을 막지 않습니다.
- `a83e641 fix: open valid Naver research report links`: 네이버 증권 리서치 카드의 잘못된 상세 URL을 `finance.naver.com/research/company_read.naver?nid=...`로 수정했습니다. 기존 `stock.naver.com/research/company/detail/{nid}` 경로는 404였습니다.
- `83ab3b3 feat: expand multi-source news collection`: 네이버·Daum 검색·Google News RSS·국내 언론 RSS를 병렬 집계하며, 한 소스 장애는 나머지 소스에 영향을 주지 않습니다. Daum 소스에 `KAKAO_REST_API_KEY`가 필요합니다.
- `f03c19b fix: handle macro API non-JSON failures`: 매크로 화면의 응답 파싱을 방어적으로 바꾸고 AI 브리핑 실패와 시장 데이터 표시를 분리했습니다.
- `465db9c feat: add family friendly stock view`: 가족 친화형 종목 화면 `/family`와 `/family/stock/[ticker]`를 추가했습니다.
- 앞선 공모주 상세 페이지·회사 정보·로고, 시장 지수 UI, AI 브리핑 재시도와 테마 작업은 이 문서의 아래 기록과 README를 참조합니다.

## 인계 시점의 작업 트리

2026-10-22 확인 당시 `main`은 `origin/main`과 `3a9494c`에서 일치했습니다. 아래 변경은 커밋되지 않은 상태였으므로 현재 세션에서 사용자가 진행 중인 작업일 수 있습니다. 덮어쓰거나 정리·삭제하지 말고 먼저 의도와 diff를 확인하세요. 문서 인계 작업 중 `README.md` 변경도 추가로 관찰했으며, 이번 작업에서는 수정하지 않았습니다.

- 수정됨: `README.md`, `docs/PR-2-QUALITY-DEPLOYMENT-REPORT.md`, `docs/SUPABASE.md`, `package.json`, `package-lock.json`, `src/lib/ipo-listings.ts`
- 새 파일: `docs/AI-HANDOFF-PROMPT.md`, `docs/POST-DEPLOYMENT-HARDENING-PROMPT.md`, `docs/migrations/v002_remove_legacy_stock_analyses_policy.sql`, `src/lib/ipo-grading.ts`, `tests/ipo-grading.test.mjs`, `graphify-out/`, `근본ui.make`
- 이 목록은 인계 당시 스냅샷입니다. 새 AI는 작업을 시작할 때 현재 `git status`를 다시 읽고 이 목록과 비교해야 합니다.

## 다음 AI가 이어서 할 일

1. 현재 요청을 먼저 확인하고, 인계 시점의 미커밋 변경이 요청과 관련 있는지 살펴봅니다.
2. 필요한 기존 코드·문서와 해당 Next.js 가이드를 읽고 영향 범위를 정합니다.
3. 사용자의 변경을 보존하면서 요청한 작업을 완료하고, 관련 검증만 수행합니다. 브라우저/API 원격 상태는 직접 확인하지 않았다면 확인했다고 말하지 않습니다.
4. 문서 업데이트 요청이 있으면 이 파일과 README의 관련 항목을 함께 최신화합니다. 배포·CI 상태는 실제 확인 결과만 기록합니다.

## 추가 작업 기록 (2026-10-22)

### 공모주 첫날 성적 기준

- `src/lib/ipo-listings.ts`는 38커뮤니케이션 신규상장 데이터 중 `2026/` 상장일만 2026 성적표에 포함하도록 수정 중입니다. 기존 파서는 2025년 데이터도 섞을 수 있었습니다.
- 첫날 성적은 공모가 대비 **상장 첫날 종가** 기준으로 분류합니다. `TRIPLE`은 +300% 이상, `DOUBLE`은 +100% 이상, `PROFIT`은 0% 이상, `LOSS`는 0% 미만입니다. 기존 +295%/+95% 경계는 제거했고 통계 집계도 같은 분류 결과를 재사용합니다.
- UI 표 머리글에 `(종가 기준)`을 표시합니다. 순수 판정 함수와 경계 테스트는 `src/lib/ipo-grading.ts`, `tests/ipo-grading.test.mjs`에 있습니다.
- 이 기준은 사용자 요청에 따라 코드상 일관성 있게 정리한 것입니다. 실제 38커뮤니케이션의 행별 원본값과 운영 화면은 대조하지 않았으므로, “첫날 성적”의 사업상 기준이 시초가/종가 중 무엇이어야 하는지 필요하면 사용자와 확인하세요.
- 변경 당시 `npm test` 17개, `npm run lint`, `npx tsc --noEmit`, `npm run build`가 통과했습니다. 이후 작업 트리 변경이 있을 수 있으므로 다음 AI는 현재 상태에서 다시 실행해야 합니다.

### Vercel `db-backups` 프리뷰 빌드 오류

- 제공된 Vercel 로그는 `db-backups` 브랜치의 `89f6ecf` (`backup: 2026-10-13 public schema (UTC)`) 프리뷰 배포가 `No Next.js version detected`로 실패한 기록입니다.
- Git에서 확인한 `origin/db-backups`는 백업 전용 orphan 브랜치로 루트에 `README.md`, `backups/`만 있고 앱의 `package.json`/Next.js 의존성이 없습니다. 이를 앱 브랜치에 병합하거나 앱 파일을 백업 브랜치에 복사하지 마세요.
- Vercel 프로젝트 `nesio`의 Production 환경은 이미 `main`을 추적하고 있었고 Preview는 모든 미할당 Git 브랜치를 추적했습니다. 따라서 Production Branch를 바꾸는 문제는 아니며, 실패 프리뷰가 Production을 대체했다는 근거도 없습니다.
- Vercel의 **Project Settings → Build and Deployment → Ignored Build Step**에 다음 조건을 저장했습니다. `db-backups`만 exit 0으로 건너뛰고, 다른 브랜치는 exit 1로 계속 빌드합니다.

  ```sh
  if [ "$VERCEL_GIT_COMMIT_REF" = "db-backups" ]; then exit 0; else exit 1; fi
  ```

- Vercel UI에서 프로젝트 설정에 명령이 표시되고 저장 버튼이 비활성화된 것을 확인했습니다. 실패한 프리뷰의 재배포도 “Use project's Ignore Build Step”을 켠 채 요청했고 “Deployment created” 알림을 봤으나, 새 배포의 최종 상태는 확인하지 못했습니다. 그러므로 설정 저장은 확인, 동작 검증은 **미검증**입니다.
- 다음 AI는 Vercel 배포 목록에서 해당 재시도와 새 `db-backups` 커밋을 확인하고, 기대 결과가 빌드 오류가 아니라 무시/취소 상태인지 확인해야 합니다. 일반 앱 브랜치가 계속 배포되는지 확인하고, Production을 임의 재배포하지 마세요.
- Vercel 공식 설명상 Ignored Build Step의 exit 0은 빌드 무시, exit 1은 빌드 진행입니다. 무시되어도 Vercel에 취소된 배포 기록이 남을 수 있으므로 결과를 성공적인 앱 배포로 오인하지 마세요.

### 다음 AI용 단일 인계 프롬프트

- 전체 요약과 작업 절차는 [AI-HANDOFF-PROMPT.md](./AI-HANDOFF-PROMPT.md)를 사용하세요. Supabase 실제 운영 검증만 이어갈 때는 기존 [POST-DEPLOYMENT-HARDENING-PROMPT.md](./POST-DEPLOYMENT-HARDENING-PROMPT.md)를 참고하되, 이 문서의 더 최신 상태와 모순되면 최신 기록을 우선하고 다시 확인하세요.
