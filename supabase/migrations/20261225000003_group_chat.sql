-- =====================================================================
-- GStudy 공부 그룹 채팅
--   그룹 멤버만 읽고 쓸 수 있습니다. 테이블은 직접 열 수 없고,
--   아래 함수가 요청마다 멤버인지 확인합니다. 욕설은 게시판과 같은 규칙으로 막습니다.
--   20261223000001_gstudy_features.sql 다음에 실행합니다. 여러 번 실행해도 안전합니다.
-- =====================================================================
begin;

create table if not exists public.group_messages (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.study_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists group_messages_group_idx on public.group_messages (group_id, id desc);
create index if not exists group_messages_user_idx on public.group_messages (user_id, created_at desc);
alter table public.group_messages enable row level security;
revoke all on public.group_messages from public, anon, authenticated;

-- 내가 이 그룹에 들어온 시각. 멤버가 아니면 오류입니다.
create or replace function public.gs_member_since(p_group uuid) returns timestamptz
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare since timestamptz;
begin
  select joined_at into since from public.study_group_members where group_id = p_group and user_id = public.gs_me();
  if since is null then raise exception '그룹 멤버만 볼 수 있습니다.' using hint = 'NOT_MEMBER'; end if;
  return since;
end $$;

-- 들어온 뒤의 최근 200개. p_after보다 새 메시지만 내용을 보내고, ids로 지워진 메시지를 알 수 있습니다.
create or replace function public.group_chat(p_group uuid, p_after bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); since timestamptz := public.gs_member_since(p_group);
begin
  return (
    with recent as (select * from public.group_messages where group_id = p_group and created_at >= since order by id desc limit 200)
    select jsonb_build_object('ids', coalesce(jsonb_agg(id order by id), '[]'),
      'messages', coalesce(jsonb_agg(jsonb_build_object('id', id, 'nickname', public.gs_nick(user_id), 'is_me', user_id = me,
          'content', content, 'created_at', created_at) order by id) filter (where id > coalesce(p_after, 0)), '[]'))
    from recent);
end $$;

create or replace function public.send_group_message(p_group uuid, p_content text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); body text := public.gs_clean(p_content);
begin
  perform public.gs_member_since(p_group);
  if body = '' then raise exception '메시지를 입력해 주세요.'; end if;
  if char_length(body) > 500 then raise exception '메시지는 500자까지 보낼 수 있습니다.'; end if;
  if public.contains_profanity(body) then
    raise exception '부적절한 표현이 있어 보낼 수 없습니다. 표현을 수정해 주세요.' using hint = 'PROFANITY';
  end if;
  if (select count(*) from public.group_messages where user_id = me and created_at > now() - interval '10 seconds') >= 8 then
    raise exception '메시지를 너무 빠르게 보내고 있어요. 잠시 후 다시 보내 주세요.';
  end if;
  insert into public.group_messages (group_id, user_id, content) values (p_group, me, body);
end $$;

-- 내 메시지는 내가, 그룹장은 그룹의 모든 메시지를 지울 수 있습니다.
create or replace function public.delete_group_message(p_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  delete from public.group_messages m using public.study_groups g
    where m.id = p_id and g.id = m.group_id
      and exists (select 1 from public.study_group_members x where x.group_id = g.id and x.user_id = me)
      and (m.user_id = me or g.owner_id = me);
  if not found then raise exception '이 메시지를 지울 수 없습니다.'; end if;
end $$;

-- 내 그룹마다 다른 사람이 보낸 마지막 메시지 번호 (목록의 "새 메시지" 표시용)
create or replace function public.my_group_chats() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(m.group_id, (select max(id) from public.group_messages g
      where g.group_id = m.group_id and g.user_id <> m.user_id and g.created_at >= m.joined_at)), '{}')
  from public.study_group_members m where m.user_id = auth.uid()
$$;

revoke all on function public.gs_member_since(uuid), public.group_chat(uuid, bigint), public.send_group_message(uuid, text),
  public.delete_group_message(bigint), public.my_group_chats() from public, anon, authenticated;
grant execute on function public.group_chat(uuid, bigint), public.send_group_message(uuid, text),
  public.delete_group_message(bigint), public.my_group_chats() to authenticated;

notify pgrst, 'reload schema';
commit;
