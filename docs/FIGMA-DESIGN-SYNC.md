# Nescio ↔ Figma Design System Sync Guide

이 문서는 **Nescio Market Intelligence** 웹 애플리케이션과 Figma 디자인 파일 간의 양방향 동기화 기준(토큰 · 컴포넌트 · 화면 프레임)을 정리합니다.

- **Figma Design File**: <https://www.figma.com/design/xM9AK3kizeFqCjR4P6UbWt> (`fileKey: xM9AK3kizeFqCjR4P6UbWt`)
- **Primary Typography**: `Noto Sans KR` (전 화면·컴포넌트 통일, Page `2:3` 내 406개 텍스트 노드 검증 완료)
- **Code Connect Config**: [`figma.config.json`](../figma.config.json)

> [!NOTE]
> 현재 Figma 워크스페이스는 `student` 플랜이므로 MCP `add_code_connect_map` 게시가 제한됩니다. 이를 보완하기 위해 Figma `🧩 Components` 페이지(`2:2`)의 **10개 마스터 컴포넌트 `description` 필드**에 React 소스 파일 경로와 CSS 선택자를 직접 기록했고, 본 문서와 `figma.config.json`에서 동일한 매핑을 관리합니다.

---

## 1. Figma Page Architecture

| Page ID | Page Name | Contents |
| :--- | :--- | :--- |
| `0:1` | `🎨 Foundations & Tokens` | `Nescio Primitives` (21 vars), `Nescio Intelligence Tokens` (31 vars), `Noto Sans KR` 텍스트 스타일, Foundations Specimen (`2:67`) |
| `2:2` | `🧩 Components` | 재사용 가능한 10개 마스터 컴포넌트 (`3:6` ~ `3:133`) |
| `2:3` | `📱 Nescio UI Screens` | Desktop 7종 (`1440px`) + Mobile 3종 (`390px`) 핵심 화면 프레임 |

---

## 2. Design Tokens (`.intelligence-page` ↔ Figma Variables)

CSS 기준: [`src/app/globals.css`](../src/app/globals.css) (`.intelligence-page`)

| Token Name | Value | Usage |
| :--- | :--- | :--- |
| `--bg` | `#0f1117` | 다크 인텔리전스 앱 루트 배경 (딥 슬레이트 오프블랙) |
| `--surface` | `#171a23` | 기본 카드·패널 표면 (`.intel-card`, `.stock-consensus-panel`, `.dashboard-watchlist`) |
| `--surface-sunken` | `#12151d` | 중첩 요약 바·보조 셀·차트 툴바 (`.ceo-card`, `.stock-consensus-summary`) |
| `--ink` | `#f4f6fa` | 주 텍스트·제목·시세 수치 |
| `--ink-soft` | `#d1d6e2` | 본문 보조 텍스트 |
| `--muted` | `#8b95a5` | 레이블·메타정보·캡션 |
| `--line` | `rgba(255, 255, 255, 0.08)` | 기본 1px 헤어라인 경계선 |
| `--line-strong` | `rgba(255, 255, 255, 0.15)` | 호버/포커스 경계·게이지 트랙 |
| `--accent` / `--intel-accent` | `#8b5cf6` (`--accent-dark: #7c3aed`) | 시그니처 바이올렛 버튼·활성 탭·포커스 포인트 |
| `--intel-accent-text` | `#c4b5fd` | 다크 표면 고대비 라벤더 텍스트 |
| `--intel-accent-soft` | `rgba(139, 92, 246, 0.12)` | 다크 바이올렛 틴트 배지 배경 |
| `--intel-accent-border` | `rgba(167, 139, 250, 0.28)` | 다크 바이올렛 틴트 보더 |
| `--up` / `--down` | `#f05a65` / `#5ca2f5` | 한국식 상승(코랄 레드) · 하락(블루) |
| Semantic Positive / Neutral (Dark) | `#34d399` / `#fbbf24` | 다크 표면 배지 고대비 에메랄드·앰버 (`StockMultiSignalCard`, `/ipo`) |

---

## 3. Master Components Mapping (`Page 2:2`)

| Node ID | Figma Component | React Component / Page Source | CSS Selector |
| :--- | :--- | :--- | :--- |
| `3:6` | `Nav/CountryPill` | [`src/app/page.tsx`](../src/app/page.tsx), [`src/app/stock/[ticker]/page.tsx`](../src/app/stock/[ticker]/page.tsx), [`src/app/geopolitics/page.tsx`](../src/app/geopolitics/page.tsx) | `.country-filter-pill`, `.geo-country-btn` |
| `3:18` | `Nav/WorkspaceItem` | [`src/components/AppShell.tsx`](../src/components/AppShell.tsx) (`INTELLIGENCE_NAV`) | `.workspace-nav-item` |
| `3:19` | `Market/IndexCard` | [`src/app/page.tsx`](../src/app/page.tsx) (`MarketIndexCard`), [`src/app/geopolitics/page.tsx`](../src/app/geopolitics/page.tsx) | `.dashboard-index-card`, `.geo-snapshot-card` |
| `3:27` | `Stock/MetricTile` | [`src/app/stock/[ticker]/page.tsx`](../src/app/stock/[ticker]/page.tsx) (`MetricsRow`) | `.metric-tile` |
| `3:30` | `Company/ProductTile` | [`src/components/CompanyProfileCard.tsx`](../src/components/CompanyProfileCard.tsx) (`productDetails`) | `.company-product-card` |
| `3:44` | `Stock/CauseCard` | [`src/components/CauseCard.tsx`](../src/components/CauseCard.tsx) (`CauseCardButton`) | `.cause-card` |
| `3:45` | `Geo/PolicyCard` | [`src/app/geopolitics/page.tsx`](../src/app/geopolitics/page.tsx) | `.geo-policy-card` |
| `3:54` | `App/Topbar` | [`src/components/AppShell.tsx`](../src/components/AppShell.tsx) (`IntelligenceTopbar`) | `.workspace-topbar`, `.workspace-search` |
| `3:68` | `App/Sidebar` | [`src/components/AppShell.tsx`](../src/components/AppShell.tsx) (`IntelligenceSidebar`) | `.workspace-sidebar` |
| `3:133` | `App/MobileBottomNav` | [`src/components/BottomNav.tsx`](../src/components/BottomNav.tsx) (`INTELLIGENCE_ITEMS`) | `.bottom-nav.intelligence-bottom-nav` |

---

## 4. Screen Frames Inventory (`Page 2:3`)

| Node ID | Figma Frame | Viewport | App Route & File |
| :--- | :--- | :--- | :--- |
| `4:2` | `Screen 01 / Home Dashboard (1440px)` | `1440×974` | `/` ([`src/app/page.tsx`](../src/app/page.tsx)) |
| `4:234` | `Screen 02 / Stock Detail — 9697.T (1440px)` | `1440×1320` | `/stock/[ticker]` ([`src/app/stock/[ticker]/page.tsx`](../src/app/stock/[ticker]/page.tsx)) |
| `5:283` | `Screen 03 / Geopolitics 8-Country Dashboard (1440px)` | `1440×1003` | `/geopolitics` ([`src/app/geopolitics/page.tsx`](../src/app/geopolitics/page.tsx)) |
| `7:585` | `Screen 04 / Compare & Balance (1440px)` | `1440×709` | `/compare` ([`src/app/compare/page.tsx`](../src/app/compare/page.tsx)) |
| `7:721` | `Screen 05 / IPO Calendar & AI Verdict (1440px)` | `1440×614` | `/ipo` ([`src/app/ipo/page.tsx`](../src/app/ipo/page.tsx)) |
| `7:843` | `Screen 06 / Global Macro & FX (1440px)` | `1440×614` | `/exchange-rates` ([`src/app/exchange-rates/page.tsx`](../src/app/exchange-rates/page.tsx)) |
| `7:974` | `Screen 07 / Alerts & Calendar (1440px)` | `1440×614` | `/alerts` ([`src/app/alerts/page.tsx`](../src/app/alerts/page.tsx)) |
| `11:958` | `Screen 08 / Login & Soft-Gate (1440px)` | `1440×760` | `/onboarding/login` ([`src/app/onboarding/login/page.tsx`](../src/app/onboarding/login/page.tsx)) |
| `5:455` | `Mobile 01 / Home (390px)` | `390×516` | `/` (Mobile, Explore-first) |
| `5:523` | `Mobile 02 / Stock Profile IP (390px)` | `390×454` | `/stock/[ticker]` (Mobile) |
| `5:595` | `Mobile 03 / Geopolitics Russia RU (390px)` | `390×523` | `/geopolitics` (Mobile) |
