-- =============================================================================
-- مؤسسة السنابل للتربية والتعليم الأولي — Institution Al-Sanabel
-- Migration: 202701010005_french_8_domains_4_levels.sql
-- ترحيل إضافي آمن (غير مدمر) لتفعيل المستويات الأربعة على المجالات التربوية الثمانية للفرنسية:
--   - Acquis (acquired)
--   - Non acquis (not_acquired)
--   - En cours d'acquisition (in_progress)
--   - Non évalué (not_evaluated)
--
-- يحافظ الترحيل على جميع المجالات الثمانية الحالية (dom_fr_1..dom_fr_8) وعناوينها
-- دون حذف أو استبدال أي تقييم أو بيانات سابقة.
-- =============================================================================

BEGIN;

-- 1. توسيع قيد scale_type في assessment_domains لقبول domain_4
ALTER TABLE public.assessment_domains
  DROP CONSTRAINT IF EXISTS assessment_domains_scale_type_check;

ALTER TABLE public.assessment_domains
  ADD CONSTRAINT assessment_domains_scale_type_check
  CHECK (scale_type IN ('skill_3', 'value_2', 'quran_3', 'domain_4'));

-- 2. توسيع قيد status في assessment_results لقبول not_evaluated
ALTER TABLE public.assessment_results
  DROP CONSTRAINT IF EXISTS assessment_results_status_check;

ALTER TABLE public.assessment_results
  ADD CONSTRAINT assessment_results_status_check
  CHECK (status IN ('acquired', 'in_progress', 'not_acquired', 'not_evaluated'));

-- 3. تفعيل scale_type = 'domain_4' حصرياً على المجالات التربوية الثمانية للفرنسية دون تغيير عناوينها
UPDATE public.assessment_domains
SET scale_type = 'domain_4'
WHERE id IN (
  'dom_fr_1', 'dom_fr_2', 'dom_fr_3', 'dom_fr_4',
  'dom_fr_5', 'dom_fr_6', 'dom_fr_7', 'dom_fr_8'
);

-- 4. إضافة عنصر التقييم المباشر لكل مجال من المجالات الثمانية للفرنسية (مع الحفاظ على العناوين الموجودة)
INSERT INTO public.skills (
  id, domain_id, subdomain_id, level_id, levels_json,
  title_ar, title_fr, description_ar, support_tip_ar, sort_order, is_active, is_archived
)
SELECT
  'sk_sub_fr_' || d.sort_order || '_1_1',
  d.id,
  'sub_fr_' || d.sort_order || '_1',
  NULL,
  '["PS","MS","GS"]'::jsonb,
  d.title_ar,
  d.title_fr,
  COALESCE(d.description_ar, ''),
  '',
  1,
  TRUE,
  FALSE
FROM public.assessment_domains d
WHERE d.id IN (
  'dom_fr_1', 'dom_fr_2', 'dom_fr_3', 'dom_fr_4',
  'dom_fr_5', 'dom_fr_6', 'dom_fr_7', 'dom_fr_8'
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
