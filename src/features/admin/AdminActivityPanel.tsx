import { useCallback, useEffect, useState } from 'react';
import { Activity, Eye, MessageSquareHeart, Shield } from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import type { AdminActivityResponse, ParentReaction } from '../../domain/officialTypes';
import { Card, CardHeader } from '../../components/ui/Primitives';

const REACTION_META: Record<ParentReaction, { emoji: string; label: string }> = {
  happy: { emoji: '😊', label: 'سعيد وراضٍ' },
  grateful: { emoji: '❤️', label: 'أشكركم على مجهوداتكم' },
  neutral: { emoji: '😐', label: 'محايد' },
  concerned: { emoji: '😟', label: 'قلق بشأن النتائج' },
};

export function AdminActivityPanel() {
  const [activity, setActivity] = useState<AdminActivityResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<AdminActivityResponse>('/api/admin/activity');
      setActivity(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !activity) {
    return (
      <div className="py-12 text-center text-xs text-slate-500">
        جاري تحميل سجل النشاط وتفاعلات أولياء الأمور...
      </div>
    );
  }
  if (!activity) return null;

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-2xl border border-sage-200 bg-sage-50 p-4 text-xs text-sage-700">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
        <div>
          <strong className="text-emerald-deep">سياسة الخصوصية والسرية:</strong>{' '}
          سجل النشاط هذا داخلي وحصري لإدارة المؤسسة المخولة فقط بغرض تسيير المنصة
          ومتابعة استكمال الاستمارات واطلاع الأسر، ولا تظهر أي مؤشرات تتبع أو قراءة
          لأولياء الأمور أو المربيات والأساتذة.
        </div>
      </div>

      {/* 1. نشاط أولياء الأمور */}
      <Card>
        <CardHeader
          title="نشاط أولياء الأمور والاطلاع على الاستمارات"
          subtitle="آخر دخول، حالة فتح استمارة الطفل والفترة الحالية، عدد مرات الاطلاع، وانطباع ولي الأمر"
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-right text-xs">
            <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
              <tr>
                <th className="px-4 py-3 font-semibold">ولي الأمر والطفل</th>
                <th className="px-4 py-3 font-semibold">آخر تسجيل دخول</th>
                <th className="px-4 py-3 font-semibold">الاطلاع على الاستمارة</th>
                <th className="px-4 py-3 font-semibold">عدد المرات / آخر اطلاع</th>
                <th className="px-4 py-3 font-semibold">آخر تفاعل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sage-100">
              {activity.parentActivities.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    لا توجد حسابات أولياء أمور بعد.
                  </td>
                </tr>
              ) : (
                activity.parentActivities.map((p) => (
                  <tr key={p.parentId} className="hover:bg-ivory/50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-emerald-deep">{p.fullName}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.children.map((c) => `${c.fullName} (${c.classCode})`).join(' • ') || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600" dir="ltr">
                      {p.lastLogin ? p.lastLogin.replace('T', ' ').slice(0, 16) : 'لم يدخل بعد'}
                    </td>
                    <td className="px-4 py-2.5">
                      {p.openedReport ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#86efac] bg-[#dcfce7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803d]">
                          <Eye className="h-3 w-3" />
                          تم الاطلاع {p.openedCurrentPeriod ? '(الفترة الحالية)' : ''}
                        </span>
                      ) : (
                        <span className="rounded-full border border-sage-200 bg-ivory px-2.5 py-0.5 text-[11px] text-slate-500">
                          لم يفتح الاستمارة بعد
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-slate-600">
                      <strong>{p.reportViewCount}</strong> مرة
                      {p.lastReportViewAt && (
                        <div className="font-mono text-[10px] text-slate-400" dir="ltr">
                          {p.lastReportViewAt.replace('T', ' ').slice(0, 16)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {p.latestFeedback ? (
                        <div>
                          <span className="font-bold text-emerald-deep">
                            {REACTION_META[p.latestFeedback.reaction]?.emoji}{' '}
                            {REACTION_META[p.latestFeedback.reaction]?.label}
                          </span>
                          {p.latestFeedback.comment && (
                            <div className="mt-0.5 text-[11px] text-slate-600">
                              «{p.latestFeedback.comment}»
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 2. نشاط المربيات والأساتذة */}
      <Card>
        <CardHeader
          title="نشاط المربيات والأساتذة داخل التطبيق"
          subtitle="آخر دخول، عدد التقييمات المحفوظة، وآخر الاستمارات التي تم الاشتغال عليها"
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-right text-xs">
            <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
              <tr>
                <th className="px-4 py-3 font-semibold">الأستاذ(ة) والتخصص</th>
                <th className="px-4 py-3 font-semibold">آخر دخول</th>
                <th className="px-4 py-3 font-semibold">التقييمات المحفوظة</th>
                <th className="px-4 py-3 font-semibold">آخر الأنشطة على الاستمارات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sage-100">
              {activity.teacherActivities.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                    لا توجد حسابات أساتذة بعد.
                  </td>
                </tr>
              ) : (
                activity.teacherActivities.map((t) => (
                  <tr key={t.teacherId} className="hover:bg-ivory/50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-emerald-deep">{t.fullName}</div>
                      <div className="text-[11px] text-sage-600">
                        {t.specialties.join(' / ')}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600" dir="ltr">
                      {t.lastLogin ? t.lastLogin.replace('T', ' ').slice(0, 16) : 'لم يدخل بعد'}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-emerald-deep tabular-nums">
                      {t.savedAssessmentsCount}
                    </td>
                    <td className="px-4 py-2.5">
                      {t.recentWork.length === 0 ? (
                        <span className="text-slate-400">لا يوجد نشاط مسجل بعد</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {t.recentWork.slice(0, 4).map((w, i) => (
                            <span
                              key={i}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] ${
                                w.eventType === 'assessment_saved'
                                  ? 'border-[#86efac] bg-[#dcfce7] text-[#15803d]'
                                  : 'border-sage-200 bg-sage-50 text-sage-700'
                              }`}
                            >
                              <Activity className="h-3 w-3" />
                              {w.eventType === 'assessment_saved' ? 'حفظ' : 'بدأ'}: {w.childName} ({w.specialty})
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 3. تفاعلات وتعليقات أولياء الأمور */}
      {activity.feedbackList.length > 0 && (
        <Card>
          <CardHeader
            title="انطباعات وتعليقات أولياء الأمور"
            subtitle="التفاعلات الاختيارية المرسلة من فضاء ولي الأمر"
          />
          <div className="divide-y divide-sage-100">
            {activity.feedbackList.map((f) => (
              <div
                key={f.id}
                className="flex flex-wrap items-start justify-between gap-2 px-5 py-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <MessageSquareHeart className="h-4 w-4 text-emerald-brand" />
                    <strong className="text-emerald-deep">{f.parentName}</strong>
                    <span className="text-slate-500">
                      — {f.childName} ({f.classCode}) • {f.periodNameFr}
                    </span>
                  </div>
                  {f.comment && (
                    <p className="mt-1 pr-6 text-slate-700">«{f.comment}»</p>
                  )}
                </div>
                <span className="rounded-full border border-sage-200 bg-sage-50 px-3 py-1 font-bold text-emerald-deep">
                  {REACTION_META[f.reaction]?.emoji} {REACTION_META[f.reaction]?.label}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
