-- 회원 탈퇴, 상점의 타이머 소리, 업적 코인. 여러 번 실행해도 되고, 기존 기록은 바꾸지 않습니다.
begin;

-- ---------- 타이머 소리 ----------
-- sound: 공부하는 동안 나오는 배경 소리, alarm: 뽀모도로 알림음
alter table public.shop_items drop constraint if exists shop_items_kind_check;
alter table public.shop_items add constraint shop_items_kind_check check (kind in ('theme', 'timer', 'ticket', 'sound', 'alarm'));
insert into public.shop_items (id, kind, name, about, price, sort, month_limit) values
  ('sound:rain', 'sound', '빗소리', '창밖에 잔잔히 내리는 비', 250, 31, null),
  ('sound:waves', 'sound', '파도', '천천히 밀려왔다 나가는 바다', 250, 32, null),
  ('sound:fire', 'sound', '모닥불', '타닥타닥 타는 장작', 250, 33, null),
  ('sound:forest', 'sound', '숲속 새소리', '바람 부는 숲과 작은 새들', 250, 34, null),
  ('sound:clock', 'sound', '시계 초침', '1초에 한 번, 째깍째깍', 250, 35, null),
  ('alarm:bell', 'alarm', '맑은 종', '종이 세 번 울려요.', 100, 41, null),
  ('alarm:marimba', 'alarm', '마림바', '통통 튀는 밝은 소리', 100, 42, null),
  ('alarm:musicbox', 'alarm', '오르골', '태엽을 감은 오르골 소리', 100, 43, null)
on conflict (id) do nothing;

-- 타이머 화면은 그만 팝니다. (산 회원이 없습니다)
update public.shop_items set is_active = false where kind = 'timer';

-- ---------- 업적 코인 ----------
-- 쉬움 30, 보통 50, 어려움 100코인. 화면의 ACHIEVEMENT_COINS(achievements.html)와 함께 고칩니다.
alter table public.coin_ledger drop constraint if exists coin_ledger_kind_check;
alter table public.coin_ledger add constraint coin_ledger_kind_check
  check (kind in ('attendance', 'study', 'daily_quest', 'weekly_challenge', 'achievement', 'shop'));
create or replace function public.gs_achievement_coin(p_code text) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case difficulty when 'hard' then 100 when 'medium' then 50 else 30 end
    from public.achievement_definitions where code = p_code), 30)
$$;
revoke all on function public.gs_achievement_coin(text) from public, anon, authenticated;
create or replace function public.gs_coin_xp() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    perform public.gs_coin(new.user_id, case new.source_type when 'attendance' then 10 when 'daily_quest' then 5
        when 'achievement' then public.gs_achievement_coin(new.metadata->>'achievement_code') else 50 end,
      new.source_type, new.idempotency_key);
  exception when others then
    raise warning 'gs_coin_xp: %', sqlerrm;
  end;
  return null;
end $$;
create or replace trigger gs_coin_xp after insert on public.xp_ledger
  for each row when (new.source_type in ('attendance', 'daily_quest', 'weekly_challenge', 'achievement') and new.idempotency_key is not null)
  execute function public.gs_coin_xp();
-- 이미 깬 업적의 코인도 한 번만 드립니다.
insert into public.coin_ledger (user_id, amount, kind, idempotency_key)
  select user_id, public.gs_achievement_coin(metadata->>'achievement_code'), 'achievement', idempotency_key
  from public.xp_ledger where source_type = 'achievement' and idempotency_key is not null
  on conflict (user_id, idempotency_key) do nothing;

-- ---------- 회원 탈퇴 ----------
-- 로그인한 회원 자신의 계정만 지웁니다. 회원의 기록은 모두 auth.users에 이어져 있어 함께 지워집니다.
-- 그룹장이던 그룹은 남은 멤버에게 넘겨서, 다른 사람의 그룹이 없어지지 않게 합니다. 혼자 있던 그룹은 지워집니다.
-- 프로필 사진 파일은 SQL로 지울 수 없어 화면(mypage.html)에서 먼저 지웁니다.
create or replace function public.delete_account(p_confirm text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); g uuid; heir uuid;
begin
  if p_confirm is distinct from '탈퇴' then raise exception '탈퇴를 한 번 더 확인해 주세요.'; end if;
  if exists (select 1 from public.app_admins where user_id = me) then
    raise exception '관리자 계정은 탈퇴할 수 없습니다. 먼저 관리자 지정을 해제해 주세요.';
  end if;
  for g in select id from public.study_groups where owner_id = me order by id for update loop
    select user_id into heir from public.study_group_members where group_id = g and user_id <> me order by joined_at, user_id limit 1;
    if heir is not null then
      update public.study_groups set owner_id = heir where id = g;
      update public.study_group_invites set inviter_id = heir where group_id = g and inviter_id = me;
    end if;
  end loop;
  delete from auth.users where id = me;
end $$;
revoke all on function public.delete_account(text) from public, anon, authenticated;
grant execute on function public.delete_account(text) to authenticated;

commit;
