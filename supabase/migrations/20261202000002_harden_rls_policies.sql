-- Harden teacher-only RLS policies so anonymous student JWTs can never satisfy teacher policies.
-- Uses non-destructive ALTER POLICY in-place.

ALTER POLICY rooms_teacher_select
  ON public.rooms
  USING (
    teacher_id = (SELECT auth.uid())
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  );

ALTER POLICY rooms_teacher_insert
  ON public.rooms
  WITH CHECK (
    teacher_id = (SELECT auth.uid())
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  );

ALTER POLICY rooms_teacher_update
  ON public.rooms
  USING (
    teacher_id = (SELECT auth.uid())
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  )
  WITH CHECK (
    teacher_id = (SELECT auth.uid())
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  );

ALTER POLICY rooms_teacher_delete
  ON public.rooms
  USING (
    teacher_id = (SELECT auth.uid())
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  );

ALTER POLICY room_secrets_teacher_all
  ON public.room_secrets
  USING (
    (SELECT private.is_room_teacher(room_id))
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  )
  WITH CHECK (
    (SELECT private.is_room_teacher(room_id))
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  );

ALTER POLICY students_teacher_update
  ON public.students
  USING (
    (SELECT private.is_room_teacher(room_id))
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  )
  WITH CHECK (
    (SELECT private.is_room_teacher(room_id))
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  );

ALTER POLICY golden_bell_answers_teacher_update
  ON public.golden_bell_answers
  USING (
    (SELECT private.is_room_teacher(room_id))
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  )
  WITH CHECK (
    (SELECT private.is_room_teacher(room_id))
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), FALSE) = FALSE
  );
