-- 선택 사항: 기존 중복 닉네임이 모두 정리된 뒤에만 실행하세요.
-- 1) 남은 중복 확인 (결과가 0줄이어야 합니다)
select * from public.nickname_duplicates;
-- 2) 0줄이면 아래 줄의 주석을 풀고 실행합니다. 중복이 남아 있으면 오류로 멈추며 데이터는 바뀌지 않습니다.
-- create unique index profiles_nickname_key_unique on public.profiles (public.nickname_key(nickname)) where public.nickname_key(nickname) <> '';
