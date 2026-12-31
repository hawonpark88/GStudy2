-- =====================================================================
-- GStudy 상점과 코인
--   코인은 XP와 따로 쌓입니다. 공부, 출석, 퀘스트, 주간 도전으로만 벌고, 써도 XP와 등급은 줄지 않습니다.
--     출석 10 · 공부 25분마다 5(하루 최대 20) · 데일리 퀘스트 하나에 5 · 주간 도전 하나에 50
--   파는 것: 그림 테마, 타이머 화면, 출석 보호권, 퀘스트 바꾸기, 이름 교환권
--   닉네임은 첫 변경만 무료이고, 그다음부터 이름 교환권을 씁니다.
--   회원가입 때의 약관 동의 기록(user_agreements)도 여기에 있습니다.
--   기존 테이블과 이미 받은 XP는 바꾸지 않습니다. 20261227000004 다음에 실행합니다. 여러 번 실행해도 안전합니다.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. 코인 장부. 잔액은 장부의 합계입니다. 회원은 직접 고칠 수 없습니다.
-- ---------------------------------------------------------------------
create table if not exists public.coin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount int not null check (amount <> 0),
  kind text not null check (kind in ('attendance', 'study', 'daily_quest', 'weekly_challenge', 'shop')),
  item_id text,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
alter table public.coin_ledger enable row level security;
revoke all on public.coin_ledger from public, anon, authenticated;

create or replace function public.gs_coin(p_user uuid, p_amount int, p_kind text, p_key text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.coin_ledger (user_id, amount, kind, idempotency_key) values (p_user, p_amount, p_kind, p_key)
    on conflict (user_id, idempotency_key) do nothing
$$;

-- XP를 받을 때 코인도 함께 줍니다. 여기서 오류가 나도 XP 지급은 막지 않습니다.
create or replace function public.gs_coin_xp() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    perform public.gs_coin(new.user_id, case new.source_type when 'attendance' then 10 when 'daily_quest' then 5 else 50 end,
      new.source_type, new.idempotency_key);
  exception when others then
    raise warning 'gs_coin_xp: %', sqlerrm;
  end;
  return null;
end $$;
create or replace trigger gs_coin_xp after insert on public.xp_ledger
  for each row when (new.source_type in ('attendance', 'daily_quest', 'weekly_challenge') and new.idempotency_key is not null)
  execute function public.gs_coin_xp();

-- 저장한 공부 시간 25분마다 5코인. 하루에 20코인까지입니다.
create or replace function public.gs_coin_study_day(p_user uuid, p_day date) returns void
language sql security definer set search_path = public, pg_temp as $$
  select public.gs_coin(p_user, 5, 'study', 'study:' || p_day || ':' || n)
  from generate_series(1, least(4, floor((public.gs_daily_progress(p_user, p_day)->>'total')::numeric / 1500)::int)) n
$$;
create or replace function public.gs_coin_study() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare d1 date := (new.started_at at time zone 'Asia/Seoul')::date; d2 date := (new.ended_at at time zone 'Asia/Seoul')::date;
begin
  begin
    if d1 <> d2 then perform public.gs_coin_study_day(new.user_id, d1); end if;
    perform public.gs_coin_study_day(new.user_id, d2);
  exception when others then
    raise warning 'gs_coin_study: %', sqlerrm;
  end;
  return null;
end $$;
create or replace trigger gs_coin_study after update of ended_at on public.study_sessions
  for each row when (old.ended_at is null and new.ended_at is not null) execute function public.gs_coin_study();

-- ---------------------------------------------------------------------
-- 2. 상품과 보관함
--    가격은 여기(shop_items)에서만 정합니다. 이용권(ticket)은 여러 개 살 수 있고, 나머지는 한 번만 삽니다.
-- ---------------------------------------------------------------------
create table if not exists public.shop_items (
  id text primary key,
  kind text not null check (kind in ('theme', 'timer', 'ticket')),
  name text not null,
  about text not null,
  price int not null check (price > 0),
  sort int not null,
  month_limit int check (month_limit > 0),
  is_active boolean not null default true
);
alter table public.shop_items enable row level security;
revoke all on public.shop_items from public, anon, authenticated;

insert into public.shop_items (id, kind, name, about, price, sort, month_limit) values
  ('theme:christmas', 'theme', '크리스마스', '눈 내리는 마을', 500, 1, null),
  ('theme:seollal', 'theme', '설날', '한옥과 연날리기', 500, 2, null),
  ('theme:pixel', 'theme', '픽셀 게임', '도트로 그린 성과 마을', 500, 3, null),
  ('theme:space', 'theme', '우주', '별과 행성이 반짝이는 밤', 500, 4, null),
  ('theme:nature', 'theme', '자연', '산이 비치는 맑은 호수', 500, 5, null),
  ('ticket:shield', 'ticket', '출석 보호권', '하루 빠져도 연속 출석이 이어져요. 다시 출석하는 날 저절로 쓰여요. 빠진 날의 XP와 코인은 없어요.', 200, 11, 2),
  ('ticket:quest', 'ticket', '퀘스트 바꾸기', '오늘의 퀘스트 하나를 다른 퀘스트로 바꿔요.', 30, 12, null),
  ('ticket:name', 'ticket', '이름 교환권', '닉네임을 한 번 바꿀 수 있어요. 첫 변경은 교환권 없이도 돼요.', 200, 13, null),
  ('timer:hourglass', 'timer', '모래시계', '공부한 만큼 모래가 내려가요.', 300, 21, null),
  ('timer:tree', 'timer', '자라는 나무', '공부할수록 나무가 자라요.', 300, 22, null),
  ('timer:flip', 'timer', '플립 시계', '숫자판이 한 장씩 넘어가요.', 300, 23, null)
on conflict (id) do nothing;

create table if not exists public.shop_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.shop_items(id),
  quantity int not null check (quantity >= 0),
  is_gift boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.shop_inventory enable row level security;
revoke all on public.shop_inventory from public, anon, authenticated;

-- 이용권을 p_count장 씁니다. 모자라면 쓰지 않고 false를 돌려줍니다.
create or replace function public.gs_use_ticket(p_user uuid, p_item text, p_count int default 1) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.shop_inventory set quantity = quantity - p_count where user_id = p_user and item_id = p_item and quantity >= p_count;
  return found;
end $$;

create or replace function public.gs_month_bought(p_user uuid, p_item text) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.coin_ledger where user_id = p_user and item_id = p_item and kind = 'shop'
    and created_at >= date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'
$$;

create or replace function public.shop_state() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  return jsonb_build_object(
    'coins', (select coalesce(sum(amount), 0) from public.coin_ledger where user_id = me),
    'today', (select coalesce(jsonb_object_agg(kind, jsonb_build_object('coins', coins, 'count', n)), '{}')
      from (select kind, sum(amount) as coins, count(*) as n from public.coin_ledger
        where user_id = me and amount > 0 and created_at >= day_start group by kind) t),
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'name', i.name, 'about', i.about, 'price', i.price,
        'quantity', coalesce(v.quantity, 0), 'month_limit', i.month_limit,
        'month_bought', case when i.month_limit is not null then public.gs_month_bought(me, i.id) end) order by i.sort)
      from public.shop_items i left join public.shop_inventory v on v.item_id = i.id and v.user_id = me
      where i.is_active or v.quantity > 0),
    'name_free', not exists (select 1 from public.nickname_changes where user_id = me) or public.my_nickname_duplicated());
end $$;

-- 삽니다. p_price는 화면에 보인 가격이고, p_key는 두 번 눌러도 한 번만 사지게 하는 값입니다.
create or replace function public.buy_item(p_item text, p_price int, p_key uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); i public.shop_items; have int; owned int;
begin
  perform pg_advisory_xact_lock(hashtextextended('gstudy-shop:' || me, 0));
  if exists (select 1 from public.coin_ledger where user_id = me and idempotency_key = 'buy:' || p_key) then return public.shop_state(); end if;
  select * into i from public.shop_items where id = p_item and is_active;
  if i.id is null then raise exception '지금은 팔지 않는 상품입니다.'; end if;
  if i.price is distinct from p_price then raise exception '가격이 바뀌었습니다. 새로고침한 뒤 다시 확인해 주세요.'; end if;
  select coalesce(sum(quantity), 0) into owned from public.shop_inventory where user_id = me and item_id = i.id;
  if i.kind <> 'ticket' and owned > 0 then raise exception '이미 가지고 있는 상품입니다.'; end if;
  if i.month_limit is not null and public.gs_month_bought(me, i.id) >= i.month_limit then
    raise exception '이번 달에 살 수 있는 만큼 모두 샀습니다. 다음 달에 다시 살 수 있어요.';
  end if;
  select coalesce(sum(amount), 0) into have from public.coin_ledger where user_id = me;
  if have < i.price then raise exception '코인이 %개 모자랍니다.', i.price - have; end if;
  insert into public.coin_ledger (user_id, amount, kind, item_id, idempotency_key) values (me, -i.price, 'shop', i.id, 'buy:' || p_key);
  insert into public.shop_inventory (user_id, item_id, quantity) values (me, i.id, 1)
    on conflict (user_id, item_id) do update set quantity = public.shop_inventory.quantity + 1;
  return public.shop_state();
end $$;

-- 상점이 생기기 전부터 그림 테마를 쓰던 회원에게는 쓰던 테마 하나를 선물로 줍니다. 2027년 1월 31일까지, 한 번만 받습니다.
create or replace function public.claim_theme_gift(p_item text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  perform pg_advisory_xact_lock(hashtextextended('gstudy-shop:' || me, 0));
  if now() >= timestamptz '2027-02-01 00:00+09'
    or not exists (select 1 from public.shop_items where id = p_item and kind = 'theme')
    or exists (select 1 from public.shop_inventory where user_id = me and (is_gift or item_id = p_item)) then return false; end if;
  insert into public.shop_inventory (user_id, item_id, quantity, is_gift) values (me, p_item, 1, true);
  return true;
end $$;

-- ---------------------------------------------------------------------
-- 3. 출석 보호권
--    어제까지 출석이 끊겼을 때 다시 출석하면, 빠진 날 수만큼(최대 2일) 보호권을 써서 빈 날을 채웁니다.
--    채운 날에는 XP와 코인을 주지 않습니다. (attendance_xp_trigger는 오늘 출석에만 XP를 줍니다)
--    회원이 직접 지난 날짜에 출석하는 것은 막습니다.
-- ---------------------------------------------------------------------
create table if not exists public.attendance_shields (
  user_id uuid not null references auth.users(id) on delete cascade,
  attendance_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, attendance_date)
);
alter table public.attendance_shields enable row level security;
revoke all on public.attendance_shields from public, anon, authenticated;
grant select on public.attendance_shields to authenticated;
drop policy if exists shields_own on public.attendance_shields;
create policy shields_own on public.attendance_shields for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.gs_shield_attendance() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; last date; missed int;
begin
  if auth.uid() is null or pg_trigger_depth() > 1 then return new; end if;
  if new.attendance_date <> today then raise exception '출석은 오늘 날짜로만 할 수 있습니다.'; end if;
  begin
    select max(attendance_date) into last from public.attendance where user_id = new.user_id and attendance_date <= today;
    missed := today - last - 1;
    if missed between 1 and 2 and public.gs_use_ticket(new.user_id, 'ticket:shield', missed) then
      insert into public.attendance (user_id, attendance_date) select new.user_id, last + n from generate_series(1, missed) n;
      insert into public.attendance_shields (user_id, attendance_date) select new.user_id, last + n from generate_series(1, missed) n;
    end if;
  exception when others then
    raise warning 'gs_shield_attendance: %', sqlerrm;   -- 보호권에 문제가 생겨도 오늘 출석은 막지 않습니다.
  end;
  return new;
end $$;
create or replace trigger gs_shield_attendance before insert on public.attendance
  for each row execute function public.gs_shield_attendance();

-- ---------------------------------------------------------------------
-- 4. 퀘스트 바꾸기. 그날 그 회원의 퀘스트 하나만 다른 것으로 바뀝니다.
-- ---------------------------------------------------------------------
create table if not exists public.quest_swaps (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  slot int not null check (slot between 1 and 3),
  nth int not null,
  primary key (user_id, day, slot)
);
alter table public.quest_swaps enable row level security;
revoke all on public.quest_swaps from public, anon, authenticated;

create or replace function public.gs_daily_pool() returns table (slot int, size int, nth int, metric text, goal numeric, title text)
language sql immutable set search_path = public, pg_temp as $$
  values
    (1, 3, 0, 'attendance', 1::numeric, '오늘 출석하기'),
    (1, 3, 1, 'total', 600, '10분 공부하기'),
    (1, 3, 2, 'total', 1200, '20분 공부하기'),
    (2, 5, 0, 'longest', 1500, '한 번에 25분 이상 공부하기'),
    (2, 5, 1, 'subjects', 2, '2과목을 10분 이상씩 공부하기'),
    (2, 5, 2, 'total', 3600, '모두 합쳐 1시간 공부하기'),
    (2, 5, 3, 'longest', 2400, '한 번에 40분 이상 공부하기'),
    (2, 5, 4, 'total', 2700, '모두 합쳐 45분 공부하기'),
    (3, 4, 0, 'games', 1, '단어 카드 게임이나 대결 한 판 끝내기'),
    (3, 4, 1, 'decks', 1, '플래시카드 묶음 새로 만들기'),
    (3, 4, 2, 'answers', 10, '단어 카드 게임이나 대결에서 10문제 맞히기'),
    (3, 4, 3, 'cloze', 1, '빈칸 지문 새로 만들기')
$$;
create or replace function public.gs_daily_user_set(p_user uuid, p_day date) returns table (slot int, xp int, metric text, goal numeric, title text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.slot, case p.slot when 1 then 30 else 50 end, p.metric, p.goal, p.title
  from public.gs_daily_pool() p left join public.quest_swaps s on s.user_id = p_user and s.day = p_day and s.slot = p.slot
  where p_day >= date '2026-12-27' and p.nth = coalesce(s.nth, (p_day - date '2026-12-27') % p.size)
$$;

create or replace function public.gs_daily_award(p_user uuid, p_day date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb;
begin
  -- 이미 다 받은 날은 다시 계산하지 않습니다.
  if (select count(*) from public.xp_ledger where user_id = p_user and idempotency_key like 'daily:' || p_day || ':%') >= 3 then return; end if;
  m := public.gs_daily_progress(p_user, p_day);
  insert into public.xp_ledger (user_id, amount, source_type, idempotency_key, description, metadata)
    select p_user, s.xp, 'daily_quest', 'daily:' || p_day || ':' || s.slot, '데일리 퀘스트: ' || s.title,
      jsonb_build_object('day', p_day, 'slot', s.slot, 'metric', s.metric, 'metric_value', m->s.metric)
    from public.gs_daily_user_set(p_user, p_day) s where (m->>s.metric)::numeric >= s.goal
    on conflict (user_id, idempotency_key) do nothing;
end $$;

create or replace function public.my_daily_quests() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); today date := (now() at time zone 'Asia/Seoul')::date; m jsonb; v_streak int; v_best int;
begin
  perform public.gs_daily_award(me, today - 1);
  perform public.gs_daily_award(me, today);
  m := public.gs_daily_progress(me, today);
  -- 연속 달성: 퀘스트 3개를 모두 끝낸 날이 며칠 이어졌는지. 오늘 아직 못 끝냈어도 어제까지의 기록은 유지됩니다.
  with full_days as (select (metadata->>'day')::date as d from public.xp_ledger where user_id = me and source_type = 'daily_quest'
      group by 1 having count(*) >= 3),
  runs as (select max(d) as last, count(*)::int as n from (select d, d - (row_number() over (order by d))::int as grp from full_days) x group by grp)
  select coalesce(max(n) filter (where last >= today - 1), 0), coalesce(max(n), 0) into v_streak, v_best from runs;
  return jsonb_build_object('day', today, 'streak', v_streak, 'best', v_best,
    'swaps', (select coalesce(sum(quantity), 0) from public.shop_inventory where user_id = me and item_id = 'ticket:quest'),
    'resets_in', floor(extract(epoch from (today + 1)::timestamp at time zone 'Asia/Seoul' - now())),
    'items', (select jsonb_agg(jsonb_build_object('slot', s.slot, 'title', s.title, 'metric', s.metric, 'goal', s.goal, 'xp', s.xp, 'value', m->s.metric,
        'done', exists (select 1 from public.xp_ledger x where x.user_id = me and x.idempotency_key = 'daily:' || today || ':' || s.slot)) order by s.slot)
      from public.gs_daily_user_set(me, today) s));
end $$;

-- 같은 칸의 다음 퀘스트로 바꿉니다. 이미 조건을 채운 퀘스트로는 바꾸지 않습니다.
create or replace function public.swap_quest(p_slot int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); today date := (now() at time zone 'Asia/Seoul')::date; m jsonb; now_nth int; next_nth int;
begin
  perform pg_advisory_xact_lock(hashtextextended('gstudy-shop:' || me, 0));
  perform public.gs_daily_award(me, today);
  if exists (select 1 from public.xp_ledger where user_id = me and idempotency_key = 'daily:' || today || ':' || p_slot) then
    raise exception '이미 끝낸 퀘스트는 바꿀 수 없습니다.';
  end if;
  m := public.gs_daily_progress(me, today);
  select p.nth into now_nth from public.gs_daily_pool() p left join public.quest_swaps s on s.user_id = me and s.day = today and s.slot = p.slot
    where p.slot = p_slot and p.nth = coalesce(s.nth, (today - date '2026-12-27') % p.size);
  select p.nth into next_nth from public.gs_daily_pool() p
    where p.slot = p_slot and p.nth <> now_nth and (m->>p.metric)::numeric < p.goal
    order by (p.nth - now_nth + p.size) % p.size limit 1;
  if next_nth is null then raise exception '지금 바꿀 수 있는 다른 퀘스트가 없습니다.'; end if;
  if not public.gs_use_ticket(me, 'ticket:quest') then raise exception '퀘스트 바꾸기가 없습니다. 상점에서 살 수 있어요.'; end if;
  insert into public.quest_swaps (user_id, day, slot, nth) values (me, today, p_slot, next_nth)
    on conflict (user_id, day, slot) do update set nth = excluded.nth;
  return public.my_daily_quests();
end $$;

-- ---------------------------------------------------------------------
-- 5. 이름 교환권. 첫 변경과, 다른 회원과 겹치는 닉네임을 바꾸는 것은 무료입니다.
-- ---------------------------------------------------------------------
create table if not exists public.nickname_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  used_ticket boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists nickname_changes_user_idx on public.nickname_changes (user_id);
alter table public.nickname_changes enable row level security;
revoke all on public.nickname_changes from public, anon, authenticated;

create or replace function public.gs_name_ticket() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare free boolean;
begin
  if auth.uid() is null or public.nickname_key(new.nickname) = public.nickname_key(old.nickname) then return new; end if;
  free := not exists (select 1 from public.nickname_changes where user_id = new.id) or exists (
    select 1 from public.profiles where id <> new.id and public.nickname_key(nickname) = public.nickname_key(old.nickname));
  if not free and not public.gs_use_ticket(new.id, 'ticket:name') then
    raise exception '닉네임을 바꾸려면 이름 교환권이 필요합니다. 상점에서 살 수 있어요.' using hint = 'NAME_TICKET';
  end if;
  insert into public.nickname_changes (user_id, used_ticket) values (new.id, not free);
  return new;
end $$;
-- 이름 순서로 실행되므로 중복 닉네임 확인(gs_enforce_nickname)을 통과한 다음에 교환권을 씁니다.
create or replace trigger gs_name_ticket before update of nickname on public.profiles
  for each row execute function public.gs_name_ticket();

-- ---------------------------------------------------------------------
-- 6. 회원가입 동의 기록: 만 14세 이상 확인, 이용약관, 개인정보 수집·이용
-- ---------------------------------------------------------------------
create table if not exists public.user_agreements (
  user_id uuid not null references auth.users(id) on delete cascade,
  document text not null check (document in ('age14', 'terms', 'privacy')),
  version text not null,
  agreed_at timestamptz not null default now(),
  primary key (user_id, document, version)
);
alter table public.user_agreements enable row level security;
revoke all on public.user_agreements from public, anon, authenticated;

-- 이메일 가입은 인증 메일을 확인한 뒤에야 로그인되므로, 가입할 때 적어 둔 동의 시각(agreed_at)을 씁니다.
create or replace function public.record_agreement(p_version text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); at timestamptz;
begin
  if p_version !~ '^\d{4}-\d{2}-\d{2}$' then raise exception '약관 버전이 올바르지 않습니다.'; end if;
  begin
    select (raw_user_meta_data->>'agreed_at')::timestamptz into at from auth.users where id = me;
  exception when others then at := null;
  end;
  insert into public.user_agreements (user_id, document, version, agreed_at)
    select me, d, p_version, least(coalesce(at, now()), now()) from unnest(array['age14', 'terms', 'privacy']) d
    on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------
-- 권한: 필요한 것만 엽니다.
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any(array[
      'gs_coin','gs_coin_xp','gs_coin_study_day','gs_coin_study','gs_use_ticket','gs_month_bought','gs_shield_attendance','gs_daily_pool','gs_daily_user_set',
      'gs_daily_award','gs_name_ticket','shop_state','buy_item','claim_theme_gift','my_daily_quests','swap_quest','record_agreement']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not like 'gs\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
