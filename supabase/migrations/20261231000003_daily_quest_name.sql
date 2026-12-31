-- '오늘의 퀘스트'를 '데일리 퀘스트'로 부릅니다. (상점의 설명 글만 바꿉니다)
update public.shop_items set about = '데일리 퀘스트 하나를 다른 퀘스트로 바꿔요.' where id = 'ticket:quest';
