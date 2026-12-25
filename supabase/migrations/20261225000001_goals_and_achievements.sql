-- =====================================================================
-- GStudy 주간 목표 · 성장 기록 · 업적 추가
--
-- 기존 테이블, 기존 XP/출석/업적 함수, 이미 받은 업적과 XP는 변경하지 않습니다.
-- 20261223000001_gstudy_features.sql 다음에 실행합니다. 여러 번 실행해도 안전합니다.
-- =====================================================================
begin;

do $$
begin
  if to_regprocedure('public.gs_me()') is null or to_regclass('public.word_games') is null then
    raise exception '20261223000001_gstudy_features.sql을 먼저 실행하세요.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. 주간 목표 (월요일 시작, 한국 시간)
--    목표를 바꾸지 않으면 다음 주에도 이어집니다. minutes = 0은 목표 해제입니다.
-- ---------------------------------------------------------------------
create table if not exists public.weekly_goals (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  minutes int not null check (minutes = 0 or minutes between 60 and 6000),
  days int not null default 0 check (days between 0 and 7),
  reached_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
alter table public.weekly_goals enable row level security;
revoke all on public.weekly_goals from public, anon, authenticated;

create or replace function public.gs_week(p_at timestamptz) returns date
language sql stable set search_path = public, pg_temp as $$
  select date_trunc('week', p_at at time zone 'Asia/Seoul')::date
$$;

-- 완료된 세션을 한국 날짜별로 나눕니다. 자정을 넘긴 공부는 양쪽 날짜에 나누어 셉니다.
create or replace function public.gs_study_days(p_user uuid) returns table (day date, seconds numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select d::date, sum(extract(epoch from
      least(s.ended_at, (d + interval '1 day') at time zone 'Asia/Seoul') - greatest(s.started_at, d at time zone 'Asia/Seoul')))
  from public.study_sessions s
  cross join lateral generate_series(
    date_trunc('day', s.started_at at time zone 'Asia/Seoul'),
    (s.ended_at at time zone 'Asia/Seoul') - interval '1 microsecond', interval '1 day') d
  where s.user_id = p_user and s.ended_at > s.started_at
  group by 1
$$;

-- 해당 주의 목표를 채웠으면 한 번만 달성으로 기록합니다. 공부한 날은 10분 이상 공부한 날입니다.
create or replace function public.gs_check_goal(p_user uuid, p_week date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.weekly_goals; secs numeric; cnt int;
begin
  select * into g from public.weekly_goals where user_id = p_user and week_start <= p_week order by week_start desc limit 1;
  if g.user_id is null or g.minutes = 0 then return; end if;
  select coalesce(sum(seconds), 0), count(*) filter (where seconds >= 600) into secs, cnt
    from public.gs_study_days(p_user) where day >= p_week and day < p_week + 7;
  if secs >= g.minutes * 60 and cnt >= g.days then
    insert into public.weekly_goals (user_id, week_start, minutes, days, reached_at)
      values (p_user, p_week, g.minutes, g.days, now())
      on conflict (user_id, week_start) do update set reached_at = coalesce(weekly_goals.reached_at, now());
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. 새 업적 판정
--    기존 조건(출석, 과목 시간, 세션 등)은 기존 트리거가 그대로 처리하고,
--    여기서는 새 조건만 판정합니다. 이미 받은 업적은 다시 지급하지 않습니다.
-- ---------------------------------------------------------------------
create or replace function public.gs_award(p_user uuid) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb; a record; got int; fresh text[] := '{}';
begin
  perform public.gs_check_goal(p_user, public.gs_week(now()));
  with days as materialized (select day, seconds from public.gs_study_days(p_user)),
  weeks as (select date_trunc('week', day)::date as w, sum(seconds) as s,
      bool_or(extract(isodow from day) = 6 and seconds >= 600) and bool_or(extract(isodow from day) = 7 and seconds >= 600) as weekend
    from days group by 1),
  games as (select g.id, g.kind, g.forfeited_by, count(q.idx) as total,
      count(*) filter (where mine.is_correct) as correct,
      coalesce(sum(mine.score), 0) as score, coalesce(sum(theirs.score), 0) as rival
    from public.word_games g
    join public.word_game_questions q on q.game_id = g.id
    left join public.word_game_answers mine on mine.game_id = g.id and mine.idx = q.idx and mine.user_id = p_user
    left join public.word_game_answers theirs on theirs.game_id = g.id and theirs.idx = q.idx and theirs.user_id <> p_user
    where g.status = 'finished' and p_user in (g.host_id, g.guest_id) group by g.id),
  cards as (select c.status from public.flashcards c join public.flashcard_decks d on d.id = c.deck_id where d.user_id = p_user)
  select jsonb_build_object(
    'total_study_hours', (select coalesce(sum(seconds), 0) / 3600 from days),
    'study_days', (select count(*) from days where seconds >= 600),
    'best_day_seconds', (select coalesce(max(seconds), 0) from days),
    'evening_start', (select count(*) from public.study_sessions where user_id = p_user and ended_at is not null
        and extract(hour from started_at at time zone 'Asia/Seoul') between 18 and 20),
    'weekend_both', (select count(*) from weeks where weekend),
    'week_growth', (select count(*) from weeks n join weeks p on p.w = n.w - 7 where p.s >= 3600 and n.s > p.s),
    'weekly_goals', (select count(*) from public.weekly_goals where user_id = p_user and reached_at is not null),
    'cards_made', (select count(*) from cards),
    'cards_known', (select count(*) from cards where status = 'known'),
    'solo_games', (select count(*) from games where kind = 'solo'),
    'perfect_game', (select count(*) from games where total >= 10 and correct = total),
    'battles', (select count(*) from games where kind = 'battle' and forfeited_by is distinct from p_user),
    'battle_wins', (select count(*) from games where kind = 'battle' and case when forfeited_by is null then score > rival else forfeited_by <> p_user end),
    'cloze_made', (select count(*) from public.cloze_passages where user_id = p_user and cardinality(blanks) > 0),
    'groups_joined', (select count(*) from public.study_group_members where user_id = p_user),
    'posts_written', (select count(*) from public.board_posts where user_id = p_user),
    'comments_written', (select count(*) from public.board_comments where user_id = p_user)) into m;

  for a in select * from public.achievement_definitions where is_active and m ? condition_type
             and (m->>condition_type)::numeric >= threshold_value order by category, threshold_value loop
    insert into public.user_achievements (user_id, achievement_code) values (p_user, a.code) on conflict do nothing;
    get diagnostics got = row_count;
    if got = 1 then
      insert into public.xp_ledger (user_id, amount, source_type, idempotency_key, description, metadata)
        values (p_user, a.xp_reward, 'achievement', 'achievement:' || a.code, a.name_template,
          jsonb_build_object('achievement_code', a.code, 'metric_value', m->a.condition_type))
        on conflict (user_id, idempotency_key) do nothing;
      fresh := fresh || a.code;
    end if;
  end loop;
  return fresh;
end $$;

-- 공부를 마치면 목표와 새 업적을 확인합니다. 여기서 오류가 나도 공부 기록 저장은 막지 않습니다.
create or replace function public.gs_after_study() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    if public.gs_week(new.started_at) <> public.gs_week(new.ended_at) then
      perform public.gs_check_goal(new.user_id, public.gs_week(new.started_at));
    end if;
    perform public.gs_award(new.user_id);
  exception when others then
    raise warning 'gs_after_study: %', sqlerrm;
  end;
  return null;
end $$;
create or replace trigger gs_after_study after update of ended_at on public.study_sessions
  for each row when (old.ended_at is null and new.ended_at is not null) execute function public.gs_after_study();

-- ---------------------------------------------------------------------
-- 3. 화면에서 부르는 함수
-- ---------------------------------------------------------------------
create or replace function public.refresh_achievements() returns text[]
language sql security definer set search_path = public, pg_temp as $$
  select public.gs_award(public.gs_me())
$$;

create or replace function public.set_weekly_goal(p_minutes int, p_days int default 0) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  if p_minutes is null or (p_minutes <> 0 and p_minutes not between 60 and 6000) then
    raise exception '목표 시간은 1시간부터 100시간까지 정할 수 있습니다.';
  end if;
  if p_days is null or p_days not between 0 and 7 then raise exception '목표 일수를 확인해 주세요.'; end if;
  insert into public.weekly_goals (user_id, week_start, minutes, days)
    values (me, public.gs_week(now()), p_minutes, case when p_minutes = 0 then 0 else p_days end)
    on conflict (user_id, week_start) do update set minutes = excluded.minutes, days = excluded.days, updated_at = now();
  perform public.gs_award(me);
end $$;

create or replace function public.my_growth() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); wk date := public.gs_week(now());
begin
  return (
    with days as materialized (select day, seconds from public.gs_study_days(me)),
    weeks as (select date_trunc('week', day)::date as w, sum(seconds) as s, count(*) filter (where seconds >= 600) as n from days group by 1)
    select jsonb_build_object(
      'goal', (select jsonb_build_object('minutes', minutes, 'days', days) from (
          select minutes, days from public.weekly_goals where user_id = me and week_start <= wk order by week_start desc limit 1) g where minutes > 0),
      'goal_weeks', (select count(*) from public.weekly_goals where user_id = me and reached_at is not null),
      'weeks', (select jsonb_agg(jsonb_build_object('start', w.d::date, 'seconds', floor(coalesce(x.s, 0)), 'days', coalesce(x.n, 0),
            'reached', exists (select 1 from public.weekly_goals g where g.user_id = me and g.week_start = w.d::date and g.reached_at is not null)) order by w.d)
          from generate_series(wk - 49, wk, interval '7 days') w(d) left join weeks x on x.w = w.d::date),
      'total_seconds', (select floor(coalesce(sum(seconds), 0)) from days),
      'study_days', (select count(*) from days where seconds >= 600),
      'best_day', (select jsonb_build_object('date', day, 'seconds', floor(seconds)) from days order by seconds desc, day desc limit 1),
      'best_week', (select jsonb_build_object('start', w, 'seconds', floor(s)) from weeks order by s desc, w desc limit 1),
      'longest', (select jsonb_build_object('date', (started_at at time zone 'Asia/Seoul')::date, 'seconds', floor(duration_seconds), 'subject', subject)
          from public.study_sessions where user_id = me and ended_at is not null order by duration_seconds desc, started_at desc limit 1)));
end $$;

-- ---------------------------------------------------------------------
-- 4. 추가 업적 (쉬움 500 · 보통 700 · 어려움 1000 XP)
-- ---------------------------------------------------------------------
insert into public.achievement_definitions (code, category, name_template, description, difficulty, xp_reward, condition_type, threshold_value, is_active)
select v.code, v.cat, v.name, v.descr, v.diff, case v.diff when 'easy' then 500 when 'medium' then 700 else 1000 end, v.cond, v.goal, true
from (values
  ('attendance_streak_14', 'attendance', '2주 개근', '14일 연속 출석', 'medium', 'attendance_streak', 14),
  ('attendance_streak_50', 'attendance', '50일의 습관', '50일 연속 출석', 'hard', 'attendance_streak', 50),
  ('attendance_streak_100', 'attendance', '100일의 약속', '100일 연속 출석', 'hard', 'attendance_streak', 100),
  ('attendance_total_10', 'attendance', '열 번째 도장', '누적 출석 10일', 'easy', 'attendance_total', 10),
  ('attendance_total_30', 'attendance', '서른 번의 발걸음', '누적 출석 30일', 'medium', 'attendance_total', 30),
  ('attendance_total_200', 'attendance', '200일의 발자취', '누적 출석 200일', 'hard', 'attendance_total', 200),
  ('fun_three_subjects', 'fun', '골고루 한 스푼', '3개 이상의 서로 다른 과목 공부', 'easy', 'distinct_subjects', 3),
  ('fun_sessions_10', 'fun', '기록하는 습관', '완료된 공부 기록 10개', 'easy', 'completed_sessions', 10),
  ('fun_sessions_100', 'fun', '백 번의 시작', '완료된 공부 기록 100개', 'hard', 'completed_sessions', 100),
  ('fun_deep_focus', 'fun', '흔들림 없는 3시간', '한 번의 공부 세션 3시간 이상', 'hard', 'single_session_seconds', 10800),
  ('subject_100h', 'subject', '{subject} 백 시간의 기록', '과목 누적 공부 100시간', 'hard', 'subject_hours', 100),
  ('goal_first', 'growth', '첫 주간 목표 달성', '주간 목표 1번 달성', 'easy', 'weekly_goals', 1),
  ('goal_4', 'growth', '한 달의 약속', '주간 목표 4번 달성', 'medium', 'weekly_goals', 4),
  ('goal_12', 'growth', '목표를 지키는 사람', '주간 목표 12번 달성', 'hard', 'weekly_goals', 12),
  ('growth_week_up', 'growth', '지난주의 나를 넘어', '1시간 이상 공부한 지난주보다 더 많이 공부', 'easy', 'week_growth', 1),
  ('growth_week_up_5', 'growth', '계속 오르는 중', '지난주보다 더 공부한 주 5번', 'medium', 'week_growth', 5),
  ('growth_total_10h', 'growth', '열 시간의 시작', '전체 누적 공부 10시간', 'easy', 'total_study_hours', 10),
  ('growth_total_50h', 'growth', '쌓이는 시간', '전체 누적 공부 50시간', 'medium', 'total_study_hours', 50),
  ('growth_total_100h', 'growth', '100시간 돌파', '전체 누적 공부 100시간', 'hard', 'total_study_hours', 100),
  ('growth_total_300h', 'growth', '300시간의 깊이', '전체 누적 공부 300시간', 'hard', 'total_study_hours', 300),
  ('growth_days_10', 'growth', '새싹이 돋다', '10분 이상 공부한 날 10일', 'easy', 'study_days', 10),
  ('growth_days_50', 'growth', '가지를 뻗다', '10분 이상 공부한 날 50일', 'medium', 'study_days', 50),
  ('growth_days_100', 'growth', '큰 나무가 되다', '10분 이상 공부한 날 100일', 'hard', 'study_days', 100),
  ('growth_day_4h', 'growth', '꽉 찬 하루', '하루에 4시간 이상 공부', 'medium', 'best_day_seconds', 14400),
  ('growth_evening', 'growth', '저녁 공부 시작', '오후 6시부터 9시 사이 공부 시작', 'easy', 'evening_start', 1),
  ('growth_weekend', 'growth', '주말도 알차게', '같은 주 토요일과 일요일에 각각 10분 이상 공부', 'medium', 'weekend_both', 1),
  ('activity_cards_30', 'activity', '나만의 단어장', '플래시카드 30장 만들기', 'easy', 'cards_made', 30),
  ('activity_cards_200', 'activity', '단어 수집가', '플래시카드 200장 만들기', 'medium', 'cards_made', 200),
  ('activity_known_50', 'activity', '머릿속에 저장', '플래시카드 50장을 외웠음으로 표시', 'medium', 'cards_known', 50),
  ('activity_solo_10', 'activity', '단어 게임 단골', '혼자 하는 단어 게임 10번 완료', 'easy', 'solo_games', 10),
  ('activity_perfect', 'activity', '백 점 만점', '10문제 이상 단어 게임에서 모두 정답', 'medium', 'perfect_game', 1),
  ('activity_battle', 'activity', '첫 대결', '친구와 단어 대결 1번 완료', 'easy', 'battles', 1),
  ('activity_win', 'activity', '첫 승리', '단어 대결에서 1번 승리', 'easy', 'battle_wins', 1),
  ('activity_win_10', 'activity', '단어 챔피언', '단어 대결에서 10번 승리', 'hard', 'battle_wins', 10),
  ('activity_cloze', 'activity', '빈칸의 시작', '빈칸 지문 1개 만들기', 'easy', 'cloze_made', 1),
  ('activity_cloze_10', 'activity', '지문 정복자', '빈칸 지문 10개 만들기', 'medium', 'cloze_made', 10),
  ('activity_group', 'activity', '함께 공부해요', '공부 그룹 참여하기', 'easy', 'groups_joined', 1),
  ('activity_post', 'activity', '첫 이야기', '게시판에 글 쓰기', 'easy', 'posts_written', 1),
  ('activity_comment_10', 'activity', '따뜻한 한마디', '게시판에 댓글 10개 쓰기', 'medium', 'comments_written', 10)
) v(code, cat, name, descr, diff, cond, goal)
where not exists (select 1 from public.achievement_definitions d where d.code = v.code);

-- ---------------------------------------------------------------------
-- 5. 권한: 화면에서 부르는 세 함수만 로그인한 사용자에게 허용합니다.
-- ---------------------------------------------------------------------
revoke all on function public.gs_week(timestamptz), public.gs_study_days(uuid), public.gs_check_goal(uuid, date), public.gs_award(uuid),
  public.gs_after_study(), public.refresh_achievements(), public.set_weekly_goal(int, int), public.my_growth() from public, anon, authenticated;
grant execute on function public.refresh_achievements(), public.set_weekly_goal(int, int), public.my_growth() to authenticated;

notify pgrst, 'reload schema';
commit;
