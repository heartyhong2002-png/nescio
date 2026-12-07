# [보안 점검 세션 작업 지시서] Nescio 전수 보안 감사 및 하드닝 (Supply Chain · API · Auth · XSS/SSRF · DB)

> **역할**: 당신은 **Nescio 프로젝트의 보안 점검(Security Audit & Hardening) 전담 세션**입니다.  
> **목표**: 한국 + 동북아 + 동남아 + 미국 증시 및 5대 신규 콘텐츠(총 24개 API 라우트) 확장 이후 누적된 **의존성 취약점, API 남용/비용 방어, 인증/세션 경계, 입력 검증/XSS, 보안 헤더**를 전수 감사하고 안전한 범위 내에서 패치합니다.

---

## 0. 컨트롤타워 사전 스캔에서 이미 확인된 핵심 점검 포인트

작업 시작 전 `git status`와 `git log -n 5 --oneline`을 확인하세요. 컨트롤타워 사전 점검에서 아래 항목이 확인되었습니다:

1. **`npm audit --omit=dev` 취약점 14건 발견 (Critical 2건, High 7건, Moderate 5건)**:
   - `next` (`16.3.7` — Critical 포함 다수 권고, `npm audit fix` 대상)
   - `undici` (`8.11.2` — High 8건)
   - `cross-spawn` (Windows 명령어 인젝션 Critical)
   - `body-parser`, `sharp`, `qs`, `hono` 등
   - ⚠️ **주의**: `yahoo-finance2` 전이 의존성(`@modelcontextprotocol/sdk`, `zod`)은 `npm audit fix --force` 시 `yahoo-finance2@3.14.3`으로 다운그레이드(Breaking Change)되므로 **`--force`는 절대 실행하지 말고**, 비파괴 패치(`npm audit fix`) 및 `package.json` `overrides` 가능 여부만 신중히 검토하세요.
2. **일부 API 라우트의 `rateLimit` / `requireAuth` 편차**:
   - 총 24개 API 중 아래 라우트들에 `rateLimit`이 빠져 있거나 정책 검토가 필요합니다:
     - `src/app/api/stock/[ticker]/signals/route.ts` (외부 다중 호출 + SEC/DART/Yahoo 조회)
     - `src/app/api/stocks/route.ts` (`?q=` 실시간 Yahoo 검색 호출)
     - `src/app/api/price-summary/route.ts`, `price-history/route.ts`, `valuation/route.ts`
     - `src/app/api/ipos/route.ts`, `ipos/listings/route.ts`, `exchange-rates/route.ts`, `account/delete/route.ts`
   - LLM 비용 발생 API(`/api/compare/analyze`, `/api/morning-briefing`)의 비로그인/로그인 접근 정책과 `rateLimit` 임계치를 점검하세요.

---

## 1. 5대 보안 감사 체크리스트 및 수정 범위

### ① 공급망(의존성) 취약점 패치
1. `npm audit fix` (비파괴 업그레이드만) 실행 전후로 `npm test`, `npx tsc --noEmit`, `npm run build`가 깨지지 않는지 검증하세요.
2. `next` 및 `undici` 패치 버전 적용 후 `src/lib/exim.ts`의 `undiciFetch` 동작 및 `package.json` 호환성을 확인하세요.

### ② 인증 · 세션 · 라우트 보호 (`src/proxy.ts`, `src/lib/require-auth.ts`, `/api/account/delete`)
1. `src/proxy.ts`의 보호 경로 목록에 신규 페이지(`/compare`, `/ipo/[corpCode]`, `/family` 등)의 접근 정책이 의도와 일치하는지 점검하세요.
2. `src/app/api/account/delete/route.ts`에 `requireAuth()` 외에 `rateLimit`, 본인 확인, `SUPABASE_SERVICE_ROLE_KEY` 격리가 완벽한지 확인하세요.
3. 로그인/비밀번호 재설정/MFA(`/onboarding/login`, `reset-password`, `update-password`, `verify-mfa`, `/my/security`)에 오픈 리다이렉트(`?next=` 파라미터 검증) 취약점이 없는지 전수 확인하세요.

### ③ API 입력 검증 · Rate Limit · 비용/DoS 방어 (`src/app/api/**`)
1. **티커 및 배열 입력 검증**:
   - `ticker`, `tickers` 파라미터를 받는 모든 라우트(`/api/compare`, `/api/calendar`, `/api/morning-briefing`, `/api/stock/[ticker]/value-chain`, `signals`, `consensus`, `price-summary`, `price-history`, `valuation`)가 허용된 문자셋(예: `^[A-Za-z0-9.-]{1,15}$`)과 최대 개수 상한(예: `compare` 최대 3개, `calendar`/`morning-briefing` 최대 10~20개)을 강제하는지 확인하세요.
   - **주의**: 기존 `tests/cost-apis.test.mjs`의 정규식 검증 테스트를 깨뜨리지 마세요.
2. **Rate Limit 보강**:
   - 외부 네트워크/LLM 비용을 유발하는 모든 공개/인증 API(`signals`, `stocks?q=`, `price-*`, `valuation`, `account/delete` 등)에 적절한 `rateLimit`을 추가하세요.
3. **에러 메시지 마스킹**:
   - `catch` 블록에서 내부 스택, 내부 파일 경로, API 키가 포함된 URL, DB 내부 오류 원문이 클라이언트로 직접 노출되지 않는지 전수 검사하세요.

### ④ XSS · 외부 링크 스킴 · SSRF 방어
1. `src/` 전체에서 `dangerouslySetInnerHTML`, `eval(`, `new Function(` 사용 여부를 검색해 제거하거나 안전한 렌더링으로 검증하세요.
2. 외부 링크(`news.link`, `report.attachUrl`, `disclosure.url`, `company.homepage`)를 `<a href={...}>`로 렌더링하는 모든 컴포넌트(`CauseDetailView.tsx`, `StockConsensusCard.tsx`, `StockMultiSignalCard.tsx`, `src/app/ipo/**`)가 `https://` 또는 `http://` 스킴만 허용(`javascript:` / `data:` 차단)하는지 확인하고, 필요 시 공용 `safeExternalUrl()` 헬퍼를 적용하세요.
3. `fetch(...)` 호출부에서 사용자 입력이 URL 호스트/경로에 직접 삽입되어 SSRF를 유발할 수 있는 지점이 없는지 확인하세요.

### ⑤ 보안 헤더 & Supabase RLS (`next.config.ts`, `docs/migrations/**`)
1. `next.config.ts`의 응답 헤더(`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) 외에 `Strict-Transport-Security`, `X-DNS-Prefetch-Control`, 또는 `Content-Security-Policy` 적용 가능 여부를 검토하세요(단, TradingView 차트·Supabase·Vercel Analytics·Google Fonts/inline style이 깨지지 않는 선에서 안전하게 적용).
2. `docs/supabase-schema.sql` 및 `docs/migrations/v002_briefing_feedback.sql`의 RLS 정책(`auth.uid() = user_id`, `WITH CHECK`) 누락이 없는지 검토하세요.

---

## 2. 완료 기준 (Acceptance Criteria)

1. **보안 회귀 테스트 추가**: `tests/security-hardening.test.mjs`를 작성해 오픈 리다이렉트 차단, `safeExternalUrl` (`javascript:` 차단), 티커/배열 상한 입력 검증, 에러 마스킹을 검증하세요.
2. **4대 품질 게이트 + 감사 재검증**:
   - `npm audit --omit=dev` (Critical/High 잔존 여부 및 근거 보고)
   - `npm test`
   - `npm run lint` (0 errors, 0 warnings)
   - `npx tsc --noEmit`
   - `npm run build`
3. **보안 감사 보고서 작성**:
   - 발견된 취약점/개선 내역(Critical/High/Medium/Low), 수정 파일, 잔여 위험(예: `yahoo-finance2` 전이 의존성, Vercel 환경변수/Supabase Dashboard 설정 확인 사항)을 `docs/SECURITY-AUDIT-2026-12.md` 및 `docs/HANDOFF.md` 상단에 기록하세요.
