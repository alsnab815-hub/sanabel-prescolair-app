-- Sanabel Préscolaire — Institution Announcements Board
-- Non-destructive additive migration with full Row Level Security (RLS).

CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_audience TEXT NOT NULL DEFAULT 'all'
    CHECK (target_audience IN ('all', 'parents', 'teachers', 'level', 'class')),
  target_level_id TEXT REFERENCES public.levels(id) ON DELETE SET NULL,
  target_class_id TEXT REFERENCES public.classes(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('normal', 'important')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcements_active_created
  ON public.announcements (is_active, created_at DESC);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS announcements_admin_all ON public.announcements;
CREATE POLICY announcements_admin_all
  ON public.announcements
  FOR ALL
  TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS announcements_authenticated_read ON public.announcements;
CREATE POLICY announcements_authenticated_read
  ON public.announcements
  FOR SELECT
  TO authenticated
  USING (
    is_active = TRUE
    AND current_setting('app.user_role', true) IN ('teacher', 'parent')
  );
