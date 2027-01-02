import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  MessageSquareHeart,
  Search,
  Shield,
} from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import type { AdminActivityResponse, ParentReaction } from '../../domain/officialTypes';
import { Card, CardHeader } from '../../components/ui/Primitives';

const REACTION_META: Record<ParentReaction, { emoji: string; label: string }> = {
  happy: { emoji: '😊', label: 'سعيد وراضٍ' },
  grateful: { emoji: '❤️', label: 'أشكركم على مجهوداتكم' },
  neutral: { emoji: '😐', label: 'محايد' },
  concerned: { emoji: '😟', label: 'قلق بشأن النتائج' },
};

type LoginAccessFilter = 'all' | 'logged_in' | 'never_logged_in' | 'failed_attempt';

export function AdminActivityPanel() {
  const [activity, setActivity] = useState<AdminActivityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [parentFilter, setParentFilter] = useState<LoginAccessFilter>('all');
  const [teacherFilter, setTeacherFilter] = useState<LoginAccessFilter>('all');
  const [parentSearch, setParentSearch] = useState('');

  const parentCounts = useMemo(() => {
    const list = activity?.parentActivities ?? [];
    let loggedIn = 0;
    let failed = 0;
    let never = 0;
    for (const p of list) {
      if (p.lastLogin) loggedIn++;
      if ((p.failedLoginCount ?? 0) > 0) failed++;
      if (!p.lastLogin && (p.failedLoginCount ?? 0) === 0) never++;
    }
    return { all: list.length, loggedIn, failed, never };
  }, [activity?.parentActivities]);

  const filteredParents = useMemo(() => {
    const q = parentSearch.trim().toLowerCase();
    return (activity?.parentActivities ?? []).filter((p) => {
      if (parentFilter === 'logged_in' && !p.lastLogin) return false;
      if (
        parentFilter === 'never_logged_in' &&
        (Boolean(p.lastLogin) || (p.failedLoginCount ?? 0) > 0)
      ) {
        return false;
      }
      if (parentFilter === 'failed_attempt' && (p.failedLoginCount ?? 0) === 0) {
        return false;
      }
      if (q) {
        const hay = `${p.fullName} ${p.username} ${p.children.map((c) => `${c.fullName} ${c.classCode}`).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activity?.parentActivities, parentFilter, parentSearch]);

  const teacherCounts = useMemo(() => {
    const list = activity?.teacherActivities ?? [];
    let loggedIn = 0;
    let failed = 0;
    let never = 0;
    for (const t of list) {
      if (t.lastLogin) loggedIn++;
      if ((t.failedLoginCount ?? 0) > 0) failed++;
      if (!t.lastLogin && (t.failedLoginCount ?? 0) === 0) never++;
    }
    return { all: list.length, loggedIn, failed, never };
  }, [activity?.teacherActivities]);

  const filteredTeachers = useMemo(() => {
    return (activity?.teacherActivities ?? []).filter((t) => {
      if (teacherFilter === 'logged_in' && !t.lastLogin) return false;
      if (
        teacherFilter === 'never_logged_in' &&
        (Boolean(t.lastLogin) || (t.failedLoginCount ?? 0) > 0)
      ) {
        return false;
      }
      if (teacherFilter === 'failed_attempt' && (t.failedLoginCount ?? 0) === 0) {
        return false;
      }
      return true;
    });
  }, [activity?.teacherActivities, teacherFilter]);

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

      {/* 1. نشاط أولياء الأمور مع الفرز الذكي (دخلوا / لم يدخلوا / حاولوا ولم ينجحوا) */}
      <Card>
        <CardHeader
          title="نشاط أولياء الأمور وحالة الدخول"
          subtitle="فرز فوري لمعرفة من دخل بنجاح، ومن لم يدخل بعد، ومن حاول الدخول ولم ينجح لمساعدته"
        />
        <div className="space-y-3 border-b border-sage-100 bg-sage-50/50 px-4 py-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setParentFilter('all')}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-right text-xs font-extrabold transition ${
                parentFilter === 'all'
                  ? 'border-[#5C1224] bg-[#5C1224] text-white'
                  : 'border-sage-200 bg-white text-[#14161D] hover:bg-sage-50'
              }`}
            >
              <div>الكل</div>
              <div className="text-base tabular-nums">{parentCounts.all}</div>
            </button>
            <button
              type="button"
              onClick={() => setParentFilter('logged_in')}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-right text-xs font-extrabold transition ${
                parentFilter === 'logged_in'
                  ? 'border-[#047857] bg-[#047857] text-white'
                  : 'border-[#6EE7B7] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
              }`}
            >
              <div className="flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>دخلوا بنجاح</span>
              </div>
              <div className="text-base tabular-nums">{parentCounts.loggedIn}</div>
            </button>
            <button
              type="button"
              onClick={() => setParentFilter('never_logged_in')}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-right text-xs font-extrabold transition ${
                parentFilter === 'never_logged_in'
                  ? 'border-[#8F641B] bg-[#8F641B] text-white'
                  : 'border-[#E8C97E] bg-[#FBF4E4] text-[#8F641B] hover:bg-[#F5E6C3]'
              }`}
            >
              <div className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                <span>لم يدخلوا بعد</span>
              </div>
              <div className="text-base tabular-nums">{parentCounts.never}</div>
            </button>
            <button
              type="button"
              onClick={() => setParentFilter('failed_attempt')}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-right text-xs font-extrabold transition ${
                parentFilter === 'failed_attempt'
                  ? 'border-[#BE123C] bg-[#BE123C] text-white'
                  : 'border-[#FDA4AF] bg-[#FFF1F2] text-[#BE123C] hover:bg-[#FFE4E6]'
              }`}
            >
              <div className="flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>حاولوا الدخول ولم ينجحوا</span>
              </div>
              <div className="text-base tabular-nums">{parentCounts.failed}</div>
            </button>
          </div>
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={parentSearch}
              onChange={(e) => setParentSearch(e.target.value)}
              placeholder="ابحث باسم الطفل أو ولي الأمر أو القسم..."
              className="h-9 w-full rounded-xl border border-sage-200 bg-white pr-9 pl-3 text-xs focus:border-emerald-brand focus:outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-right text-xs">
            <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
              <tr>
                <th className="px-4 py-3 font-semibold">ولي الأمر والطفل</th>
                <th className="px-4 py-3 font-semibold">حالة الدخول / المحاولات</th>
                <th className="px-4 py-3 font-semibold">الاطلاع على الاستمارة</th>
                <th className="px-4 py-3 font-semibold">عدد المرات / آخر اطلاع</th>
                <th className="px-4 py-3 font-semibold">آخر تفاعل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sage-100">
              {filteredParents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    لا توجد حسابات مطابقة لهذا الفرز حالياً.
                  </td>
                </tr>
              ) : (
                filteredParents.map((p) => (
                  <tr key={p.parentId} className="hover:bg-ivory/50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-emerald-deep">{p.fullName}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.children.map((c) => `${c.fullName} (${c.classCode})`).join(' • ') || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-[11px]">
                      {p.lastLogin ? (
                        <div className="font-mono font-bold text-[#047857]" dir="ltr">
                          ✓ {p.lastLogin.replace('T', ' ').slice(0, 16)}
                        </div>
                      ) : (
                        <span className="text-slate-500">لم يدخل بعد</span>
                      )}
                      {(p.failedLoginCount ?? 0) > 0 && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#FDA4AF] bg-[#FFF1F2] px-2 py-0.5 text-[10px] font-bold text-[#BE123C]">
                          <AlertTriangle className="h-3 w-3" />
                          <span>
                            {p.failedLoginCount} محاولة فاشلة
                            {p.lastFailedLogin
                              ? ` (${p.lastFailedLogin.replace('T', ' ').slice(0, 16)})`
                              : ''}
                          </span>
                        </div>
                      )}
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

      {/* 2. نشاط المربيات والأساتذة مع نفس الفرز الذكي */}
      <Card>
        <CardHeader
          title="نشاط المربيات والأساتذة داخل التطبيق"
          subtitle="فرز حسب حالة الدخول، عدد التقييمات المحفوظة، وآخر الاستمارات التي تم الاشتغال عليها"
        />
        <div className="flex flex-wrap gap-2 border-b border-sage-100 bg-sage-50/50 px-4 py-3 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setTeacherFilter('all')}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 transition ${
              teacherFilter === 'all'
                ? 'border-[#5C1224] bg-[#5C1224] text-white'
                : 'border-sage-200 bg-white text-[#14161D]'
            }`}
          >
            الكل ({teacherCounts.all})
          </button>
          <button
            type="button"
            onClick={() => setTeacherFilter('logged_in')}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 transition ${
              teacherFilter === 'logged_in'
                ? 'border-[#047857] bg-[#047857] text-white'
                : 'border-[#6EE7B7] bg-[#ECFDF5] text-[#047857]'
            }`}
          >
            دخلوا بنجاح ({teacherCounts.loggedIn})
          </button>
          <button
            type="button"
            onClick={() => setTeacherFilter('never_logged_in')}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 transition ${
              teacherFilter === 'never_logged_in'
                ? 'border-[#8F641B] bg-[#8F641B] text-white'
                : 'border-[#E8C97E] bg-[#FBF4E4] text-[#8F641B]'
            }`}
          >
            لم يدخلوا بعد ({teacherCounts.never})
          </button>
          <button
            type="button"
            onClick={() => setTeacherFilter('failed_attempt')}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 transition ${
              teacherFilter === 'failed_attempt'
                ? 'border-[#BE123C] bg-[#BE123C] text-white'
                : 'border-[#FDA4AF] bg-[#FFF1F2] text-[#BE123C]'
            }`}
          >
            حاولوا ولم ينجحوا ({teacherCounts.failed})
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-right text-xs">
            <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
              <tr>
                <th className="px-4 py-3 font-semibold">الأستاذ(ة) والتخصص</th>
                <th className="px-4 py-3 font-semibold">حالة الدخول / المحاولات</th>
                <th className="px-4 py-3 font-semibold">التقييمات المحفوظة</th>
                <th className="px-4 py-3 font-semibold">آخر الأنشطة على الاستمارات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sage-100">
              {filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                    لا توجد حسابات أساتذة مطابقة لهذا الفرز حالياً.
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((t) => (
                  <tr key={t.teacherId} className="hover:bg-ivory/50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-emerald-deep">{t.fullName}</div>
                      <div className="text-[11px] text-sage-600">
                        {t.specialties.join(' / ')}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-[11px]">
                      {t.lastLogin ? (
                        <div className="font-mono font-bold text-[#047857]" dir="ltr">
                          ✓ {t.lastLogin.replace('T', ' ').slice(0, 16)}
                        </div>
                      ) : (
                        <span className="text-slate-500">لم يدخل بعد</span>
                      )}
                      {(t.failedLoginCount ?? 0) > 0 && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#FDA4AF] bg-[#FFF1F2] px-2 py-0.5 text-[10px] font-bold text-[#BE123C]">
                          <AlertTriangle className="h-3 w-3" />
                          <span>{t.failedLoginCount} محاولة فاشلة</span>
                        </div>
                      )}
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
