-- =====================================================================
-- GStudy 다인원 단어 대결
--   2~30명이 같은 문제를 같은 시각에 풉니다. 문제 진행, 정답 확인, 점수 계산은 모두 서버가 합니다.
--   따로 돌아가는 서버 프로그램은 없습니다. 참가자가 상태를 물어볼 때마다 party_state()가 시간이 된 만큼 진행합니다.
--   기존 1:1 대결(word_games)은 그대로입니다. 끝낸 다인원 대결도 대결 업적에 더해 셉니다.
--   20261225000007_timer_sync.sql 다음에 실행합니다. 여러 번 실행해도 안전합니다.
-- =====================================================================
begin;

create table if not exists public.party_games (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique,
  title text not null,
  status text not null default 'waiting' check (status in ('waiting','playing','finished','cancelled')),
  seconds int not null check (seconds between 5 and 60),
  idx int not null default 0,                                              -- 지금 몇 번째 문제인지
  phase text not null default 'question' check (phase in ('question','reveal')),
  phase_at timestamptz,                                                    -- 그 단계가 시작되는 시각
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists party_games_host_idx on public.party_games (host_id, created_at desc);

create table if not exists public.party_questions (
  game_id uuid not null references public.party_games(id) on delete cascade,
  idx int not null,
  word text not null,
  meaning text not null,
  choices jsonb not null,
  correct int not null,
  primary key (game_id, idx)
);
create table if not exists public.party_players (
  game_id uuid not null references public.party_games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  no int not null,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  left_at timestamptz,
  score int not null default 0,
  correct int not null default 0,
  streak int not null default 0,
  ms bigint not null default 0,
  primary key (game_id, user_id)
);
create index if not exists party_players_user_idx on public.party_players (user_id, joined_at desc);
create table if not exists public.party_answers (
  game_id uuid not null,
  idx int not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  choice int not null check (choice between 0 and 3),
  is_correct boolean not null,
  ms int not null,
  score int not null,
  primary key (game_id, idx, user_id),
  foreign key (game_id, idx) references public.party_questions(game_id, idx) on delete cascade
);
alter table public.party_games enable row level security;
alter table public.party_questions enable row level security;
alter table public.party_players enable row level security;
alter table public.party_answers enable row level security;
revoke all on public.party_games, public.party_questions, public.party_players, public.party_answers from public, anon, authenticated;

-- 방 만들기. 내 카드 묶음(p_deck)이나 화면이 보낸 기본 단어(p_words: [{"word","meaning"}])로 문제를 냅니다.
create or replace function public.create_party(p_deck uuid, p_title text, p_words jsonb, p_count int, p_seconds int) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g uuid; v_code text; v_title text; n int := 0; r record; opts text[]; mixed text[];
begin
  if p_seconds is null or p_seconds not in (10, 15, 20) then raise exception '문제당 시간을 골라 주세요.'; end if;
  create temp table if not exists gs_party_words (word text, meaning text) on commit drop;
  truncate gs_party_words;
  if p_deck is not null then
    v_title := public.gs_own_deck_title(p_deck);
    insert into gs_party_words select word, meaning from public.flashcards where deck_id = p_deck;
  else
    v_title := left(public.gs_clean(p_title), 60);
    if v_title = '' or p_words is null or jsonb_typeof(p_words) <> 'array' or jsonb_array_length(p_words) not between 4 and 400 then
      raise exception '단어를 다시 골라 주세요.';
    end if;
    if public.contains_profanity(v_title) then raise exception '부적절한 표현이 있어 만들 수 없습니다.'; end if;
    insert into gs_party_words select w, m from (
      select public.gs_clean(x->>'word') as w, public.gs_clean(x->>'meaning') as m from jsonb_array_elements(p_words) x) y
      where char_length(w) between 1 and 100 and char_length(m) between 1 and 200;
  end if;
  if (select count(distinct lower(meaning)) from gs_party_words) < 4 then
    raise exception '객관식 문제를 만들려면 뜻이 서로 다른 단어가 4개 이상 필요합니다.';
  end if;
  update public.party_games set status = 'cancelled' where host_id = me and status = 'waiting';
  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      into v_code from generate_series(1, 6);
    exit when not exists (select 1 from public.party_games where code = v_code)
      and not exists (select 1 from public.word_games where code = v_code);
  end loop;
  insert into public.party_games (host_id, code, title, seconds) values (me, v_code, v_title, p_seconds) returning id into g;
  insert into public.party_players (game_id, user_id, no) values (g, me, 1);
  for r in select word, min(meaning) as meaning from gs_party_words group by word
           order by random() limit least(greatest(coalesce(p_count, 10), 5), 30) loop
    -- 같은 단어의 다른 뜻은 오답 보기로 쓰지 않습니다.
    select array_agg(m) into opts from (
      select min(f.meaning) as m from gs_party_words f
      where lower(f.meaning) <> lower(r.meaning)
        and not exists (select 1 from gs_party_words s where lower(s.word) = lower(r.word) and lower(s.meaning) = lower(f.meaning))
      group by lower(f.meaning) order by random() limit 3) q;
    if coalesce(cardinality(opts), 0) < 3 then continue; end if;
    select array_agg(x order by random()) into mixed from unnest(opts || r.meaning) x;
    insert into public.party_questions values (g, n, r.word, r.meaning, to_jsonb(mixed), array_position(mixed, r.meaning) - 1);
    n := n + 1;
  end loop;
  if n = 0 then raise exception '문제를 만들 수 없습니다. 카드의 뜻을 더 다양하게 입력해 주세요.'; end if;
  return g;
end $$;

create or replace function public.join_party(p_code text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.party_games;
begin
  -- 방 한 줄을 잠가서 여러 명이 동시에 들어와도 인원과 번호가 어긋나지 않게 합니다.
  select * into g from public.party_games where code = upper(public.gs_clean(p_code)) for update;
  if g.id is null then raise exception '대결방을 찾을 수 없습니다. 입장 코드를 확인해 주세요.' using hint = 'NOT_FOUND'; end if;
  if g.status = 'cancelled' then raise exception '방장이 닫은 대결방입니다.'; end if;
  if exists (select 1 from public.party_players where game_id = g.id and user_id = me) then
    update public.party_players set left_at = null, seen_at = now() where game_id = g.id and user_id = me;
    return g.id;
  end if;
  if g.status <> 'waiting' then raise exception '이미 시작했거나 끝난 대결방입니다.'; end if;
  if g.created_at < now() - interval '1 hour' then raise exception '시간이 지난 대결방입니다.'; end if;
  if (select count(*) from public.party_players where game_id = g.id and left_at is null) >= 30 then
    raise exception '대결방이 가득 찼습니다. (최대 30명)';
  end if;
  insert into public.party_players (game_id, user_id, no)
    values (g.id, me, (select max(no) + 1 from public.party_players where game_id = g.id));
  return g.id;
end $$;

create or replace function public.start_party(p_game uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  perform 1 from public.party_games where id = p_game and host_id = me and status = 'waiting' for update;
  if not found then raise exception '방장만 시작할 수 있습니다.'; end if;
  if (select count(*) from public.party_players where game_id = p_game and left_at is null) < 2 then
    raise exception '두 명 이상 모이면 시작할 수 있어요.';
  end if;
  delete from public.party_players where game_id = p_game and left_at is not null;
  update public.party_games set status = 'playing', idx = 0, phase = 'question', phase_at = clock_timestamp() + interval '4 seconds' where id = p_game;
end $$;

create or replace function public.leave_party(p_game uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.party_games;
begin
  select * into g from public.party_games where id = p_game and status in ('waiting','playing') for update;
  if g.id is null then return; end if;
  update public.party_players set left_at = now() where game_id = p_game and user_id = me and left_at is null;
  if not found then return; end if;
  if g.status = 'waiting' and g.host_id = me then
    update public.party_games set status = 'cancelled' where id = p_game;
  elsif g.status = 'playing' and not exists (select 1 from public.party_players where game_id = p_game and left_at is null) then
    update public.party_games set status = 'cancelled' where id = p_game;
  end if;
end $$;

-- 시간이 된 만큼 다음 단계로 넘깁니다. 누가 언제 불러도 결과가 같습니다.
create or replace function public.gs_party_advance(p_game uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.party_games; total int; at timestamptz; t timestamptz; waiting int;
begin
  select * into g from public.party_games where id = p_game for update;
  if g.status is distinct from 'playing' then return; end if;
  select count(*) into total from public.party_questions where game_id = p_game;
  loop
    t := clock_timestamp();
    if g.phase = 'question' then
      exit when t < g.phase_at;
      -- 나갔거나 연결이 끊긴 사람은 기다리지 않습니다.
      select count(*) into waiting from public.party_players p
        where p.game_id = p_game and p.left_at is null and p.seen_at > t - interval '10 seconds'
          and not exists (select 1 from public.party_answers a where a.game_id = p_game and a.idx = g.idx and a.user_id = p.user_id);
      at := g.phase_at + make_interval(secs => g.seconds + 0.8);
      if t < at then
        exit when waiting > 0 or not exists (select 1 from public.party_answers where game_id = p_game and idx = g.idx);
        at := t;
      end if;
      update public.party_players p set streak = 0 where p.game_id = p_game
        and not exists (select 1 from public.party_answers a where a.game_id = p_game and a.idx = g.idx and a.user_id = p.user_id and a.is_correct);
      g.phase := 'reveal'; g.phase_at := at;
    else
      at := g.phase_at + interval '5 seconds';
      exit when t < at;
      if g.idx + 1 >= total then
        g.status := 'finished'; g.finished_at := at;
      else
        g.idx := g.idx + 1; g.phase := 'question'; g.phase_at := at;
      end if;
    end if;
    update public.party_games set status = g.status, idx = g.idx, phase = g.phase, phase_at = g.phase_at, finished_at = g.finished_at where id = p_game;
    exit when g.status = 'finished';
  end loop;
end $$;

-- 화면이 그릴 모든 것. 정답은 정답 공개 단계에서만 보냅니다.
create or replace function public.party_state(p_game uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.party_games; t timestamptz; total int; q public.party_questions; mine public.party_answers; body jsonb := '{}';
begin
  if not exists (select 1 from public.party_players where game_id = p_game and user_id = me) then
    raise exception '대결방을 찾을 수 없습니다.' using hint = 'NOT_FOUND';
  end if;
  select * into g from public.party_games where id = p_game;
  if g.status = 'playing' and clock_timestamp() >= g.phase_at then
    perform public.gs_party_advance(p_game);
    select * into g from public.party_games where id = p_game;
  end if;
  -- 잠그는 순서를 항상 '방 → 참가자'로 맞춰 서로 기다리다 멈추는 일이 없게 합니다.
  update public.party_players set seen_at = now() where game_id = p_game and user_id = me and seen_at < now() - interval '3 seconds';
  t := clock_timestamp();
  select count(*) into total from public.party_questions where game_id = p_game;
  if g.status = 'playing' then
    select * into q from public.party_questions where game_id = p_game and idx = g.idx;
    select * into mine from public.party_answers where game_id = p_game and idx = g.idx and user_id = me;
    body := jsonb_build_object('phase', g.phase, 'idx', g.idx,
      'answered', (select count(*) from public.party_answers where game_id = p_game and idx = g.idx), 'my_choice', mine.choice);
    if g.phase = 'question' then
      body := body || jsonb_build_object('starts_in', greatest(0, extract(epoch from g.phase_at - t)),
        'left', greatest(0, least(g.seconds, extract(epoch from g.phase_at - t) + g.seconds)));
      if t >= g.phase_at then body := body || jsonb_build_object('word', q.word, 'choices', q.choices); end if;
    else
      body := body || jsonb_build_object('next_in', greatest(0, extract(epoch from g.phase_at - t) + 5),
        'word', q.word, 'choices', q.choices, 'correct', q.correct, 'my_score', coalesce(mine.score, 0), 'my_correct', coalesce(mine.is_correct, false),
        'picks', (select jsonb_agg((select count(*) from public.party_answers a where a.game_id = p_game and a.idx = g.idx and a.choice = c) order by c)
          from generate_series(0, 3) c));
    end if;
  elsif g.status = 'finished' then
    body := jsonb_build_object('review', (select jsonb_agg(jsonb_build_object('word', x.word, 'meaning', x.meaning,
        'correct', coalesce(a.is_correct, false), 'choice', x.choices->>a.choice) order by x.idx)
      from public.party_questions x left join public.party_answers a on a.game_id = x.game_id and a.idx = x.idx and a.user_id = me
      where x.game_id = p_game));
  end if;
  return body || jsonb_build_object('id', g.id, 'status', g.status, 'code', g.code, 'title', g.title, 'seconds', g.seconds, 'total', total,
    'is_host', g.host_id = me,
    'players', (select jsonb_agg(jsonb_build_object('no', p.no, 'nickname', public.gs_nick(p.user_id), 'avatar_url', f.avatar_url,
        'is_me', p.user_id = me, 'is_host', p.user_id = g.host_id, 'gone', p.left_at is not null or p.seen_at < now() - interval '10 seconds',
        'score', p.score, 'correct', p.correct, 'streak', p.streak, 'ms', p.ms, 'rank', p.place,
        'done', exists (select 1 from public.party_answers a where a.game_id = p_game and a.idx = g.idx and a.user_id = p.user_id)) order by p.place, p.no)
      -- 점수가 같으면 많이 맞힌 사람, 그다음 빨리 답한 사람이 앞입니다. 모두 같으면 같은 등수입니다.
      from (select *, rank() over (order by score desc, correct desc, ms) as place from public.party_players
            where game_id = p_game and (g.status <> 'waiting' or left_at is null)) p
      left join public.profiles f on f.id = p.user_id));
end $$;

-- 점수: 정답이면 500~1000점(빠를수록 높음) + 연속 정답 보너스 50점씩(최대 250점). 오답과 시간 초과는 0점입니다.
create or replace function public.party_answer(p_game uuid, p_idx int, p_choice int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); t timestamptz := clock_timestamp(); g public.party_games; p public.party_players; ok boolean; v_ms int; pts int := 0;
begin
  if p_choice is null or p_choice not between 0 and 3 then raise exception '보기를 골라 주세요.'; end if;
  -- 답을 받는 동안에는 문제가 넘어가지 않게 공유 잠금을 겁니다. 참가자끼리는 서로 기다리지 않습니다.
  select * into g from public.party_games where id = p_game for share;
  select * into p from public.party_players where game_id = p_game and user_id = me for update;
  if g.id is null or p.user_id is null then raise exception '대결방을 찾을 수 없습니다.' using hint = 'NOT_FOUND'; end if;
  if g.status <> 'playing' or g.phase <> 'question' or g.idx <> p_idx or t < g.phase_at
     or t > g.phase_at + make_interval(secs => g.seconds + 0.8) then
    raise exception '시간이 지났어요.' using hint = 'LATE';
  end if;
  select correct = p_choice into ok from public.party_questions where game_id = p_game and idx = p_idx;
  v_ms := least(g.seconds * 1000, extract(epoch from t - g.phase_at) * 1000)::int;
  if ok then
    -- 문제가 화면에 뜨는 데 걸리는 처음 0.7초는 시간에서 빼 줍니다.
    pts := 1000 - round(500 * greatest(0, v_ms - 700) / (g.seconds * 1000.0 - 700))::int + 50 * least(p.streak, 5);
  end if;
  insert into public.party_answers values (p_game, p_idx, me, p_choice, ok, v_ms, pts) on conflict do nothing;
  if not found then raise exception '이미 답했어요.' using hint = 'ANSWERED'; end if;
  update public.party_players set score = score + pts, correct = correct + ok::int, streak = case when ok then streak + 1 else 0 end,
      ms = ms + v_ms, seen_at = now(), left_at = null where game_id = p_game and user_id = me;
  return jsonb_build_object('accepted', true);
end $$;

-- 새로고침하거나 다른 화면에 다녀와도 돌아갈 수 있게 진행 중인 방을 알려 줍니다.
create or replace function public.my_party() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select g.id from public.party_players p join public.party_games g on g.id = p.game_id
  where p.user_id = auth.uid() and p.left_at is null
    and (g.status = 'waiting' and g.created_at > now() - interval '1 hour'
      or g.status = 'playing' and g.phase_at > now() - interval '2 minutes')
  order by p.joined_at desc limit 1
$$;

-- 대결 업적이 다인원 대결도 세도록, 기존 gs_award()의 games 부분에만 다인원 대결을 더했습니다. 나머지는 그대로입니다.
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
    where g.status = 'finished' and p_user in (g.host_id, g.guest_id) group by g.id
    union all
    -- 다인원 대결은 한 문제라도 답한 경우만 셉니다. 1등이면 이긴 것으로, 중간에 나가면 진 것으로 봅니다.
    select g.id, 'battle', case when p.left_at is not null then p_user end, (select count(*) from public.party_questions q where q.game_id = g.id),
      p.correct, p.score, coalesce((select max(o.score) from public.party_players o where o.game_id = g.id and o.user_id <> p_user), 0)
    from public.party_players p join public.party_games g on g.id = p.game_id
    where p.user_id = p_user and g.status = 'finished' and p.ms > 0),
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

revoke all on function public.create_party(uuid, text, jsonb, int, int), public.join_party(text), public.start_party(uuid), public.leave_party(uuid),
  public.gs_party_advance(uuid), public.party_state(uuid), public.party_answer(uuid, int, int), public.my_party(), public.gs_award(uuid)
  from public, anon, authenticated;
grant execute on function public.create_party(uuid, text, jsonb, int, int), public.join_party(text), public.start_party(uuid), public.leave_party(uuid),
  public.party_state(uuid), public.party_answer(uuid, int, int), public.my_party() to authenticated;

notify pgrst, 'reload schema';
commit;
