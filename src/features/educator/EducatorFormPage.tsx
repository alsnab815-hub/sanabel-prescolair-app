import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Edit3,
  GraduationCap,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import { useAuth } from '../../application/AuthContext';
import { useSyncStatus } from '../../application/useSyncStatus';
import {
  getValidationStatusMeta,
  SPECIALTIES,
  type ChildAbsenceSummaryDto,
  type EvaluationStatus,
  type Specialty,
  type TeacherFormProgressSummaryDto,
  type TeacherWorkspaceResponse,
  type ValidationStatus,
} from '../../domain/officialTypes';
import { SyncStatusBadge } from '../../components/ui/SyncStatusBadge';
import {
  getLocalizedScaleOptions,
  getSpecialtyLocale,
  pickDomainTitle,
  pickSkillTitle,
} from '../../domain/specialtyLocale';
import { Button } from '../../components/ui/Primitives';
import { SignaturePadCard } from './SignaturePadCard';
import { EducatorLessonPlansPanel } from './EducatorLessonPlansPanel';
import { EducatorAbsencesPanel } from './EducatorAbsencesPanel';
import { ChildAbsenceSummaryCard } from '../../components/ui/ChildAbsenceSummaryCard';
import { UpcomingBirthdaysCard } from '../../components/ui/UpcomingBirthdaysCard';
import { AnnouncementsBanner } from '../announcements/AnnouncementsBanner';

interface LoadedAssessmentResponse {
  assessment: {
    id: string;
    childId: string;
    periodId: string;
    specialty: Specialty;
    generalNotes: string;
    difficulties: string;
    supportNeeded: string;
    recommendations: string;
    shareWithParent: boolean;
    validationStatus?: ValidationStatus;
    validatedAt?: string | null;
    submittedAt?: string | null;
    version?: number;
    updatedAt: string;
    teacherSignatureDataUrl?: string | null;
    teacherSignedAt?: string | null;
    teacherSignedBy?: string | null;
  } | null;
  results: Record<string, EvaluationStatus>;
  formProgress?: TeacherFormProgressSummaryDto;
  absenceSummary?: ChildAbsenceSummaryDto | null;
}

export function EducatorFormPage() {
  const { notify, institution } = useAuth();
  const [educatorMode, setEducatorMode] = useState<'assessments' | 'absences' | 'lesson_plans'>('assessments');
  const [workspace, setWorkspace] = useState<TeacherWorkspaceResponse | null>(
    null
  );
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [selectedLevelFilter, setSelectedLevelFilter] = useState<string>('all');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [childSearchQuery, setChildSearchQuery] = useState<string>('');
  const [childStatusFilter, setChildStatusFilter] = useState<
    'all' | 'remaining' | 'not_evaluated' | 'draft' | 'evaluated'
  >('all');
  const [childrenListCollapsed, setChildrenListCollapsed] = useState(false);
  const [showUnassessedSkillsOnly, setShowUnassessedSkillsOnly] = useState(false);
  const [showClassWeakSkills, setShowClassWeakSkills] = useState(false);
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [selectedSpecialty, setSelectedSpecialty] = useState<Specialty | ''>('');
  const formSectionRef = useRef<HTMLDivElement | null>(null);

  const [results, setResults] = useState<Record<string, EvaluationStatus>>({});
  const [generalNotes, setGeneralNotes] = useState('');
  const [difficulties, setDifficulties] = useState('');
  const [supportNeeded, setSupportNeeded] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [shareWithParent, setShareWithParent] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [assessmentId, setAssessmentId] = useState<string | null>(null);
  const [validationStatus, setValidationStatus] = useState<ValidationStatus>('draft');
  const [assessmentVersion, setAssessmentVersion] = useState<number | null>(null);
  const [formProgress, setFormProgress] = useState<TeacherFormProgressSummaryDto | null>(null);
  const [absenceSummary, setAbsenceSummary] = useState<ChildAbsenceSummaryDto | null>(null);
  const [teacherSignatureDataUrl, setTeacherSignatureDataUrl] = useState<string | null>(null);
  const [teacherSignedAt, setTeacherSignedAt] = useState<string | null>(null);
  const [savingSignature, setSavingSignature] = useState(false);

  const [loadingForm, setLoadingForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<
    'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'offline'
  >('idle');
  const [autoSaveError, setAutoSaveError] = useState<string | null>(null);
  const [dirtyVersion, setDirtyVersion] = useState(0);
  const [showMissingDetails, setShowMissingDetails] = useState(false);
  const autoSaveInFlightRef = useRef(false);
  const latestPayloadRef = useRef<{
    childId: string;
    periodId: string;
    specialty: Specialty | '';
    results: Record<string, EvaluationStatus>;
    generalNotes: string;
    difficulties: string;
    supportNeeded: string;
    recommendations: string;
    shareWithParent: boolean;
    assessmentVersion: number | null;
    isLockedValidated: boolean;
  } | null>(null);
  const [saveBanner, setSaveBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadWorkspace = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setLoadingWorkspace(true);
        setWorkspaceError(null);
      }
      const data = await apiRequest<TeacherWorkspaceResponse>(
        '/api/teacher/workspace'
      );
      setWorkspace(data);
      setWorkspaceError(null);

      if (data.children.length > 0) {
        setSelectedChildId((prev) =>
          prev && data.children.some((c) => c.id === prev)
            ? prev
            : data.children[0].id
        );
      } else {
        setSelectedChildId('');
      }

      if (data.periods.length > 0) {
        setSelectedPeriodId((prev) =>
          prev && data.periods.some((p) => p.id === prev)
            ? prev
            : data.periods[0].id
        );
      }
    } catch (err) {
      if (!silent) {
        setWorkspaceError(
          err instanceof Error ? err.message : 'Unable to load workspace.'
        );
      }
    } finally {
      if (!silent) {
        setLoadingWorkspace(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadWorkspace(false);
  }, [loadWorkspace]);

  const { syncState, lastSyncedAt, syncNow } = useSyncStatus(
    () => loadWorkspace(true),
    {
      intervalMs: 60_000,
      minFocusGapMs: 30_000,
    }
  );

  const isLockedValidated =
    validationStatus === 'submitted' ||
    validationStatus === 'under_review' ||
    validationStatus === 'validated' ||
    validationStatus === 'sent_to_parent' ||
    validationStatus === 'viewed_by_parent';

  // حماية المربية من إغلاق الصفحة بالخطأ أثناء وجود تعديلات لم تُحفظ بعد
  useEffect(() => {
    if (isLockedValidated || dirtyVersion <= 0 || autoSaveState === 'saved') return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isLockedValidated, dirtyVersion, autoSaveState]);
  const validationMeta = getValidationStatusMeta(validationStatus);

  const assignedLevelsList = useMemo(() => {
    if (!workspace) return [];
    const map = new Map<
      string,
      { levelId: string; levelCode: string; levelNameFr: string; levelNameAr: string }
    >();
    for (const a of workspace.assignments) {
      if (!map.has(a.levelId)) {
        map.set(a.levelId, {
          levelId: a.levelId,
          levelCode: a.levelCode,
          levelNameFr: a.levelNameFr,
          levelNameAr: a.levelNameAr,
        });
      }
    }
    return Array.from(map.values());
  }, [workspace]);

  const assignedClassesList = useMemo(() => {
    if (!workspace) return [];
    const map = new Map<
      string,
      { classId: string; classCode: string; levelId: string; levelCode: string; levelNameFr: string }
    >();
    for (const a of workspace.assignments) {
      if (!map.has(a.classId)) {
        map.set(a.classId, {
          classId: a.classId,
          classCode: a.classCode,
          levelId: a.levelId,
          levelCode: a.levelCode,
          levelNameFr: a.levelNameFr,
        });
      }
    }
    return Array.from(map.values());
  }, [workspace]);

  const classesForSelectedLevel = useMemo(
    () =>
      assignedClassesList.filter(
        (c) => selectedLevelFilter === 'all' || c.levelId === selectedLevelFilter
      ),
    [assignedClassesList, selectedLevelFilter]
  );

  // عدد المهارات المطلوبة لكل (مستوى + تخصص) لحساب حالة كل طفل بدقة حقيقية دون تخمين
  const requiredSkillCountByLevelSpec = useMemo(() => {
    const map = new Map<string, number>();
    if (!workspace) return map;
    for (const d of workspace.domains) {
      const skills = (d.subdomains || []).flatMap((sd) => sd.skills || []);
      for (const sk of skills) {
        for (const lvl of sk.targetLevels || []) {
          const key = `${lvl}::${d.specialty}`;
          map.set(key, (map.get(key) || 0) + 1);
        }
      }
    }
    return map;
  }, [workspace]);

  // خريطة حالة كل طفل بالنسبة لهذا المربي وتخصصه والدورة المختارة فقط (استقلالية تامة بين المربين)
  const childEvalStatusMap = useMemo(() => {
    const map = new Map<
      string,
      {
        state: 'not_evaluated' | 'draft' | 'evaluated';
        percent: number;
        validationStatus: ValidationStatus | null;
        assessmentId: string | null;
      }
    >();
    if (!workspace || !selectedPeriodId) return map;

    for (const ch of workspace.children) {
      const sp: Specialty | '' =
        selectedSpecialty && (ch.allowedSpecialties || []).includes(selectedSpecialty)
          ? selectedSpecialty
          : (ch.allowedSpecialties || [])[0] || '';
      if (!sp) {
        map.set(ch.id, { state: 'not_evaluated', percent: 0, validationStatus: null, assessmentId: null });
        continue;
      }
      const saved = workspace.savedAssessments.find(
        (a) => a.childId === ch.id && a.periodId === selectedPeriodId && a.specialty === sp
      );
      if (!saved) {
        map.set(ch.id, { state: 'not_evaluated', percent: 0, validationStatus: null, assessmentId: null });
        continue;
      }
      const reqCount = requiredSkillCountByLevelSpec.get(`${ch.levelCode}::${sp}`) || 0;
      const evalCount = saved.evaluatedCount || 0;
      const st = saved.validationStatus || 'draft';
      const isFinalized =
        st === 'submitted' ||
        st === 'under_review' ||
        st === 'validated' ||
        st === 'sent_to_parent' ||
        st === 'viewed_by_parent';
      const isFullyFilled = reqCount > 0 && evalCount >= reqCount;
      const pct =
        isFullyFilled || isFinalized
          ? 100
          : reqCount > 0
            ? Math.min(99, Math.round((evalCount / reqCount) * 100))
            : 0;

      map.set(ch.id, {
        state: isFinalized || isFullyFilled ? 'evaluated' : 'draft',
        percent: pct,
        validationStatus: st,
        assessmentId: saved.id,
      });
    }
    return map;
  }, [workspace, selectedPeriodId, selectedSpecialty, requiredSkillCountByLevelSpec]);

  const filteredChildrenList = useMemo(() => {
    if (!workspace) return [];
    const q = childSearchQuery.trim().toLowerCase();
    return workspace.children.filter((ch) => {
      if (selectedLevelFilter !== 'all' && ch.levelId !== selectedLevelFilter) return false;
      if (selectedClassFilter !== 'all' && ch.classId !== selectedClassFilter) return false;
      if (childStatusFilter !== 'all') {
        const st = childEvalStatusMap.get(ch.id)?.state || 'not_evaluated';
        if (childStatusFilter === 'remaining') {
          if (st === 'evaluated') return false;
        } else if (st !== childStatusFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${ch.fullName} ${ch.classCode} ${ch.levelCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    workspace,
    selectedLevelFilter,
    selectedClassFilter,
    childStatusFilter,
    childSearchQuery,
    childEvalStatusMap,
  ]);

  const workspaceKpis = useMemo(() => {
    if (!workspace) return { total: 0, evaluated: 0, draft: 0, notEvaluated: 0 };
    let evaluated = 0;
    let draft = 0;
    let notEvaluated = 0;
    for (const ch of workspace.children) {
      if (selectedLevelFilter !== 'all' && ch.levelId !== selectedLevelFilter) continue;
      if (selectedClassFilter !== 'all' && ch.classId !== selectedClassFilter) continue;
      const st = childEvalStatusMap.get(ch.id)?.state || 'not_evaluated';
      if (st === 'evaluated') evaluated++;
      else if (st === 'draft') draft++;
      else notEvaluated++;
    }
    return {
      total: evaluated + draft + notEvaluated,
      evaluated,
      draft,
      notEvaluated,
    };
  }, [workspace, selectedLevelFilter, selectedClassFilter, childEvalStatusMap]);

  // شريط إنجاز مرئي لكل قسم مسند للمربية
  const perClassProgress = useMemo(() => {
    if (!workspace) return [];
    return assignedClassesList.map((cls) => {
      const kids = workspace.children.filter((c) => c.classId === cls.classId);
      let done = 0;
      for (const ch of kids) {
        if (childEvalStatusMap.get(ch.id)?.state === 'evaluated') done++;
      }
      const pct = kids.length > 0 ? Math.round((done / kids.length) * 100) : 0;
      return { ...cls, total: kids.length, done, pct };
    });
  }, [workspace, assignedClassesList, childEvalStatusMap]);

  // أبرز 3 مهارات تحتاج دعماً جماعياً في القسم المختار (من النتائج الفعلية)
  const topWeakSkillsForScope = useMemo(() => {
    const raw = workspace?.weakSkillsSummary ?? [];
    const filtered = raw.filter(
      (w) =>
        (!selectedPeriodId || w.periodId === selectedPeriodId) &&
        (selectedClassFilter === 'all' || w.classId === selectedClassFilter)
    );
    const agg = new Map<
      string,
      { skillId: string; skillTitle: string; domainTitle: string; count: number }
    >();
    for (const item of filtered) {
      const prev = agg.get(item.skillId);
      if (prev) prev.count += item.notAcquiredCount;
      else
        agg.set(item.skillId, {
          skillId: item.skillId,
          skillTitle: item.skillTitle,
          domainTitle: item.domainTitle,
          count: item.notAcquiredCount,
        });
    }
    return Array.from(agg.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [workspace?.weakSkillsSummary, selectedPeriodId, selectedClassFilter]);

  // إحصاء مردودية التدريس الفعلية (نسبة إتقان الأطفال مقابل المهارات غير المكتسبة في أقسام المربية)
  const teachingMasteryInScope = useMemo(() => {
    const rows = (workspace?.teachingMasterySummary ?? []).filter(
      (r) =>
        (!selectedPeriodId || r.periodId === selectedPeriodId) &&
        (selectedClassFilter === 'all' || r.classId === selectedClassFilter)
    );
    let totalEvaluated = 0;
    let acquiredCount = 0;
    let inProgressCount = 0;
    let notAcquiredCount = 0;
    for (const r of rows) {
      totalEvaluated += r.totalEvaluated;
      acquiredCount += r.acquiredCount;
      inProgressCount += r.inProgressCount;
      notAcquiredCount += r.notAcquiredCount;
    }
    const acquiredPct =
      totalEvaluated > 0 ? Math.round((acquiredCount / totalEvaluated) * 100) : 0;
    const inProgressPct =
      totalEvaluated > 0 ? Math.round((inProgressCount / totalEvaluated) * 100) : 0;
    const notAcquiredPct =
      totalEvaluated > 0 ? Math.round((notAcquiredCount / totalEvaluated) * 100) : 0;
    return {
      totalEvaluated,
      acquiredCount,
      inProgressCount,
      notAcquiredCount,
      acquiredPct,
      inProgressPct,
      notAcquiredPct,
    };
  }, [workspace?.teachingMasterySummary, selectedPeriodId, selectedClassFilter]);

  // رسالة تقييمية ومحاسبية تلقائية تقيس مردودية تدريس الأطفال بناءً على المجالات المتقنة وغير المكتسبة
  const educatorPerformanceBanner = useMemo(() => {
    if (!workspace || teachingMasteryInScope.totalEvaluated === 0) return null;
    const {
      totalEvaluated,
      acquiredCount,
      notAcquiredCount,
      acquiredPct,
      inProgressPct,
      notAcquiredPct,
    } = teachingMasteryInScope;
    const weakDomNames = Array.from(
      new Set(topWeakSkillsForScope.map((w) => w.domainTitle).filter(Boolean))
    ).slice(0, 2);
    const weakNote =
      weakDomNames.length > 0 ? ` أبرزها في (${weakDomNames.join('، ')})` : '';

    if (acquiredPct < 50 || notAcquiredPct >= 35) {
      return {
        tone: 'urgent' as const,
        title: `تنبيه تقييمي ومحاسبي لمردودية التدريس — نسبة إتقان الأطفال: ${acquiredPct}%`,
        message: `تعكس نتائج أطفال أقسامك وجود تقصير تربوي يحتاج إلى تدخل عاجل: نسبة المكتسب هي ${acquiredPct}% فقط (${acquiredCount} من ${totalEvaluated} مهارة)، مقابل ${notAcquiredPct}% مهارات غير مكتسبة (${notAcquiredCount} مهارة)${weakNote}. يُرجى مراجعة منهجية التدريس وتكثيف حصص الدعم التربوي لمعالجة هذه التعثرات ورفع مستوى الأطفال.`,
      };
    }
    if (acquiredPct < 75) {
      return {
        tone: 'warning' as const,
        title: `متابعة مردودية التدريس والتحصيل — نسبة إتقان الأطفال: ${acquiredPct}%`,
        message: `بلغت نسبة إتقان أطفال أقسامك ${acquiredPct}%، بينما ما تزال ${inProgressPct}% في طور الاكتساب و${notAcquiredPct}% غير مكتسبة (${notAcquiredCount} مهارة)${weakNote}. يُنصح بتقوية الأنشطة التطبيقية والمراجعة الجماعية في هذه المجالات لرفع مردودية التعلم.`,
      };
    }
    if (notAcquiredCount > 0) {
      return {
        tone: 'support' as const,
        title: `مردودية تدريس جيدة (${acquiredPct}%) — مع نقاط محدودة للدعم`,
        message: `مجهود تربوي مشرّف يعكس جودة تدريسِك: أتقن أطفال أقسامك ${acquiredPct}% من المهارات (${acquiredCount} من ${totalEvaluated}). مع ذلك تبقى ${notAcquiredCount} مهارة غير مكتسبة${weakNote} تستحق التفاتة دعم مركّزة لتحقيق التميّز الكامل.`,
      };
    }
    return {
      tone: 'excellent' as const,
      title: `تقدير لمردودية التدريس المتميزة — نسبة إتقان الأطفال: ${acquiredPct}%`,
      message: `عمل تربوي رائع يعكس إتقانكِ وتفانيكِ في تدريس الأطفال! حقق أطفال أقسامك نسبة إتقان عالية بلغت ${acquiredPct}% (${acquiredCount} من ${totalEvaluated} مهارة مكتسبة). شكراً على عطائكِ في مؤسسة السنابل.`,
    };
  }, [workspace, teachingMasteryInScope, topWeakSkillsForScope]);

  const alreadyEvaluatedChildIds = useMemo(() => {
    if (!workspace || !selectedPeriodId || !selectedSpecialty) return new Set<string>();
    return new Set(
      workspace.savedAssessments
        .filter((a) => a.periodId === selectedPeriodId && a.specialty === selectedSpecialty)
        .map((a) => a.childId)
    );
  }, [workspace, selectedPeriodId, selectedSpecialty]);

  const isSelectedChildAlreadyEvaluated = Boolean(
    selectedChildId && alreadyEvaluatedChildIds.has(selectedChildId)
  );

  const selectedChild = useMemo(
    () => workspace?.children.find((c) => c.id === selectedChildId) || null,
    [workspace, selectedChildId]
  );

  const allowedSpecialtiesForChild = useMemo<Specialty[]>(() => {
    if (!selectedChild) return [];
    const list = selectedChild.allowedSpecialties || [];
    return SPECIALTIES.map((s) => s.code).filter((code) => list.includes(code));
  }, [selectedChild]);

  useEffect(() => {
    if (allowedSpecialtiesForChild.length === 0) {
      setSelectedSpecialty('');
      return;
    }
    setSelectedSpecialty((prev) =>
      prev && allowedSpecialtiesForChild.includes(prev)
        ? prev
        : allowedSpecialtiesForChild[0]
    );
  }, [allowedSpecialtiesForChild]);

  const primaryTeacherSpecialty: Specialty | '' =
    selectedSpecialty || workspace?.teacher.specialties?.[0] || '';
  const loc = useMemo(
    () => getSpecialtyLocale(primaryTeacherSpecialty),
    [primaryTeacherSpecialty]
  );
  const isPureEnglish = primaryTeacherSpecialty === 'Anglais';

  useEffect(() => {
    if (!selectedChildId || !selectedPeriodId || !selectedSpecialty) {
      setResults({});
      setGeneralNotes('');
      setDifficulties('');
      setSupportNeeded('');
      setRecommendations('');
      setShareWithParent(true);
      setLastUpdatedAt(null);
      return;
    }

    let active = true;
    setSaveBanner(null);
    setDirtyVersion(0);
    setAutoSaveState('idle');
    setAutoSaveError(null);

    (async () => {
      try {
        setLoadingForm(true);
        const query = new URLSearchParams({
          childId: selectedChildId,
          periodId: selectedPeriodId,
          specialty: selectedSpecialty,
        }).toString();

        const data = await apiRequest<LoadedAssessmentResponse>(
          `/api/teacher/assessments?${query}`
        );
        if (!active) return;

        setFormProgress(data.formProgress || null);
        setAbsenceSummary(data.absenceSummary || null);
        if (data.assessment) {
          setAssessmentId(data.assessment.id);
          setValidationStatus(data.assessment.validationStatus || 'draft');
          setAssessmentVersion(data.assessment.version ?? 1);
          setResults(data.results || {});
          setGeneralNotes(data.assessment.generalNotes || '');
          setDifficulties(data.assessment.difficulties || '');
          setSupportNeeded(data.assessment.supportNeeded || '');
          setRecommendations(data.assessment.recommendations || '');
          setShareWithParent(data.assessment.shareWithParent);
          setLastUpdatedAt(data.assessment.updatedAt);
          setTeacherSignatureDataUrl(data.assessment.teacherSignatureDataUrl || null);
          setTeacherSignedAt(data.assessment.teacherSignedAt || null);
        } else {
          setAssessmentId(null);
          setValidationStatus('draft');
          setAssessmentVersion(null);
          setResults({});
          setGeneralNotes('');
          setDifficulties('');
          setSupportNeeded('');
          setRecommendations('');
          setShareWithParent(true);
          setLastUpdatedAt(null);
          setTeacherSignatureDataUrl(null);
          setTeacherSignedAt(null);
        }
      } catch (err) {
        if (!active) return;
        notify(
          err instanceof Error ? err.message : loc.saveErrorFallback,
          'error'
        );
      } finally {
        if (active) setLoadingForm(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [selectedChildId, selectedPeriodId, selectedSpecialty, notify, loc.saveErrorFallback]);

  const activeDomains = useMemo(() => {
    if (!workspace || !selectedChild || !selectedSpecialty) return [];
    return workspace.domains
      .filter((d) => d.specialty === selectedSpecialty)
      .map((d) => ({
        ...d,
        visibleSkills: (d.subdomains || []).flatMap((sub) =>
          (sub.skills || [])
            .filter((sk) => sk.targetLevels.includes(selectedChild.levelCode))
            .map((sk) => ({
              ...sk,
              subTitle: pickDomainTitle(selectedSpecialty, sub.titleAr, sub.titleFr),
            }))
        ),
      }));
  }, [workspace, selectedChild, selectedSpecialty]);

  const totalVisibleSkills = useMemo(
    () => activeDomains.reduce((sum, d) => sum + d.visibleSkills.length, 0),
    [activeDomains]
  );

  const evaluatedCount = useMemo(() => {
    const validIds = new Set(
      activeDomains.flatMap((d) => d.visibleSkills.map((s) => s.id))
    );
    return Object.keys(results).filter((id) => validIds.has(id)).length;
  }, [activeDomains, results]);

  const ownCompletionPercent = useMemo(() => {
    if (totalVisibleSkills <= 0) return 0;
    if (evaluatedCount >= totalVisibleSkills) return 100;
    return Math.min(99, Math.round((evaluatedCount / totalVisibleSkills) * 100));
  }, [evaluatedCount, totalVisibleSkills]);

  const missingOwnDomains = useMemo(() => {
    return activeDomains
      .map((d) => {
        const missingSkills = d.visibleSkills.filter((sk) => !results[sk.id]);
        return {
          id: d.id,
          title: pickDomainTitle(selectedSpecialty || 'Arabe', d.titleAr, d.titleFr),
          missingCount: missingSkills.length,
          totalCount: d.visibleSkills.length,
          missingSkillTitles: missingSkills.slice(0, 4).map((sk) =>
            pickSkillTitle(selectedSpecialty || 'Arabe', sk.titleAr, sk.titleFr)
          ),
        };
      })
      .filter((item) => item.missingCount > 0);
  }, [activeDomains, results, selectedSpecialty]);

  const liveFormCompletion = useMemo(() => {
    if (!formProgress) {
      return {
        percent: ownCompletionPercent,
        isComplete: totalVisibleSkills > 0 && evaluatedCount >= totalVisibleSkills,
        completedPartsCount: totalVisibleSkills > 0 && evaluatedCount >= totalVisibleSkills ? 1 : 0,
        totalAssignedParts: totalVisibleSkills > 0 ? 1 : 0,
        missingParts: [] as NonNullable<TeacherFormProgressSummaryDto['missingParts']>,
        completedParts: [] as NonNullable<TeacherFormProgressSummaryDto['completedParts']>,
      };
    }

    const totalReq = formProgress.totalRequiredSkills ?? formProgress.ownRequiredCount;
    const otherEval = Math.max(
      0,
      (formProgress.totalEvaluatedSkills ?? formProgress.ownEvaluatedCount) -
        formProgress.ownEvaluatedCount
    );
    const liveEval = otherEval + Math.min(evaluatedCount, totalVisibleSkills);
    const ownDoneNow = totalVisibleSkills > 0 && evaluatedCount >= totalVisibleSkills;
    const otherCompletedParts =
      formProgress.completedPartsCount - (formProgress.ownPartComplete ? 1 : 0);
    const liveCompletedPartsCount = Math.max(0, otherCompletedParts) + (ownDoneNow ? 1 : 0);
    const isComplete =
      formProgress.totalAssignedParts > 0 &&
      liveCompletedPartsCount >= formProgress.totalAssignedParts &&
      totalReq > 0 &&
      liveEval >= totalReq;
    const rawPct = totalReq > 0 ? Math.round((liveEval / totalReq) * 100) : formProgress.formCompletionPercent;
    const percent = isComplete ? 100 : Math.min(99, rawPct);

    const otherMissing = (formProgress.missingParts || []).filter(
      (p) => p.specialty !== selectedSpecialty
    );
    const missingParts = [...otherMissing];
    if (!ownDoneNow && selectedSpecialty && totalVisibleSkills > 0) {
      missingParts.unshift({
        specialty: selectedSpecialty,
        teacherName: workspace?.teacher.fullName || '',
        partPercent: ownCompletionPercent,
        evaluatedCount,
        requiredCount: totalVisibleSkills,
        remainingCount: Math.max(0, totalVisibleSkills - evaluatedCount),
      });
    }

    return {
      percent,
      isComplete,
      completedPartsCount: liveCompletedPartsCount,
      totalAssignedParts: formProgress.totalAssignedParts,
      missingParts,
      completedParts: formProgress.completedParts || [],
    };
  }, [
    formProgress,
    ownCompletionPercent,
    totalVisibleSkills,
    evaluatedCount,
    selectedSpecialty,
    workspace?.teacher.fullName,
  ]);

  const markDirty = useCallback(() => {
    if (isLockedValidated) return;
    setDirtyVersion((v) => v + 1);
    setAutoSaveState((prev) => (prev === 'saving' ? prev : 'pending'));
    setAutoSaveError(null);
  }, [isLockedValidated]);

  const handleQuickFillDomain = (
    skillIds: string[],
    status: EvaluationStatus = 'acquired'
  ) => {
    if (isLockedValidated || skillIds.length === 0) return;
    setSaveBanner(null);
    setResults((prev) => {
      const next = { ...prev };
      for (const id of skillIds) {
        next[id] = status;
      }
      return next;
    });
    markDirty();
  };

  const handleSelectStatus = (skillId: string, status: EvaluationStatus) => {
    if (isLockedValidated) return;
    setSaveBanner(null);
    setResults((prev) => {
      if (prev[skillId] === status) {
        const next = { ...prev };
        delete next[skillId];
        return next;
      }
      return { ...prev, [skillId]: status };
    });
    markDirty();
  };

  useEffect(() => {
    latestPayloadRef.current = {
      childId: selectedChildId,
      periodId: selectedPeriodId,
      specialty: selectedSpecialty,
      results,
      generalNotes,
      difficulties,
      supportNeeded,
      recommendations,
      shareWithParent,
      assessmentVersion,
      isLockedValidated,
    };
  }, [
    selectedChildId,
    selectedPeriodId,
    selectedSpecialty,
    results,
    generalNotes,
    difficulties,
    supportNeeded,
    recommendations,
    shareWithParent,
    assessmentVersion,
    isLockedValidated,
  ]);

  const performAutoSave = useCallback(async () => {
    const snap = latestPayloadRef.current;
    if (
      !snap ||
      !snap.childId ||
      !snap.periodId ||
      !snap.specialty ||
      snap.isLockedValidated ||
      autoSaveInFlightRef.current
    ) {
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setAutoSaveState('offline');
      setAutoSaveError('انقطع الاتصال بالإنترنت — سيتم الحفظ تلقائياً فور عودة الاتصال.');
      return;
    }

    const validIds = new Set(
      activeDomains.flatMap((d) => d.visibleSkills.map((s) => s.id))
    );
    const cleanResults: Record<string, EvaluationStatus> = {};
    for (const [k, v] of Object.entries(snap.results)) {
      if (validIds.has(k)) cleanResults[k] = v;
    }

    autoSaveInFlightRef.current = true;
    setAutoSaveState('saving');
    setAutoSaveError(null);
    const targetDirtyAtStart = dirtyVersion;

    try {
      const res = await apiRequest<{
        ok: boolean;
        assessment: {
          id: string;
          updatedAt: string;
          validationStatus?: ValidationStatus;
          version?: number;
          evaluatedCount: number;
        };
        formProgress?: TeacherFormProgressSummaryDto;
      }>('/api/teacher/assessments', {
        method: 'POST',
        body: JSON.stringify({
          childId: snap.childId,
          periodId: snap.periodId,
          specialty: snap.specialty,
          results: cleanResults,
          generalNotes: snap.generalNotes,
          difficulties: snap.difficulties,
          supportNeeded: snap.supportNeeded,
          recommendations: snap.recommendations,
          shareWithParent: snap.shareWithParent,
          submitForValidation: false,
          isAutoSave: true,
          createOnly: false,
          expectedVersion: snap.assessmentVersion,
        }),
      });

      setAssessmentId(res.assessment.id);
      if (res.formProgress) setFormProgress(res.formProgress);
      if (res.assessment.validationStatus) {
        setValidationStatus(res.assessment.validationStatus);
      }
      if (res.assessment.version !== undefined) {
        setAssessmentVersion(res.assessment.version);
      }
      setLastUpdatedAt(res.assessment.updatedAt);
      setWorkspace((prev) => {
        if (!prev) return prev;
        const others = prev.savedAssessments.filter(
          (a) =>
            !(
              a.childId === snap.childId &&
              a.periodId === snap.periodId &&
              a.specialty === snap.specialty
            )
        );
        return {
          ...prev,
          savedAssessments: [
            ...others,
            {
              id: res.assessment.id,
              childId: snap.childId,
              periodId: snap.periodId,
              specialty: snap.specialty as Specialty,
              updatedAt: res.assessment.updatedAt,
              validationStatus: res.assessment.validationStatus || 'draft',
              version: res.assessment.version ?? 1,
              evaluatedCount: res.assessment.evaluatedCount,
            },
          ],
        };
      });

      setDirtyVersion((current) => (current === targetDirtyAtStart ? 0 : current));
      setAutoSaveState('saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر الحفظ التلقائي للمسودة.';
      setAutoSaveState(
        typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error'
      );
      setAutoSaveError(msg);
    } finally {
      autoSaveInFlightRef.current = false;
    }
  }, [activeDomains, dirtyVersion]);

  useEffect(() => {
    if (
      dirtyVersion === 0 ||
      loadingForm ||
      saving ||
      isLockedValidated ||
      !selectedChildId ||
      !selectedPeriodId ||
      !selectedSpecialty
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void performAutoSave();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [
    dirtyVersion,
    loadingForm,
    saving,
    isLockedValidated,
    selectedChildId,
    selectedPeriodId,
    selectedSpecialty,
    performAutoSave,
  ]);

  // إعادة محاولة الحفظ التلقائي فور استعادة الاتصال بالإنترنت
  useEffect(() => {
    const onOnline = () => {
      if (dirtyVersion > 0 && !isLockedValidated) {
        void performAutoSave();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [dirtyVersion, isLockedValidated, performAutoSave]);

  // تنبيه قبل إغلاق الصفحة فقط إذا كانت هناك تعديلات غير محفوظة بعد
  useEffect(() => {
    if (dirtyVersion === 0 || isLockedValidated) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirtyVersion, isLockedValidated]);

  const handleSaveSignature = async (signatureDataUrl: string) => {
    if (!selectedChildId || !selectedPeriodId || !selectedSpecialty || isLockedValidated) return;
    try {
      setSavingSignature(true);
      let targetAssessmentId = assessmentId;

      // إذا لم تُحفظ المسودة بعد في قاعدة البيانات نحفظها أولاً مع التوقيع في طلب واحد
      if (!targetAssessmentId) {
        const validIds = new Set(
          activeDomains.flatMap((d) => d.visibleSkills.map((s) => s.id))
        );
        const cleanResults: Record<string, EvaluationStatus> = {};
        for (const [k, v] of Object.entries(results)) {
          if (validIds.has(k)) cleanResults[k] = v;
        }
        const created = await apiRequest<{
          ok: boolean;
          assessment: {
            id: string;
            updatedAt: string;
            validationStatus?: ValidationStatus;
            version?: number;
            evaluatedCount: number;
            teacherSignatureDataUrl?: string | null;
            teacherSignedAt?: string | null;
          };
          formProgress?: TeacherFormProgressSummaryDto;
        }>('/api/teacher/assessments', {
          method: 'POST',
          body: JSON.stringify({
            childId: selectedChildId,
            periodId: selectedPeriodId,
            specialty: selectedSpecialty,
            results: cleanResults,
            generalNotes,
            difficulties,
            supportNeeded,
            recommendations,
            shareWithParent,
            submitForValidation: false,
            signatureDataUrl,
            createOnly: false,
            expectedVersion: assessmentVersion,
          }),
        });
        setAssessmentId(created.assessment.id);
        if (created.assessment.version !== undefined) {
          setAssessmentVersion(created.assessment.version);
        }
        if (created.formProgress) setFormProgress(created.formProgress);
        setLastUpdatedAt(created.assessment.updatedAt);
        setTeacherSignatureDataUrl(created.assessment.teacherSignatureDataUrl || signatureDataUrl);
        setTeacherSignedAt(created.assessment.teacherSignedAt || new Date().toISOString());
        setDirtyVersion(0);
        setAutoSaveState('saved');
        notify('تم حفظ التوقيع الإلكتروني وتأكيده بنجاح.');
        return;
      }

      const res = await apiRequest<{
        ok: boolean;
        teacherSignatureDataUrl: string;
        teacherSignedAt: string;
        version?: number;
        formProgress?: TeacherFormProgressSummaryDto;
      }>(`/api/teacher/assessments/${targetAssessmentId}/signature`, {
        method: 'POST',
        body: JSON.stringify({ signatureDataUrl }),
      });
      setTeacherSignatureDataUrl(res.teacherSignatureDataUrl);
      setTeacherSignedAt(res.teacherSignedAt);
      if (res.version !== undefined) setAssessmentVersion(res.version);
      if (res.formProgress) setFormProgress(res.formProgress);
      notify('تم حفظ التوقيع الإلكتروني وتأكيده بنجاح.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ التوقيع الإلكتروني.', 'error');
    } finally {
      setSavingSignature(false);
    }
  };

  const handleClearSavedSignature = async () => {
    if (!assessmentId || isLockedValidated) return;
    try {
      setSavingSignature(true);
      const res = await apiRequest<{
        ok: boolean;
        version?: number;
        formProgress?: TeacherFormProgressSummaryDto;
      }>(`/api/teacher/assessments/${assessmentId}/signature`, { method: 'DELETE' });
      setTeacherSignatureDataUrl(null);
      setTeacherSignedAt(null);
      if (res.version !== undefined) setAssessmentVersion(res.version);
      if (res.formProgress) setFormProgress(res.formProgress);
      notify('تم مسح التوقيع الإلكتروني. يمكنك إعادة رسمه الآن.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر مسح التوقيع الإلكتروني.', 'error');
    } finally {
      setSavingSignature(false);
    }
  };

  const handleSave = async (submitForValidation = false) => {
    if (!selectedChildId || !selectedPeriodId || !selectedSpecialty || isLockedValidated) return;
    if (submitForValidation && !teacherSignatureDataUrl) {
      notify(
        'يرجى إضافة وتأكيد توقيعك الإلكتروني أسفل الاستمارة قبل إرسالها إلى الإدارة.',
        'warning'
      );
      return;
    }
    if (
      submitForValidation &&
      !window.confirm(
        'سيتم حفظ الاستمارة أولاً ثم إرسالها إلى الإدارة للمراجعة والمصادقة (لا تُرسل لولي الأمر إلا من طرف الإدارة). هل تؤكد الإرسال؟'
      )
    ) {
      return;
    }
    setSaveBanner(null);

    const validIds = new Set(
      activeDomains.flatMap((d) => d.visibleSkills.map((s) => s.id))
    );
    const cleanResults: Record<string, EvaluationStatus> = {};
    for (const [k, v] of Object.entries(results)) {
      if (validIds.has(k)) cleanResults[k] = v;
    }

    try {
      setSaving(true);
      setAutoSaveState('saving');
      setAutoSaveError(null);
      const res = await apiRequest<{
        ok: boolean;
        assessment: {
          id: string;
          updatedAt: string;
          validationStatus?: ValidationStatus;
          version?: number;
          evaluatedCount: number;
        };
        formProgress?: TeacherFormProgressSummaryDto;
      }>('/api/teacher/assessments', {
        method: 'POST',
        body: JSON.stringify({
          childId: selectedChildId,
          periodId: selectedPeriodId,
          specialty: selectedSpecialty,
          results: cleanResults,
          generalNotes,
          difficulties,
          supportNeeded,
          recommendations,
          shareWithParent,
          submitForValidation,
          createOnly: false,
          expectedVersion: assessmentVersion,
        }),
      });

      setDirtyVersion(0);
      setAutoSaveState('saved');
      setAssessmentId(res.assessment.id);
      if (res.formProgress) {
        setFormProgress(res.formProgress);
      }
      if (res.assessment.validationStatus) {
        setValidationStatus(res.assessment.validationStatus);
      }
      if (res.assessment.version !== undefined) {
        setAssessmentVersion(res.assessment.version);
      }
      setLastUpdatedAt(res.assessment.updatedAt);
      setWorkspace((prev) => {
        if (!prev) return prev;
        const others = prev.savedAssessments.filter(
          (a) =>
            !(
              a.childId === selectedChildId &&
              a.periodId === selectedPeriodId &&
              a.specialty === selectedSpecialty
            )
        );
        return {
          ...prev,
          savedAssessments: [
            ...others,
            {
              id: res.assessment.id,
              childId: selectedChildId,
              periodId: selectedPeriodId,
              specialty: selectedSpecialty,
              updatedAt: res.assessment.updatedAt,
              validationStatus: res.assessment.validationStatus || 'draft',
              version: res.assessment.version ?? 1,
              evaluatedCount: res.assessment.evaluatedCount,
            },
          ],
        };
      });

      const okMsg = submitForValidation
        ? 'تم حفظ الاستمارة وإرسالها إلى الإدارة بنجاح للمراجعة والمصادقة.'
        : loc.savedSuccessBanner;
      setSaveBanner({ tone: 'success', text: okMsg });
      notify(submitForValidation ? okMsg : loc.savedSuccessToast);
    } catch (err) {
      const msg = err instanceof Error ? err.message : loc.saveErrorFallback;
      setAutoSaveState('error');
      setAutoSaveError(msg);
      setSaveBanner({ tone: 'error', text: msg });
      notify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleValidateCompleted = async () => {
    if (!assessmentId || isLockedValidated) return;
    if (formProgress && (!formProgress.isFormComplete || formProgress.formCompletionPercent < 100)) {
      notify(
        `لا يمكن المصادقة قبل اكتمال جميع الأجزاء المطلوبة من جميع المربيات والأساتذة (الاكتمال الحالي: ${formProgress.formCompletionPercent}%).`,
        'warning'
      );
      return;
    }
    if (
      !window.confirm(
        'الاستمارة مكتملة 100%. هل تؤكد المصادقة عليها وإرسالها إلى الإدارة للمصادقة النهائية؟'
      )
    ) {
      return;
    }
    try {
      setSaving(true);
      const res = await apiRequest<{
        ok: boolean;
        validationStatus: ValidationStatus;
        version?: number;
        formProgress?: TeacherFormProgressSummaryDto;
      }>(`/api/teacher/assessments/${assessmentId}/validate`, { method: 'POST' });
      setValidationStatus(res.validationStatus);
      if (res.version !== undefined) setAssessmentVersion(res.version);
      if (res.formProgress) setFormProgress(res.formProgress);
      const msg = 'تمت المصادقة على الاستمارة المكتملة وإرسالها إلى الإدارة بنجاح.';
      setSaveBanner({ tone: 'success', text: msg });
      notify(msg);
      await loadWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّرت المصادقة على الاستمارة.';
      setSaveBanner({ tone: 'error', text: msg });
      notify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const hasUnsavedWork =
    evaluatedCount > 0 ||
    Boolean(generalNotes.trim() || difficulties.trim() || supportNeeded.trim() || recommendations.trim());

  const handleDeleteAssessment = async () => {
    if (isLockedValidated) {
      notify(
        'لا يمكن حذف الاستمارة بعد إرسالها إلى الإدارة. تبقى صلاحية الحذف لدى الإدارة فقط.',
        'warning'
      );
      return;
    }
    if (!assessmentId && !hasUnsavedWork) return;
    if (
      !window.confirm(
        assessmentId
          ? 'هل تريد حذف هذه المسودة قبل إرسالها نهائياً؟ لا يمكن التراجع عن هذا الإجراء.'
          : 'هل تريد حذف ومسح محتوى هذه الاستمارة غير المحفوظة؟'
      )
    ) {
      return;
    }
    try {
      setSaving(true);
      if (assessmentId) {
        await apiRequest(`/api/teacher/assessments/${assessmentId}`, { method: 'DELETE' });
      }
      setAssessmentId(null);
      setValidationStatus('draft');
      setAssessmentVersion(null);
      setResults({});
      setGeneralNotes('');
      setDifficulties('');
      setSupportNeeded('');
      setRecommendations('');
      setLastUpdatedAt(null);
      setTeacherSignatureDataUrl(null);
      setTeacherSignedAt(null);
      setDirtyVersion(0);
      setAutoSaveState('idle');
      setAutoSaveError(null);
      setSaveBanner({
        tone: 'success',
        text: assessmentId
          ? 'تم حذف مسودة الاستمارة بنجاح.'
          : 'تم مسح الاستمارة غير المحفوظة بنجاح.',
      });
      notify(assessmentId ? 'تم حذف مسودة الاستمارة بنجاح.' : 'تم مسح الاستمارة غير المحفوظة.');
      if (assessmentId) {
        await loadWorkspace();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حذف الاستمارة.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const nextUnassessedChild = useMemo(() => {
    if (!workspace || workspace.children.length <= 1) return null;
    const pool = filteredChildrenList.length > 0 ? filteredChildrenList : workspace.children;
    const startIdx = pool.findIndex((c) => c.id === selectedChildId);
    for (let offset = 1; offset <= pool.length; offset++) {
      const candidate = pool[(Math.max(startIdx, 0) + offset) % pool.length];
      if (!candidate || candidate.id === selectedChildId) continue;
      const st = childEvalStatusMap.get(candidate.id)?.state;
      if (st !== 'evaluated') return candidate;
    }
    return null;
  }, [workspace, filteredChildrenList, selectedChildId, childEvalStatusMap]);

  const handleAutoGenerateNotes = () => {
    if (!selectedChild || !selectedSpecialty || isLockedValidated) return;
    const acquiredTitles: string[] = [];
    const inProgressTitles: string[] = [];
    const notAcquiredTitles: string[] = [];
    const strongDomains: string[] = [];
    const supportDomains: string[] = [];

    for (const dom of activeDomains) {
      const dTitle = pickDomainTitle(selectedSpecialty, dom.titleAr, dom.titleFr);
      let dAcq = 0;
      let dEval = 0;
      for (const sk of dom.visibleSkills) {
        const val = results[sk.id];
        if (!val || val === 'not_evaluated') continue;
        dEval++;
        const skTitle = pickSkillTitle(selectedSpecialty, sk.titleAr, sk.titleFr);
        if (val === 'acquired') {
          dAcq++;
          acquiredTitles.push(skTitle);
        } else if (val === 'in_progress') {
          inProgressTitles.push(skTitle);
        } else if (val === 'not_acquired') {
          notAcquiredTitles.push(skTitle);
        }
      }
      if (dEval > 0) {
        if (dAcq / dEval >= 0.7) strongDomains.push(dTitle);
        else if (dAcq / dEval < 0.5) supportDomains.push(dTitle);
      }
    }

    const totalEval = acquiredTitles.length + inProgressTitles.length + notAcquiredTitles.length;
    if (totalEval === 0) {
      notify(
        isPureEnglish
          ? 'Please evaluate at least one skill first before generating notes.'
          : primaryTeacherSpecialty === 'Français'
            ? 'Veuillez évaluer au moins une compétence avant de générer les observations.'
            : 'يرجى تقييم مهارة واحدة على الأقل قبل توليد الملاحظات التربوية الذكية.',
        'warning'
      );
      return;
    }

    const pct = Math.round((acquiredTitles.length / totalEval) * 100);
    const childName = selectedChild.fullName;

    if (isPureEnglish) {
      setGeneralNotes(
        `${childName} shows ${pct >= 75 ? 'excellent progress' : pct >= 45 ? 'encouraging progress' : 'steady effort'} (${acquiredTitles.length}/${totalEval} acquired).` +
          (strongDomains.length > 0 ? ` Strongest areas: ${strongDomains.slice(0, 2).join(', ')}.` : '')
      );
      setDifficulties(
        notAcquiredTitles.length > 0
          ? `Needs further practice in: ${notAcquiredTitles.slice(0, 3).join('; ')}.`
          : inProgressTitles.length > 0
            ? `Currently consolidating: ${inProgressTitles.slice(0, 3).join('; ')}.`
            : 'No major difficulties observed during this period.'
      );
      setSupportNeeded(
        supportDomains.length > 0
          ? `Guided playful reinforcement in ${supportDomains.slice(0, 2).join(' and ')}.`
          : 'Continue encouraging daily oral practice and curiosity.'
      );
      setRecommendations(
        'Short daily 10-minute playful revision at home with positive encouragement.'
      );
    } else if (primaryTeacherSpecialty === 'Français') {
      setGeneralNotes(
        `${childName} fait preuve ${pct >= 75 ? 'd’excellents acquis et d’une belle aisance' : pct >= 45 ? 'de progrès encourageants et réguliers' : 'd’efforts appréciables à encourager'} (${acquiredTitles.length}/${totalEval} compétences acquises).` +
          (strongDomains.length > 0 ? ` Points forts : ${strongDomains.slice(0, 2).join(' ; ')}.` : '')
      );
      setDifficulties(
        notAcquiredTitles.length > 0
          ? `Compétences à consolider en priorité : ${notAcquiredTitles.slice(0, 3).join(' ; ')}.`
          : inProgressTitles.length > 0
            ? `Compétences en cours d'acquisition : ${inProgressTitles.slice(0, 3).join(' ; ')}.`
            : 'Aucune difficulté particulière relevée durant cette période.'
      );
      setSupportNeeded(
        supportDomains.length > 0
          ? `Accompagnement ludique ciblé en ${supportDomains.slice(0, 2).join(' et ')}.`
          : 'Maintenir la dynamique positive et valoriser l’autonomie.'
      );
      setRecommendations(
        'Encourager la lecture d’histoires, les échanges oraux quotidiens et les petits jeux éducatifs à la maison (10 min/jour).'
      );
    } else {
      setGeneralNotes(
        `يُظهر الطفل(ة) ${childName} ${pct >= 75 ? 'تقدماً متميزاً وتفاعلاً إيجابياً رائعاً' : pct >= 45 ? 'تقدماً مشجعاً ومستقراً' : 'مجهودات طيبة تستحق التشجيع والمواكبة'} (${acquiredTitles.length} من ${totalEval} مهارة مكتسبة).` +
          (strongDomains.length > 0 ? ` أبرز نقاط القوة: ${strongDomains.slice(0, 2).join('، ')}.` : '')
      );
      setDifficulties(
        notAcquiredTitles.length > 0
          ? `مهارات تحتاج إلى تثبيت ومواكبة: ${notAcquiredTitles.slice(0, 3).join('؛ ')}.`
          : inProgressTitles.length > 0
            ? `مهارات في طور الترسّخ والاكتساب: ${inProgressTitles.slice(0, 3).join('؛ ')}.`
            : 'لم تُسجَّل صعوبات ملحوظة خلال هذه الفترة.'
      );
      setSupportNeeded(
        supportDomains.length > 0
          ? `مواكبة تربوية هادئة ومحبّبة في: ${supportDomains.slice(0, 2).join(' و')}.`
          : 'مواصلة التشجيع الإيجابي وتعزيز الثقة بالنفس.'
      );
      setRecommendations(
        'تخصيص 10 دقائق يومياً للأنشطة اللغوية أو القصص المصورة والألعاب التربوية المنزلية مع التشجيع المستمر.'
      );
    }
    markDirty();
    notify(
      isPureEnglish
        ? 'Smart pedagogical notes generated — you can edit them freely before saving.'
        : primaryTeacherSpecialty === 'Français'
          ? 'Observations générées automatiquement — vous pouvez les ajuster avant d’enregistrer.'
          : 'تم توليد الملاحظات والتوصيات الذكية بناءً على نتائج الطفل — يمكنك تعديلها قبل الحفظ.'
    );
  };

  const handleCancelUnsavedEdits = async () => {
    if (!selectedChildId || !selectedPeriodId || !selectedSpecialty) return;
    if (
      !window.confirm(
        isPureEnglish
          ? 'Discard unsaved changes and reload the last saved version?'
          : primaryTeacherSpecialty === 'Français'
            ? 'Annuler les modifications non enregistrées et recharger la dernière version sauvegardée ?'
            : 'هل تريد إلغاء التعديلات غير المحفوظة والعودة إلى آخر نسخة محفوظة؟'
      )
    ) {
      return;
    }
    try {
      setLoadingForm(true);
      const query = new URLSearchParams({
        childId: selectedChildId,
        periodId: selectedPeriodId,
        specialty: selectedSpecialty,
      }).toString();
      const data = await apiRequest<LoadedAssessmentResponse>(
        `/api/teacher/assessments?${query}`
      );
      setResults(data.results || {});
      setGeneralNotes(data.assessment?.generalNotes || '');
      setDifficulties(data.assessment?.difficulties || '');
      setSupportNeeded(data.assessment?.supportNeeded || '');
      setRecommendations(data.assessment?.recommendations || '');
      setShareWithParent(data.assessment ? data.assessment.shareWithParent : true);
      setLastUpdatedAt(data.assessment?.updatedAt || null);
      setAssessmentId(data.assessment?.id || null);
      setValidationStatus(data.assessment?.validationStatus || 'draft');
      setAssessmentVersion(data.assessment?.version ?? null);
      setTeacherSignatureDataUrl(data.assessment?.teacherSignatureDataUrl || null);
      setTeacherSignedAt(data.assessment?.teacherSignedAt || null);
      setDirtyVersion(0);
      setAutoSaveState('idle');
      setAutoSaveError(null);
      notify(
        isPureEnglish
          ? 'Unsaved changes discarded.'
          : primaryTeacherSpecialty === 'Français'
            ? 'Modifications non enregistrées annulées.'
            : 'تم إلغاء التعديلات غير المحفوظة.'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر استعادة النسخة المحفوظة.', 'error');
    } finally {
      setLoadingForm(false);
    }
  };

  const handleNextUnassessedChild = () => {
    if (!nextUnassessedChild) return;
    setSelectedChildId(nextUnassessedChild.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNextChild = () => {
    if (!workspace || workspace.children.length <= 1) return;
    const idx = workspace.children.findIndex((c) => c.id === selectedChildId);
    const nextIdx = (idx + 1) % workspace.children.length;
    setSelectedChildId(workspace.children[nextIdx].id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const formatPeriodLabel = (p: { code: string; nameFr: string; nameAr: string }) => {
    if (isPureEnglish) {
      if (p.code === 'P1') return 'First Period';
      if (p.code === 'P2') return 'Second Period';
      return p.code;
    }
    if (primaryTeacherSpecialty === 'Français') return p.nameFr;
    return p.nameAr;
  };

  const formatLevelLabel = (ch: { levelCode: string; levelNameFr: string; levelNameAr: string }) => {
    if (isPureEnglish) {
      if (ch.levelCode === 'PS') return 'Petite Section (PS)';
      if (ch.levelCode === 'MS') return 'Moyenne Section (MS)';
      if (ch.levelCode === 'GS') return 'Grande Section (GS)';
      return ch.levelCode;
    }
    if (primaryTeacherSpecialty === 'Français') return ch.levelNameFr;
    return ch.levelNameAr;
  };

  if (loadingWorkspace && !workspace) {
    return (
      <div dir={loc.dir} className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-sage-700">
        {loc.loadingWorkspaceMsg}
      </div>
    );
  }

  if (workspaceError || !workspace) {
    return (
      <div dir={loc.dir} className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm font-bold text-red-800">
            {workspaceError || loc.saveErrorFallback}
          </p>
          <Button className="mt-4" onClick={() => void loadWorkspace(false)}>
            {isPureEnglish ? 'Retry' : primaryTeacherSpecialty === 'Français' ? 'Réessayer' : 'إعادة المحاولة'}
          </Button>
        </div>
      </div>
    );
  }

  const timeLocale =
    isPureEnglish ? 'en-US' : primaryTeacherSpecialty === 'Français' ? 'fr-FR' : 'ar-MA';

  const handleSelectChildCard = (childId: string) => {
    setSelectedChildId(childId);
    if (alreadyEvaluatedChildIds.has(childId)) {
      notify('لقد سبق لك تعبئة استمارة هذا الطفل — يمكنك مراجعتها وتعديلها.', 'warning');
    }
  };

  return (
    <main dir={loc.dir} lang={loc.lang} className="mx-auto max-w-4xl px-3 py-5 sm:px-6">
      <AnnouncementsBanner />
      <div className="mb-4">
        <UpcomingBirthdaysCard
          childrenList={workspace.children}
          institutionName={institution.nameAr}
          title="أعياد ميلاد أطفال أقسامك القريبة 🎂"
        />
      </div>

      {/* شريط التبديل بين استمارات التقييم وتوليد الجذاذات التربوية */}
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setEducatorMode('assessments')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-extrabold transition ${
            educatorMode === 'assessments'
              ? 'border-[#7A1C32] bg-[#7A1C32] text-white shadow-xs'
              : 'border-[#E4D4B7] bg-white text-[#5C1224] hover:bg-[#FAF6EE]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>تقييم مكتسبات الأطفال</span>
        </button>
        <button
          type="button"
          onClick={() => setEducatorMode('absences')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-extrabold transition ${
            educatorMode === 'absences'
              ? 'border-[#B8862D] bg-[#B8862D] text-white shadow-xs'
              : 'border-[#E4D4B7] bg-white text-[#7A581C] hover:bg-[#FBF4E4]/70'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          <span>تدبير الغياب</span>
        </button>
        <button
          type="button"
          onClick={() => setEducatorMode('lesson_plans')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-extrabold transition ${
            educatorMode === 'lesson_plans'
              ? 'border-[#5B21B6] bg-[#5B21B6] text-white shadow-xs'
              : 'border-[#E4D4B7] bg-white text-[#4C1D95] hover:bg-[#F3E8FF]/60'
          }`}
        >
          <BookOpenCheck className="h-4 w-4" />
          <span>توليد الجذاذات التربوية (المنهج المغربي)</span>
        </button>
      </div>

      {educatorMode === 'absences' ? (
        <EducatorAbsencesPanel
          classes={assignedClassesList.map((c) => ({
            id: c.classId,
            code: c.classCode,
            name: c.classCode,
            levelCode: c.levelCode,
          }))}
          childrenList={workspace.children.map((ch) => ({
            id: ch.id,
            fullName: ch.fullName,
            classId: ch.classId,
            classCode: ch.classCode,
            levelCode: ch.levelCode,
          }))}
        />
      ) : educatorMode === 'lesson_plans' ? (
        <EducatorLessonPlansPanel
          assignedClasses={assignedClassesList}
          teacherSpecialties={
            (workspace.teacher.specialties && workspace.teacher.specialties.length > 0
              ? workspace.teacher.specialties
              : ['Arabe']) as Specialty[]
          }
          institution={institution}
        />
      ) : (
      <>
      {/* 1. بطاقة هوية المربي والمواد والأقسام المسندة وملخص الإنجاز (بساطة ملكية مغربية معاصرة) */}
      <section className="overflow-hidden rounded-2xl border border-sage-200/90 bg-white shadow-[0_6px_22px_-10px_rgba(92,18,36,0.16)]">
        <div className="h-2 bg-gradient-to-l from-[#7A1C32] via-[#4C1D95] via-55% via-[#B8862D] to-[#14161D]" />
        <div className="p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-sage-100 pb-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#E8C97E]/70 bg-gradient-to-br from-[#FDF2F4] to-[#FAF6EE] text-[#7A1C32] shadow-xs">
                <User className="h-6 w-6" />
              </div>
              <div>
                <div className="text-[11px] font-extrabold tracking-wide text-[#8F641B]">
                  {loc.formTitle} • {loc.sectionTitle}
                </div>
                <h1 className="text-lg font-extrabold text-emerald-deep sm:text-xl">
                  {workspace.teacher.fullName}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {(workspace.teacher.specialties || []).map((sp) => (
                    <span
                      key={sp}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FDF2F4] px-2.5 py-0.5 font-bold text-[#7A1C32] ring-1 ring-[#F5B8C6]"
                    >
                      <BookOpenCheck className="h-3 w-3" />
                      {sp}
                    </span>
                  ))}
                  {assignedClassesList.map((cls) => (
                    <span
                      key={cls.classId}
                      className="rounded-full border border-sage-200 bg-sage-50 px-2.5 py-0.5 font-mono font-bold text-emerald-deep"
                    >
                      {cls.classCode}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-xl border border-sage-200 bg-sage-50 px-3 py-1.5 text-xs font-semibold text-emerald-deep">
                {loc.schoolYearLabel}:{' '}
                <span dir="ltr" className="font-extrabold">
                  {workspace.activeSchoolYear.label}
                </span>
              </div>
              <select
                id="period-select"
                aria-label={loc.periodLabel}
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="h-9 rounded-xl border border-[#0284C7]/40 bg-[#F0F9FF] px-3 text-xs font-bold text-[#075985] focus:border-[#0284C7] focus:outline-none"
              >
                {workspace.periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatPeriodLabel(p)}
                  </option>
                ))}
              </select>
              <SyncStatusBadge
                syncState={syncState}
                lastSyncedAt={lastSyncedAt}
                onSyncNow={() => void syncNow()}
              />
            </div>
          </div>

          {/* الرسالة التقييمية والمحاسبية التلقائية لأداء المربية */}
          {educatorPerformanceBanner && (
            <div
              className={`mt-4 rounded-xl border px-4 py-3 text-xs leading-relaxed ${
                educatorPerformanceBanner.tone === 'urgent'
                  ? 'border-[#FDA4AF] bg-[#FFF1F2] text-[#881337]'
                  : educatorPerformanceBanner.tone === 'warning'
                    ? 'border-[#E8C97E] bg-[#FBF4E4] text-[#78350F]'
                    : educatorPerformanceBanner.tone === 'support'
                      ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[#047857]/40 bg-gradient-to-l from-[#ECFDF5] to-[#FAF7F0] text-[#065F46]'
              }`}
            >
              <div className="flex items-center gap-1.5 font-extrabold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{educatorPerformanceBanner.title}</span>
              </div>
              <p className="mt-1 font-medium">{educatorPerformanceBanner.message}</p>
            </div>
          )}

          {/* شريط إنجاز مرئي لكل قسم مسند للمربية */}
          {perClassProgress.length > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {perClassProgress.map((cl) => (
                <button
                  key={cl.classId}
                  type="button"
                  onClick={() =>
                    setSelectedClassFilter((prev) =>
                      prev === cl.classId ? 'all' : cl.classId
                    )
                  }
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition ${
                    selectedClassFilter === cl.classId
                      ? 'border-[#7A1C32] bg-[#7A1C32] text-white'
                      : cl.pct >= 100 && cl.total > 0
                        ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#047857]'
                        : 'border-[#E4D4B7] bg-[#FAF6EE] text-[#5C1224] hover:bg-[#FBF4E4]'
                  }`}
                >
                  <span dir="ltr" className="font-mono">{cl.classCode}</span>
                  <span className="tabular-nums">
                    {cl.done}/{cl.total} ({cl.pct}%)
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* بطاقة أبرز 3 مهارات تحتاج دعماً جماعياً في القسم */}
          {topWeakSkillsForScope.length > 0 && (
            <div className="mt-3 rounded-xl border border-[#E8C97E] bg-[#FAF6EE]/80 px-3.5 py-2.5 text-xs">
              <button
                type="button"
                onClick={() => setShowClassWeakSkills((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between font-extrabold text-[#8F641B]"
              >
                <span>
                  أبرز {topWeakSkillsForScope.length} مهارات غير مكتسبة تحتاج دعماً جماعياً في القسم
                </span>
                <span className="text-[11px] underline">
                  {showClassWeakSkills ? 'إخفاء' : 'عرض التفاصيل'}
                </span>
              </button>
              {showClassWeakSkills && (
                <ul className="mt-2 space-y-1.5 border-t border-[#E4D4B7] pt-2">
                  {topWeakSkillsForScope.map((sk) => (
                    <li
                      key={sk.skillId}
                      className="flex items-center justify-between gap-2 text-[11.5px] text-[#14161D]"
                    >
                      <span>
                        <strong>{sk.skillTitle}</strong>{' '}
                        <span className="text-slate-500">({sk.domainTitle})</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-[#FFF1F2] px-2 py-0.5 font-extrabold text-[#BE123C] tabular-nums">
                        {sk.count} طفل
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* ملخص سريع لإنجاز المربي الحالي + شريط تقدم وتصفية فورية للمتبقي */}
          {workspace.children.length > 0 && (
            <div className="mt-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-200 bg-sage-50/60 px-3.5 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 font-bold text-emerald-deep">
                  <span>
                    تقدم الإنجاز:{' '}
                    <span className="tabular-nums text-[#15803d]">
                      {workspaceKpis.evaluated} / {workspaceKpis.total}
                    </span>
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-slate-600">
                    المتبقي:{' '}
                    <strong className="tabular-nums text-[#7A1C32]">
                      {workspaceKpis.draft + workspaceKpis.notEvaluated}
                    </strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setChildStatusFilter('all')}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      childStatusFilter === 'all'
                        ? 'bg-emerald-deep text-white'
                        : 'bg-white text-slate-600 hover:bg-sage-100'
                    }`}
                  >
                    الكل ({workspaceKpis.total})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setChildStatusFilter((prev) =>
                        prev === 'remaining' ? 'all' : 'remaining'
                      )
                    }
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      childStatusFilter === 'remaining'
                        ? 'bg-[#7A1C32] text-white'
                        : 'bg-white text-[#7A1C32] hover:bg-[#FDF2F4]'
                    }`}
                  >
                    المتبقي فقط ({workspaceKpis.draft + workspaceKpis.notEvaluated})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setChildStatusFilter((prev) =>
                        prev === 'evaluated' ? 'all' : 'evaluated'
                      )
                    }
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      childStatusFilter === 'evaluated'
                        ? 'bg-[#15803d] text-white'
                        : 'bg-white text-[#15803d] hover:bg-[#f0fdf4]'
                    }`}
                  >
                    المكتمل فقط ({workspaceKpis.evaluated})
                  </button>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#15803d] to-[#22c55e] transition-all duration-300"
                  style={{
                    width: `${
                      workspaceKpis.total > 0
                        ? Math.round((workspaceKpis.evaluated / workspaceKpis.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setChildStatusFilter((prev) => (prev === 'evaluated' ? 'all' : 'evaluated'))
                }
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-right transition ${
                  childStatusFilter === 'evaluated'
                    ? 'border-[#15803d] bg-[#dcfce7] ring-2 ring-[#86efac]'
                    : 'border-[#bbf7d0] bg-[#f0fdf4]/70 hover:bg-[#f0fdf4]'
                }`}
              >
                <div>
                  <div className="text-[11px] font-bold text-[#15803d]">تم التقييم</div>
                  <div className="text-lg font-black tabular-nums text-[#14532d]">
                    {workspaceKpis.evaluated}
                  </div>
                </div>
                <CheckCircle2 className="h-5 w-5 text-[#15803d]" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setChildStatusFilter((prev) => (prev === 'draft' ? 'all' : 'draft'))
                }
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-right transition ${
                  childStatusFilter === 'draft'
                    ? 'border-amber-500 bg-amber-100/70 ring-2 ring-amber-200'
                    : 'border-amber-200 bg-amber-50/60 hover:bg-amber-50'
                }`}
              >
                <div>
                  <div className="text-[11px] font-bold text-amber-800">مسودة</div>
                  <div className="text-lg font-black tabular-nums text-amber-900">
                    {workspaceKpis.draft}
                  </div>
                </div>
                <Clock className="h-5 w-5 text-amber-600" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setChildStatusFilter((prev) =>
                    prev === 'not_evaluated' ? 'all' : 'not_evaluated'
                  )
                }
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-right transition ${
                  childStatusFilter === 'not_evaluated'
                    ? 'border-slate-500 bg-slate-100 ring-2 ring-slate-200'
                    : 'border-sage-200 bg-sage-50/50 hover:bg-sage-50'
                }`}
              >
                <div>
                  <div className="text-[11px] font-bold text-slate-600">لم يتم التقييم</div>
                  <div className="text-lg font-black tabular-nums text-slate-800">
                    {workspaceKpis.notEvaluated}
                  </div>
                </div>
                <Users className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            </div>
          )}

          {workspace.assignments.length === 0 ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
              {loc.noAssignmentsMsg}
            </div>
          ) : workspace.children.length === 0 ? (
            <div className="mt-5 rounded-xl border border-sage-200 bg-ivory p-5 text-center">
              <p className="text-sm font-bold text-emerald-deep">
                {loc.noChildrenMsg}
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {/* 2. شريط التصنيف حسب المستوى والقسم والبحث بالاسم */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="level-filter-select"
                    className="mb-1 block text-[11px] font-bold text-emerald-deep"
                  >
                    المستوى الدراسي (PS / MS / GS)
                  </label>
                  <select
                    id="level-filter-select"
                    value={selectedLevelFilter}
                    onChange={(e) => {
                      const nextLvl = e.target.value;
                      setSelectedLevelFilter(nextLvl);
                      setSelectedClassFilter('all');
                      const matching = workspace.children.filter(
                        (c) => nextLvl === 'all' || c.levelId === nextLvl
                      );
                      if (matching.length > 0 && !matching.some((c) => c.id === selectedChildId)) {
                        setSelectedChildId(matching[0].id);
                      }
                    }}
                    className="h-10 w-full rounded-xl border border-sage-300 bg-white px-3 text-xs font-bold text-emerald-deep focus:border-emerald-brand focus:outline-none"
                  >
                    <option value="all">كل المستويات ({assignedLevelsList.length})</option>
                    {assignedLevelsList.map((lvl) => (
                      <option key={lvl.levelId} value={lvl.levelId}>
                        {lvl.levelNameFr} ({lvl.levelCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="class-filter-select"
                    className="mb-1 block text-[11px] font-bold text-emerald-deep"
                  >
                    القسم ({classesForSelectedLevel.length})
                  </label>
                  <select
                    id="class-filter-select"
                    value={selectedClassFilter}
                    onChange={(e) => {
                      const nextClassId = e.target.value;
                      setSelectedClassFilter(nextClassId);
                      const matching = workspace.children.filter(
                        (c) =>
                          (selectedLevelFilter === 'all' || c.levelId === selectedLevelFilter) &&
                          (nextClassId === 'all' || c.classId === nextClassId)
                      );
                      if (matching.length > 0 && !matching.some((c) => c.id === selectedChildId)) {
                        setSelectedChildId(matching[0].id);
                      }
                    }}
                    className="h-10 w-full rounded-xl border border-sage-300 bg-white px-3 text-xs font-bold text-emerald-deep focus:border-emerald-brand focus:outline-none"
                  >
                    <option value="all">كل الأقسام التابعة</option>
                    {classesForSelectedLevel.map((cls) => {
                      const cnt = workspace.children.filter((c) => c.classId === cls.classId).length;
                      return (
                        <option key={cls.classId} value={cls.classId}>
                          {cls.classCode} — {cls.levelCode} ({cnt})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="child-search-input"
                    className="mb-1 block text-[11px] font-bold text-emerald-deep"
                  >
                    البحث عن طفل بالاسم أو النسب ({filteredChildrenList.length})
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="child-search-input"
                      type="text"
                      value={childSearchQuery}
                      onChange={(e) => setChildSearchQuery(e.target.value)}
                      placeholder="اكتب اسم الطفل أو نسبه للوصول السريع..."
                      className="h-10 w-full rounded-xl border border-sage-300 bg-ivory/40 pr-9 pl-3 text-xs font-semibold text-slate-900 focus:border-emerald-brand focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 3. بطاقات الأطفال مع شارات حالة التقييم الحقيقية + زر طيّ القائمة للهواتف */}
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600">
                  لائحة الأطفال ({filteredChildrenList.length})
                </span>
                <button
                  type="button"
                  onClick={() => setChildrenListCollapsed((v) => !v)}
                  className="cursor-pointer rounded-lg border border-[#E4D4B7] bg-[#FAF6EE] px-2.5 py-1 text-[11px] font-bold text-[#5C1224] transition hover:bg-[#FBF4E4]"
                >
                  {childrenListCollapsed ? 'إظهار لائحة الأطفال' : 'إخفاء لائحة الأطفال للتركيز'}
                </button>
              </div>
              {childrenListCollapsed ? null : filteredChildrenList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-sage-300 bg-ivory/60 p-4 text-center text-xs text-slate-600">
                  لا يوجد أطفال مطابقون للبحث أو التصفية الحالية.
                </div>
              ) : (
                <div className="max-h-[260px] overflow-y-auto rounded-2xl border border-sage-200 bg-sage-50/40 p-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredChildrenList.map((ch) => {
                      const info = childEvalStatusMap.get(ch.id) || {
                        state: 'not_evaluated' as const,
                        percent: 0,
                        validationStatus: null,
                      };
                      const isActive = ch.id === selectedChildId;
                      const cardStyle =
                        info.state === 'evaluated'
                          ? 'border-[#86efac] bg-[#f0fdf4]'
                          : info.state === 'draft'
                            ? 'border-amber-300 bg-amber-50/70'
                            : 'border-sage-200 bg-white';
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSelectChildCard(ch.id)}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-right transition ${cardStyle} ${
                            isActive
                              ? 'ring-2 ring-[#7A1C32] shadow-xs'
                              : 'hover:border-[#0284C7]/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-extrabold text-emerald-deep">
                              {ch.fullName}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                              <span className="font-mono font-bold text-[#0369A1]">
                                {ch.classCode}
                              </span>
                              <span>•</span>
                              <span>{ch.levelCode}</span>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {info.state === 'evaluated' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#dcfce7] px-2 py-0.5 text-[10px] font-extrabold text-[#15803d] ring-1 ring-[#86efac]">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>تم التقييم</span>
                              </span>
                            ) : info.state === 'draft' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-300">
                                <Clock className="h-3 w-3" />
                                <span>مسودة {info.percent}%</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                لم يتم التقييم
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* شريط الطفل المحدد حالياً + اختيار المادة إن كانت متعددة */}
              {selectedChild && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sage-200 bg-[#F0F9FF]/60 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#7A1C32] text-white">
                      <GraduationCap className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="font-extrabold text-emerald-deep">
                        {selectedChild.fullName}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {formatLevelLabel(selectedChild)} •{' '}
                        <span className="font-mono font-bold text-[#0369A1]">
                          {selectedChild.classCode}
                        </span>
                      </div>
                    </div>
                  </div>

                  {allowedSpecialtiesForChild.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {allowedSpecialtiesForChild.map((spCode) => {
                        const spLoc = getSpecialtyLocale(spCode);
                        const isSelected = selectedSpecialty === spCode;
                        const isSaved = workspace.savedAssessments.some(
                          (a) =>
                            a.childId === selectedChildId &&
                            a.periodId === selectedPeriodId &&
                            a.specialty === spCode
                        );
                        return (
                          <button
                            key={spCode}
                            type="button"
                            onClick={() => setSelectedSpecialty(spCode)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                              isSelected
                                ? 'border-[#7A1C32] bg-[#7A1C32] text-white shadow-xs'
                                : 'border-sage-200 bg-white text-emerald-deep hover:bg-sage-50'
                            }`}
                          >
                            <BookOpenCheck className="h-3.5 w-3.5" />
                            <span>{spLoc.sectionTitle}</span>
                            {isSaved && (
                              <CheckCircle2
                                className={`h-3.5 w-3.5 ${
                                  isSelected ? 'text-sky-200' : 'text-[#15803d]'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* رسالة منع تكرار الاستمارة مع زر التعديل الواضح عند وجود استمارة سابقة لنفس المربي */}
              {isSelectedChildAlreadyEvaluated && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                  <div className="flex items-center gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <div className="font-extrabold">
                        لقد سبق لك تعبئة استمارة هذا الطفل
                      </div>
                      <div className="mt-0.5 text-[11px] text-amber-900">
                        {isLockedValidated
                          ? 'هذه الاستمارة مرسلة/مصادق عليها حالياً ولا يمكن إنشاء استمارة مكررة لها.'
                          : 'تم فتح استمارتك المحفوظة تلقائياً حتى لا تتكرر؛ يمكنك مراجعتها وتعديلها مباشرة.'}
                      </div>
                    </div>
                  </div>
                  {!isLockedValidated && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        formSectionRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        })
                      }
                      className="border-amber-400 bg-white text-amber-900 hover:bg-amber-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>تعديل الاستمارة</span>
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {selectedChild && selectedSpecialty && (
        <div ref={formSectionRef} className="mt-5 space-y-4">
          {loadingForm ? (
            <div className="rounded-2xl border border-sage-200 bg-white p-8 text-center text-xs text-sage-600">
              {loc.loadingFormMsg}
            </div>
          ) : (
            <>
              {/* بطاقة مؤشر اكتمال الاستمارة التفاعلي والأجزاء الناقصة + حالة الحفظ التلقائي */}
              <section className="rounded-2xl border border-sage-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sage-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-emerald-deep">
                      مؤشر اكتمال الاستمارة
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                        liveFormCompletion.isComplete
                          ? 'border-[#86efac] bg-[#dcfce7] text-[#15803d]'
                          : 'border-[#fdba74] bg-[#ffedd5] text-[#c2410c]'
                      }`}
                    >
                      {liveFormCompletion.percent}%{' '}
                      {liveFormCompletion.isComplete ? '• مكتملة' : '• غير مكتملة'}
                    </span>
                  </div>

                  {/* مؤشر الحفظ التلقائي للمسودة */}
                  {!isLockedValidated && (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold">
                      {autoSaveState === 'saving' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-sky-800">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>جارٍ الحفظ...</span>
                        </span>
                      )}
                      {autoSaveState === 'pending' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-amber-800">
                          <Cloud className="h-3 w-3" />
                          <span>تعديلات قيد الحفظ التلقائي...</span>
                        </span>
                      )}
                      {autoSaveState === 'saved' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#86efac] bg-[#dcfce7] px-2.5 py-0.5 text-[#15803d]">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>
                            تم الحفظ تلقائياً
                            {lastUpdatedAt
                              ? ` (${new Date(lastUpdatedAt).toLocaleTimeString(timeLocale, {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })})`
                              : ''}
                          </span>
                        </span>
                      )}
                      {(autoSaveState === 'error' || autoSaveState === 'offline') && (
                        <button
                          type="button"
                          onClick={() => void performAutoSave()}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-red-700 transition hover:bg-red-100"
                          title={autoSaveError || 'تعذّر الحفظ'}
                        >
                          <CloudOff className="h-3 w-3" />
                          <span>
                            {autoSaveState === 'offline'
                              ? 'تعذر الحفظ (انقطاع الاتصال)'
                              : 'تعذر الحفظ — إعادة المحاولة'}
                          </span>
                          <RefreshCw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* تقدّم الجزء المسند إلى المربية / الأستاذ */}
                  <div className="rounded-xl border border-sage-100 bg-sage-50/50 p-3">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-emerald-deep">
                        جزؤك المسند ({selectedSpecialty})
                      </span>
                      <span className="tabular-nums text-emerald-deep">
                        {evaluatedCount} / {totalVisibleSkills} ({ownCompletionPercent}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          ownCompletionPercent === 100 ? 'bg-[#15803d]' : 'bg-[#0284C7]'
                        }`}
                        style={{ width: `${ownCompletionPercent}%` }}
                      />
                    </div>
                    <div className="mt-1.5 text-[10px] text-slate-600">
                      {ownCompletionPercent === 100
                        ? 'تم تقييم جميع المهارات المطلوبة في جزئك.'
                        : `تبقّت ${Math.max(0, totalVisibleSkills - evaluatedCount)} مهارة لاستكمال جزئك.`}
                    </div>
                  </div>

                  {/* الاكتمال الإجمالي للاستمارة عبر جميع المربيات والأساتذة */}
                  <div className="rounded-xl border border-sage-100 bg-sage-50/50 p-3">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-emerald-deep">
                        الاكتمال الإجمالي للاستمارة
                      </span>
                      <span className="tabular-nums text-emerald-deep">
                        {liveFormCompletion.percent}% ({liveFormCompletion.completedPartsCount}/
                        {liveFormCompletion.totalAssignedParts} أجزاء)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          liveFormCompletion.isComplete ? 'bg-[#15803d]' : 'bg-emerald-brand'
                        }`}
                        style={{ width: `${liveFormCompletion.percent}%` }}
                      />
                    </div>
                    <div className="mt-1.5 text-[10px] text-slate-600">
                      {liveFormCompletion.isComplete
                        ? 'جميع الأجزاء المطلوبة مكتملة (100%) — جاهزة للمصادقة النهائية.'
                        : 'لا يمكن المصادقة النهائية أو الإرسال لولي الأمر قبل اكتمال 100% من جميع الأجزاء.'}
                    </div>
                  </div>
                </div>

                {/* عرض الأجزاء والمهارات الناقصة لتسهيل الاستكمال */}
                {(missingOwnDomains.length > 0 || liveFormCompletion.missingParts.length > 0) && (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold">
                        الأجزاء التي ما زالت ناقصة:
                        {liveFormCompletion.missingParts.length > 0 && (
                          <span className="mr-1.5 font-normal">
                            {liveFormCompletion.missingParts
                              .map(
                                (p) =>
                                  `${p.specialty}${p.teacherName ? ` (${p.teacherName})` : ''}: ${p.partPercent}% (تبقّت ${p.remainingCount})`
                              )
                              .join(' • ')}
                          </span>
                        )}
                      </div>
                      {missingOwnDomains.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowMissingDetails((v) => !v)}
                          className="cursor-pointer font-bold text-emerald-brand underline"
                        >
                          {showMissingDetails
                            ? 'إخفاء المهارات الناقصة'
                            : `عرض المهارات الناقصة في جزئك (${totalVisibleSkills - evaluatedCount})`}
                        </button>
                      )}
                    </div>
                    {showMissingDetails && missingOwnDomains.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-amber-200/80 pt-2 text-[11px]">
                        {missingOwnDomains.map((dom) => (
                          <li key={dom.id}>
                            <strong>{dom.title}:</strong> تبقّت {dom.missingCount} من {dom.totalCount}{' '}
                            <span className="text-slate-600">
                              ({dom.missingSkillTitles.join('، ')}
                              {dom.missingCount > dom.missingSkillTitles.length ? '…' : ''})
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>

              {/* خانة غياب الطفل المرتبطة تلقائياً باستمارة التقييم */}
              <ChildAbsenceSummaryCard
                summary={absenceSummary}
                lang={primaryTeacherSpecialty === 'Français' ? 'fr' : 'ar'}
                compact
              />

              {/* زر إظهار المهارات المتبقية فقط للوصول السريع إلى 100% */}
              {!isLockedValidated && totalVisibleSkills > 0 && evaluatedCount < totalVisibleSkills && (
                <div className="flex items-center justify-between rounded-xl border border-[#E4D4B7] bg-[#FAF6EE] px-3.5 py-2 text-xs">
                  <span className="font-bold text-[#5C1224]">
                    {isPureEnglish
                      ? `Remaining skills: ${totalVisibleSkills - evaluatedCount}`
                      : primaryTeacherSpecialty === 'Français'
                        ? `Compétences restantes : ${totalVisibleSkills - evaluatedCount}`
                        : `المهارات المتبقية للوصول إلى 100%: ${totalVisibleSkills - evaluatedCount}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowUnassessedSkillsOnly((v) => !v)}
                    className={`cursor-pointer rounded-lg border px-3 py-1 text-[11px] font-extrabold transition ${
                      showUnassessedSkillsOnly
                        ? 'border-[#7A1C32] bg-[#7A1C32] text-white'
                        : 'border-[#7A1C32]/30 bg-white text-[#7A1C32] hover:bg-[#FDF2F4]'
                    }`}
                  >
                    {showUnassessedSkillsOnly
                      ? isPureEnglish
                        ? 'Show all skills'
                        : primaryTeacherSpecialty === 'Français'
                          ? 'Afficher tout'
                          : 'إظهار جميع المهارات'
                      : isPureEnglish
                        ? 'Show remaining only'
                        : primaryTeacherSpecialty === 'Français'
                          ? 'Restantes uniquement'
                          : 'إظهار المتبقية فقط'}
                  </button>
                </div>
              )}

              {activeDomains.map((domain) => {
                const displayedSkills = showUnassessedSkillsOnly
                  ? domain.visibleSkills.filter((sk) => !results[sk.id])
                  : domain.visibleSkills;
                if (showUnassessedSkillsOnly && displayedSkills.length === 0) {
                  return null;
                }
                const options = getLocalizedScaleOptions(
                  selectedSpecialty,
                  domain.scaleType
                );
                const gridCols =
                  options.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-3';
                const domTitle = pickDomainTitle(
                  selectedSpecialty,
                  domain.titleAr,
                  domain.titleFr
                );

                return (
                  <section
                    key={domain.id}
                    className="rounded-2xl border border-sage-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sage-100 pb-3">
                      <h2 className="text-sm font-bold text-emerald-deep sm:text-base">
                        {domTitle}
                      </h2>
                      {!isLockedValidated && domain.visibleSkills.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickFillDomain(
                              domain.visibleSkills.map((s) => s.id),
                              'acquired'
                            )
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#86efac] bg-[#f0fdf4] px-2.5 py-1 text-[11px] font-bold text-[#15803d] transition hover:bg-[#dcfce7]"
                          title="تحديد جميع مهارات هذا المجال كمكتسبة مع إمكانية تعديل كل مهارة على حدة"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {isPureEnglish
                              ? 'Quick fill: All Acquired'
                              : selectedSpecialty === 'Français'
                                ? 'Tout cocher : Acquis'
                                : domain.scaleType === 'quran_3'
                                  ? 'تحديد الكل: حفظها وأتقنها'
                                  : 'تحديد الكل: مكتسب'}
                          </span>
                        </button>
                      )}
                    </div>

                    {displayedSkills.length === 0 ? (
                      <p className="mt-3 rounded-xl bg-ivory px-3.5 py-2.5 text-xs text-sage-600">
                        {loc.emptyDomainMsg}
                      </p>
                    ) : (
                      <div className="mt-3 divide-y divide-sage-100">
                        {displayedSkills.map((skill, idx) => {
                          const currentVal = results[skill.id];
                          const prevSub =
                            idx > 0
                              ? displayedSkills[idx - 1].subTitle
                              : null;
                          const skTitle = pickSkillTitle(
                            selectedSpecialty,
                            skill.titleAr,
                            skill.titleFr
                          );

                          return (
                            <div
                              key={skill.id}
                              className="py-3.5 first:pt-1 last:pb-1"
                            >
                              {skill.subTitle &&
                                skill.subTitle !== prevSub &&
                                skill.subTitle !== domTitle && (
                                  <div className="mb-2 rounded-lg bg-sage-50 px-3 py-1.5 text-xs font-bold text-sage-700">
                                    {skill.subTitle}
                                  </div>
                                )}
                              <div className="mb-2.5 flex items-start gap-2">
                                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-soft text-[11px] font-bold text-emerald-deep">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-slate-900">
                                    {skTitle}
                                  </div>
                                  {!isPureEnglish && skill.descriptionAr && (
                                    <div className="mt-0.5 text-xs text-slate-500">
                                      {skill.descriptionAr}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className={`grid ${gridCols} gap-2`}>
                                {options.map((opt) => {
                                  const active = currentVal === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() =>
                                        handleSelectStatus(skill.id, opt.value)
                                      }
                                      aria-pressed={active}
                                      className={`flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                                        active
                                          ? opt.activeClass
                                          : 'border-sage-200 bg-ivory/70 text-slate-700 hover:border-sage-300 hover:bg-sage-100/60'
                                      }`}
                                    >
                                      <span
                                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                                        style={{
                                          backgroundColor: active
                                            ? '#ffffff'
                                            : opt.dotColor,
                                        }}
                                      />
                                      <span>{opt.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}

              {/* قسم الملاحظات التربوية بلغة التخصص */}
              <section className="rounded-2xl border border-sage-200 bg-white p-5 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-sage-100 pb-3">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-emerald-deep sm:text-base">
                    <Sparkles className="h-4 w-4 text-[#B8862D]" />
                    <span>{loc.notesTitle}</span>
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isLockedValidated && (
                      <button
                        type="button"
                        onClick={handleAutoGenerateNotes}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E8C97E] bg-gradient-to-l from-[#FBF4E4] to-[#FAF6EE] px-3 py-1.5 text-[11px] font-extrabold text-[#8F641B] shadow-xs transition hover:brightness-95"
                        title="توليد مسودة ملاحظات وتوصيات تربوية تلقائياً من نتائج الطفل الحالية"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#B8862D]" />
                        <span>
                          {isPureEnglish
                            ? 'Auto-generate smart notes'
                            : primaryTeacherSpecialty === 'Français'
                              ? 'Générer observations auto'
                              : 'توليد ملاحظات ذكية من النتائج'}
                        </span>
                      </button>
                    )}
                    <span className="rounded-full bg-sage-100 px-2.5 py-0.5 text-[11px] font-medium text-sage-700">
                      {loc.optionalBadge}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {loc.generalNotesLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={generalNotes}
                      disabled={isLockedValidated}
                      onChange={(e) => {
                        setGeneralNotes(e.target.value);
                        markDirty();
                      }}
                      placeholder={loc.generalNotesPlaceholder}
                      className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-emerald-brand focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {loc.difficultiesLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={difficulties}
                      disabled={isLockedValidated}
                      onChange={(e) => {
                        setDifficulties(e.target.value);
                        markDirty();
                      }}
                      placeholder={loc.difficultiesPlaceholder}
                      className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-emerald-brand focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {loc.supportNeededLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={supportNeeded}
                      disabled={isLockedValidated}
                      onChange={(e) => {
                        setSupportNeeded(e.target.value);
                        markDirty();
                      }}
                      placeholder={loc.supportNeededPlaceholder}
                      className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-emerald-brand focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {loc.recommendationsLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={recommendations}
                      disabled={isLockedValidated}
                      onChange={(e) => {
                        setRecommendations(e.target.value);
                        markDirty();
                      }}
                      placeholder={loc.recommendationsPlaceholder}
                      className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-emerald-brand focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                <label className="mt-3.5 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={shareWithParent}
                    disabled={isLockedValidated}
                    onChange={(e) => {
                      setShareWithParent(e.target.checked);
                      markDirty();
                    }}
                    className="h-4 w-4 rounded border-sage-300 accent-emerald-brand"
                  />
                  <span>{loc.shareWithParentLabel}</span>
                </label>
              </section>

              {/* مساحة التوقيع الإلكتروني للمربية أو الأستاذ */}
              <SignaturePadCard
                teacherName={workspace.teacher.fullName}
                savedSignatureDataUrl={teacherSignatureDataUrl}
                savedSignedAt={teacherSignedAt}
                disabled={isLockedValidated}
                saving={savingSignature}
                dir={loc.dir}
                onSaveSignature={handleSaveSignature}
                onClearSavedSignature={handleClearSavedSignature}
              />

              {saveBanner && (
                <div
                  className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold ${
                    saveBanner.tone === 'success'
                      ? 'border-[#86efac] bg-[#dcfce7] text-[#15803d]'
                      : 'border-[#fca5a5] bg-[#fee2e2] text-[#b91c1c]'
                  }`}
                >
                  {saveBanner.tone === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{saveBanner.text}</span>
                </div>
              )}

              {isLockedValidated && (
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    {validationStatus === 'sent_to_parent' || validationStatus === 'viewed_by_parent'
                      ? 'تمت المصادقة على هذه الاستمارة وإرسالها إلى ولي الأمر من طرف الإدارة (للتعديل أو الحذف يُرجى التواصل مع الإدارة).'
                      : validationStatus === 'validated'
                        ? 'هذه الاستمارة مصادق عليها من طرف الإدارة وجاهزة للإرسال إلى ولي الأمر (للتعديل أو الحذف يُرجى التواصل مع الإدارة).'
                        : 'تم إرسال هذه الاستمارة إلى الإدارة ولا يمكن حذفها أو تعديلها إلا بعد إعادة فتحها من طرف الإدارة.'}
                  </span>
                </div>
              )}

              <div className="sticky bottom-3 z-20 space-y-2.5 rounded-2xl border border-sage-200 bg-white/95 px-4 py-3 shadow-md backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sage-100 pb-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-emerald-deep">
                      تقدّم جزئك: {evaluatedCount} / {totalVisibleSkills} ({ownCompletionPercent}%)
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        ownCompletionPercent === 100
                          ? 'border-[#86efac] bg-[#dcfce7] text-[#15803d]'
                          : 'border-[#fdba74] bg-[#ffedd5] text-[#c2410c]'
                      }`}
                    >
                      {ownCompletionPercent === 100 ? 'جزؤك مكتمل' : 'جزؤك قيد الإنجاز'}
                    </span>
                  </div>
                  <div className="flex min-w-[200px] items-center gap-2">
                    <span className="font-semibold text-slate-600">
                      اكتمال استمارة الطفل الإجمالي:
                    </span>
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-sage-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          liveFormCompletion.isComplete ? 'bg-[#15803d]' : 'bg-emerald-brand'
                        }`}
                        style={{ width: `${liveFormCompletion.percent}%` }}
                      />
                    </div>
                    <span className="font-bold tabular-nums text-emerald-deep">
                      {liveFormCompletion.percent}%
                    </span>
                    <span className="text-[10px] text-slate-500">
                      ({liveFormCompletion.completedPartsCount}/{liveFormCompletion.totalAssignedParts} أجزاء)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="font-bold text-emerald-deep">
                    {loc.progressCounter(evaluatedCount, totalVisibleSkills)}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${validationMeta.badgeClass}`}
                  >
                    {validationMeta.labelAr}
                  </span>
                  <SyncStatusBadge
                    syncState={syncState}
                    lastSyncedAt={lastSyncedAt}
                    onSyncNow={() => void syncNow()}
                  />
                  {lastUpdatedAt && (
                    <span className="inline-block text-[11px] text-sage-600">
                      •{' '}
                      {loc.savedAtLabel(
                        new Date(lastUpdatedAt).toLocaleTimeString(timeLocale, {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      )}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isLockedValidated && (assessmentId || hasUnsavedWork) && (
                    <Button
                      variant="outline"
                      size="md"
                      onClick={() => void handleDeleteAssessment()}
                      disabled={saving}
                      title="حذف الاستمارة قبل الإرسال النهائي"
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                      <span className="text-red-700">حذف الاستمارة</span>
                    </Button>
                  )}
                  {nextUnassessedChild && (
                    <Button
                      variant="outline"
                      size="md"
                      onClick={handleNextUnassessedChild}
                      className="border-emerald-300 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100"
                      title={`الانتقال مباشرة إلى: ${nextUnassessedChild.fullName}`}
                    >
                      <Sparkles className="h-4 w-4 text-emerald-700" />
                      <span>
                        {isPureEnglish
                          ? 'Next unassessed child'
                          : primaryTeacherSpecialty === 'Français'
                            ? 'Enfant suivant non évalué'
                            : 'الطفل التالي غير المقيَّم'}
                      </span>
                    </Button>
                  )}
                  {workspace.children.length > 1 && (
                    <Button
                      variant="outline"
                      size="md"
                      onClick={handleNextChild}
                    >
                      <span>{loc.nextChildLabel}</span>
                      {loc.dir === 'ltr' ? (
                        <ChevronRight className="h-4 w-4" />
                      ) : (
                        <ChevronLeft className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                  {!isLockedValidated && (
                    <>
                      {dirtyVersion > 0 && (
                        <Button
                          variant="outline"
                          size="md"
                          onClick={() => void handleCancelUnsavedEdits()}
                          disabled={saving || loadingForm}
                          title="إلغاء التعديلات غير المحفوظة والعودة لآخر نسخة محفوظة"
                        >
                          <span>
                            {isPureEnglish
                              ? 'Cancel'
                              : primaryTeacherSpecialty === 'Français'
                                ? 'Annuler'
                                : 'إلغاء'}
                          </span>
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="md"
                        onClick={() => void handleSave(false)}
                        disabled={saving}
                        title="تعديل وحفظ الجزء المكلف به"
                      >
                        {assessmentId ? <Edit3 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                        <span>
                          {saving
                            ? loc.savingLabel
                            : assessmentId
                              ? 'تعديل وحفظ'
                              : loc.saveButtonLabel}
                        </span>
                      </Button>
                      {assessmentId && (
                        <Button
                          variant="outline"
                          size="md"
                          onClick={() => void handleValidateCompleted()}
                          disabled={saving}
                          className={
                            formProgress && !formProgress.isFormComplete ? 'opacity-65' : ''
                          }
                          title={
                            formProgress && !formProgress.isFormComplete
                              ? `المصادقة متاحة فقط عند اكتمال 100% من جميع الأجزاء (الحالي: ${formProgress.formCompletionPercent}%)`
                              : 'المصادقة على الاستمارة المكتملة'
                          }
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                          <span>مصادقة</span>
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        size="md"
                        onClick={() => void handleSave(true)}
                        disabled={saving || !teacherSignatureDataUrl}
                        title={
                          !teacherSignatureDataUrl
                            ? 'يرجى إضافة وتأكيد التوقيع الإلكتروني أولاً قبل الإرسال إلى الإدارة'
                            : 'إرسال الاستمارة الموقّعة إلى الإدارة'
                        }
                      >
                        <Send className="h-4 w-4" />
                        <span>إرسال إلى الإدارة</span>
                      </Button>
                    </>
                  )}
                </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
      </>
      )}
    </main>
  );
}
