import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, MessageSquare, Trash2 } from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import { useAuth } from '../../application/AuthContext';
import type { InstitutionSettingsDto, LessonPlanDto } from '../../domain/officialTypes';
import { downloadLessonPlanPdfDirect } from '../reports/officialPdfBuilder';
import { Button, Card, CardHeader } from '../../components/ui/Primitives';

export function AdminLessonPlansPanel({
  institution,
}: {
  institution: InstitutionSettingsDto;
}) {
  const { notify } = useAuth();
  const [plans, setPlans] = useState<LessonPlanDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedbackDraft, setFeedbackDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownloadPdf = async (plan: LessonPlanDto) => {
    try {
      setDownloadingId(plan.id);
      await downloadLessonPlanPdfDirect(institution, plan);
      notify('تم تنزيل الجذاذة التربوية بصيغة PDF A4 بنجاح.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تنزيل ملف PDF.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ lessonPlans: LessonPlanDto[] }>('/api/admin/lesson-plans');
      setPlans(res.lessonPlans || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل الجذاذات.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReview = async (plan: LessonPlanDto, status: 'reviewed' | 'approved') => {
    try {
      setBusyId(plan.id);
      await apiRequest(`/api/admin/lesson-plans/${plan.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          adminFeedback: feedbackDraft[plan.id] ?? plan.adminFeedback ?? '',
        }),
      });
      notify(
        status === 'approved'
          ? `تمت المصادقة على جذاذة «${plan.activityTitle}» بنجاح.`
          : `تم تسجيل مراجعة وملاحظة الإدارة على جذاذة «${plan.activityTitle}».`
      );
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحديث الجذاذة.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (plan: LessonPlanDto) => {
    if (!window.confirm(`هل تريد حذف الجذاذة «${plan.activityTitle}»؟`)) return;
    try {
      setBusyId(plan.id);
      await apiRequest(`/api/admin/lesson-plans/${plan.id}`, { method: 'DELETE' });
      notify('تم حذف الجذاذة.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر الحذف.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader
        title={`الجذاذات التربوية المرسلة من المربيات والأساتذة (${plans.length})`}
        subtitle="الاطلاع على الجذاذات المعدّة وفق الإطار المنهاجي المغربي، طباعتها PDF، إضافة توجيه، والمصادقة عليها"
      />
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">جاري تحميل الجذاذات...</div>
      ) : plans.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          لا توجد جذاذات مرسلة من المربيات بعد. ستتلقى إشعاراً فورياً في جرس التنبيهات بمجرد إرسال أول جذاذة.
        </div>
      ) : (
        <div className="divide-y divide-sage-100">
          {plans.map((p) => (
            <div key={p.id} className="space-y-3 p-5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="h-4 w-4 text-[#7A1C32]" />
                    <strong className="text-sm text-[#5C1224]">{p.activityTitle}</strong>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                        p.status === 'approved'
                          ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#047857]'
                          : p.status === 'reviewed'
                            ? 'border-[#5B21B6]/30 bg-[#F3E8FF] text-[#5B21B6]'
                            : 'border-[#E8C97E] bg-[#FBF4E4] text-[#8F641B]'
                      }`}
                    >
                      {p.status === 'approved'
                        ? 'مصادق عليها ✓'
                        : p.status === 'reviewed'
                          ? 'تمت مراجعتها'
                          : 'جديدة — تنتظر المراجعة'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    <strong>{p.teacherName}</strong> • {p.levelCode}{' '}
                    {p.classCode ? `(${p.classCode})` : ''} • {p.specialty} • {p.learningDomain}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {p.projectTheme} • {p.durationMinutes} دقيقة{' '}
                    {p.weekLabel ? `• ${p.weekLabel}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={downloadingId === p.id}
                    onClick={() => void handleDownloadPdf(p)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{downloadingId === p.id ? 'جارٍ التنزيل...' : 'تنزيل الجذاذة PDF'}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busyId === p.id}
                    onClick={() => void handleReview(p, 'approved')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>مصادقة</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                    disabled={busyId === p.id}
                    onClick={() => void handleDelete(p)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 rounded-xl border border-sage-100 bg-sage-50/40 p-3 md:grid-cols-3">
                <div>
                  <strong className="text-[#5C1224]">1. ملاحظة واستكشاف:</strong>
                  <p className="mt-1 whitespace-pre-line text-[11px] text-slate-700">
                    {p.phaseObservation || '—'}
                  </p>
                </div>
                <div>
                  <strong className="text-[#5B21B6]">2. ممارسة وبناء:</strong>
                  <p className="mt-1 whitespace-pre-line text-[11px] text-slate-700">
                    {p.phasePractice || '—'}
                  </p>
                </div>
                <div>
                  <strong className="text-[#047857]">3. تطبيق وتوظيف:</strong>
                  <p className="mt-1 whitespace-pre-line text-[11px] text-slate-700">
                    {p.phaseApplication || '—'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={feedbackDraft[p.id] ?? p.adminFeedback ?? ''}
                  onChange={(e) =>
                    setFeedbackDraft((prev) => ({ ...prev, [p.id]: e.target.value }))
                  }
                  placeholder="أضف ملاحظة أو توجيهاً تربوياً للمربية (اختياري)..."
                  className="h-9 flex-1 rounded-xl border border-sage-200 bg-white px-3 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === p.id}
                  onClick={() => void handleReview(p, 'reviewed')}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>حفظ الملاحظة</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
