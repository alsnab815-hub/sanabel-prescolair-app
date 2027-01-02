import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  Printer,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../data/apiClient';
import { useAuth } from '../../application/AuthContext';
import {
  SPECIALTIES,
  type AdminAnalyticsResponse,
  type AdminBootstrapResponse,
  type AlertSettingsDto,
  type ChildPeriodComparisonDto,
} from '../../domain/officialTypes';
import {
  downloadClassHonorBoardPdfDirect,
  downloadClassesComparisonPdfDirect,
  printFollowUpListPdf,
  type ClassComparisonPdfRow,
  type HonorBoardStarItem,
} from '../reports/officialPdfBuilder';
import { Button, Card, CardHeader } from '../../components/ui/Primitives';

const PRIORITY_BADGE = {
  urgent: 'border-[#fca5a5] bg-[#fee2e2] text-[#b91c1c]',
  intensive: 'border-[#fdba74] bg-[#ffedd5] text-[#c2410c]',
  support: 'border-amber-300 bg-amber-50 text-amber-800',
  normal: 'border-sage-200 bg-sage-50 text-sage-700',
} as const;

export function AdminSmartDashboard({
  data,
}: {
  data: AdminBootstrapResponse;
}) {
  const { notify } = useAuth();
  const [periodId, setPeriodId] = useState('all');
  const [levelId, setLevelId] = useState('all');
  const [classId, setClassId] = useState('all');
  const [specialty, setSpecialty] = useState('all');
  const [domainId, setDomainId] = useState('all');
  const [followSearch, setFollowSearch] = useState('');

  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [showThresholds, setShowThresholds] = useState(false);
  const [cfg, setCfg] = useState<AlertSettingsDto | null>(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [exportingComparisonPdf, setExportingComparisonPdf] = useState(false);
  const [honorClassId, setHonorClassId] = useState<string>(data.classes[0]?.id || '');
  const [exportingHonorPdf, setExportingHonorPdf] = useState(false);

  // مقارنة تطور طفل محدد عبر الفترات P1 / P2 / P3
  const [compareChildId, setCompareChildId] = useState(data.children[0]?.id || '');
  const [comparison, setComparison] = useState<ChildPeriodComparisonDto | null>(null);

  const activeYear = useMemo(
    () => data.schoolYears.find((y) => y.isActive) ?? data.schoolYears[0],
    [data.schoolYears]
  );

  // مصفوفة متابعة إنجاز المربيات والأساتذة: القسم × المادة (0 بايت تخزين إضافي)
  const educatorProgressMatrix = useMemo(() => {
    const specialties = SPECIALTIES.map((s) => s.code);
    const rows = data.classes
      .filter((cl) => levelId === 'all' || cl.levelId === levelId)
      .filter((cl) => classId === 'all' || cl.id === classId)
      .slice()
      .sort((a, b) => a.code.localeCompare(b.code, 'fr'))
      .map((cl) => {
        const classChildren = data.children.filter((ch) => ch.classId === cl.id);
        const total = classChildren.length;
        const cells = specialties.map((sp) => {
          const assignment = data.assignments.find(
            (a) => a.classId === cl.id && a.specialty === sp
          );
          if (!assignment) {
            return { specialty: sp, assigned: false as const };
          }
          const relevantAssessments = (data.assessments ?? []).filter(
            (a) =>
              a.classId === cl.id &&
              a.specialty === sp &&
              (periodId === 'all' || a.periodId === periodId)
          );
          const doneChildIds = new Set(
            relevantAssessments
              .filter(
                (a) =>
                  Boolean(a.ownPartComplete) ||
                  (a.ownPartPercent ?? 0) >= 100 ||
                  a.validationStatus === 'submitted' ||
                  a.validationStatus === 'under_review' ||
                  a.validationStatus === 'validated' ||
                  a.validationStatus === 'sent_to_parent' ||
                  a.validationStatus === 'viewed_by_parent'
              )
              .map((a) => a.childId)
          );
          const draftChildIds = new Set(
            relevantAssessments
              .filter((a) => !doneChildIds.has(a.childId) && (a.resultCount ?? 0) > 0)
              .map((a) => a.childId)
          );
          const done = doneChildIds.size;
          const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
          return {
            specialty: sp,
            assigned: true as const,
            teacherName: assignment.teacherName,
            done,
            drafts: draftChildIds.size,
            total,
            pct,
          };
        });
        return {
          classId: cl.id,
          classCode: cl.code,
          levelCode: cl.levelCode,
          total,
          cells,
        };
      });
    return { specialties, rows };
  }, [data.classes, data.children, data.assignments, data.assessments, levelId, classId, periodId]);

  const classComparisonRows = useMemo<ClassComparisonPdfRow[]>(() => {
    const levelMap = new Map(data.levels.map((l) => [l.id, l]));
    const analyticsByClass = new Map(
      (analytics?.byClass ?? []).map((c) => [c.classId, c])
    );

    return data.classes
      .filter((cl) => levelId === 'all' || cl.levelId === levelId)
      .filter((cl) => classId === 'all' || cl.id === classId)
      .map((cl) => {
        const lvl = levelMap.get(cl.levelId);
        const classChildren = data.children.filter((ch) => ch.classId === cl.id);
        const childIdSet = new Set(classChildren.map((ch) => ch.id));
        const reports = (data.collaborativeReports ?? []).filter(
          (r) =>
            childIdSet.has(r.childId) &&
            (periodId === 'all' || r.periodId === periodId)
        );
        const completedForms = reports.filter(
          (r) => Boolean(r.isFormComplete) || (r.completionPercent ?? 0) >= 100
        ).length;
        const sentChildIds = new Set(
          (data.assessments ?? [])
            .filter(
              (a) =>
                a.classId === cl.id &&
                Boolean(a.sentToParentAt) &&
                (periodId === 'all' || a.periodId === periodId)
            )
            .map((a) => a.childId)
        );
        const sentForms = sentChildIds.size;
        const completionPercent =
          classChildren.length > 0
            ? Math.min(100, Math.round((completedForms / classChildren.length) * 100))
            : 0;
        const stat = analyticsByClass.get(cl.id);

        return {
          classCode: cl.code,
          levelCode: lvl?.code ?? cl.levelCode ?? '',
          levelNameFr: lvl?.nameFr ?? cl.levelNameFr ?? '',
          childrenCount: classChildren.length,
          completedForms,
          sentForms,
          completionPercent,
          acquiredPercent: stat?.acquiredPercent ?? 0,
          inProgressPercent: stat?.inProgressPercent ?? 0,
          notAcquiredPercent: stat?.notAcquiredPercent ?? 0,
          evaluatedSkills: stat?.evaluated ?? 0,
        };
      })
      .sort((a, b) => a.classCode.localeCompare(b.classCode, 'fr'));
  }, [data.classes, data.levels, data.children, data.collaborativeReports, analytics?.byClass, levelId, classId, periodId]);

  const honorBoardStars = useMemo<HonorBoardStarItem[]>(() => {
    if (!honorClassId) return [];
    const titleBySpec: Record<string, string> = {
      'اللغة العربية': 'نجم اللغة العربية',
      'Français': 'Étoile de Français',
      'القرآن الكريم': 'نجم القرآن الكريم',
      'Anglais': 'English Star',
    };
    const classAssessments = (data.assessments ?? []).filter(
      (a) =>
        a.classId === honorClassId &&
        (periodId === 'all' || a.periodId === periodId) &&
        (a.resultCount ?? 0) > 0
    );
    const stars: HonorBoardStarItem[] = [];
    for (const a of classAssessments) {
      const pct = Math.round(((a.acquiredCount ?? 0) / Math.max(1, a.resultCount)) * 100);
      if (pct >= 75) {
        stars.push({
          childName: a.childName,
          specialty: a.specialty,
          percent: pct,
          titleAr: titleBySpec[a.specialty] || 'نجم التألق والاجتهاد',
        });
      }
    }
    return stars.sort((a, b) => b.percent - a.percent).slice(0, 12);
  }, [data.assessments, honorClassId, periodId]);

  const handleDownloadHonorBoardPdf = async () => {
    const cls = data.classes.find((c) => c.id === honorClassId);
    if (!cls || honorBoardStars.length === 0) {
      notify('لا توجد نتائج متميزة (75% فأكثر) مسجلة لهذا القسم بعد.', 'warning');
      return;
    }
    try {
      setExportingHonorPdf(true);
      const periodObj = data.periods.find((p) => p.id === periodId);
      const periodLabel = periodObj ? periodObj.nameAr : 'جميع الدورات';
      await downloadClassHonorBoardPdfDirect(
        data.institution,
        cls.code,
        cls.levelNameFr || cls.levelCode,
        activeYear?.label ?? '2025-2026',
        periodLabel,
        honorBoardStars
      );
      notify(`تم تنزيل لوحة الشرف للقسم ${cls.code} بصيغة PDF بنجاح.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر إنشاء لوحة الشرف PDF.', 'error');
    } finally {
      setExportingHonorPdf(false);
    }
  };

  const handleDownloadComparisonPdf = async () => {
    if (classComparisonRows.length === 0) {
      notify('لا توجد أقسام لعرضها في التقرير.', 'error');
      return;
    }
    try {
      setExportingComparisonPdf(true);
      const periodObj = data.periods.find((p) => p.id === periodId);
      const periodLabel = periodObj
        ? `${periodObj.nameAr} (${periodObj.nameFr})`
        : 'جميع الدورات';
      await downloadClassesComparisonPdfDirect(
        data.institution,
        activeYear?.label ?? '2025-2026',
        periodLabel,
        classComparisonRows,
        `Sanabel_Comparaison_Classes_${new Date().toISOString().slice(0, 10)}.pdf`
      );
      notify('تم تنزيل تقرير مقارنة الأقسام PDF بنجاح.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر إنشاء ملف PDF.', 'error');
    } finally {
      setExportingComparisonPdf(false);
    }
  };

  const loadAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (activeYear) params.set('schoolYearId', activeYear.id);
      if (periodId !== 'all') params.set('periodId', periodId);
      if (levelId !== 'all') params.set('levelId', levelId);
      if (classId !== 'all') params.set('classId', classId);
      if (specialty !== 'all') params.set('specialty', specialty);
      if (domainId !== 'all') params.set('domainId', domainId);

      const res = await apiRequest<AdminAnalyticsResponse>(
        `/api/admin/analytics?${params.toString()}`
      );
      setAnalytics(res);
      setCfg(res.alertSettings);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل الإحصائيات.', 'error');
    } finally {
      setLoading(false);
    }
  }, [activeYear, periodId, levelId, classId, specialty, domainId, notify]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (!compareChildId) {
      setComparison(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<ChildPeriodComparisonDto>(
          `/api/admin/progress/child?childId=${encodeURIComponent(compareChildId)}`
        );
        if (active) setComparison(res);
      } catch {
        if (active) setComparison(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [compareChildId]);

  const filteredFollowUp = useMemo(() => {
    if (!analytics) return [];
    const q = followSearch.trim().toLowerCase();
    return analytics.followUpList.filter(
      (r) => !q || r.childName.toLowerCase().includes(q)
    );
  }, [analytics, followSearch]);

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    try {
      setSavingCfg(true);
      await apiRequest('/api/admin/alert-settings', {
        method: 'PUT',
        body: JSON.stringify(cfg),
      });
      notify('تم تحديث معايير التنبيه التربوي وإعادة تحليل النتائج.');
      setShowThresholds(false);
      await loadAnalytics();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ المعايير.', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleExportFollowUpCsv = () => {
    if (filteredFollowUp.length === 0) {
      notify('لا توجد حالات للتصدير حالياً.', 'warning');
      return;
    }
    const headers = [
      'اسم الطفل',
      'المستوى',
      'القسم',
      'التخصص',
      'المجال',
      'عدد المهارات غير المكتسبة',
      'المهارات غير المكتسبة',
      'مقارنة الفترة السابقة',
      'الأستاذ(ة)',
      'تاريخ آخر تقييم',
      'درجة الأولوية',
    ];
    const escCsv = (v: string | number | null | undefined) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escCsv).join(','),
      ...filteredFollowUp.map((r) =>
        [
          r.childName,
          r.levelNameFr,
          r.classCode,
          r.specialty,
          r.domainTitle,
          `${r.unacquiredCount}/${r.evaluatedCount}`,
          r.unacquiredSkills.join(' | '),
          r.previousPeriodSummary || '—',
          r.teacherName,
          r.lastAssessmentDate.slice(0, 10),
          r.priorityLabelAr,
        ]
          .map(escCsv)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Liste_Suivi_Pedagogique_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintFollowUp = () => {
    if (filteredFollowUp.length === 0) {
      notify('لا توجد حالات للطباعة حالياً.', 'warning');
      return;
    }
    const subtitle = `السنة: ${activeYear?.label || ''} • عدد الحالات: ${filteredFollowUp.length}`;
    const ok = printFollowUpListPdf(data.institution, subtitle, filteredFollowUp);
    if (!ok) notify('يرجى السماح بالنوافذ المنبثقة للطباعة PDF.', 'warning');
  };

  const ov = analytics?.overview;
  const pieData = ov
    ? [
        { name: 'مكتسب / Acquired', value: ov.acquiredCount, color: '#047857' },
        { name: 'في طور الاكتساب', value: ov.inProgressCount, color: '#B8862D' },
        { name: 'غير مكتسب', value: ov.notAcquiredCount, color: '#7A1C32' },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="space-y-5">
      {/* شريط الفلاتر الذكية بتنسيق عاجي وذهبي أنيق */}
      <Card className="bg-gradient-to-l from-[#FAF6EE]/80 to-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="h-9 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">جميع الفترات</option>
            {data.periods
              .filter((p) => p.schoolYearId === activeYear?.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nameFr}
                </option>
              ))}
          </select>

          <select
            value={levelId}
            onChange={(e) => {
              setLevelId(e.target.value);
              setClassId('all');
            }}
            className="h-9 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">جميع المستويات</option>
            {data.levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nameFr}
              </option>
            ))}
          </select>

          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="h-9 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">جميع الأقسام</option>
            {data.classes
              .filter((c) => levelId === 'all' || c.levelId === levelId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
          </select>

          <select
            value={specialty}
            onChange={(e) => {
              setSpecialty(e.target.value);
              setDomainId('all');
            }}
            className="h-9 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">جميع التخصصات</option>
            {SPECIALTIES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.labelAr}
              </option>
            ))}
          </select>

          <select
            value={domainId}
            onChange={(e) => setDomainId(e.target.value)}
            className="h-9 max-w-[240px] rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">جميع المجالات</option>
            {data.domains
              .filter((d) => specialty === 'all' || d.specialty === specialty)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.titleAr}
                </option>
              ))}
          </select>

          <Button
            size="sm"
            variant="outline"
            className="mr-auto"
            onClick={() => setShowThresholds((v) => !v)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            معايير التنبيه التربوي
          </Button>
        </div>

        {/* إعدادات معايير التنبيه القابلة للتعديل */}
        {showThresholds && cfg && (
          <form
            onSubmit={handleSaveThresholds}
            className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-sage-200 bg-sage-50/70 p-4 text-xs sm:grid-cols-3"
          >
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">
                أدنى عدد مهارات مقوّمة قبل التنبيه المكثف/العاجل
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={cfg.minEvaluatedForAlert}
                onChange={(e) =>
                  setCfg({ ...cfg, minEvaluatedForAlert: Number(e.target.value) })
                }
                className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">
                عتبة «يحتاج إلى دعم» (عدد غير المكتسبة)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={cfg.supportNotAcquiredMin}
                onChange={(e) =>
                  setCfg({ ...cfg, supportNotAcquiredMin: Number(e.target.value) })
                }
                className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">
                عتبة «متابعة مكثفة» (عدد غير المكتسبة)
              </label>
              <input
                type="number"
                min={2}
                max={30}
                value={cfg.intensiveNotAcquiredMin}
                onChange={(e) =>
                  setCfg({ ...cfg, intensiveNotAcquiredMin: Number(e.target.value) })
                }
                className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">
                عتبة «تدخل تربوي عاجل» (عدد غير المكتسبة)
              </label>
              <input
                type="number"
                min={2}
                max={40}
                value={cfg.urgentNotAcquiredMin}
                onChange={(e) =>
                  setCfg({ ...cfg, urgentNotAcquiredMin: Number(e.target.value) })
                }
                className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">
                نسبة التعثر للتنبيه العاجل (0.2 إلى 1.0)
              </label>
              <input
                type="number"
                step="0.05"
                min={0.2}
                max={1}
                value={cfg.urgentNotAcquiredRatio}
                onChange={(e) =>
                  setCfg({ ...cfg, urgentNotAcquiredRatio: Number(e.target.value) })
                }
                className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3"
              />
            </div>
            <div className="flex items-end justify-end gap-2">
              <Button
                size="sm"
                type="button"
                variant="outline"
                disabled={savingCfg}
                onClick={() => {
                  if (analytics?.alertSettings) setCfg(analytics.alertSettings);
                  setShowThresholds(false);
                }}
              >
                إلغاء
              </Button>
              <Button size="sm" type="submit" disabled={savingCfg}>
                {savingCfg ? 'جاري الحفظ...' : 'حفظ المعايير'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {loading && !analytics ? (
        <div className="py-10 text-center text-xs text-slate-500">
          جاري تحليل البيانات التربوية...
        </div>
      ) : ov ? (
        <>
          {/* بطاقات المؤشرات الرئيسية بلمسة ملكية */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Card className="relative overflow-hidden p-4">
              <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#1E3A8A] to-[#2563EB]" />
              <div className="text-[11px] font-bold text-[#1E3A8A]">
                العدد الإجمالي للأطفال
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#14161D] tabular-nums">
                {ov.totalChildren}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                تم تقييم {ov.evaluatedChildrenCount} طفل
              </div>
            </Card>

            <Card className="relative overflow-hidden p-4">
              <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#4C1D95] to-[#7C3AED]" />
              <div className="text-[11px] font-bold text-[#5B21B6]">
                الاستمارات المكتملة
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#047857] tabular-nums">
                {ov.completedFormsCount}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                غير مكتملة: {ov.incompleteFormsCount}
              </div>
            </Card>

            <Card className="relative overflow-hidden p-4">
              <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#065F46] to-[#10B981]" />
              <div className="text-[11px] font-bold text-[#047857]">
                مكتسب / Acquired
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#047857] tabular-nums">
                {ov.acquiredPercent}%
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {ov.acquiredCount} من {ov.totalEvaluatedSkills} مهارة مقوَّمة
              </div>
            </Card>

            <Card className="relative overflow-hidden p-4">
              <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#8F641B] to-[#D4A64A]" />
              <div className="text-[11px] font-bold text-[#8F641B]">
                في طور الاكتساب
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#8F641B] tabular-nums">
                {ov.inProgressPercent}%
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {ov.inProgressCount} مهارة
              </div>
            </Card>

            <Card className="relative overflow-hidden p-4">
              <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#5C1224] to-[#93243E]" />
              <div className="text-[11px] font-bold text-[#7A1C32]">
                غير مكتسب
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#7A1C32] tabular-nums">
                {ov.notAcquiredPercent}%
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {ov.notAcquiredCount} مهارة
              </div>
            </Card>
          </div>

          {/* الرسوم البيانية */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold text-emerald-deep">
                <BarChart3 className="h-4 w-4 text-emerald-brand" />
                <span>توزيع المكتسبات حسب التخصص (من المهارات المقوّمة فقط)</span>
              </div>
              {analytics.bySpecialty.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  لا توجد تقييمات مسجلة بعد.
                </p>
              ) : (
                <div className="h-56 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.bySpecialty}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="specialty" fontSize={11} />
                      <YAxis fontSize={11} unit="%" />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="acquiredPercent" name="مكتسب %" fill="#047857" radius={[5, 5, 0, 0]} />
                      <Bar dataKey="inProgressPercent" name="في طور %" fill="#B8862D" radius={[5, 5, 0, 0]} />
                      <Bar dataKey="notAcquiredPercent" name="غير مكتسب %" fill="#7A1C32" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold text-emerald-deep">
                <Users className="h-4 w-4 text-emerald-brand" />
                <span>توزيع النتائج الإجمالي في المؤسسة</span>
              </div>
              {pieData.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  لا توجد تقييمات مسجلة بعد.
                </p>
              ) : (
                <div className="h-56 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {pieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          {/* تنبيهات التعثر الجماعي داخل الأقسام */}
          {analytics.collectiveWeaknesses.length > 0 && (
            <Card>
              <CardHeader
                title="تنبيهات التعثر الجماعي داخل الأقسام"
                subtitle="مجالات عرفت صعوبات مشتركة لدى نسبة مهمة من أطفال القسم وتقترح دعماً جماعياً"
              />
              <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2">
                {analytics.collectiveWeaknesses.map((cw) => (
                  <div
                    key={`${cw.classId}_${cw.domainId}`}
                    className="rounded-xl border border-[#fdba74] bg-[#ffedd5]/40 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#c2410c]">
                        <AlertTriangle className="h-4 w-4" />
                        القسم {cw.classCode} — {cw.domainTitle}
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-[#b91c1c]">
                        {cw.affectedCount}/{cw.totalEvaluatedChildren} ({cw.affectedPercent}%)
                      </span>
                    </div>
                    <div className="mt-2 text-[11px] text-slate-700">
                      <strong>أبرز المهارات غير المكتسبة:</strong>{' '}
                      {cw.topUnacquiredSkills.map((s) => `${s.title} (${s.count})`).join(' • ')}
                    </div>
                    <div className="mt-1.5 text-[11px] text-slate-600">
                      <strong>الأطفال المعنيون:</strong>{' '}
                      {cw.affectedChildren.map((c) => c.childName).join('، ')}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* قسم: الأطفال الذين يحتاجون إلى متابعة تربوية */}
          <Card>
            <CardHeader
              title="الأطفال الذين يحتاجون إلى متابعة تربوية"
              subtitle="استخراج تلقائي للأطفال وفق معايير التنبيه التربوي مع إمكانية التصفية والطباعة PDF والتصدير Excel"
              action={
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={handleExportFollowUpCsv}>
                    <Download className="h-3.5 w-3.5" />
                    تصدير Excel (CSV)
                  </Button>
                  <Button size="sm" variant="primary" onClick={handlePrintFollowUp}>
                    <Printer className="h-3.5 w-3.5" />
                    طباعة القائمة PDF
                  </Button>
                </div>
              }
            />
            <div className="border-b border-sage-100 bg-ivory/50 px-5 py-2.5">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={followSearch}
                  onChange={(e) => setFollowSearch(e.target.value)}
                  placeholder="بحث عن طفل في قائمة المتابعة..."
                  className="h-9 w-full rounded-xl border border-sage-200 bg-white pr-8 pl-3 text-xs"
                />
              </div>
            </div>

            {filteredFollowUp.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                لا توجد حالات تستدعي تدخلاً أو دعماً ضمن الفلاتر والمعايير المحددة حالياً.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] text-right text-xs">
                  <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                    <tr>
                      <th className="px-4 py-3 font-semibold">الطفل والقسم</th>
                      <th className="px-4 py-3 font-semibold">المجال</th>
                      <th className="px-4 py-3 font-semibold">المهارات غير المكتسبة</th>
                      <th className="px-4 py-3 font-semibold">العدد / المقارنة</th>
                      <th className="px-4 py-3 font-semibold">الأستاذ(ة)</th>
                      <th className="px-4 py-3 font-semibold">الأولوية</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-100">
                    {filteredFollowUp.map((r) => (
                      <tr key={`${r.childId}_${r.domainId}`} className="hover:bg-ivory/50">
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-emerald-deep">{r.childName}</div>
                          <div className="text-[11px] text-slate-500" dir="ltr">
                            {r.classCode} • {r.levelCode}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          {r.domainTitle}
                          <div className="text-[10px] text-sage-600">{r.specialty}</div>
                        </td>
                        <td className="max-w-xs px-4 py-2.5 text-[11px] text-slate-700">
                          {r.unacquiredSkills.join(' • ')}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-bold text-[#b91c1c]">
                            {r.unacquiredCount}
                          </span>{' '}
                          / {r.evaluatedCount}
                          {r.previousPeriodSummary && (
                            <div className="text-[10px] text-slate-500">
                              {r.previousPeriodSummary}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          <div>{r.teacherName}</div>
                          <div className="text-[10px] text-slate-400">
                            {r.lastAssessmentDate.slice(0, 10)}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${PRIORITY_BADGE[r.priority]}`}
                          >
                            {r.priorityLabelAr}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* مقارنة تطور طفل عبر الفترات الثلاث */}
          {data.children.length > 0 && (
            <Card>
              <CardHeader
                title="مقارنة تطور الطفل بين الفترتين الدراسيتين (Première • Deuxième période)"
                subtitle="تحليل فعلي للمهارات التي تطورت أو أصبحت مكتسبة والمجالات التي لا تزال تحتاج متابعة"
                action={
                  <select
                    value={compareChildId}
                    onChange={(e) => setCompareChildId(e.target.value)}
                    className="h-9 rounded-xl border border-sage-200 bg-white px-3 text-xs font-bold text-emerald-deep"
                  >
                    {data.children.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.fullName} ({ch.classCode})
                      </option>
                    ))}
                  </select>
                }
              />
              {comparison && (
                <div className="space-y-4 p-5 text-xs">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {comparison.periodSnapshots.map((ps) => (
                      <div
                        key={ps.periodId}
                        className="rounded-xl border border-sage-200 bg-sage-50/50 p-3"
                      >
                        <div className="font-bold text-emerald-deep" dir="ltr">
                          {ps.nameFr}
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-sage-700">
                          {ps.evaluatedCount > 0 ? `${ps.progressPercent}%` : '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          مكتسب: {ps.acquiredCount} • في طور: {ps.inProgressCount} • غير مكتسب: {ps.notAcquiredCount}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="rounded-xl border border-[#86efac] bg-[#dcfce7]/40 p-3">
                      <div className="flex items-center gap-1 font-bold text-[#15803d]">
                        <TrendingUp className="h-3.5 w-3.5" />
                        أصبحت مكتسبة ({comparison.newlyAcquired.length})
                      </div>
                      <ul className="mt-1.5 list-disc pr-4 text-[11px]">
                        {comparison.newlyAcquired.length === 0 ? (
                          <li className="list-none text-slate-400">لا توجد بيانات مقارنة بعد</li>
                        ) : (
                          comparison.newlyAcquired.map((s) => <li key={s.skillId}>{s.title}</li>)
                        )}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-[#fdba74] bg-[#ffedd5]/40 p-3">
                      <div className="font-bold text-[#c2410c]">
                        انتقلت إلى طور الاكتساب ({comparison.improvedToInProgress.length})
                      </div>
                      <ul className="mt-1.5 list-disc pr-4 text-[11px]">
                        {comparison.improvedToInProgress.length === 0 ? (
                          <li className="list-none text-slate-400">لا توجد بيانات مقارنة بعد</li>
                        ) : (
                          comparison.improvedToInProgress.map((s) => <li key={s.skillId}>{s.title}</li>)
                        )}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-[#fca5a5] bg-[#fee2e2]/40 p-3">
                      <div className="font-bold text-[#b91c1c]">
                        تحتاج مواصلة المتابعة ({comparison.noProgressYet.length})
                      </div>
                      <ul className="mt-1.5 list-disc pr-4 text-[11px]">
                        {comparison.noProgressYet.length === 0 ? (
                          <li className="list-none text-slate-400">لا توجد مهارات متعثرة مستمرة</li>
                        ) : (
                          comparison.noProgressYet.map((s) => <li key={s.skillId}>{s.title}</li>)
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* بطاقة لوحة الشرف والتألق التلقائية للقسم مع طباعة PDF A4 */}
          <Card>
            <CardHeader
              title="لوحة الشرف والتألق التلقائية للقسم (Hall of Excellence)"
              subtitle="تستخرج تلقائياً الأطفال المتألقين (75% إتقان فأكثر من التقييمات الحقيقية) مع لوحة شرف A4 جاهزة للطباعة والتعليق."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={honorClassId}
                    onChange={(e) => setHonorClassId(e.target.value)}
                    className="h-8 rounded-xl border border-sage-200 bg-white px-2.5 text-xs font-bold text-emerald-deep"
                  >
                    {data.classes.map((cl) => (
                      <option key={cl.id} value={cl.id}>
                        {cl.code} — {cl.levelCode}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="gold"
                    disabled={exportingHonorPdf || honorBoardStars.length === 0}
                    onClick={() => void handleDownloadHonorBoardPdf()}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {exportingHonorPdf ? 'جارٍ الإعداد...' : 'طباعة لوحة الشرف PDF'}
                    </span>
                  </Button>
                </div>
              }
            />
            {honorBoardStars.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-500">
                ستظهر أسماء نجوم التألق لهذا القسم تلقائياً فور حفظ تقييمات المربيات والأساتذة (75% فأكثر).
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {honorBoardStars.map((st, idx) => (
                  <div
                    key={`${st.childName}_${st.specialty}_${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E4D4B7] bg-gradient-to-l from-[#FAF6EE] to-white px-3.5 py-2.5 text-xs shadow-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-extrabold text-[#5C1224]">
                        ★ {st.childName}
                      </div>
                      <div className="text-[10.5px] font-semibold text-[#5B21B6]">
                        {st.titleAr} • <span dir="ltr">{st.specialty}</span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#6EE7B7] bg-[#ECFDF5] px-2.5 py-0.5 font-extrabold text-[#047857] tabular-nums">
                      {st.percent}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* مصفوفة متابعة إنجاز المربيات والأساتذة (القسم × المادة) */}
          <Card>
            <CardHeader
              title="مصفوفة متابعة إنجاز المربيات والأساتذة (القسم × المادة)"
              subtitle="نظرة فورية لمعرفة تقدم كل مربية أو أستاذ في كل قسم ومادة خلال ثوانٍ."
            />
            {educatorProgressMatrix.rows.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                لا توجد أقسام مطابقة للتصفية الحالية.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-right text-xs">
                  <thead>
                    <tr className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                      <th className="px-3 py-2.5 font-extrabold">القسم</th>
                      {educatorProgressMatrix.specialties.map((sp) => (
                        <th key={sp} className="px-3 py-2.5 text-center font-extrabold">
                          {sp}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {educatorProgressMatrix.rows.map((row) => (
                      <tr
                        key={row.classId}
                        className="border-b border-sage-100 hover:bg-sage-50/40"
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-extrabold text-emerald-deep" dir="ltr">
                            {row.classCode}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {row.total} طفل
                          </div>
                        </td>
                        {row.cells.map((cell) => {
                          if (!cell.assigned) {
                            return (
                              <td
                                key={cell.specialty}
                                className="px-2 py-2 text-center text-slate-300"
                              >
                                —
                              </td>
                            );
                          }
                          const pillClass =
                            cell.pct >= 100 && cell.total > 0
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : cell.done > 0 || cell.drafts > 0
                                ? 'border-amber-300 bg-amber-50 text-amber-900'
                                : 'border-slate-200 bg-slate-50 text-slate-600';
                          return (
                            <td key={cell.specialty} className="px-2 py-2 text-center">
                              <div
                                className={`mx-auto inline-flex min-w-[118px] flex-col items-center rounded-xl border px-2.5 py-1.5 ${pillClass}`}
                              >
                                <span className="max-w-[130px] truncate text-[10px] font-bold">
                                  {cell.teacherName}
                                </span>
                                <span className="mt-0.5 text-[11px] font-black tabular-nums">
                                  {cell.done} / {cell.total} ({cell.pct}%)
                                </span>
                                {cell.drafts > 0 && (
                                  <span className="text-[9px] opacity-80">
                                    + {cell.drafts} مسودة
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* بطاقة مقارنة الأقسام والمستويات مع تصدير PDF مباشر */}
          <Card>
            <CardHeader
              title="مقارنة إنجاز وإتقان الأقسام والمستويات"
              subtitle="نظرة شاملة تقارن نسبة إكمال الاستمارات ومستوى الإتقان بين جميع الأقسام (PS / MS / GS) مع تقرير PDF رسمي."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleDownloadComparisonPdf()}
                  disabled={exportingComparisonPdf || classComparisonRows.length === 0}
                >
                  <Download className="h-4 w-4" />
                  {exportingComparisonPdf
                    ? 'جارٍ إعداد التقرير...'
                    : 'تقرير مقارنة الأقسام PDF'}
                </Button>
              }
            />

            {classComparisonRows.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                لا توجد أقسام مطابقة للتصفية الحالية.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-right text-xs">
                  <thead>
                    <tr className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                      <th className="px-3 py-2.5 font-extrabold">القسم</th>
                      <th className="px-3 py-2.5 font-extrabold">المستوى</th>
                      <th className="px-3 py-2.5 text-center font-extrabold">الأطفال</th>
                      <th className="px-3 py-2.5 text-center font-extrabold">المكتملة / المرسلة</th>
                      <th className="px-3 py-2.5 font-extrabold">نسبة إنجاز الاستمارات</th>
                      <th className="px-3 py-2.5 font-extrabold">نسبة الإتقان (مكتسب)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classComparisonRows.map((row) => (
                      <tr
                        key={row.classCode}
                        className="border-b border-sage-100 hover:bg-sage-50/40"
                      >
                        <td className="px-3 py-2.5 font-extrabold text-emerald-deep" dir="ltr">
                          {row.classCode}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600" dir="ltr">
                          {row.levelNameFr || row.levelCode}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-slate-700">
                          {row.childrenCount}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="font-bold text-emerald-700">
                            {row.completedForms}
                          </span>
                          <span className="mx-1 text-slate-300">/</span>
                          <span className="font-bold text-sky-700">{row.sentForms}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-sky-500 transition-all"
                                style={{ width: `${row.completionPercent}%` }}
                              />
                            </div>
                            <span className="w-10 text-left font-extrabold text-sky-700">
                              {row.completionPercent}%
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          {row.evaluatedSkills > 0 ? (
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-emerald-500 transition-all"
                                  style={{ width: `${row.acquiredPercent}%` }}
                                />
                              </div>
                              <span className="w-10 text-left font-extrabold text-emerald-700">
                                {row.acquiredPercent}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">لم يبدأ التقييم بعد</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
