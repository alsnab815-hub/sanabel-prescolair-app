import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  computeCategorySummaries,
  computeItemsNeedingSupport,
  computeMetricsForScope,
} from '../../domain/calculations/progress';
import { EDUCATION_LEVEL_MAP } from '../../domain/constants/catalog';
import {
  Button,
  Card,
  CardHeader,
  PageHeader,
} from '../../components/ui/Primitives';
import { ProgressBar } from '../../components/assessment/AssessmentControls';
import {
  ClassroomDistributionChart,
  PeriodComparisonBarChart,
  StatusDistributionDonut,
} from '../../components/charts/Charts';

export function DashboardPage() {
  const { session, dataset, assessmentMap, activePeriodId } = useSanabel();

  const view = useMemo(() => {
    if (!dataset) return null;
    const activePeriod = dataset.periods.find((p) => p.id === activePeriodId);
    const p1 = computeMetricsForScope(
      dataset.children,
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      'period_1'
    );
    const p2 = computeMetricsForScope(
      dataset.children,
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      'period_2'
    );
    const overall = activePeriodId === 'period_1' ? p1 : p2;

    const psCount = dataset.children.filter(
      (c) =>
        dataset.classrooms.find((cl) => cl.id === c.classroomId)?.level === 'PS'
    ).length;
    const msCount = dataset.children.filter(
      (c) =>
        dataset.classrooms.find((cl) => cl.id === c.classroomId)?.level === 'MS'
    ).length;
    const gsCount = dataset.children.filter(
      (c) =>
        dataset.classrooms.find((cl) => cl.id === c.classroomId)?.level === 'GS'
    ).length;

    const classroomStats = dataset.classrooms.map((cls) => {
      const clsChildren = dataset.children.filter((c) => c.classroomId === cls.id);
      const metrics = computeMetricsForScope(
        clsChildren,
        dataset.classrooms,
        dataset.evaluationItems,
        assessmentMap,
        activePeriodId
      );
      return { classroom: cls, count: clsChildren.length, metrics };
    });

    const catP1 = computeCategorySummaries(
      dataset.children,
      dataset.classrooms,
      dataset.categories,
      dataset.evaluationItems,
      assessmentMap,
      'period_1'
    );
    const catP2 = computeCategorySummaries(
      dataset.children,
      dataset.classrooms,
      dataset.categories,
      dataset.evaluationItems,
      assessmentMap,
      'period_2'
    );

    const compareData = catP1.map((c, idx) => ({
      name: c.category.nameAr.replace('المجال ', ''),
      period1: c.acquisitionRate,
      period2: catP2[idx]?.acquisitionRate ?? 0,
    }));

    const supportItems = computeItemsNeedingSupport(
      dataset.children,
      dataset.classrooms,
      dataset.categories,
      dataset.evaluationItems,
      assessmentMap,
      activePeriodId,
      5
    );

    return {
      activePeriod,
      p1,
      p2,
      overall,
      psCount,
      msCount,
      gsCount,
      classroomStats,
      compareData,
      supportItems,
    };
  }, [dataset, assessmentMap, activePeriodId]);

  if (!dataset || !view || !session) return null;

  const isAdmin = session.role === 'admin';

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? 'لوحة قيادة الإدارة' : 'لوحة قيادة المربية'}
        subtitle={`${view.activePeriod?.nameAr ?? ''} — السنة الدراسية ${dataset.academicYear}`}
        actions={
          <>
            <Link to="/assessments">
              <Button variant="primary">
                <ClipboardCheck className="h-4 w-4" />
                بدء التقييم
              </Button>
            </Link>
            <Link to="/reports">
              <Button variant="outline">
                <FileText className="h-4 w-4" />
                التقارير و PDF
              </Button>
            </Link>
          </>
        }
      />

      {/* المؤشرات الرئيسية المطلوبة */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {isAdmin ? 'إجمالي الأطفال' : 'أطفال قسمي'}
              </p>
              <p className="tabular-nums mt-1.5 text-2xl font-bold text-emerald-deep sm:text-3xl">
                {dataset.children.length}
              </p>
              {isAdmin && (
                <p className="mt-1 text-[11px] text-sage-600">
                  PS: {view.psCount} • MS: {view.msCount} • GS: {view.gsCount}
                </p>
              )}
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
              <Users className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                نسبة تقييم المهارات
              </p>
              <p className="tabular-nums mt-1.5 text-2xl font-bold text-gold-dark sm:text-3xl">
                {view.overall.completionRate}%
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                غير مقيّم بعد: {view.overall.not_evaluated}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-soft text-gold-dark">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                نسبة اكتساب المهارات
              </p>
              <p className="tabular-nums mt-1.5 text-2xl font-bold text-emerald-brand sm:text-3xl">
                {view.overall.acquisitionRate}%
              </p>
              <p className="mt-1 text-[11px] text-sage-600">
                الدورة 1: {view.p1.acquisitionRate}% • الدورة 2:{' '}
                {view.p2.acquisitionRate}%
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lvl-acquired-bg text-lvl-acquired">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {isAdmin ? 'عدد المربيات' : 'تحتاج إلى دعم'}
              </p>
              <p className="tabular-nums mt-1.5 text-2xl font-bold text-emerald-deep sm:text-3xl">
                {isAdmin ? dataset.teachers.length : view.overall.not_acquired}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {isAdmin
                  ? `ضمن ${dataset.classrooms.length} أقسام`
                  : `و ${view.overall.in_progress} في طور الاكتساب`}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-100 text-emerald-brand">
              {isAdmin ? (
                <GraduationCap className="h-5 w-5" />
              ) : (
                <AlertCircle className="h-5 w-5 text-lvl-not-acquired" />
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* تنبيه المحتوى المفتوح للإنجليزية والقرآن */}
      {isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-light bg-gold-soft/70 px-5 py-3.5 text-xs text-emerald-deep">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 shrink-0 text-gold-dark" />
            <span>
              المجالات الخمسة والعربية والفرنسية جاهزة. قوائم{' '}
              <strong>اللغة الإنجليزية</strong> و
              <strong>القرآن الكريم (الحزب الأخير)</strong> جاهزة لإدخال
              المحتوى النهائي متى زوّدتنا به.
            </span>
          </div>
          <Link to="/curriculum">
            <Button size="sm" variant="gold">
              إدارة المهارات والسور
            </Button>
          </Link>
        </div>
      )}

      {/* الرسوم البيانية */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="ملخص مستويات التقييم الأربعة"
            subtitle={view.activePeriod?.nameAr}
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
          <div className="p-5">
            <StatusDistributionDonut counts={view.overall} />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="الأطفال حسب الأقسام"
            subtitle="عدد الأطفال ونسبة اكتساب المهارات لكل قسم"
            icon={<Users className="h-4 w-4" />}
          />
          <div className="p-5">
            <ClassroomDistributionChart
              items={view.classroomStats.map((s) => ({
                label: s.classroom.nameAr,
                shortCode: s.classroom.code,
                count: s.count,
                acquisitionRate: s.metrics.acquisitionRate,
              }))}
            />
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {view.classroomStats.map(({ classroom, count }) => {
                const lvl = EDUCATION_LEVEL_MAP[classroom.level];
                const teacher = dataset.teachers.find(
                  (t) => t.id === classroom.teacherId
                );
                return (
                  <div
                    key={classroom.id}
                    className="rounded-xl border border-sage-200 bg-ivory/70 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-emerald-deep">
                        {classroom.code}
                      </strong>
                      <span className="tabular-nums font-semibold text-gold-dark">
                        {count} أطفال
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] font-medium text-slate-700">
                      {classroom.nameAr}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-500">
                      {teacher?.fullName ?? lvl.nameFr}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>

      {/* مقارنة الدورتين + المهارات التي تحتاج دعماً */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="ملخص نتائج الدورة الأولى والثانية"
            subtitle="نسبة الاكتساب حسب كل مجال ومادة"
            icon={<TrendingUp className="h-4 w-4" />}
          />
          <div className="p-5">
            <PeriodComparisonBarChart data={view.compareData} />
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader
            title="المهارات التي تحتاج إلى دعم"
            subtitle={view.activePeriod?.nameAr}
            icon={<AlertCircle className="h-4 w-4 text-lvl-not-acquired" />}
          />
          <div className="divide-y divide-sage-100">
            {view.supportItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                لا توجد مهارات مسجّلة بحاجة لدعم في هذه الدورة.
              </div>
            ) : (
              view.supportItems.map((s) => (
                <div key={s.item.id} className="space-y-1.5 px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      {s.item.titleAr}
                    </span>
                    <span className="tabular-nums shrink-0 rounded-full bg-lvl-not-acquired-bg px-2 py-0.5 font-bold text-lvl-not-acquired">
                      {s.supportRate}%
                    </span>
                  </div>
                  <ProgressBar
                    value={s.supportRate}
                    color="#A84D3C"
                    height="h-1.5"
                  />
                  <div className="text-[10px] text-slate-500">
                    {s.categoryNameAr} • لم تُكتسب بعد: {s.notAcquiredCount} • في
                    طور الاكتساب: {s.inProgressCount}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
