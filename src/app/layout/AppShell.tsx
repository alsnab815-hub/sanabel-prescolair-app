import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Database,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  School,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  APP_ROLE_META,
  INSTITUTION_INFO,
} from '../../domain/constants/catalog';
import type { AppRole } from '../../domain/models/types';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { DataManagementModal } from '../../components/data/DataManagementModal';
import { CredentialsCardModal } from '../../components/accounts/CredentialsCardModal';
import { ChangePasswordModal } from '../../features/auth/ChangePasswordModal';
import { ToastContainer } from '../../components/ui/ToastContainer';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: AppRole[];
  matchPrefix?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'لوحة القيادة',
    shortLabel: 'الرئيسية',
    icon: LayoutDashboard,
    roles: ['admin', 'teacher'],
  },
  {
    to: '/parent',
    label: 'ملف طفلي',
    shortLabel: 'طفلي',
    icon: Users,
    roles: ['parent'],
    matchPrefix: '/parent',
  },
  {
    to: '/children',
    label: 'الأطفال',
    shortLabel: 'الأطفال',
    icon: Users,
    roles: ['admin', 'teacher'],
    matchPrefix: '/children',
  },
  {
    to: '/assessments',
    label: 'تقييم المكتسبات',
    shortLabel: 'التقييم',
    icon: ClipboardCheck,
    roles: ['admin', 'teacher'],
  },
  {
    to: '/progress',
    label: 'مقارنة الدورتين',
    shortLabel: 'التقدم',
    icon: BarChart3,
    roles: ['admin', 'teacher'],
  },
  {
    to: '/reports',
    label: 'التقارير و PDF',
    shortLabel: 'التقارير',
    icon: FileText,
    roles: ['admin', 'teacher', 'parent'],
    matchPrefix: '/reports',
  },
  {
    to: '/classrooms',
    label: 'الأقسام (PS / MS / GS)',
    shortLabel: 'الأقسام',
    icon: School,
    roles: ['admin'],
  },
  {
    to: '/teachers',
    label: 'المربيات',
    shortLabel: 'المربيات',
    icon: GraduationCap,
    roles: ['admin'],
  },
  {
    to: '/curriculum',
    label: 'المهارات والسور',
    shortLabel: 'المحتوى',
    icon: BookOpen,
    roles: ['admin'],
  },
  {
    to: '/accounts',
    label: 'الحسابات والبطاقات',
    shortLabel: 'الحسابات',
    icon: UserCheck,
    roles: ['admin'],
  },
  {
    to: '/settings',
    label: 'إعدادات المظهر',
    shortLabel: 'المظهر',
    icon: Palette,
    roles: ['admin'],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    session,
    dataset,
    activePeriodId,
    setActivePeriodId,
    setDataModalOpen,
    dataSourceMode,
    logout,
  } = useSanabel();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const location = useLocation();

  if (!session) return null;

  const roleMeta = APP_ROLE_META[session.role];
  const visibleNav = NAV_ITEMS.filter((item) =>
    item.roles.includes(session.role)
  );
  const periods = dataset?.periods ?? [];

  const isNavActive = (item: NavItem) => {
    if (item.to === '/') return location.pathname === '/';
    return location.pathname.startsWith(item.matchPrefix ?? item.to);
  };

  return (
    <div className="flex min-h-screen bg-ivory text-slate-900">
      {/* الشريط الجانبي - سطح المكتب */}
      <aside className="no-print sanabel-menu sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col border-l border-sage-200/80 lg:flex">
        <div className="border-b border-sage-100 px-5 py-5">
          <SanabelLogo size={42} showText />
          <div className="mt-3 flex items-center justify-between rounded-lg bg-sage-50 px-2.5 py-1.5 text-[11px] font-medium text-sage-600">
            <span>{INSTITUTION_INFO.academicYear}</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${roleMeta.badgeClass}`}
            >
              {roleMeta.labelAr}
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-emerald-brand text-white shadow-xs'
                    : 'text-slate-600 hover:bg-sage-50 hover:text-emerald-deep'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 ${
                    active ? 'text-gold-light' : 'text-sage-600'
                  }`}
                />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-sage-100 p-4">
          {session.role === 'admin' && (
            <button
              type="button"
              onClick={() => setDataModalOpen(true)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-sage-200 bg-ivory px-3 py-2 text-xs font-medium text-emerald-deep hover:border-gold-brand/60 hover:bg-gold-soft/50"
            >
              <span className="inline-flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-brand" />
                البيانات والنسخ
              </span>
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold-dark ring-1 ring-gold-light">
                {dataSourceMode === 'mock' ? 'تجريبي' : 'Supabase'}
              </span>
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sage-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-sage-50 hover:text-emerald-deep"
            >
              <KeyRound className="h-3.5 w-3.5" />
              كلمة المرور
            </button>
            <button
              type="button"
              onClick={logout}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-lvl-not-acquired-border/70 bg-white px-3 py-2 text-xs font-medium text-lvl-not-acquired hover:bg-lvl-not-acquired-bg"
              title="تسجيل الخروج"
            >
              <LogOut className="h-3.5 w-3.5" />
              خروج
            </button>
          </div>
        </div>
      </aside>

      {/* قائمة الهاتف */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-emerald-deep/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-sage-100 px-4 py-4">
              <SanabelLogo size={38} showText />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-500 hover:bg-sage-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-emerald-brand text-white'
                        : 'text-slate-600 hover:bg-sage-50'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="space-y-2 border-t border-sage-100 p-4">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPasswordModalOpen(true);
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-sage-200 px-3 py-2 text-xs font-medium text-slate-700"
              >
                <KeyRound className="h-4 w-4" />
                تغيير كلمة المرور
              </button>
              <button
                type="button"
                onClick={logout}
                className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-lvl-not-acquired-border px-3 py-2 text-xs font-medium text-lvl-not-acquired"
              >
                <LogOut className="h-4 w-4" />
                تسجيل الخروج
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* المحتوى الرئيسي */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-sage-200/80 bg-white/95 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-7">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-sage-200 bg-white text-emerald-deep lg:hidden"
                aria-label="فتح القائمة"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="lg:hidden">
                <SanabelLogo size={32} showText compact />
              </div>
              <div className="hidden lg:block">
                <div className="text-sm font-semibold text-emerald-deep">
                  {session.fullName}
                </div>
                <div className="text-[11px] text-slate-500">
                  {roleMeta.labelAr} • اسم المستخدم:{' '}
                  <span className="font-mono">{session.username}</span>
                </div>
              </div>
            </div>

            {session.role !== 'parent' && (
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-sage-200 bg-ivory p-0.5">
                  {periods.map((p) => {
                    const active = activePeriodId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setActivePeriodId(p.id)}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-emerald-brand text-white shadow-xs'
                            : 'text-slate-600 hover:text-emerald-deep'
                        }`}
                      >
                        {p.nameAr}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {session.mustChangePassword && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gold-light bg-gold-soft px-4 py-2 text-xs text-gold-dark lg:px-7">
              <span>
                أنت تستعمل كلمة مرور مؤقتة. يُرجى تغييرها لحماية حسابك.
              </span>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(true)}
                className="cursor-pointer font-bold underline"
              >
                تغيير الآن
              </button>
            </div>
          )}

          {dataSourceMode === 'mock' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sage-100 bg-sage-50/90 px-4 py-1 text-[11px] text-sage-600 lg:px-7">
              <span>
                <strong>وضع التجريب المحلي:</strong> بيانات وهمية للاختبار فقط —
                الحماية الفعلية على قاعدة البيانات تُفعّل عند ربط Supabase.
              </span>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 pt-6 pb-20 lg:px-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* تنقل سفلي للجوال */}
      <nav className="no-print fixed right-0 bottom-0 left-0 z-30 border-t border-sage-200 bg-white/95 backdrop-blur lg:hidden">
        <div
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${Math.min(visibleNav.length, 5)}, minmax(0, 1fr))`,
          }}
        >
          {visibleNav.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium ${
                  active ? 'text-emerald-brand' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.shortLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <DataManagementModal />
      <CredentialsCardModal />
      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
      <ToastContainer />
    </div>
  );
}
