# Nescio 전수 보안 감사 및 하드닝 보고서 (2026-12-03)

> **감사 대상**: Nescio 웹 애플리케이션 전체 (`package.json`, `next.config.ts`, `src/proxy.ts`, 24개 API 라우트, 인증/온보딩/마이페이지, 외부 링크 렌더링 컴포넌트, Supabase RLS 스키마)
> **감사 기준**: 공급망 의존성, 인증·세션·오픈 리다이렉트, API 입력 검증/Rate Limit/에러 마스킹, XSS/SSRF/외부 링크 스킴, 보안 헤더 및 DB RLS

---

## 1. 요약 (Executive Summary)

| 영역 | 점검 전 상태 | 조치 결과 |
| --- | --- | --- |
| **공급망 (`npm audit --omit=dev`)** | 취약점 14건 (Critical 2, High 7, Moderate 5) | 비파괴 `npm audit fix` 적용 → **0 vulnerabilities** (`yahoo-finance2@^4.0.2` 유지) |
| **API Rate Limit (24개 라우트)** | 9개 라우트 미적용 (`signals`, `stocks`, `price-*`, `valuation`, `ipos`, `ipos/listings`, `exchange-rates`, `account/delete`) | **24개 전체 라우트**에 IP/사용자 기반 `rateLimit` 적용 |
| **입력 검증 (티커/배열 상한)** | 일부 라우트 티커 형식 미검증 및 `compare/analyze` `watchlist` 배열 무제한 | `isValidTicker()` / `parseTickerList()` 공용 검증 + 배열 상한 적용 |
| **에러 마스킹** | 다수 API `catch` 블록에서 `error.message` 원문 직접 반환 | `maskApiError()`로 서버 로그만 기록하고 클라이언트엔 안전한 일반 메시지만 반환 |
| **XSS & 외부 링크 스킴** | `src/app/my/security/page.tsx`에 `dangerouslySetInnerHTML` 1건, 외부 링크 스킴 미검증 5개 파일 | `<img>` data URI 렌더링으로 교체(`dangerouslySetInnerHTML` **0건**), `safeExternalUrl()`(`https:`/`http:`만 허용) 적용 |
| **오픈 리다이렉트 (`?next=`)** | 현재 리다이렉트 경로 하드코딩(`/`, `/onboarding/persona` 등)으로 취약점 없음 | 향후 확장 대비 `sanitizeRedirectPath()` 헬퍼 및 회귀 테스트 추가 |
| **보안 헤더 (`next.config.ts`)** | 기본 4종 헤더만 존재 | `Strict-Transport-Security`, `X-DNS-Prefetch-Control`, `Content-Security-Policy` 추가 |
| **Supabase RLS (`docs/`)** | `profiles`, `watchlist_items`, `stock_analyses`, `valuation_interpretations`, `briefing_feedback` 모두 `auth.uid()` 격리 적용됨 | 누락 없음 확인 |

---

## 2. 발견 사항 및 조치 내역 (Severity 기준)

### [Critical / High] 공급망(의존성) 취약점 패치
- **발견**: `npm audit --omit=dev`에서 `next`, `undici`, `cross-spawn`(Critical), `body-parser`, `sharp`, `source-map-js`, `@modelcontextprotocol/sdk`, `zod` 등 총 14건의 취약점 확인.
- **조치**: `yahoo-finance2` 다운그레이드(Breaking Change)를 유발하는 `--force`를 배제하고, 비파괴 업그레이드(`npm audit fix`)만 실행.
- **결과**: `package.json`의 `"yahoo-finance2": "^4.0.2"`를 그대로 유지한 상태에서 `npm audit --omit=dev` **0 vulnerabilities** 달성 및 `src/lib/exim.ts`의 `undici` fetch 호환성 확인.

### [High] API Rate Limit 누락 및 DoS/비용 방어 보강
- **발견**: 24개 API 라우트 중 아래 9개 라우트에 `rateLimit`이 없거나 미흡함.
  - `src/app/api/account/delete/route.ts` (고위험 계정 삭제 엔드포인트)
  - `src/app/api/stock/[ticker]/signals/route.ts` (다중 외부 API 호출)
  - `src/app/api/stocks/route.ts` (`?q=` 실시간 네이버/Yahoo 검색)
  - `src/app/api/price-summary/route.ts`, `src/app/api/price-history/route.ts`, `src/app/api/valuation/route.ts`
  - `src/app/api/ipos/route.ts`, `src/app/api/ipos/listings/route.ts`, `src/app/api/exchange-rates/route.ts`
- **조치**: 모든 24개 API 라우트에 `rateLimit` 적용(계정 삭제는 `user.id + IP` 기준 분당 5회).
- **비고 (게스트 허용 정책)**: `/api/morning-briefing`, `/api/compare/analyze`, `/api/ipos/monthly-analysis` GET은 비로그인 홈/비교/공모주 화면에서 사용되므로 접근은 유지하되 IP 기반 `rateLimit`과 입력 상한으로 남용을 차단.

### [Medium] API 티커/배열 입력 검증 및 에러 메시지 마스킹
- **발견**:
  1. `price-summary`, `price-history`, `valuation`, `signals`(해외 티커 분기), `compare`, `calendar`, `morning-briefing`, `live-prices`, `watchlist-summary`, `compare/analyze`, `value-chain` 등에서 티커 문자셋 검증이 누락되거나 느슨했고, `compare/analyze`의 `watchlist` 배열 상한이 없었음.
  2. 다수 API `catch` 블록이 `error instanceof Error ? error.message : ...`를 그대로 반환해 내부 API URL·키·경로·DB 오류 노출 위험이 있었음.
- **조치**:
  - `src/lib/security.ts` 신설: `isValidTicker()`(`^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,13}[A-Za-z0-9])?$`, `..` 차단), `parseTickerList()`, `maskApiError()`.
  - `compare/analyze` `watchlist` 최대 50개·`stocks` 최대 3개 상한, `stocks?q=` 80자 상한, `analyze`/`interpret`/`price-summary` 종목명 100자 상한 적용.
  - 전 API 라우트의 `catch` 블록에 `maskApiError()` 적용 (`price-history`, `valuation`의 `isRetryableKisMessage` 판별은 마스킹 전 수행).

### [Medium] XSS 싱크 제거 및 외부 링크 스킴 화이트리스트
- **발견**:
  1. `src/app/my/security/page.tsx`: TOTP QR SVG를 `dangerouslySetInnerHTML={{ __html: qrSvg }}`로 렌더링.
  2. `CauseDetailView.tsx`, `StockConsensusCard.tsx`, `StockMultiSignalCard.tsx`, `src/app/ipo/page.tsx`, `src/app/ipo/[corpCode]/page.tsx`에서 외부 URL(`news.link`, `attachUrl`, `detailUrl`, `documentUrl`, `disclosure.url`, `company.homepage`)을 검증 없이 `<a href={...}>`에 전달.
- **조치**:
  - `src/app/my/security/page.tsx`: `<img src={...}>` + `data:image/svg+xml` 방식으로 교체하여 `src/` 내 `dangerouslySetInnerHTML` 완전 제거.
  - 위 5개 파일의 모든 외부 링크에 `safeExternalUrl()` 적용 (`https://`, `http://`만 허용, `javascript:`/`data:`/`vbscript:` 차단).

### [Low] 보안 헤더 강화 및 인증/오픈 리다이렉트/RLS 점검
- **보안 헤더 (`next.config.ts`)**: 기존 4종(`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`)에 더해 `Strict-Transport-Security`, `X-DNS-Prefetch-Control: off`, `Content-Security-Policy` 추가.
- **인증·세션 (`src/proxy.ts`, `src/lib/require-auth.ts`, `src/lib/supabase/admin.ts`)**:
  - 보호 경로(`/my`, `/watchlist`, `/alerts`), 게스트 전용 경로(`/onboarding/login`, `/onboarding/reset-password`) 및 `getUser()` 기반 세션 갱신·쿠키 복사 정상.
  - `SUPABASE_SERVICE_ROLE_KEY`는 `serverEnv` 경유 서버 전용 `createAdminClient()`에만 격리.
  - 로그인/비밀번호 재설정/MFA 페이지에 `?next=` 오픈 리다이렉트 없음 확인 및 `sanitizeRedirectPath()` 추가.
- **Supabase RLS**: `docs/supabase-schema.sql` 및 `docs/migrations/v002_briefing_feedback.sql`의 5개 테이블 모두 `ENABLE ROW LEVEL SECURITY` 및 `auth.uid()` 기반 `SELECT`/`INSERT`/`UPDATE`/`DELETE` 정책(`WITH CHECK` 포함) 완비 확인.

---

## 3. 수정 및 추가된 주요 파일
- **신규**: `src/lib/security.ts`, `tests/security-hardening.test.mjs`, `docs/SECURITY-AUDIT-2026-12.md`
- **패치**:
  - `package-lock.json` (`npm audit fix`)
  - `next.config.ts`
  - `src/app/my/security/page.tsx`
  - `src/components/CauseDetailView.tsx`, `src/components/StockConsensusCard.tsx`, `src/components/StockMultiSignalCard.tsx`
  - `src/app/ipo/page.tsx`, `src/app/ipo/[corpCode]/page.tsx`
  - API 라우트: `account/delete`, `analyze`, `calendar`, `compare`, `compare/analyze`, `exchange-rates`, `ipos`, `ipos/analyze`, `ipos/listings`, `ipos/monthly-analysis`, `live-prices`, `morning-briefing`, `price-history`, `price-summary`, `stock/[ticker]/consensus`, `stock/[ticker]/signals`, `stock/[ticker]/value-chain`, `stocks`, `valuation`, `valuation/interpret`, `watchlist-summary`

---

## 4. 잔여 위험 및 운영 확인 사항 (Residual Risks & Ops Checklist)
1. **서버리스 인메모리 Rate Limit 한계**: `src/lib/rate-limit.ts`는 Vercel 서버리스 인스턴스별 메모리 기반이므로, 다중 인스턴스 분산 환경에서 엄격한 전역 차단이 필요해지면 Vercel KV / Upstash Redis 등 공유 스토어 전환을 권장합니다.
2. **한국수출입은행 TLS 우회 (`src/lib/exim.ts`)**: `oapi.koreaexim.go.kr`의 중간 인증서 체인 미비로 인해 해당 도메인 호출에 한해 `rejectUnauthorized: false`가 국소 적용되어 있습니다(공개 환율 데이터 전용).
3. **CSP `unsafe-inline` / `unsafe-eval`**: Next.js App Router 및 인라인 스타일 호환성을 위해 현재 CSP에 포함되어 있으며, 향후 Nonce 기반 CSP 도입 시 추가 강화할 수 있습니다.
4. **외부 대시보드 확인 사항**:
   - Vercel Dashboard: `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `DEEPL_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `KRX_AUTH_KEY`, `KIS_APP_KEY`/`SECRET`, `DART_API_KEY`, `EXIM_AUTH_KEY`가 Production/Preview 환경변수에 서버 전용으로 등록되어 있는지 확인.
   - Supabase Dashboard: Authentication → URL Configuration(Site URL 및 Redirect URLs에 프로덕션 도메인 `/auth/callback` 포함 화이트리스트 등록) 및 `v002_briefing_feedback.sql`, `v003_ai_shared_cache.sql` 마이그레이션 적용 여부 확인.

---

## 5. 2차 전수 재감사 내역 (2026-12-12 — 대규모 기능 확장 이후)

신규 추가된 **Google OAuth (`/auth/callback`) · AI Prewarm Cron (`/api/cron/prewarm`) · Supabase L2 공용 캐시 (`ai_shared_cache`) · 지정학/기업개요 API (`/api/geopolitics`, `/api/stock/[ticker]/profile`) · DeepL 번역 · EU 공시 · 일본 신용잔고**를 포함한 전체 27개 API 라우트 + 인증 콜백을 재감사했습니다.

### 발견 및 패치 내역
1. **[High] `/api/cron/prewarm` Fail-Open 인증 및 타이밍 공격 방어** (`src/app/api/cron/prewarm/route.ts`):
   - **기존 문제**: `CRON_SECRET` 환경변수가 미설정된 경우 인증 없이 누구나 전체 LLM 워밍(`getMorningBriefing` + 지정학 전 국가)을 트리거할 수 있는 Fail-Open 구조였으며, 단순 문자열 비교(`!==`) 사용.
   - **조치**: `NODE_ENV === "production"`에서 `CRON_SECRET` 미설정 시 `503`으로 차단(Fail-Closed)하고, `node:crypto`의 `timingSafeEqual` 기반 상수 시간 비교(`isAuthorizedCronRequest`)로 교체.
2. **[Medium] `/auth/callback` Rate Limit · MFA(AAL2) 검증 · 리다이렉트 루프 차단** (`src/app/auth/callback/route.ts`):
   - **조치**: IP 기반 `rateLimit(20 req/min)` 추가, `/onboarding/login`·`/onboarding/verify-mfa`·`/auth/callback` 자기 참조 루프 차단, Google OAuth 직후 TOTP 2FA(`aal1 → aal2`) 계정은 `/onboarding/verify-mfa?next=...`로 즉시 분기.
3. **[Low] `signInWithGoogle` 다층 리다이렉트 검증 및 `profile` API `name` 길이 상한** (`src/lib/auth-context.tsx`, `src/app/api/stock/[ticker]/profile/route.ts`):
   - `signInWithGoogle` 내부에도 `sanitizeRedirectPath()` 적용.
   - `/api/stock/[ticker]/profile`의 `name` 쿼리 파라미터를 100자로 제한.
4. **신규 기능 안전성 확인 완료**:
   - `npm audit --omit=dev`: **0 vulnerabilities** 유지.
   - 27개 전체 API 라우트 `rateLimit` 적용 및 에러 마스킹(`error.message` 미노출) 확인.
   - `v003_ai_shared_cache.sql`: RLS 활성화 + `anon`/`authenticated` 정책 미부여로 서버 전용(`service_role`) 격리 확인.
   - `CompanyProfileCard`, `geopolitics/page.tsx`, `StockMultiSignalCard` 등 신규 외부 링크 전부 `safeExternalUrl()` 적용 및 `src/` 내 `dangerouslySetInnerHTML` **0건** 확인.
   - `eu-disclosures.ts`, `jp-margin.ts`, `news-translator.ts`(DeepL), `company-profile.ts` 외부 `fetch()` SSRF 없음 확인.
   - 회귀 테스트 보강: `tests/security-hardening.test.mjs`에 `cron/prewarm` fail-closed/`timingSafeEqual` 및 `auth/callback` rateLimit/sanitize/MFA 검증 추가.

---

## 6. 실전 서비스 수준 보안 강화 4종 패키지 적용 (2026-12-14)

1. **분산 Rate Limit (`@upstash/ratelimit` + `@upstash/redis`)**:
   - `src/lib/rate-limit.ts`에 `rateLimitDistributed()` 추가: `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` 설정 시 Redis 기반 전역 분산 차단 수행, 미설정(로컬) 또는 장애 시 인메모리 버킷으로 자동 폴백.
   - 전체 9개 POST API 라우트에 `rateLimitDistributed()` 적용.
2. **엄격한 API 입력 스키마 검증 (`zod`)**:
   - `src/lib/api-schemas.ts` 신설 및 8개 JSON POST API(`analyze`, `compare/analyze`, `valuation/interpret`, `feedback/briefing`, `live-prices`, `watchlist-summary`, `ipos/analyze`, `ipos/monthly-analysis`)에 `safeParse` 적용으로 비정상 타입·길이·형식 일괄 `400` 차단.
3. **CSRF Origin/Referer 검증 (`verifySameOrigin`)**:
   - `src/lib/security.ts`에 `verifySameOrigin()` 구현 (`sec-fetch-site: cross-site`, `Origin: null`, 호스트 불일치 `Origin`/`Referer` 차단).
   - `POST /api/account/delete`를 포함한 모든 상태 변경 POST API 라우트 9곳에 적용.
4. **서버 로그 PII/시크릿 마스킹 + 비밀번호 정책 강화**:
   - `src/lib/security.ts`에 `redactSecrets()` 추가 및 `maskApiError()` 서버 로그 출력에 적용(쿼리 내 API 키, `Bearer`/`DeepL-Auth-Key` 토큰, `sk-`/`AIza` 키, 이메일 마스킹).
   - `validatePasswordStrength()`(8자 이상 128자 이하, 영문자 + 숫자/특수문자 조합) 신설 및 회원가입([login/page.tsx](file:///c:/Users/홍준기/Desktop/nescio/src/app/onboarding/login/page.tsx))·비밀번호 변경([update-password/page.tsx](file:///c:/Users/홍준기/Desktop/nescio/src/app/onboarding/update-password/page.tsx))에 적용.
