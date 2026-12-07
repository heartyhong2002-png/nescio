# [데이터 및 시세 세션 작업 지시서] 글로벌 8개국 정세 · 정책 · 거시지표 & 외신 수집 파이프라인

> **역할**: 당신은 **Nescio 프로젝트의 데이터 및 시세 백엔드 전담 세션**입니다.  
> **목표**: **미국 · 중국 · 일본 · EU · 영국 · 인도 · 러시아 · 한국 (8개국/권역)**의 시장 현황(대표지수·환율·핵심 원자재)과 **정부 정책 · 지도자 동향 · 주요 정치 이슈 뉴스**를 수집하는 데이터 계층을 구축합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **생성 대상 파일 (본 세션 전용)**:
  - `src/lib/geopolitics-types.ts` (신규 — 공용 인터페이스)
  - `src/lib/geopolitics-data.ts` (신규 — 8개국 시장 지표 + 국가별 정부·정책·지도자 뉴스 RSS 수집기)
  - `tests/geopolitics-data.test.mjs` (신규)
- **건드리지 말아야 할 파일**:
  - `src/lib/geopolitics-analyzer.ts`, `src/app/api/geopolitics/**` (AI 브리핑 세션 담당)
  - `src/app/**` UI 페이지 및 `src/components/**` (품질·배포·UI 통합 세션 담당)

---

## 1. 대상 8개국 및 실측 검증된 데이터 소스

컨트롤타워 사전 실측(2026-12-07)에서 확인된 Yahoo Finance 기준:

| 코드 | 국가/권역 | 대표 지수 티커 | 통화/환율 | 비고 |
| :---: | :--- | :--- | :--- | :--- |
| `US` | 🇺🇸 미국 | `^GSPC` (S&P 500), `^IXIC` (나스닥) | `KRW=X` / 수출입은행 `USD` | 10년물 국채 `^TNX` 병행 |
| `CN` | 🇨🇳 중국 | `000001.SS` (상해종합) | 수출입은행 `CNH` | 위안화·제조/부양책 |
| `JP` | 🇯🇵 일본 | `^N225` (니케이 225) | 수출입은행 `JPY(100)` | BOJ·엔화 변동 |
| `EU` | 🇪🇺 유럽연합 | `^STOXX50E` (Euro Stoxx 50) | `EURUSD=X`, 수출입은행 `EUR` | 실측 `6201.54 EUR` 정상 |
| `UK` | 🇬🇧 영국 | `^FTSE` (FTSE 100) | `GBPUSD=X`, 수출입은행 `GBP` | 실측 `10976.26 GBP` 정상 |
| `IN` | 🇮🇳 인도 | `^NSEI` (Nifty 50) | `INR=X` (`92.94 INR/USD`) | 실측 `25726.9 INR` 정상 |
| `RU` | 🇷🇺 러시아 | **Yahoo 지수 미제공** (`IMOEX.ME` undefined) | `RUB=X` (`83.005 RUB/USD`), 브렌트유 `BZ=F`, 천연가스 `NG=F` | **지수 칸은 `null` + "제재로 지수 피드 제한" 표기, 루블·에너지 지표 표시** |
| `KR` | 🇰🇷 한국 | 기존 `fetchDomesticMarketIndices()` (`코스피`, `코스닥`) | `KRW` | 국내 정책·금통위 |

---

## 2. 세부 구현 명세

### ① 공용 타입 (`src/lib/geopolitics-types.ts`)
- `CountryKey`: `"US" | "CN" | "JP" | "EU" | "UK" | "IN" | "RU" | "KR"`
- `GeopoliticsMarketSnapshot`: `{ indexName, indexValue, indexChangeRate, currency, fxLabel, fxValue, extraIndicatorLabel?, extraIndicatorValue?, feedNotice? }`
- `GeopoliticsNewsItem`: `{ title, link, pubDate, source, category: "policy" | "leader" | "economy", language }`
- `GeopoliticsBriefing`: AI 브리핑 세션이 채울 구조화 리포트 계약 (현황 요약, 정부 핵심 경제·산업 정책, 지도자 및 중앙은행 동향, 주요 정치·지정학 쟁점, 한국·글로벌 증시 파급 경로, 출처 목록).

### ② 8개국 시장 + 정책/지도자 뉴스 수집 (`src/lib/geopolitics-data.ts`)
1. **국가별 시장 스냅샷 (`fetchCountryMarketSnapshot(country)`)**:
   - `yahoo-finance2` (`new YahooFinance({ suppressNotices: ["yahooSurvey"] })`) + `exim.ts` 조합.
   - 5분 인메모리 캐시 + 4.5초 타임아웃 적용.
   - 러시아(`RU`)는 `IMOEX.ME`가 미제공이므로 임의 수치를 넣지 말고 `indexValue: null`, `feedNotice: "서방 금융 제재로 실시간 지수 피드가 제한되어 루블 환율과 에너지 지표를 기준으로 표시합니다."`, `extraIndicatorLabel: "브렌트유"`, `extraIndicatorValue`로 반환.
2. **국가별 정부 정책 · 지도자 · 정치 뉴스 수집 (`fetchCountryPoliticalNews(country)`)**:
   - Google News RSS(`hl=en-US` 외신 + `hl=ko` 국내 종합 보도) 및 기존 `local-media-feeds` 패턴을 활용해 국가별 3개 축 쿼리 병렬 수집:
     - **정부 경제/산업 정책** (관세, 보조금, 규제, 예산, 세제)
     - **지도자·중앙은행 동향** (백악관/대통령/총리, Fed·ECB·BOJ·PBOC·BOE·RBI·한은)
     - **주요 정치·지정학 이슈** (의회, 선거, 외교·제재, 공급망)
   - 제목 중복 제거 후 최신 12~15건 반환 (30분 인메모리 캐시).
   - **주의**: 반드시 원문 기사 제목과 `source`(언론사명)를 보존해 AI 브리핑 세션이 출처를 인용할 수 있게 하세요.

---

## 3. 완료 기준 (Acceptance Criteria)

1. `tests/geopolitics-data.test.mjs`를 작성해 8개국 메타 매핑, 러시아 지수 미제공 안전 폴백(`feedNotice`), 뉴스 중복 제거를 검증하세요.
2. 8개국 전체(`US`, `CN`, `JP`, `EU`, `UK`, `IN`, `RU`, `KR`) 스냅샷 및 뉴스 수집 실측 로그를 확인하세요.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 타입과 함수 시그니처를 기록하세요.
