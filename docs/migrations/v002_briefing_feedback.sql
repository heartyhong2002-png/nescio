-- ==========================================================================
-- Nescio 스키마 마이그레이션 v002: AI 브리핑 1클릭 피드백 테이블(briefing_feedback)
--
-- 목적: 사용자가 종목 AI 브리핑에 대해 '정확해요 / 사실과 달라요' 피드백과
--       간단한 사유(수치·가격 오류, 관련 없는 뉴스, 설명 부족)를 기록해
--       오분석 패턴을 정량적으로 추적한다.
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.briefing_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ticker text NOT NULL,
  stock_name text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  vote text NOT NULL CHECK (vote IN ('helpful', 'inaccurate')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS briefing_feedback_ticker_created_idx
  ON public.briefing_feedback (ticker, created_at DESC);

CREATE INDEX IF NOT EXISTS briefing_feedback_user_idx
  ON public.briefing_feedback (user_id, created_at DESC);

ALTER TABLE public.briefing_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "briefing_feedback: select own" ON public.briefing_feedback;
DROP POLICY IF EXISTS "briefing_feedback: insert own" ON public.briefing_feedback;

CREATE POLICY "briefing_feedback: select own" ON public.briefing_feedback
  FOR SELECT USING ((select auth.uid()) = user_id);

CREATE POLICY "briefing_feedback: insert own" ON public.briefing_feedback
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);
