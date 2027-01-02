-- Sanabel Préscolaire — Unified Child Absence Management System (تدبير غياب الأطفال)
-- Non-destructive additive migration with full Row Level Security (RLS) and deduplication.

ALTER TABLE public.children
  ADD COLUMN IF NOT EXISTS arabic_name TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.child_absences (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  absence_date TEXT NOT NULL,
  session_period TEXT NOT NULL DEFAULT 'full_day'
    CHECK (session_period IN ('morning', 'afternoon', 'full_day')),
  week_key TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'educator'
    CHECK (source IN ('excel_import', 'educator', 'admin')),
  recorded_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  recorded_by_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (child_id, absence_date, session_period)
);

CREATE INDEX IF NOT EXISTS idx_child_absences_child_date
  ON public.child_absences (child_id, absence_date DESC);

CREATE INDEX IF NOT EXISTS idx_child_absences_date
  ON public.child_absences (absence_date DESC);

ALTER TABLE public.child_absences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS child_absences_admin_all ON public.child_absences;
CREATE POLICY child_absences_admin_all
  ON public.child_absences
  FOR ALL
  TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS child_absences_teacher_assigned ON public.child_absences;
CREATE POLICY child_absences_teacher_assigned
  ON public.child_absences
  FOR ALL
  TO authenticated
  USING (
    current_setting('app.user_role', true) = 'teacher'
    AND EXISTS (
      SELECT 1
      FROM public.children ch
      JOIN public.teacher_assignments ta ON ta.class_id = ch.class_id
      WHERE ch.id = child_absences.child_id
        AND ta.teacher_id = current_setting('app.user_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.user_role', true) = 'teacher'
    AND EXISTS (
      SELECT 1
      FROM public.children ch
      JOIN public.teacher_assignments ta ON ta.class_id = ch.class_id
      WHERE ch.id = child_absences.child_id
        AND ta.teacher_id = current_setting('app.user_id', true)
    )
  );

DROP POLICY IF EXISTS child_absences_parent_own ON public.child_absences;
CREATE POLICY child_absences_parent_own
  ON public.child_absences
  FOR SELECT
  TO authenticated
  USING (
    current_setting('app.user_role', true) = 'parent'
    AND EXISTS (
      SELECT 1
      FROM public.parent_child_relationships pcr
      WHERE pcr.child_id = child_absences.child_id
        AND pcr.parent_id = current_setting('app.user_id', true)
    )
  );
