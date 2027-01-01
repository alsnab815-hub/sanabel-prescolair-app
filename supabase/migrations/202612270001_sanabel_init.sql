-- ============================================================================
-- مؤسسة السنابل للتربية والتعليم الأولي (SANABEL)
-- Migration: 202612270001_sanabel_init.sql
-- الوصف: المخطط الكامل لقاعدة البيانات مع Supabase Auth + RLS حقيقي
-- قابل لإعادة التنفيذ بأمان (Idempotent) دون إتلاف البيانات الموجودة
-- ============================================================================

-- 1. الأنواع (Enums)
do $$ begin
  create type public.app_role as enum ('admin', 'teacher', 'parent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.education_level as enum ('PS', 'MS', 'GS');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.category_kind as enum ('domain', 'subject');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.period_code as enum ('period_1', 'period_2');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.evaluation_item_kind as enum ('skill', 'quran_surah', 'quran_passage');
exception when duplicate_object then null; end $$;

-- مستويات التقييم الأربعة حصراً — يمنع إضافة أي مستوى خامس
do $$ begin
  create type public.assessment_level as enum (
    'not_acquired',
    'in_progress',
    'acquired',
    'not_evaluated'
  );
exception when duplicate_object then null; end $$;

-- 2. السنوات الدراسية والدورات
create table if not exists public.academic_years (
  id text primary key,
  label text not null,
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.periods (
  id public.period_code primary key,
  academic_year text not null references public.academic_years(id),
  name_ar text not null,
  name_fr text not null,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false
);

-- 3. المستخدمون والأدوار (مرتبطة مباشرة مع Supabase Auth auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  full_name text not null,
  email text,
  phone text,
  role public.app_role not null,
  is_active boolean not null default true,
  is_verified boolean not null default false,
  invitation_status text not null default 'not_sent'
    check (invitation_status in ('not_sent', 'pending_email_setup', 'invited', 'verified', 'disabled')),
  last_invited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. المربيات والأقسام والمستويات
create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete restrict,
  employee_code text not null unique,
  full_name text not null,
  email text,
  phone text,
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.classrooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  level public.education_level not null,
  academic_year text not null references public.academic_years(id),
  teacher_id uuid references public.teachers(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 5. الأطفال + التسجيل السنوي المؤرشف + ربط أولياء الأمور + التنقلات
create table if not exists public.children (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  full_name text not null,
  photo_path text,
  birth_date date not null,
  gender text not null check (gender in ('male', 'female')),
  classroom_id uuid not null references public.classrooms(id) on delete restrict,
  academic_year text not null references public.academic_years(id),
  guardian_name text not null,
  guardian_email text,
  guardian_phone text,
  enrollment_date date not null default current_date,
  general_notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.child_enrollments (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  classroom_id uuid not null references public.classrooms(id) on delete restrict,
  level public.education_level not null,
  academic_year text not null references public.academic_years(id),
  start_date date not null default current_date,
  end_date date,
  is_current boolean not null default true
);

create table if not exists public.parent_child_links (
  parent_profile_id uuid not null references public.profiles(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  primary key (parent_profile_id, child_id)
);

create table if not exists public.classroom_transfers (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  from_classroom_id uuid references public.classrooms(id) on delete set null,
  to_classroom_id uuid not null references public.classrooms(id) on delete restrict,
  transferred_by uuid not null references public.profiles(id),
  reason text not null default '',
  transferred_at timestamptz not null default now()
);

-- 6. المجالات الخمسة والمواد الأربع + المهارات والسور والمقاطع القرآنية
create table if not exists public.evaluation_categories (
  code text primary key,
  kind public.category_kind not null,
  name_ar text not null,
  name_fr text not null,
  description text not null default '',
  sort_order int not null,
  content_pending_from_admin boolean not null default false
);

create table if not exists public.evaluation_items (
  id uuid primary key default gen_random_uuid(),
  category_code text not null references public.evaluation_categories(code) on delete restrict,
  kind public.evaluation_item_kind not null default 'skill',
  title_ar text not null,
  title_fr text,
  description text not null default '',
  quran_reference text,
  levels public.education_level[] not null default '{PS,MS,GS}',
  sort_order int not null default 1,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (
    (kind in ('quran_surah', 'quran_passage') and category_code = 'quran')
    or (kind = 'skill')
  )
);

-- 7. التقييمات والملاحظات المنفصلة وإصدارات التقارير وسجل التعديلات
create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  item_id uuid not null references public.evaluation_items(id) on delete restrict,
  period_id public.period_code not null references public.periods(id),
  academic_year text not null references public.academic_years(id),
  level public.assessment_level not null default 'not_evaluated',
  note text,
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (child_id, item_id, period_id, academic_year)
);

-- جدول ملاحظات المربية (تكتبه المربية أو الإدارة)
create table if not exists public.teacher_observations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  period_id public.period_code not null references public.periods(id),
  academic_year text not null references public.academic_years(id),
  strengths text not null default '',
  support_needed text not null default '',
  teacher_note text not null default '',
  parent_guidance text not null default '',
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (child_id, period_id, academic_year)
);

-- جدول ملاحظات الإدارة المستقل (لا تملك المربية أي صلاحية INSERT/UPDATE/DELETE عليه)
create table if not exists public.admin_observations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  period_id public.period_code not null references public.periods(id),
  academic_year text not null references public.academic_years(id),
  admin_note text not null default '',
  parent_guidance text not null default '',
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (child_id, period_id, academic_year)
);

-- أرشيف إصدارات التقارير الفردية
create table if not exists public.report_snapshots (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  academic_year text not null references public.academic_years(id),
  report_mode text not null check (report_mode in ('period_1', 'period_2', 'compare')),
  generated_by uuid not null references public.profiles(id),
  generated_at timestamptz not null default now()
);

-- سجل التعديلات المهمة (Audit Log)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role public.app_role not null,
  action text not null,
  target_type text not null,
  target_id text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

-- 8. دوال التحقق الأمني المعتمدة على Supabase Auth (auth.uid())
create or replace function public.current_app_role()
returns public.app_role language sql stable security definer as $$
  select role from public.profiles
  where id = auth.uid() and is_active = true;
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer as $$
  select coalesce(public.current_app_role() = 'admin', false);
$$;

create or replace function public.teaches_classroom(p_classroom_id uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1
    from public.classrooms c
    join public.teachers t on t.id = c.teacher_id
    where c.id = p_classroom_id
      and t.profile_id = auth.uid()
      and t.is_active = true
  );
$$;

create or replace function public.teaches_child(p_child_id uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.children ch
    where ch.id = p_child_id
      and public.teaches_classroom(ch.classroom_id)
  );
$$;

create or replace function public.is_parent_of(p_child_id uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.parent_child_links l
    where l.child_id = p_child_id
      and l.parent_profile_id = auth.uid()
  );
$$;

-- 9. تفعيل Row Level Security (RLS) على جميع الجداول
alter table public.academic_years enable row level security;
alter table public.periods enable row level security;
alter table public.profiles enable row level security;
alter table public.teachers enable row level security;
alter table public.classrooms enable row level security;
alter table public.children enable row level security;
alter table public.child_enrollments enable row level security;
alter table public.parent_child_links enable row level security;
alter table public.classroom_transfers enable row level security;
alter table public.evaluation_categories enable row level security;
alter table public.evaluation_items enable row level security;
alter table public.assessments enable row level security;
alter table public.teacher_observations enable row level security;
alter table public.admin_observations enable row level security;
alter table public.report_snapshots enable row level security;
alter table public.audit_logs enable row level security;

-- 10. سياسات الحماية الفعلية (آمنة لإعادة التنفيذ)
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select using (id = auth.uid());

drop policy if exists years_read_all on public.academic_years;
create policy years_read_all on public.academic_years for select using (auth.uid() is not null);
drop policy if exists years_admin_write on public.academic_years;
create policy years_admin_write on public.academic_years for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists periods_read_all on public.periods;
create policy periods_read_all on public.periods for select using (auth.uid() is not null);
drop policy if exists periods_admin_write on public.periods;
create policy periods_admin_write on public.periods for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists teachers_admin_all on public.teachers;
create policy teachers_admin_all on public.teachers for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists teachers_self_read on public.teachers;
create policy teachers_self_read on public.teachers for select using (profile_id = auth.uid());
drop policy if exists teachers_parent_read on public.teachers;
create policy teachers_parent_read on public.teachers for select using (
  exists (
    select 1 from public.classrooms c
    join public.children ch on ch.classroom_id = c.id
    where c.teacher_id = teachers.id and public.is_parent_of(ch.id)
  )
);

drop policy if exists classrooms_admin_all on public.classrooms;
create policy classrooms_admin_all on public.classrooms for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists classrooms_teacher_read on public.classrooms;
create policy classrooms_teacher_read on public.classrooms for select using (public.teaches_classroom(id));
drop policy if exists classrooms_parent_read on public.classrooms;
create policy classrooms_parent_read on public.classrooms for select using (
  exists (
    select 1 from public.children ch
    where ch.classroom_id = classrooms.id and public.is_parent_of(ch.id)
  )
);

drop policy if exists children_admin_all on public.children;
create policy children_admin_all on public.children for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists children_teacher_read on public.children;
create policy children_teacher_read on public.children for select using (public.teaches_classroom(classroom_id));
drop policy if exists children_parent_read on public.children;
create policy children_parent_read on public.children for select using (public.is_parent_of(id));

drop policy if exists enrollments_admin_all on public.child_enrollments;
create policy enrollments_admin_all on public.child_enrollments for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists enrollments_teacher_read on public.child_enrollments;
create policy enrollments_teacher_read on public.child_enrollments for select using (public.teaches_child(child_id));
drop policy if exists enrollments_parent_read on public.child_enrollments;
create policy enrollments_parent_read on public.child_enrollments for select using (public.is_parent_of(child_id));

drop policy if exists links_admin_all on public.parent_child_links;
create policy links_admin_all on public.parent_child_links for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists links_parent_read on public.parent_child_links;
create policy links_parent_read on public.parent_child_links for select using (parent_profile_id = auth.uid());

drop policy if exists transfers_admin_all on public.classroom_transfers;
create policy transfers_admin_all on public.classroom_transfers for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists cats_read_all on public.evaluation_categories;
create policy cats_read_all on public.evaluation_categories for select using (auth.uid() is not null);
drop policy if exists cats_admin_write on public.evaluation_categories;
create policy cats_admin_write on public.evaluation_categories for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists items_read_all on public.evaluation_items;
create policy items_read_all on public.evaluation_items for select using (auth.uid() is not null);
drop policy if exists items_admin_write on public.evaluation_items;
create policy items_admin_write on public.evaluation_items for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists assessments_admin_all on public.assessments;
create policy assessments_admin_all on public.assessments for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists assessments_teacher_select on public.assessments;
create policy assessments_teacher_select on public.assessments for select using (public.teaches_child(child_id));
drop policy if exists assessments_teacher_insert on public.assessments;
create policy assessments_teacher_insert on public.assessments for insert with check (public.teaches_child(child_id));
drop policy if exists assessments_teacher_update on public.assessments;
create policy assessments_teacher_update on public.assessments for update using (public.teaches_child(child_id)) with check (public.teaches_child(child_id));
drop policy if exists assessments_parent_select on public.assessments;
create policy assessments_parent_select on public.assessments for select using (public.is_parent_of(child_id));

-- ملاحظات المربية: الإدارة + المربية لقسمها فقط؛ ولي الأمر قراءة فقط
drop policy if exists t_obs_admin_all on public.teacher_observations;
create policy t_obs_admin_all on public.teacher_observations for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists t_obs_teacher_select on public.teacher_observations;
create policy t_obs_teacher_select on public.teacher_observations for select using (public.teaches_child(child_id));
drop policy if exists t_obs_teacher_insert on public.teacher_observations;
create policy t_obs_teacher_insert on public.teacher_observations for insert with check (public.teaches_child(child_id));
drop policy if exists t_obs_teacher_update on public.teacher_observations;
create policy t_obs_teacher_update on public.teacher_observations for update using (public.teaches_child(child_id)) with check (public.teaches_child(child_id));
drop policy if exists t_obs_parent_select on public.teacher_observations;
create policy t_obs_parent_select on public.teacher_observations for select using (public.is_parent_of(child_id));

-- ملاحظات الإدارة: الإدارة فقط للكتابة والتعديل؛ المربية وولي الأمر قراءة فقط!
drop policy if exists a_obs_admin_all on public.admin_observations;
create policy a_obs_admin_all on public.admin_observations for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists a_obs_teacher_select on public.admin_observations;
create policy a_obs_teacher_select on public.admin_observations for select using (public.teaches_child(child_id));
drop policy if exists a_obs_parent_select on public.admin_observations;
create policy a_obs_parent_select on public.admin_observations for select using (public.is_parent_of(child_id));

drop policy if exists reports_admin_all on public.report_snapshots;
create policy reports_admin_all on public.report_snapshots for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists reports_teacher_read on public.report_snapshots;
create policy reports_teacher_read on public.report_snapshots for select using (public.teaches_child(child_id));
drop policy if exists reports_parent_read on public.report_snapshots;
create policy reports_parent_read on public.report_snapshots for select using (public.is_parent_of(child_id));

drop policy if exists audit_admin_read on public.audit_logs;
create policy audit_admin_read on public.audit_logs for select using (public.is_admin());
drop policy if exists audit_admin_insert on public.audit_logs;
create policy audit_admin_insert on public.audit_logs for insert with check (public.is_admin());

-- 11. البيانات المرجعية الأولية (آمنة لإعادة التنفيذ)
insert into public.academic_years (id, label, start_date, end_date, is_current)
values ('2026-2027', '2026-2027', '2026-09-07', '2027-06-25', true)
on conflict (id) do nothing;

insert into public.periods (id, academic_year, name_ar, name_fr, start_date, end_date, is_active) values
  ('period_1', '2026-2027', 'الدورة الأولى',  'Premier semestre', '2026-09-07', '2027-01-22', false),
  ('period_2', '2026-2027', 'الدورة الثانية', 'Deuxième semestre', '2027-02-01', '2027-06-25', true)
on conflict (id) do nothing;

insert into public.evaluation_categories (code, kind, name_ar, name_fr, description, sort_order, content_pending_from_admin) values
  ('dom_cognitive',       'domain',  'المجال المعرفي',            'Développement cognitif',       'الانتباه، الذاكرة، الفهم، التصنيف وتنفيذ التعليمات البسيطة.', 1, false),
  ('dom_behavioral',      'domain',  'المجال السلوكي',            'Développement comportemental', 'احترام القواعد، ترتيب الأدوات والاستقلالية اليومية.',         2, false),
  ('dom_social',          'domain',  'المجال الاجتماعي',          'Développement social',         'التفاعل الإيجابي، المشاركة، الإنصات والعمل ضمن مجموعة.',       3, false),
  ('dom_emotional',       'domain',  'المجال الانفعالي',          'Développement affectif',       'التعبير عن المشاعر، الثقة بالنفس وضبط الانفعال.',             4, false),
  ('dom_entrepreneurial', 'domain',  'المجال الريادي والمبادرة',  'Esprit d’initiative',          'المبادرة، اقتراح الحلول، وإتمام المهمة وتحمل المسؤولية.',     5, false),
  ('arabic',              'subject', 'اللغة العربية',             'Langue arabe',                 'الاستماع والفهم، التعبير الشفوي، الحروف والقراءة والكتابة.',  6, false),
  ('french',              'subject', 'اللغة الفرنسية',            'Français',                     'المفردات اليومية، التعبير الشفوي والحروف والتخطيط اللاتيني.', 7, false),
  ('english',             'subject', 'اللغة الإنجليزية',          'Anglais',                      'قابلة للإدخال والتعديل والترتيب من الإدارة لاحقاً.',          8, true),
  ('quran',               'subject', 'القرآن الكريم',             'Saint Coran',                  'مهيّأة لتنظيم الحزب الأخير كاملاً من الإدارة لاحقاً.',        9, true)
on conflict (code) do nothing;
