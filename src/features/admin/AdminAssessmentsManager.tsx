import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  FileEdit,
  Filter,
  MessageCircle,
  Printer,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import {
  getValidationStatusMeta,
  SPECIALTIES,
  type AssessmentSummaryDto,
  type ClassDto,
  type CollaborativeReportStatusDto,
  type LevelDto,
  type PeriodDto,
  type TeacherDto,
} from '../../domain/officialTypes';
import { Button, Card } from '../../components/ui/Primitives';

export type AssessmentStatusFilterKey =
  | 'all'
  | 'needs_admin'
  | 'pending_review'
  | 'under_review'
  | 'validated'
  | 'sent_to_parent'
  | 'sent_unread'
  | 'draft'
  | 'complete'
  | 'incomplete';

type AssessmentGroupMode = 'none' | 'status' | 'class' | 'level';

interface AdminAssessmentsManagerProps {
  assessments: AssessmentSummaryDto[];
  collaborativeReports: CollaborativeReportStatusDto[];
  levels: LevelDto[];
  classes: ClassDto[];
  teachers: TeacherDto[];
  periods: PeriodDto[];
  activeYearId?: string;
  selectedAssessmentIds: string[];
  busyActionId: string | null;
  sendingBatch: boolean;
  isAssessmentFormComplete: (a: AssessmentSummaryDto) => boolean;
  isAssessmentEligibleToSend: (a: AssessmentSummaryDto) => boolean;
  getAssessmentIneligibleReason: (a: AssessmentSummaryDto) => string | null;
  onToggleSelect: (id: string) => void;
  onSelectMany: (ids: string[]) => void;
  onDeselectAll: () => void;
  onOpenDetails: (a: AssessmentSummaryDto) => void;
  onOpenEdit: (a: AssessmentSummaryDto) => void;
  onReviewAssessment: (a: AssessmentSummaryDto) => Promise<void>;
  onValidateAssessment: (a: AssessmentSummaryDto) => Promise<void>;
  onSendSingleAssessment: (a: AssessmentSummaryDto) => Promise<void>;
  onReopenAssessment: (a: AssessmentSummaryDto) => Promise<void>;
  onDeleteAssessment: (a: AssessmentSummaryDto) => Promise<void>;
  onBatchValidateSelected: () => Promise<void>;
  onOpenBatchSendConfirm: () => void;
  onPrintSummaryReport: (filtered: AssessmentSummaryDto[]) => void;
  onDownloadChildPdf: (childId: string, periodId: string) => void;
  onOpenChildCertificates: (childId: string, periodId: string) => void;
  onOpenParentPreview?: (childId: string, periodId: string) => void;
}

function getWorkflowBucket(a: AssessmentSummaryDto): {
  key: string;
  label: string;
  order: number;
} {
  const st = a.validationStatus || 'draft';
  if (st === 'submitted') {
    return { key: 'submitted', label: 'تنتظر مراجعة الإدارة', order: 1 };
  }
  if (st === 'under_review') {
    return { key: 'under_review', label: 'تمت مراجعتها (قيد المصادقة)', order: 2 };
  }
  if (st === 'validated') {
    return { key: 'validated', label: 'مصادق عليها وجاهزة للإرسال', order: 3 };
  }
  if (st === 'sent_to_parent' || st === 'viewed_by_parent') {
    return { key: 'sent', label: 'مرسلة إلى أولياء الأمور', order: 4 };
  }
  return { key: 'draft', label: 'مسودة / قيد الإنجاز لدى المربية', order: 5 };
}

export function AdminAssessmentsManager({
  assessments,
  collaborativeReports,
  levels,
  classes,
  teachers,
  periods,
  activeYearId,
  selectedAssessmentIds,
  busyActionId,
  sendingBatch,
  isAssessmentFormComplete,
  isAssessmentEligibleToSend,
  getAssessmentIneligibleReason,
  onToggleSelect,
  onSelectMany,
  onDeselectAll,
  onOpenDetails,
  onOpenEdit,
  onReviewAssessment,
  onValidateAssessment,
  onSendSingleAssessment,
  onReopenAssessment,
  onDeleteAssessment,
  onBatchValidateSelected,
  onOpenBatchSendConfirm,
  onPrintSummaryReport,
  onDownloadChildPdf,
  onOpenChildCertificates,
  onOpenParentPreview,
}: AdminAssessmentsManagerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssessmentStatusFilterKey>('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [teacherFilter, setTeacherFilter] = useState('all');
  const [specialtyFilter, setSpecialtyFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [groupMode, setGroupMode] = useState<AssessmentGroupMode>('none');
  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = useState(1);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // لوحة تقارير التتبع الجماعي والشهادات لكل طفل (مطوية افتراضياً لمنع ازدحام الصفحة)
  const [showChildReportsPanel, setShowChildReportsPanel] = useState(false);
  const [childReportsPage, setChildReportsPage] = useState(1);

  const activePeriods = useMemo(
    () => periods.filter((p) => !activeYearId || p.schoolYearId === activeYearId),
    [periods, activeYearId]
  );

  const classLevelMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c.levelId])),
    [classes]
  );

  const availableClasses = useMemo(
    () => classes.filter((c) => levelFilter === 'all' || c.levelId === levelFilter),
    [classes, levelFilter]
  );

  // إحصائيات حقيقية غير مكررة لحالات الاستمارات من قاعدة البيانات
  const counts = useMemo(() => {
    let needsAdmin = 0;
    let pendingReview = 0;
    let underReview = 0;
    let validated = 0;
    let sent = 0;
    let sentUnread = 0;
    let draft = 0;
    let complete = 0;
    let incomplete = 0;

    for (const a of assessments) {
      const st = a.validationStatus || 'draft';
      if (st === 'submitted') {
        pendingReview++;
        needsAdmin++;
      } else if (st === 'under_review') {
        underReview++;
        needsAdmin++;
      } else if (st === 'validated') {
        validated++;
      } else if (st === 'sent_to_parent' || st === 'viewed_by_parent') {
        sent++;
        if (st === 'sent_to_parent' && !a.viewedByParentAt) {
          sentUnread++;
        }
      } else {
        draft++;
      }
      if (isAssessmentFormComplete(a)) complete++;
      else incomplete++;
    }

    return {
      all: assessments.length,
      needsAdmin,
      pendingReview,
      underReview,
      validated,
      sent,
      sentUnread,
      draft,
      complete,
      incomplete,
    };
  }, [assessments, isAssessmentFormComplete]);

  const filteredAssessments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assessments.filter((a) => {
      if (periodFilter !== 'all' && a.periodId !== periodFilter) return false;
      if (levelFilter !== 'all') {
        const lvlId = classLevelMap.get(a.classId);
        if (lvlId !== levelFilter) return false;
      }
      if (classFilter !== 'all' && a.classId !== classFilter) return false;
      if (teacherFilter !== 'all' && a.teacherId !== teacherFilter) return false;
      if (specialtyFilter !== 'all' && a.specialty !== specialtyFilter) return false;

      const st = a.validationStatus || 'draft';
      if (statusFilter === 'needs_admin' && st !== 'submitted' && st !== 'under_review') {
        return false;
      }
      if (statusFilter === 'pending_review' && st !== 'submitted') return false;
      if (statusFilter === 'under_review' && st !== 'under_review') return false;
      if (statusFilter === 'validated' && st !== 'validated') return false;
      if (
        statusFilter === 'sent_to_parent' &&
        st !== 'sent_to_parent' &&
        st !== 'viewed_by_parent'
      ) {
        return false;
      }
      if (
        statusFilter === 'sent_unread' &&
        !(st === 'sent_to_parent' && !a.viewedByParentAt)
      ) {
        return false;
      }
      if (statusFilter === 'draft' && st !== 'draft' && st !== 'reopened') return false;
      if (statusFilter === 'complete' && !isAssessmentFormComplete(a)) return false;
      if (statusFilter === 'incomplete' && isAssessmentFormComplete(a)) return false;

      if (q) {
        const hay = `${a.childName} ${a.classCode} ${a.teacherName} ${a.specialty}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    assessments,
    searchQuery,
    periodFilter,
    levelFilter,
    classFilter,
    teacherFilter,
    specialtyFilter,
    statusFilter,
    classLevelMap,
    isAssessmentFormComplete,
  ]);

  useEffect(() => {
    setPage(1);
    setChildReportsPage(1);
  }, [
    searchQuery,
    statusFilter,
    levelFilter,
    classFilter,
    teacherFilter,
    specialtyFilter,
    periodFilter,
    groupMode,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAssessments.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedAssessments = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAssessments.slice(start, start + pageSize);
  }, [filteredAssessments, safePage, pageSize]);

  const groupedAssessments = useMemo(() => {
    if (groupMode === 'none') return [];
    const map = new Map<
      string,
      { key: string; title: string; order: number; items: AssessmentSummaryDto[] }
    >();
    for (const a of filteredAssessments) {
      let key = '';
      let title = '';
      let order = 0;
      if (groupMode === 'status') {
        const b = getWorkflowBucket(a);
        key = b.key;
        title = b.label;
        order = b.order;
      } else if (groupMode === 'level') {
        key = a.levelCode;
        title = `${a.levelNameFr} (${a.levelCode})`;
      } else {
        key = a.classId;
        title = `${a.classCode} — ${a.levelNameFr}`;
      }
      if (!map.has(key)) map.set(key, { key, title, order, items: [] });
      map.get(key)!.items.push(a);
    }
    return Array.from(map.values()).sort((x, y) => x.order - y.order);
  }, [filteredAssessments, groupMode]);

  const selectedEligibleCount = useMemo(
    () =>
      assessments.filter(
        (a) => selectedAssessmentIds.includes(a.id) && isAssessmentEligibleToSend(a)
      ).length,
    [assessments, selectedAssessmentIds, isAssessmentEligibleToSend]
  );

  const readyInFiltered = useMemo(
    () => filteredAssessments.filter(isAssessmentEligibleToSend),
    [filteredAssessments, isAssessmentEligibleToSend]
  );

  const allFilteredSelected =
    filteredAssessments.length > 0 &&
    filteredAssessments.every((a) => selectedAssessmentIds.includes(a.id));

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    levelFilter !== 'all' ||
    classFilter !== 'all' ||
    teacherFilter !== 'all' ||
    specialtyFilter !== 'all' ||
    periodFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setLevelFilter('all');
    setClassFilter('all');
    setTeacherFilter('all');
    setSpecialtyFilter('all');
    setPeriodFilter('all');
    setPage(1);
  };

  // تقارير الأطفال الموحدة (مع البحث والتصفية والترقيم)
  const filteredChildReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return collaborativeReports.filter((r) => {
      if (periodFilter !== 'all' && r.periodId !== periodFilter) return false;
      if (levelFilter !== 'all' && classLevelMap.get(r.classId) !== levelFilter) return false;
      if (classFilter !== 'all' && r.classId !== classFilter) return false;
      if (q && !`${r.childName} ${r.classCode}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [collaborativeReports, periodFilter, levelFilter, classFilter, searchQuery, classLevelMap]);

  const childReportsPerPage = 10;
  const childReportsTotalPages = Math.max(
    1,
    Math.ceil(filteredChildReports.length / childReportsPerPage)
  );
  const safeChildReportsPage = Math.min(childReportsPage, childReportsTotalPages);
  const paginatedChildReports = useMemo(() => {
    const start = (safeChildReportsPage - 1) * childReportsPerPage;
    return filteredChildReports.slice(start, start + childReportsPerPage);
  }, [filteredChildReports, safeChildReportsPage]);

  const workflowCards: Array<{
    key: AssessmentStatusFilterKey;
    label: string;
    sublabel: string;
    count: number;
    icon: typeof ClipboardCheck;
    activeCls: string;
  }> = [
    {
      key: 'needs_admin',
      label: 'تحتاج تدخل الإدارة',
      sublabel: `${counts.pendingReview} تنتظر المراجعة • ${counts.underReview} قيد المصادقة`,
      count: counts.needsAdmin,
      icon: Clock,
      activeCls: 'border-sky-500 bg-sky-50 ring-2 ring-sky-200',
    },
    {
      key: 'validated',
      label: 'مصادق عليها (جاهزة للإرسال)',
      sublabel: 'مكتملة ومعتمدة من الإدارة',
      count: counts.validated,
      icon: ClipboardCheck,
      activeCls: 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200',
    },
    {
      key: 'sent_to_parent',
      label: 'مرسلة إلى ولي الأمر',
      sublabel: 'متاحة في حساب ولي الأمر',
      count: counts.sent,
      icon: Send,
      activeCls: 'border-[#7A1C32] bg-[#FDF2F4] ring-2 ring-[#F5B8C6]',
    },
    {
      key: 'draft',
      label: 'مسودة / قيد الإنجاز',
      sublabel: 'لا تزال لدى المربية أو الأستاذ',
      count: counts.draft,
      icon: FileEdit,
      activeCls: 'border-amber-500 bg-amber-50 ring-2 ring-amber-200',
    },
  ];

  const renderAssessmentsTable = (items: AssessmentSummaryDto[]) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[960px] text-right text-xs">
        <thead className="border-b border-sage-200 bg-sage-50/90 text-emerald-deep">
          <tr>
            <th className="w-10 px-3 py-2.5 text-center">
              <input
                type="checkbox"
                aria-label="تحديد جميع الاستمارات المعروضة"
                checked={
                  items.length > 0 &&
                  items.every((a) => selectedAssessmentIds.includes(a.id))
                }
                onChange={(e) => {
                  if (e.target.checked) {
                    const merged = Array.from(
                      new Set([...selectedAssessmentIds, ...items.map((x) => x.id)])
                    );
                    onSelectMany(merged);
                  } else {
                    const toRemove = new Set(items.map((x) => x.id));
                    onSelectMany(
                      selectedAssessmentIds.filter((id) => !toRemove.has(id))
                    );
                  }
                }}
                className="h-4 w-4 cursor-pointer rounded border-sage-300 accent-emerald-brand"
              />
            </th>
            <th className="px-3 py-2.5 font-semibold">الطفل والقسم</th>
            <th className="px-3 py-2.5 font-semibold">التخصص والفترة</th>
            <th className="px-3 py-2.5 font-semibold">المربية / الأستاذ</th>
            <th className="px-3 py-2.5 font-semibold">نسبة الاكتمال</th>
            <th className="px-3 py-2.5 font-semibold">المرحلة الحالية</th>
            <th className="px-3 py-2.5 font-semibold">الإجراءات (مراجعة • مصادقة • إرسال)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sage-100">
          {items.map((a) => {
            const vMeta = getValidationStatusMeta(a.validationStatus);
            const isRowBusy = busyActionId === a.id;
            const isSelected = selectedAssessmentIds.includes(a.id);
            const isFull = isAssessmentFormComplete(a);
            const eligibleToSend = isAssessmentEligibleToSend(a);
            const ineligibleReason = getAssessmentIneligibleReason(a);
            const st = a.validationStatus || 'draft';
            const isSent = st === 'sent_to_parent' || st === 'viewed_by_parent';
            const pct = a.formCompletionPercent ?? 0;

            return (
              <tr
                key={a.id}
                className={isSelected ? 'bg-emerald-soft/35' : 'hover:bg-ivory/60'}
              >
                <td className="px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    aria-label={`تحديد استمارة ${a.childName}`}
                    checked={isSelected}
                    onChange={() => onToggleSelect(a.id)}
                    className="h-4 w-4 cursor-pointer rounded border-sage-300 accent-emerald-brand"
                  />
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-bold text-emerald-deep">{a.childName}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                    <span className="rounded bg-gold-soft px-1.5 py-0.5 font-mono font-bold text-gold-dark">
                      {a.classCode}
                    </span>
                    <span className="text-slate-500">{a.levelCode}</span>
                    {a.hasLinkedParent === false && (
                      <span className="font-semibold text-red-600">• بدون حساب ولي أمر</span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-bold text-slate-800">{a.specialty}</div>
                  <div className="text-[11px] text-slate-500" dir="ltr">
                    {a.periodNameFr}
                  </div>
                </td>
                <td className="px-3 py-2.5 font-medium text-slate-700">{a.teacherName}</td>
                <td className="px-3 py-2.5">
                  <div className="w-36 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className={isFull ? 'text-[#15803d]' : 'text-[#c2410c]'}>
                        {isFull ? 'مكتملة' : 'غير مكتملة'}
                      </span>
                      <span className="tabular-nums text-emerald-deep">{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-sage-100">
                      <div
                        className={`h-full rounded-full ${
                          isFull ? 'bg-[#15803d]' : 'bg-[#ea580c]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {a.completedPartsCount ?? 0}/{a.totalAssignedParts ?? 0} أجزاء مكتملة
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${vMeta.badgeClass}`}
                  >
                    {vMeta.labelAr}
                  </span>
                  {a.sentToParentAt && (
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      أُرسلت: {new Date(a.sentToParentAt).toLocaleDateString('ar-MA')}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* أدوات المعاينة والتعديل */}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenDetails(a)}
                      title="معاينة محتوى الاستمارة"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    {onOpenParentPreview && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onOpenParentPreview(a.childId, a.periodId)}
                        className="border-[#5B21B6]/35 bg-[#F3E8FF]/60 text-[#4C1D95] hover:bg-[#F3E8FF]"
                        title="معاينة التقرير والشهادات والرادار كما يراها ولي الأمر بالضبط"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>عرض ولي الأمر</span>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isRowBusy}
                      onClick={() => onOpenEdit(a)}
                      title="تعديل ملاحظات الاستمارة"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-emerald-deep" />
                    </Button>

                    {/* المرحلة 1: المراجعة الإدارية */}
                    {st === 'submitted' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isRowBusy}
                        onClick={() => void onReviewAssessment(a)}
                        className="border-indigo-300 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100"
                        title="تسجيل بدء/إتمام مراجعة الإدارة للاستمارة"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>مراجعة</span>
                      </Button>
                    )}

                    {/* المرحلة 2: المصادقة الإدارية النهائية */}
                    {!isSent && st !== 'validated' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isRowBusy}
                        onClick={() => void onValidateAssessment(a)}
                        className={
                          isFull
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'opacity-60'
                        }
                        title={
                          !isFull
                            ? `لا يمكن المصادقة قبل اكتمال 100% (الحالي: ${pct}%)`
                            : 'المصادقة النهائية على الاستمارة'
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>مصادقة</span>
                      </Button>
                    )}

                    {/* المرحلة 3: الإرسال إلى ولي الأمر */}
                    {!isSent && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={isRowBusy}
                        className={!eligibleToSend ? 'opacity-60' : ''}
                        onClick={() => void onSendSingleAssessment(a)}
                        title={ineligibleReason || 'إرسال الاستمارة المصادق عليها إلى ولي الأمر'}
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>إرسال لولي الأمر</span>
                      </Button>
                    )}

                    {/* إشعار أو تذكير ولي الأمر عبر الواتساب بعد الإرسال */}
                    {isSent && (
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          !a.viewedByParentAt
                            ? `السلام عليكم ورحمة الله،\nتذكير لطيف من إدارة مؤسسة السنابل للتربية والتعليم الأولي: استمارة تقييم مكتسبات طفلكم (${a.childName} — ${a.classCode}) للفترة (${a.periodNameAr || a.periodNameFr}) والشهادة التقديرية متاحتان الآن في فضاء ولي الأمر بانتظار اطلاعكم.\n\nPetit rappel : la fiche d'évaluation et le certificat de votre enfant (${a.childName} - ${a.classCode}) vous attendent sur votre espace parent :\n${typeof window !== 'undefined' ? window.location.origin : ''}`
                            : `السلام عليكم ورحمة الله،\nتُخبركم إدارة مؤسسة السنابل للتربية والتعليم الأولي بأن استمارة تقييم مكتسبات طفلكم (${a.childName} — ${a.classCode}) للفترة (${a.periodNameAr || a.periodNameFr}) والشهادة التقديرية الخاصة به أصبحتا متاحتين الآن في فضاء ولي الأمر.\n\nBonjour, la fiche d'évaluation et le certificat de votre enfant (${a.childName} - ${a.classCode}) sont désormais disponibles sur votre espace parent :\n${typeof window !== 'undefined' ? window.location.origin : ''}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#86efac] bg-[#f0fdf4] px-2.5 text-xs font-bold text-[#15803d] transition hover:bg-[#dcfce7]"
                        title={
                          !a.viewedByParentAt
                            ? 'إرسال تذكير لطيف لولي الأمر عبر الواتساب (لم يطّلع عليها بعد)'
                            : 'إرسال إشعار جاهز لولي الأمر عبر الواتساب'
                        }
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>{!a.viewedByParentAt ? 'تذكير واتساب' : 'واتساب'}</span>
                      </a>
                    )}

                    {/* إعادة الفتح والحذف */}
                    {(st === 'validated' || st === 'under_review' || isSent) && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isRowBusy}
                        onClick={() => void onReopenAssessment(a)}
                        title="إعادة فتح الاستمارة للتعديل"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                      disabled={isRowBusy}
                      onClick={() => void onDeleteAssessment(a)}
                      title="حذف الاستمارة"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* بطاقات المراحل الأربع الواضحة لسير عمل الاستمارات (بدون تكرار الاستمارة في أكثر من مرحلة) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {workflowCards.map((c) => {
          const Icon = c.icon;
          const active = statusFilter === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setStatusFilter(active ? 'all' : c.key)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-right transition ${
                active
                  ? c.activeCls
                  : 'border-sage-200 bg-white hover:border-sage-300 hover:bg-sage-50/40'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-emerald-deep">{c.label}</div>
                <div className="mt-0.5 text-[10px] text-slate-500">{c.sublabel}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-xl font-black tabular-nums text-emerald-deep">
                  {c.count}
                </span>
                <Icon className="h-4 w-4 text-slate-400" />
              </div>
            </button>
          );
        })}
      </div>

      {/* بطاقة إدارة الاستمارات الرئيسية */}
      <Card>
        <div className="space-y-3 border-b border-sage-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
                <Filter className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-emerald-deep">
                  إدارة الاستمارات وإرسالها إلى أولياء الأمور ({filteredAssessments.length} من أصل{' '}
                  {assessments.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  مسار واضح: <strong>1. مراجعة</strong> ← <strong>2. مصادقة (عند 100%)</strong> ←{' '}
                  <strong>3. إرسال إلى ولي الأمر</strong>.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {counts.sentUnread > 0 && (
                <Button
                  size="sm"
                  variant={statusFilter === 'sent_unread' ? 'primary' : 'outline'}
                  onClick={() =>
                    setStatusFilter((prev) =>
                      prev === 'sent_unread' ? 'all' : 'sent_unread'
                    )
                  }
                  className={
                    statusFilter === 'sent_unread'
                      ? ''
                      : 'border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100'
                  }
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>لم يطّلع عليها ولي الأمر ({counts.sentUnread})</span>
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => onPrintSummaryReport(filteredAssessments)}
                disabled={filteredAssessments.length === 0}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>تقرير PDF</span>
              </Button>
            </div>
          </div>

          {/* قوائم التصفية والبحث المنسدلة */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="البحث باسم الطفل أو المربية..."
                className="h-9 w-full rounded-xl border border-sage-200 bg-ivory/40 pr-9 pl-3 text-xs font-medium text-slate-800 focus:border-emerald-brand focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as AssessmentStatusFilterKey)
              }
              className="h-9 rounded-xl border border-emerald-brand/40 bg-emerald-soft/30 px-2.5 text-xs font-bold text-emerald-deep"
            >
              <option value="all">جميع الاستمارات ({counts.all})</option>
              <option value="needs_admin">تحتاج تدخل الإدارة ({counts.needsAdmin})</option>
              <option value="pending_review">تنتظر مراجعة الإدارة ({counts.pendingReview})</option>
              <option value="under_review">تمت مراجعتها ({counts.underReview})</option>
              <option value="validated">مصادق عليها وجاهزة للإرسال ({counts.validated})</option>
              <option value="sent_to_parent">مرسلة إلى أولياء الأمور ({counts.sent})</option>
              <option value="sent_unread">لم يطّلع عليها ولي الأمر بعد ({counts.sentUnread})</option>
              <option value="draft">مسودة / قيد الإنجاز ({counts.draft})</option>
              <option value="complete">الاستمارات المكتملة 100% ({counts.complete})</option>
              <option value="incomplete">الاستمارات غير المكتملة ({counts.incomplete})</option>
            </select>

            <select
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value);
                setClassFilter('all');
              }}
              className="h-9 rounded-xl border border-sage-200 bg-white px-2.5 text-xs font-semibold text-emerald-deep"
            >
              <option value="all">كل المستويات</option>
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} — {l.nameFr}
                </option>
              ))}
            </select>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="h-9 rounded-xl border border-sage-200 bg-white px-2.5 text-xs font-semibold text-emerald-deep"
            >
              <option value="all">كل الأقسام</option>
              {availableClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>

            <select
              value={teacherFilter}
              onChange={(e) => setTeacherFilter(e.target.value)}
              className="h-9 rounded-xl border border-sage-200 bg-white px-2.5 text-xs font-semibold text-emerald-deep"
            >
              <option value="all">كل المربيات والأساتذة</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="h-8 rounded-lg border border-sage-200 bg-white px-2 text-xs"
              >
                <option value="all">كل الفترات</option>
                {activePeriods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nameFr}
                  </option>
                ))}
              </select>

              <select
                value={specialtyFilter}
                onChange={(e) => setSpecialtyFilter(e.target.value)}
                className="h-8 rounded-lg border border-sage-200 bg-white px-2 text-xs"
              >
                <option value="all">كل التخصصات</option>
                {SPECIALTIES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code}
                  </option>
                ))}
              </select>

              <select
                value={groupMode}
                onChange={(e) => setGroupMode(e.target.value as AssessmentGroupMode)}
                className="h-8 rounded-lg border border-sage-200 bg-sage-50/70 px-2.5 text-xs font-bold text-emerald-deep"
              >
                <option value="none">قائمة مقسّمة إلى صفحات</option>
                <option value="status">تجميع حسب الحالة (قابل للطيّ)</option>
                <option value="class">تجميع حسب القسم (قابل للطيّ)</option>
                <option value="level">تجميع حسب المستوى (قابل للطيّ)</option>
              </select>

              {groupMode === 'none' && (
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="h-8 rounded-lg border border-sage-200 bg-white px-2 text-xs"
                >
                  <option value={10}>10 / صفحة</option>
                  <option value={15}>15 / صفحة</option>
                  <option value={25}>25 / صفحة</option>
                </select>
              )}
            </div>

            {hasActiveFilters && (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>مسح التصفيات</span>
              </Button>
            )}
          </div>
        </div>

        {/* شريط التحديد الجماعي والإرسال إلى أولياء الأمور */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-sage-200 bg-sage-50/60 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                allFilteredSelected
                  ? onDeselectAll()
                  : onSelectMany(filteredAssessments.map((a) => a.id))
              }
              disabled={filteredAssessments.length === 0}
            >
              <CheckSquare className="h-3.5 w-3.5 text-emerald-brand" />
              <span>تحديد الكل ({filteredAssessments.length})</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onSelectMany(readyInFiltered.map((a) => a.id))}
              disabled={readyInFiltered.length === 0}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              <span>تحديد الجاهزة للإرسال ({readyInFiltered.length})</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onDeselectAll}
              disabled={selectedAssessmentIds.length === 0}
            >
              <Square className="h-3.5 w-3.5 text-slate-500" />
              <span>إلغاء التحديد</span>
            </Button>
            <span className="rounded-full border border-emerald-brand/30 bg-white px-2.5 py-0.5 text-xs font-bold text-emerald-deep">
              المحددة: {selectedAssessmentIds.length}
              {selectedAssessmentIds.length > 0 && (
                <span className="mr-1 text-[11px] text-emerald-brand">
                  (جاهزة: {selectedEligibleCount})
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={selectedAssessmentIds.length === 0 || sendingBatch}
              onClick={() => void onBatchValidateSelected()}
              className="border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>مصادقة على المحددة</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={selectedAssessmentIds.length === 0 || sendingBatch}
              onClick={onOpenBatchSendConfirm}
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                إرسال إلى ولي الأمر
                {selectedEligibleCount > 0 ? ` (${selectedEligibleCount})` : ''}
              </span>
            </Button>
          </div>
        </div>

        {/* جسم القائمة: مقسّم إلى صفحات أو مجمّع قابل للطيّ */}
        {filteredAssessments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            لا توجد استمارات مطابقة لمعايير التصفية الحالية.
          </div>
        ) : groupMode === 'none' ? (
          <>
            {renderAssessmentsTable(paginatedAssessments)}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sage-200 bg-sage-50/50 px-4 py-3 text-xs">
              <span className="font-semibold text-slate-600">
                عرض {(safePage - 1) * pageSize + 1} –{' '}
                {Math.min(safePage * pageSize, filteredAssessments.length)} من أصل{' '}
                <strong className="text-emerald-deep">{filteredAssessments.length}</strong> استمارة
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span>السابق</span>
                </Button>
                <span className="rounded-lg border border-sage-200 bg-white px-3 py-1 font-bold tabular-nums text-emerald-deep">
                  صفحة {safePage} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <span>التالي</span>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="divide-y divide-sage-200">
            {groupedAssessments.map((grp) => {
              const isOpen = Boolean(expandedGroups[grp.key]);
              return (
                <div key={grp.key}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGroups((prev) => ({ ...prev, [grp.key]: !prev[grp.key] }))
                    }
                    className="flex w-full cursor-pointer items-center justify-between bg-white px-4 py-3 text-right transition hover:bg-sage-50/60"
                  >
                    <div className="flex items-center gap-2">
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-emerald-brand" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-emerald-brand" />
                      )}
                      <span className="text-xs font-extrabold text-emerald-deep">
                        {grp.title}
                      </span>
                    </div>
                    <span className="rounded-full border border-sage-200 bg-sage-50 px-2.5 py-0.5 text-xs font-bold text-emerald-deep">
                      {grp.items.length} استمارة
                    </span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-sage-100">
                      {renderAssessmentsTable(grp.items)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* قسم قابل للطيّ لتقارير PDF الموحدة والشهادات التقديرية لكل طفل (دون تكرار الاستمارات أو إطالة الصفحة) */}
      <Card className="overflow-hidden">
        <button
          type="button"
          onClick={() => setShowChildReportsPanel((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 bg-white px-4 py-3.5 text-right transition hover:bg-sage-50/60"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#7A1C32]">
              {showChildReportsPanel ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
            <div>
              <div className="text-xs font-extrabold text-emerald-deep sm:text-sm">
                التقارير الموحدة والشهادات التقديرية لكل طفل ({filteredChildReports.length})
              </div>
              <div className="text-[11px] text-slate-500">
                اضغط للفتح أو الطيّ: معاينة تقدّم جميع الأساتذة لكل طفل وتنزيل تقرير PDF أو الشهادات التقديرية.
              </div>
            </div>
          </div>
          <span className="rounded-full border border-sage-200 bg-sage-50 px-3 py-1 text-xs font-bold text-emerald-deep">
            {showChildReportsPanel ? 'إخفاء' : 'إظهار'}
          </span>
        </button>

        {showChildReportsPanel && (
          <div className="border-t border-sage-200">
            {filteredChildReports.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                لا توجد تقارير موحدة مطابقة للتصفية الحالية.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-right text-xs">
                    <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">الطفل</th>
                        <th className="px-4 py-2.5 font-semibold">الفترة</th>
                        <th className="px-4 py-2.5 font-semibold">الاكتمال</th>
                        <th className="px-4 py-2.5 font-semibold">تقرير PDF والشهادات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-100">
                      {paginatedChildReports.map((r) => {
                        const pct = r.completionPercent ?? 0;
                        const isComplete = Boolean(r.isFormComplete && pct === 100);
                        return (
                          <tr key={`${r.childId}_${r.periodId}`} className="hover:bg-ivory/50">
                            <td className="px-4 py-2.5">
                              <div className="font-bold text-emerald-deep">{r.childName}</div>
                              <div className="text-[11px] text-slate-500" dir="ltr">
                                {r.classCode} • {r.levelCode}
                              </div>
                            </td>
                            <td className="px-4 py-2.5" dir="ltr">
                              {r.periodNameFr}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-24 overflow-hidden rounded-full bg-sage-100">
                                  <div
                                    className={`h-full rounded-full ${
                                      isComplete ? 'bg-[#15803d]' : 'bg-[#ea580c]'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="text-[11px] font-bold tabular-nums text-emerald-deep">
                                  {pct}% ({r.completedCount}/{r.totalAssignedCount})
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => onDownloadChildPdf(r.childId, r.periodId)}
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>PDF</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => onOpenChildCertificates(r.childId, r.periodId)}
                                >
                                  <Award className="h-3.5 w-3.5 text-[#7A1C32]" />
                                  <span>الشهادات</span>
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {childReportsTotalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-sage-200 bg-sage-50/50 px-4 py-2.5 text-xs">
                    <span className="text-slate-600">
                      صفحة {safeChildReportsPage} / {childReportsTotalPages} ({filteredChildReports.length} تقرير)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={safeChildReportsPage <= 1}
                        onClick={() => setChildReportsPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                        السابق
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={safeChildReportsPage >= childReportsTotalPages}
                        onClick={() =>
                          setChildReportsPage((p) => Math.min(childReportsTotalPages, p + 1))
                        }
                      >
                        التالي
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
