# [데이터 및 시세 세션 작업 지시서] 기업 로고 · CEO 인물 사진(Wikipedia) 수집 보강

> **역할**: 당신은 **Nescio 프로젝트의 데이터 백엔드 전담 세션**입니다.  
> **목표**: 화면·사용성 개선 세션의 '주린이 친숙화 리디자인'을 지원하기 위해, [`src/lib/company-profile.ts`](file:///c:/Users/홍준기/Desktop/nescio/src/lib/company-profile.ts)에 **CEO 공식 인물 사진(`ceoImageUrl`)** 및 **기업 공식 홈페이지 기반 로고 후보(`website` 보강)**를 안전하게 추가합니다.

---

## 0. 파일 소유권 및 안전 원칙

- **수정 대상 파일**:
  - `src/lib/company-profile-helpers.ts`
  - `src/lib/company-profile.ts`
  - `src/app/api/stock/[ticker]/profile/route.ts` (필요 시 응답 필드 유지 확인)
  - `tests/company-profile.test.mjs`
- **건드리지 말아야 할 파일**: `src/app/globals.css`, `src/app/**/page.tsx`, `src/components/**` (화면·사용성 개선 세션 담당)

---

## 1. 세부 구현 명세

### ① CEO 인물 사진(`ceoImageUrl`) 안전한 수집 (`Wikipedia REST Summary / MediaWiki API`)
1. `CompanyProfile` 타입에 선택 필드 `ceoImageUrl?: string | null;` 추가.
2. 기존 `company-profile.ts`에서 확보된 `ceo` 이름(예: `"이재용"`, `"Jensen Huang"`, `"Tim Cook"`, `"Toyoda Akio"` 등)이 있을 때:
   - 영문/국문 Wikipedia REST Summary API (`https://en.wikipedia.org/api/rest_v1/page/summary/{encodeURIComponent(ceoName)}` 또는 `ko.wikipedia.org`)를 타임아웃 3초로 조회해 `thumbnail.source` (`https://upload.wikimedia.org/...`)를 추출합니다.
   - **동명이인/오탐 방지 필수**:
     - 응답의 `description` 또는 `extract`에 `"CEO"`, `"business"`, `"executive"`, `"chairman"`, `"기업인"`, `"경영"`, `"회장"`, `"사장"` 또는 해당 회사명 키워드가 포함될 때만 `ceoImageUrl`을 채택하세요.
     - 조건에 맞지 않거나 SVG 아이콘/국기 이미지인 경우 `null`을 반환하세요(절대 엉뚱한 사람 얼굴을 띄우지 말 것).
   - `safeExternalUrl()` 또는 `https://` 검증을 통과한 URL만 반환하세요.
3. 기존 6시간/24시간 인메모리 캐시 및 `Promise.allSettled` 타임아웃 격리에 포함시켜, CEO 사진 조회 실패가 기업 프로필 전체 응답을 지연시키거나 깨뜨리지 않게 하세요.

### ② 공식 홈페이지(`website`) 커버리지 보강
- `CompanyLogo` 컴포넌트가 `website` 도메인을 기반으로 파비콘/로고를 그리므로, 대표 한국·미국·아시아 종목에 대해 `website`가 비어있는 경우 Yahoo `assetProfile.website` 또는 Wikipedia 인포박스/외부링크에서 빠짐없이 채워지도록 보강하세요.

---

## 2. 완료 기준 (Acceptance Criteria)

1. `005930`(삼성전자), `NVDA`(엔비디아), `AAPL`(애플), `TSLA`(테슬라), `7203.T`(도요타) 실측 호출 시 `ceoImageUrl`과 `website`가 정상 또는 안전한 `null`로 반환되는지 확인.
2. `tests/company-profile.test.mjs`에 동명이인 오탐 필터링 및 CEO 이미지 추출 단위 테스트 추가.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 `ceoImageUrl` 계약을 기록하세요.
