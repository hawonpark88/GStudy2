-- =====================================================================
-- GStudy 과목별 게임의 복습 목록
--   틀린 문제를 회원마다 저장합니다. 본인 것만 보고, 더하고, 지울 수 있습니다.
-- =====================================================================
begin;

create table if not exists public.quiz_reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject text not null check (subject in ('eng','math','kor','sci')),
  label text not null check (char_length(label) between 1 and 60),
  qkey text not null check (char_length(qkey) between 1 and 40),
  question jsonb not null check (jsonb_typeof(question) = 'object' and pg_column_size(question) < 8000),
  created_at timestamptz not null default now(),
  unique (user_id, qkey)
);
create index if not exists quiz_reviews_user_idx on public.quiz_reviews (user_id, id desc);
alter table public.quiz_reviews enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'quiz_reviews' and policyname = 'quiz_reviews_own') then
    create policy quiz_reviews_own on public.quiz_reviews for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
  end if;
end $$;
revoke all on public.quiz_reviews from public, anon, authenticated;
grant select, delete, insert (subject, label, qkey, question) on public.quiz_reviews to authenticated;

notify pgrst, 'reload schema';
commit;
