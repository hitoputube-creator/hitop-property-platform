-- REVIEW ONLY. Apply separately after owner approval. No private data in public repository.
create table if not exists public.park_private_details (
  park_slug text primary key,
  detail jsonb not null check (jsonb_typeof(detail)='object'),
  updated_at timestamptz not null default now()
);
alter table public.park_private_details enable row level security;
revoke all on public.park_private_details from anon;
grant select,insert,update,delete on public.park_private_details to authenticated;
drop policy if exists park_private_details_admin on public.park_private_details;
create policy park_private_details_admin on public.park_private_details for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
-- Insert reviewed administrator records privately via authorized Supabase SQL, never from GitHub.


-- The bucket must stay private. Only administrators can create scoped signed URLs or manage the images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('park-private-plans','park-private-plans',false,20000000,array['image/jpeg'])
on conflict (id) do nothing;
-- Existing unrelated Storage policies must be audited before deployment.
drop policy if exists gimpo_private_plan_admin on storage.objects;
create policy gimpo_private_plan_admin on storage.objects for all to authenticated
using (bucket_id='park-private-plans' and (select public.is_admin()))
with check (bucket_id='park-private-plans' and (select public.is_admin()));
-- Restrictive safeguard also blocks accidentally broad existing permissive policies for this bucket.
drop policy if exists gimpo_private_plan_boundary on storage.objects;
create policy gimpo_private_plan_boundary on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'park-private-plans' or (select public.is_admin()))
with check (bucket_id <> 'park-private-plans' or (select public.is_admin()));
-- Verify bucket public=false and non-admin requests denied before any asset upload.
