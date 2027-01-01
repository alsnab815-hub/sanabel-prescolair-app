-- ============================================================================
-- Institution Al-Sanabel – École préscolaire privée
-- Migration: 202612310003_sanabel_official_platform.sql
-- البنية العلائقية الموحدة (11 جدولاً) مع سياسات حماية البيانات الحقيقية (RLS)
-- ============================================================================

create table if not exists public.school_years (
  id text primary key,
  label text not null unique,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.levels (
  id text primary key,
  code text not null unique,
  name_fr text not null,
  name_ar text not null,
  sort_order int not null default 1
);

create table if not exists public.classes (
  id text primary key,
  code text not null unique,
  name text not null,
  level_id text not null references public.levels(id) on delete restrict,
  sort_order int not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  class_id text not null references public.classes(id) on delete cascade,
  specialty text not null check (specialty in ('Arabe', 'Français', 'Anglais', 'Coran')),
  created_at timestamptz not null default now(),
  unique (class_id, specialty)
);

create table if not exists public.assessment_domains (
  id text primary key,
  specialty text not null check (specialty in ('Arabe', 'Français', 'Anglais', 'Coran')),
  title_ar text not null,
  title_fr text not null,
  scale_type text not null default 'skill_3' check (scale_type in ('skill_3', 'value_2', 'quran_3')),
  sort_order int not null default 1,
  is_active boolean not null default true
);

create table if not exists public.skills (
  id text primary key,
  domain_id text not null references public.assessment_domains(id) on delete cascade,
  level_id text references public.levels(id) on delete set null,
  title_ar text not null,
  title_fr text not null default '',
  sort_order int not null default 1,
  is_active boolean not null default true
);

create table if not exists public.official_assessments (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  class_id text not null references public.classes(id) on delete restrict,
  level_id text not null references public.levels(id) on delete restrict,
  school_year_id text not null references public.school_years(id) on delete restrict,
  period_id text not null,
  specialty text not null check (specialty in ('Arabe', 'Français', 'Anglais', 'Coran')),
  general_notes text not null default '',
  difficulties text not null default '',
  support_needed text not null default '',
  recommendations text not null default '',
  share_with_parent boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (child_id, school_year_id, period_id, specialty)
);

create table if not exists public.assessment_results (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.official_assessments(id) on delete cascade,
  skill_id text not null references public.skills(id) on delete cascade,
  status text not null check (status in ('acquired', 'in_progress', 'not_acquired')),
  unique (assessment_id, skill_id)
);

alter table public.school_years enable row level security;
alter table public.levels enable row level security;
alter table public.classes enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.assessment_domains enable row level security;
alter table public.skills enable row level security;
alter table public.official_assessments enable row level security;
alter table public.assessment_results enable row level security;
