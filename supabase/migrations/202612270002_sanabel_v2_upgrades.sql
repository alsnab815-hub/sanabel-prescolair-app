-- ============================================================================
-- مؤسسة السنابل للتربية والتعليم الأولي (SANABEL)
-- Migration: 202612270002_sanabel_v2_upgrades.sql
-- إضافات: إعدادات المظهر والهوية، تعليقات أولياء الأمور، مؤشرات القرآن الكريم،
--         المجالات الستة + محور القيم، وأكواد التفعيل الآمنة (مشفّرة فقط).
-- آمن لإعادة التنفيذ (Idempotent) ولا يحذف أي بيانات موجودة.
-- ============================================================================

-- 1. جدول إعدادات الهوية والمظهر (للإدارة فقط للكتابة، وقراءة للجميع)
create table if not exists public.app_settings (
  id text primary key default 'global',
  settings jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
drop policy if exists settings_read_all on public.app_settings;
create policy settings_read_all on public.app_settings
  for select using (true);
drop policy if exists settings_admin_write on public.app_settings;
create policy settings_admin_write on public.app_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- 2. تعليقات ولي الأمر المرتبطة بطفله وفترة التقييم (ليست دردشة عامة)
create table if not exists public.parent_comments (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  period_id text not null,
  author_profile_id uuid not null references public.profiles(id) on delete cascade,
  author_name text not null,
  comment_text text not null check (char_length(comment_text) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.parent_comments enable row level security;
drop policy if exists pc_admin_all on public.parent_comments;
create policy pc_admin_all on public.parent_comments
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists pc_teacher_read on public.parent_comments;
create policy pc_teacher_read on public.parent_comments
  for select using (public.teaches_child(child_id));
drop policy if exists pc_parent_select on public.parent_comments;
create policy pc_parent_select on public.parent_comments
  for select using (public.is_parent_of(child_id));
drop policy if exists pc_parent_insert on public.parent_comments;
create policy pc_parent_insert on public.parent_comments
  for insert with check (
    public.is_parent_of(child_id) and author_profile_id = auth.uid()
  );

-- 3. مؤشرات التقييم التربوي للقرآن الكريم (قابلة للتعديل من الإدارة)
create table if not exists public.quran_indicators (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null,
  description text not null default '',
  sort_order int not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.quran_indicators enable row level security;
drop policy if exists qi_read_all on public.quran_indicators;
create policy qi_read_all on public.quran_indicators
  for select using (auth.uid() is not null);
drop policy if exists qi_admin_write on public.quran_indicators;
create policy qi_admin_write on public.quran_indicators
  for all using (public.is_admin()) with check (public.is_admin());

-- إضافة عمود تقييم المؤشرات التفصيلية على جدول التقييمات إن لم يكن موجوداً
alter table public.assessments
  add column if not exists indicator_levels jsonb;

-- 4. أكواد التفعيل المؤقتة (مشفّرة فقط، لا تُخزّن كلمات المرور كنص مكشوف)
create table if not exists public.activation_codes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.activation_codes enable row level security;
drop policy if exists ac_admin_only on public.activation_codes;
create policy ac_admin_only on public.activation_codes
  for all using (public.is_admin()) with check (public.is_admin());
