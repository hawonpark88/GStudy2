-- =====================================================================
-- GStudy 기능 추가 마이그레이션
--   학년 · 닉네임 중복 방지 · 플래시카드 · 단어 게임/배틀 · 빈칸 지문
--   공부 그룹 · 게시판 · 욕설 차단 · AI 사용량 제한
--
-- 기존 데이터와 기존 XP/업적/출석 로직은 변경하지 않습니다.
-- 여러 번 실행해도 안전합니다. 오류가 나면 전체가 취소됩니다.
-- =====================================================================
begin;

do $$
begin
  if to_regclass('public.profiles') is null or to_regclass('public.study_sessions') is null then
    raise exception 'profiles 또는 study_sessions 테이블이 없습니다. GStudy 프로젝트의 SQL Editor가 맞는지 확인하세요.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 공통 함수 (gs_ 로 시작하는 함수는 브라우저에서 호출할 수 없습니다)
-- ---------------------------------------------------------------------
create or replace function public.gs_me() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = 'P0001', hint = 'LOGIN';
  end if;
  return auth.uid();
end $$;

create or replace function public.gs_clean(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(regexp_replace(coalesce(p, ''), '[\u200B-\u200D\u2060\uFEFF]', '', 'g'), '^\s+|\s+$', '', 'g')
$$;

create or replace function public.gs_nick(p_user uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select nickname from public.profiles where id = p_user), 'GStudy 학생')
$$;

-- ---------------------------------------------------------------------
-- 1. 학년
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists grade text;
alter table public.profiles drop constraint if exists profiles_grade_check;
alter table public.profiles add constraint profiles_grade_check
  check (grade is null or grade in ('중1','중2','중3','고1','고2','고3','기타'));

-- ---------------------------------------------------------------------
-- 2. 닉네임 중복 방지
--    기존 중복 닉네임은 그대로 두고, 새로 등록하거나 바꿀 때만 막습니다.
-- ---------------------------------------------------------------------
create or replace function public.nickname_key(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select lower(regexp_replace(public.gs_clean(normalize(coalesce(p, ''), NFKC)), '\s+', ' ', 'g'))
$$;

create index if not exists profiles_nickname_key_idx on public.profiles (public.nickname_key(nickname));

create or replace function public.gs_enforce_nickname() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  k text := public.nickname_key(new.nickname);
  old_key text;
begin
  if k = '' then return new; end if;
  -- upsert도 INSERT 트리거를 먼저 거치므로 저장된 내 닉네임과 비교합니다.
  select public.nickname_key(nickname) into old_key from public.profiles where id = new.id;
  if old_key is not distinct from k then return new; end if;
  -- 동시에 같은 닉네임을 등록하는 요청을 한 줄로 세웁니다.
  perform pg_advisory_xact_lock(hashtextextended('gstudy-nickname:' || k, 0));
  if exists (select 1 from public.profiles where public.nickname_key(nickname) = k and id <> new.id) then
    raise exception '이미 사용 중인 닉네임입니다.' using errcode = '23505', hint = 'NICKNAME_TAKEN';
  end if;
  new.nickname := public.gs_clean(new.nickname);
  return new;
end $$;

drop trigger if exists gs_enforce_nickname on public.profiles;
create trigger gs_enforce_nickname before insert or update of nickname on public.profiles
  for each row execute function public.gs_enforce_nickname();

create or replace function public.nickname_available(p_nickname text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.nickname_key(p_nickname) <> '' and not exists (
    select 1 from public.profiles
    where public.nickname_key(nickname) = public.nickname_key(p_nickname)
      and id is distinct from auth.uid())
$$;

create or replace function public.my_nickname_duplicated() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles me join public.profiles other
      on public.nickname_key(other.nickname) = public.nickname_key(me.nickname) and other.id <> me.id
    where me.id = auth.uid() and public.nickname_key(me.nickname) <> '')
$$;

-- 관리자용: SQL Editor에서  select * from public.nickname_duplicates;
create or replace view public.nickname_duplicates with (security_invoker = true) as
  select public.nickname_key(nickname) as nickname_key, count(*) as users,
         array_agg(nickname order by id) as nicknames, array_agg(id order by id) as user_ids
  from public.profiles where public.nickname_key(nickname) <> ''
  group by 1 having count(*) > 1;

create or replace function public.gs_find_user(p_nickname text) returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ids uuid[];
begin
  select array_agg(id) into ids from public.profiles
    where public.nickname_key(nickname) = public.nickname_key(p_nickname) and public.nickname_key(p_nickname) <> '';
  if ids is null then raise exception '해당 닉네임의 사용자를 찾을 수 없습니다.'; end if;
  if cardinality(ids) > 1 then
    raise exception '같은 닉네임을 쓰는 사용자가 여러 명입니다. 상대방이 닉네임을 바꾼 뒤 다시 초대해 주세요.';
  end if;
  return ids[1];
end $$;

-- ---------------------------------------------------------------------
-- 3. 플래시카드
-- ---------------------------------------------------------------------
create table if not exists public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists flashcard_decks_user_idx on public.flashcard_decks (user_id, updated_at desc);

create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references public.flashcard_decks(id) on delete cascade,
  position int not null,
  word text not null check (char_length(word) between 1 and 100),
  meaning text not null check (char_length(meaning) between 1 and 200),
  status text not null default 'new' check (status in ('new','known','again'))
);
create index if not exists flashcards_deck_idx on public.flashcards (deck_id, position);

alter table public.flashcard_decks enable row level security;
alter table public.flashcards enable row level security;
drop policy if exists decks_select on public.flashcard_decks;
create policy decks_select on public.flashcard_decks for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists decks_delete on public.flashcard_decks;
create policy decks_delete on public.flashcard_decks for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists cards_select on public.flashcards;
create policy cards_select on public.flashcards for select to authenticated
  using (exists (select 1 from public.flashcard_decks d where d.id = deck_id and d.user_id = (select auth.uid())));
drop policy if exists cards_update on public.flashcards;
create policy cards_update on public.flashcards for update to authenticated
  using (exists (select 1 from public.flashcard_decks d where d.id = deck_id and d.user_id = (select auth.uid())));

-- 묶음과 카드를 한 번에 저장합니다. 기존 카드의 암기 상태는 유지됩니다.
create or replace function public.save_deck(p_id uuid, p_title text, p_cards jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := public.gs_me();
  v_id uuid := p_id;
  v_title text := public.gs_clean(p_title);
  c jsonb; n int := 0; w text; m text; cid uuid; keep uuid[] := '{}';
begin
  if char_length(v_title) not between 1 and 60 then raise exception '묶음 이름을 1~60자로 입력해 주세요.'; end if;
  if p_cards is null or jsonb_typeof(p_cards) <> 'array' or jsonb_array_length(p_cards) not between 1 and 300 then
    raise exception '카드는 1~300장까지 저장할 수 있습니다.';
  end if;
  if v_id is null then
    if (select count(*) from public.flashcard_decks where user_id = me) >= 100 then
      raise exception '카드 묶음은 100개까지 만들 수 있습니다.';
    end if;
    insert into public.flashcard_decks (user_id, title) values (me, v_title) returning id into v_id;
  else
    update public.flashcard_decks set title = v_title, updated_at = now() where id = v_id and user_id = me;
    if not found then raise exception '카드 묶음을 찾을 수 없습니다.'; end if;
  end if;
  for c in select value from jsonb_array_elements(p_cards) loop
    n := n + 1; w := public.gs_clean(c->>'word'); m := public.gs_clean(c->>'meaning'); cid := null;
    if char_length(w) not between 1 and 100 or char_length(m) not between 1 and 200 then
      raise exception '%번째 카드의 단어(100자 이하)와 뜻(200자 이하)을 확인해 주세요.', n;
    end if;
    if coalesce(c->>'id', '') <> '' then
      update public.flashcards set word = w, meaning = m, position = n
        where id = (c->>'id')::uuid and deck_id = v_id returning id into cid;
    end if;
    if cid is null then
      insert into public.flashcards (deck_id, position, word, meaning) values (v_id, n, w, m) returning id into cid;
    end if;
    keep := keep || cid;
  end loop;
  delete from public.flashcards where deck_id = v_id and id <> all(keep);
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 4. 단어 게임과 배틀
--    정답이 들어 있는 테이블은 브라우저에서 직접 읽을 수 없습니다.
-- ---------------------------------------------------------------------
create table if not exists public.word_games (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('solo','battle')),
  status text not null check (status in ('waiting','ready','playing','finished','cancelled','declined')),
  title text not null,
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid references auth.users(id) on delete cascade,
  invitee_id uuid references auth.users(id) on delete cascade,
  forfeited_by uuid,
  code text unique,
  seconds int not null default 15,
  starts_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists word_games_invitee_idx on public.word_games (invitee_id, status);
create index if not exists word_games_host_idx on public.word_games (host_id, created_at desc);

create table if not exists public.word_game_questions (
  game_id uuid not null references public.word_games(id) on delete cascade,
  idx int not null,
  word text not null,
  meaning text not null,
  choices jsonb not null,
  correct int not null,
  primary key (game_id, idx)
);

create table if not exists public.word_game_answers (
  game_id uuid not null,
  idx int not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  shown_at timestamptz not null default now(),
  answered_at timestamptz,
  choice int,
  is_correct boolean not null default false,
  ms int,
  score int not null default 0,
  primary key (game_id, user_id, idx),
  foreign key (game_id, idx) references public.word_game_questions(game_id, idx) on delete cascade
);
alter table public.word_games enable row level security;
alter table public.word_game_questions enable row level security;
alter table public.word_game_answers enable row level security;

create or replace function public.gs_build_questions(p_game uuid, p_deck uuid, p_count int, p_only_again boolean) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0; opts text[]; mixed text[];
begin
  if (select count(distinct lower(meaning)) from public.flashcards where deck_id = p_deck) < 4 then
    raise exception '객관식 문제를 만들려면 뜻이 서로 다른 카드가 4장 이상 필요합니다.';
  end if;
  for r in select word, meaning from public.flashcards
           where deck_id = p_deck and (not p_only_again or status = 'again')
           order by random() limit least(greatest(coalesce(p_count, 10), 1), 30) loop
    -- 같은 단어의 다른 뜻은 오답 보기로 쓰지 않습니다.
    select array_agg(m) into opts from (
      select min(f.meaning) as m from public.flashcards f
      where f.deck_id = p_deck and lower(f.meaning) <> lower(r.meaning)
        and not exists (select 1 from public.flashcards s where s.deck_id = p_deck
                        and lower(s.word) = lower(r.word) and lower(s.meaning) = lower(f.meaning))
      group by lower(f.meaning) order by random() limit 3) q;
    if coalesce(cardinality(opts), 0) < 3 then continue; end if;
    select array_agg(x order by random()) into mixed from unnest(opts || r.meaning) x;
    insert into public.word_game_questions values
      (p_game, n, r.word, r.meaning, to_jsonb(mixed), array_position(mixed, r.meaning) - 1);
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception '%', case when p_only_again then '''다시 공부하기''로 표시한 카드가 없습니다.'
                              else '문제를 만들 수 없습니다. 카드의 뜻을 더 다양하게 입력해 주세요.' end;
  end if;
  return n;
end $$;

create or replace function public.gs_own_deck_title(p_deck uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t text;
begin
  select title into t from public.flashcard_decks where id = p_deck and user_id = public.gs_me();
  if t is null then raise exception '카드 묶음을 찾을 수 없습니다.'; end if;
  return t;
end $$;

create or replace function public.start_solo_game(p_deck uuid, p_count int, p_only_again boolean default false) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g uuid;
begin
  insert into public.word_games (kind, status, title, host_id, starts_at)
    values ('solo', 'playing', public.gs_own_deck_title(p_deck), me, now()) returning id into g;
  perform public.gs_build_questions(g, p_deck, p_count, coalesce(p_only_again, false));
  return g;
end $$;

-- 끝난 게임에서 내가 틀린 단어만 다시 풉니다.
create or replace function public.start_retry_game(p_game uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g uuid; src public.word_games; r record; n int := 0; mixed text[];
begin
  select * into src from public.word_games where id = p_game and me in (host_id, guest_id) and status = 'finished';
  if src.id is null then raise exception '끝난 게임만 다시 연습할 수 있습니다.'; end if;
  insert into public.word_games (kind, status, title, host_id, starts_at)
    values ('solo', 'playing', src.title, me, now()) returning id into g;
  for r in select q.* from public.word_game_questions q
           left join public.word_game_answers a on a.game_id = q.game_id and a.idx = q.idx and a.user_id = me
           where q.game_id = p_game and not coalesce(a.is_correct, false) order by random() loop
    select array_agg(x order by random()) into mixed from jsonb_array_elements_text(r.choices) x;
    insert into public.word_game_questions values
      (g, n, r.word, r.meaning, to_jsonb(mixed), array_position(mixed, r.meaning) - 1);
    n := n + 1;
  end loop;
  if n = 0 then raise exception '틀린 단어가 없습니다.'; end if;
  return g;
end $$;

create or replace function public.create_battle(p_deck uuid, p_count int, p_invite text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g uuid; v_title text := public.gs_own_deck_title(p_deck); v_invitee uuid; v_code text;
begin
  if public.gs_clean(p_invite) <> '' then
    v_invitee := public.gs_find_user(p_invite);
    if v_invitee = me then raise exception '자기 자신은 초대할 수 없습니다.'; end if;
  end if;
  update public.word_games set status = 'cancelled' where host_id = me and kind = 'battle' and status in ('waiting','ready');
  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      into v_code from generate_series(1, 6);
    exit when not exists (select 1 from public.word_games where code = v_code);
  end loop;
  insert into public.word_games (kind, status, title, host_id, invitee_id, code)
    values ('battle', 'waiting', v_title, me, v_invitee, v_code) returning id into g;
  perform public.gs_build_questions(g, p_deck, p_count, false);
  return g;
end $$;

create or replace function public.join_battle(p_code text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.word_games;
begin
  select * into g from public.word_games where code = upper(public.gs_clean(p_code)) and kind = 'battle' for update;
  if g.id is null then raise exception '대결방을 찾을 수 없습니다. 입장 코드를 확인해 주세요.'; end if;
  if me = g.host_id or me = g.guest_id then return g.id; end if;
  if g.status <> 'waiting' then raise exception '이미 시작했거나 끝난 대결방입니다.'; end if;
  if g.created_at < now() - interval '30 minutes' then raise exception '초대 시간이 지난 대결방입니다.'; end if;
  if g.invitee_id is not null and g.invitee_id <> me then raise exception '다른 사용자를 초대한 대결방입니다.'; end if;
  update public.word_games set guest_id = me, status = 'ready' where id = g.id;
  return g.id;
end $$;

create or replace function public.decline_battle(p_game uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.word_games set status = 'declined'
    where id = p_game and invitee_id = public.gs_me() and status = 'waiting';
  if not found then raise exception '거절할 초대를 찾을 수 없습니다.'; end if;
end $$;

create or replace function public.start_battle(p_game uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.word_games set status = 'playing', starts_at = now() + interval '3 seconds'
    where id = p_game and host_id = public.gs_me() and status = 'ready';
  if not found then raise exception '아직 시작할 수 없습니다. 상대방의 입장을 확인해 주세요.'; end if;
end $$;

create or replace function public.leave_game(p_game uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.word_games;
begin
  select * into g from public.word_games where id = p_game and me in (host_id, guest_id) for update;
  if g.id is null then raise exception '게임을 찾을 수 없습니다.'; end if;
  if g.status in ('waiting','ready') then
    if me = g.host_id then update public.word_games set status = 'cancelled' where id = g.id;
    else update public.word_games set status = 'waiting', guest_id = null where id = g.id; end if;
  elsif g.status = 'playing' then
    if g.kind = 'solo' then update public.word_games set status = 'cancelled' where id = g.id;
    else update public.word_games set status = 'finished', finished_at = now(), forfeited_by = me where id = g.id; end if;
  end if;
end $$;

-- 모두 풀었거나 제한 시간이 지난 게임을 끝냅니다.
create or replace function public.gs_settle_game(p_game uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.word_games; total int; done int;
begin
  select * into g from public.word_games where id = p_game for update;
  if g.status <> 'playing' then return; end if;
  select count(*) into total from public.word_game_questions where game_id = p_game;
  select count(*) into done from public.word_game_answers where game_id = p_game and answered_at is not null;
  if done >= total * (case when g.kind = 'battle' then 2 else 1 end)
     or (g.kind = 'battle' and now() > g.starts_at + make_interval(secs => total * (g.seconds + 4) + 20)) then
    update public.word_games set status = 'finished', finished_at = now() where id = p_game;
  end if;
end $$;

create or replace function public.game_state(p_game uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.word_games; opp uuid; total int; mine jsonb; theirs jsonb; res text;
begin
  if not exists (select 1 from public.word_games where id = p_game and me in (host_id, guest_id)) then
    raise exception '게임을 찾을 수 없습니다.' using hint = 'NOT_FOUND';
  end if;
  perform public.gs_settle_game(p_game);
  select * into g from public.word_games where id = p_game;
  opp := case when me = g.host_id then g.guest_id else g.host_id end;
  select count(*) into total from public.word_game_questions where game_id = p_game;
  select jsonb_build_object('nickname', public.gs_nick(me), 'score', coalesce(sum(score), 0),
      'answered', count(answered_at), 'correct', count(*) filter (where is_correct),
      'ms', coalesce(sum(ms) filter (where answered_at is not null), 0))
    into mine from public.word_game_answers where game_id = p_game and user_id = me;
  if opp is not null then
    select jsonb_build_object('nickname', public.gs_nick(opp), 'score', coalesce(sum(score), 0),
        'answered', count(answered_at), 'correct', count(*) filter (where is_correct),
        'ms', coalesce(sum(ms) filter (where answered_at is not null), 0))
      into theirs from public.word_game_answers where game_id = p_game and user_id = opp;
  end if;
  if g.kind = 'battle' and g.status = 'finished' then
    res := case
      when g.forfeited_by = me then 'lose' when g.forfeited_by is not null then 'win'
      when (mine->>'score')::int > (theirs->>'score')::int then 'win'
      when (mine->>'score')::int < (theirs->>'score')::int then 'lose' else 'draw' end;
  end if;
  return jsonb_build_object('id', g.id, 'kind', g.kind, 'status', g.status, 'title', g.title,
    'code', g.code, 'total', total, 'seconds', g.seconds, 'is_host', me = g.host_id,
    'invitee', case when g.invitee_id is not null then public.gs_nick(g.invitee_id) end,
    'starts_in', case when g.starts_at is not null then greatest(0, extract(epoch from g.starts_at - now())) end,
    'me', mine, 'opponent', theirs, 'result', res, 'forfeited', g.forfeited_by is not null,
    'review', case when g.status = 'finished' then (
      select jsonb_agg(jsonb_build_object('word', q.word, 'meaning', q.meaning,
               'correct', coalesce(a.is_correct, false), 'choice', q.choices->>a.choice) order by q.idx)
      from public.word_game_questions q
      left join public.word_game_answers a on a.game_id = q.game_id and a.idx = q.idx and a.user_id = me
      where q.game_id = p_game) end);
end $$;

create or replace function public.next_question(p_game uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.word_games; q record; v_shown timestamptz;
begin
  select * into g from public.word_games where id = p_game and me in (host_id, guest_id);
  if g.id is null then raise exception '게임을 찾을 수 없습니다.'; end if;
  if g.status <> 'playing' then return jsonb_build_object('done', true); end if;
  if now() < g.starts_at then raise exception '아직 시작하지 않았습니다.'; end if;
  -- 문제를 띄워 둔 채 시간이 지났으면 시간 초과로 처리합니다.
  update public.word_game_answers set answered_at = now(), ms = g.seconds * 1000
    where game_id = p_game and user_id = me and answered_at is null
      and shown_at < now() - make_interval(secs => g.seconds + 1.5);
  select x.idx, x.word, x.choices into q from public.word_game_questions x
    left join public.word_game_answers a on a.game_id = x.game_id and a.idx = x.idx and a.user_id = me
    where x.game_id = p_game and a.answered_at is null order by x.idx limit 1;
  if q.idx is null then
    perform public.gs_settle_game(p_game);
    return jsonb_build_object('done', true);
  end if;
  insert into public.word_game_answers (game_id, idx, user_id) values (p_game, q.idx, me) on conflict do nothing;
  select shown_at into v_shown from public.word_game_answers where game_id = p_game and idx = q.idx and user_id = me;
  return jsonb_build_object('done', false, 'idx', q.idx, 'word', q.word, 'choices', q.choices,
    'seconds_left', greatest(0, g.seconds - extract(epoch from now() - v_shown)));
end $$;

-- 정답 여부, 응답 시간, 점수는 모두 여기(서버)에서만 계산합니다.
create or replace function public.submit_answer(p_game uuid, p_idx int, p_choice int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.word_games; q public.word_game_questions; a public.word_game_answers;
  v_ms int; ok boolean; pts int := 0;
begin
  select * into g from public.word_games where id = p_game and me in (host_id, guest_id);
  if g.id is null then raise exception '게임을 찾을 수 없습니다.'; end if;
  if g.status <> 'playing' then raise exception '이미 끝난 게임입니다.' using hint = 'FINISHED'; end if;
  select * into a from public.word_game_answers where game_id = p_game and idx = p_idx and user_id = me for update;
  if a.game_id is null then raise exception '아직 출제되지 않은 문제입니다.'; end if;
  if a.answered_at is not null then raise exception '이미 답한 문제입니다.' using hint = 'ANSWERED'; end if;
  select * into q from public.word_game_questions where game_id = p_game and idx = p_idx;
  v_ms := greatest(0, extract(epoch from clock_timestamp() - a.shown_at) * 1000)::int;
  ok := p_choice is not null and p_choice = q.correct and v_ms <= g.seconds * 1000 + 1500;
  v_ms := least(v_ms, g.seconds * 1000);
  if ok then pts := 100 + round(100 * (1 - v_ms / (g.seconds * 1000.0)))::int; end if;
  update public.word_game_answers set answered_at = now(), ms = v_ms, is_correct = ok, score = pts,
      choice = case when p_choice between 0 and 3 then p_choice end
    where game_id = p_game and idx = p_idx and user_id = me;
  perform public.gs_settle_game(p_game);
  return jsonb_build_object('correct', ok, 'answer', q.correct, 'score', pts, 'ms', v_ms);
end $$;

create or replace function public.my_battles() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'invites', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'code', code, 'title', title,
        'host', public.gs_nick(host_id)) order by created_at desc)
      from public.word_games where invitee_id = auth.uid() and status = 'waiting'
        and created_at > now() - interval '30 minutes'), '[]'),
    'active', (select id from public.word_games where kind = 'battle' and auth.uid() in (host_id, guest_id)
        and (status = 'playing' and starts_at > now() - interval '15 minutes'
          or status in ('waiting','ready') and created_at > now() - interval '30 minutes')
        order by created_at desc limit 1))
$$;

-- ---------------------------------------------------------------------
-- 5. 빈칸 지문
-- ---------------------------------------------------------------------
create table if not exists public.cloze_passages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  content text not null check (char_length(btrim(content)) between 1 and 5000),
  blanks int[] not null default '{}' check (cardinality(blanks) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cloze_passages_user_idx on public.cloze_passages (user_id, updated_at desc);
alter table public.cloze_passages enable row level security;
drop policy if exists cloze_own on public.cloze_passages;
create policy cloze_own on public.cloze_passages for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.gs_touch() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists gs_touch on public.cloze_passages;
create trigger gs_touch before update on public.cloze_passages for each row execute function public.gs_touch();

-- ---------------------------------------------------------------------
-- 6. 공부 그룹 (테이블을 직접 읽을 수 없고, 멤버 확인을 거친 함수로만 조회)
-- ---------------------------------------------------------------------
create table if not exists public.study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.study_group_members (
  group_id uuid not null references public.study_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists study_group_members_user_idx on public.study_group_members (user_id);
create table if not exists public.study_group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invitee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now()
);
create unique index if not exists study_group_invites_pending_idx
  on public.study_group_invites (group_id, invitee_id) where status = 'pending';
alter table public.study_groups enable row level security;
alter table public.study_group_members enable row level security;
alter table public.study_group_invites enable row level security;

-- 겹치는 세션은 합쳐서 한 번만 셉니다. 진행 중인 세션은 현재까지 계산합니다.
create or replace function public.gs_study_seconds(p_user uuid, p_from timestamptz, p_to timestamptz) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(floor(sum(extract(epoch from upper(r) - lower(r)))), 0)::bigint from (
    select unnest(range_agg(tstzrange(s, e))) as r from (
      select greatest(started_at::timestamptz, p_from) as s,
             least(coalesce(ended_at::timestamptz, now()), p_to, now()) as e
      from public.study_sessions where user_id = p_user) x where e > s) y
$$;

create or replace function public.gs_owned_group(p_group uuid) returns public.study_groups
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.study_groups;
begin
  select * into g from public.study_groups where id = p_group and owner_id = public.gs_me() for update;
  if g.id is null then raise exception '그룹장만 할 수 있습니다.'; end if;
  return g;
end $$;

create or replace function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g uuid; n text := public.gs_clean(p_name);
begin
  if char_length(n) not between 1 and 40 then raise exception '그룹 이름을 1~40자로 입력해 주세요.'; end if;
  if (select count(*) from public.study_group_members where user_id = me) >= 10 then
    raise exception '그룹은 10개까지 참여할 수 있습니다.';
  end if;
  insert into public.study_groups (name, owner_id) values (n, me) returning id into g;
  insert into public.study_group_members (group_id, user_id) values (g, me);
  return g;
end $$;

create or replace function public.invite_to_group(p_group uuid, p_nickname text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.study_groups := public.gs_owned_group(p_group); u uuid := public.gs_find_user(p_nickname);
begin
  if exists (select 1 from public.study_group_members where group_id = g.id and user_id = u) then
    raise exception '이미 그룹에 있는 사용자입니다.';
  end if;
  if (select count(*) from public.study_group_members where group_id = g.id)
     + (select count(*) from public.study_group_invites where group_id = g.id and status = 'pending') >= 30 then
    raise exception '그룹 인원은 대기 중인 초대를 포함해 30명까지입니다.';
  end if;
  insert into public.study_group_invites (group_id, inviter_id, invitee_id) values (g.id, g.owner_id, u);
exception when unique_violation then raise exception '이미 초대한 사용자입니다.';
end $$;

create or replace function public.respond_group_invite(p_invite uuid, p_accept boolean) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); i public.study_group_invites;
begin
  select * into i from public.study_group_invites where id = p_invite and invitee_id = me and status = 'pending' for update;
  if i.id is null then raise exception '이미 처리했거나 취소된 초대입니다.'; end if;
  if p_accept then
    if (select count(*) from public.study_group_members where user_id = me) >= 10 then
      raise exception '그룹은 10개까지 참여할 수 있습니다.';
    end if;
    insert into public.study_group_members (group_id, user_id) values (i.group_id, me) on conflict do nothing;
  end if;
  update public.study_group_invites set status = case when p_accept then 'accepted' else 'declined' end where id = i.id;
  return i.group_id;
end $$;

create or replace function public.cancel_group_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.study_group_invites i set status = 'cancelled' from public.study_groups g
    where i.id = p_invite and i.status = 'pending' and g.id = i.group_id and g.owner_id = public.gs_me();
  if not found then raise exception '취소할 초대를 찾을 수 없습니다.'; end if;
end $$;

create or replace function public.leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  perform 1 from public.study_groups where id = p_group for update;
  if exists (select 1 from public.study_groups where id = p_group and owner_id = me) then
    raise exception '그룹장은 다른 멤버에게 그룹장을 넘기거나 그룹을 삭제해 주세요.';
  end if;
  delete from public.study_group_members where group_id = p_group and user_id = me;
  if not found then raise exception '그룹을 찾을 수 없습니다.'; end if;
end $$;

create or replace function public.remove_group_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.study_groups := public.gs_owned_group(p_group);
begin
  if p_user = g.owner_id then raise exception '그룹장은 내보낼 수 없습니다.'; end if;
  delete from public.study_group_members where group_id = g.id and user_id = p_user;
  if not found then raise exception '그룹에 없는 사용자입니다.'; end if;
end $$;

create or replace function public.transfer_group(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.study_groups := public.gs_owned_group(p_group);
begin
  if not exists (select 1 from public.study_group_members where group_id = g.id and user_id = p_user) then
    raise exception '그룹 멤버에게만 넘길 수 있습니다.';
  end if;
  update public.study_groups set owner_id = p_user where id = g.id;
end $$;

create or replace function public.delete_group(p_group uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.study_groups := public.gs_owned_group(p_group);
begin delete from public.study_groups where id = g.id; end $$;

create or replace function public.my_groups() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'is_owner', g.owner_id = auth.uid(),
        'members', (select count(*) from public.study_group_members x where x.group_id = g.id)) order by m.joined_at)
      from public.study_group_members m join public.study_groups g on g.id = m.group_id where m.user_id = auth.uid()), '[]'),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', g.name, 'inviter', public.gs_nick(i.inviter_id))
        order by i.created_at desc)
      from public.study_group_invites i join public.study_groups g on g.id = i.group_id
      where i.invitee_id = auth.uid() and i.status = 'pending'), '[]'))
$$;

create or replace function public.group_detail(p_group uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g public.study_groups;
  day0 timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  select x.* into g from public.study_groups x join public.study_group_members m on m.group_id = x.id
    where x.id = p_group and m.user_id = me;
  if g.id is null then raise exception '그룹 멤버만 볼 수 있습니다.' using hint = 'NOT_MEMBER'; end if;
  return jsonb_build_object('id', g.id, 'name', g.name, 'is_owner', g.owner_id = me, 'now', now(),
    'members', (select jsonb_agg(to_jsonb(t) order by t.studying desc, t.today desc, t.nickname) from (
        select m.user_id, public.gs_nick(m.user_id) as nickname, p.avatar_url, m.user_id = g.owner_id as is_owner, m.user_id = me as is_me,
          public.gs_study_seconds(m.user_id, day0, day0 + interval '1 day') as today,
          public.gs_study_seconds(m.user_id, '-infinity', 'infinity') as total,
          s.started_at is not null as studying, s.subject, s.started_at as since
        from public.study_group_members m left join public.profiles p on p.id = m.user_id
        left join lateral (select started_at, subject from public.study_sessions
          where user_id = m.user_id and ended_at is null order by started_at desc limit 1) s on true
        where m.group_id = g.id) t),
    'invites', case when g.owner_id = me then coalesce((select jsonb_agg(jsonb_build_object('id', i.id,
        'nickname', public.gs_nick(i.invitee_id)) order by i.created_at)
      from public.study_group_invites i where i.group_id = g.id and i.status = 'pending'), '[]') end);
end $$;

-- ---------------------------------------------------------------------
-- 7. 욕설 차단
--    단어 추가:  insert into public.profanity_words (word) values ('새단어');
--    오탐 예외:  insert into public.profanity_exceptions (word) values ('정상단어');
--    kind = contains: 단어 안에 들어 있으면 차단 / exact: 한 단어 전체가 같을 때만 차단
-- ---------------------------------------------------------------------
create table if not exists public.profanity_words (
  word text primary key check (word = lower(word) and word ~ '^[가-힣ㄱ-ㅎㅏ-ㅣa-z]+$'),
  kind text not null default 'contains' check (kind in ('contains','exact'))
);
create table if not exists public.profanity_exceptions (
  word text primary key check (word = lower(word) and word ~ '^[가-힣ㄱ-ㅎㅏ-ㅣa-z]+$')
);
alter table public.profanity_words enable row level security;
alter table public.profanity_exceptions enable row level security;

insert into public.profanity_words (word)
select unnest(array['시발','씨발','씨팔','씨빨','씨바','씨이발','시이발','씨부랄','씹새','씹년','씹놈','씹창','씹할','병신','븅신','병쉰',
  '지랄','개새끼','개색끼','개색기','개새키','개쉐이','개자식','좆','존나','존내','미친놈','미친년','미친새끼','미친새키','또라이',
  '쌍놈','쌍년','썅','썅년','창녀','호로새끼','후레자식','느금마','니애미','니애비','엠창','엿먹','섹스','fuck','bitch','asshole','motherfuck',
  'ㅅㅂ','ㅆㅂ','ㅂㅅ','ㅄ','ㅈㄹ','ㅅ발','ㅆ발','씨ㅂ','ㅂ신','병ㅅ','ㅈㄴ','ㄱㅅㄲ'])
on conflict do nothing;
insert into public.profanity_words (word, kind)
select unnest(array['shit','shitty','bullshit','sht','fck','fuk','fcuk','btch','cunt','dick','pussy','slut','whore','bastard','nigger','nigga']), 'exact'
on conflict do nothing;
insert into public.profanity_exceptions (word)
select unnest(array['시발점','시발역','시발지','시발택시','시발자동차','시발차','동시발','즉시발','수시발','임시발','다시발','혹시발','역시발',
  '잠시발','반드시발','전시발','일시발','표시발','도시발','지시발','상시발','원시발','감시발','질병신','병신고','병신규','전염병신',
  '섹스턴트','서섹스','에섹스','미들섹스','유니섹스'])
on conflict do nothing;

create or replace function public.gs_collapse(p text) returns text
language sql immutable set search_path = public, pg_temp as $$ select regexp_replace(p, '(.)\1+', '\1', 'g') $$;

-- 한글을 자모로 풀어 씁니다. (씨발 → ㅆㅣㅂㅏㄹ)
create or replace function public.gs_jamo(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select translate(normalize(p, NFD), U&'\1100\1101\1102\1103\1104\1105\1106\1107\1108\1109\110A\110B\110C\110D\110E\110F\1110\1111\1112\1161\1162\1163\1164\1165\1166\1167\1168\1169\116A\116B\116C\116D\116E\116F\1170\1171\1172\1173\1174\1175\11A8\11A9\11AA\11AB\11AC\11AD\11AE\11AF\11B0\11B1\11B2\11B3\11B4\11B5\11B6\11B7\11B8\11B9\11BA\11BB\11BC\11BD\11BE\11BF\11C0\11C1\11C2', 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ')
$$;

create or replace function public.gs_bad_token(p text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v text; variants text[]; e record; j text; k text;
begin
  if exists (select 1 from public.profanity_words where kind = 'exact' and word = p) then return true; end if;
  variants := array[p, public.gs_collapse(p), public.gs_collapse(regexp_replace(p, '[ㄱ-ㅎㅏ-ㅣ]', '', 'g'))];
  foreach v in array variants loop
    for e in select word from public.profanity_exceptions order by char_length(word) desc, word loop
      v := replace(v, e.word, ' ');
    end loop;
    if exists (select 1 from public.profanity_words where kind = 'contains'
               and (strpos(v, word) > 0 or (word ~ '^[a-z]+$' and strpos(v, public.gs_collapse(word)) > 0))) then
      return true;
    end if;
  end loop;
  -- ㅅㅣㅂㅏㄹ 처럼 풀어 쓴 경우
  if p ~ '[ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅛㅣ]' then
    return exists (select 1 from public.profanity_words where kind = 'contains' and word ~ '^[가-힣]+$'
                   and strpos(public.gs_collapse(public.gs_jamo(p)), public.gs_collapse(public.gs_jamo(word))) > 0);
  end if;
  -- "지이이랄"처럼 모음을 늘인 경우: 늘임을 없앤 뒤에만 나타나는 단어를 찾습니다.
  j := public.gs_jamo(p);
  k := regexp_replace(j, '([ㅏ-ㅣ])(ㅇ\1)+', '\1', 'g');
  return k <> j and exists (select 1 from public.profanity_words where kind = 'contains' and word ~ '^[가-힣]+$'
                 and strpos(k, public.gs_jamo(word)) > 0 and strpos(j, public.gs_jamo(word)) = 0);
end $$;

create or replace function public.contains_profanity(p_text text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare raw text; t text; prev text := ''; run text := '';
begin
  for raw in select x from regexp_split_to_table(lower(normalize(coalesce(p_text, ''), NFC)), '\s+') with ordinality as s(x, n) order by n loop
    t := regexp_replace(raw, '[0-9]시발(?!놈|년|새)', '', 'g');         -- "7시발 열차"
    t := regexp_replace(t, '[^가-힣ㄱ-ㅎㅏ-ㅣa-z]', '', 'g');            -- 기호·숫자로 끼워 넣은 경우
    if t = '' then continue; end if;
    if public.gs_bad_token(t) then return true; end if;
    if char_length(public.gs_collapse(t)) = 1 then
      run := run || t;                                                  -- "시 발", "ㅅ ㅂ", "f u c k"
      if char_length(run) > 1 and public.gs_bad_token(run) then return true; end if;
    else run := ''; end if;
    if prev <> '' and (char_length(prev) = 1 or char_length(t) = 1)      -- "개 새끼"
       and exists (select 1 from public.profanity_words where word = prev || t and char_length(word) > 1) then return true; end if;
    prev := t;
  end loop;
  return false;
end $$;

create or replace function public.profanity_rules() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'words', (select coalesce(jsonb_agg(jsonb_build_object('word', word, 'kind', kind)), '[]') from public.profanity_words),
    'exceptions', (select coalesce(jsonb_agg(word), '[]') from public.profanity_exceptions))
$$;

-- ---------------------------------------------------------------------
-- 8. 게시판
-- ---------------------------------------------------------------------
create table if not exists public.board_posts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  content text not null check (char_length(content) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create table if not exists public.board_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.board_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index if not exists board_comments_post_idx on public.board_comments (post_id, id);
alter table public.board_posts enable row level security;
alter table public.board_comments enable row level security;

do $$
declare t text;
begin
  foreach t in array array['board_posts','board_comments'] loop
    execute format('drop policy if exists board_read on public.%I', t);
    execute format('create policy board_read on public.%I for select to authenticated using (true)', t);
    execute format('drop policy if exists board_insert on public.%I', t);
    execute format('create policy board_insert on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists board_update on public.%I', t);
    execute format('create policy board_update on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('drop policy if exists board_delete on public.%I', t);
    execute format('create policy board_delete on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

create or replace function public.gs_check_board() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare bad boolean;
begin
  new.content := public.gs_clean(new.content);
  if new.content = '' then raise exception '내용을 입력해 주세요.'; end if;
  bad := public.contains_profanity(new.content);
  if tg_table_name = 'board_posts' then
    new.title := public.gs_clean(new.title);
    if new.title = '' then raise exception '제목을 입력해 주세요.'; end if;
    bad := bad or public.contains_profanity(new.title);
  end if;
  if bad then
    raise exception '부적절한 표현이 포함되어 있어 등록할 수 없습니다. 표현을 수정해 주세요.' using errcode = 'P0001', hint = 'PROFANITY';
  end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;
drop trigger if exists gs_check_board on public.board_posts;
create trigger gs_check_board before insert or update on public.board_posts for each row execute function public.gs_check_board();
drop trigger if exists gs_check_board on public.board_comments;
create trigger gs_check_board before insert or update on public.board_comments for each row execute function public.gs_check_board();

create or replace function public.board_list(p_page int default 0, p_search text default '') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q text := lower(public.gs_clean(p_search)); per int := 15;
begin
  perform public.gs_me();
  return jsonb_build_object('per_page', per,
    'total', (select count(*) from public.board_posts where q = '' or strpos(lower(title || ' ' || content), q) > 0),
    'posts', coalesce((select jsonb_agg(to_jsonb(t) order by t.id desc) from (
      select p.id, p.title, public.gs_nick(p.user_id) as author, p.created_at, p.updated_at,
        (select count(*) from public.board_comments c where c.post_id = p.id) as comments
      from public.board_posts p where q = '' or strpos(lower(p.title || ' ' || p.content), q) > 0
      order by p.id desc limit per offset greatest(coalesce(p_page, 0), 0) * per) t), '[]'));
end $$;

create or replace function public.board_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); r jsonb;
begin
  select jsonb_build_object('id', p.id, 'title', p.title, 'content', p.content, 'author', public.gs_nick(p.user_id),
      'mine', p.user_id = me, 'created_at', p.created_at, 'updated_at', p.updated_at,
      'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'content', c.content, 'author', public.gs_nick(c.user_id),
          'mine', c.user_id = me, 'created_at', c.created_at, 'updated_at', c.updated_at) order by c.id)
        from public.board_comments c where c.post_id = p.id), '[]'))
    into r from public.board_posts p where p.id = p_id;
  if r is null then raise exception '삭제되었거나 없는 게시글입니다.' using hint = 'NOT_FOUND'; end if;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- 9. AI 사진 인식 사용량 (한국 시간 기준 하루 20회)
-- ---------------------------------------------------------------------
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  used int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;

create or replace function public.consume_ai_quota() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); n int; daily constant int := 20;
begin
  insert into public.ai_usage as u (user_id, day, used) values (me, (now() at time zone 'Asia/Seoul')::date, 1)
    on conflict (user_id, day) do update set used = u.used + 1 where u.used < daily returning used into n;
  if n is null then raise exception '오늘 사용할 수 있는 AI 인식 횟수(%회)를 모두 사용했습니다.', daily using hint = 'QUOTA'; end if;
  return daily - n;
end $$;

-- ---------------------------------------------------------------------
-- 권한: 필요한 것만 엽니다.
-- ---------------------------------------------------------------------
do $$
declare t text; f record;
begin
  foreach t in array array['flashcard_decks','flashcards','word_games','word_game_questions','word_game_answers','cloze_passages',
    'study_groups','study_group_members','study_group_invites','profanity_words','profanity_exceptions',
    'board_posts','board_comments','ai_usage','nickname_duplicates'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p
           where p.pronamespace = 'public'::regnamespace and (p.proname like 'gs\_%' or p.proname = any(array[
             'nickname_key','nickname_available','my_nickname_duplicated','save_deck','start_solo_game','start_retry_game','create_battle',
             'join_battle','decline_battle','start_battle','leave_game','game_state','next_question','submit_answer','my_battles',
             'create_group','invite_to_group','respond_group_invite','cancel_group_invite','leave_group','remove_group_member',
             'transfer_group','delete_group','my_groups','group_detail','contains_profanity','profanity_rules','board_list','board_get',
             'consume_ai_quota'])) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not like 'gs\_%' and f.proname not in ('contains_profanity') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
-- 프로필 저장 시 인덱스 계산에 쓰입니다. 데이터를 읽지 않는 순수 문자열 함수입니다.
grant execute on function public.gs_clean(text), public.nickname_key(text) to anon, authenticated;
grant execute on function public.nickname_available(text) to anon;
grant select, delete on public.flashcard_decks to authenticated;
grant select, update (status) on public.flashcards to authenticated;
grant select, delete, insert (title, content, blanks), update (title, content, blanks) on public.cloze_passages to authenticated;
grant select, delete, insert (title, content), update (title, content) on public.board_posts to authenticated;
grant select, delete, insert (post_id, content), update (content) on public.board_comments to authenticated;

notify pgrst, 'reload schema';
commit;
