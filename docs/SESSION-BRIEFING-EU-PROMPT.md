# [AI 브리핑 세션 작업 지시서] 유럽 증시 다국어 뉴스 · 애널리스트 컨센서스 · AI 브리핑 구축

> **역할**: 당신은 **Nescio 프로젝트의 AI 브리핑 및 유럽 컨센서스 전담 세션**입니다.  
> **목표**: 유럽 5대 거래소(`.L`, `.DE`, `.PA`, `.AS`, `.SW`) 종목에 대해 **영문·현지어 뉴스 수집, Yahoo `quoteSummary` 컨센서스(영국 `GBp` 목표가 보정 포함), AI 원인 분석 브리핑**을 구축합니다.

---

## 0. 파일 소유권 및 충돌 방지 규칙

- **수정 대상 파일**:
  - `src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`, `src/lib/news-translator.ts`
  - `src/app/api/stock/[ticker]/consensus/route.ts`, `src/lib/consensus-analyzer.ts`
  - `src/app/api/analyze/route.ts`
  - `tests/overseas-briefing.test.mjs`
- **건드리지 말아야 할 파일**:
  - `src/lib/overseas-indices.ts`, `src/lib/overseas-stocks.ts`, `src/lib/overseas-signals.ts`, `src/lib/types.ts`, `src/lib/format.ts` (데이터·시세 세션 담당)
  - `src/app/**/page.tsx`, `src/app/globals.css`, `src/components/**` (UI 통합 / 리디자인 세션 담당)

---

## 1. 세부 구현 명세

### ① 유럽 종목 다국어 뉴스 수집 (`src/lib/overseas-news-helpers.ts`, `src/lib/news-sources.ts`)
1. `GLOBAL_NAME_MAP` & `LOCAL_NAME_MAP` 확장:
   - 영국(`AZN.L` → `"AstraZeneca"`, `SHEL.L` → `"Shell"`), 독일(`SAP.DE` → `"SAP"`, `SIE.DE` → `"Siemens"`), 프랑스(`MC.PA` → `"LVMH"`, `RMS.PA` → `"Hermes"`, `OR.PA` → `"L'Oreal"`), 네덜란드(`ASML.AS` → `"ASML"`), 스위스(`NESN.SW` → `"Nestle"`, `NOVN.SW` → `"Novartis"`) 등 대표주 등록.
2. 국가별 Google News RSS 로케일 추가 (`extractLocalNewsConfig`):
   - `.L` (영국): `hl=en-GB&gl=GB&ceid=GB:en` (`language: "en"`)
   - `.DE` (독일): `hl=de&gl=DE&ceid=DE:de` (`language: "de"`)
   - `.PA` (프랑스): `hl=fr&gl=FR&ceid=FR:fr` (`language: "fr"`)
   - `.AS` (네덜란드): `hl=nl&gl=NL&ceid=NL:nl` (`language: "nl"` 또는 `en`)
   - `.SW` (스위스): `hl=de-CH&gl=CH&ceid=CH:de` (`language: "de"`)
3. `news-translator.ts`의 `NewsLanguage` 및 `needsKoreanTranslation`에 독일어(`de`)·프랑스어(`fr`)·네덜란드어(`nl`) 및 유럽 통화(`EUR 유로`, `GBP 파운드`, `CHF 스위스프랑`)의 `'원'` 오역 차단 규칙을 점검·보완하세요.

### ② 유럽 애널리스트 컨센서스 & 영국 `GBp` 목표가 보정 (`/api/stock/[ticker]/consensus`)
*(컨트롤타워 실측 주의사항: `AZN.L`의 `quoteSummary.financialData`에서 `currentPrice: 14568`, `targetMeanPrice: 16486.68`처럼 영국 종목은 목표가도 펜스(`GBp`) 단위로 반환됩니다!)*
1. `/api/stock/[ticker]/consensus`에서 유럽 티커(`.L`, `.DE`, `.PA`, `.AS`, `.SW`) 요청 시 `quoteSummary`의 `financialData`, `recommendationTrend`, `upgradeDowngradeHistory`를 조회합니다.
2. **영국 `.L` 종목 목표가 보정**:
   - `yahooFinance.quote(ticker)`의 `currency`가 `"GBp"` 또는 `"GBX"`이거나, `currentPrice`가 `regularMarketPrice / 100`과 일치할 때 **`targetMeanPrice`, `targetHighPrice`, `targetLowPrice`, `currentPrice`를 `/ 100` 하여 `GBP`(파운드) 기준으로 정규화**하세요. (이 보정이 빠지면 목표가가 실제 파운드 가격보다 100배 높게 표시됩니다!)

### ③ 유럽 주식 AI 원인 분석 (`/api/analyze/route.ts`)
1. `OVERSEAS_MARKET_META`에 `LSE`(`GBP 파운드`), `XETRA`(`EUR 유로`), `PAR`(`EUR 유로`), `AMS`(`EUR 유로`), `SIX`(`CHF 스위스프랑`) 추가.
2. 1단계 프롬프트에 유럽 현지어(`de`/`fr`/`nl`) 기사 해석 및 원/유로(`EUR`) · 원/파운드(`GBP`) 환율 맥락을 반영하세요.

---

## 2. 완료 기준 (Acceptance Criteria)

1. `AZN.L`, `SAP.DE`, `MC.PA`, `ASML.AS`, `NESN.SW` 대상 뉴스 수집·번역, `/api/stock/[ticker]/consensus` (`AZN.L` 목표가 파운드 단위 보정 확인!), `/api/analyze` 실측 확인.
2. `tests/overseas-briefing.test.mjs`에 유럽 로케일 뉴스 쿼리 및 `GBp` 목표가 정규화 단위 테스트 추가.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 기록하세요.
