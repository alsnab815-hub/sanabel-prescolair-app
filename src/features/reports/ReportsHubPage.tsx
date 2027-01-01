import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, FileText, Printer, User, Users } from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import { Button, Card, EmptyState, PageHeader } from '../../components/ui/Primitives';
import {
  PrintableIndividualReport,
  type IndividualReportMode,
} from './PrintableIndividualReport';
import { PrintableClassReport } from './PrintableClassReport';

export function ReportsHubPage() {
  const { childId } = useParams();
  const { session, dataset, assessmentMap, activePeriodId } = useSanabel();
  const [reportType, setReportType] = useState<'individual' | 'class'>(
    'individual'
  );
  const [selectedChildId, setSelectedChildId] = useState(childId ?? '');
  const [mode, setMode] = useState<IndividualReportMode>('compare');
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('all');

  if (!dataset || !session) return null;

  const isParent = session.role === 'parent';
  const isDirectChild = Boolean(childId) || isParent;

  const effectiveChildId =
    childId ??
    (selectedChildId && dataset.children.some((c) => c.id === selectedChildId)
      ? selectedChildId
      : dataset.children[0]?.id ?? '');

  const child = dataset.children.find((c) => c.id === effectiveChildId) ?? null;

  if (dataset.children.length === 0) {
    return (
      <EmptyState
        icon={<FileText className="h-6 w-6" />}
        title="لا توجد ملفات أطفال لإصدار التقارير"
        description="لا تتوفر حالياً أي ملفات أطفال ضمن نطاق صلاحياتك."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="no-print">
        {childId && child && (
          <Link
            to={isParent ? '/parent' : `/children/${child.id}`}
            className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-sage-600 hover:text-emerald-deep"
          >
            <ArrowRight className="h-4 w-4" />
            العودة
          </Link>
        )}

        <PageHeader
          title={
            isParent
              ? 'بطاقة وتقرير طفلي (PDF)'
              : 'التقارير الفردية وتقارير الأقسام (PDF)'
          }
          subtitle="معاينة احترافية بصيغة A4 RTL جاهزة للطباعة والتصدير PDF"
          actions={
            <Button variant="gold" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              طباعة / تحميل PDF
            </Button>
          }
        />

        <Card className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            {!isDirectChild && (
              <div className="inline-flex self-start rounded-xl border border-sage-200 bg-ivory p-0.5">
                <button
                  type="button"
                  onClick={() => setReportType('individual')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                    reportType === 'individual'
                      ? 'bg-emerald-brand text-white'
                      : 'text-slate-600'
                  }`}
                >
                  <User className="h-3.5 w-3.5" />
                  تقرير فردي للطفل
                </button>
                <button
                  type="button"
                  onClick={() => setReportType('class')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                    reportType === 'class'
                      ? 'bg-emerald-brand text-white'
                      : 'text-slate-600'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  تقرير القسم / المؤسسة
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-end gap-3">
              {reportType === 'individual' || isDirectChild ? (
                <>
                  {!childId && dataset.children.length > 1 && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-sage-600">
                        الطفل
                      </label>
                      <select
                        value={effectiveChildId}
                        onChange={(e) => setSelectedChildId(e.target.value)}
                        className="h-10 cursor-pointer rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
                      >
                        {dataset.children.map((ch) => {
                          const cls = dataset.classrooms.find(
                            (c) => c.id === ch.classroomId
                          );
                          return (
                            <option key={ch.id} value={ch.id}>
                              {ch.fullName} — {cls?.level}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-sage-600">
                      نطاق التقرير
                    </label>
                    <select
                      value={mode}
                      onChange={(e) =>
                        setMode(e.target.value as IndividualReportMode)
                      }
                      className="h-10 cursor-pointer rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
                    >
                      <option value="compare">مقارنة الفترات (شامل)</option>
                      <option value="period_1">تقرير الفترة الأولى</option>
                      <option value="period_2">تقرير الفترة الأحدث</option>
                    </select>
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-sage-600">
                    نطاق التقرير الجماعي
                  </label>
                  <select
                    value={selectedClassroomId}
                    onChange={(e) => setSelectedClassroomId(e.target.value)}
                    className="h-10 cursor-pointer rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
                  >
                    {session.role === 'admin' && (
                      <option value="all">إحصائيات المؤسسة كاملة</option>
                    )}
                    {dataset.classrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameAr} — {c.level} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      {reportType === 'individual' || isDirectChild ? (
        child ? (
          <PrintableIndividualReport
            dataset={dataset}
            assessmentMap={assessmentMap}
            child={child}
            mode={mode}
          />
        ) : (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="غير مصرح بعرض هذا التقرير"
            description="اختر طفلاً من نطاق صلاحياتك."
          />
        )
      ) : (
        <PrintableClassReport
          dataset={dataset}
          assessmentMap={assessmentMap}
          classroomId={
            selectedClassroomId === 'all' && session.role !== 'admin'
              ? dataset.classrooms[0]?.id ?? 'all'
              : selectedClassroomId
          }
          periodId={activePeriodId}
        />
      )}
    </div>
  );
}
