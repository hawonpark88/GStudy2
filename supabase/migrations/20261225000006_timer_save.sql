-- =====================================================================
-- GStudy 타이머 '기록 저장하기'
--   일시정지한 시간은 임시 보관함(study_unsaved)에 두고, 저장을 눌렀을 때만 공부 기록(study_sessions)이 됩니다.
--   시작·종료 시각은 지금처럼 모두 서버 시계로 정합니다. 이미 저장된 공부 기록과 XP는 변경하지 않습니다.
--   20261225000005_weekly_challenges.sql 다음에 실행합니다. 여러 번 실행해도 안전합니다.
-- =====================================================================
begin;

create table if not exists public.study_unsaved (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  check (ended_at > started_at)
);
create index if not exists study_unsaved_user_idx on public.study_unsaved (user_id, started_at);
alter table public.study_unsaved enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'study_unsaved' and policyname = 'study_unsaved_own') then
    create policy study_unsaved_own on public.study_unsaved for select to authenticated using (user_id = (select auth.uid()));
  end if;
end $$;
revoke all on public.study_unsaved from public, anon, authenticated;
grant select on public.study_unsaved to authenticated;

-- 기존 검사 함수 두 개: 규칙은 그대로이고, 아래 timer_save()가 옮길 때만 보관해 둔 서버 시각을 그대로 씁니다.
-- gstudy.saving 값은 timer_save() 안에서만 켜지며, 화면에서 직접 켤 방법은 없습니다.
create or replace function public.validate_study_session_insert() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    raise exception '로그인이 필요합니다.';
  end if;
  new.subject := pg_catalog.btrim(new.subject);
  if new.subject is null or new.subject = '' then
    raise exception '과목을 입력해 주세요.';
  end if;
  if pg_catalog.current_setting('gstudy.saving', true) is distinct from 'on' then
    new.started_at := pg_catalog.clock_timestamp();
  end if;
  new.ended_at := null;
  new.duration_seconds := 0;
  return new;
end $$;

create or replace function public.validate_study_session_update() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if old.ended_at is not null then
    raise exception '이미 종료된 공부 기록입니다.';
  end if;
  if new.user_id is distinct from old.user_id
     or new.subject is distinct from old.subject
     or new.started_at is distinct from old.started_at then
    raise exception '공부 기록의 기본 정보는 변경할 수 없습니다.';
  end if;
  if new.ended_at is null then
    raise exception '공부 종료 시간이 필요합니다.';
  end if;
  if pg_catalog.current_setting('gstudy.saving', true) is distinct from 'on' then
    new.ended_at := pg_catalog.clock_timestamp();
  end if;
  new.duration_seconds := greatest(0, extract(epoch from (new.ended_at - old.started_at)));
  return new;
end $$;

-- 일시정지: 진행 중인 공부를 임시 보관함으로 옮깁니다.
create or replace function public.timer_pause() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  perform pg_advisory_xact_lock(hashtextextended('timer:' || me, 0));
  with stopped as (delete from public.study_sessions where user_id = me and ended_at is null returning subject, started_at)
  insert into public.study_unsaved (user_id, subject, started_at, ended_at)
    select me, subject, started_at, clock_timestamp() from stopped where clock_timestamp() > started_at;
end $$;

-- 기록 저장하기: 진행 중이면 멈추고, 보관해 둔 시간을 모두 공부 기록으로 옮깁니다. 업적과 주간 도전도 이때 확인됩니다.
create or replace function public.timer_save() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); r record; new_id uuid;
begin
  perform public.timer_pause();
  perform set_config('gstudy.saving', 'on', true);
  for r in with moved as (delete from public.study_unsaved where user_id = me returning *) select * from moved order by started_at loop
    insert into public.study_sessions (user_id, subject, started_at, duration_seconds)
      values (me, r.subject, r.started_at, 0) returning id into new_id;
    update public.study_sessions set ended_at = r.ended_at where id = new_id;
    if public.gs_week(r.started_at) < public.gs_week(now()) then
      perform public.gs_check_goal(me, public.gs_week(r.started_at));
    end if;
  end loop;
  perform set_config('gstudy.saving', 'off', true);
end $$;

-- 초기화: 저장하지 않은 시간만 지웁니다. 저장한 공부 기록은 지우지 않습니다.
create or replace function public.timer_discard() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  perform pg_advisory_xact_lock(hashtextextended('timer:' || me, 0));
  delete from public.study_sessions where user_id = me and ended_at is null;
  delete from public.study_unsaved where user_id = me;
end $$;

revoke all on function public.timer_pause(), public.timer_save(), public.timer_discard() from public, anon, authenticated;
grant execute on function public.timer_pause(), public.timer_save(), public.timer_discard() to authenticated;

notify pgrst, 'reload schema';
commit;
