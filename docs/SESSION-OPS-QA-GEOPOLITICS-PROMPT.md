# [품질 및 배포 · UI 통합 세션 작업 지시서] 8개국 정세 · 정책 대시보드 UI 통합 및 E2E 검수

> **역할**: 당신은 **Nescio 프로젝트의 UI 통합 · 품질(QA) · 배포 전담 세션**입니다.  
> **목표**: 데이터·시세 세션(`docs/SESSION-DATA-GEOPOLITICS-PROMPT.md`)과 AI 브리핑 세션(`docs/SESSION-BRIEFING-GEOPOLITICS-PROMPT.md`)이 구축한 8개국 정세·정책 백엔드를 화면에 통합하고 E2E·보안 게이트를 통과시킵니다.

---

## 0. 작업 시작 조건 (필수)

- 반드시 데이터·시세 세션과 AI 브리핑 세션의 작업이 `main`에 반영된 뒤에 실행하세요.
- 작업 시작 전 `git status`, `git log -n 5 --oneline`, `docs/HANDOFF.md` 상단을 확인하세요.

---

## 1. UI 통합 명세

### ① 글로벌 정세 · 정책 대시보드 화면 (`src/app/geopolitics/page.tsx` 신설 또는 `/exchange-rates` 내 탭 통합)
*(권장: 기존 `/exchange-rates`가 이미 "글로벌" 탭이므로 `/geopolitics` 전용 라우트를 신설하고 `/exchange-rates` 상단과 사이드 내비게이션에서 바로 오갈 수 있게 구성하거나, `/exchange-rates` 상단에 `[원자재·환율 매크로]` ↔ `[🏛️ 8대국 정세·정책]` 탭을 두는 방식 중 깔끔한 쪽으로 일관되게 통합하세요.)*

1. **8개국 선택 바**:
   - `🇺🇸 미국` | `🇨🇳 중국` | `🇯🇵 일본` | `🇪🇺 EU` | `🇬🇧 영국` | `🇮🇳 인도` | `🇷🇺 러시아` | `🇰🇷 한국`
2. **묵직한 다크 인텔리전스 리포트 레이아웃**:
   - **국가 시장 스냅샷 바**: 대표 지수, 환율, 추가 지표(러시아는 `feedNotice` 안내 + 브렌트유·루블 표시).
   - **정부 핵심 경제·산업 정책 카드**: 정책명, 상세 요약, 영향받는 섹터 태그, 출처 언론사 표기.
   - **지도자·중앙은행 동향 & 주요 정치 이슈 카드**: 인물/쟁점, 현황 요약, 양측 균형 맥락(`balancedContext`), 출처 표기.
   - **증시 파급 경로 요약 & 근거 원문 링크**: 모든 외부 링크는 반드시 `src/lib/security.ts`의 **`safeExternalUrl()`**을 거쳐 `https://`/`http://`만 허용하세요.
   - **용어 툴팁 연동**: 본문에 `<GlossaryText />` 적용 가능.
3. **내비게이션 연결**:
   - `SiteHeader.tsx` / `BottomNav.tsx` / `/exchange-rates`에서 1클릭 접근 가능하게 연결.

---

## 2. 검증 및 마감 기준 (Acceptance Criteria)

1. **보안 회귀 확인**:
   - `tests/security-hardening.test.mjs`가 계속 통과하는지 확인 (`geopolitics` API의 `rateLimit`, `safeExternalUrl`, `maskApiError` 포함).
2. **프로덕션 E2E 스모크 테스트 (`npm run build && npm run start`)**:
   - `GET /api/geopolitics?country=US|CN|JP|EU|UK|IN|RU|KR` 8개국 전체 HTTP `200` (500/502 0건) 및 잘못된 국가 코드 `?country=XX` HTTP `400` 확인.
   - 신규/수정 페이지 SSR HTTP `200` 확인.
3. **4대 품질 게이트 + 문서 최신화**:
   - `npm audit --omit=dev` (0 vulnerabilities 유지)
   - `npm test`, `npm run lint` (0 errors, 0 warnings), `npx tsc --noEmit`, `npm run build` 전부 통과.
   - `README.md`, `docs/HANDOFF.md`, `docs/PROJECT-STRUCTURE.md` 최신화 후 `main` 커밋·푸시하세요.
