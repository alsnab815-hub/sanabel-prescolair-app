import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  Filter,
  Layers,
  PlusCircle,
  Search,
  Trash2,
  UserCheck,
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

const LEVEL_ORDER: Record<string, number> = { PS: 1, MS: 2, GS: 3 };
const LEVEL_LABELS: Record<string, { ar: string; fr: string; badge: string }> = {
  PS: {
    ar: 'القسم الصغير (Petite Section)',
    fr: 'PS',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  MS: {
    ar: 'القسم المتوسط (Moyenne Section)',
    fr: 'MS',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  GS: {
    ar: 'القسم الكبير (Grande Section)',
    fr: 'GS',
    badge: 'bg-[#FDF2F4] text-[#7A1C32] border-[#F5B8C6]',
  },
};

function formatPeriodAr(p: AbsenceSessionPeriod) {
  if (p === 'morning') return 'صباحاً';
  if (p === 'afternoon') return 'مساءً';
  return 'يوم كامل';
}

function formatDaysAr(d: number) {
  return Number.isInteger(d) ? `${d} يوم` : `${d.toFixed(1)} يوم`;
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
  const [levelFilter, setLevelFilter] = useState<string>('');
  const [classId, setClassId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'excel_import' | 'app'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');

  const [viewMode, setViewMode] = useState<'by_class' | 'by_child' | 'log'>('by_class');
  const [expandedClassCode, setExpandedClassCode] = useState<string | null>(null);
  const [expandedChildId, setExpandedChildId] = useState<string | null>(null);
  const [logPage, setLogPage] = useState(1);
  const LOG_PAGE_SIZE = 30;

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
      setLogPage(1);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل تقرير الغيابات.', 'error');
    } finally {
      setLoading(false);
    }
  }, [classId, teacherId, fromDate, toDate, search, notify]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 180);
    return () => clearTimeout(t);
  }, [load]);

  const filteredSummaries = useMemo(() => {
    const list = data?.childrenSummaries ?? [];
    return list.filter((cs) => {
      if (levelFilter && cs.levelCode !== levelFilter) return false;
      if (sourceFilter === 'excel_import' && !cs.records.some((r) => r.source === 'excel_import')) {
        return false;
      }
      if (sourceFilter === 'app' && !cs.records.some((r) => r.source !== 'excel_import')) {
        return false;
      }
      return true;
    });
  }, [data, levelFilter, sourceFilter]);

  const filteredRecords = useMemo(() => {
    const list = data?.records ?? [];
    return list.filter((r) => {
      if (levelFilter && r.levelCode !== levelFilter) return false;
      if (sourceFilter === 'excel_import' && r.source !== 'excel_import') return false;
      if (sourceFilter === 'app' && r.source === 'excel_import') return false;
      return true;
    });
  }, [data, levelFilter, sourceFilter]);

  // تجميع حسب المستوى والقسم
  const classGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        classId: string;
        classCode: string;
        levelCode: string;
        totalDays: number;
        totalSessions: number;
        excelSessions: number;
        appSessions: number;
        children: AdminChildSummary[];
      }
    >();

    for (const cs of filteredSummaries) {
      const key = cs.classCode || cs.classId;
      if (!map.has(key)) {
        map.set(key, {
          classId: cs.classId,
          classCode: cs.classCode,
          levelCode: cs.levelCode,
          totalDays: 0,
          totalSessions: 0,
          excelSessions: 0,
          appSessions: 0,
          children: [],
        });
      }
      const g = map.get(key)!;
      g.children.push(cs);
      g.totalDays = Math.round((g.totalDays + cs.totalDays) * 10) / 10;
      g.totalSessions += cs.totalSessions;
      g.excelSessions += cs.records.filter((r) => r.source === 'excel_import').length;
      g.appSessions += cs.records.filter((r) => r.source !== 'excel_import').length;
    }

    return Array.from(map.values())
      .map((g) => ({
        ...g,
        children: [...g.children].sort(
          (a, b) => b.totalDays - a.totalDays || a.childName.localeCompare(b.childName)
        ),
      }))
      .sort(
        (a, b) =>
          (LEVEL_ORDER[a.levelCode] ?? 9) - (LEVEL_ORDER[b.levelCode] ?? 9) ||
          a.classCode.localeCompare(b.classCode)
      );
  }, [filteredSummaries]);

  const totalLogPages = Math.max(1, Math.ceil(filteredRecords.length / LOG_PAGE_SIZE));
  const pagedRecords = useMemo(() => {
    const start = (logPage - 1) * LOG_PAGE_SIZE;
    return filteredRecords.slice(start, start + LOG_PAGE_SIZE);
  }, [filteredRecords, logPage]);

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

  const renderChildDetails = (cs: AdminChildSummary) => {
    const isOpen = expandedChildId === cs.childId;
    const excelCount = cs.records.filter((r) => r.source === 'excel_import').length;
    const appCount = cs.records.length - excelCount;

    return (
      <div
        key={cs.childId}
        className="overflow-hidden rounded-2xl border border-[#e7d8c5] bg-white transition hover:border-[#7A1C32]/40"
      >
        <button
          type="button"
          onClick={() => setExpandedChildId(isOpen ? null : cs.childId)}
          className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-right"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#FDF2F4] to-[#FAF6EE] text-[#7A1C32] ring-1 ring-[#E4D4B7]">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-black text-[#4b1024] sm:text-sm">{cs.childName}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                {cs.arabicName && <span className="font-bold text-slate-700">{cs.arabicName}</span>}
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-700">
                  {cs.classCode}
                </span>
                {excelCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    <FileSpreadsheet className="h-3 w-3" />
                    Excel: {excelCount}
                  </span>
                )}
                {appCount > 0 && (
                  <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                    التطبيق: {appCount}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-[#7A1C32] px-3 py-1 text-xs font-black text-white shadow-xs">
              {formatDaysAr(cs.totalDays)}
            </span>
            <span className="rounded-xl border border-[#E4D4B7] bg-[#FAF6EE] px-2.5 py-1 text-[11px] font-bold text-[#7A581C]">
              {cs.weeksCount} أسابيع
            </span>
            <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
              {cs.totalSessions} حصة
            </span>
            {isOpen ? (
              <ChevronUp className="h-4 w-4 text-[#7A1C32]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </div>
        </button>

        {isOpen && (
          <div className="border-t border-[#efe4d6] bg-[#fffcf8] px-4 py-3.5">
            <div className="mb-2 flex items-center justify-between text-[11px] font-black text-[#5C1224]">
              <span>تفصيل الغيابات حسب الأسابيع والتواريخ:</span>
              <span className="text-slate-500">
                ({cs.totalDates} تاريخ مختلف • {cs.totalSessions} حصة)
              </span>
            </div>

            <div className="space-y-2">
              {cs.weeklyBreakdown.map((w) => (
                <div
                  key={w.weekKey}
                  className="rounded-xl border border-[#e7d8c5] bg-white p-3 text-xs"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-3.5 w-3.5 text-[#7A1C32]" />
                      <span className="font-black text-[#4b1024]">الأسبوع {w.weekKey}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#FDF2F4] px-2 py-0.5 text-[11px] font-black text-[#7A1C32]">
                        {formatDaysAr(w.days)}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        ({w.sessions} حصة)
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {w.dates.map((d) => (
                      <span
                        key={`${w.weekKey}-${d.date}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                      >
                        <Clock className="h-3 w-3 text-[#7A1C32]" />
                        <span>{d.date}</span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-[#7A1C32] ring-1 ring-slate-200">
                          {d.periods.map(formatPeriodAr).join(' + ')}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* جدول الحصص الفردية لهذا الطفل مع إمكانية الحذف أو التصحيح */}
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full border-collapse text-right text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-black text-[#4b1024]">
                    <th className="px-2.5 py-1.5">التاريخ</th>
                    <th className="px-2.5 py-1.5">الأسبوع</th>
                    <th className="px-2.5 py-1.5">الفترة</th>
                    <th className="px-2.5 py-1.5">المصدر</th>
                    <th className="px-2.5 py-1.5">الملاحظة / السبب</th>
                    <th className="px-2.5 py-1.5 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cs.records.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#fffaf4]">
                      <td className="px-2.5 py-1.5 font-bold text-[#4b1024]">{rec.absenceDate}</td>
                      <td className="px-2.5 py-1.5 text-slate-600">{rec.weekKey}</td>
                      <td className="px-2.5 py-1.5 font-bold text-[#7A1C32]">
                        {formatPeriodAr(rec.sessionPeriod)}
                      </td>
                      <td className="px-2.5 py-1.5">
                        {rec.source === 'excel_import' ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700">
                            <FileSpreadsheet className="h-3 w-3" />
                            ملف Excel
                          </span>
                        ) : (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 font-bold text-amber-800">
                            {rec.recordedByName || (rec.source === 'admin' ? 'الإدارة' : 'المربية')}
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-600">{rec.reason || '—'}</td>
                      <td className="px-2.5 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => void handleDelete(rec)}
                          title="حذف السجل"
                          className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* 1. لوحة الإحصائيات العليا */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E4D4B7] bg-gradient-to-br from-white to-[#FDF2F4] p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">مجموع أيام الغياب</div>
          <div className="mt-1 text-2xl font-black text-[#7A1C32]">
            {data?.stats.totalDays ?? 0} <span className="text-xs font-bold">يوم</span>
          </div>
          <div className="mt-0.5 text-[10px] font-bold text-slate-500">
            إجمالي {data?.stats.totalRecords ?? 0} حصة مسجلة
          </div>
        </div>
        <div className="rounded-2xl border border-[#E4D4B7] bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">الأطفال المسجل لهم غياب</div>
          <div className="mt-1 text-2xl font-black text-[#4b1024]">
            {data?.stats.childrenAffected ?? 0} <span className="text-xs font-bold">طفل</span>
          </div>
          <div className="mt-0.5 text-[10px] font-bold text-slate-500">
            عبر {classGroups.length} أقسام
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>غيابات جداول Excel المستوردة</span>
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {data?.stats.excelImportedCount ?? 0} <span className="text-xs font-bold">حصة</span>
          </div>
          <div className="mt-0.5 text-[10px] font-bold text-emerald-700/80">
            محفوظة ومرتبطة بـ Child ID
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
            <UserCheck className="h-3.5 w-3.5" />
            <span>تسجيلات المربيات والإدارة</span>
          </div>
          <div className="mt-1 text-2xl font-black text-amber-700">
            {data?.stats.appRecordedCount ?? 0} <span className="text-xs font-bold">حصة</span>
          </div>
          <div className="mt-0.5 text-[10px] font-bold text-amber-700/80">
            تُحدّث تلقائياً في الاستمارات
          </div>
        </div>
      </div>

      {/* 2. شريط ملخص الأقسام السريع (انقر على أي قسم للتصفية الفورية) */}
      {classGroups.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-7">
          {classGroups.map((g) => {
            const active = classId === g.classId;
            return (
              <button
                key={g.classCode}
                type="button"
                onClick={() => setClassId(active ? '' : g.classId)}
                className={`rounded-2xl border p-3 text-right transition ${
                  active
                    ? 'border-[#7A1C32] bg-[#7A1C32] text-white shadow-sm'
                    : 'border-[#E4D4B7] bg-white text-[#4b1024] hover:border-[#7A1C32]/50 hover:bg-[#fffcf8]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black">{g.classCode}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-[#FAF6EE] text-[#7A581C]'
                    }`}
                  >
                    {g.levelCode}
                  </span>
                </div>
                <div className={`mt-1.5 text-lg font-black ${active ? 'text-white' : 'text-[#7A1C32]'}`}>
                  {g.totalDays} <span className="text-[10px] font-bold">يوم</span>
                </div>
                <div className={`text-[10px] ${active ? 'text-white/85' : 'text-slate-500'}`}>
                  {g.children.length} طفل • {g.totalSessions} حصة
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. البطاقة المركزية: البحث، التصفية، التبديل بين العروض الثلاثة، والتسجيل السريع */}
      <Card>
        <CardHeader
          title="تقرير الغيابات المركزي للمدير"
          subtitle="جميع الغيابات المستوردة من جداول Excel الستة والغيابات المسجلة من طرف المربيات، مقسّمة حسب المستوى والقسم والأسبوع والطفل."
          action={
            <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode('by_class')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'by_class'
                    ? 'bg-[#7A1C32] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                حسب القسم ({classGroups.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('by_child')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'by_child'
                    ? 'bg-[#7A1C32] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                حسب الطفل ({filteredSummaries.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('log')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'log'
                    ? 'bg-[#7A1C32] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                السجل التفصيلي ({filteredRecords.length})
              </button>
            </div>
          }
        />

        {/* أدوات البحث والتصفية المتقدمة */}
        <div className="mt-4 rounded-2xl border border-[#e7d8c5] bg-[#fffcf8] p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-[#5C1224]">
            <Filter className="h-3.5 w-3.5 text-[#7A1C32]" />
            <span>البحث والتصفية المتقدمة</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث باسم الطفل (عربي أو فرنسي)..."
                className="w-full rounded-xl border border-[#d9c7b1] bg-white py-2 pr-9 pl-3 text-xs"
              />
            </div>

            <select
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value);
                setClassId('');
              }}
              className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-700"
            >
              <option value="">جميع المستويات (PS / MS / GS)</option>
              <option value="PS">Petite Section (PS)</option>
              <option value="MS">Moyenne Section (MS)</option>
              <option value="GS">Grande Section (GS)</option>
            </select>

            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-700"
            >
              <option value="">جميع الأقسام</option>
              {classes
                .filter((c) => !levelFilter || c.levelCode === levelFilter)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} {c.levelCode ? `(${c.levelCode})` : ''}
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

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | 'excel_import' | 'app')}
              className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-700"
            >
              <option value="all">جميع المصادر (Excel + التطبيق)</option>
              <option value="excel_import">المستوردة من Excel فقط</option>
              <option value="app">المسجلة داخل التطبيق فقط</option>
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

            {(levelFilter || classId || teacherId || sourceFilter !== 'all' || fromDate || toDate || search) && (
              <Button
                variant="secondary"
                onClick={() => {
                  setLevelFilter('');
                  setClassId('');
                  setTeacherId('');
                  setSourceFilter('all');
                  setFromDate('');
                  setToDate('');
                  setSearch('');
                }}
              >
                إعادة ضبط التصفية
              </Button>
            )}
          </div>
        </div>

        {/* تسجيل غياب جديد من طرف الإدارة */}
        <div className="mt-3 grid grid-cols-1 gap-2 rounded-2xl border border-[#E4D4B7] bg-white p-3 md:grid-cols-5">
          <select
            value={newChildId}
            onChange={(e) => setNewChildId(e.target.value)}
            className="rounded-xl border border-[#d9c7b1] bg-white px-2.5 py-2 text-xs font-bold text-slate-800 md:col-span-2"
          >
            <option value="">+ تسجيل غياب جديد لطفل...</option>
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
            <option value="morning">الفترة الصباحية</option>
            <option value="afternoon">الفترة المسائية</option>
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

        {/* محتوى العرض المختار */}
        {loading ? (
          <div className="py-12 text-center text-xs font-bold text-slate-500">
            جارٍ تحميل سجلات الغياب...
          </div>
        ) : viewMode === 'by_class' ? (
          <div className="mt-4 space-y-4">
            {classGroups.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                لا توجد سجلات غياب مطابقة لمعايير التصفية الحالية.
              </div>
            ) : (
              classGroups.map((group) => {
                const isGroupOpen =
                  expandedClassCode === null
                    ? classGroups.length <= 2
                    : expandedClassCode === group.classCode;
                const lvMeta = LEVEL_LABELS[group.levelCode] || {
                  ar: group.levelCode,
                  fr: group.levelCode,
                  badge: 'bg-slate-100 text-slate-700 border-slate-200',
                };

                return (
                  <div
                    key={group.classCode}
                    className="overflow-hidden rounded-2xl border border-[#E4D4B7] bg-[#fffdf9] shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedClassCode(isGroupOpen ? '__none__' : group.classCode)
                      }
                      className="flex w-full flex-wrap items-center justify-between gap-3 bg-gradient-to-l from-[#FDF2F4] via-white to-[#FAF6EE] px-4 py-3.5 text-right"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7A1C32] text-white shadow-xs">
                          <Layers className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-[#4b1024]">
                              القسم {group.classCode}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${lvMeta.badge}`}
                            >
                              {lvMeta.ar}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                            <span>{group.children.length} طفل مسجل له غياب</span>
                            <span>•</span>
                            <span className="font-bold text-emerald-700">
                              Excel: {group.excelSessions} حصة
                            </span>
                            {group.appSessions > 0 && (
                              <>
                                <span>•</span>
                                <span className="font-bold text-amber-700">
                                  التطبيق: {group.appSessions} حصة
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-xl bg-[#7A1C32]/10 px-3 py-1.5 text-xs font-black text-[#7A1C32]">
                          المجموع: {formatDaysAr(group.totalDays)}
                        </span>
                        <span className="rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                          {group.totalSessions} حصة
                        </span>
                        {isGroupOpen ? (
                          <ChevronUp className="h-5 w-5 text-[#7A1C32]" />
                        ) : (
                          <ChevronDown className="h-5 w-5 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isGroupOpen && (
                      <div className="space-y-2 border-t border-[#E4D4B7] p-3.5">
                        {group.children.map((cs) => renderChildDetails(cs))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : viewMode === 'by_child' ? (
          <div className="mt-4 space-y-2.5">
            {filteredSummaries.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                لا توجد سجلات غياب مطابقة لمعايير التصفية.
              </div>
            ) : (
              filteredSummaries.map((cs) => renderChildDetails(cs))
            )}
          </div>
        ) : (
          <div className="mt-4">
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#FAF6EE] text-[11px] font-black text-[#4b1024]">
                    <th className="px-3 py-2.5">الطفل</th>
                    <th className="px-3 py-2.5">القسم</th>
                    <th className="px-3 py-2.5">التاريخ</th>
                    <th className="px-3 py-2.5">الأسبوع</th>
                    <th className="px-3 py-2.5">الفترة</th>
                    <th className="px-3 py-2.5">المصدر / السبب</th>
                    <th className="px-3 py-2.5 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#fffaf4]">
                      <td className="px-3 py-2 font-bold text-slate-800">
                        <div>{rec.childName}</div>
                        {rec.arabicName && (
                          <div className="text-[10px] font-normal text-slate-500">
                            {rec.arabicName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-700">
                          {rec.classCode}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-bold text-[#4b1024]">{rec.absenceDate}</td>
                      <td className="px-3 py-2 text-slate-600">{rec.weekKey}</td>
                      <td className="px-3 py-2">
                        <span className="rounded-lg bg-[#FDF2F4] px-2 py-0.5 text-[10px] font-bold text-[#7A1C32]">
                          {formatPeriodAr(rec.sessionPeriod)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {rec.reason ? (
                          <span>{rec.reason}</span>
                        ) : rec.source === 'excel_import' ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <FileSpreadsheet className="h-3 w-3" />
                            مستورد من Excel
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-800">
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

            {totalLogPages > 1 && (
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-500">
                  صفحة {logPage} من {totalLogPages} (إجمالي {filteredRecords.length} سجل)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    disabled={logPage <= 1}
                    onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronRight className="h-4 w-4" />
                    <span>السابق</span>
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={logPage >= totalLogPages}
                    onClick={() => setLogPage((p) => Math.min(totalLogPages, p + 1))}
                  >
                    <span>التالي</span>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
