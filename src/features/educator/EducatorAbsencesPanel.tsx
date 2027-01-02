import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  FileSpreadsheet,
  PlusCircle,
  Search,
  Square,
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

interface AssignedClassItem {
  id: string;
  code: string;
  name: string;
  levelCode: string;
}

interface AssignedChildItem {
  id: string;
  fullName: string;
  classId: string;
  classCode: string;
  levelCode: string;
}

interface ChildSummaryRow extends ChildAbsenceSummaryDto {
  childId: string;
  childName: string;
  arabicName: string | null;
  classId: string;
  classCode: string;
  levelCode: string;
}

const PERIOD_LABELS: Record<AbsenceSessionPeriod, string> = {
  morning: 'الفترة الصباحية (Matinée)',
  afternoon: 'الفترة المسائية (Après-midi)',
  full_day: 'يوم كامل (Journée entière)',
};

export function EducatorAbsencesPanel({
  classes,
  childrenList,
  onAbsenceChanged,
}: {
  classes: AssignedClassItem[];
  childrenList: AssignedChildItem[];
  onAbsenceChanged?: () => void;
}) {
  const { notify } = useAuth();
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id ?? '');
  const [absenceDate, setAbsenceDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [sessionPeriod, setSessionPeriod] = useState<AbsenceSessionPeriod>('morning');
  const [reason, setReason] = useState<string>('');
  const [selectedChildIds, setSelectedChildIds] = useState<string[]>([]);
  const [searchChild, setSearchChild] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<ChildAbsenceRecordDto[]>([]);
  const [summaries, setSummaries] = useState<ChildSummaryRow[]>([]);
  const [filterChildId, setFilterChildId] = useState<string>('');

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  const loadAbsences = useCallback(async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      if (selectedClassId) q.set('classId', selectedClassId);
      const res = await apiRequest<{
        records: ChildAbsenceRecordDto[];
        childrenSummaries: ChildSummaryRow[];
      }>(`/api/teacher/absences?${q.toString()}`);
      setRecords(res.records || []);
      setSummaries(res.childrenSummaries || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل سجل الغياب.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, selectedClassId]);

  useEffect(() => {
    void loadAbsences();
  }, [loadAbsences]);

  const classChildren = useMemo(() => {
    const q = searchChild.trim().toLowerCase();
    return childrenList.filter((ch) => {
      if (selectedClassId && ch.classId !== selectedClassId) return false;
      if (q && !ch.fullName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [childrenList, selectedClassId, searchChild]);

  const summaryByChildId = useMemo(() => {
    const map = new Map<string, ChildSummaryRow>();
    for (const s of summaries) map.set(s.childId, s);
    return map;
  }, [summaries]);

  const toggleChild = (childId: string) => {
    setSelectedChildIds((prev) =>
      prev.includes(childId) ? prev.filter((id) => id !== childId) : [...prev, childId]
    );
  };

  const handleSaveAbsences = async () => {
    if (selectedChildIds.length === 0) {
      notify('يرجى تحديد طفل واحد على الأقل لتسجيل الغياب.', 'error');
      return;
    }
    try {
      setSaving(true);
      await apiRequest('/api/teacher/absences', {
        method: 'POST',
        body: JSON.stringify({
          childIds: selectedChildIds,
          absenceDate,
          sessionPeriod,
          reason,
        }),
      });
      notify(`تم تسجيل الغياب بنجاح لـ ${selectedChildIds.length} طفل(أطفال).`, 'success');
      setSelectedChildIds([]);
      setReason('');
      await loadAbsences();
      onAbsenceChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ الغياب.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rec: ChildAbsenceRecordDto) => {
    if (!window.confirm(`هل تريد حذف تسجيل غياب ${rec.childName || ''} بتاريخ ${rec.absenceDate}؟`)) {
      return;
    }
    try {
      await apiRequest(`/api/teacher/absences/${rec.id}`, { method: 'DELETE' });
      notify('تم حذف سجل الغياب.', 'success');
      await loadAbsences();
      onAbsenceChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حذف سجل الغياب.', 'error');
    }
  };

  const visibleRecords = useMemo(() => {
    if (!filterChildId) return records;
    return records.filter((r) => r.childId === filterChildId);
  }, [records, filterChildId]);

  return (
    <div className="space-y-5" dir="rtl">
      <Card>
        <CardHeader
          title="تدبير غياب الأطفال"
          subtitle="سجّلي غياب أطفال قسمك بسهولة، مع عرض سجل الغيابات السابقة المستوردة من Excel والتحديث التلقائي في استمارة كل طفل."
          action={
            <div className="flex items-center gap-2">
              <select
                value={selectedClassId}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setSelectedChildIds([]);
                  setFilterChildId('');
                }}
                className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-[#4b1024]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.levelCode}
                  </option>
                ))}
              </select>
            </div>
          }
        />

        {/* نموذج تسجيل الغياب */}
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[#e8d9c6] bg-[#fffcf8] p-4 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#4b1024]">تاريخ الغياب</label>
            <input
              type="date"
              value={absenceDate}
              onChange={(e) => setAbsenceDate(e.target.value)}
              className="w-full rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#4b1024]">الفترة</label>
            <select
              value={sessionPeriod}
              onChange={(e) => setSessionPeriod(e.target.value as AbsenceSessionPeriod)}
              className="w-full rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs font-bold text-slate-800"
            >
              <option value="morning">{PERIOD_LABELS.morning}</option>
              <option value="afternoon">{PERIOD_LABELS.afternoon}</option>
              <option value="full_day">{PERIOD_LABELS.full_day}</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#4b1024]">
              سبب أو ملاحظة الغياب (اختياري)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثلاً: مرض، ظرف عائلي، غياب غير مبرر..."
              className="w-full rounded-xl border border-[#d9c7b1] bg-white px-3 py-2 text-xs text-slate-800"
            />
          </div>
        </div>

        {/* لائحة أطفال القسم للاختيار */}
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-[#4b1024]">
              <Users className="h-4 w-4 text-[#7b1e3a]" />
              <span>
                اختر الأطفال المتغيبين ({selectedChildIds.length} محدد من {classChildren.length})
              </span>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-2.5 right-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchChild}
                onChange={(e) => setSearchChild(e.target.value)}
                placeholder="بحث باسم الطفل..."
                className="w-full rounded-xl border border-[#d9c7b1] bg-white py-1.5 pr-8 pl-3 text-xs"
              />
            </div>
          </div>

          <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2 lg:grid-cols-3">
            {classChildren.map((ch) => {
              const checked = selectedChildIds.includes(ch.id);
              const sum = summaryByChildId.get(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => toggleChild(ch.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right transition ${
                    checked
                      ? 'border-[#7b1e3a] bg-[#7b1e3a]/10 text-[#4b1024] shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-[#d9c7b1]'
                  }`}
                >
                  <div className="flex items-center gap-2 overflow-hidden">
                    {checked ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-[#7b1e3a]" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <div className="truncate">
                      <div className="truncate text-xs font-bold">{ch.fullName}</div>
                      {sum?.arabicName && (
                        <div className="truncate text-[10px] text-slate-500">{sum.arabicName}</div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-black ${
                      (sum?.totalDays ?? 0) > 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {sum ? `${sum.totalDays} يوم` : '0 يوم'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            {selectedChildIds.length > 0 && (
              <Button variant="secondary" onClick={() => setSelectedChildIds([])}>
                إلغاء التحديد
              </Button>
            )}
            <Button onClick={handleSaveAbsences} disabled={saving || selectedChildIds.length === 0}>
              <PlusCircle className="h-4 w-4" />
              <span>{saving ? 'جارٍ الحفظ...' : `حفظ الغياب (${selectedChildIds.length})`}</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* سجل الغيابات السابقة للقسم */}
      <Card>
        <CardHeader
          title="سجل الغيابات السابقة للقسم"
          subtitle="يشمل الغيابات المستوردة من Excel والغيابات المسجلة داخل التطبيق."
          action={
            <select
              value={filterChildId}
              onChange={(e) => setFilterChildId(e.target.value)}
              className="rounded-xl border border-[#d9c7b1] bg-white px-3 py-1.5 text-xs font-bold text-[#4b1024]"
            >
              <option value="">جميع أطفال القسم ({records.length} سجل)</option>
              {classChildren.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.fullName}
                </option>
              ))}
            </select>
          }
        />

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">جارٍ تحميل سجل الغياب...</div>
        ) : visibleRecords.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            لا توجد غيابات مسجلة لهذا القسم حتى الآن.
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-black text-[#4b1024]">
                  <th className="px-3 py-2">الطفل</th>
                  <th className="px-3 py-2">التاريخ</th>
                  <th className="px-3 py-2">الأسبوع</th>
                  <th className="px-3 py-2">الفترة</th>
                  <th className="px-3 py-2">الملاحظة / المصدر</th>
                  <th className="px-3 py-2 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRecords.slice(0, 120).map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#fffaf4]">
                    <td className="px-3 py-2 font-bold text-slate-800">
                      <div>{rec.childName}</div>
                      {rec.arabicName && (
                        <div className="text-[10px] font-normal text-slate-500">{rec.arabicName}</div>
                      )}
                    </td>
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
                        <span className="text-[10px] text-slate-400">
                          {rec.recordedByName || 'تسجيل بالتطبيق'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => void handleDelete(rec)}
                        title="حذف السجل"
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleRecords.length > 120 && (
              <div className="mt-2 text-center text-[11px] text-slate-500">
                يُعرض أحدث 120 سجل من أصل {visibleRecords.length}. استخدم التصفية باسم الطفل لعرض السجل الكامل لطفل محدد.
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
