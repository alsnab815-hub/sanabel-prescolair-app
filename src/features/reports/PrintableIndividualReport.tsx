import { useMemo } from 'react';
import {
  calculateAgeLabel,
  computeChildComparisonRows,
  computeMetricsForScope,
  formatArabicDate,
  getAssessmentKey,
} from '../../domain/calculations/progress';
import {
  ASSESSMENT_LEVELS,
  DEFAULT_APP_SETTINGS,
  EDUCATION_LEVEL_MAP,
  EVALUATION_ITEM_KIND_LABELS,
} from '../../domain/constants/catalog';
import type {
  Assessment,
  Child,
  PeriodId,
  SanabelDataset,
} from '../../domain/models/types';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import {
  LevelBadge,
  ProgressBar,
  TrendBadge,
} from '../../components/assessment/AssessmentControls';

export type IndividualReportMode = 'period_1' | 'period_2' | 'compare';

export function PrintableIndividualReport({
  dataset,
  assessmentMap,
  child,
  mode,
}: {
  dataset: SanabelDataset;
  assessmentMap: Map<string, Assessment>;
  child: Child;
  mode: IndividualReportMode;
}) {
  const settings = dataset.settings ?? DEFAULT_APP_SETTINGS;

  const report = useMemo(() => {
    const classroom = dataset.classrooms.find((c) => c.id === child.classroomId);
    const teacher = dataset.teachers.find((t) => t.id === classroom?.teacherId);
    const levelMeta = classroom ? EDUCATION_LEVEL_MAP[classroom.level] : null;
    const p1Id = dataset.periods[0]?.id ?? 'period_1';
    const p2Id = dataset.periods[dataset.periods.length - 1]?.id ?? 'period_2';
    const activePeriodId: PeriodId = mode === 'period_1' ? p1Id : p2Id;
    const activePeriod = dataset.periods.find((p) => p.id === activePeriodId);

    const p1 = computeMetricsForScope(
      [child],
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      p1Id
    );
    const p2 = computeMetricsForScope(
      [child],
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      p2Id
    );
    const rows = computeChildComparisonRows(
      child,
      classroom,
      dataset.categories,
      dataset.evaluationItems,
      assessmentMap
    );

    const obs = dataset.observations.find(
      (o) => o.childId === child.id && o.periodId === activePeriodId
    );
    const comments = dataset.parentComments.filter(
      (c) => c.childId === child.id && c.periodId === activePeriodId
    );
    return {
      classroom,
      teacher,
      levelMeta,
      activePeriodId,
      activePeriod,
      p1,
      p2,
      activeMetrics: mode === 'period_1' ? p1 : p2,
      rows,
      obs,
      comments,
    };
  }, [dataset, assessmentMap, child, mode]);

  const issueDate = new Intl.DateTimeFormat('ar-MA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  const activeQuranIndicators = dataset.quranIndicators.filter((q) => q.isActive);

  const renderCategoryBlock = (cat: (typeof dataset.categories)[number]) => {
    const catRows = report.rows.filter((r) => r.category.code === cat.code);
    return (
      <section key={cat.code} className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between border-b-2 border-emerald-brand pb-1">
          <h4 className="text-xs font-bold text-emerald-deep">{cat.nameAr}</h4>
          <span className="text-[10px] text-slate-400" dir="ltr">
            {cat.nameFr}
          </span>
        </div>
        {catRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-sage-200 px-3 py-2 text-[10px] text-slate-500">
            {cat.contentPendingFromAdmin
              ? 'لم تُضف قائمة تقييم لهذا المحور بعد.'
              : 'لا توجد عناصر مضافة لهذا المستوى.'}
          </div>
        ) : (
          <table className="w-full border-collapse text-right text-[10.5px]">
            <thead>
              <tr className="bg-emerald-soft text-emerald-deep">
                <th className="border border-sage-200 px-2.5 py-1.5">
                  المهارة / المؤشر / السورة
                </th>
                {cat.code === 'quran' && (
                  <th className="border border-sage-200 px-2 py-1.5 w-[14%] text-center">
                    النوع
                  </th>
                )}
                {mode === 'compare' ? (
                  <>
                    <th className="border border-sage-200 px-2 py-1.5 w-[16%] text-center">
                      الدورة 1
                    </th>
                    <th className="border border-sage-200 px-2 py-1.5 w-[16%] text-center">
                      الدورة 2
                    </th>
                    <th className="border border-sage-200 px-2 py-1.5 w-[12%] text-center">
                      المسار
                    </th>
                  </>
                ) : (
                  <th className="border border-sage-200 px-2.5 py-1.5 w-[27%] text-center">
                    المستوى
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {catRows.map((row) => {
                const activeAssessment = assessmentMap.get(
                  getAssessmentKey(child.id, row.item.id, report.activePeriodId)
                );
                return (
                  <tr key={row.item.id}>
                    <td className="border border-sage-200 px-2.5 py-1.5 text-slate-800">
                      <div>
                        {row.item.titleAr}
                        {row.item.quranReference && (
                          <span className="mr-1.5 text-[9px] text-gold-dark">
                            ({row.item.quranReference})
                          </span>
                        )}
                      </div>
                      {cat.code === 'quran' &&
                        activeAssessment?.indicatorLevels && (
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[9px] text-slate-500">
                            {activeQuranIndicators.map((qi) => {
                              const indLvl =
                                activeAssessment.indicatorLevels?.[qi.id];
                              if (!indLvl || indLvl === 'not_evaluated')
                                return null;
                              return (
                                <span
                                  key={qi.id}
                                  className="rounded bg-ivory px-1.5 py-0.5 ring-1 ring-sage-200"
                                >
                                  {qi.titleAr}:{' '}
                                  <LevelBadge level={indLvl} compact />
                                </span>
                              );
                            })}
                          </div>
                        )}
                    </td>
                    {cat.code === 'quran' && (
                      <td className="border border-sage-200 px-2 py-1.5 text-center text-[9.5px] text-slate-500">
                        {EVALUATION_ITEM_KIND_LABELS[row.item.kind]}
                      </td>
                    )}
                    {mode === 'compare' ? (
                      <>
                        <td className="border border-sage-200 px-1.5 py-1.5 text-center">
                          <LevelBadge level={row.period1Level} compact />
                        </td>
                        <td className="border border-sage-200 px-1.5 py-1.5 text-center">
                          <LevelBadge level={row.period2Level} compact />
                        </td>
                        <td className="border border-sage-200 px-1.5 py-1.5 text-center">
                          <TrendBadge trend={row.trend} />
                        </td>
                      </>
                    ) : (
                      <td className="border border-sage-200 px-2.5 py-1.5 text-center">
                        <LevelBadge
                          level={
                            mode === 'period_1'
                              ? row.period1Level
                              : row.period2Level
                          }
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    );
  };

  const domainCats = dataset.categories.filter((c) => c.kind === 'domain');
  const otherCats = dataset.categories.filter((c) => c.kind !== 'domain');

  return (
    <article className="print-sheet mx-auto max-w-[210mm] rounded-2xl border border-sage-200 bg-white p-6 shadow-sm sm:p-9">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-gold-brand pb-4">
        <div className="flex items-center gap-3.5">
          <SanabelLogo size={56} forReport />
          <div>
            <h1 className="text-lg font-bold text-emerald-deep">
              {settings.institutionNameAr}
            </h1>
            <p className="text-xs font-medium text-gold-dark">
              {settings.appNameAr} — بطاقة التقييم الفردي للطفل
            </p>
            <p className="text-[10px] text-slate-500" dir="ltr">
              {settings.institutionNameFr}
            </p>
          </div>
        </div>
        <div className="text-left text-xs">
          <div className="inline-block rounded-lg bg-emerald-brand px-3 py-1.5 font-bold text-white">
            {mode === 'compare'
              ? 'مقارنة تطور الطفل عبر الفترات'
              : `تقرير ${report.activePeriod?.nameAr ?? ''}`}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600">
            السنة الدراسية: <strong>{child.academicYear}</strong>
          </div>
          <div className="text-[10px] text-slate-400">
            تاريخ الإصدار: {issueDate}
          </div>
        </div>
      </header>

      <section className="print-avoid-break mt-4 flex flex-col gap-3 rounded-xl border border-sage-200 bg-ivory p-4 text-xs sm:flex-row sm:items-center">
        {child.photoUrl ? (
          <img
            src={child.photoUrl}
            alt={child.fullName}
            className="h-16 w-16 shrink-0 rounded-xl object-cover ring-2 ring-gold-brand/40"
          />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-emerald-brand text-lg font-bold text-gold-light">
            {child.fullName
              .split(' ')
              .slice(0, 2)
              .map((w) => w[0])
              .join('')}
          </div>
        )}
        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <span className="block text-[10px] text-slate-500">اسم الطفل</span>
            <strong className="mt-0.5 block text-sm text-emerald-deep">
              {child.fullName}
            </strong>
            <span className="font-mono text-[9.5px] text-slate-400">
              {child.code}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">
              المستوى والقسم
            </span>
            <strong className="mt-0.5 block text-emerald-deep">
              {report.classroom?.nameAr}
            </strong>
            <span className="text-[10px] text-slate-500" dir="ltr">
              {report.levelMeta?.nameFr}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">المربية</span>
            <strong className="mt-0.5 block text-slate-800">
              {report.teacher?.fullName ?? 'غير معيّنة'}
            </strong>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">
              تاريخ الميلاد والعمر
            </span>
            <strong className="mt-0.5 block text-slate-800">
              {formatArabicDate(child.birthDate)}
            </strong>
            <span className="text-[10px] text-slate-500">
              {calculateAgeLabel(child.birthDate)}
            </span>
          </div>
        </div>
      </section>

      <section className="print-avoid-break mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {mode === 'compare' ? (
          <>
            <div className="rounded-xl border border-gold-light bg-gold-soft/60 p-3">
              <div className="flex justify-between text-xs font-semibold text-gold-dark">
                <span>{dataset.periods[0]?.nameAr ?? 'الدورة الأولى'}</span>
                <span className="tabular-nums font-bold text-emerald-deep">
                  {report.p1.acquisitionRate}% مكتسب
                </span>
              </div>
              <div className="mt-1.5">
                <ProgressBar
                  value={report.p1.acquisitionRate}
                  color={settings.secondaryColor}
                  height="h-2"
                />
              </div>
            </div>
            <div className="rounded-xl border border-emerald-muted bg-emerald-soft/70 p-3">
              <div className="flex justify-between text-xs font-semibold text-emerald-brand">
                <span>
                  {dataset.periods[dataset.periods.length - 1]?.nameAr ??
                    'الدورة الثانية'}
                </span>
                <span className="tabular-nums font-bold text-emerald-deep">
                  {report.p2.acquisitionRate}% مكتسب
                </span>
              </div>
              <div className="mt-1.5">
                <ProgressBar
                  value={report.p2.acquisitionRate}
                  color={settings.primaryColor}
                  height="h-2"
                />
              </div>
            </div>
          </>
        ) : (
          <div className="col-span-full grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="rounded-xl border border-emerald-muted bg-emerald-soft/70 p-2 text-center">
              <div className="text-[10px] text-emerald-deep">نسبة الاكتساب</div>
              <div className="tabular-nums text-lg font-bold text-emerald-deep">
                {report.activeMetrics.acquisitionRate}%
              </div>
            </div>
            {ASSESSMENT_LEVELS.map((lvl) => (
              <div
                key={lvl.id}
                className="rounded-xl border p-2 text-center"
                style={{
                  backgroundColor: lvl.bgColor,
                  borderColor: lvl.borderColor,
                  color: lvl.color,
                }}
              >
                <div className="text-[10px] font-medium">{lvl.shortLabelAr}</div>
                <div className="tabular-nums text-lg font-bold">
                  {report.activeMetrics[lvl.id]}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="print-avoid-break mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sage-100 bg-sage-50/70 px-3 py-2 text-[10px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-emerald-deep">سلم التقييم:</span>
          {ASSESSMENT_LEVELS.map((lvl) => (
            <span
              key={lvl.id}
              className="inline-flex items-center gap-1 font-medium"
              style={{ color: lvl.color }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: lvl.color }}
              />
              {lvl.labelAr}
            </span>
          ))}
        </div>
        <span className="text-[9.5px] text-slate-500">
          * «لم يتم تقييمه بعد» لا يعني عدم اكتساب المهارة
        </span>
      </div>

      <h3 className="mt-5 rounded-lg bg-emerald-deep px-3 py-1.5 text-xs font-bold text-white">
        أولاً: المجالات الستة للتعليم الأولي
      </h3>
      {domainCats.map(renderCategoryBlock)}

      <h3 className="mt-6 rounded-lg bg-emerald-deep px-3 py-1.5 text-xs font-bold text-white">
        ثانياً: اللغة الإنجليزية والقرآن الكريم والقيم والعبادات والسلوكات
      </h3>
      {otherCats.map(renderCategoryBlock)}

      <section className="print-avoid-break mt-5 space-y-3 rounded-xl border border-sage-200 bg-ivory/70 p-4 text-xs">
        <h3 className="text-xs font-bold text-emerald-deep">
          ثالثاً: الملاحظات التربوية والإدارية والتوجيهات للأسرة
        </h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-lg bg-white p-3 ring-1 ring-sage-100">
            <div className="font-semibold text-emerald-brand">
              ملاحظات المربية
            </div>
            <p className="mt-1 leading-relaxed text-slate-700">
              {report.obs?.strengths && (
                <span className="block">
                  <strong>نقاط القوة:</strong> {report.obs.strengths}
                </span>
              )}
              {report.obs?.supportNeeded && (
                <span className="mt-0.5 block">
                  <strong>جوانب الدعم:</strong> {report.obs.supportNeeded}
                </span>
              )}
              {report.obs?.teacherNote && (
                <span className="mt-0.5 block">{report.obs.teacherNote}</span>
              )}
              {!report.obs?.strengths &&
                !report.obs?.supportNeeded &&
                !report.obs?.teacherNote &&
                '—'}
            </p>
          </div>
          <div className="rounded-lg bg-white p-3 ring-1 ring-sage-100">
            <div className="font-semibold text-emerald-deep">
              الملاحظات الإدارية
            </div>
            <p className="mt-1 leading-relaxed text-slate-700">
              {report.obs?.adminNote || '—'}
            </p>
          </div>
        </div>
        <div className="rounded-lg border border-gold-light bg-gold-soft/60 p-3">
          <div className="font-semibold text-gold-dark">
            النصائح والتوجيهات الموجهة إلى الأسرة
          </div>
          <p className="mt-1 leading-relaxed text-slate-700">
            {report.obs?.parentGuidance || '—'}
          </p>
        </div>
        {report.comments.length > 0 && (
          <div className="rounded-lg bg-white p-3 ring-1 ring-sage-100">
            <div className="font-semibold text-sage-600">تعليق ولي الأمر</div>
            {report.comments.map((cm) => (
              <p key={cm.id} className="mt-1 text-slate-700">
                {cm.text}
              </p>
            ))}
          </div>
        )}
      </section>

      <footer className="print-avoid-break mt-6 grid grid-cols-3 gap-6 border-t border-sage-200 pt-4 text-center text-xs">
        <div>
          <div className="font-semibold text-emerald-deep">توقيع المربية</div>
          <div className="mt-1 text-[10px] text-slate-500">
            {report.teacher?.fullName ?? ''}
          </div>
          <div className="mt-8 border-b border-dashed border-sage-200" />
        </div>
        <div>
          <div className="font-semibold text-emerald-deep">
            توقيع الإدارة وختم المؤسسة
          </div>
          <div className="mt-1 text-[10px] text-slate-500">{issueDate}</div>
          <div className="mt-8 border-b border-dashed border-sage-200" />
        </div>
        <div>
          <div className="font-semibold text-emerald-deep">اطلاع ولي الأمر</div>
          <div className="mt-1 text-[10px] text-slate-500">
            {child.guardianName}
          </div>
          <div className="mt-8 border-b border-dashed border-sage-200" />
        </div>
      </footer>
    </article>
  );
}
