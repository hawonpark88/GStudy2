-- =====================================================================
-- GStudy 타이머 요청을 한 번으로 줄이기
--   일시정지·저장·초기화를 하고 결과까지 한 번에 돌려줍니다.
--   p_seconds는 버튼을 누른 순간까지 잰 시간(초)입니다. 요청이 늦게 도착한 만큼을 빼는 데만 쓰여서,
--   서버가 잰 시간보다 길어질 수는 없습니다. 기존 테이블과 함수는 변경하지 않습니다.
--   20261225000006_timer_save.sql 다음에 실행합니다. 여러 번 실행해도 안전합니다.
-- =====================================================================
begin;

create or replace function public.timer_sync(p_action text default 'state', p_seconds numeric default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.gs_me(); since timestamptz; saved jsonb := '[]';
begin
  if p_action in ('pause', 'save') then
    select started_at into since from public.study_sessions where user_id = me and ended_at is null;
    perform public.timer_pause();
    if since is not null and p_seconds between 0 and 10000000 then
      update public.study_unsaved
        set ended_at = least(ended_at, started_at + make_interval(secs => greatest(p_seconds, 0.001)::double precision))
        where user_id = me and started_at = since;
    end if;
    if p_action = 'save' then
      select coalesce(jsonb_agg(jsonb_build_object('subject', subject, 'started_at', started_at, 'ended_at', ended_at) order by started_at), '[]')
        into saved from public.study_unsaved where user_id = me;
      perform public.timer_save();
    end if;
  elsif p_action = 'discard' then
    perform public.timer_discard();
  end if;
  return jsonb_build_object('now', clock_timestamp(), 'saved', saved,
    'active', (select jsonb_build_object('subject', subject, 'started_at', started_at)
      from public.study_sessions where user_id = me and ended_at is null limit 1),
    'unsaved', (select coalesce(jsonb_agg(jsonb_build_object('subject', subject, 'started_at', started_at, 'ended_at', ended_at) order by started_at), '[]')
      from public.study_unsaved where user_id = me));
end $$;
revoke all on function public.timer_sync(text, numeric) from public, anon, authenticated;
grant execute on function public.timer_sync(text, numeric) to authenticated;

notify pgrst, 'reload schema';
commit;
