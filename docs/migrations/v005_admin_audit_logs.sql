-- 관리자 감사 로그 (Append-Only)
-- 관리자 전용 페이지(/admin) 및 관리자 API(/api/admin/*, /api/feedback/posts PATCH/DELETE)에서
-- 수행한 변경 작업을 기록합니다.
--
-- 보안 원칙:
-- - RLS를 활성화하되 anon/authenticated 역할에는 정책을 부여하지 않아
--   일반 사용자가 감사 로그를 열람/수정/삭제할 수 없도록 차단합니다.
-- - 서버 전용 service_role(createAdminClient)로만 INSERT/SELECT 합니다.

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  actor_email text,
  action text not null,
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created_at
  on public.admin_audit_logs (created_at desc);

create index if not exists idx_admin_audit_logs_action
  on public.admin_audit_logs (action, created_at desc);

alter table public.admin_audit_logs enable row level security;

revoke all on table public.admin_audit_logs from anon, authenticated;
