-- ============================================================================
-- Yeokketmon (역켓몬) Initial Schema, Indexes, RLS Policies, and Realtime Setup
-- ============================================================================

-- 1. Non-exposed schema for RLS helper functions (prevents circular RLS lookups)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- 2. Tables
-- 2.1 수업 방 테이블
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(6) UNIQUE NOT NULL,
  teacher_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  topic TEXT NOT NULL,
  hidden_keywords TEXT[] NOT NULL DEFAULT '{}',
  status VARCHAR(20) NOT NULL DEFAULT 'TEACHING'
    CHECK (status IN ('TEACHING', 'GOLDEN_BELL', 'EMERGENCY_REVIEW', 'FINISHED')),
  current_question JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.2 비공개 방 키워드 저장소 (Realtime rooms 브로드캐스트로 학생에게 노출되지 않도록 분리 가능)
CREATE TABLE IF NOT EXISTS public.room_secrets (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  hidden_keywords TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.3 학생 및 역켓몬 상태 테이블
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  auth_user_id UUID NOT NULL,
  student_name VARCHAR(50) NOT NULL,
  agent_name VARCHAR(50) NOT NULL,
  hp INT NOT NULL DEFAULT 3 CHECK (hp >= 0),
  turn_count INT NOT NULL DEFAULT 0 CHECK (turn_count >= 0),
  self_correction_count INT NOT NULL DEFAULT 0 CHECK (self_correction_count >= 0),
  knowledge_dex JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT students_room_auth_unique UNIQUE (room_id, auth_user_id)
);

-- 2.4 구술 대화 로그 테이블 (과정 평가 및 감사 증빙용)
CREATE TABLE IF NOT EXISTS public.chat_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  role VARCHAR(10) NOT NULL CHECK (role IN ('user', 'model')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.5 골든벨 문항별 답안 및 채점 테이블
CREATE TABLE IF NOT EXISTS public.golden_bell_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  question_id VARCHAR(50) NOT NULL,
  agent_answer TEXT NOT NULL,
  evidence_quote TEXT,
  is_correct BOOLEAN,
  ai_feedback TEXT,
  teacher_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT golden_bell_answers_unique UNIQUE (room_id, student_id, question_id)
);

-- 3. Indexes (Foreign Keys & RLS / Query Paths)
CREATE INDEX IF NOT EXISTS rooms_teacher_id_idx
  ON public.rooms (teacher_id);

CREATE INDEX IF NOT EXISTS students_room_id_idx
  ON public.students (room_id);

CREATE INDEX IF NOT EXISTS students_auth_user_id_idx
  ON public.students (auth_user_id);

CREATE INDEX IF NOT EXISTS chat_logs_student_created_idx
  ON public.chat_logs (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS golden_bell_answers_room_question_idx
  ON public.golden_bell_answers (room_id, question_id);

CREATE INDEX IF NOT EXISTS golden_bell_answers_student_id_idx
  ON public.golden_bell_answers (student_id);

-- 4. RLS Helper Functions (SECURITY DEFINER in private schema with explicit auth.uid() checks)
CREATE OR REPLACE FUNCTION private.is_room_teacher(target_room_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.rooms r
    WHERE r.id = target_room_id
      AND r.teacher_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION private.is_room_student(target_room_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.students s
    WHERE s.room_id = target_room_id
      AND s.auth_user_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION private.can_read_student(target_student_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.students s
    LEFT JOIN public.rooms r ON r.id = s.room_id
    WHERE s.id = target_student_id
      AND (
        s.auth_user_id = (SELECT auth.uid())
        OR r.teacher_id = (SELECT auth.uid())
      )
  );
$$;

REVOKE ALL ON FUNCTION private.is_room_teacher(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_room_student(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_read_student(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_room_teacher(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_room_student(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_read_student(UUID) TO authenticated, service_role;

-- 5. Row Level Security (RLS)
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.golden_bell_answers ENABLE ROW LEVEL SECURITY;

-- 5.1 rooms policies
CREATE POLICY rooms_teacher_select
  ON public.rooms FOR SELECT
  TO authenticated
  USING (teacher_id = (SELECT auth.uid()));

CREATE POLICY rooms_student_select
  ON public.rooms FOR SELECT
  TO authenticated
  USING ((SELECT private.is_room_student(id)));

CREATE POLICY rooms_teacher_insert
  ON public.rooms FOR INSERT
  TO authenticated
  WITH CHECK (teacher_id = (SELECT auth.uid()));

CREATE POLICY rooms_teacher_update
  ON public.rooms FOR UPDATE
  TO authenticated
  USING (teacher_id = (SELECT auth.uid()))
  WITH CHECK (teacher_id = (SELECT auth.uid()));

CREATE POLICY rooms_teacher_delete
  ON public.rooms FOR DELETE
  TO authenticated
  USING (teacher_id = (SELECT auth.uid()));

-- 5.2 room_secrets policies (teachers only; never exposed to students)
CREATE POLICY room_secrets_teacher_all
  ON public.room_secrets FOR ALL
  TO authenticated
  USING ((SELECT private.is_room_teacher(room_id)))
  WITH CHECK ((SELECT private.is_room_teacher(room_id)));

-- 5.3 students policies
CREATE POLICY students_owner_or_teacher_select
  ON public.students FOR SELECT
  TO authenticated
  USING (
    auth_user_id = (SELECT auth.uid())
    OR (SELECT private.is_room_teacher(room_id))
  );

CREATE POLICY students_teacher_update
  ON public.students FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_room_teacher(room_id)))
  WITH CHECK ((SELECT private.is_room_teacher(room_id)));

-- 5.4 chat_logs policies (Worker inserts via service_role; students/teachers read only their scope)
CREATE POLICY chat_logs_owner_or_teacher_select
  ON public.chat_logs FOR SELECT
  TO authenticated
  USING ((SELECT private.can_read_student(student_id)));

-- 5.5 golden_bell_answers policies
CREATE POLICY golden_bell_answers_select
  ON public.golden_bell_answers FOR SELECT
  TO authenticated
  USING (
    (SELECT private.can_read_student(student_id))
    OR (SELECT private.is_room_teacher(room_id))
  );

CREATE POLICY golden_bell_answers_teacher_update
  ON public.golden_bell_answers FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_room_teacher(room_id)))
  WITH CHECK ((SELECT private.is_room_teacher(room_id)));

-- 6. Explicit Data API Role Grants (with RLS enforced above)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_secrets TO authenticated;
GRANT SELECT, UPDATE ON public.students TO authenticated;
GRANT SELECT ON public.chat_logs TO authenticated;
GRANT SELECT, UPDATE ON public.golden_bell_answers TO authenticated;

-- 7. Supabase Realtime Publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'students'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'golden_bell_answers'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.golden_bell_answers;
  END IF;
END
$$;
