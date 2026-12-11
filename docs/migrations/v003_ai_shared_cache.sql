-- 공용 AI 응답 캐시 테이블 (서버리스 인스턴스 간 캐시 공유 및 SWR 가속용)
-- RLS를 활성화하고 anon/authenticated 정책을 두지 않아 서버 전용(service_role)만 접근 가능.

create table if not exists public.ai_shared_cache (
  cache_key text primary key,
  payload jsonb not null,
  expires_at timestamptz not null,
  stale_until timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_shared_cache_stale_until
  on public.ai_shared_cache (stale_until);

alter table public.ai_shared_cache enable row level security;
