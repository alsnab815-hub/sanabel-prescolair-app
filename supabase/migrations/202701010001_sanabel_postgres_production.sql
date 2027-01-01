-- =============================================================================
-- مؤسسة السنابل للتربية والتعليم الأولي — Institution Al-Sanabel
-- Migration: 202701010001_sanabel_postgres_production.sql
-- مخطط PostgreSQL الإنتاجي الكامل (19 جدولاً) مع الفهارس وسياسات RLS الصارمة
--
-- ملاحظات أمنية معتمدة:
-- 1. لا يوجد أي وصول عام (anon) لبيانات الأطفال أو المستخدمين أو التقييمات.
-- 2. تفعيل Row Level Security (RLS) على جميع الجداول في public.
-- 3. جميع سياسات RLS تفرض العزل الحقيقي بين الإدارة والأستاذ (حسب التخصص والقسم) وولي الأمر (طفله فقط).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. البيانات الوصفية وإعدادات المؤسسة ومعايير التنبيه
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.institution_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name_ar TEXT NOT NULL DEFAULT 'مؤسسة السنابل للتربية والتعليم الأولي',
  name_fr TEXT NOT NULL DEFAULT 'Institution Al-Sanabel – École préscolaire privée',
  name_en TEXT NOT NULL DEFAULT 'Al-Sanabel Private Preschool Institution',
  address TEXT NOT NULL DEFAULT 'الأندلس بوسكورة المجموعة واحد العمارة 2 الطابق الأول',
  logo_data_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.alert_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  min_evaluated_for_alert INTEGER NOT NULL DEFAULT 3,
  support_not_acquired_min INTEGER NOT NULL DEFAULT 2,
  intensive_not_acquired_min INTEGER NOT NULL DEFAULT 4,
  urgent_not_acquired_min INTEGER NOT NULL DEFAULT 5,
  urgent_not_acquired_ratio DOUBLE PRECISION NOT NULL DEFAULT 0.6,
  class_weakness_ratio DOUBLE PRECISION NOT NULL DEFAULT 0.4,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. السنوات الدراسية والفترات (فترتان معتمدتان: Première & Deuxième période)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_years (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.periods (
  id TEXT PRIMARY KEY,
  school_year_id TEXT NOT NULL REFERENCES public.school_years(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (school_year_id, code)
);

-- -----------------------------------------------------------------------------
-- 3. المستويات الدراسية والأقسام (PS, MS, GS / CLP1..CLGS3)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.levels (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS public.classes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  level_id TEXT NOT NULL REFERENCES public.levels(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. المستخدمون والجلسات (كلمات المرور مشفّرة scrypt$ فقط — لا نص مكشوف)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  username TEXT UNIQUE,
  password_hash TEXT NOT NULL CHECK (password_hash LIKE 'scrypt$%'),
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'parent')),
  specialties_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  levels_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 5. الأطفال وإسنادات الأساتذة وربط أولياء الأمور
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.children (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teacher_assignments (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  specialty TEXT NOT NULL CHECK (specialty IN ('Arabe', 'Français', 'Anglais', 'Coran')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, specialty)
);

CREATE TABLE IF NOT EXISTS public.parent_child_relationships (
  parent_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (parent_id, child_id)
);

-- -----------------------------------------------------------------------------
-- 6. المرجع التربوي المفصل (المجال الرئيسي <- المجال الفرعي <- المهارة)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assessment_domains (
  id TEXT PRIMARY KEY,
  specialty TEXT NOT NULL CHECK (specialty IN ('Arabe', 'Français', 'Anglais', 'Coran')),
  title_ar TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  description_ar TEXT NOT NULL DEFAULT '',
  scale_type TEXT NOT NULL DEFAULT 'skill_3' CHECK (scale_type IN ('skill_3', 'value_2', 'quran_3')),
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.assessment_subdomains (
  id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL REFERENCES public.assessment_domains(id) ON DELETE RESTRICT,
  title_ar TEXT NOT NULL,
  title_fr TEXT NOT NULL DEFAULT '',
  description_ar TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.skills (
  id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL REFERENCES public.assessment_domains(id) ON DELETE RESTRICT,
  subdomain_id TEXT REFERENCES public.assessment_subdomains(id) ON DELETE SET NULL,
  level_id TEXT REFERENCES public.levels(id) ON DELETE SET NULL,
  levels_json JSONB NOT NULL DEFAULT '["PS","MS","GS"]'::jsonb,
  title_ar TEXT NOT NULL,
  title_fr TEXT NOT NULL DEFAULT '',
  description_ar TEXT NOT NULL DEFAULT '',
  support_tip_ar TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE
);

-- -----------------------------------------------------------------------------
-- 7. استمارات التقييم المشتركة ونتائجها التفصيلية
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assessments (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  teacher_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  level_id TEXT NOT NULL REFERENCES public.levels(id) ON DELETE RESTRICT,
  school_year_id TEXT NOT NULL REFERENCES public.school_years(id) ON DELETE RESTRICT,
  period_id TEXT NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT,
  specialty TEXT NOT NULL CHECK (specialty IN ('Arabe', 'Français', 'Anglais', 'Coran')),
  general_notes TEXT NOT NULL DEFAULT '',
  difficulties TEXT NOT NULL DEFAULT '',
  support_needed TEXT NOT NULL DEFAULT '',
  recommendations TEXT NOT NULL DEFAULT '',
  share_with_parent BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (child_id, school_year_id, period_id, specialty)
);

CREATE TABLE IF NOT EXISTS public.assessment_results (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES public.skills(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('acquired', 'in_progress', 'not_acquired')),
  skill_title_snapshot TEXT NOT NULL DEFAULT '',
  skill_desc_snapshot TEXT NOT NULL DEFAULT '',
  subdomain_title_snapshot TEXT NOT NULL DEFAULT '',
  domain_title_snapshot TEXT NOT NULL DEFAULT '',
  UNIQUE (assessment_id, skill_id)
);

-- -----------------------------------------------------------------------------
-- 8. سجل النشاط (داخلي للإدارة فقط) وتفاعلات أولياء الأمور الاختيارية
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'parent')),
  event_type TEXT NOT NULL,
  child_id TEXT REFERENCES public.children(id) ON DELETE SET NULL,
  period_id TEXT REFERENCES public.periods(id) ON DELETE SET NULL,
  specialty TEXT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.parent_feedback (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  school_year_id TEXT NOT NULL REFERENCES public.school_years(id) ON DELETE CASCADE,
  period_id TEXT NOT NULL REFERENCES public.periods(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL CHECK (reaction IN ('happy', 'neutral', 'concerned', 'grateful')),
  comment TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (parent_id, child_id, school_year_id, period_id)
);

-- -----------------------------------------------------------------------------
-- 9. الفهارس (Indexes) لتحسين أداء الاستعلامات والروابط الأجنبية
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_periods_school_year ON public.periods(school_year_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_classes_level ON public.classes(level_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON public.sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_children_class ON public.children(class_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_teacher ON public.teacher_assignments(teacher_id, class_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_class ON public.teacher_assignments(class_id, specialty);
CREATE INDEX IF NOT EXISTS idx_pcr_child ON public.parent_child_relationships(child_id);
CREATE INDEX IF NOT EXISTS idx_domains_specialty ON public.assessment_domains(specialty, sort_order) WHERE is_archived = FALSE;
CREATE INDEX IF NOT EXISTS idx_subdomains_domain ON public.assessment_subdomains(domain_id, sort_order) WHERE is_archived = FALSE;
CREATE INDEX IF NOT EXISTS idx_skills_domain_sub ON public.skills(domain_id, subdomain_id, sort_order) WHERE is_archived = FALSE;
CREATE INDEX IF NOT EXISTS idx_assessments_child_period ON public.assessments(child_id, school_year_id, period_id);
CREATE INDEX IF NOT EXISTS idx_assessments_teacher ON public.assessments(teacher_id, school_year_id);
CREATE INDEX IF NOT EXISTS idx_results_assessment ON public.assessment_results(assessment_id);
CREATE INDEX IF NOT EXISTS idx_results_skill ON public.assessment_results(skill_id);
CREATE INDEX IF NOT EXISTS idx_activity_user_event ON public.activity_logs(user_id, event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_child_period ON public.parent_feedback(child_id, school_year_id, period_id);

-- -----------------------------------------------------------------------------
-- 10. تفعيل Row Level Security (RLS) ومنع الوصول العام (anon) تماماً
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
  END IF;
END $$;

ALTER TABLE public.schema_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schema_meta FORCE ROW LEVEL SECURITY;
ALTER TABLE public.institution_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institution_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.alert_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.school_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_years FORCE ROW LEVEL SECURITY;
ALTER TABLE public.periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.periods FORCE ROW LEVEL SECURITY;
ALTER TABLE public.levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.levels FORCE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.children ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.children FORCE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.parent_child_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_child_relationships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_domains FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_subdomains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_subdomains FORCE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_results FORCE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.parent_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_feedback FORCE ROW LEVEL SECURITY;

-- سياسات RLS دقيقة مبنية على سياق الجلسة الموثق (app.user_id / app.user_role)
-- ملاحظة: لا توجد أي سياسة عامة (USING true) على بيانات الأطفال أو المستخدمين أو التقييمات.

-- 10.1 جداول إدارية حصرية (الإدارة فقط)
DROP POLICY IF EXISTS "admin_only_schema_meta" ON public.schema_meta;
CREATE POLICY "admin_only_schema_meta" ON public.schema_meta
  FOR ALL TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "admin_only_alert_settings" ON public.alert_settings;
CREATE POLICY "admin_only_alert_settings" ON public.alert_settings
  FOR ALL TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "admin_only_activity_logs" ON public.activity_logs;
DROP POLICY IF EXISTS "activity_logs_admin_read_manage" ON public.activity_logs;
CREATE POLICY "activity_logs_admin_read_manage" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "activity_logs_admin_modify" ON public.activity_logs;
CREATE POLICY "activity_logs_admin_modify" ON public.activity_logs
  FOR UPDATE TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "activity_logs_admin_delete" ON public.activity_logs;
CREATE POLICY "activity_logs_admin_delete" ON public.activity_logs
  FOR DELETE TO authenticated
  USING (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "activity_logs_insert_self_or_admin" ON public.activity_logs;
CREATE POLICY "activity_logs_insert_self_or_admin" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    current_setting('app.user_role', true) = 'admin'
    OR (
      user_id = current_setting('app.user_id', true)
      AND role = current_setting('app.user_role', true)
    )
  );

DROP POLICY IF EXISTS "admin_or_self_sessions" ON public.sessions;
CREATE POLICY "admin_or_self_sessions" ON public.sessions
  FOR ALL TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR user_id = current_setting('app.user_id', true)
  )
  WITH CHECK (
    current_setting('app.user_role', true) = 'admin'
    OR user_id = current_setting('app.user_id', true)
  );

-- 10.2 إعدادات المؤسسة والمراجع التربوية (قراءة للمصادقين، تعديل للإدارة فقط)
DROP POLICY IF EXISTS "read_institution_authenticated" ON public.institution_settings;
CREATE POLICY "read_institution_authenticated" ON public.institution_settings
  FOR SELECT TO authenticated
  USING (current_setting('app.user_role', true) IN ('admin', 'teacher', 'parent'));

DROP POLICY IF EXISTS "write_institution_admin" ON public.institution_settings;
CREATE POLICY "write_institution_admin" ON public.institution_settings
  FOR ALL TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

-- 10.3 المستخدمون: الإدارة ترى الكل، والأستاذ/ولي الأمر يرى حسابه فقط
DROP POLICY IF EXISTS "users_select_scoped" ON public.users;
CREATE POLICY "users_select_scoped" ON public.users
  FOR SELECT TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR id = current_setting('app.user_id', true)
  );

DROP POLICY IF EXISTS "users_write_admin" ON public.users;
DROP POLICY IF EXISTS "users_insert_admin" ON public.users;
CREATE POLICY "users_insert_admin" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "users_delete_admin" ON public.users;
CREATE POLICY "users_delete_admin" ON public.users
  FOR DELETE TO authenticated
  USING (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "users_update_admin_or_self" ON public.users;
CREATE POLICY "users_update_admin_or_self" ON public.users
  FOR UPDATE TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR id = current_setting('app.user_id', true)
  )
  WITH CHECK (
    current_setting('app.user_role', true) = 'admin'
    OR (
      id = current_setting('app.user_id', true)
      AND role = current_setting('app.user_role', true)
    )
  );

-- 10.4 الأطفال: الإدارة ترى الكل، الأستاذ يرى أطفال أقسامه المسندة فقط، ولي الأمر يرى طفله فقط
DROP POLICY IF EXISTS "children_select_scoped" ON public.children;
CREATE POLICY "children_select_scoped" ON public.children
  FOR SELECT TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR (
      current_setting('app.user_role', true) = 'teacher'
      AND EXISTS (
        SELECT 1 FROM public.teacher_assignments ta
        WHERE ta.teacher_id = current_setting('app.user_id', true)
          AND ta.class_id = public.children.class_id
      )
    )
    OR (
      current_setting('app.user_role', true) = 'parent'
      AND EXISTS (
        SELECT 1 FROM public.parent_child_relationships pcr
        WHERE pcr.parent_id = current_setting('app.user_id', true)
          AND pcr.child_id = public.children.id
      )
    )
  );

DROP POLICY IF EXISTS "children_write_admin" ON public.children;
CREATE POLICY "children_write_admin" ON public.children
  FOR ALL TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

-- 10.5 إسنادات الأساتذة وربط أولياء الأمور
DROP POLICY IF EXISTS "assignments_select_scoped" ON public.teacher_assignments;
CREATE POLICY "assignments_select_scoped" ON public.teacher_assignments
  FOR SELECT TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR teacher_id = current_setting('app.user_id', true)
  );

DROP POLICY IF EXISTS "assignments_write_admin" ON public.teacher_assignments;
CREATE POLICY "assignments_write_admin" ON public.teacher_assignments
  FOR ALL TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "pcr_select_scoped" ON public.parent_child_relationships;
CREATE POLICY "pcr_select_scoped" ON public.parent_child_relationships
  FOR SELECT TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR parent_id = current_setting('app.user_id', true)
  );

DROP POLICY IF EXISTS "pcr_write_admin" ON public.parent_child_relationships;
CREATE POLICY "pcr_write_admin" ON public.parent_child_relationships
  FOR ALL TO authenticated
  USING (current_setting('app.user_role', true) = 'admin')
  WITH CHECK (current_setting('app.user_role', true) = 'admin');

-- 10.6 استمارات التقييم: عزل صارم حسب الدور والقسم والتخصص المسجل في حساب الأستاذ
DROP POLICY IF EXISTS "assessments_select_scoped" ON public.assessments;
CREATE POLICY "assessments_select_scoped" ON public.assessments
  FOR SELECT TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR (
      current_setting('app.user_role', true) = 'teacher'
      AND EXISTS (
        SELECT 1
        FROM public.teacher_assignments ta
        JOIN public.users u ON u.id = ta.teacher_id
        JOIN public.levels l ON l.id = public.assessments.level_id
        WHERE ta.teacher_id = current_setting('app.user_id', true)
          AND ta.class_id = public.assessments.class_id
          AND ta.specialty = public.assessments.specialty
          AND (
            u.specialties_json ? public.assessments.specialty
            OR (l.code = 'PS' AND public.assessments.specialty = 'Coran' AND u.specialties_json ? 'Arabe')
          )
      )
    )
    OR (
      current_setting('app.user_role', true) = 'parent'
      AND EXISTS (
        SELECT 1 FROM public.parent_child_relationships pcr
        WHERE pcr.parent_id = current_setting('app.user_id', true)
          AND pcr.child_id = public.assessments.child_id
      )
    )
  );

DROP POLICY IF EXISTS "assessments_write_teacher_or_admin" ON public.assessments;
CREATE POLICY "assessments_write_teacher_or_admin" ON public.assessments
  FOR ALL TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR (
      current_setting('app.user_role', true) = 'teacher'
      AND EXISTS (
        SELECT 1
        FROM public.teacher_assignments ta
        JOIN public.users u ON u.id = ta.teacher_id
        JOIN public.levels l ON l.id = public.assessments.level_id
        WHERE ta.teacher_id = current_setting('app.user_id', true)
          AND ta.class_id = public.assessments.class_id
          AND ta.specialty = public.assessments.specialty
          AND (
            u.specialties_json ? public.assessments.specialty
            OR (l.code = 'PS' AND public.assessments.specialty = 'Coran' AND u.specialties_json ? 'Arabe')
          )
      )
    )
  )
  WITH CHECK (
    current_setting('app.user_role', true) = 'admin'
    OR (
      current_setting('app.user_role', true) = 'teacher'
      AND EXISTS (
        SELECT 1
        FROM public.teacher_assignments ta
        JOIN public.users u ON u.id = ta.teacher_id
        JOIN public.levels l ON l.id = public.assessments.level_id
        WHERE ta.teacher_id = current_setting('app.user_id', true)
          AND ta.class_id = public.assessments.class_id
          AND ta.specialty = public.assessments.specialty
          AND (
            u.specialties_json ? public.assessments.specialty
            OR (l.code = 'PS' AND public.assessments.specialty = 'Coran' AND u.specialties_json ? 'Arabe')
          )
      )
    )
  );

-- 10.7 نتائج التقييم التفصيلية: تتبع صلاحية الاستمارة الأم تماماً
DROP POLICY IF EXISTS "results_select_scoped" ON public.assessment_results;
CREATE POLICY "results_select_scoped" ON public.assessment_results
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.assessments a
      WHERE a.id = public.assessment_results.assessment_id
    )
  );

DROP POLICY IF EXISTS "results_write_teacher_or_admin" ON public.assessment_results;
CREATE POLICY "results_write_teacher_or_admin" ON public.assessment_results
  FOR ALL TO authenticated
  USING (
    current_setting('app.user_role', true) IN ('admin', 'teacher')
    AND EXISTS (
      SELECT 1 FROM public.assessments a
      WHERE a.id = public.assessment_results.assessment_id
    )
  )
  WITH CHECK (
    current_setting('app.user_role', true) IN ('admin', 'teacher')
    AND EXISTS (
      SELECT 1 FROM public.assessments a
      WHERE a.id = public.assessment_results.assessment_id
    )
  );

-- 10.8 تفاعلات أولياء الأمور: ولي الأمر يقرأ/يكتب تفاعله لطفله فقط، والإدارة ترى الكل
DROP POLICY IF EXISTS "feedback_scoped" ON public.parent_feedback;
CREATE POLICY "feedback_scoped" ON public.parent_feedback
  FOR ALL TO authenticated
  USING (
    current_setting('app.user_role', true) = 'admin'
    OR (
      current_setting('app.user_role', true) = 'parent'
      AND parent_id = current_setting('app.user_id', true)
      AND EXISTS (
        SELECT 1 FROM public.parent_child_relationships pcr
        WHERE pcr.parent_id = current_setting('app.user_id', true)
          AND pcr.child_id = public.parent_feedback.child_id
      )
    )
  )
  WITH CHECK (
    current_setting('app.user_role', true) = 'admin'
    OR (
      current_setting('app.user_role', true) = 'parent'
      AND parent_id = current_setting('app.user_id', true)
      AND EXISTS (
        SELECT 1 FROM public.parent_child_relationships pcr
        WHERE pcr.parent_id = current_setting('app.user_id', true)
          AND pcr.child_id = public.parent_feedback.child_id
      )
    )
  );

-- 10.9 الجداول المرجعية التربوية (قراءة للمصادقين، تعديل للإدارة فقط)
DROP POLICY IF EXISTS "ref_read_school_years" ON public.school_years;
CREATE POLICY "ref_read_school_years" ON public.school_years FOR SELECT TO authenticated USING (current_setting('app.user_role', true) IN ('admin', 'teacher', 'parent'));
DROP POLICY IF EXISTS "ref_write_school_years" ON public.school_years;
CREATE POLICY "ref_write_school_years" ON public.school_years FOR ALL TO authenticated USING (current_setting('app.user_role', true) = 'admin') WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "ref_read_periods" ON public.periods;
CREATE POLICY "ref_read_periods" ON public.periods FOR SELECT TO authenticated USING (current_setting('app.user_role', true) IN ('admin', 'teacher', 'parent'));
DROP POLICY IF EXISTS "ref_write_periods" ON public.periods;
CREATE POLICY "ref_write_periods" ON public.periods FOR ALL TO authenticated USING (current_setting('app.user_role', true) = 'admin') WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "ref_read_levels" ON public.levels;
CREATE POLICY "ref_read_levels" ON public.levels FOR SELECT TO authenticated USING (current_setting('app.user_role', true) IN ('admin', 'teacher', 'parent'));
DROP POLICY IF EXISTS "ref_write_levels" ON public.levels;
CREATE POLICY "ref_write_levels" ON public.levels FOR ALL TO authenticated USING (current_setting('app.user_role', true) = 'admin') WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "ref_read_classes" ON public.classes;
CREATE POLICY "ref_read_classes" ON public.classes FOR SELECT TO authenticated USING (current_setting('app.user_role', true) IN ('admin', 'teacher', 'parent'));
DROP POLICY IF EXISTS "ref_write_classes" ON public.classes;
CREATE POLICY "ref_write_classes" ON public.classes FOR ALL TO authenticated USING (current_setting('app.user_role', true) = 'admin') WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "ref_read_domains" ON public.assessment_domains;
CREATE POLICY "ref_read_domains" ON public.assessment_domains FOR SELECT TO authenticated USING (current_setting('app.user_role', true) IN ('admin', 'teacher', 'parent'));
DROP POLICY IF EXISTS "ref_write_domains" ON public.assessment_domains;
CREATE POLICY "ref_write_domains" ON public.assessment_domains FOR ALL TO authenticated USING (current_setting('app.user_role', true) = 'admin') WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "ref_read_subdomains" ON public.assessment_subdomains;
CREATE POLICY "ref_read_subdomains" ON public.assessment_subdomains FOR SELECT TO authenticated USING (current_setting('app.user_role', true) IN ('admin', 'teacher', 'parent'));
DROP POLICY IF EXISTS "ref_write_subdomains" ON public.assessment_subdomains;
CREATE POLICY "ref_write_subdomains" ON public.assessment_subdomains FOR ALL TO authenticated USING (current_setting('app.user_role', true) = 'admin') WITH CHECK (current_setting('app.user_role', true) = 'admin');

DROP POLICY IF EXISTS "ref_read_skills" ON public.skills;
CREATE POLICY "ref_read_skills" ON public.skills FOR SELECT TO authenticated USING (current_setting('app.user_role', true) IN ('admin', 'teacher', 'parent'));
DROP POLICY IF EXISTS "ref_write_skills" ON public.skills;
CREATE POLICY "ref_write_skills" ON public.skills FOR ALL TO authenticated USING (current_setting('app.user_role', true) = 'admin') WITH CHECK (current_setting('app.user_role', true) = 'admin');

COMMIT;
