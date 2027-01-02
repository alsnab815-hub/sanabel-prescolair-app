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
  Download,
  GraduationCap,
  Layers,
  Megaphone,
  Printer,
  School,
  Send,
  Settings,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import type { AdminBootstrapResponse } from '../../domain/officialTypes';
import { UpcomingBirthdaysCard } from '../../components/ui/UpcomingBirthdaysCard';
import { downloadPrimaryTransitionPdfDirect } from '../reports/officialPdfBuilder';

export type HubSectionId =
  | 'dashboard'
  | 'children'
  | 'classes'
  | 'teachers'
  | 'parents'
  | 'credentials'
  | 'curriculum'
  | 'lesson_plans'
  | 'absences'
  | 'sanabel_ai'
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

  const pendingAdminCount = data.assessments.filter(
    (a) => a.validationStatus === 'submitted' || a.validationStatus === 'under_review'
  ).length;

  const kpis = [
    {
      label: 'العدد الإجمالي للأطفال',
      value: String(data.children.length),
      icon: Users,
      accent: 'text-[#1E3A8A] bg-[#EFF6FF]',
      topBar: 'from-[#1E3A8A] to-[#2563EB]',
      target: 'children' as HubSectionId,
    },
    {
      label: 'المربيات والأساتذة',
      value: String(data.teachers.length),
      icon: GraduationCap,
      accent: 'text-[#5B21B6] bg-[#F3E8FF]',
      topBar: 'from-[#4C1D95] to-[#7C3AED]',
      target: 'teachers' as HubSectionId,
    },
    {
      label: 'استمارات مكتملة / غير مكتملة',
      value: `${completedForms} / ${inProgressForms}`,
      icon: CheckCircle2,
      accent: 'text-[#047857] bg-[#ECFDF5]',
      topBar: 'from-[#065F46] to-[#10B981]',
      target: 'results' as HubSectionId,
    },
    {
      label: 'مصادق عليها / مرسلة للأسر',
      value: `${validatedOrSentAssessments} / ${sentAssessments}`,
      icon: Send,
      accent: 'text-[#7A1C32] bg-[#FDF2F4]',
      topBar: 'from-[#5C1224] to-[#93243E]',
      target: 'results' as HubSectionId,
    },
    {
      label: 'نسبة إنجاز التقييمات',
      value: `${completionRatePercent}%`,
      icon: Clock,
      accent: 'text-[#8F641B] bg-[#FBF4E4]',
      topBar: 'from-[#8F641B] to-[#D4A64A]',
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
      topBar:
        followUpCount > 0
          ? 'from-[#9F1239] to-[#E11D48]'
          : 'from-[#14161D] to-[#334155]',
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
      id: 'lesson_plans',
      target: 'lesson_plans',
      titleAr: 'الجذاذات التربوية المرسلة',
      subtitle: 'مراجعة جذاذات المربيات وفق الإطار المنهاجي المغربي والمصادقة عليها PDF',
      icon: ClipboardList,
      iconBg: 'bg-[#FBF4E4]',
      iconColor: 'text-[#8F641B]',
      borderHover: 'hover:border-[#B8862D]/50',
    },
    {
      id: 'absences',
      target: 'absences',
      titleAr: 'تقرير الغيابات المركزي',
      subtitle: 'متابعة غيابات الأطفال المستوردة من Excel وتسجيلات المربيات حسب القسم والأسبوع',
      icon: Calendar,
      iconBg: 'bg-[#FDF2F4]',
      iconColor: 'text-[#7A1C32]',
      borderHover: 'hover:border-[#7A1C32]/50',
    },
    {
      id: 'sanabel_ai',
      target: 'sanabel_ai',
      titleAr: 'إعدادات ومراقبة Sanabel AI',
      subtitle: 'التحكم في المساعد الذكي، الحدود اليومية، ومراقبة الاستهلاك والتكلفة',
      icon: Sparkles,
      iconBg: 'bg-[#14161D]',
      iconColor: 'text-[#E8C97E]',
      borderHover: 'hover:border-[#B8862D]/60',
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

      {/* شريط الإجراءات السريعة اليومية */}
      <section aria-label="إجراءات سريعة" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => onSelect('results')}
          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#7A1C32]/25 bg-white px-3.5 py-2.5 text-right text-xs font-extrabold text-[#5C1224] shadow-xs transition hover:-translate-y-0.5 hover:border-[#7A1C32]/50 hover:bg-[#FDF2F4]/60"
        >
          <span className="inline-flex items-center gap-2">
            <ClipboardList className="h-4 w-4 shrink-0 text-[#7A1C32]" />
            <span>مراجعة وإرسال الاستمارات</span>
          </span>
          {pendingAdminCount > 0 && (
            <span className="rounded-full bg-[#7A1C32] px-2 py-0.5 text-[10px] font-black text-white tabular-nums">
              {pendingAdminCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelect('announcements')}
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#5B21B6]/25 bg-white px-3.5 py-2.5 text-right text-xs font-extrabold text-[#4C1D95] shadow-xs transition hover:-translate-y-0.5 hover:border-[#5B21B6]/50 hover:bg-[#F3E8FF]/60"
        >
          <Megaphone className="h-4 w-4 shrink-0 text-[#5B21B6]" />
          <span>نشر إعلان جديد</span>
        </button>

        <button
          type="button"
          onClick={() => onSelect('credentials')}
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#14161D]/20 bg-white px-3.5 py-2.5 text-right text-xs font-extrabold text-[#14161D] shadow-xs transition hover:-translate-y-0.5 hover:border-[#B8862D]/60 hover:bg-[#FAF6EE]"
        >
          <Printer className="h-4 w-4 shrink-0 text-[#8F641B]" />
          <span>طباعة بطاقات الدخول PDF</span>
        </button>

        <button
          type="button"
          onClick={() => onSelect('dashboard')}
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#047857]/25 bg-white px-3.5 py-2.5 text-right text-xs font-extrabold text-[#065F46] shadow-xs transition hover:-translate-y-0.5 hover:border-[#047857]/50 hover:bg-[#ECFDF5]/60"
        >
          <BarChart3 className="h-4 w-4 shrink-0 text-[#047857]" />
          <span>الإحصائيات ومقارنة الأقسام</span>
        </button>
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
                className="group relative flex cursor-pointer flex-col items-start overflow-hidden rounded-2xl border border-sage-200/90 bg-white p-4 text-right shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-[#B8862D]/50 hover:shadow-md"
              >
                <div
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l ${kpi.topBar}`}
                />
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl transition group-hover:scale-105 ${kpi.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-3 text-xl font-extrabold text-[#14161D] tabular-nums sm:text-2xl">
                  {kpi.value}
                </div>
                <div className="mt-1 text-[11px] font-semibold leading-snug text-slate-600">
                  {kpi.label}
                </div>
              </button>
            );
          })}
        </div>

        {/* توزيع الأطفال حسب المستوى والقسم بأشرطة تقدم بصرية ملكية */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {levelBreakdown.map((lvl) => {
            const totalKids = Math.max(1, data.children.length);
            const sharePct = Math.round((lvl.count / totalKids) * 100);
            const lvlTheme =
              lvl.code === 'PS'
                ? {
                    badge: 'bg-[#ECFDF5] text-[#047857]',
                    bar: 'from-[#065F46] to-[#10B981]',
                    chip: 'border-[#047857]/20 bg-[#ECFDF5]/60 text-[#065F46]',
                  }
                : lvl.code === 'MS'
                  ? {
                      badge: 'bg-[#F3E8FF] text-[#5B21B6]',
                      bar: 'from-[#4C1D95] to-[#7C3AED]',
                      chip: 'border-[#5B21B6]/20 bg-[#F3E8FF]/60 text-[#4C1D95]',
                    }
                  : {
                      badge: 'bg-[#FDF2F4] text-[#7A1C32]',
                      bar: 'from-[#5C1224] to-[#93243E]',
                      chip: 'border-[#7A1C32]/20 bg-[#FDF2F4]/60 text-[#5C1224]',
                    };
            return (
              <button
                key={lvl.code}
                type="button"
                onClick={() => onSelect('children')}
                className="flex cursor-pointer flex-col justify-between rounded-2xl border border-sage-200/90 bg-white p-4 text-right shadow-xs transition hover:-translate-y-0.5 hover:border-[#B8862D]/50 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className={`rounded-lg px-2 py-0.5 font-mono text-xs font-extrabold ${lvlTheme.badge}`}>
                      {lvl.code}
                    </span>
                    <span className="mr-2 text-xs font-bold text-[#14161D]" dir="ltr">
                      {lvl.nameFr}
                    </span>
                  </div>
                  <span className="text-base font-extrabold text-emerald-deep tabular-nums">
                    {lvl.count} طفل{' '}
                    <span className="text-[11px] font-semibold text-slate-400">({sharePct}%)</span>
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-sage-100">
                  <div
                    className={`h-full rounded-full bg-gradient-to-l ${lvlTheme.bar}`}
                    style={{ width: `${sharePct}%` }}
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {lvl.classes.map((cls) => (
                    <span
                      key={cls.code}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${lvlTheme.chip}`}
                    >
                      <span dir="ltr" className="font-mono">{cls.code}</span>: {cls.count}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* أعياد ميلاد الأطفال القريبة + لائحة الانتقال إلى التعليم الابتدائي (GS) */}
      <div className="space-y-4">
        <UpcomingBirthdaysCard
          childrenList={data.children}
          institutionName={data.institution.nameAr}
        />
        {(() => {
          const gsChildren = data.children.filter((c) => c.levelCode === 'GS');
          if (gsChildren.length === 0) return null;
          const activeYr =
            data.schoolYears.find((y) => y.isActive)?.label ||
            data.schoolYears[0]?.label ||
            '2026/2027';
          return (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4D4B7] bg-gradient-to-l from-[#FAF6EE] via-white to-[#FDF2F4] p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5C1224] text-[#E8C97E]">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-[#5C1224] sm:text-sm">
                    قائمة الانتقال إلى التعليم الابتدائي (Grande Section — {gsChildren.length} تلميذ)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    لائحة جاهزة برموز مسار وتواريخ ومكان الازدياد للطباعة والتسجيل بالتعليم الابتدائي.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void downloadPrimaryTransitionPdfDirect(data.institution, activeYr, gsChildren)
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7A1C32] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#5C1224]"
              >
                <Download className="h-4 w-4 text-[#E8C97E]" />
                <span>تنزيل لائحة الابتدائي PDF</span>
              </button>
            </section>
          );
        })()}
      </div>

      {/* شبكة البطاقات والأيقونات الرئيسية مقسّمة إلى 3 مجموعات تنظيمية أنيقة */}
      <section aria-label="أقسام الإدارة" className="space-y-6">
        {(
          [
            {
              title: 'التقييم والمتابعة التربوية',
              subtitle: 'الإحصائيات، استمارات المكتسبات، المتابعة، والمناهج',
              accent: 'bg-[#7A1C32]',
              ids: ['dashboard', 'results', 'absences', 'sanabel_ai', 'lesson_plans', 'followup', 'curriculum'],
            },
            {
              title: 'الأطفال والأطر التربوية والأقسام',
              subtitle: 'إدارة الأطفال، الأقسام، المربيات والأساتذة، وأولياء الأمور',
              accent: 'bg-[#5B21B6]',
              ids: ['children', 'classes', 'teachers', 'specialties', 'parents'],
            },
            {
              title: 'التواصل والوثائق الرسمية والإعدادات',
              subtitle: 'الإعلانات، طباعة بطاقات الدخول، النشاط، الأدعية، وإعدادات المؤسسة',
              accent: 'bg-[#B8862D]',
              ids: ['announcements', 'credentials', 'activity', 'duas', 'settings'],
            },
          ] as const
        ).map((group) => {
          const groupCards = cards.filter((c) =>
            (group.ids as readonly string[]).includes(c.id)
          );
          return (
            <div key={group.title}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-sage-200/80 pb-2">
                <div className="flex items-center gap-2">
                  <span className={`h-4 w-1.5 rounded-full ${group.accent}`} />
                  <h2 className="text-sm font-extrabold text-emerald-deep sm:text-base">
                    {group.title}
                  </h2>
                </div>
                <span className="text-[11px] font-medium text-slate-500">
                  {group.subtitle}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {groupCards.map((card) => {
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
                          <span className="rounded-full bg-sage-50 px-2.5 py-0.5 font-mono text-xs font-bold text-[#5C1224] ring-1 ring-sage-200/90">
                            {card.count}
                          </span>
                        )}
                      </div>

                      <div className="mt-4">
                        <h3 className="text-sm font-bold text-[#14161D] group-hover:text-emerald-brand sm:text-[15px]">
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
            </div>
          );
        })}
      </section>
    </div>
  );
}
