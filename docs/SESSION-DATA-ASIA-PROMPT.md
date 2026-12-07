# [데이터 및 시세 세션 작업 지시서] 범아시아(동북아·동남아) 지수 · 환율 · 다차원 시그널 완성

> **역할**: 당신은 **Nescio 프로젝트의 데이터 및 시세 파이프라인 전담 세션**입니다.  
> **목표**: 이미 구축된 동북아(한국·일본·중국·홍콩·대만) + 동남아 5개국(싱가포르·베트남·인도네시아·태국·말레이시아) 개별 주식 데이터에 맞춰 **홈 화면 동남아 지수, 동남아 통화 환율 보완, 6대 시그널 호환성**을 완성합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **수정 대상 파일**:
  - `src/lib/overseas-indices.ts`
  - `src/lib/types.ts` (`MarketIndex["name"]` 확장)
  - `src/lib/exim.ts`, `src/lib/exchange-rate-constants.ts` (필요 시)
  - `src/lib/stock-signals.ts` (동남아 티커 호환성 점검·보강)
  - `tests/overseas-stocks.test.mjs` (또는 지수/시그널 신규 테스트)
- **건드리지 말아야 할 파일**:
  - `src/lib/news-translator.ts`, `src/lib/news-preprocessor.ts`, `src/app/api/analyze/route.ts` (AI 브리핑 세션 담당)
  - `src/app/page.tsx` UI 레이아웃 (품질·배포 세션 또는 UI 통합 시 반영 — 단, `MarketIndex.name` 추가에 따른 기존 타입 호환성만 깨지지 않게 유지)

---

## 1. 세부 구현 명세

### ① 동남아 대표 지수 수집 추가 (`src/lib/overseas-indices.ts`, `src/lib/types.ts`)
1. `src/lib/types.ts`:
   - `MarketIndex["name"]`에 `"싱가포르STI" | "인도네시아IDX" | "태국SET" | "말레이시아KLCI"` (또는 일관된 한글명) 추가.
2. `src/lib/overseas-indices.ts`:
   - 기존 동북아 4개 지수(`^N225`, `000001.SS`, `399001.SZ`, `^TWII`)와 동일한 병렬·타임아웃(4.5초)·부분 실패 격리 구조로 동남아 4개 지수 추가:
     - 싱가포르 STI (`^STI`)
     - 인도네시아 IDX (`^JKSE`)
     - 태국 SET (`^SET.BK`)
     - 말레이시아 KLCI (`^KLSE`)
   - *(베트남 VN지수는 Yahoo Finance에서 지원 여부를 실측 확인해 정상 조회 시에만 포함하고, 불안정하면 제외하세요.)*

### ② 동남아 5개국 통화 환율 연동 점검 (`src/lib/exim.ts`, `src/lib/exchange-rate-constants.ts`)
1. 한국수출입은행 `EXIM_AUTH_KEY` 실제 응답에서 동남아 5개국 통화(`SGD`, `VND`, `IDR`, `THB`, `MYR`) 중 어떤 통화가 내려오고 어떤 통화가 빠지는지 실측 확인하세요.
2. 수출입은행에 없는 통화(예: `VND` 등)나 `100단위` 통화(`IDR(100)` 등) 처리가 어색하지 않은지 점검하고, 필요 시 `fetchOverseasFxFallback` 또는 Yahoo 환율(`SGDKRW=X`, `VNDKRW=X` 등) 보조 매핑 전략을 정리/구현하세요.

### ③ 6대 다차원 시그널(`src/lib/stock-signals.ts`) 동남아 티커 호환성 검증
1. `D05.SI`, `VIC.VN`, `BBCA.JK`, `PTT.BK`, `1155.KL` 티커로 `fetchStockMultiSignals` (또는 `/api/stock/[ticker]/signals`) 실행 시:
   - `overseasFlow` (기관/내부자 비중, 20일 평균 대비 거래량), `technical`(RSI/이평선/볼린저), `valuation`, `overheat` 등이 `NaN`이나 예외 없이 정상 산출되는지 실측 검증.
   - `quoteSummary` 일부 모듈이 비어있는 동남아 종목에서도 graceful하게 `null`로 떨어지고 나머지 시그널이 살아남도록 보강.

---

## 2. 완료 기준 (Acceptance Criteria)

1. 동남아 4개 지수(`^STI`, `^JKSE`, `^SET.BK`, `^KLSE`) 및 동남아 5개 대표 종목 시그널 실측 확인.
2. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과.
3. 변경 파일 및 `MarketIndex` 타입 확장 내역을 `docs/HANDOFF.md` 상단에 기록하여 품질·배포 세션이 홈 화면 UI에 바로 연결할 수 있게 인계하세요.
