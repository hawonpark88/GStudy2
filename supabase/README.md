# GStudy 새 기능 설정

## 1. 데이터베이스 (필수)
Supabase 대시보드 → SQL Editor에서 아래 파일 내용을 **순서대로** 붙여넣고 실행합니다.
실행 전에 Database → Backups에서 백업을 확인하는 것을 권장합니다.

1. `migrations/20261223000001_gstudy_features.sql` : 학년, 닉네임 중복 방지, 플래시카드, 게임, 지문, 그룹, 게시판, 욕설 차단
2. `migrations/20261223000002_profile_photos.sql` : 프로필 사진 크기·형식 제한
3. `migrations/20261225000001_goals_and_achievements.sql` : 주간 목표, 성장 기록, 추가 업적 39개
4. `migrations/20261225000002_ranking.sql` : 전체 회원 랭킹
5. `migrations/20261225000003_group_chat.sql` : 공부 그룹 채팅
6. `migrations/20261225000004_quiz_reviews.sql` : 과목별 게임의 복습 목록
7. `migrations/20261225000005_weekly_challenges.sql` : 매주 월요일에 바뀌는 주간 도전
8. `migrations/20261225000006_timer_save.sql` : 타이머 기록 저장하기
9. `migrations/20261225000007_timer_sync.sql` : 타이머 요청 줄이기 (일시정지 지연 해결)
10. `migrations/20261227000001_party_battle.sql` : 다인원 단어 대결
11. `migrations/20261227000002_social_board_quests.sql` : 팔로우, 안 읽은 메시지, 그룹 이름 변경, 공지사항, 좋아요, 신고, 데일리 퀘스트
12. `migrations/20261227000003_friends.sql` : 메인페이지의 맞팔 친구와 순위 차이

모든 파일은 여러 번 실행해도 되고, 오류가 나면 그 파일의 변경은 전부 취소됩니다.

## 2. AI 사진 인식 (선택)

기본 사진·파일 인식은 브라우저 안에서 무료로 동작해 아래 설정이 필요 없습니다(`file-reader.js`, `ocr/`). 아래를 설정하면 'AI 인식' 버튼이 추가로 나타납니다.
설정하지 않아도 직접 입력으로 모든 기능을 쓸 수 있습니다.

1. https://platform.claude.com 에서 API 키를 만들고 월 사용 한도를 정합니다.
2. Supabase → Edge Functions → Secrets에 `ANTHROPIC_API_KEY` 이름으로 저장합니다. 코드나 채팅에는 넣지 마세요.
3. 이름이 `ai-scan`인 함수를 만들고 `functions/ai-scan/index.ts` 내용을 배포합니다. 함수의 JWT 확인(Verify JWT) 설정은 끕니다.
   로그인 확인은 함수가 직접 합니다.
   명령어를 쓴다면: `npx supabase functions deploy ai-scan --project-ref qhlrfjngxxqkiaywdyco`

모델은 기본 `claude-haiku-5-5`이며 `AI_MODEL` 비밀 값으로 바꿀 수 있습니다. 한 사람당 하루 20회까지 쓸 수 있고,
횟수는 SQL의 `consume_ai_quota()`에 있는 `daily` 값으로 조정합니다.

## 3. 기존 중복 닉네임
기존 닉네임은 삭제하거나 바꾸지 않습니다. 중복 사용자는 마이페이지에서 변경 안내를 봅니다.
남은 중복은 SQL Editor에서 확인합니다.

    select * from public.nickname_duplicates;

모두 정리된 뒤 원하면 `optional_nickname_unique_index.sql`로 고유 인덱스를 추가합니다.

## 4. 욕설 목록 관리
    -- 차단 단어 추가 (contains: 포함되면 차단, exact: 단어 전체가 같을 때만 차단)
    insert into public.profanity_words (word, kind) values ('새단어', 'contains');
    -- 정상 단어가 막힐 때 예외 추가
    insert into public.profanity_exceptions (word) values ('정상단어');
    -- 문장 시험
    select public.contains_profanity('시험할 문장');

화면과 서버가 같은 목록을 쓰므로 코드를 고칠 필요가 없습니다.

## 5. 관리자 지정
공지사항 쓰기와 신고 처리는 관리자만 할 수 있습니다. SQL Editor에서 닉네임으로 지정합니다.

    insert into public.app_admins (user_id) select id from public.profiles where nickname = '닉네임';
    -- 해제
    delete from public.app_admins where user_id = (select id from public.profiles where nickname = '닉네임');
