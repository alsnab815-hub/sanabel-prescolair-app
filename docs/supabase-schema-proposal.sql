-- ============================================================================
-- مؤسسة السنابل للتربية والتعليم الأولي
-- مخطط قاعدة البيانات المقترح + الصلاحيات الحقيقية (RLS) لـ Supabase
-- الحالة: معتمد للتهيئة فقط — لم يُنفَّذ بعد على أي قاعدة بيانات
-- ============================================================================

create type public.app_role as enum ('admin', 'teacher', 'parent');
create type public.education_level as enum ('PS', 'MS', 'GS');
create type public.subject_code as enum ('arabic', 'french', 'english', 'quran');
create type public.period_code as enum ('period_1', 'period_2');
create type public.evaluation_item_kind as enum ('skill', 'quran_surah', 'quran_passage');
-- مستويات التقييم الأربعة حصراً (يمنع إضافة مستوى خامس)
create type public.assessment_level as enum (
  'not_acquired',
  'in_progress',
  'acquired',
  'not_evaluated'
);

-- مخطط خاص ومغلق لبيانات الاعتماد (لا يمكن للواجهة قراءته إطلاقاً)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  full_name text not null,
  role public.app_role not null,
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- كلمات المرور تُخزَّن مشفّرة فقط (argon2/bcrypt) ولا تُخزَّن كنص واضح أبداً
create table private.credentials (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  password_hash text not null,
  temp_password_issued_at timestamptz not null default now(),
  password_changed_at timestamptz
);

create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete restrict,
  employee_code text not null unique,
  full_name text not null,
  notes text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  level public.education_level not null,
  academic_year text not null,
  teacher_id uuid references public.teachers(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  full_name text not null,
  birth_date date not null,
  gender text not null check (gender in ('male', 'female')),
  classroom_id uuid not null references public.classrooms(id) on delete restrict,
  enrollment_date date not null default current_date,
  general_notes text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.parent_child_links (
  parent_profile_id uuid not null references public.profiles(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  primary key (parent_profile_id, child_id)
);

create table public.classroom_transfers (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  from_classroom_id uuid references public.classrooms(id) on delete set null,
  to_classroom_id uuid not null references public.classrooms(id) on delete restrict,
  transferred_by uuid not null references public.profiles(id),
  reason text default '',
  transferred_at timestamptz not null default now()
);

create table public.periods (
  id public.period_code primary key,
  academic_year text not null,
  name_ar text not null,
  name_fr text not null,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false
);

create table public.subjects (
  code public.subject_code primary key,
  name_ar text not null,
  name_fr text not null,
  sort_order int not null
);

create table public.evaluation_items (
  id uuid primary key default gen_random_uuid(),
  subject_code public.subject_code not null references public.subjects(code),
  kind public.evaluation_item_kind not null,
  title_ar text not null,
  title_fr text,
  description text default '',
  levels public.education_level[] not null default '{PS,MS,GS}',
  sort_order int not null default 1,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (
    (kind in ('quran_surah', 'quran_passage') and subject_code = 'quran')
    or (kind = 'skill')
  )
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  item_id uuid not null references public.evaluation_items(id) on delete restrict,
  period_id public.period_code not null references public.periods(id),
  level public.assessment_level not null default 'not_evaluated',
  note text default '',
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (child_id, item_id, period_id)
);

create table public.period_observations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  period_id public.period_code not null references public.periods(id),
  teacher_note text default '',
  strengths text default '',
  support_needed text default '',
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (child_id, period_id)
);

-- دوال التحقق الأمني من الجلسة (JWT Claims من Edge Function)
create or replace function public.current_profile_id()
returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'profile_id', '')::uuid;
$$;

create or replace function public.current_app_role()
returns public.app_role language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'app_role', '')::public.app_role;
$$;

create or replace function public.is_admin()
returns boolean language sql stable as $$
  select coalesce(public.current_app_role() = 'admin', false);
$$;

create or replace function public.teaches_classroom(p_classroom_id uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1
    from public.classrooms c
    join public.teachers t on t.id = c.teacher_id
    where c.id = p_classroom_id
      and t.profile_id = public.current_profile_id()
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
      and l.parent_profile_id = public.current_profile_id()
  );
$$;

-- تفعيل RLS على جميع الجداول
alter table public.profiles enable row level security;
alter table public.teachers enable row level security;
alter table public.classrooms enable row level security;
alter table public.children enable row level security;
alter table public.parent_child_links enable row level security;
alter table public.classroom_transfers enable row level security;
alter table public.periods enable row level security;
alter table public.subjects enable row level security;
alter table public.evaluation_items enable row level security;
alter table public.assessments enable row level security;
alter table public.period_observations enable row level security;

-- سياسات الحماية
create policy profiles_admin_all on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());
create policy profiles_self_read on public.profiles
  for select using (id = public.current_profile_id());

create policy teachers_admin_all on public.teachers
  for all using (public.is_admin()) with check (public.is_admin());
create policy teachers_self_read on public.teachers
  for select using (profile_id = public.current_profile_id());
create policy teachers_parent_read_own_child_teacher on public.teachers
  for select using (
    exists (
      select 1 from public.classrooms c
      join public.children ch on ch.classroom_id = c.id
      where c.teacher_id = teachers.id and public.is_parent_of(ch.id)
    )
  );

create policy classrooms_admin_all on public.classrooms
  for all using (public.is_admin()) with check (public.is_admin());
create policy classrooms_teacher_read on public.classrooms
  for select using (public.teaches_classroom(id));
create policy classrooms_parent_read on public.classrooms
  for select using (
    exists (
      select 1 from public.children ch
      where ch.classroom_id = classrooms.id and public.is_parent_of(ch.id)
    )
  );

create policy children_admin_all on public.children
  for all using (public.is_admin()) with check (public.is_admin());
create policy children_teacher_read on public.children
  for select using (public.teaches_classroom(classroom_id));
create policy children_parent_read on public.children
  for select using (public.is_parent_of(id));

create policy links_admin_all on public.parent_child_links
  for all using (public.is_admin()) with check (public.is_admin());
create policy links_parent_read on public.parent_child_links
  for select using (parent_profile_id = public.current_profile_id());

create policy transfers_admin_all on public.classroom_transfers
  for all using (public.is_admin()) with check (public.is_admin());

create policy periods_read_all on public.periods
  for select using (public.current_profile_id() is not null);
create policy periods_admin_write on public.periods
  for all using (public.is_admin()) with check (public.is_admin());

create policy subjects_read_all on public.subjects
  for select using (public.current_profile_id() is not null);
create policy subjects_admin_write on public.subjects
  for all using (public.is_admin()) with check (public.is_admin());

create policy eval_items_read_all on public.evaluation_items
  for select using (public.current_profile_id() is not null);
create policy eval_items_admin_write on public.evaluation_items
  for all using (public.is_admin()) with check (public.is_admin());

create policy assessments_admin_all on public.assessments
  for all using (public.is_admin()) with check (public.is_admin());
create policy assessments_teacher_select on public.assessments
  for select using (public.teaches_child(child_id));
create policy assessments_teacher_insert on public.assessments
  for insert with check (public.teaches_child(child_id));
create policy assessments_teacher_update on public.assessments
  for update using (public.teaches_child(child_id)) with check (public.teaches_child(child_id));
create policy assessments_parent_select on public.assessments
  for select using (public.is_parent_of(child_id));

create policy observations_admin_all on public.period_observations
  for all using (public.is_admin()) with check (public.is_admin());
create policy observations_teacher_select on public.period_observations
  for select using (public.teaches_child(child_id));
create policy observations_teacher_insert on public.period_observations
  for insert with check (public.teaches_child(child_id));
create policy observations_teacher_update on public.period_observations
  for update using (public.teaches_child(child_id)) with check (public.teaches_child(child_id));
create policy observations_parent_select on public.period_observations
  for select using (public.is_parent_of(child_id));

-- بيانات مرجعية أولية (المواد الأربع والدورتان فقط — دون أي مهارات أو سور مفترضة)
insert into public.subjects (code, name_ar, name_fr, sort_order) values
  ('arabic',  'اللغة العربية',     'Langue arabe',  1),
  ('french',  'اللغة الفرنسية',    'Français',      2),
  ('english', 'اللغة الإنجليزية',  'Anglais',       3),
  ('quran',   'القرآن الكريم',     'Saint Coran',   4);

insert into public.periods (id, academic_year, name_ar, name_fr, start_date, end_date, is_active) values
  ('period_1', '2026-2027', 'الدورة الأولى',  'Premier semestre / Première période', '2026-09-07', '2027-01-22', false),
  ('period_2', '2026-2027', 'الدورة الثانية', 'Deuxième semestre / Deuxième période', '2027-02-01', '2027-06-25', true);
