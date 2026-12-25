-- =====================================================================
-- GStudy 전체 랭킹
--   로그인한 사용자가 전체 회원의 닉네임과 총 XP만 볼 수 있게 합니다.
--   XP 상세 내역(xp_ledger)은 지금처럼 본인만 볼 수 있습니다.
-- =====================================================================
begin;

create or replace function public.xp_ranking() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception '로그인이 필요합니다.' using hint = 'LOGIN'; end if;
  return (
    with totals as (
      select p.id, p.nickname, greatest(0, coalesce(sum(x.amount), 0)) as xp
      from public.profiles p left join public.xp_ledger x on x.user_id = p.id
      group by p.id, p.nickname)
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nickname', nickname, 'xp', xp, 'rank', place, 'is_me', id = me)
                              order by place, nickname, id), '[]')
    from (select *, rank() over (order by xp desc) as place from totals) t);
end $$;
revoke all on function public.xp_ranking() from public, anon, authenticated;
grant execute on function public.xp_ranking() to authenticated;

notify pgrst, 'reload schema';
commit;
