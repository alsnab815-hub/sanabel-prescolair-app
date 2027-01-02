import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  PlusCircle,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import { useAuth } from '../../application/AuthContext';
import type {
  AbsenceSessionPeriod,
  ChildAbsenceRecordDto,
  ChildAbsenceSummaryDto,
} from '../../domain/officialTypes';
import { Button, Card, CardHeader } from '../../components/ui/Primitives';

interface AdminChildSummary extends ChildAbsenceSummaryDto {
  childId: string;
  childName: string;
  arabicName: string | null;
  classId: string;
  classCode: string;
  levelCode: string;
}

interface AdminAbsencesResponse {
  stats: {
    totalRecords: number;
    totalDays: number;
    childrenAffected: number;
    excelImportedCount: number;
    appRecordedCount: number;
  };
  childrenSummaries: AdminChildSummary[];
  records: ChildAbsenceRecordDto[];
}

export function AdminAbsencesPanel({
  classes,
  teachers,
  childrenList,
}: {
  classes: Array<{ id: string; code: string; levelCode?: string }>;
  teachers: Array<{ id: string; fullName: string }>;
  childrenList: Array<{ id: string; fullName: string; classCode?: string }>;
}) {
  const { notify } = useAuth();
  const [classId, setClassId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'by_child' | 'log'>('by_child');
  const [expandedChildId, setExpandedChildId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminAbsencesResponse | null>(null);

  // إضافة غياب جديد من طرف الإدارة
  const [newChildId, setNewChildId] = useState('');
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPeriod, setNewPeriod] = useState<AbsenceSessionPeriod>('morning');
  const [newReason, setNewReason] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      if (classId) q.set('classId', classId);
      if (teacherId) q.set('teacherId', teacherId);
      if (fromDate) q.set('from', fromDate);
      if (toDate) q.set('to', toDate);
      if (search.trim()) q.set('search', search.trim());
      const res = await apiRequest<AdminAbsencesResponse>(`/api/admin/absences?${q.toString()}`);
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل تقرير الغيابات.', 'error');
    } finally {
      setLoading(false);
    }
  }, [classId, teacherId, fromDate, toDate, search, notify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 200);
    return () => clearTimeout(t);
  }, [load]);

  const handleAdd = async () => {
    if (!newChildId || !newDate) {
      notify('يرجى تحديد الطفل والتاريخ.', 'error');
      return;
    }
    try {
      setAdding(true);
      await apiRequest('/api/admin/absences', {
        method: 'POST',
        body: JSON.stringify({
          childId: newChildId,
          absenceDate: newDate,
          sessionPeriod: newPeriod,
          reason: newReason,
        }),
      });
      notify('تم تسجيل الغياب بنجاح.', 'success');
      setNewReason('');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تسجيل الغياب.', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (rec: ChildAbsenceRecordDto) => {
    if (!window.confirm(`حذف سجل غياب ${rec.childName || ''} بتاريخ ${rec.absenceDate}؟`)) {
      return;
    }
    try {
      await apiRequest(`/api/admin/absences/${rec.id}`, { method: 'DELETE' });
      notify('تم حذف سجل الغياب.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حذف السجل.', 'error');
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* إحصائيات مركزية */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#e7d8c5] bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">مجموع أيام الغياب</div>
          <div className="mt-1 text-2xl font-black text-[#7b1e3a]">
            {data?.stats.totalDays ?? 0} <span className="text-xs font-bold">يوم</span>
          </div>
        </div>
        <div className="rounded-2xl border border-[#e7d8c5] bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">الأطفال المسجل لهم غياب</div>
          <div className="mt-1 text-2xl font-black text-[#4b1024]">
            {data?.stats.childrenAffected ?? 0} <span className="text-xs font-bold">طفل</span>
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-800">مستورد من Excel</div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {data?.stats.excelImportedCount ?? 0} <span className="text-xs font-bold">حصة</span>
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-amber-800">مسجل داخل التطبيق</div>
          <div className="mt-1 text-2xl font-black text-amber-700">
            {data?.stats.appRecordedCount ?? 0} <span className="text-xs font-bold">حصة</span>
          </div>
        </div>
      </div>

      {/* التصفية والبحث */}
      <Card>
        <CardHeader
          title="تقرير الغيابات المركزي"
          subtitle="تجميع موحّد للغيابات المستوردة من Excel والغيابات المسجلة من طرف المربيات، مع الترابط التلقائي باستمارات التقييم."
          action={
            <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode('by_child')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'by_child'
                    ? 'bg-[#7b1e3a] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                حسب الطفل ({data?.childrenSummaries.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('log')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'log'
                    ? 'bg-[#7b1e3a] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                السجل التفصيلي ({data?.records.length ?? 0})
              </button>
            </div>
          }
        />

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم الطفل (عربي/فرنسي)..."
              className="w-full rounded-xl border border-[#d9c7b1] bg-white py-2 pr-9 pl-3 text-xs"
            />
          </div>
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-700"
          >
            <option value="">جميع الأقسام</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
          <select
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-700"
          >
            <option value="">جميع المربيات والأساتذة</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="من تاريخ"
            className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-700"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="إلى تاريخ"
            className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-700"
          />
        </div>

        {/* إضافة سريعة من طرف الإدارة */}
        <div className="mt-4 grid grid-cols-1 gap-2 rounded-2xl border border-[#e8d9c6] bg-[#fffcf8] p-3 md:grid-cols-5">
          <select
            value={newChildId}
            onChange={(e) => setNewChildId(e.target.value)}
            className="rounded-xl border border-[#d9c7b1] bg-white px-2.5 py-2 text-xs font-bold text-slate-800 md:col-span-2"
          >
            <option value="">+ تسجيل غياب لطفل...</option>
            {childrenList.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.fullName} {ch.classCode ? `(${ch.classCode})` : ''}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="rounded-xl border border-[#d9c7b1] bg-white px-2.5 py-2 text-xs font-bold"
          />
          <select
            value={newPeriod}
            onChange={(e) => setNewPeriod(e.target.value as AbsenceSessionPeriod)}
            className="rounded-xl border border-[#d9c7b1] bg-white px-2.5 py-2 text-xs font-bold"
          >
            <option value="morning">صباحاً</option>
            <option value="afternoon">مساءً</option>
            <option value="full_day">يوم كامل</option>
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder="السبب (اختياري)"
              className="min-w-0 flex-1 rounded-xl border border-[#d9c7b1] bg-white px-2.5 py-2 text-xs"
            />
            <Button onClick={handleAdd} disabled={adding || !newChildId}>
              <PlusCircle className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* النتائج */}
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">جارٍ تحميل البيانات...</div>
        ) : viewMode === 'by_child' ? (
          <div className="mt-4 space-y-2">
            {(data?.childrenSummaries || []).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                لا توجد سجلات غياب مطابقة لمعايير التصفية.
              </div>
            ) : (
              data?.childrenSummaries.map((cs) => {
                const isOpen = expandedChildId === cs.childId;
                return (
                  <div
                    key={cs.childId}
                    className="rounded-2xl border border-slate-200 bg-white transition hover:border-[#d9c7b1]"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedChildId(isOpen ? null : cs.childId)}
                      className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-right"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7b1e3a]/10 text-[#7b1e3a]">
                          <Users className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-xs font-black text-[#4b1024]">{cs.childName}</div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500">
                            {cs.arabicName && <span>{cs.arabicName}</span>}
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700">
                              {cs.classCode}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-xl bg-[#7b1e3a]/10 px-3 py-1 text-xs font-black text-[#7b1e3a]">
                          {cs.totalDays} يوم
                        </span>
                        <span className="rounded-xl bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                          {cs.weeksCount} أسابيع
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          ({cs.totalSessions} حصة)
                        </span>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-slate-100 bg-[#fffcf8] px-4 py-3">
                        <div className="space-y-2">
                          {cs.weeklyBreakdown.map((w) => (
                            <div
                              key={w.weekKey}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ece0d1] bg-white px-3 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <CalendarDays className="h-3.5 w-3.5 text-[#7b1e3a]" />
                                <span className="font-black text-[#4b1024]">الأسبوع {w.weekKey}</span>
                                <span className="rounded bg-[#7b1e3a]/10 px-2 py-0.5 text-[11px] font-bold text-[#7b1e3a]">
                                  {w.days} يوم
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {w.dates.map((d) => (
                                  <span
                                    key={d.date}
                                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700"
                                  >
                                    {d.date} (
                                    {d.periods
                                      .map((p) =>
                                        p === 'morning'
                                          ? 'صباحاً'
                                          : p === 'afternoon'
                                            ? 'مساءً'
                                            : 'يوم كامل'
                                      )
                                      .join(' + ')}
                                    )
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-black text-[#4b1024]">
                  <th className="px-3 py-2">الطفل</th>
                  <th className="px-3 py-2">القسم</th>
                  <th className="px-3 py-2">التاريخ</th>
                  <th className="px-3 py-2">الأسبوع</th>
                  <th className="px-3 py-2">الفترة</th>
                  <th className="px-3 py-2">المصدر / السبب</th>
                  <th className="px-3 py-2 text-center">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.records || []).slice(0, 200).map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#fffaf4]">
                    <td className="px-3 py-2 font-bold text-slate-800">
                      <div>{rec.childName}</div>
                      {rec.arabicName && (
                        <div className="text-[10px] font-normal text-slate-500">{rec.arabicName}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 font-bold text-slate-600">{rec.classCode}</td>
                    <td className="px-3 py-2 font-bold text-[#4b1024]">{rec.absenceDate}</td>
                    <td className="px-3 py-2 text-slate-600">{rec.weekKey}</td>
                    <td className="px-3 py-2">
                      <span className="rounded-lg bg-[#7b1e3a]/10 px-2 py-0.5 text-[10px] font-bold text-[#7b1e3a]">
                        {rec.sessionPeriod === 'morning'
                          ? 'صباحاً'
                          : rec.sessionPeriod === 'afternoon'
                            ? 'مساءً'
                            : 'يوم كامل'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {rec.reason ? (
                        <span>{rec.reason}</span>
                      ) : rec.source === 'excel_import' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                          <FileSpreadsheet className="h-3 w-3" />
                          مستورد من Excel
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500">
                          {rec.recordedByName || 'تسجيل بالتطبيق'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => void handleDelete(rec)}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
