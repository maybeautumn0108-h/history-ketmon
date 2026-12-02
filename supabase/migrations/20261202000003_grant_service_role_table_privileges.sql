-- Explicit table grants for service_role (required on Postgres 17 Supabase projects with hardened Data API defaults)

GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.rooms,
  public.room_secrets,
  public.students,
  public.chat_logs,
  public.golden_bell_answers
TO service_role;
