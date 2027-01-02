-- Sanabel Préscolaire — Moroccan Preschool Lesson Plans (الجذاذات التربوية) & Admin Live Notifications
-- Non-destructive additive migration with full Row Level Security (RLS).

CREATE TABLE IF NOT EXISTS public.lesson_plans (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  class_id TEXT REFERENCES public.classes(id) ON DELETE SET NULL,
  level_code TEXT NOT NULL DEFAULT 'GS',
  specialty TEXT NOT NULL DEFAULT 'Arabe',
  project_theme TEXT NOT NULL,
  sub_theme TEXT NOT NULL DEFAULT '',
  learning_domain TEXT NOT NULL,
  activity_title TEXT NOT NULL,
  week_label TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  objectives TEXT NOT NULL DEFAULT '',
  didactic_tools TEXT NOT NULL DEFAULT '',
  phase_observation TEXT NOT NULL DEFAULT '',
  phase_practice TEXT NOT NULL DEFAULT '',
  phase_application TEXT NOT NULL DEFAULT '',
  evaluation_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'reviewed', 'approved')),
  admin_feedback TEXT NOT NULL DEFAULT '',
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lesson_plans_teacher_updated
  ON public.lesson_plans (teacher_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_lesson_plans_status_submitted
  ON public.lesson_plans (status, submitted_at DESC);

ALTER TABLE public.lesson_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lesson_plans_admin_all ON public.lesson_plans;
CREATE POLICY lesson_plans_admin_all
  ON public.lesson_plans
  FOR ALL
  TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS lesson_plans_teacher_own ON public.lesson_plans;
CREATE POLICY lesson_plans_teacher_own
  ON public.lesson_plans
  FOR ALL
  TO authenticated
  USING (
    current_setting('app.user_role', true) = 'teacher'
    AND teacher_id = current_setting('app.user_id', true)
  )
  WITH CHECK (
    current_setting('app.user_role', true) = 'teacher'
    AND teacher_id = current_setting('app.user_id', true)
  );

CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('lesson_plan_submitted', 'assessment_saved', 'assessment_submitted')),
  actor_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  target_tab TEXT NOT NULL DEFAULT 'results',
  entity_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_read_created
  ON public.admin_notifications (is_read, created_at DESC);

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_notifications_admin_all ON public.admin_notifications;
CREATE POLICY admin_notifications_admin_all
  ON public.admin_notifications
  FOR ALL
  TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');
