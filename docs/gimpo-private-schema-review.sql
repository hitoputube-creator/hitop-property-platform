-- REVIEW ONLY. Apply separately after owner approval. No private data in public repository.
create table if not exists public.park_private_details (
  park_slug text primary key,
  detail jsonb not null check (jsonb_typeof(detail)='object'),
  updated_at timestamptz not null default now()
);
alter table public.park_private_details enable row level security;
revoke all on public.park_private_details from anon;
grant select,insert,update,delete on public.park_private_details to authenticated;
create policy park_private_details_admin on public.park_private_details for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
-- Insert reviewed administrator records privately via authorized Supabase SQL, never from GitHub.
