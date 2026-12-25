-- 프로필 사진 저장소에 서버 쪽 제한을 겁니다: 3MB 이하의 JPG, PNG, WEBP만 허용
-- 업로드 권한 정책은 이미 올바르게 설정되어 있어 바꾸지 않습니다. 기존 사진도 그대로 유지됩니다.
update storage.buckets
set file_size_limit = 3145728,
    allowed_mime_types = array['image/jpeg','image/png','image/webp']
where id = 'profile-photos';
