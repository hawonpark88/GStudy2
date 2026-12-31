-- 상점 가격과 코인 지급량 조정. 여러 번 실행해도 되고, 코인이 줄어드는 회원은 없습니다.
begin;

update public.shop_items set price = 3000 where kind = 'theme';
update public.shop_items set price = 500 where id = 'ticket:shield';
update public.shop_items set price = 2000 where id = 'ticket:name';
update public.shop_items set about = '작고 부드러운 똑딱 소리' where id = 'sound:clock';
update public.shop_items set about = '밀려와 부서지고 거품이 되어 물러나는 바다' where id = 'sound:waves';

-- 업적 코인: 쉬움 100, 보통 300, 어려움 700. 화면의 ACHIEVEMENT_COINS(achievements.html)와 함께 고칩니다.
create or replace function public.gs_achievement_coin(p_code text) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case difficulty when 'hard' then 700 when 'medium' then 300 else 100 end
    from public.achievement_definitions where code = p_code), 100)
$$;
revoke all on function public.gs_achievement_coin(text) from public, anon, authenticated;

-- 출석 30, 데일리 퀘스트 20, 주간 도전은 난이도(XP 100, 200, 300)에 따라 100, 150, 200코인
create or replace function public.gs_coin_xp() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    perform public.gs_coin(new.user_id, case new.source_type when 'attendance' then 30 when 'daily_quest' then 20
        when 'achievement' then public.gs_achievement_coin(new.metadata->>'achievement_code')
        else case when new.amount >= 300 then 200 when new.amount >= 200 then 150 else 100 end end,
      new.source_type, new.idempotency_key);
  exception when others then
    raise warning 'gs_coin_xp: %', sqlerrm;
  end;
  return null;
end $$;

-- 저장한 공부 시간 25분마다 20코인. 하루에 80코인까지입니다.
create or replace function public.gs_coin_study_day(p_user uuid, p_day date) returns void
language sql security definer set search_path = public, pg_temp as $$
  select public.gs_coin(p_user, 20, 'study', 'study:' || p_day || ':' || n)
  from generate_series(1, least(4, floor((public.gs_daily_progress(p_user, p_day)->>'total')::numeric / 1500)::int)) n
$$;

-- 이미 받은 업적 코인도 새 기준에 맞춰 올려 드립니다.
update public.coin_ledger c set amount = public.gs_achievement_coin(x.metadata->>'achievement_code')
  from public.xp_ledger x
  where c.kind = 'achievement' and x.user_id = c.user_id and x.idempotency_key = c.idempotency_key
    and c.amount < public.gs_achievement_coin(x.metadata->>'achievement_code');

commit;
