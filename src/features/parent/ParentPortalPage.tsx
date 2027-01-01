import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, FileText, MessageSquare, Send, Users } from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import { computeMetricsForScope } from '../../domain/calculations/progress';
import { EDUCATION_LEVEL_MAP } from '../../domain/constants/catalog';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
} from '../../components/ui/Primitives';

/**
 * واجهة ولي الأمر البسيطة والواضحة:
 * بطاقة الطفل + نتائجه + ملاحظات المربية والإدارة + التوجيهات + تعليق ولي الأمر + تحميل التقرير PDF.
 */
export function ParentPortalPage() {
  const { dataset, assessmentMap, activePeriodId, addParentComment } =
    useSanabel();
  const [commentByChild, setCommentByChild] = useState<Record<string, string>>(
    {}
  );
  const [sendingId, setSendingId] = useState<string | null>(null);

  if (!dataset) return null;

  const handleSubmitComment = async (childId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (commentByChild[childId] ?? '').trim();
    if (!text) return;
    setSendingId(childId);
    try {
      await addParentComment({
        childId,
        periodId: activePeriodId,
        text,
      });
      setCommentByChild((prev) => ({ ...prev, [childId]: '' }));
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="بطاقة تقييم طفلي"
        subtitle="اطّلع على مكتسبات طفلك وتطوره وتقاريره PDF، وأضف تعليقك التربوي"
      />

      {dataset.children.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="لا يوجد ملف طفل مرتبط بهذا الحساب"
          description="يرجى مراجعة إدارة المؤسسة لربط الحساب بملف الطفل."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {dataset.children.map((child) => {
            const cls = dataset.classrooms.find((c) => c.id === child.classroomId);
            const teacher = dataset.teachers.find((t) => t.id === cls?.teacherId);
            const levelMeta = cls ? EDUCATION_LEVEL_MAP[cls.level] : null;
            const p1 = computeMetricsForScope(
              [child],
              dataset.classrooms,
              dataset.evaluationItems,
              assessmentMap,
              dataset.periods[0]?.id ?? 'period_1'
            );
            const p2 = computeMetricsForScope(
              [child],
              dataset.classrooms,
              dataset.evaluationItems,
              assessmentMap,
              dataset.periods[dataset.periods.length - 1]?.id ?? 'period_2'
            );
            const obs =
              dataset.observations.find(
                (o) => o.childId === child.id && o.periodId === activePeriodId
              ) ??
              dataset.observations.find((o) => o.childId === child.id);

            const comments = dataset.parentComments.filter(
              (c) => c.childId === child.id
            );

            return (
              <Card key={child.id} className="space-y-5 p-6">
                <div className="flex items-start gap-4">
                  {child.photoUrl ? (
                    <img
                      src={child.photoUrl}
                      alt={child.fullName}
                      className="h-16 w-16 rounded-2xl object-cover ring-2 ring-gold-brand/40"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-brand text-xl font-bold text-gold-light">
                      {child.fullName
                        .split(' ')
                        .slice(0, 2)
                        .map((w) => w[0])
                        .join('')}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold text-emerald-deep">
                      {child.fullName}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {cls?.nameAr} — <span dir="ltr">{levelMeta?.nameFr}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-sage-600">
                      المربية: <strong>{teacher?.fullName ?? 'غير معيّنة'}</strong>
                    </p>
                  </div>
                </div>

                {/* ملخص بسيط لتطور الطفل */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-gold-light bg-gold-soft/60 p-3 text-center">
                    <div className="text-xs font-medium text-gold-dark">
                      {dataset.periods[0]?.nameAr ?? 'التقييم الأول'}
                    </div>
                    <div className="tabular-nums mt-1 text-2xl font-bold text-emerald-deep">
                      {p1.acquisitionRate}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-muted bg-emerald-soft/70 p-3 text-center">
                    <div className="text-xs font-medium text-emerald-brand">
                      {dataset.periods[dataset.periods.length - 1]?.nameAr ??
                        'التقييم الأحدث'}
                    </div>
                    <div className="tabular-nums mt-1 text-2xl font-bold text-emerald-deep">
                      {p2.acquisitionRate}%
                    </div>
                  </div>
                </div>

                {obs &&
                  (obs.teacherNote || obs.adminNote || obs.parentGuidance) && (
                    <div className="space-y-2 rounded-xl border border-sage-200 bg-ivory/70 p-4 text-xs leading-relaxed">
                      {obs.teacherNote && (
                        <div>
                          <strong className="text-emerald-deep">
                            ملاحظة المربية:{' '}
                          </strong>
                          <span className="text-slate-700">
                            {obs.teacherNote}
                          </span>
                        </div>
                      )}
                      {obs.adminNote && (
                        <div>
                          <strong className="text-emerald-brand">
                            ملاحظة الإدارة:{' '}
                          </strong>
                          <span className="text-slate-700">{obs.adminNote}</span>
                        </div>
                      )}
                      {obs.parentGuidance && (
                        <div>
                          <strong className="text-gold-dark">
                            النصائح والتوجيهات للأسرة:{' '}
                          </strong>
                          <span className="text-slate-700">
                            {obs.parentGuidance}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                {/* تعليقات ولي الأمر المرتبطة بالطفل والتقييم */}
                <div className="space-y-2.5 rounded-xl border border-sage-200 bg-white p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-deep">
                    <MessageSquare className="h-4 w-4 text-emerald-brand" />
                    تعليق ولي الأمر على التقييم
                  </div>
                  {comments.length > 0 && (
                    <div className="space-y-2">
                      {comments.map((cm) => (
                        <div
                          key={cm.id}
                          className="rounded-lg bg-ivory px-3 py-2 text-xs"
                        >
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span className="font-semibold text-sage-600">
                              {cm.authorName}
                            </span>
                            <span>
                              {new Date(cm.createdAt).toLocaleDateString('ar-MA')}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-700">{cm.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  <form
                    onSubmit={(e) => handleSubmitComment(child.id, e)}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={commentByChild[child.id] ?? ''}
                      onChange={(e) =>
                        setCommentByChild((prev) => ({
                          ...prev,
                          [child.id]: e.target.value,
                        }))
                      }
                      placeholder="أضف تعليقاً أو ملاحظة حول تقييم طفلك..."
                      className="h-9 flex-1 rounded-xl border border-sage-200 px-3 text-xs focus:border-emerald-brand focus:outline-none"
                    />
                    <Button
                      size="sm"
                      type="submit"
                      disabled={sendingId === child.id}
                    >
                      <Send className="h-3.5 w-3.5" />
                      إرسال
                    </Button>
                  </form>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link to={`/children/${child.id}`} className="flex-1">
                    <Button variant="primary" className="w-full">
                      <Eye className="h-4 w-4" />
                      فتح بطاقة التقييم المفصلة
                    </Button>
                  </Link>
                  <Link to={`/reports/${child.id}`}>
                    <Button variant="gold">
                      <FileText className="h-4 w-4" />
                      طباعة / تحميل PDF
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
