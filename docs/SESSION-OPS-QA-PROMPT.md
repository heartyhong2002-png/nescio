# [품질 및 배포 세션 작업 지시서] 범아시아 시장 통합 UI · E2E 회귀 검증 · 운영 배포 점검

> **역할**: 당신은 **Nescio 프로젝트의 품질(QA) 및 배포 전담 세션**입니다.  
> **목표**: 데이터·시세 세션과 AI 브리핑 세션의 변경 사항을 최종 검수하고, **홈 화면 동남아 지수 UI 통합, 전 아시아 종목 E2E 스모크 테스트, 운영 DB 마이그레이션 및 Vercel 배포 상태**를 확인·마무리합니다.

---

## 0. 작업 순서 (권장)

- 데이터·시세 세션(`docs/SESSION-DATA-ASIA-PROMPT.md`)과 AI 브리핑 세션(`docs/SESSION-BRIEFING-ASIA-PROMPT.md`)의 작업이 커밋/반영된 직후에 실행하는 것이 가장 좋습니다.
- 작업 시작 전 반드시 `git status`, `git pull` 또는 최근 커밋 로그를 확인하세요.

---

## 1. 세부 검증 및 작업 명세

### ① 홈 화면 동남아 지수 UI 통합 (`src/app/page.tsx`)
1. `overseas-indices.ts`가 동남아 지수(`싱가포르STI`, `인도네시아IDX`, `태국SET`, `말레이시아KLCI`)를 반환하도록 확장되었다면, `src/app/page.tsx`의 `ASIA_ORDER` 및 국가/국기/약칭 매핑에 동남아 4개 지수를 추가하세요:
   - 🇸🇬 싱가포르 (`STI`), 🇮🇩 인도네시아 (`IDX`), 🇹🇭 태국 (`SET`), 🇲🇾 말레이시아 (`KLCI`)
2. 모바일 가로 스크롤 및 데스크톱 그리드에서 8개 아시아 지수(동북아 4 + 동남아 4)가 줄바꿈이나 카드 찌그러짐 없이 깔끔하게 표시되는지 확인하세요.

### ② 범아시아 E2E 스모크 테스트 (로컬 프로덕션 서버 `npm run start`)
`npm run build` 후 `npm run start`로 로컬 프로덕션 서버를 띄운 뒤, 권역별 대표 종목에 대해 실제 HTTP 엔드포인트를 검증하세요:
- **한국**: `005930` (삼성전자)
- **동북아**: `7203.T` (도요타), `300750.SZ` (CATL), `0700.HK` (텐센트), `2330.TW` (TSMC)
- **동남아**: `D05.SI` (DBS), `VIC.VN` (빈그룹), `BBCA.JK` (BCA), `PTT.BK` (PTT), `1155.KL` (메이뱅크)
- 점검 엔드포인트:
  1. `GET /api/market-indices?phase=indices` (국내 + 동북아 + 동남아 지수 수신)
  2. `GET /api/price-summary?ticker=...` (현지 통화 및 시세 정상 여부)
  3. `GET /api/price-history?ticker=...&range=1개월` (차트 포인트 생성 여부)
  4. `GET /api/valuation?ticker=...` (PER/PBR/배당/시총 정상 여부)
  5. `GET /api/stock/[ticker]/consensus` & `/signals` (오류 없이 응답 여부)

### ③ 운영 보안 · DB · 배포 체크리스트
1. **DB 마이그레이션 확인**: `docs/migrations/v002_briefing_feedback.sql`이 실제 Supabase 운영 DB에 적용되어 `/api/feedback/briefing`이 500 오류 없이 동작하는지 확인(미적용 시 사용자에게 안내).
2. **Vercel 환경변수 & 배포 상태 점검**:
   - 필수 키(`NVIDIA_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `KRX_AUTH_KEY`, `KIS_APP_KEY/SECRET`, `DART_API_KEY`, `EXIM_AUTH_KEY`, `NAVER_*`, `SUPABASE_*`) 및 Node.js LTS 런타임 일치 여부 확인.
3. **최종 문서 동기화**:
   - `README.md` 및 `docs/HANDOFF.md`가 현재 범아시아 10개국(한국+동북아4+동남아5) 지원 상태로 최신화되어 있는지 점검 및 갱신.

---

## 2. 완료 기준 (Acceptance Criteria)

1. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 4대 게이트 오류·경고 0건 통과.
2. 위 대표 종목 스모크 테스트에서 500/502 에러가 0건일 것.
3. 모든 변경 사항 `main` 커밋·푸시 후, 남은 운영 확인 항목(예: Supabase SQL 적용, Vercel 프로덕션 확인)을 짧고 명확하게 보고하세요.
