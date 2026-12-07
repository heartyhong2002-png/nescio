# [AI 브리핑 세션 작업 지시서] 동북아·동남아 다국어 뉴스 번역 품질 및 AI 브리핑 고도화

> **역할**: 당신은 **Nescio 프로젝트의 AI 브리핑 및 다국어 뉴스 전담 세션**입니다.  
> **목표**: 동북아(일본·중국·홍콩·대만) + 동남아 5개국(싱가포르·베트남·인도네시아·태국·말레이시아) 주식의 **다국어 뉴스 번역 정확도, 오역 차단, 실전 AI 브리핑 자연스러움**을 검증하고 고도화합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **수정 대상 파일**:
  - `src/lib/news-translator.ts`
  - `src/lib/news-preprocessor.ts`
  - `src/lib/overseas-news-helpers.ts`
  - `src/lib/consensus-analyzer.ts`
  - `src/app/api/analyze/route.ts`
  - `tests/news-preprocessor.test.mjs`, `tests/overseas-news-local.test.mjs`, `tests/overseas-briefing.test.mjs`
- **건드리지 말아야 할 파일**:
  - `src/lib/overseas-indices.ts`, `src/lib/exim.ts`, `src/lib/stock-signals.ts` (데이터·시세 세션 담당)
  - `src/app/page.tsx` (품질·배포 세션 담당)

---

## 1. 세부 구현 명세

### ① 동남아 언어 지원 보강 (`src/lib/news-translator.ts`)
1. **번역 대상 판별 정규식 보완**:
   - `needsKoreanTranslation`의 폴백 정규식(`line 48`)에 현재 영문/일본어/중국어 범위만 포함되어 있어, `language` 필드가 누락된 **태국어(`\u0E00-\u0E7F`)** 및 **베트남어 성조 문자(`\u00C0-\u024F\u1E00-\u1EFF`)** 기사가 번역 대상에서 누락될 수 있습니다. 이를 포함하도록 보완하세요.
2. **동남아 통화·수치 오역 방어 (`isSaneKoreanTranslation`)**:
   - 기존 일본 `億円 -> 억원` 오역 차단에 더해, 동남아 대형 수치 통화(`VND 동`, `IDR 루피아`, `THB 바트`, `SGD 싱가포르달러`, `MYR 링깃`)가 한국 `원`으로 잘못 번역되거나 단위가 왜곡되는 패턴이 있는지 점검하고 방어 규칙을 추가하세요.
3. **금융 번역 프롬프트 강화**:
   - `news-translator.ts` 시스템 프롬프트에 베트남어(cổ phiếu, lợi nhuận, doanh thu 등)·인도네시아어(saham, laba 등)·태국어(หุ้น, กำไร 등) 증시 용어 자연스러운 한국어 의역 가이드를 보강하세요.

### ② 동북아 + 동남아 실전 뉴스 수집·전처리 랭킹 검증
1. 실제 종목(`7203.T`, `2330.TW`, `300750.SZ`, `D05.SI`, `VIC.VN`, `BBCA.JK`, `PTT.BK`, `1155.KL`)으로 `getNewsMultiSource`와 `preprocessAndRankNews`를 실측 실행해:
   - 동남아 종목의 Google News RSS / Yahoo 뉴스가 최소 5건 이상 정상 수집되는지 확인.
   - 무관한 잡음 기사(예: 태국 `PTT`나 베트남 `VIC` 약어와 겹치는 무관 기사)가 `preprocessAndRankNews`에서 걸러지는지 확인하고, 필요 시 `overseas-news-helpers.ts`의 검색 쿼리(예: `"PTT" OR "PTT.BK" OR "ปตท"`)를 정밀화하세요.

### ③ `/api/analyze` & `/api/stock/[ticker]/consensus` 실전 AI 브리핑 퀄리티 점검
1. `VND`(베트남 동, 200,000단위), `IDR`(인도네시아 루피아, 5,000단위) 등 단위가 큰 통화를 프롬프트에 전달할 때 1단계·2단계 LLM이 한국 `원`과 혼동하지 않도록 `buildRawAnalysisPrompt` 통화 표기 지침을 재확인하세요.
2. `consensus-analyzer.ts`의 해외 컨센서스 요약이 `SGD`, `VND`, `IDR`, `THB`, `MYR` 통화 단위에서도 어색함 없이 생성되는지 검증하세요.

---

## 2. 완료 기준 (Acceptance Criteria)

1. `tests/` 내 기존 테스트 + 동남아 번역/쿼리 단위 테스트 추가 후 전부 통과.
2. 실제 동남아 2~3개 종목(예: `VIC.VN`, `D05.SI`, `PTT.BK`)에 대한 뉴스 수집 → 배치 번역 → 전처리 실측 로그 확인.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과.
4. 개선 내용 및 실측 결과를 `docs/HANDOFF.md` 상단에 기록하세요.
