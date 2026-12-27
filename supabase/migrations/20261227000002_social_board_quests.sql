-- =====================================================================
-- GStudy 팔로우 · 안 읽은 그룹 메시지 · 그룹 이름 변경 · 공지사항 · 좋아요 · 신고 · 데일리 퀘스트
--   기존 글은 모두 자유 게시판에 남습니다. 기존 테이블의 데이터와 이미 받은 XP는 변경하지 않습니다.
--   20261227000001_party_battle.sql 다음에 실행합니다. 여러 번 실행해도 안전합니다.
--
--   관리자 지정(SQL Editor에서 실행):
--     insert into public.app_admins (user_id) select id from public.profiles where nickname = '닉네임';
--   관리자 해제:
--     delete from public.app_admins where user_id = (select id from public.profiles where nickname = '닉네임');
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. 관리자
-- ---------------------------------------------------------------------
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from public, anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid())
$$;
create or replace function public.gs_admin() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있습니다.' using errcode = '42501', hint = 'ADMIN'; end if;
  return auth.uid();
end $$;

-- ---------------------------------------------------------------------
-- 2. 팔로우
-- ---------------------------------------------------------------------
create table if not exists public.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followee_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_followee_idx on public.follows (followee_id, created_at desc);
alter table public.follows enable row level security;
revoke all on public.follows from public, anon, authenticated;

create or replace function public.follow_summary(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  return jsonb_build_object(
    'followers', (select count(*) from public.follows where followee_id = p_user),
    'following', (select count(*) from public.follows where follower_id = p_user),
    'is_following', exists (select 1 from public.follows where follower_id = me and followee_id = p_user),
    'follows_me', exists (select 1 from public.follows where follower_id = p_user and followee_id = me));
end $$;

create or replace function public.set_follow(p_user uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  if p_user = me then raise exception '나를 팔로우할 수는 없어요.'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception '사용자를 찾을 수 없습니다.'; end if;
  if p_on then
    if (select count(*) from public.follows where follower_id = me) >= 1000 then raise exception '팔로우는 1,000명까지 할 수 있습니다.'; end if;
    insert into public.follows (follower_id, followee_id) values (me, p_user) on conflict do nothing;
  else
    delete from public.follows where follower_id = me and followee_id = p_user;
  end if;
  return public.follow_summary(p_user);
end $$;

-- p_kind: followers = 이 사람을 팔로우하는 사람들, following = 이 사람이 팔로우하는 사람들
create or replace function public.follow_list(p_user uuid, p_kind text, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nickname', public.gs_nick(x.id), 'avatar_url', p.avatar_url, 'status', p.status_message,
      'is_me', x.id = me, 'is_following', exists (select 1 from public.follows f where f.follower_id = me and f.followee_id = x.id))
      order by x.created_at desc, x.id), '[]')
    from (select case when p_kind = 'followers' then follower_id else followee_id end as id, created_at from public.follows
          where case when p_kind = 'followers' then followee_id else follower_id end = p_user
          order by created_at desc, 1 limit 50 offset greatest(coalesce(p_offset, 0), 0)) x
    left join public.profiles p on p.id = x.id);
end $$;

-- ---------------------------------------------------------------------
-- 3. 그룹: 안 읽은 메시지 수, 이름 변경
--    어디까지 읽었는지를 서버에 저장해서 어느 기기에서 봐도 숫자가 같습니다. 그룹에서 나가면 함께 지워집니다.
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('public.group_reads') is null then
    create table public.group_reads (
      group_id uuid not null,
      user_id uuid not null,
      last_id bigint not null default 0,
      primary key (group_id, user_id),
      foreign key (group_id, user_id) references public.study_group_members(group_id, user_id) on delete cascade
    );
    -- 지금까지의 대화는 읽은 것으로 시작합니다.
    insert into public.group_reads (group_id, user_id, last_id)
      select m.group_id, m.user_id, coalesce((select max(id) from public.group_messages x where x.group_id = m.group_id), 0)
      from public.study_group_members m;
  end if;
end $$;
alter table public.group_reads enable row level security;
revoke all on public.group_reads from public, anon, authenticated;

create or replace function public.my_group_unread() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with mine as (
    select m.group_id, coalesce(r.last_id, 0) as last_id,
      (select count(*) from public.group_messages g where g.group_id = m.group_id and g.id > coalesce(r.last_id, 0)
         and g.user_id <> m.user_id and g.created_at >= m.joined_at) as unread
    from public.study_group_members m left join public.group_reads r on r.group_id = m.group_id and r.user_id = m.user_id
    where m.user_id = auth.uid())
  select jsonb_build_object('total', coalesce(sum(unread), 0),
    'groups', coalesce(jsonb_object_agg(group_id, jsonb_build_object('unread', unread, 'last_id', last_id)), '{}')) from mine
$$;

create or replace function public.mark_group_read(p_group uuid, p_last bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); v_last bigint;
begin
  perform public.gs_member_since(p_group);
  select max(id) into v_last from public.group_messages where group_id = p_group and id <= p_last;
  if v_last is null then return; end if;
  insert into public.group_reads as r (group_id, user_id, last_id) values (p_group, me, v_last)
    on conflict (group_id, user_id) do update set last_id = excluded.last_id where r.last_id < excluded.last_id;
end $$;

create or replace function public.rename_group(p_group uuid, p_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.study_groups := public.gs_owned_group(p_group); n text := public.gs_clean(p_name);
begin
  if char_length(n) not between 1 and 40 then raise exception '그룹 이름을 1~40자로 입력해 주세요.'; end if;
  if public.contains_profanity(n) then raise exception '부적절한 표현이 있어 바꿀 수 없습니다. 표현을 수정해 주세요.' using hint = 'PROFANITY'; end if;
  update public.study_groups set name = n where id = g.id;
end $$;

-- ---------------------------------------------------------------------
-- 4. 게시판: 자유 게시판(free)과 공지사항(notice)
-- ---------------------------------------------------------------------
alter table public.board_posts add column if not exists board text not null default 'free';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'board_posts_board_check') then
    alter table public.board_posts add constraint board_posts_board_check check (board in ('free','notice'));
  end if;
end $$;
create index if not exists board_posts_board_idx on public.board_posts (board, id desc);

-- 공지사항은 관리자만 쓰고 고치고 지웁니다. 자유 게시판 글과 댓글은 본인이, 지우기는 관리자도 할 수 있습니다.
alter policy board_insert on public.board_posts with check (user_id = (select auth.uid()) and (board = 'free' or (select public.is_admin())));
alter policy board_update on public.board_posts
  using (case when board = 'notice' then (select public.is_admin()) else user_id = (select auth.uid()) end)
  with check (case when board = 'notice' then (select public.is_admin()) else user_id = (select auth.uid()) end);
alter policy board_delete on public.board_posts using ((select public.is_admin()) or (board = 'free' and user_id = (select auth.uid())));
alter policy board_insert on public.board_comments with check (user_id = (select auth.uid())
  and exists (select 1 from public.board_posts p where p.id = post_id and p.board = 'free'));
alter policy board_delete on public.board_comments using ((select public.is_admin()) or user_id = (select auth.uid()));
grant insert (board) on public.board_posts to authenticated;

create table if not exists public.board_likes (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id bigint references public.board_posts(id) on delete cascade,
  comment_id bigint references public.board_comments(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id) = 1),
  unique (post_id, user_id),
  unique (comment_id, user_id)
);
create index if not exists board_likes_user_idx on public.board_likes (user_id);
alter table public.board_likes enable row level security;
revoke all on public.board_likes from public, anon, authenticated;

create or replace function public.set_board_like(p_kind text, p_id bigint, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); n int;
begin
  if p_kind = 'post' then
    if not exists (select 1 from public.board_posts where id = p_id and board = 'free') then raise exception '삭제되었거나 없는 게시글입니다.'; end if;
    if p_on then insert into public.board_likes (user_id, post_id) values (me, p_id) on conflict do nothing;
    else delete from public.board_likes where user_id = me and post_id = p_id; end if;
    select count(*) into n from public.board_likes where post_id = p_id;
  elsif p_kind = 'comment' then
    if not exists (select 1 from public.board_comments where id = p_id) then raise exception '삭제되었거나 없는 댓글입니다.'; end if;
    if p_on then insert into public.board_likes (user_id, comment_id) values (me, p_id) on conflict do nothing;
    else delete from public.board_likes where user_id = me and comment_id = p_id; end if;
    select count(*) into n from public.board_likes where comment_id = p_id;
  else raise exception '잘못된 요청입니다.'; end if;
  return jsonb_build_object('liked', p_on, 'likes', n);
end $$;

-- 신고한 때의 글을 함께 남겨서, 나중에 고치거나 지워도 관리자가 내용을 확인할 수 있습니다.
create table if not exists public.board_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('post','comment')),
  target_id bigint not null,
  post_id bigint not null,
  author_id uuid references auth.users(id) on delete set null,
  excerpt text not null,
  reason text not null check (reason in ('spam','abuse','sexual','privacy','other')),
  detail text not null default '' check (char_length(detail) <= 300),
  status text not null default 'open' check (status in ('open','kept','deleted')),
  handled_by uuid references auth.users(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter_id, kind, target_id)
);
create index if not exists board_reports_target_idx on public.board_reports (status, kind, target_id);
alter table public.board_reports enable row level security;
revoke all on public.board_reports from public, anon, authenticated;

create or replace function public.report_board(p_kind text, p_id bigint, p_reason text, p_detail text default '') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); v_author uuid; v_post bigint; v_text text; v_detail text := public.gs_clean(p_detail);
begin
  if p_kind = 'post' then
    select user_id, id, title || E'\n' || content into v_author, v_post, v_text from public.board_posts where id = p_id and board = 'free';
  elsif p_kind = 'comment' then
    select user_id, post_id, content into v_author, v_post, v_text from public.board_comments where id = p_id;
  end if;
  if v_author is null then raise exception '이미 삭제된 글입니다.'; end if;
  if v_author = me then raise exception '내가 쓴 글은 신고할 수 없어요.'; end if;
  if p_reason is null or p_reason not in ('spam','abuse','sexual','privacy','other') then raise exception '신고 사유를 골라 주세요.'; end if;
  if p_reason = 'other' and v_detail = '' then raise exception '신고 사유를 적어 주세요.'; end if;
  if char_length(v_detail) > 300 then raise exception '신고 내용은 300자까지 적을 수 있습니다.'; end if;
  if (select count(*) from public.board_reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then
    raise exception '하루에 신고할 수 있는 횟수를 넘었습니다.';
  end if;
  insert into public.board_reports (reporter_id, kind, target_id, post_id, author_id, excerpt, reason, detail)
    values (me, p_kind, p_id, v_post, v_author, left(v_text, 2000), p_reason, v_detail) on conflict do nothing;
  if not found then raise exception '이미 신고한 글입니다.' using hint = 'REPORTED'; end if;
end $$;

-- 관리자: 같은 글에 들어온 신고를 하나로 묶어 보여 줍니다.
create or replace function public.admin_reports(p_open boolean default true) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.gs_admin();
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.last_at desc), '[]') from (
    select kind, target_id, max(post_id) as post_id, public.gs_nick((array_agg(author_id order by id))[1]) as author,
      (array_agg(excerpt order by id desc))[1] as excerpt, count(*) as reports, max(created_at) as last_at,
      min(status) as status, max(handled_at) as handled_at, public.gs_nick((array_agg(handled_by order by id desc))[1]) as handler,
      case kind when 'post' then exists (select 1 from public.board_posts p where p.id = target_id)
        else exists (select 1 from public.board_comments c where c.id = target_id) end as alive,
      jsonb_agg(jsonb_build_object('reason', reason, 'detail', detail, 'reporter', public.gs_nick(reporter_id), 'created_at', created_at) order by id) as items
    from public.board_reports where (status = 'open') = p_open
    group by kind, target_id order by max(created_at) desc limit 100) t);
end $$;

create or replace function public.admin_handle_report(p_kind text, p_id bigint, p_delete boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_admin();
begin
  update public.board_reports set status = case when p_delete then 'deleted' else 'kept' end, handled_by = me, handled_at = now()
    where kind = p_kind and target_id = p_id and status = 'open';
  if not found then raise exception '이미 처리한 신고입니다.'; end if;
  if p_delete then
    if p_kind = 'post' then
      delete from public.board_posts where id = p_id and board = 'free';
      -- 글과 함께 사라진 댓글의 신고도 정리합니다.
      update public.board_reports set status = 'deleted', handled_by = me, handled_at = now() where kind = 'comment' and post_id = p_id and status = 'open';
    else delete from public.board_comments where id = p_id; end if;
  end if;
end $$;

create or replace function public.board_page(p_board text, p_page int default 0, p_search text default '') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); q text := lower(public.gs_clean(p_search)); per int := 15; admin boolean := public.is_admin();
begin
  return jsonb_build_object('per_page', per, 'is_admin', admin,
    'open_reports', case when admin then (select count(distinct (kind, target_id)) from public.board_reports where status = 'open') end,
    'total', (select count(*) from public.board_posts where board = p_board and (q = '' or strpos(lower(title || ' ' || content), q) > 0)),
    'posts', coalesce((select jsonb_agg(to_jsonb(t) order by t.id desc) from (
      select p.id, p.title, public.gs_nick(p.user_id) as author, p.created_at, p.updated_at,
        (select count(*) from public.board_comments c where c.post_id = p.id) as comments,
        (select count(*) from public.board_likes l where l.post_id = p.id) as likes
      from public.board_posts p where p.board = p_board and (q = '' or strpos(lower(p.title || ' ' || p.content), q) > 0)
      order by p.id desc limit per offset greatest(coalesce(p_page, 0), 0) * per) t), '[]'));
end $$;

-- 기존 함수에 게시판 종류, 좋아요, 신고 여부, 권한을 더했습니다. 기존 항목은 그대로입니다.
create or replace function public.board_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); r jsonb; admin boolean := public.is_admin();
begin
  select jsonb_build_object('id', p.id, 'board', p.board, 'title', p.title, 'content', p.content, 'author', public.gs_nick(p.user_id), 'author_id', p.user_id,
      'mine', case when p.board = 'notice' then admin else p.user_id = me end,
      'can_delete', admin or (p.board = 'free' and p.user_id = me), 'is_author', p.user_id = me, 'created_at', p.created_at, 'updated_at', p.updated_at,
      'likes', (select count(*) from public.board_likes l where l.post_id = p.id),
      'liked', exists (select 1 from public.board_likes l where l.post_id = p.id and l.user_id = me),
      'reported', exists (select 1 from public.board_reports b where b.kind = 'post' and b.target_id = p.id and b.reporter_id = me),
      'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'content', c.content, 'author', public.gs_nick(c.user_id), 'author_id', c.user_id,
          'mine', c.user_id = me, 'can_delete', admin or c.user_id = me, 'created_at', c.created_at, 'updated_at', c.updated_at,
          'likes', (select count(*) from public.board_likes l where l.comment_id = c.id),
          'liked', exists (select 1 from public.board_likes l where l.comment_id = c.id and l.user_id = me),
          'reported', exists (select 1 from public.board_reports b where b.kind = 'comment' and b.target_id = c.id and b.reporter_id = me)) order by c.id)
        from public.board_comments c where c.post_id = p.id), '[]'))
    into r from public.board_posts p where p.id = p_id;
  if r is null then raise exception '삭제되었거나 없는 게시글입니다.' using hint = 'NOT_FOUND'; end if;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- 5. 데일리 퀘스트
--    매일 0시(한국 시간)에 새 퀘스트 3개로 바뀝니다. 모든 회원의 퀘스트가 같고, 60일 동안 같은 조합이 나오지 않습니다.
--    성공하면 XP를 한 번만 줍니다. (30 · 50 · 50)
-- ---------------------------------------------------------------------
create or replace function public.gs_daily_set(p_day date) returns table (slot int, xp int, metric text, goal numeric, title text)
language sql immutable set search_path = public, pg_temp as $$
  select v.slot, case v.slot when 1 then 30 else 50 end, v.metric, v.goal, v.title
  from (values
    (1, 3, 0, 'attendance', 1, '오늘 출석하기'),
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
  ) v(slot, size, nth, metric, goal, title)
  where p_day >= date '2026-12-27' and v.nth = (p_day - date '2026-12-27') % v.size
$$;

-- 그날의 진행 상황. 공부 시간은 저장한 기록만 세고, 자정을 넘긴 공부는 그날에 한 만큼만 셉니다.
create or replace function public.gs_daily_progress(p_user uuid, p_day date) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with span as materialized (select p_day::timestamp at time zone 'Asia/Seoul' as a, (p_day + 1)::timestamp at time zone 'Asia/Seoul' as b),
  study as (select s.subject, extract(epoch from least(s.ended_at, b) - greatest(s.started_at, a)) as seconds
    from public.study_sessions s, span where s.user_id = p_user and s.ended_at > a and s.started_at < b and s.ended_at > s.started_at)
  select jsonb_build_object(
    'total', (select floor(coalesce(sum(seconds), 0)) from study),
    'longest', (select floor(coalesce(max(seconds), 0)) from study),
    'subjects', (select count(*) from (select 1 from study group by subject having sum(seconds) >= 600) x),
    'attendance', (select count(*) from public.xp_ledger where user_id = p_user and source_type = 'attendance' and metadata->>'attendance_date' = p_day::text),
    'games', (select count(*) from public.word_games g, span where g.status = 'finished' and g.finished_at >= a and g.finished_at < b
          and p_user in (g.host_id, g.guest_id) and g.forfeited_by is distinct from p_user)
      + (select count(*) from public.party_players p join public.party_games g on g.id = p.game_id, span
          where p.user_id = p_user and p.left_at is null and p.ms > 0 and g.status = 'finished' and g.finished_at >= a and g.finished_at < b),
    'answers', (select count(*) from public.word_game_answers w, span where w.user_id = p_user and w.is_correct and w.answered_at >= a and w.answered_at < b)
      + (select coalesce(sum(p.correct), 0) from public.party_players p join public.party_games g on g.id = p.game_id, span
          where p.user_id = p_user and g.status = 'finished' and g.finished_at >= a and g.finished_at < b),
    'decks', (select count(*) from public.flashcard_decks d, span where d.user_id = p_user and d.created_at >= a and d.created_at < b),
    'cloze', (select count(*) from public.cloze_passages c, span where c.user_id = p_user and cardinality(c.blanks) > 0 and c.created_at >= a and c.created_at < b))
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
    from public.gs_daily_set(p_day) s where (m->>s.metric)::numeric >= s.goal
    on conflict (user_id, idempotency_key) do nothing;
end $$;

-- 공부를 저장하거나 출석하면 바로 확인합니다. 여기서 오류가 나도 공부 기록과 출석 저장은 막지 않습니다.
create or replace function public.gs_daily_study() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare d1 date := (new.started_at at time zone 'Asia/Seoul')::date; d2 date := (new.ended_at at time zone 'Asia/Seoul')::date;
begin
  begin
    if d1 <> d2 then perform public.gs_daily_award(new.user_id, d1); end if;
    perform public.gs_daily_award(new.user_id, d2);
  exception when others then
    raise warning 'gs_daily_study: %', sqlerrm;
  end;
  return null;
end $$;
create or replace trigger gs_daily_study after update of ended_at on public.study_sessions
  for each row when (old.ended_at is null and new.ended_at is not null) execute function public.gs_daily_study();

create or replace function public.gs_daily_attendance() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    perform public.gs_daily_award(new.user_id, (now() at time zone 'Asia/Seoul')::date);
  exception when others then
    raise warning 'gs_daily_attendance: %', sqlerrm;
  end;
  return null;
end $$;
-- 트리거는 이름 순서로 실행되므로 기존 attendance_xp_trigger가 출석 XP를 준 다음에 실행됩니다.
create or replace trigger gs_daily_attendance after insert on public.attendance
  for each row execute function public.gs_daily_attendance();

-- 화면에서 부르는 함수. 게임이나 카드 퀘스트는 이때 확인하며, 자정 직전에 끝낸 것도 놓치지 않게 어제 것도 함께 확인합니다.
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
    'resets_in', floor(extract(epoch from (today + 1)::timestamp at time zone 'Asia/Seoul' - now())),
    'items', (select jsonb_agg(jsonb_build_object('slot', s.slot, 'title', s.title, 'metric', s.metric, 'goal', s.goal, 'xp', s.xp, 'value', m->s.metric,
        'done', exists (select 1 from public.xp_ledger x where x.user_id = me and x.idempotency_key = 'daily:' || today || ':' || s.slot)) order by s.slot)
      from public.gs_daily_set(today) s));
end $$;

-- ---------------------------------------------------------------------
-- 권한: 필요한 것만 엽니다.
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any(array[
      'is_admin','gs_admin','follow_summary','set_follow','follow_list','my_group_unread','mark_group_read','rename_group','set_board_like','report_board',
      'admin_reports','admin_handle_report','board_page','board_get','gs_daily_set','gs_daily_progress','gs_daily_award','gs_daily_study','gs_daily_attendance',
      'my_daily_quests']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not like 'gs\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
