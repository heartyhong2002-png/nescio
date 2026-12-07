# [AI 브리핑 세션 작업 지시서] 8개국 정부 정책 · 지도자 동향 · 정치 이슈 중립 심층 분석 API

> **역할**: 당신은 **Nescio 프로젝트의 AI 분석 엔진 전담 세션**입니다.  
> **목표**: 데이터·시세 세션(`docs/SESSION-DATA-GEOPOLITICS-PROMPT.md`)이 수집한 8개국 시장·뉴스 원천을 바탕으로, **제3자 관찰자 입장의 묵직하고 깊이감 있는 팩트 중심 브리핑 API**를 구축합니다.

---

## 0. 파일 소유권 및 톤앤매너 절대 원칙

- **생성 대상 파일 (본 세션 전용)**:
  - `src/lib/geopolitics-analyzer.ts` (신규)
  - `src/app/api/geopolitics/route.ts` (신규 — `GET /api/geopolitics?country=US` 또는 전체 요약)
  - `tests/geopolitics-analyzer.test.mjs` (신규)
- **건드리지 말아야 할 파일**:
  - `src/lib/geopolitics-types.ts`, `src/lib/geopolitics-data.ts` (데이터·시세 세션 담당 — 단, 아직 미생성 상태라면 `geopolitics-types.ts` 계약만 확인 후 연동)
  - `src/app/**` UI 페이지 및 `src/components/**` (품질·배포·UI 통합 세션 담당)

### ⚠️ 절대 준수 톤앤매너 & 저널리즘 원칙 (사용자 명시 요구사항)
1. **'쩐형' 캐릭터 말투 절대 금지**: 반말, 슬랭, 농담, 이모지 남발(`ㅋㅋ`, `존나` 등)을 일절 사용하지 마세요.
2. **제3자의 묵직하고 정제된 리포트 톤**: 국제경제연구소/글로벌 매크로 애널리스트가 작성한 격식 있고 깊이감 있는 한국어 보고서 어조(`~했습니다`, `~로 분석됩니다`, `~가 주요 변수입니다`)를 사용하세요.
3. **사실 기반(Fact-Only) · 출처 명시**:
   - 지도자 이름·직책·최근 행보는 **반드시 수집된 최신 기사(`GeopoliticsNewsItem[]`)에 근거해 서술**하고, LLM 자체 기억만으로 현직 지도자나 과거 정책을 추측·지어내지 마세요.
   - 모든 핵심 문장 또는 항목에는 근거 언론사/공식 기관 출처(예: `Reuters`, `Bloomberg`, `연합뉴스` 등)를 함께 표기하세요.
4. **정치적 중립성 · 균형 서술**:
   - 특정 지도자·정당·국가를 우호적/비판적으로 평가하거나 순위를 매기지 마세요.
   - 찬반이 갈리는 정책/정치 쟁점은 **"추진/옹호 측 논거 vs 우려/반대 측 시각"**을 제3자 시점에서 나란히 기술하고, 최종적으로 **글로벌 금융시장·환율·관련 산업에 미치는 구조적 파급 경로**만 냉정하게 정리하세요.

---

## 1. 세부 구현 명세

### ① 심층 분석 엔진 (`src/lib/geopolitics-analyzer.ts`)
- **입력**: `country: CountryKey`, `snapshot: GeopoliticsMarketSnapshot`, `news: GeopoliticsNewsItem[]`
- **출력 (`GeopoliticsBriefing`)**:
  - `country`: `CountryKey`
  - `headline`: 묵직한 1문장 핵심 요약
  - `marketOverview`: 현재 지수·환율·금리/원자재 흐름이 반영하는 시장 맥락 (2~3문장)
  - `governmentPolicies`: `Array<{ title: string; detail: string; affectedSectors: string[]; source: string }>` (정부 핵심 경제·산업·무역 정책 2~3건)
  - `leadershipAndPolitics`: `Array<{ actorOrIssue: string; statusSummary: string; balancedContext: string; source: string }>` (지도자·중앙은행 동향 및 주요 정치적 쟁점 2~3건 — 다각도 균형 서술)
  - `marketImpact`: 한국 증시 및 글로벌 주요 섹터(반도체, 2차전지, 에너지, 수출주, 환율 등)에 미치는 파급 경로 3줄 정리
  - `sources`: `Array<{ title: string; source: string; link: string; pubDate: string }>` (근거 기사 목록)
  - `generatedAt`: ISO timestamp
- **LLM 파이프라인 & 캐시**:
  - `resolveNvidiaModel` / `resolveGroqModel()` (`openai/gpt-oss-120b`) → `resolveGeminiModel()` (`gemini-3.5-flash`) → 무중단 룰베이스 폴백.
  - 60분 인메모리 캐시 (동일 국가 동시 요청 in-flight deduplication 포함).

### ② API 엔드포인트 (`src/app/api/geopolitics/route.ts`)
- `GET /api/geopolitics?country=US` (미지정 시 8개국 목록 요약 또는 기본 `US` 반환)
- **보안 규칙 준수 (기존 `src/lib/security.ts` 재사용 필수)**:
  - `rateLimit` 적용 (IP당 분당 15회)
  - `country` 화이트리스트 검증 (`US`, `CN`, `JP`, `EU`, `UK`, `IN`, `RU`, `KR` 외 400 반환)
  - `maskApiError()` 에러 마스킹 적용

---

## 2. 완료 기준 (Acceptance Criteria)

1. `tests/geopolitics-analyzer.test.mjs`를 작성해 룰베이스 폴백 구조, 출처 보존, 허용되지 않은 `country` 파라미터 400 차단, 캐시/중복 제거를 검증하세요.
2. 미국(`US`), 중국(`CN`), 일본(`JP`), 러시아(`RU`), 한국(`KR`) 대상 실제 API/분석 결과를 출력해 **"쩐형 말투 없이 묵직하고 중립적인 리포트 톤"**이 제대로 나오는지 확인하세요.
3. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` 전부 통과 후 `docs/HANDOFF.md` 상단에 API 스펙을 기록하세요.
