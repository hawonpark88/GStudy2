-- =====================================================================
-- GStudy 메인페이지의 맞팔 친구
--   서로 팔로우한 사람의 프로필과 전체 순위를 돌려줍니다. 순위는 랭킹 페이지(xp_ranking)와 같은 방법으로 셉니다.
--   기존 테이블과 함수는 변경하지 않습니다. 20261227000002_social_board_quests.sql 다음에 실행합니다.
--   여러 번 실행해도 안전합니다.
-- =====================================================================
begin;

create or replace function public.my_friends() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me();
begin
  return (
    with totals as (
      select p.id, greatest(0, coalesce(sum(x.amount), 0)) as xp
      from public.profiles p left join public.xp_ledger x on x.user_id = p.id
      group by p.id),
    ranked as (select id, xp, rank() over (order by xp desc) as place from totals),
    mutual as (
      select r.id, r.xp, r.place, p.avatar_url, public.gs_nick(r.id) as nickname
      from public.follows a
      join public.follows b on b.follower_id = a.followee_id and b.followee_id = me
      join ranked r on r.id = a.followee_id
      join public.profiles p on p.id = r.id
      where a.follower_id = me),
    shown as (select * from mutual order by place, nickname, id limit 100)
    select jsonb_build_object(
      'me', coalesce((select jsonb_build_object('rank', place, 'xp', xp) from ranked where id = me),
                     jsonb_build_object('rank', (select count(*) + 1 from ranked where xp > 0), 'xp', 0)),
      'total', (select count(*) from mutual),
      'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nickname', nickname, 'avatar_url', avatar_url, 'xp', xp, 'rank', place)
                                            order by place, nickname, id), '[]') from shown)));
end $$;
revoke all on function public.my_friends() from public, anon, authenticated;
grant execute on function public.my_friends() to authenticated;

notify pgrst, 'reload schema';
commit;
