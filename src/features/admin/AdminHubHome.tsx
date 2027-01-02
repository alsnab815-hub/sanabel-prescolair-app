import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookHeart,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  GraduationCap,
  Layers,
  Megaphone,
  Printer,
  School,
  Send,
  Settings,
  UserCheck,
  Users,
} from 'lucide-react';
import type { AdminBootstrapResponse } from '../../domain/officialTypes';

export type HubSectionId =
  | 'dashboard'
  | 'children'
  | 'classes'
  | 'teachers'
  | 'parents'
  | 'credentials'
  | 'curriculum'
  | 'results'
  | 'announcements'
  | 'duas'
  | 'activity'
  | 'settings';

interface HubCardItem {
  id: string;
  target: HubSectionId;
  titleAr: string;
  subtitle: string;
  count?: number;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  borderHover: string;
}

export function AdminHubHome({
  data,
  followUpCount,
  onSelect,
}: {
  data: AdminBootstrapResponse;
  followUpCount: number;
  onSelect: (target: HubSectionId) => void;
}) {
  const activeYear =
    data.schoolYears.find((y) => y.isActive) ?? data.schoolYears[0];
  const activePeriods = data.periods.filter(
    (p) => p.schoolYearId === activeYear?.id
  );

  // إحصاءات حقيقية فورية من قاعدة البيانات
  const completedForms = data.collaborativeReports.filter(
    (r) => r.status === 'complete' || (r.completionPercent ?? 0) === 100
  ).length;
  const totalCollaborativeForms = data.collaborativeReports.length;
  const inProgressForms = totalCollaborativeForms - completedForms;
  const validatedOrSentAssessments = data.assessments.filter(
    (a) =>
      a.validationStatus === 'validated' ||
      a.validationStatus === 'sent_to_parent' ||
      a.validationStatus === 'viewed_by_parent'
  ).length;
  const sentAssessments = data.assessments.filter(
    (a) =>
      a.validationStatus === 'sent_to_parent' ||
      a.validationStatus === 'viewed_by_parent'
  ).length;
  const completionRatePercent =
    totalCollaborativeForms > 0
      ? Math.round(
          data.collaborativeReports.reduce(
            (acc, r) => acc + (r.completionPercent ?? (r.status === 'complete' ? 100 : 0)),
            0
          ) / totalCollaborativeForms
        )
      : 0;

  const levelBreakdown = data.levels.map((lvl) => {
    const lvlClasses = data.classes.filter((c) => c.levelId === lvl.id);
    const count = data.children.filter((ch) => ch.levelId === lvl.id).length;
    return {
      code: lvl.code,
      nameFr: lvl.nameFr,
      count,
      classes: lvlClasses.map((c) => ({
        code: c.code,
        count: data.children.filter((ch) => ch.classId === c.id).length,
      })),
    };
  });

  const kpis = [
    {
      label: 'العدد الإجمالي للأطفال',
      value: String(data.children.length),
      icon: Users,
      accent: 'text-[#1E3A8A] bg-[#EFF6FF]',
      target: 'children' as HubSectionId,
    },
    {
      label: 'المربيات والأساتذة',
      value: String(data.teachers.length),
      icon: GraduationCap,
      accent: 'text-[#5B21B6] bg-[#F3E8FF]',
      target: 'teachers' as HubSectionId,
    },
    {
      label: 'استمارات مكتملة / غير مكتملة',
      value: `${completedForms} / ${inProgressForms}`,
      icon: CheckCircle2,
      accent: 'text-[#047857] bg-[#ECFDF5]',
      target: 'results' as HubSectionId,
    },
    {
      label: 'مصادق عليها / مرسلة للأسر',
      value: `${validatedOrSentAssessments} / ${sentAssessments}`,
      icon: Send,
      accent: 'text-[#7A1C32] bg-[#FDF2F4]',
      target: 'results' as HubSectionId,
    },
    {
      label: 'نسبة إنجاز التقييمات',
      value: `${completionRatePercent}%`,
      icon: Clock,
      accent: 'text-[#8F641B] bg-[#FBF4E4]',
      target: 'results' as HubSectionId,
    },
    {
      label: 'يحتاجون إلى متابعة',
      value: String(followUpCount),
      icon: AlertTriangle,
      accent:
        followUpCount > 0
          ? 'text-[#BE123C] bg-[#FFF1F2]'
          : 'text-[#14161D] bg-[#F2EBE0]',
      target: 'dashboard' as HubSectionId,
    },
  ];

  const cards: HubCardItem[] = [
    {
      id: 'dashboard',
      target: 'dashboard',
      titleAr: 'لوحة القيادة والإحصائيات',
      subtitle: 'تحليل المكتسبات والرسوم البيانية والمقارنة بين الفترتين',
      icon: BarChart3,
      iconBg: 'bg-[#FDF2F4]',
      iconColor: 'text-[#7A1C32]',
      borderHover: 'hover:border-[#7A1C32]/45',
    },
    {
      id: 'children',
      target: 'children',
      titleAr: 'الأطفال',
      subtitle: 'تسجيل الأطفال وتوزيعهم وتوليد حسابات أولياء الأمور',
      count: data.children.length,
      icon: Users,
      iconBg: 'bg-[#EFF6FF]',
      iconColor: 'text-[#1E3A8A]',
      borderHover: 'hover:border-[#1E3A8A]/45',
    },
    {
      id: 'classes',
      target: 'classes',
      titleAr: 'المستويات والأقسام',
      subtitle: 'إدارة PS وMS وGS والأقسام والفصول الدراسية',
      count: data.classes.length,
      icon: School,
      iconBg: 'bg-[#ECFDF5]',
      iconColor: 'text-[#047857]',
      borderHover: 'hover:border-[#047857]/45',
    },
    {
      id: 'teachers',
      target: 'teachers',
      titleAr: 'المربيات والأساتذة',
      subtitle: 'إنشاء حسابات الأطر التربوية وتحديد تخصصاتهم',
      count: data.teachers.length,
      icon: GraduationCap,
      iconBg: 'bg-[#F3E8FF]',
      iconColor: 'text-[#5B21B6]',
      borderHover: 'hover:border-[#5B21B6]/45',
    },
    {
      id: 'specialties',
      target: 'classes',
      titleAr: 'التخصصات وإسناد الأقسام',
      subtitle: 'ربط العربية والفرنسية والإنجليزية والقرآن بالأقسام',
      count: data.assignments.length,
      icon: Layers,
      iconBg: 'bg-[#FBF4E4]',
      iconColor: 'text-[#8F641B]',
      borderHover: 'hover:border-[#B8862D]/50',
    },
    {
      id: 'results',
      target: 'results',
      titleAr: 'استمارات تقييم مكتسبات الأطفال',
      subtitle: 'متابعة حالة الاكتمال وتنزيل الاستمارة الرسمية PDF',
      count: data.assessments.length,
      icon: ClipboardList,
      iconBg: 'bg-[#ECFDF5]',
      iconColor: 'text-[#047857]',
      borderHover: 'hover:border-[#047857]/45',
    },
    {
      id: 'followup',
      target: 'dashboard',
      titleAr: 'الأطفال الذين يحتاجون إلى متابعة',
      subtitle: 'التنبيهات التربوية وقوائم الدعم القابلة للطباعة وExcel',
      count: followUpCount,
      icon: AlertTriangle,
      iconBg: 'bg-[#FBF4E4]',
      iconColor: 'text-[#8F641B]',
      borderHover: 'hover:border-[#B8862D]/50',
    },
    {
      id: 'parents',
      target: 'parents',
      titleAr: 'أولياء الأمور',
      subtitle: 'إدارة حسابات الأسر المرتبطة بملفات الأطفال',
      count: data.parents.length,
      icon: UserCheck,
      iconBg: 'bg-[#EFF6FF]',
      iconColor: 'text-[#1E3A8A]',
      borderHover: 'hover:border-[#1E3A8A]/45',
    },
    {
      id: 'announcements',
      target: 'announcements',
      titleAr: 'إعلانات وإشعارات المؤسسة',
      subtitle: 'نشر مراسلات وتنبيهات رسمية لأولياء الأمور والمربيات',
      icon: Megaphone,
      iconBg: 'bg-[#FDF2F4]',
      iconColor: 'text-[#7A1C32]',
      borderHover: 'hover:border-[#7A1C32]/45',
    },
    {
      id: 'curriculum',
      target: 'curriculum',
      titleAr: 'المجالات والمهارات والقرآن',
      subtitle: 'تنظيم المرجع التربوي للعربية والفرنسية والإنجليزية والقرآن',
      count: data.domains.length,
      icon: BookOpen,
      iconBg: 'bg-[#F3E8FF]',
      iconColor: 'text-[#5B21B6]',
      borderHover: 'hover:border-[#5B21B6]/45',
    },
    {
      id: 'credentials',
      target: 'credentials',
      titleAr: 'التقارير وطباعة بيانات الدخول',
      subtitle: 'طباعة بطاقات دخول أولياء الأمور والأساتذة بصيغة PDF',
      icon: Printer,
      iconBg: 'bg-[#14161D]',
      iconColor: 'text-[#E8C97E]',
      borderHover: 'hover:border-[#14161D]/50',
    },
    {
      id: 'activity',
      target: 'activity',
      titleAr: 'نشاط المستخدمين والتفاعلات',
      subtitle: 'سجل الدخول واطلاع الأسر وانطباعات أولياء الأمور',
      icon: Activity,
      iconBg: 'bg-[#EFF6FF]',
      iconColor: 'text-[#1E3A8A]',
      borderHover: 'hover:border-[#1E3A8A]/45',
    },
    {
      id: 'duas',
      target: 'duas',
      titleAr: 'أدعية الأطفال',
      subtitle: 'الأدعية اليومية والقرآنية القصيرة والمبسّطة للتعليم الأولي',
      count: 11,
      icon: BookHeart,
      iconBg: 'bg-[#FDF2F4]',
      iconColor: 'text-[#7A1C32]',
      borderHover: 'hover:border-[#7A1C32]/45',
    },
    {
      id: 'settings',
      target: 'settings',
      titleAr: 'إعدادات المؤسسة',
      subtitle: 'تعديل اسم المؤسسة والشعار والعنوان الرسمي',
      icon: Settings,
      iconBg: 'bg-[#14161D]',
      iconColor: 'text-[#FAF7F0]',
      borderHover: 'hover:border-[#14161D]/50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* شريط الترحيب الملكي: عنابي فاخر ← بنفسجي ملكي ← أسود ملكي لامع مع لمسات ذهبية */}
      <section className="overflow-hidden rounded-2xl border border-[#B8862D]/40 bg-gradient-to-l from-[#7A1C32] via-[#4C1D95] to-[#14161D] p-5 text-white shadow-[0_10px_28px_-10px_rgba(20,22,29,0.45)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] font-bold tracking-wide text-[#E8C97E]">
              لوحة القيادة التربوية — Espace Administration
            </p>
            <h1 className="mt-1 text-xl font-extrabold text-[#FAF7F0] sm:text-2xl">
              {data.institution.nameAr}
            </h1>
            <p className="mt-1 text-xs text-[#F4ECDD]/90">
              إدارة شاملة ومبسطة لتقييم مكتسبات الأطفال، متابعة الأطر التربوية،
              وإصدار الاستمارات الرسمية.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#E8C97E]/40 bg-[#14161D]/45 px-3.5 py-2 text-xs backdrop-blur-xs">
              <Calendar className="h-4 w-4 text-[#E8C97E]" />
              <div>
                <div className="text-[10px] text-[#E8C97E]">السنة الدراسية</div>
                <div className="font-mono font-bold text-[#FAF7F0]" dir="ltr">
                  {activeYear?.label}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              {activePeriods.map((p) => (
                <span
                  key={p.id}
                  dir="ltr"
                  className="rounded-lg border border-[#E8C97E]/40 bg-[#B8862D]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#FBF4E4]"
                >
                  {p.nameFr}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* بطاقات الإحصائيات السريعة الحقيقية من قاعدة البيانات */}
      <section aria-label="إحصائيات سريعة" className="space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <button
                key={kpi.label}
                type="button"
                onClick={() => onSelect(kpi.target)}
                className="group flex cursor-pointer flex-col items-start rounded-2xl border border-sage-200/90 bg-white p-4 text-right shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-emerald-brand/35 hover:shadow-md"
              >
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${kpi.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-3 text-xl font-extrabold text-emerald-deep tabular-nums sm:text-2xl">
                  {kpi.value}
                </div>
                <div className="mt-1 text-[11px] font-semibold leading-snug text-slate-600">
                  {kpi.label}
                </div>
              </button>
            );
          })}
        </div>

        {/* توزيع الأطفال حسب المستوى والقسم (بيانات حقيقية من قاعدة البيانات) */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {levelBreakdown.map((lvl) => (
            <button
              key={lvl.code}
              type="button"
              onClick={() => onSelect('children')}
              className="flex cursor-pointer flex-col justify-between rounded-2xl border border-sage-200/90 bg-white p-4 text-right shadow-xs transition hover:border-[#0284C7]/40 hover:shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="rounded-lg bg-[#FDF2F4] px-2 py-0.5 font-mono text-xs font-extrabold text-[#7A1C32]">
                    {lvl.code}
                  </span>
                  <span className="mr-2 text-xs font-bold text-slate-700" dir="ltr">
                    {lvl.nameFr}
                  </span>
                </div>
                <span className="text-base font-extrabold text-emerald-deep tabular-nums">
                  {lvl.count} طفل
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {lvl.classes.map((cls) => (
                  <span
                    key={cls.code}
                    className="rounded-lg border border-sky-200/80 bg-[#F0F9FF] px-2.5 py-1 text-[11px] font-bold text-[#075985]"
                  >
                    <span dir="ltr" className="font-mono">{cls.code}</span>: {cls.count}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* شبكة البطاقات والأيقونات الرئيسية للتنقل */}
      <section aria-label="أقسام الإدارة">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-emerald-deep sm:text-base">
            أقسام فضاء الإدارة
          </h2>
          <span className="text-xs text-sage-600">
            اختر القسم المطلوب للدخول المباشر
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelect(card.target)}
                className={`group relative flex cursor-pointer flex-col items-start justify-between rounded-2xl border border-sage-200/90 bg-white p-4 text-right shadow-xs transition duration-200 hover:-translate-y-1 hover:shadow-md active:scale-[0.99] sm:p-5 ${card.borderHover}`}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl transition duration-200 group-hover:scale-105 ${card.iconBg} ${card.iconColor}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  {card.count !== undefined && (
                    <span className="rounded-full bg-sage-50 px-2.5 py-0.5 font-mono text-xs font-bold text-sage-700 ring-1 ring-sage-200/80">
                      {card.count}
                    </span>
                  )}
                </div>

                <div className="mt-4">
                  <h3 className="text-sm font-bold text-emerald-deep group-hover:text-emerald-brand sm:text-[15px]">
                    {card.titleAr}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                    {card.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
