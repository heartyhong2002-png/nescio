-- 1:1 버그·개선 제보함 테이블
-- 보안 원칙:
-- - anon(비로그인) 직접 SELECT/INSERT/UPDATE/DELETE 전면 차단 (비로그인 연락처 노출 방지)
-- - authenticated(로그인) 사용자는 본인 글(user_id = auth.uid())만 SELECT/DELETE 가능
-- - 비로그인 작성 및 관리자 조회·답변·상태 변경은 서버 API(/api/feedback/posts)가 service_role로 검증 후 수행

CREATE TABLE IF NOT EXISTS public.feedback_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  is_guest BOOLEAN NOT NULL DEFAULT true,
  author_email TEXT NULL,
  contact_type TEXT NULL CHECK (contact_type IS NULL OR contact_type IN ('phone', 'kakao', 'google')),
  contact_value TEXT NULL,
  category TEXT NOT NULL DEFAULT 'bug' CHECK (category IN ('bug', 'data', 'feature', 'other')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  page_path TEXT NULL,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'in_progress', 'resolved')),
  admin_reply TEXT NULL,
  replied_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feedback_posts_created_at_idx ON public.feedback_posts (created_at DESC);
CREATE INDEX IF NOT EXISTS feedback_posts_user_id_idx ON public.feedback_posts (user_id);

ALTER TABLE public.feedback_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "feedback_posts_select_own"
  ON public.feedback_posts
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "feedback_posts_delete_own"
  ON public.feedback_posts
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);
