-- Sanabel Préscolaire — Official Massar Code, Birth Date, Gender & Birth Place for Children
-- Non-destructive additive columns on public.children.

ALTER TABLE public.children
  ADD COLUMN IF NOT EXISTS massar_code TEXT NOT NULL DEFAULT '';

ALTER TABLE public.children
  ADD COLUMN IF NOT EXISTS birth_date TEXT;

ALTER TABLE public.children
  ADD COLUMN IF NOT EXISTS gender TEXT NOT NULL DEFAULT '';

ALTER TABLE public.children
  ADD COLUMN IF NOT EXISTS birth_place TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_children_massar_code
  ON public.children (massar_code)
  WHERE massar_code <> '';
