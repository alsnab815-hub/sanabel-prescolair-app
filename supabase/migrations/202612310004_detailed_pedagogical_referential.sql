-- =============================================================================
-- ترقية المرجع التربوي المفصل — مؤسسة السنابل للتربية والتعليم الأولي
-- المسار التربوي: المجال الرئيسي -> المجال الفرعي -> المهارة المحددة -> الوصف -> توصية الدعم
-- مع حماية التاريخ التربوي للطفل من الحذف عند تعديل أو إيقاف المهارات
-- =============================================================================

ALTER TABLE public.assessment_domains
  ADD COLUMN IF NOT EXISTS description_ar TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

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

ALTER TABLE public.skills
  ADD COLUMN IF NOT EXISTS subdomain_id TEXT REFERENCES public.assessment_subdomains(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS levels_json JSONB NOT NULL DEFAULT '["PS","MS","GS"]'::jsonb,
  ADD COLUMN IF NOT EXISTS description_ar TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS support_tip_ar TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.assessment_results
  ADD COLUMN IF NOT EXISTS skill_title_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS skill_desc_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS subdomain_title_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS domain_title_snapshot TEXT NOT NULL DEFAULT '';

ALTER TABLE public.assessment_subdomains ENABLE ROW LEVEL SECURITY;

CREATE POLICY "subdomains_read_authenticated"
  ON public.assessment_subdomains FOR SELECT
  TO authenticated
  USING (TRUE);

CREATE POLICY "subdomains_write_admin"
  ON public.assessment_subdomains FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));
