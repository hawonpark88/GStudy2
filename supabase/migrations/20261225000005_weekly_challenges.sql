-- =====================================================================
-- GStudy 주간 도전
--   매주 월요일 0시(한국 시간)에 새 도전 3개로 바뀝니다. 모든 회원의 도전이 같습니다.
--   성공하면 XP를 한 번만 줍니다. (쉬움 100 · 보통 200 · 어려움 300)
--   기존 테이블, 출석/업적 함수, 이미 받은 XP는 변경하지 않습니다.
--   20261225000001_goals_and_achievements.sql 다음에 실행합니다. 여러 번 실행해도 안전합니다.
-- =====================================================================
begin;

-- 네 가지 묶음이 한 주씩 돌아가며 나옵니다. goal의 단위는 시간이면 초, 나머지는 개수입니다.
create or replace function public.gs_weekly_set(p_week date) returns table (level text, xp int, metric text, goal numeric, title text)
language sql immutable set search_path = public, pg_temp as $$
  select v.level, case v.level when 'easy' then 100 when 'medium' then 200 else 300 end, v.metric, v.goal, v.title
  from (values
    (0, 'easy', 'attendance', 4, '4일 출석하기'),
    (0, 'medium', 'subjects', 3, '3과목을 10분 이상씩 공부하기'),
    (0, 'hard', 'long_days', 5, '5일 동안 30분 이상 공부하기'),
    (1, 'easy', 'total', 7200, '모두 합쳐 2시간 공부하기'),
    (1, 'medium', 'longest', 3600, '한 번에 1시간 이상 공부하기'),
    (1, 'hard', 'days', 7, '7일 모두 10분 이상 공부하기'),
    (2, 'easy', 'days', 3, '3일 동안 10분 이상 공부하기'),
    (2, 'medium', 'total', 18000, '모두 합쳐 5시간 공부하기'),
    (2, 'hard', 'best_day', 10800, '하루에 3시간 이상 공부하기'),
    (3, 'easy', 'subjects', 2, '2과목을 10분 이상씩 공부하기'),
    (3, 'medium', 'days', 5, '5일 동안 10분 이상 공부하기'),
    (3, 'hard', 'total', 36000, '모두 합쳐 10시간 공부하기')
  ) v(slot, level, metric, goal, title)
  where v.slot = ((p_week - date '2026-01-05') / 7) % 4
$$;

-- 그 주의 진행 상황. 완료된 공부만 세고, 주를 넘긴 공부는 그 주에 한 만큼만 셉니다.
create or replace function public.gs_weekly_progress(p_user uuid, p_week date) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with days as materialized (select day, seconds from public.gs_study_days(p_user) where day >= p_week and day < p_week + 7),
  spans as (select subject, extract(epoch from least(ended_at, (p_week + 7)::timestamp at time zone 'Asia/Seoul')
        - greatest(started_at, p_week::timestamp at time zone 'Asia/Seoul')) as seconds
    from public.study_sessions
    where user_id = p_user and ended_at > started_at
      and ended_at > p_week::timestamp at time zone 'Asia/Seoul' and started_at < (p_week + 7)::timestamp at time zone 'Asia/Seoul')
  select jsonb_build_object(
    'total', (select floor(coalesce(sum(seconds), 0)) from days),
    'days', (select count(*) from days where seconds >= 600),
    'long_days', (select count(*) from days where seconds >= 1800),
    'best_day', (select floor(coalesce(max(seconds), 0)) from days),
    'longest', (select floor(coalesce(max(seconds), 0)) from spans),
    'subjects', (select count(*) from (select 1 from spans group by subject having sum(seconds) >= 600) s),
    -- 출석 XP가 실제로 지급된 날만 셉니다. 출석 XP는 그날 출석했을 때만 지급됩니다.
    'attendance', (select count(distinct metadata->>'attendance_date') from public.xp_ledger
        where user_id = p_user and source_type = 'attendance' and metadata->>'attendance_date' between p_week::text and (p_week + 6)::text))
$$;

-- 성공한 도전의 XP를 줍니다. 같은 주의 같은 도전은 한 번만 지급합니다.
create or replace function public.gs_weekly_award(p_user uuid, p_week date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb := public.gs_weekly_progress(p_user, p_week);
begin
  insert into public.xp_ledger (user_id, amount, source_type, idempotency_key, description, metadata)
    select p_user, s.xp, 'weekly_challenge', 'weekly:' || p_week || ':' || s.level, '주간 도전: ' || s.title,
      jsonb_build_object('week_start', p_week, 'level', s.level, 'metric', s.metric, 'metric_value', m->s.metric)
    from public.gs_weekly_set(p_week) s where (m->>s.metric)::numeric >= s.goal
    on conflict (user_id, idempotency_key) do nothing;
end $$;

-- 공부를 마치거나 출석하면 확인합니다. 여기서 오류가 나도 공부 기록과 출석 저장은 막지 않습니다.
create or replace function public.gs_weekly_study() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if public.gs_week(new.started_at) <> public.gs_week(new.ended_at) then
      perform public.gs_weekly_award(new.user_id, public.gs_week(new.started_at));
    end if;
    perform public.gs_weekly_award(new.user_id, public.gs_week(new.ended_at));
  exception when others then
    raise warning 'gs_weekly_study: %', sqlerrm;
  end;
  return null;
end $$;
create or replace trigger gs_weekly_study after update of ended_at on public.study_sessions
  for each row when (old.ended_at is null and new.ended_at is not null) execute function public.gs_weekly_study();

create or replace function public.gs_weekly_attendance() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    perform public.gs_weekly_award(new.user_id, public.gs_week(now()));
  exception when others then
    raise warning 'gs_weekly_attendance: %', sqlerrm;
  end;
  return null;
end $$;
-- 트리거는 이름 순서로 실행되므로 기존 attendance_xp_trigger가 출석 XP를 준 다음에 실행됩니다.
create or replace trigger gs_weekly_attendance after insert on public.attendance
  for each row execute function public.gs_weekly_attendance();

-- 화면에서 부르는 함수: 이번 주 도전 3개와 진행 상황
create or replace function public.my_weekly_challenges() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); wk date := public.gs_week(now()); m jsonb;
begin
  perform public.gs_weekly_award(me, wk);
  m := public.gs_weekly_progress(me, wk);
  return jsonb_build_object('week_start', wk,
    'days_left', wk + 7 - (now() at time zone 'Asia/Seoul')::date,
    'items', (select jsonb_agg(jsonb_build_object('level', s.level, 'title', s.title, 'metric', s.metric, 'goal', s.goal, 'xp', s.xp, 'value', m->s.metric,
        'done', exists (select 1 from public.xp_ledger x where x.user_id = me and x.idempotency_key = 'weekly:' || wk || ':' || s.level)) order by s.xp)
      from public.gs_weekly_set(wk) s));
end $$;

revoke all on function public.gs_weekly_set(date), public.gs_weekly_progress(uuid, date), public.gs_weekly_award(uuid, date),
  public.gs_weekly_study(), public.gs_weekly_attendance(), public.my_weekly_challenges() from public, anon, authenticated;
grant execute on function public.my_weekly_challenges() to authenticated;

notify pgrst, 'reload schema';
commit;
