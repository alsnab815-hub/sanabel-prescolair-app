-- =============================================================================
-- مؤسسة السنابل للتربية والتعليم الأولي — Institution Al-Sanabel
-- Migration: 202701010002_assessment_validation_workflow.sql
-- ترحيل إضافي آمن (غير مدمر) لإضافة دورة المصادقة على الاستمارات والتحكم بالتزامن (version)
--
-- ملاحظة: السجلات الموجودة مسبقاً تأخذ افتراضياً validation_status = 'validated'
-- حتى لا تختفي أي نتائج سابقة معتمدة عن أولياء الأمور.
-- =============================================================================

BEGIN;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS validation_status TEXT NOT NULL DEFAULT 'validated';

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS validated_by TEXT REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assessments_validation_status_check'
  ) THEN
    ALTER TABLE public.assessments
      ADD CONSTRAINT assessments_validation_status_check
      CHECK (validation_status IN ('draft', 'submitted', 'validated', 'reopened'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_assessments_validation_status
  ON public.assessments(school_year_id, period_id, validation_status);

COMMIT;
