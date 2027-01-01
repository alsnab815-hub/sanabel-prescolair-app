import { useMemo } from 'react';
import {
  computeCategorySummaries,
  computeMetricsForScope,
} from '../../domain/calculations/progress';
import {
  ASSESSMENT_LEVELS,
  DEFAULT_APP_SETTINGS,
  EDUCATION_LEVEL_MAP,
} from '../../domain/constants/catalog';
import type {
  Assessment,
  PeriodId,
  SanabelDataset,
} from '../../domain/models/types';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { ProgressBar } from '../../components/assessment/AssessmentControls';

export function PrintableClassReport({
  dataset,
  assessmentMap,
  classroomId,
  periodId,
}: {
  dataset: SanabelDataset;
  assessmentMap: Map<string, Assessment>;
  classroomId: string | 'all';
  periodId: PeriodId;
}) {
  const settings = dataset.settings ?? DEFAULT_APP_SETTINGS;

  const report = useMemo(() => {
    const classroom =
      classroomId === 'all'
        ? null
        : dataset.classrooms.find((c) => c.id === classroomId) ?? null;
    const teacher = classroom
      ? dataset.teachers.find((t) => t.id === classroom.teacherId)
      : null;
    const period = dataset.periods.find((p) => p.id === periodId);
    const children =
      classroomId === 'all'
        ? dataset.children
        : dataset.children.filter((c) => c.classroomId === classroomId);

    const overall = computeMetricsForScope(
      children,
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      periodId
    );
    const catSummaries = computeCategorySummaries(
      children,
      dataset.classrooms,
      dataset.categories,
      dataset.evaluationItems,
      assessmentMap,
      periodId
    );

    const p1Id = dataset.periods[0]?.id ?? 'period_1';
    const p2Id = dataset.periods[dataset.periods.length - 1]?.id ?? 'period_2';
    const childRows = children.map((child) => ({
      child,
      classroom: dataset.classrooms.find((c) => c.id === child.classroomId),
      p1: computeMetricsForScope(
        [child],
        dataset.classrooms,
        dataset.evaluationItems,
        assessmentMap,
        p1Id
      ),
      p2: computeMetricsForScope(
        [child],
        dataset.classrooms,
        dataset.evaluationItems,
        assessmentMap,
        p2Id
      ),
      active: computeMetricsForScope(
        [child],
        dataset.classrooms,
        dataset.evaluationItems,
        assessmentMap,
        periodId
      ),
    }));

    return { classroom, teacher, period, children, overall, catSummaries, childRows };
  }, [dataset, assessmentMap, classroomId, periodId]);

  const issueDate = new Intl.DateTimeFormat('ar-MA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  return (
    <article className="print-sheet mx-auto max-w-[210mm] rounded-2xl border border-sage-200 bg-white p-6 shadow-sm sm:p-9">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-gold-brand pb-4">
        <div className="flex items-center gap-3.5">
          <SanabelLogo size={54} forReport />
          <div>
            <h1 className="text-lg font-bold text-emerald-deep">
              {settings.institutionNameAr}
            </h1>
            <p className="text-xs font-medium text-gold-dark">
              {report.classroom
                ? `التقرير الجماعي للقسم — ${report.classroom.nameAr}`
                : 'التقرير الإحصائي العام للمؤسسة'}
            </p>
            <p className="text-[10px] text-slate-500" dir="ltr">
              {report.classroom
                ? EDUCATION_LEVEL_MAP[report.classroom.level].nameFr
                : settings.institutionNameFr}
            </p>
          </div>
        </div>
        <div className="text-left text-xs">
          <div className="inline-block rounded-lg bg-emerald-brand px-3 py-1.5 font-bold text-white">
            {report.period?.nameAr}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600">
            الأطفال: <strong>{report.children.length}</strong>
          </div>
          <div className="text-[10px] text-slate-400">{issueDate}</div>
        </div>
      </header>

      <div className="print-avoid-break mt-4 space-y-2">
        <div className="text-[10px] font-bold text-emerald-deep">
          سلم التقييم المعتمد (أربعة مستويات فقط) — نسبة الاكتساب:{' '}
          {report.overall.acquisitionRate}%:
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
          {ASSESSMENT_LEVELS.map((lvl) => (
            <div
              key={lvl.id}
              className="flex items-center justify-between rounded-lg border px-2.5 py-1.5"
              style={{
                backgroundColor: lvl.bgColor,
                borderColor: lvl.borderColor,
                color: lvl.color,
              }}
            >
              <span className="font-medium">{lvl.labelAr}</span>
              <strong className="tabular-nums">{report.overall[lvl.id]}</strong>
            </div>
          ))}
        </div>
      </div>

      <section className="mt-5">
        <h3 className="mb-2 border-b-2 border-emerald-brand pb-1 text-sm font-bold text-emerald-deep">
          أولاً: نتائج الأطفال ومقارنة التطور
        </h3>
        <table className="w-full border-collapse text-right text-[11px]">
          <thead>
            <tr className="bg-emerald-soft text-emerald-deep">
              <th className="border border-sage-200 px-2.5 py-1.5">الطفل</th>
              <th className="border border-sage-200 px-2 py-1.5">القسم</th>
              <th className="border border-sage-200 px-2 py-1.5 text-center">الدورة 1</th>
              <th className="border border-sage-200 px-2 py-1.5 text-center">الدورة 2</th>
              <th className="border border-sage-200 px-2 py-1.5 text-center">مكتسبة</th>
              <th className="border border-sage-200 px-2 py-1.5 text-center">في طور الاكتساب</th>
              <th className="border border-sage-200 px-2 py-1.5 text-center">دعم</th>
            </tr>
          </thead>
          <tbody>
            {report.childRows.map(({ child, classroom, p1, p2, active }) => (
              <tr key={child.id}>
                <td className="border border-sage-200 px-2.5 py-1.5 font-semibold text-slate-800">
                  {child.fullName}
                </td>
                <td className="border border-sage-200 px-2 py-1.5 text-slate-600">
                  {classroom?.code}
                </td>
                <td className="tabular-nums border border-sage-200 px-2 py-1.5 text-center font-semibold text-gold-dark">
                  {p1.acquisitionRate}%
                </td>
                <td className="tabular-nums border border-sage-200 px-2 py-1.5 text-center font-semibold text-emerald-brand">
                  {p2.acquisitionRate}%
                </td>
                <td className="tabular-nums border border-sage-200 px-2 py-1.5 text-center">
                  {active.acquired}
                </td>
                <td className="tabular-nums border border-sage-200 px-2 py-1.5 text-center">
                  {active.in_progress}
                </td>
                <td className="tabular-nums border border-sage-200 px-2 py-1.5 text-center text-lvl-not-acquired">
                  {active.not_acquired}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="print-avoid-break mt-5">
        <h3 className="mb-2 border-b-2 border-emerald-brand pb-1 text-sm font-bold text-emerald-deep">
          ثانياً: ملخص المجالات والمحاور التربوية
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {report.catSummaries.map((s) => (
            <div key={s.category.code}>
              <div className="flex justify-between text-[11px]">
                <span className="font-medium text-slate-700">
                  {s.category.nameAr}
                </span>
                <span className="tabular-nums font-bold text-emerald-brand">
                  {s.acquisitionRate}%
                </span>
              </div>
              <ProgressBar value={s.acquisitionRate} height="h-1.5" />
            </div>
          ))}
        </div>
      </section>

      <footer className="print-avoid-break mt-6 grid grid-cols-2 gap-8 border-t border-sage-200 pt-4 text-center text-xs">
        <div>
          <div className="font-semibold text-emerald-deep">
            {report.teacher
              ? `مربية القسم: ${report.teacher.fullName}`
              : 'الإشراف التربوي'}
          </div>
          <div className="mt-8 border-b border-dashed border-sage-200" />
        </div>
        <div>
          <div className="font-semibold text-emerald-deep">
            توقيع الإدارة وختم المؤسسة
          </div>
          <div className="mt-8 border-b border-dashed border-sage-200" />
        </div>
      </footer>
    </article>
  );
}
