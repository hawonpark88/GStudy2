-- 욕설 필터 보강: "~새끼"류와 장애 비하 표현
--   '새끼'는 '새끼 고양이', '고래는 새끼를 낳는다'처럼 정상으로도 쓰는 말이라 단어 목록으로 막지 않고 앞뒤 말을 함께 봅니다.
--   '장애인'도 정상 단어이므로 그대로 두고, 비하로 쓴 꼴만 막습니다.
--   규칙은 gs_profanity_patterns() 한 곳에만 있고, 화면(profanity-filter.js)도 이 규칙을 받아서 씁니다.
begin;

insert into public.profanity_words (word)
select unnest(array['ㅅㄲ','ㅅ끼','새ㄲ','ㅅㅐㄲㅣ','색끼','섀끼','쉐끼','쉑끼','쌔끼','찐따','저능아','정박아','정신병자'])
on conflict do nothing;
insert into public.profanity_exceptions (word) values ('색끼리') on conflict do nothing;

-- join: 띄어 쓴 말을 붙이는 규칙 / clear: 정상 표현(먼저 지움) / bad: 남은 글에서 막을 표현
create or replace function public.gs_profanity_patterns() returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  with a as (select '고양이|강아지|송아지|망아지|병아리|호랑이|원숭이|거북이|거북|부엉이|올빼미|고슴도치|두더지|코끼리|기린|사자|표범|치타|여우|늑대|너구리|다람쥐|햄스터|토끼|돼지|염소|사슴|노루|고라니|하마|악어|도마뱀|개구리|두꺼비|고래|돌고래|상어|물개|물범|바다표범|펭귄|오리|거위|비둘기|제비|까치|까마귀|독수리|참새|캥거루|코알라|판다|수달|박쥐|낙타|얼룩말|하이에나|미어캣|물고기|연어|곤충|거미|동물|포유류|파충류|조류|짐승|가축|어미|암컷|수컷' as n)
  select jsonb_build_object(
    'join', jsonb_build_array('새 끼(?= |야|들)'),
    'clear', jsonb_build_array(
      '(' || n || ')(들?의|네)? ?새끼',
      '(^| )(소|말|곰|양|새|쥐|뱀|닭|용)(의)? ?새끼',
      '(^| )(미운 ?우리|우리|내|제|첫|갓난|갓 ?태어난|어린|아기) ?새끼',
      '새끼 ?(손가락|손톱|발가락|발톱|줄|치기)',
      '(^| )새끼 ?(' || n || ')',
      '새끼 ?(곰|양|쥐|뱀|닭|새|소|말)(?= |은 |는 |이 |가 |을 |를 |의 |들)'),
    'bad', jsonb_build_array(
      '[가-힣ㄱ-ㅎㅏ-ㅣ]새끼',
      '(^| )(이|그|저|요|니|야|씨|애|놈|이런|저런|그런|이딴|그딴|미친|나쁜|못된|더러운|멍청한|한심한|찌질한|망할|썩을|빌어먹을|재수 ?없는|싸가지 ?없는|개념 ?없는|같은) 새끼',
      '장애(인|자)?들? 새끼',
      '(^| )새끼(야|들아|냐|ㅋ)',
      '(이|그|저|미친|나쁜|장애|장애인) ?새[키퀴](?= |야|들|가 |는 |ㅋ)',
      '장애(인|자)?들? ?(놈|년)(?= |아|들|이 |은 |같)',
      '장애인 ?같(네|냐|다|음|아|은 ?(놈|년|애))',
      '(^| )(너|넌|니|얘|쟤|걔|이거|저거) ?장애(인|자)?(이냐|냐|임|네|니|ㅋ)',
      '^ 장애(인|자)?(이냐|냐|임|네|ㅋ)',
      '(^| )애자(냐|임|같|네|ㅋ)'))
  from a
$$;

-- 단어 사이 기호와 숫자를 뺀 글(앞뒤에 빈칸을 붙임)에서 위 규칙을 찾습니다.
create or replace function public.gs_bad_phrase(p_text text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v text; r jsonb := public.gs_profanity_patterns(); x text;
begin
  select ' ' || coalesce(string_agg(w, ' ' order by n), '') || ' ' into v from (
    select regexp_replace(t, '[^가-힣ㄱ-ㅎㅏ-ㅣa-z]', '', 'g') as w, n
      from regexp_split_to_table(lower(normalize(coalesce(p_text, ''), NFC)), '\s+') with ordinality as s(t, n)) q where w <> '';
  for x in select jsonb_array_elements_text(r->'join') loop v := regexp_replace(v, x, '새끼', 'g'); end loop;
  for x in select jsonb_array_elements_text(r->'clear') loop v := regexp_replace(v, x, ' ', 'g'); end loop;
  return exists (select 1 from jsonb_array_elements_text(r->'bad') as b(x) where v ~ b.x);
end $$;

create or replace function public.contains_profanity(p_text text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare raw text; t text; prev text := ''; run text := '';
begin
  if public.gs_bad_phrase(p_text) then return true; end if;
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
    'exceptions', (select coalesce(jsonb_agg(word), '[]') from public.profanity_exceptions),
    'patterns', public.gs_profanity_patterns())
$$;

revoke all on function public.gs_profanity_patterns(), public.gs_bad_phrase(text) from public, anon, authenticated;

commit;
