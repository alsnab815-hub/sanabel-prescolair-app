-- Sanabel AI — Centralized Governance, Rate Limiting & Cost Monitoring
-- Lightweight 2-table schema with strict Row Level Security (RLS) and automatic 30-day retention.

CREATE TABLE IF NOT EXISTS public.ai_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allow_teacher BOOLEAN NOT NULL DEFAULT TRUE,
  allow_parent BOOLEAN NOT NULL DEFAULT TRUE,
  allow_child BOOLEAN NOT NULL DEFAULT TRUE,
  daily_limit_admin INTEGER NOT NULL DEFAULT 150,
  daily_limit_teacher INTEGER NOT NULL DEFAULT 60,
  daily_limit_parent INTEGER NOT NULL DEFAULT 30,
  daily_limit_child INTEGER NOT NULL DEFAULT 25,
  retention_days INTEGER NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.ai_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_role TEXT NOT NULL CHECK (user_role IN ('admin', 'teacher', 'parent')),
  space_mode TEXT NOT NULL CHECK (space_mode IN ('admin', 'teacher', 'parent', 'child')),
  provider TEXT NOT NULL DEFAULT 'sanabel_local',
  model TEXT NOT NULL DEFAULT 'grounded-v1',
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
  used_db_context BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_created
  ON public.ai_usage_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_created
  ON public.ai_usage_logs (created_at DESC);

ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_settings_read_auth ON public.ai_settings;
CREATE POLICY ai_settings_read_auth
  ON public.ai_settings
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS ai_settings_admin_write ON public.ai_settings;
CREATE POLICY ai_settings_admin_write
  ON public.ai_settings
  FOR ALL
  TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS ai_usage_admin_all ON public.ai_usage_logs;
CREATE POLICY ai_usage_admin_all
  ON public.ai_usage_logs
  FOR ALL
  TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS ai_usage_own_select ON public.ai_usage_logs;
CREATE POLICY ai_usage_own_select
  ON public.ai_usage_logs
  FOR SELECT
  TO authenticated
  USING (user_id = current_setting('app.user_id', true));

DROP POLICY IF EXISTS ai_usage_own_insert ON public.ai_usage_logs;
CREATE POLICY ai_usage_own_insert
  ON public.ai_usage_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = current_setting('app.user_id', true));
