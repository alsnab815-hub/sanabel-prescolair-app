-- Sanabel Préscolaire — Electronic Signatures for Educators & Teachers
-- Non-destructive, additive migration: stores each educator's own electronic signature
-- bound to their account (teacher_signed_by) and assessment row, with exact timestamp.
-- Existing RLS policies on public.assessments automatically protect these columns.

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS teacher_signature_data_url TEXT;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS teacher_signed_at TIMESTAMPTZ;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS teacher_signed_by TEXT REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_assessments_teacher_signed_by
  ON public.assessments (teacher_signed_by)
  WHERE teacher_signed_by IS NOT NULL;
