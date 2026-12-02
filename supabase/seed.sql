-- Phase 2 테스트용 샘플 수업 방 (방 코드: HIST01)
-- Supabase SQL Editor에서 초기 마이그레이션 적용 후 실행하면 바로 학생 입장을 테스트할 수 있습니다.

WITH inserted_room AS (
  INSERT INTO public.rooms (room_code, topic, status)
  VALUES ('HIST01', '조선 후기 상품 화폐 경제의 발달', 'TEACHING')
  ON CONFLICT (room_code) DO UPDATE
    SET topic = EXCLUDED.topic
  RETURNING id
)
INSERT INTO public.room_secrets (room_id, hidden_keywords)
SELECT id, ARRAY['대동법', '균역법', '상평통보', '모내기법', '공인']
FROM inserted_room
ON CONFLICT (room_id) DO UPDATE
  SET hidden_keywords = EXCLUDED.hidden_keywords,
      updated_at = NOW();
