-- =============================================================================
-- مؤسسة السنابل للتربية والتعليم الأولي — Institution Al-Sanabel
-- Migration: 202701010003_assessment_delivery_workflow.sql
-- ترحيل إضافي آمن (غير مدمر) لاستكمال دورة حياة الاستمارات:
--   1. draft (مسودة لدى المربية)
--   2. submitted (مرسلة إلى الإدارة)
--   3. under_review (قيد المراجعة لدى الإدارة)
--   4. validated (مصادق عليها)
--   5. sent_to_parent (مرسلة إلى ولي الأمر)
--   6. viewed_by_parent (تم الاطلاع عليها من طرف ولي الأمر)
--   + reopened (مُعاد فتحها للتعديل من طرف الإدارة)
--
-- كما يُصلح سبب اختفاء الاستمارات عن ولي الأمر في PostgreSQL (حفظ teacher_name_snapshot
-- دون الاعتماد على INNER JOIN مع جدول users المحمي بـ RLS، وتضييق RLS لولي الأمر
-- بحيث لا يرى إلا الاستمارات المرسلة إليه فعلياً).
-- =============================================================================

BEGIN;

-- 1. أعمدة تتبع المراجعة والإرسال والاطلاع ولقطة اسم المربية (إضافية غير مدمرة)
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS teacher_name_snapshot TEXT NOT NULL DEFAULT '';

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS reviewed_by TEXT REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS sent_to_parent_by TEXT REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS sent_to_parent_at TIMESTAMPTZ;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS viewed_by_parent_at TIMESTAMPTZ;

-- 2. ملء لقطة اسم المربية للاستمارات الموجودة مسبقاً دون تعديل أي بيانات أخرى
UPDATE public.assessments a
SET teacher_name_snapshot = u.full_name
FROM public.users u
WHERE u.id = a.teacher_id
  AND COALESCE(a.teacher_name_snapshot, '') = '';

-- 3. تحديث قيد حالات الاستمارة ليشمل جميع مراحل سير العمل المعتمدة
ALTER TABLE public.assessments
  DROP CONSTRAINT IF EXISTS assessments_validation_status_check;

ALTER TABLE public.assessments
  ADD CONSTRAINT assessments_validation_status_check
  CHECK (
    validation_status IN (
      'draft',
      'submitted',
      'under_review',
      'validated',
      'sent_to_parent',
      'viewed_by_parent',
      'reopened'
    )
  );

-- 4. فهرس لتسريع استعلامات ولي الأمر والإدارة حسب حالة الإرسال
CREATE INDEX IF NOT EXISTS idx_assessments_parent_delivery
  ON public.assessments(child_id, school_year_id, period_id, validation_status);

-- 5. تشديد سياسة RLS على الاستمارات: ولي الأمر يرى فقط استمارات أطفاله التي أرسلتها الإدارة إليه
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
      AND public.assessments.validation_status IN ('sent_to_parent', 'viewed_by_parent')
      AND EXISTS (
        SELECT 1 FROM public.parent_child_relationships pcr
        WHERE pcr.parent_id = current_setting('app.user_id', true)
          AND pcr.child_id = public.assessments.child_id
      )
    )
  );

-- 6. دالة آمنة لتسجيل اطلاع ولي الأمر على استماراته المرسلة دون منحه صلاحية UPDATE عامة
CREATE OR REPLACE FUNCTION public.mark_assessments_viewed_by_parent(
  p_child_id TEXT,
  p_school_year_id TEXT,
  p_period_id TEXT
) RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := current_setting('app.user_role', true);
  v_uid TEXT := current_setting('app.user_id', true);
  v_updated INTEGER := 0;
BEGIN
  IF v_role IS DISTINCT FROM 'parent' OR v_uid IS NULL OR v_uid = '' THEN
    RETURN 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.parent_child_relationships pcr
    WHERE pcr.parent_id = v_uid
      AND pcr.child_id = p_child_id
  ) THEN
    RETURN 0;
  END IF;

  UPDATE public.assessments
  SET
    validation_status = 'viewed_by_parent',
    viewed_by_parent_at = COALESCE(viewed_by_parent_at, NOW())
  WHERE child_id = p_child_id
    AND school_year_id = p_school_year_id
    AND period_id = p_period_id
    AND validation_status = 'sent_to_parent';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_assessments_viewed_by_parent(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_assessments_viewed_by_parent(TEXT, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.mark_assessments_viewed_by_parent(TEXT, TEXT, TEXT) TO authenticated;

COMMIT;
