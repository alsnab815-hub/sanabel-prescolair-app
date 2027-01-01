import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, FileText, GitCompare, Users } from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  computeCategorySummaries,
  computeChildComparisonRows,
  computeMetricsForScope,
} from '../../domain/calculations/progress';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
} from '../../components/ui/Primitives';
import { PeriodComparisonBarChart } from '../../components/charts/Charts';

export function ProgressPage() {
  const { dataset, assessmentMap } = useSanabel();
  const [classroomFilter, setClassroomFilter] = useState<string>('all');

  const view = useMemo(() => {
    if (!dataset) return null;
    const children =
      classroomFilter === 'all'
        ? dataset.children
        : dataset.children.filter((c) => c.classroomId === classroomFilter);

    const p1 = computeMetricsForScope(
      children,
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      'period_1'
    );
    const p2 = computeMetricsForScope(
      children,
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      'period_2'
    );

    const s1 = computeCategorySummaries(
      children,
      dataset.classrooms,
      dataset.categories,
      dataset.evaluationItems,
      assessmentMap,
      'period_1'
    );
    const s2 = computeCategorySummaries(
      children,
      dataset.classrooms,
      dataset.categories,
      dataset.evaluationItems,
      assessmentMap,
      'period_2'
    );

    const chartData = s1.map((item, idx) => ({
      name: item.category.nameAr.replace('المجال ', ''),
      period1: item.acquisitionRate,
      period2: s2[idx]?.acquisitionRate ?? 0,
    }));

    const childRows = children.map((child) => {
      const classroom = dataset.classrooms.find((c) => c.id === child.classroomId);
      const m1 = computeMetricsForScope(
        [child],
        dataset.classrooms,
        dataset.evaluationItems,
        assessmentMap,
        'period_1'
      );
      const m2 = computeMetricsForScope(
        [child],
        dataset.classrooms,
        dataset.evaluationItems,
        assessmentMap,
        'period_2'
      );
      const compare = computeChildComparisonRows(
        child,
        classroom,
        dataset.categories,
        dataset.evaluationItems,
        assessmentMap
      );
      return {
        child,
        classroom,
        p1Rate: m1.acquisitionRate,
        p2Rate: m2.acquisitionRate,
        delta: m2.acquisitionRate - m1.acquisitionRate,
        improved: compare.filter((r) => r.trend === 'improved').length,
      };
    });

    return { children, p1, p2, chartData, childRows };
  }, [dataset, assessmentMap, classroomFilter]);

  if (!dataset || !view) return null;

  const deltaTotal = view.p2.acquisitionRate - view.p1.acquisitionRate;

  return (
    <div className="space-y-6">
      <PageHeader
        title="مقارنة الدورة الأولى والثانية"
        subtitle="دون حذف تقييمات الدورة الأولى عند الانتقال للدورة الثانية"
        actions={
          <select
            value={classroomFilter}
            onChange={(e) => setClassroomFilter(e.target.value)}
            className="h-10 cursor-pointer rounded-xl border border-sage-200 bg-white px-3 text-sm font-semibold text-emerald-deep"
          >
            <option value="all">جميع الأقسام المتاحة</option>
            {dataset.classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameAr} — {c.level}
              </option>
            ))}
          </select>
        }
      />

      {view.children.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="لا توجد بيانات للمقارنة"
          description="أضف أطفالاً ومهارات لعرض المقارنة."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-5">
              <div className="text-xs font-medium text-gold-dark">
                الدورة الأولى
              </div>
              <div className="tabular-nums mt-2 text-3xl font-bold text-emerald-deep">
                {view.p1.acquisitionRate}%
              </div>
            </Card>
            <Card className="p-5">
              <div className="text-xs font-medium text-emerald-brand">
                الدورة الثانية
              </div>
              <div className="tabular-nums mt-2 text-3xl font-bold text-emerald-deep">
                {view.p2.acquisitionRate}%
              </div>
            </Card>
            <Card className="p-5">
              <div className="text-xs font-medium text-sage-600">
                فارق التطور العام
              </div>
              <div
                className={`tabular-nums mt-2 flex items-center gap-1 text-3xl font-bold ${
                  deltaTotal >= 0 ? 'text-emerald-brand' : 'text-lvl-not-acquired'
                }`}
              >
                <span dir="ltr">
                  {deltaTotal >= 0 ? `+${deltaTotal}%` : `${deltaTotal}%`}
                </span>
                <ArrowUpRight className="h-6 w-6" />
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="المقارنة حسب المجالات الخمسة والمواد الأربع"
              icon={<GitCompare className="h-4 w-4" />}
            />
            <div className="p-5">
              <PeriodComparisonBarChart data={view.chartData} />
            </div>
          </Card>

          <Card>
            <CardHeader title="نتائج الأطفال عبر الدورتين" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-right text-xs">
                <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                  <tr>
                    <th className="px-4 py-3 font-semibold">الطفل</th>
                    <th className="px-4 py-3 font-semibold">القسم</th>
                    <th className="px-4 py-3 font-semibold">الدورة 1</th>
                    <th className="px-4 py-3 font-semibold">الدورة 2</th>
                    <th className="px-4 py-3 font-semibold">التطور</th>
                    <th className="px-4 py-3 font-semibold">التقرير</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sage-100">
                  {view.childRows.map((row) => (
                    <tr key={row.child.id}>
                      <td className="px-4 py-3 font-semibold text-emerald-deep">
                        <Link
                          to={`/children/${row.child.id}`}
                          className="hover:underline"
                        >
                          {row.child.fullName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {row.classroom?.nameAr} ({row.classroom?.level})
                      </td>
                      <td className="tabular-nums px-4 py-3 font-semibold text-gold-dark">
                        {row.p1Rate}%
                      </td>
                      <td className="tabular-nums px-4 py-3 font-semibold text-emerald-brand">
                        {row.p2Rate}%
                      </td>
                      <td className="tabular-nums px-4 py-3">
                        <span
                          dir="ltr"
                          className="inline-block rounded-full bg-emerald-soft px-2 py-0.5 font-semibold text-emerald-deep"
                        >
                          {row.delta >= 0 ? `+${row.delta}%` : `${row.delta}%`}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Link to={`/reports/${row.child.id}`}>
                          <Button size="sm" variant="outline">
                            <FileText className="h-3.5 w-3.5" />
                            PDF
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
