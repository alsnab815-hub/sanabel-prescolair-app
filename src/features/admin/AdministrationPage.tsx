import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  BookHeart,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  Eye,
  GraduationCap,
  KeyRound,
  LayoutGrid,
  Plus,
  Printer,
  RotateCcw,
  School,
  Search,
  Send,
  Square,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { useSyncStatus } from '../../application/useSyncStatus';
import { apiRequest } from '../../data/apiClient';
import {
  getStatusMeta,
  getValidationStatusMeta,
  SPECIALTIES,
  type AdminAnalyticsResponse,
  type AdminBootstrapResponse,
  type AssessmentSummaryDto,
  type ChildDto,
  type EvaluationStatus,
  type GeneratedCredentialDto,
  type ParentPortalResponse,
  type ScaleType,
  type Specialty,
  type TeacherDto,
  type TeacherGeneratedCredentialDto,
} from '../../domain/officialTypes';
import { AdminHubHome } from './AdminHubHome';
import { AdminSmartDashboard } from './AdminSmartDashboard';
import { AdminActivityPanel } from './AdminActivityPanel';
import { CurriculumManager } from './CurriculumManager';
import { CredentialsPrintPanel } from './CredentialsPrintPanel';
import { InstitutionSettingsPanel } from './InstitutionSettingsPanel';
import { ChildrenDuasSection } from '../duas/ChildrenDuasSection';
import { ChildCertificatesSection } from '../certificates/ChildCertificatesSection';
import {
  downloadCredentialsTextFile,
  downloadOfficialChildReportPdfDirect,
  downloadTeachersCredentialsPdfDirect,
  printChildrenListPdf,
  printClassSummaryReportPdf,
  printCredentialsBatch,
  printOfficialChildReport,
  printTeacherCredentialsBatch,
  printTeachersListPdf,
} from '../reports/officialPdfBuilder';
import { SyncStatusBadge } from '../../components/ui/SyncStatusBadge';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  Modal,
} from '../../components/ui/Primitives';

type AdminTab =
  | 'hub'
  | 'dashboard'
  | 'children'
  | 'classes'
  | 'teachers'
  | 'parents'
  | 'credentials'
  | 'curriculum'
  | 'results'
  | 'duas'
  | 'activity'
  | 'settings';

export function AdministrationPage() {
  const { notify } = useAuth();
  const [data, setData] = useState<AdminBootstrapResponse | null>(null);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AdminTab>('hub');

  // فلاتر الأطفال
  const [filterLevelId, setFilterLevelId] = useState('all');
  const [filterClassId, setFilterClassId] = useState('all');

  // نموذج الطفل وحساب ولي الأمر المولّد تلقائياً
  const [childModalOpen, setChildModalOpen] = useState(false);
  const [editingChild, setEditingChild] = useState<ChildDto | null>(null);
  const [chName, setChName] = useState('');
  const [chLevelId, setChLevelId] = useState('');
  const [chClassId, setChClassId] = useState('');
  const [chParentName, setChParentName] = useState('');
  const [chParentEmail, setChParentEmail] = useState('');
  const [chParentPassword, setChParentPassword] = useState('');
  const [sessionPasswords, setSessionPasswords] = useState<Record<string, string>>({});
  const [createdCredModal, setCreatedCredModal] = useState<GeneratedCredentialDto | null>(null);
  const [createdTeacherCredModal, setCreatedTeacherCredModal] =
    useState<TeacherGeneratedCredentialDto | null>(null);
  const [teacherSessionPasswords, setTeacherSessionPasswords] = useState<
    Record<string, string>
  >({});

  // نموذج المستوى والقسم
  const [levelModalOpen, setLevelModalOpen] = useState(false);
  const [lvlCode, setLvlCode] = useState('');
  const [lvlNameFr, setLvlNameFr] = useState('');
  const [lvlNameAr, setLvlNameAr] = useState('');

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [clsCode, setClsCode] = useState('');
  const [clsLevelId, setClsLevelId] = useState('');

  // نموذج المربية / الأستاذ
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherDto | null>(null);
  const [viewingTeacher, setViewingTeacher] = useState<TeacherDto | null>(null);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherSpecFilter, setTeacherSpecFilter] = useState<string>('all');
  const [teacherStatusFilter, setTeacherStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [tName, setTName] = useState('');
  const [tEmail, setTEmail] = useState('');
  const [tUsername, setTUsername] = useState('');
  const [tPassword, setTPassword] = useState('');
  const [tSpecialties, setTSpecialties] = useState<Specialty[]>(['Arabe']);
  const [tLevels, setTLevels] = useState<string[]>([]);
  const [tClassIds, setTClassIds] = useState<string[]>([]);

  // نموذج حساب ولي الأمر
  const [parentModalOpen, setParentModalOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pPassword, setPPassword] = useState('');
  const [pChildId, setPChildId] = useState('');

  // السنة الدراسية وتفاصيل النتائج
  const [newYearLabel, setNewYearLabel] = useState('');
  const [resPeriodFilter, setResPeriodFilter] = useState('all');
  const [resClassFilter, setResClassFilter] = useState('all');
  const [resSpecialtyFilter, setResSpecialtyFilter] = useState('all');
  const [resStatusFilter, setResStatusFilter] = useState<
    | 'all'
    | 'complete'
    | 'incomplete'
    | 'pending_validation'
    | 'validated'
    | 'sent_to_parent'
    | 'not_sent'
  >('all');
  const [selectedAssessmentIds, setSelectedAssessmentIds] = useState<string[]>([]);
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [sendingBatch, setSendingBatch] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<{
    summary: AssessmentSummaryDto;
    generalNotes: string;
    difficulties: string;
    supportNeeded: string;
    recommendations: string;
    shareWithParent: boolean;
  } | null>(null);
  const [savingAdminEdit, setSavingAdminEdit] = useState(false);
  const [detailModal, setDetailModal] = useState<{
    summary: AssessmentSummaryDto;
    results: Array<{
      skill_id: string;
      status: EvaluationStatus;
      title_ar: string;
      title_fr: string;
      domain_ar: string;
      domain_fr: string;
      scale_type: ScaleType;
    }>;
  } | null>(null);
  const [certModalReport, setCertModalReport] = useState<ParentPortalResponse | null>(null);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const [res, anal] = await Promise.all([
        apiRequest<AdminBootstrapResponse>('/api/admin/bootstrap'),
        apiRequest<AdminAnalyticsResponse>('/api/admin/analytics').catch(
          () => null
        ),
      ]);
      setData(res);
      if (anal) setFollowUpCount(anal.followUpList.length);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'تعذّر تحميل بيانات الإدارة.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const { syncState, lastSyncedAt, syncNow } = useSyncStatus(reload, {
    intervalMs: 25_000,
  });

  const isAssessmentFormComplete = (a: AssessmentSummaryDto): boolean =>
    Boolean(a.isFormComplete && (a.formCompletionPercent ?? 0) === 100);

  const isAssessmentEligibleToSend = (a: AssessmentSummaryDto): boolean =>
    a.validationStatus === 'validated' &&
    isAssessmentFormComplete(a) &&
    a.hasLinkedParent !== false;

  const getAssessmentIneligibleReason = (a: AssessmentSummaryDto): string | null => {
    if (
      a.validationStatus === 'sent_to_parent' ||
      a.validationStatus === 'viewed_by_parent'
    ) {
      return 'مرسلة مسبقاً إلى ولي الأمر';
    }
    if (!isAssessmentFormComplete(a)) {
      const pct = a.formCompletionPercent ?? 0;
      const pending = (a.pendingTeachers || [])
        .map((t) => `${t.teacherName} (${t.specialty})`)
        .join('، ');
      return `غير مكتملة (${pct}%${pending ? ` — لم يُكمل بعد: ${pending}` : ''})`;
    }
    if (a.validationStatus !== 'validated') {
      return 'غير مصادق عليها بعد من طرف الإدارة';
    }
    if (a.hasLinkedParent === false) {
      return 'لا يوجد حساب ولي أمر مرتبط بالطفل';
    }
    return null;
  };

  const handleValidateAssessment = async (a: AssessmentSummaryDto) => {
    if (!isAssessmentFormComplete(a)) {
      const pct = a.formCompletionPercent ?? 0;
      const pendingDetails = (a.pendingTeachers || [])
        .map((t) => {
          const remaining =
            t.requiredCount !== undefined && t.evaluatedCount !== undefined
              ? Math.max(0, t.requiredCount - t.evaluatedCount)
              : null;
          return `${t.teacherName} (${t.specialty}${remaining !== null ? ` — متبقي ${remaining} مهارة` : ` — ${t.partPercent}%`})`;
        })
        .join('، ');
      notify(
        `لا يمكن المصادقة النهائية قبل وصول اكتمال استمارة الطفل إلى 100% (الحالي: ${pct}%${pendingDetails ? ` • ${pendingDetails}` : ''}).`,
        'warning'
      );
      return;
    }
    if (!window.confirm(`المصادقة على استمارة "${a.childName}" (${a.specialty}) لتصبح جاهزة للإرسال إلى ولي الأمر؟`)) {
      return;
    }
    try {
      setBusyActionId(a.id);
      await apiRequest(`/api/admin/assessments/${a.id}/validate`, { method: 'POST' });
      notify('تمت المصادقة على الاستمارة وأصبحت جاهزة للإرسال إلى ولي الأمر.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّرت المصادقة على الاستمارة.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSendSingleAssessment = async (a: AssessmentSummaryDto) => {
    const reason = getAssessmentIneligibleReason(a);
    if (reason) {
      notify(`لا يمكن الإرسال: ${reason}.`, 'warning');
      return;
    }
    if (!window.confirm(`إرسال استمارة "${a.childName}" (${a.specialty}) إلى ولي الأمر الآن؟`)) {
      return;
    }
    try {
      setBusyActionId(a.id);
      await apiRequest(`/api/admin/assessments/${a.id}/send-to-parent`, { method: 'POST' });
      setSelectedAssessmentIds((prev) => prev.filter((id) => id !== a.id));
      notify(`تم إرسال استمارة "${a.childName}" إلى ولي الأمر بنجاح.`);
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر إرسال الاستمارة إلى ولي الأمر.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleBatchValidateSelected = async () => {
    const candidates = selectedAssessmentsList.filter(
      (a) =>
        isAssessmentFormComplete(a) &&
        a.validationStatus !== 'validated' &&
        a.validationStatus !== 'sent_to_parent' &&
        a.validationStatus !== 'viewed_by_parent'
    );
    if (candidates.length === 0) {
      notify(
        'لا توجد استمارات مكتملة (100%) وبانتظار المصادقة ضمن التحديد الحالي.',
        'warning'
      );
      return;
    }
    if (
      !window.confirm(
        `المصادقة النهائية على ${candidates.length} استمارة مكتملة (100%) لتصبح جاهزة للإرسال إلى أولياء الأمور؟`
      )
    ) {
      return;
    }
    try {
      setSendingBatch(true);
      let okCount = 0;
      for (const a of candidates) {
        await apiRequest(`/api/admin/assessments/${a.id}/validate`, { method: 'POST' });
        okCount++;
      }
      notify(`تمت المصادقة على ${okCount} استمارة بنجاح. يمكنك الآن إرسالها إلى أولياء الأمور.`);
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّرت المصادقة على بعض الاستمارات.', 'error');
    } finally {
      setSendingBatch(false);
    }
  };

  const handleBatchSendToParents = async (eligibleIds: string[]) => {
    if (eligibleIds.length === 0) {
      notify('لا توجد استمارات مؤهلة (مكتملة ومصادق عليها) ضمن التحديد الحالي.', 'warning');
      return;
    }
    try {
      setSendingBatch(true);
      const res = await apiRequest<{
        ok: boolean;
        sentCount: number;
        skippedAlreadySent: Array<{ id: string; childName: string; reason: string }>;
        rejected: Array<{ id: string; childName: string; reason: string }>;
      }>('/api/admin/assessments/send-to-parent', {
        method: 'POST',
        body: JSON.stringify({ assessmentIds: eligibleIds }),
      });
      setSendConfirmOpen(false);
      setSelectedAssessmentIds([]);
      const extraMsg =
        res.rejected.length > 0 || res.skippedAlreadySent.length > 0
          ? ` (تم تجاوز ${res.skippedAlreadySent.length} مرسلة مسبقاً ورفض ${res.rejected.length})`
          : '';
      notify(`تم إرسال ${res.sentCount} استمارة إلى أولياء الأمور بنجاح${extraMsg}.`);
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل إرسال الاستمارات إلى أولياء الأمور.', 'error');
    } finally {
      setSendingBatch(false);
    }
  };

  const handleReopenAssessment = async (a: AssessmentSummaryDto) => {
    if (!window.confirm(`إعادة فتح استمارة "${a.childName}" (${a.specialty}) لتمكين المربية من تعديلها؟`)) {
      return;
    }
    try {
      setBusyActionId(a.id);
      await apiRequest(`/api/admin/assessments/${a.id}/reopen`, { method: 'POST' });
      notify('تمت إعادة فتح الاستمارة للتعديل من طرف المربية.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّرت إعادة فتح الاستمارة.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const openEditAssessmentModal = (a: AssessmentSummaryDto) => {
    setEditingAssessment({
      summary: a,
      generalNotes: a.generalNotes || '',
      difficulties: a.difficulties || '',
      supportNeeded: a.supportNeeded || '',
      recommendations: a.recommendations || '',
      shareWithParent: a.shareWithParent,
    });
  };

  const handleSaveAdminEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssessment) return;
    try {
      setSavingAdminEdit(true);
      await apiRequest(`/api/admin/assessments/${editingAssessment.summary.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          generalNotes: editingAssessment.generalNotes,
          difficulties: editingAssessment.difficulties,
          supportNeeded: editingAssessment.supportNeeded,
          recommendations: editingAssessment.recommendations,
          shareWithParent: editingAssessment.shareWithParent,
        }),
      });
      notify('تم حفظ تعديلات الإدارة على الاستمارة بنجاح.');
      setEditingAssessment(null);
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ تعديلات الاستمارة.', 'error');
    } finally {
      setSavingAdminEdit(false);
    }
  };

  const handleDeleteAssessment = async (a: AssessmentSummaryDto) => {
    if (
      !window.confirm(
        `تحذير: سيتم حذف استمارة "${a.childName}" (${a.specialty}) نهائياً من قاعدة البيانات وستختفي من واجهة الإدارة والمربية وولي الأمر. هل تؤكد الحذف؟`
      )
    ) {
      return;
    }
    try {
      setBusyActionId(a.id);
      await apiRequest(`/api/admin/assessments/${a.id}`, { method: 'DELETE' });
      setSelectedAssessmentIds((prev) => prev.filter((id) => id !== a.id));
      notify('تم حذف الاستمارة نهائياً من قاعدة البيانات وجميع الواجهات.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حذف الاستمارة.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const activeYear = useMemo(
    () => data?.schoolYears.find((y) => y.isActive) ?? data?.schoolYears[0],
    [data]
  );

  if (loading && !data) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        جاري تحميل لوحة الإدارة...
      </div>
    );
  }
  if (!data) return null;

  // --- دوال الأطفال ---
  const openAddChild = () => {
    setEditingChild(null);
    setChName('');
    const firstLevel = data.levels[0]?.id ?? '';
    setChLevelId(firstLevel);
    const firstCls =
      data.classes.find((c) => c.levelId === firstLevel)?.id ??
      data.classes[0]?.id ??
      '';
    setChClassId(firstCls);
    setChParentName('');
    setChParentEmail('');
    setChParentPassword('');
    setChildModalOpen(true);
  };

  const openEditChild = (ch: ChildDto) => {
    setEditingChild(ch);
    setChName(ch.fullName);
    setChLevelId(ch.levelId);
    setChClassId(ch.classId);
    setChParentName('');
    setChParentEmail('');
    setChParentPassword('');
    setChildModalOpen(true);
  };

  const handleSaveChild = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingChild) {
        await apiRequest(`/api/admin/children/${editingChild.id}`, {
          method: 'PUT',
          body: JSON.stringify({ fullName: chName, classId: chClassId }),
        });
        notify('تم تحديث بيانات الطفل.');
      } else {
        const res = await apiRequest<{
          id: string;
          generatedCredentials: GeneratedCredentialDto | null;
        }>('/api/admin/children', {
          method: 'POST',
          body: JSON.stringify({
            fullName: chName,
            classId: chClassId,
            parentFullName: chParentName,
            parentEmail: chParentEmail,
            parentPassword: chParentPassword,
            autoGenerateParent: true,
          }),
        });
        if (res.generatedCredentials) {
          if (res.generatedCredentials.temporaryPassword) {
            setSessionPasswords((prev) => ({
              ...prev,
              [res.generatedCredentials!.parentId]:
                res.generatedCredentials!.temporaryPassword!,
            }));
          }
          setCreatedCredModal(res.generatedCredentials);
        }
        notify('تم تسجيل الطفل وتوليد حساب ولي الأمر تلقائياً.');
      }
      setChildModalOpen(false);
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل الحفظ.', 'error');
    }
  };

  const handleDeleteChild = async (ch: ChildDto) => {
    if (!window.confirm(`تأكيد حذف ملف الطفل «${ch.fullName}» نهائياً؟`)) return;
    try {
      await apiRequest(`/api/admin/children/${ch.id}`, { method: 'DELETE' });
      notify('تم حذف ملف الطفل.', 'info');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر الحذف.', 'error');
    }
  };

  // --- دوال المستويات والأقسام والإسناد ---
  const handleCreateLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/levels', {
        method: 'POST',
        body: JSON.stringify({
          code: lvlCode,
          nameFr: lvlNameFr,
          nameAr: lvlNameAr || lvlNameFr,
        }),
      });
      setLevelModalOpen(false);
      setLvlCode('');
      setLvlNameFr('');
      setLvlNameAr('');
      notify('تمت إضافة المستوى الدراسي.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل الإنشاء.', 'error');
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/classes', {
        method: 'POST',
        body: JSON.stringify({
          code: clsCode,
          name: clsCode,
          levelId: clsLevelId,
        }),
      });
      setClassModalOpen(false);
      setClsCode('');
      notify('تم إنشاء القسم بنجاح.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل إنشاء القسم.', 'error');
    }
  };

  const handleAssignSlot = async (
    classId: string,
    specialty: Specialty,
    teacherId: string
  ) => {
    try {
      await apiRequest('/api/admin/assignments', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          specialty,
          teacherId: teacherId || null,
        }),
      });
      notify('تم تحديث إسناد القسم بنجاح.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل الإسناد.', 'error');
    }
  };

  // --- دوال المربيات والأساتذة ---
  const openAddTeacher = () => {
    setEditingTeacher(null);
    setTName('');
    setTEmail('');
    setTUsername('');
    setTPassword('');
    setTSpecialties(['Arabe']);
    setTLevels([]);
    setTClassIds([]);
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (t: TeacherDto) => {
    setEditingTeacher(t);
    setTName(t.fullName);
    setTUsername(t.username || t.email || '');
    setTEmail(t.email && t.email.includes('@') ? t.email : '');
    setTPassword('');
    setTSpecialties(t.specialties.length > 0 ? t.specialties : ['Arabe']);
    setTLevels(t.levels);
    setTClassIds([...new Set(t.assignments.map((a) => a.classId))]);
    setTeacherModalOpen(true);
  };

  const handleToggleTeacherActive = async (t: TeacherDto) => {
    try {
      await apiRequest(`/api/admin/teachers/${t.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !t.isActive }),
      });
      notify(t.isActive ? 'تم تعطيل حساب المربية / الأستاذ.' : 'تم تفعيل حساب المربية / الأستاذ.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحديث حالة الحساب.', 'error');
    }
  };

  const handleResetTeacherPassword = async (
    t: TeacherDto,
    { printAfter = false }: { printAfter?: boolean } = {}
  ) => {
    const confirmMsg = printAfter
      ? `لا يمكن استرجاع كلمة المرور المشفّرة؛ سيتم توليد كلمة مرور مؤقتة جديدة من 5 أرقام لحساب "${t.fullName}" وإلغاء القديمة فوراً لطباعة بطاقة الدخول. متابعة؟`
      : `هل تريد إعادة تعيين كلمة مرور "${t.fullName}"؟ سيتم توليد كلمة مرور جديدة من 5 أرقام فقط وإلغاء صلاحية كلمة المرور القديمة فوراً.`;
    if (!window.confirm(confirmMsg)) return;
    try {
      const res = await apiRequest<{
        ok: boolean;
        teacherId: string;
        fullName: string;
        username: string;
        temporaryPassword: string;
      }>(`/api/admin/teachers/${t.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const cred: TeacherGeneratedCredentialDto = {
        teacherId: res.teacherId,
        fullName: res.fullName,
        username: res.username,
        specialties: t.specialties,
        classes: [...new Set(t.assignments.map((a) => a.classCode))],
        temporaryPassword: res.temporaryPassword,
      };
      setTeacherSessionPasswords((prev) => ({
        ...prev,
        [t.id]: res.temporaryPassword,
      }));
      setCreatedTeacherCredModal(cred);
      notify('تم توليد كلمة مرور جديدة من 5 أرقام وإلغاء كلمة المرور القديمة فوراً.');
      if (printAfter && data) {
        const opened = printTeacherCredentialsBatch(data.institution, [cred]);
        if (!opened) {
          notify('يرجى السماح بالنوافذ المنبثقة لفتح ورقة الطباعة A4.', 'warning');
        }
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر إعادة تعيين كلمة المرور.', 'error');
    }
  };

  const handleDownloadAllTeachersPdf = async (list: TeacherDto[]) => {
    if (!data || list.length === 0) return;
    try {
      setBusyActionId('print_all_teachers');
      const res = await apiRequest<{
        ok: boolean;
        institution: AdminBootstrapResponse['institution'];
        credentials: TeacherGeneratedCredentialDto[];
      }>('/api/admin/teachers/credentials/reset', {
        method: 'POST',
        body: JSON.stringify({
          teacherIds: list.map((t) => t.id),
          resetPasswords: false,
        }),
      });
      const enriched = res.credentials.map((c) => ({
        ...c,
        temporaryPassword: c.temporaryPassword || teacherSessionPasswords[c.teacherId] || null,
      }));
      await downloadTeachersCredentialsPdfDirect(
        res.institution,
        enriched,
        'بيانات_دخول_المربيات_والأساتذة.pdf'
      );
      notify(`تم تنزيل ملف PDF لبيانات دخول ${enriched.length} مربية/أستاذ بنجاح.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر إنشاء وتنزيل ملف PDF.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handlePrintSingleTeacherCredentials = async (t: TeacherDto) => {
    if (!data) return;
    const knownPin = teacherSessionPasswords[t.id] || t.savedPin || null;
    if (knownPin) {
      try {
        setBusyActionId(t.id);
        const cred: TeacherGeneratedCredentialDto = {
          teacherId: t.id,
          fullName: t.fullName,
          username: t.username || t.email || t.fullName,
          specialties: t.specialties,
          classes: [...new Set(t.assignments.map((a) => a.classCode))],
          temporaryPassword: knownPin,
        };
        await downloadTeachersCredentialsPdfDirect(
          data.institution,
          [cred],
          `بيانات_دخول_${t.fullName.replace(/\s+/g, '_')}.pdf`
        );
        notify(`تم تنزيل ملف PDF لبيانات دخول "${t.fullName}" بنجاح.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذّر تنزيل ملف PDF.', 'error');
      } finally {
        setBusyActionId(null);
      }
      return;
    }
    await handleResetTeacherPassword(t, { printAfter: true });
  };

  const handleDeleteTeacher = async (t: TeacherDto) => {
    if (!window.confirm(`هل تريد حذف حساب "${t.fullName}"؟ (يُمنع الحذف تلقائياً إذا كانت له تقييمات محفوظة)`)) {
      return;
    }
    try {
      await apiRequest(`/api/admin/teachers/${t.id}`, { method: 'DELETE' });
      notify('تم حذف حساب المربية / الأستاذ بنجاح.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حذف الحساب.', 'error');
    }
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTeacher) {
        await apiRequest(`/api/admin/teachers/${editingTeacher.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: tName,
            username: tUsername.trim() || tEmail.trim(),
            email: tEmail.trim() || null,
            password: tPassword || undefined,
            specialties: tSpecialties,
            levels: tLevels,
            classIds: tClassIds,
          }),
        });
        notify('تم تحديث حساب المربية / الأستاذ والأقسام المسندة.');
      } else {
        const primarySpecialty = tSpecialties[0] ?? 'Arabe';
        const assignments = tClassIds.map((classId) => ({
          classId,
          specialty: primarySpecialty,
        }));
        const res = await apiRequest<{
          id: string;
          generatedCredentials?: TeacherGeneratedCredentialDto;
        }>('/api/admin/teachers', {
          method: 'POST',
          body: JSON.stringify({
            fullName: tName,
            email: tEmail.trim() || undefined,
            username: tUsername.trim() || tEmail.trim() || undefined,
            password: tPassword || undefined,
            autoGenerate: true,
            specialties: tSpecialties,
            levels: tLevels,
            assignments,
          }),
        });
        if (res.generatedCredentials) {
          if (res.generatedCredentials.temporaryPassword) {
            setTeacherSessionPasswords((prev) => ({
              ...prev,
              [res.id]: res.generatedCredentials!.temporaryPassword!,
            }));
          }
          setCreatedTeacherCredModal(res.generatedCredentials);
        }
        notify('تم إنشاء حساب المربية / الأستاذ وتوليد بيانات الدخول تلقائياً.');
      }
      setTeacherModalOpen(false);
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ الحساب.', 'error');
    }
  };

  // --- دوال أولياء الأمور ---
  const handleCreateParent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/parents', {
        method: 'POST',
        body: JSON.stringify({
          fullName: pName,
          email: pEmail,
          password: pPassword,
          childId: pChildId,
        }),
      });
      setParentModalOpen(false);
      setPName('');
      setPEmail('');
      setPPassword('');
      notify('تم إنشاء حساب ولي الأمر وربطه بالطفل.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل إنشاء الحساب.', 'error');
    }
  };

  // --- السنة الدراسية والنتائج ---
  const handleAddSchoolYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearLabel.trim()) return;
    try {
      await apiRequest('/api/admin/school-years', {
        method: 'POST',
        body: JSON.stringify({ label: newYearLabel.trim(), makeActive: true }),
      });
      setNewYearLabel('');
      notify('تم إنشاء وتفعيل السنة الدراسية وفترتيها المعتمدتين.');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر الإضافة.', 'error');
    }
  };

  const handleOpenChildCertificates = async (
    targetChildId: string,
    targetPeriodId?: string
  ) => {
    try {
      const params = new URLSearchParams({ childId: targetChildId });
      if (targetPeriodId && targetPeriodId !== 'all') {
        params.set('periodId', targetPeriodId);
      }
      const report = await apiRequest<ParentPortalResponse>(
        `/api/admin/reports/child?${params.toString()}`
      );
      if (!report.certificates || report.certificates.length === 0) {
        notify(
          'لا توجد شهادات تقديرية مستحقة لهذا الطفل بعد بناءً على المهارات المقوَّمة في هذه الفترة.',
          'warning'
        );
        return;
      }
      setCertModalReport(report);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل الشهادات التقديرية.', 'error');
    }
  };

  const handleDownloadChildPdf = async (
    targetChildId: string,
    targetPeriodId?: string
  ) => {
    try {
      const params = new URLSearchParams({ childId: targetChildId });
      if (targetPeriodId && targetPeriodId !== 'all') {
        params.set('periodId', targetPeriodId);
      }
      const report = await apiRequest<ParentPortalResponse>(
        `/api/admin/reports/child?${params.toString()}`
      );
      const downloaded = await downloadOfficialChildReportPdfDirect(report);
      if (downloaded) {
        notify('تم تنزيل تقرير الطفل بصيغة PDF بنجاح.');
      } else {
        const opened = printOfficialChildReport(report);
        if (!opened) {
          notify('تعذّر تنزيل التقرير PDF.', 'warning');
        }
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر إصدار التقرير.', 'error');
    }
  };

  const openAssessmentDetails = async (summary: AssessmentSummaryDto) => {
    try {
      const res = await apiRequest<{
        results: Array<{
          skill_id: string;
          status: EvaluationStatus;
          title_ar: string;
          title_fr: string;
          domain_ar: string;
          domain_fr: string;
          scale_type: ScaleType;
        }>;
      }>(`/api/admin/assessments/${summary.id}`);
      setDetailModal({ summary, results: res.results });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر جلب التفاصيل.', 'error');
    }
  };

  const filteredChildren = data.children.filter((ch) => {
    if (filterLevelId !== 'all' && ch.levelId !== filterLevelId) return false;
    if (filterClassId !== 'all' && ch.classId !== filterClassId) return false;
    return true;
  });

  const filteredAssessments = data.assessments.filter((a) => {
    if (resPeriodFilter !== 'all' && a.periodId !== resPeriodFilter) return false;
    if (resClassFilter !== 'all' && a.classId !== resClassFilter) return false;
    if (resSpecialtyFilter !== 'all' && a.specialty !== resSpecialtyFilter)
      return false;
    const isSent =
      a.validationStatus === 'sent_to_parent' ||
      a.validationStatus === 'viewed_by_parent';
    if (resStatusFilter === 'complete' && !isAssessmentFormComplete(a)) return false;
    if (resStatusFilter === 'incomplete' && isAssessmentFormComplete(a)) return false;
    if (
      resStatusFilter === 'pending_validation' &&
      a.validationStatus !== 'submitted' &&
      a.validationStatus !== 'under_review'
    ) {
      return false;
    }
    if (resStatusFilter === 'validated' && a.validationStatus !== 'validated')
      return false;
    if (resStatusFilter === 'sent_to_parent' && !isSent) return false;
    if (resStatusFilter === 'not_sent' && isSent) return false;
    return true;
  });

  const selectedAssessmentsList = data.assessments.filter((a) =>
    selectedAssessmentIds.includes(a.id)
  );
  const selectedEligibleAssessments = selectedAssessmentsList.filter(
    isAssessmentEligibleToSend
  );
  const selectedIneligibleAssessments = selectedAssessmentsList.filter(
    (a) => !isAssessmentEligibleToSend(a)
  );
  const allFilteredSelected =
    filteredAssessments.length > 0 &&
    filteredAssessments.every((a) => selectedAssessmentIds.includes(a.id));

  const toggleSelectAssessment = (id: string) => {
    setSelectedAssessmentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllFiltered = () => {
    setSelectedAssessmentIds(filteredAssessments.map((a) => a.id));
  };

  const handleSelectReadyFiltered = () => {
    setSelectedAssessmentIds(
      filteredAssessments.filter(isAssessmentEligibleToSend).map((a) => a.id)
    );
  };

  const handleDeselectAll = () => {
    setSelectedAssessmentIds([]);
  };

  const tabs: Array<{
    id: AdminTab;
    labelAr: string;
    labelFr: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'dashboard',
      labelAr: 'لوحة القيادة والمتابعة',
      labelFr: 'Dashboard & Suivi',
      icon: BarChart3,
    },
    {
      id: 'children',
      labelAr: 'الأطفال',
      labelFr: 'Enfants',
      count: data.children.length,
      icon: Users,
    },
    {
      id: 'classes',
      labelAr: 'المستويات والأقسام',
      labelFr: 'Niveaux & Classes',
      count: data.classes.length,
      icon: School,
    },
    {
      id: 'teachers',
      labelAr: 'المربيات والأساتذة',
      labelFr: 'Éducatrices',
      count: data.teachers.length,
      icon: GraduationCap,
    },
    {
      id: 'parents',
      labelAr: 'أولياء الأمور',
      labelFr: 'Parents',
      count: data.parents.length,
      icon: UserCheck,
    },
    {
      id: 'credentials',
      labelAr: 'طباعة بيانات الدخول',
      labelFr: 'Identifiants PDF',
      icon: KeyRound,
    },
    {
      id: 'curriculum',
      labelAr: 'المجالات والقرآن',
      labelFr: 'Domaines & Coran',
      icon: BookOpen,
    },
    {
      id: 'results',
      labelAr: 'استمارات التقييم والاكتمال',
      labelFr: 'Fiches & Statut',
      count: data.assessments.length,
      icon: ClipboardList,
    },
    {
      id: 'duas',
      labelAr: 'أدعية الأطفال',
      labelFr: 'Invocations',
      icon: BookHeart,
    },
    {
      id: 'activity',
      labelAr: 'النشاط والتفاعلات',
      labelFr: 'Activité',
      icon: Activity,
    },
    {
      id: 'settings',
      labelAr: 'إعدادات المؤسسة',
      labelFr: 'Établissement',
      icon: Building2,
    },
  ];

  const activeTabMeta = tabs.find((t) => t.id === tab);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {tab === 'hub' ? (
        <AdminHubHome
          data={data}
          followUpCount={followUpCount}
          onSelect={(target) => {
            setTab(target);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ) : (
        <>
          {/* شريط العودة للرئيسية وعنوان القسم الحالي */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sage-200 bg-white px-4 py-3.5 shadow-xs sm:px-5">
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTab('hub')}
                title="العودة إلى لوحة البطاقات الرئيسية"
              >
                <ArrowRight className="h-4 w-4" />
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>الرئيسية</span>
              </Button>
              <div className="border-r border-sage-200 pr-3">
                <h1 className="text-base font-bold text-emerald-deep sm:text-lg">
                  {activeTabMeta?.labelAr || 'لوحة الإدارة'}
                </h1>
                <p className="text-[11px] text-sage-600" dir="ltr">
                  {activeTabMeta?.labelFr} • {activeYear?.label}
                </p>
              </div>
            </div>
            <SyncStatusBadge
              syncState={syncState}
              lastSyncedAt={lastSyncedAt}
              onSyncNow={() => void syncNow()}
            />
          </div>

          {/* شريط التنقل السريع بين الأقسام */}
          <nav className="flex gap-1.5 overflow-x-auto pb-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-emerald-brand bg-emerald-brand text-white shadow-xs'
                      : 'border-sage-200 bg-white text-slate-700 hover:bg-sage-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.labelAr}</span>
                  {t.count !== undefined && (
                    <span
                      className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-sage-100 text-sage-600'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </>
      )}

      {/* 0. لوحة القيادة التربوية الذكية وقائمة الأطفال الذين يحتاجون إلى متابعة */}
      {tab === 'dashboard' && <AdminSmartDashboard data={data} />}

      {/* سجل نشاط المستخدمين وتفاعلات أولياء الأمور (داخلي وحصري للإدارة) */}
      {tab === 'activity' && <AdminActivityPanel />}
      {tab === 'duas' && <ChildrenDuasSection />}

      {/* =================================================================== */}
      {/* 1. تبويب الأطفال */}
      {/* =================================================================== */}
      {tab === 'children' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterLevelId}
                onChange={(e) => {
                  setFilterLevelId(e.target.value);
                  setFilterClassId('all');
                }}
                className="h-10 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
              >
                <option value="all">جميع المستويات (Tous les niveaux)</option>
                {data.levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nameFr}
                  </option>
                ))}
              </select>

              <select
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
                className="h-10 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
              >
                <option value="all">جميع الأقسام (Toutes les classes)</option>
                {data.classes
                  .filter(
                    (c) =>
                      filterLevelId === 'all' || c.levelId === filterLevelId
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.levelCode}
                    </option>
                  ))}
              </select>
            </div>

            <Button onClick={openAddChild}>
              <Plus className="h-4 w-4" />
              تسجيل طفل جديد
            </Button>
          </div>

          {filteredChildren.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="لا يوجد أطفال مسجلون حالياً"
              description="لا يعرض النظام أي أسماء تجريبية؛ قم بتسجيل أطفال المؤسسة الفعليين ليظهروا للمربيات حسب أقسامهم."
              action={
                <Button onClick={openAddChild}>
                  <Plus className="h-4 w-4" />
                  إضافة أول طفل
                </Button>
              }
            />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-right text-xs">
                  <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                    <tr>
                      <th className="px-4 py-3 font-semibold">
                        Nom et prénom de l'enfant
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        Niveau scolaire
                      </th>
                      <th className="px-4 py-3 font-semibold">Classe</th>
                      <th className="px-4 py-3 font-semibold">
                        حساب ولي الأمر المرتبط
                      </th>
                      <th className="px-4 py-3 font-semibold">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-100">
                    {filteredChildren.map((ch) => (
                      <tr key={ch.id} className="hover:bg-ivory/60">
                        <td className="px-4 py-3 font-semibold text-emerald-deep">
                          {ch.fullName}
                        </td>
                        <td className="px-4 py-3 text-slate-700" dir="ltr">
                          {ch.levelNameFr}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-lg border border-gold-light bg-gold-soft px-2.5 py-0.5 font-mono font-bold text-gold-dark">
                            {ch.classCode}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {ch.parents && ch.parents.length > 0 ? (
                            ch.parents.map((p) => (
                              <span
                                key={p.id}
                                className="inline-block rounded bg-emerald-soft px-2 py-0.5 font-mono text-[11px] text-emerald-deep"
                                dir="ltr"
                              >
                                {p.username || p.email}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400">غير مربوط بعد</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditChild(ch)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:bg-red-50"
                              onClick={() => handleDeleteChild(ch)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. تبويب المستويات والأقسام وإسناد التخصصات */}
      {/* =================================================================== */}
      {tab === 'classes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              <strong>قاعدة Petite Section (PS):</strong> المربية المكلفة باللغة
              العربية هي نفسها المكلفة بتقويم القرآن الكريم تلقائياً. وفي{' '}
              <strong>MS</strong> و <strong>GS</strong> يمكن إسناد القرآن لأستاذ
              مستقل.
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setLevelModalOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                إضافة مستوى
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setClsLevelId(data.levels[0]?.id ?? '');
                  setClassModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                إضافة قسم
              </Button>
            </div>
          </div>

          <Card>
            <CardHeader
              title="جدول الأقسام وإسناد المربيات والأساتذة حسب التخصص"
              subtitle="CLGS1 – CLGS2 – CLGS3 • CLM1 – CLM2 • CLP1 – CLP2"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-right text-xs">
                <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                  <tr>
                    <th className="px-4 py-3 font-semibold">القسم (Classe)</th>
                    <th className="px-4 py-3 font-semibold">المستوى (Niveau)</th>
                    <th className="px-4 py-3 font-semibold">الأطفال</th>
                    {SPECIALTIES.map((sp) => (
                      <th key={sp.code} className="px-3 py-3 font-semibold">
                        {sp.labelAr}
                        <div className="text-[10px] font-normal text-slate-500">
                          {sp.code}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-sage-100">
                  {data.classes.map((cls) => {
                    const isPS = cls.levelCode === 'PS';
                    return (
                      <tr key={cls.id} className="hover:bg-ivory/50">
                        <td className="px-4 py-3 font-mono font-bold text-emerald-deep">
                          {cls.code}
                        </td>
                        <td className="px-4 py-3 text-slate-700" dir="ltr">
                          {cls.levelNameFr}
                        </td>
                        <td className="tabular-nums px-4 py-3 font-semibold">
                          {cls.childCount}
                        </td>
                        {SPECIALTIES.map((sp) => {
                          const current = data.assignments.find(
                            (a) =>
                              a.classId === cls.id && a.specialty === sp.code
                          );

                          if (isPS && sp.code === 'Coran') {
                            return (
                              <td key={sp.code} className="px-3 py-3">
                                <div className="rounded-lg border border-emerald-200 bg-emerald-soft/60 px-2.5 py-1.5 text-[11px] text-emerald-deep">
                                  <div className="font-semibold">
                                    {current?.teacherName || '— بانتظار العربية —'}
                                  </div>
                                  <div className="text-[10px] text-sage-600">
                                    تلقائي مع مربية العربية (PS)
                                  </div>
                                </div>
                              </td>
                            );
                          }

                          const eligibleTeachers = data.teachers.filter(
                            (t) =>
                              t.isActive &&
                              (t.specialties.includes(sp.code) ||
                                (isPS &&
                                  sp.code === 'Arabe' &&
                                  t.specialties.includes('Arabe')))
                          );

                          return (
                            <td key={sp.code} className="px-3 py-3">
                              <select
                                value={current?.teacherId ?? ''}
                                onChange={(e) =>
                                  handleAssignSlot(
                                    cls.id,
                                    sp.code,
                                    e.target.value
                                  )
                                }
                                className="h-9 w-full min-w-[145px] cursor-pointer rounded-lg border border-sage-200 bg-white px-2 text-xs text-slate-800 focus:border-emerald-brand focus:outline-none"
                              >
                                <option value="">— غير مسند —</option>
                                {eligibleTeachers.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.fullName}
                                  </option>
                                ))}
                              </select>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* 3. تبويب المربيات والأساتذة */}
      {/* =================================================================== */}
      {tab === 'teachers' && (() => {
        const q = teacherSearch.trim().toLowerCase();
        const filteredTeachers = data.teachers.filter((t) => {
          if (teacherSpecFilter !== 'all' && !t.specialties.includes(teacherSpecFilter as Specialty)) {
            return false;
          }
          if (teacherStatusFilter === 'active' && !t.isActive) return false;
          if (teacherStatusFilter === 'inactive' && t.isActive) return false;
          if (q) {
            const hay = `${t.fullName} ${t.username || ''} ${t.email || ''} ${t.assignments.map((a) => a.classCode).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sage-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={teacherSearch}
                  onChange={(e) => setTeacherSearch(e.target.value)}
                  placeholder="بحث بالاسم أو المستخدم أو القسم..."
                  className="h-9 w-56 rounded-xl border border-sage-200 pr-8 pl-3 text-xs focus:border-emerald-brand focus:outline-none"
                />
              </div>
              <select
                value={teacherSpecFilter}
                onChange={(e) => setTeacherSpecFilter(e.target.value)}
                className="h-9 rounded-xl border border-sage-200 bg-white px-2.5 text-xs"
              >
                <option value="all">كل التخصصات</option>
                {SPECIALTIES.map((sp) => (
                  <option key={sp.code} value={sp.code}>{sp.code}</option>
                ))}
              </select>
              <select
                value={teacherStatusFilter}
                onChange={(e) => setTeacherStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                className="h-9 rounded-xl border border-sage-200 bg-white px-2.5 text-xs"
              >
                <option value="all">كل الحالات</option>
                <option value="active">مفعّل</option>
                <option value="inactive">معطّل</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                disabled={busyActionId === 'print_all_teachers' || filteredTeachers.length === 0}
                onClick={() => void handleDownloadAllTeachersPdf(filteredTeachers)}
              >
                <Download className="h-4 w-4" />
                {busyActionId === 'print_all_teachers'
                  ? 'جاري إنشاء PDF...'
                  : 'تنزيل بيانات المربيات PDF'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const ok = printTeachersListPdf(data.institution, filteredTeachers);
                  if (!ok) notify('يرجى السماح بالنوافذ المنبثقة للطباعة PDF.', 'warning');
                }}
              >
                <Printer className="h-4 w-4" />
                طباعة اللائحة PDF
              </Button>
              <Button onClick={openAddTeacher}>
                <Plus className="h-4 w-4" />
                إضافة مربية / أستاذ
              </Button>
            </div>
          </div>

          {filteredTeachers.length === 0 ? (
            <EmptyState
              icon={<GraduationCap className="h-6 w-6" />}
              title="لا توجد حسابات مطابقة"
              description="عدّل معايير البحث أو أنشئ حساباً جديداً للمربية أو الأستاذ."
              action={
                <Button onClick={openAddTeacher}>إضافة مربية / أستاذ</Button>
              }
            />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-right text-xs">
                  <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                    <tr>
                      <th className="px-4 py-3 font-semibold">الاسم الكامل</th>
                      <th className="px-4 py-3 font-semibold">بيانات الدخول</th>
                      <th className="px-4 py-3 font-semibold">التخصص</th>
                      <th className="px-4 py-3 font-semibold">الأقسام المسندة</th>
                      <th className="px-4 py-3 font-semibold">آخر دخول</th>
                      <th className="px-4 py-3 font-semibold">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-100">
                    {filteredTeachers.map((t) => (
                      <tr key={t.id} className="hover:bg-ivory/50">
                        <td className="px-4 py-3 font-semibold text-emerald-deep">
                          <div className="flex items-center gap-2">
                            <span>{t.fullName}</span>
                            {!t.isActive && (
                              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                معطّل
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600" dir="ltr">
                          {t.username || t.email}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {t.specialties.map((s) => (
                              <span
                                key={s}
                                className="rounded-full bg-emerald-soft px-2 py-0.5 text-[10px] font-bold text-emerald-deep"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {t.assignments.length === 0 ? (
                            <span className="text-slate-400">غير مسند</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {t.assignments.map((a) => (
                                <span
                                  key={a.id}
                                  className="rounded border border-gold-light bg-gold-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-gold-dark"
                                >
                                  {a.classCode} ({a.specialty})
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-500">
                          {t.lastLogin
                            ? new Date(t.lastLogin).toLocaleDateString('ar-MA')
                            : 'لم يدخل بعد'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setViewingTeacher(t)}
                              title="عرض التفاصيل"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditTeacher(t)}
                              title="تعديل"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyActionId === t.id}
                              onClick={() => void handlePrintSingleTeacherCredentials(t)}
                              title="تنزيل بيانات الدخول PDF"
                            >
                              <Download className="h-3.5 w-3.5 text-emerald-brand" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleResetTeacherPassword(t)}
                              title="إعادة تعيين كلمة المرور (5 أرقام)"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleToggleTeacherActive(t)}
                            >
                              {t.isActive ? 'تعطيل' : 'تفعيل'}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleDeleteTeacher(t)}
                              title="حذف الحساب"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
        );
      })()}

      {/* =================================================================== */}
      {/* 4. تبويب حسابات أولياء الأمور */}
      {/* =================================================================== */}
      {tab === 'parents' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setPChildId(data.children[0]?.id ?? '');
                setParentModalOpen(true);
              }}
              disabled={data.children.length === 0}
            >
              <Plus className="h-4 w-4" />
              إنشاء حساب ولي أمر وربطه بطفل
            </Button>
          </div>

          {data.parents.length === 0 ? (
            <EmptyState
              icon={<UserCheck className="h-6 w-6" />}
              title="لا توجد حسابات أولياء أمور بعد"
              description={
                data.children.length === 0
                  ? 'قم بتسجيل الأطفال أولاً، ثم أنشئ حساب ولي الأمر واربطه بطفله.'
                  : 'أنشئ حساب ولي الأمر بالبريد الإلكتروني وكلمة المرور المشفرة لتمكينه من الاطلاع على نتائج طفله.'
              }
            />
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-right text-xs">
                  <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                    <tr>
                      <th className="px-4 py-3 font-semibold">ولي الأمر</th>
                      <th className="px-4 py-3 font-semibold">
                        البريد الإلكتروني للدخول
                      </th>
                      <th className="px-4 py-3 font-semibold">الطفل المرتبط</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-100">
                    {data.parents.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-semibold text-emerald-deep">
                          {p.fullName}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700" dir="ltr">
                          {p.username || p.email}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {p.children.map((c) => (
                              <span
                                key={c.id}
                                className="rounded-lg bg-emerald-soft px-2.5 py-1 font-semibold text-emerald-deep"
                              >
                                {c.fullName} ({c.classCode})
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 5. تبويب المجالات والمهارات والقرآن والأدعية */}
      {/* =================================================================== */}
      {tab === 'credentials' && (
        <CredentialsPrintPanel
          data={data}
          sessionPasswords={sessionPasswords}
          onRememberCredentials={(creds) => {
            setSessionPasswords((prev) => {
              const next = { ...prev };
              for (const c of creds) {
                if (c.parentId && c.temporaryPassword) {
                  next[c.parentId] = c.temporaryPassword;
                }
              }
              return next;
            });
          }}
          onReload={reload}
        />
      )}

      {tab === 'settings' && (
        <InstitutionSettingsPanel
          initial={data.institution}
          onSaved={reload}
        />
      )}

      {tab === 'curriculum' && (
        <CurriculumManager data={data} onReload={reload} />
      )}

      {/* =================================================================== */}
      {/* 6. تبويب السنة الدراسية والفترات ونتائج التقويمات */}
      {/* =================================================================== */}
      {tab === 'results' && (
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-deep">
                  <Calendar className="h-4 w-4 text-emerald-brand" />
                  السنة الدراسية والفترتان المعتمدتان (Première • Deuxième période)
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {data.schoolYears.map((sy) => (
                    <button
                      key={sy.id}
                      type="button"
                      onClick={async () => {
                        await apiRequest(
                          `/api/admin/school-years/${sy.id}/activate`,
                          { method: 'PUT' }
                        );
                        notify(`تم تفعيل السنة الدراسية ${sy.label}`);
                        await reload();
                      }}
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 font-mono text-xs font-bold ${
                        sy.isActive
                          ? 'border-emerald-brand bg-emerald-brand text-white'
                          : 'border-sage-200 bg-ivory text-slate-600'
                      }`}
                    >
                      {sy.label} {sy.isActive ? '✓' : ''}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-sage-600">
                  {data.periods
                    .filter((p) => p.schoolYearId === activeYear?.id)
                    .map((p) => (
                      <span
                        key={p.id}
                        className="rounded-lg bg-sage-50 px-2.5 py-1 font-medium"
                      >
                        {p.nameFr}
                      </span>
                    ))}
                </div>
              </div>

              <form onSubmit={handleAddSchoolYear} className="flex gap-2">
                <input
                  type="text"
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  placeholder="سنة جديدة مثال: 2027-2028"
                  dir="ltr"
                  className="h-9 rounded-xl border border-sage-200 px-3 text-xs"
                />
                <Button size="sm" type="submit" variant="outline">
                  إضافة سنة
                </Button>
              </form>
            </div>
          </Card>

          {/* جدول متابعة اكتمال التقويم المشترك وتنزيل تقارير PDF لكل طفل */}
          <Card>
            <CardHeader
              title="حالة اكتمال التقويم المشترك وتقارير PDF الموحدة"
              subtitle="متابعة مساهمة كل مربية وأستاذ في الاستمارة الواحدة للطفل وإصدار التقرير الرسمي A4"
            />
            {data.collaborativeReports.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                سجّل الأطفال أولاً لمتابعة حالة اكتمال تقاريرهم.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-right text-xs">
                  <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                    <tr>
                      <th className="px-4 py-3 font-semibold">الطفل والقسم</th>
                      <th className="px-4 py-3 font-semibold">الفترة</th>
                      <th className="px-4 py-3 font-semibold">مساهمات الأساتذة</th>
                      <th className="px-4 py-3 font-semibold">حالة الاكتمال</th>
                      <th className="px-4 py-3 font-semibold">تقرير PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-100">
                    {data.collaborativeReports
                      .filter((r) => {
                        if (resPeriodFilter !== 'all' && r.periodId !== resPeriodFilter) return false;
                        if (resClassFilter !== 'all' && r.classId !== resClassFilter) return false;
                        const isComplete = Boolean(r.isFormComplete && (r.completionPercent ?? 0) === 100);
                        if (resStatusFilter === 'complete' && !isComplete) return false;
                        if (resStatusFilter === 'incomplete' && isComplete) return false;
                        return true;
                      })
                      .map((r) => {
                        const pct = r.completionPercent ?? 0;
                        const isComplete = Boolean(r.isFormComplete && pct === 100);
                        const completedList = r.completedTeachers || r.slots.filter((s) => s.completed);
                        const pendingList = r.pendingTeachers || r.slots.filter((s) => !s.completed);
                        const badgeCls = isComplete
                          ? 'bg-[#dcfce7] text-[#15803d] border-[#86efac]'
                          : pct > 0
                            ? 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]'
                            : 'bg-sage-50 text-sage-700 border-sage-200';
                        return (
                          <tr key={`${r.childId}_${r.periodId}`} className="hover:bg-ivory/50">
                            <td className="px-4 py-2.5">
                              <div className="font-bold text-emerald-deep">{r.childName}</div>
                              <div className="text-[11px] text-slate-500" dir="ltr">
                                {r.classCode} • {r.levelCode}
                              </div>
                            </td>
                            <td className="px-4 py-2.5 font-medium" dir="ltr">
                              {r.periodNameFr}
                            </td>
                            <td className="px-4 py-2.5">
                              {r.slots.length === 0 ? (
                                <span className="text-[11px] text-slate-400">
                                  لم يُسند أساتذة لهذا القسم بعد
                                </span>
                              ) : (
                                <div className="space-y-1.5">
                                  {completedList.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="text-[10px] font-bold text-[#15803d]">
                                        أكملوا:
                                      </span>
                                      {completedList.map((sl) => (
                                        <span
                                          key={`done_${sl.specialty}`}
                                          className="inline-flex items-center gap-1 rounded-lg border border-[#86efac] bg-[#dcfce7] px-2 py-0.5 text-[10px] font-semibold text-[#15803d]"
                                        >
                                          <CheckCircle2 className="h-3 w-3" />
                                          {sl.teacherName} ({sl.specialty})
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {pendingList.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="text-[10px] font-bold text-[#c2410c]">
                                        لم يكملوا بعد:
                                      </span>
                                      {pendingList.map((sl) => (
                                        <span
                                          key={`pend_${sl.specialty}`}
                                          className="inline-flex items-center gap-1 rounded-lg border border-[#fdba74] bg-[#ffedd5]/70 px-2 py-0.5 text-[10px] font-semibold text-[#c2410c]"
                                        >
                                          {sl.teacherName} ({sl.specialty} • {sl.partPercent ?? 0}%)
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="w-40 space-y-1">
                                <div className="flex items-center justify-between text-[11px] font-bold">
                                  <span
                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] ${badgeCls}`}
                                  >
                                    {isComplete ? 'مكتملة' : 'غير مكتملة'}
                                  </span>
                                  <span className="tabular-nums text-emerald-deep">
                                    {pct}% ({r.completedCount}/{r.totalAssignedCount})
                                  </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-sage-100">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      isComplete ? 'bg-[#15803d]' : 'bg-[#ea580c]'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => handleDownloadChildPdf(r.childId, r.periodId)}
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  PDF
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleOpenChildCertificates(r.childId, r.periodId)}
                                  title="معاينة وتنزيل الشهادات التقديرية المستحقة للطفل"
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
            )}
          </Card>

          <Card>
            <CardHeader
              title="إدارة الاستمارات وإرسالها إلى أولياء الأمور"
              subtitle="مراجعة الاستمارات، المصادقة عليها، تحديدها وإرسال المكتملة والمصادق عليها فقط إلى أولياء الأمور"
              action={
                <div className="flex flex-wrap gap-2">
                  <select
                    value={resStatusFilter}
                    onChange={(e) =>
                      setResStatusFilter(
                        e.target.value as
                          | 'all'
                          | 'complete'
                          | 'incomplete'
                          | 'pending_validation'
                          | 'validated'
                          | 'sent_to_parent'
                          | 'not_sent'
                      )
                    }
                    className="h-8 rounded-lg border border-emerald-brand/40 bg-emerald-soft/40 px-2 text-xs font-semibold text-emerald-deep"
                  >
                    <option value="all">كل الحالات ({data.assessments.length})</option>
                    <option value="pending_validation">في انتظار المصادقة</option>
                    <option value="validated">مصادق عليها (جاهزة للإرسال)</option>
                    <option value="sent_to_parent">مرسلة إلى ولي الأمر</option>
                    <option value="not_sent">لم تُرسل بعد</option>
                    <option value="complete">مكتملة</option>
                    <option value="incomplete">غير مكتملة</option>
                  </select>
                  <select
                    value={resPeriodFilter}
                    onChange={(e) => setResPeriodFilter(e.target.value)}
                    className="h-8 rounded-lg border border-sage-200 bg-white px-2 text-xs"
                  >
                    <option value="all">كل الفترات</option>
                    {data.periods
                      .filter((p) => p.schoolYearId === activeYear?.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nameFr}
                        </option>
                      ))}
                  </select>
                  <select
                    value={resClassFilter}
                    onChange={(e) => setResClassFilter(e.target.value)}
                    className="h-8 rounded-lg border border-sage-200 bg-white px-2 text-xs"
                  >
                    <option value="all">كل الأقسام</option>
                    {data.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                  <select
                    value={resSpecialtyFilter}
                    onChange={(e) => setResSpecialtyFilter(e.target.value)}
                    className="h-8 rounded-lg border border-sage-200 bg-white px-2 text-xs"
                  >
                    <option value="all">كل التخصصات</option>
                    {SPECIALTIES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const ok = printClassSummaryReportPdf(
                        data.institution,
                        `تقرير الاستمارات والتقويمات (${filteredAssessments.length})`,
                        activeYear?.label || '',
                        filteredAssessments
                      );
                      if (!ok) notify('يرجى السماح بالنوافذ المنبثقة للطباعة PDF.', 'warning');
                    }}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    تقرير PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const ok = printChildrenListPdf(data.institution, data.children);
                      if (!ok) notify('يرجى السماح بالنوافذ المنبثقة للطباعة PDF.', 'warning');
                    }}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    لائحة الأطفال PDF
                  </Button>
                </div>
              }
            />

            {/* شريط التحديد الجماعي والإرسال إلى أولياء الأمور */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sage-200 bg-sage-50/70 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleSelectAllFiltered}
                  disabled={filteredAssessments.length === 0}
                >
                  <CheckSquare className="h-3.5 w-3.5 text-emerald-brand" />
                  تحديد الكل ({filteredAssessments.length})
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleSelectReadyFiltered}
                  disabled={filteredAssessments.filter(isAssessmentEligibleToSend).length === 0}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-brand" />
                  تحديد الجاهزة للإرسال (
                  {filteredAssessments.filter(isAssessmentEligibleToSend).length})
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDeselectAll}
                  disabled={selectedAssessmentIds.length === 0}
                >
                  <Square className="h-3.5 w-3.5 text-slate-500" />
                  إلغاء تحديد الكل
                </Button>
                <span className="rounded-full border border-emerald-brand/30 bg-white px-3 py-1 text-xs font-bold text-emerald-deep">
                  المحددة: {selectedAssessmentIds.length}
                  {selectedAssessmentIds.length > 0 && (
                    <span className="mr-1.5 text-[11px] font-semibold text-emerald-brand">
                      (جاهزة للإرسال: {selectedEligibleAssessments.length})
                    </span>
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={selectedAssessmentIds.length === 0 || sendingBatch}
                  onClick={() => void handleBatchValidateSelected()}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                  <span>مصادقة على المحددة</span>
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={selectedAssessmentIds.length === 0 || sendingBatch}
                  onClick={() => {
                    if (selectedEligibleAssessments.length === 0) {
                      const firstReason = selectedIneligibleAssessments[0]
                        ? getAssessmentIneligibleReason(selectedIneligibleAssessments[0])
                        : null;
                      notify(
                        `لا يمكن الإرسال: ${firstReason || 'جميع الاستمارات المحددة غير مكتملة أو غير مصادق عليها أو مرسلة مسبقاً.'}`,
                        'warning'
                      );
                      return;
                    }
                    setSendConfirmOpen(true);
                  }}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    إرسال إلى ولي الأمر
                    {selectedEligibleAssessments.length > 0
                      ? ` (${selectedEligibleAssessments.length})`
                      : ''}
                  </span>
                </Button>
              </div>
            </div>

            {filteredAssessments.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                لا توجد تقويمات مسجلة مطابقة للفلتر الحالي.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-right text-xs">
                  <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                    <tr>
                      <th className="w-10 px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label="تحديد الكل"
                          checked={allFilteredSelected}
                          onChange={(e) =>
                            e.target.checked
                              ? handleSelectAllFiltered()
                              : handleDeselectAll()
                          }
                          className="h-4 w-4 cursor-pointer rounded border-sage-300 accent-emerald-brand"
                        />
                      </th>
                      <th className="px-3 py-3 font-semibold">الطفل</th>
                      <th className="px-3 py-3 font-semibold">القسم</th>
                      <th className="px-3 py-3 font-semibold">التخصص</th>
                      <th className="px-3 py-3 font-semibold">الفترة</th>
                      <th className="px-3 py-3 font-semibold">المربية / الأستاذ</th>
                      <th className="px-3 py-3 font-semibold">نسبة اكتمال الاستمارة</th>
                      <th className="px-3 py-3 font-semibold">حالة الاستمارة</th>
                      <th className="px-3 py-3 font-semibold">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-100">
                    {filteredAssessments.map((a) => {
                      const vMeta = getValidationStatusMeta(a.validationStatus);
                      const isRowBusy = busyActionId === a.id;
                      const isSelected = selectedAssessmentIds.includes(a.id);
                      const eligibleToSend = isAssessmentEligibleToSend(a);
                      const ineligibleReason = getAssessmentIneligibleReason(a);
                      const isSent =
                        a.validationStatus === 'sent_to_parent' ||
                        a.validationStatus === 'viewed_by_parent';
                      return (
                      <tr
                        key={a.id}
                        className={
                          isSelected ? 'bg-emerald-soft/40' : 'hover:bg-ivory/60'
                        }
                      >
                        <td className="px-3 py-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`تحديد استمارة ${a.childName}`}
                            checked={isSelected}
                            onChange={() => toggleSelectAssessment(a.id)}
                            className="h-4 w-4 cursor-pointer rounded border-sage-300 accent-emerald-brand"
                          />
                        </td>
                        <td className="px-3 py-3 font-semibold text-emerald-deep">
                          <div>{a.childName}</div>
                          {a.hasLinkedParent === false && (
                            <div className="mt-0.5 text-[10px] font-normal text-red-600">
                              بدون حساب ولي أمر مرتبط
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono font-bold text-gold-dark">
                          {a.classCode}
                        </td>
                        <td className="px-3 py-3 font-semibold">{a.specialty}</td>
                        <td className="px-3 py-3" dir="ltr">
                          {a.periodNameFr}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {a.teacherName}
                        </td>
                        <td className="px-3 py-3">
                          {(() => {
                            const pct = a.formCompletionPercent ?? 0;
                            const isFull = isAssessmentFormComplete(a);
                            return (
                              <div className="w-36 space-y-1">
                                <div className="flex items-center justify-between text-[11px] font-bold">
                                  <span className={isFull ? 'text-[#15803d]' : 'text-[#c2410c]'}>
                                    {isFull ? 'مكتملة' : 'غير مكتملة'}
                                  </span>
                                  <span className="tabular-nums text-emerald-deep">
                                    {pct}%
                                  </span>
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
                                  جزؤه: {a.ownPartPercent ?? 0}% • {a.completedPartsCount ?? 0}/
                                  {a.totalAssignedParts ?? 0} أجزاء
                                </div>
                                {!isFull && a.pendingTeachers && a.pendingTeachers.length > 0 && (
                                  <div className="text-[10px] font-medium text-[#c2410c]">
                                    متبقي:{' '}
                                    {a.pendingTeachers
                                      .map((t) => {
                                        const rem =
                                          t.requiredCount !== undefined &&
                                          t.evaluatedCount !== undefined
                                            ? Math.max(0, t.requiredCount - t.evaluatedCount)
                                            : null;
                                        return `${t.teacherName}${rem !== null ? ` (${rem})` : ` (${t.partPercent}%)`}`;
                                      })
                                      .join('، ')}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${vMeta.badgeClass}`}
                          >
                            {vMeta.labelAr}
                          </span>
                          {a.sentToParentAt && (
                            <div className="mt-0.5 text-[10px] text-slate-500">
                              أُرسلت:{' '}
                              {new Date(a.sentToParentAt).toLocaleDateString('ar-MA')}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openAssessmentDetails(a)}
                              title="عرض التفاصيل"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isRowBusy}
                              onClick={() => openEditAssessmentModal(a)}
                              title="تعديل الاستمارة وملاحظاتها"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-emerald-deep" />
                            </Button>
                            {!isSent && a.validationStatus !== 'validated' && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isRowBusy}
                                className={!isAssessmentFormComplete(a) ? 'opacity-65' : ''}
                                onClick={() => void handleValidateAssessment(a)}
                                title={
                                  !isAssessmentFormComplete(a)
                                    ? `لا يمكن المصادقة قبل وصول اكتمال الاستمارة إلى 100% (الحالي: ${a.formCompletionPercent ?? 0}%)`
                                    : 'المصادقة على الاستمارة'
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                                مصادقة
                              </Button>
                            )}
                            {!isSent && (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={isRowBusy}
                                className={!eligibleToSend ? 'opacity-65' : ''}
                                onClick={() => void handleSendSingleAssessment(a)}
                                title={ineligibleReason || 'إرسال الاستمارة إلى ولي الأمر'}
                              >
                                <Send className="h-3.5 w-3.5" />
                                إرسال إلى ولي الأمر
                              </Button>
                            )}
                            {(a.validationStatus === 'validated' ||
                              a.validationStatus === 'under_review' ||
                              isSent) && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isRowBusy}
                                onClick={() => void handleReopenAssessment(a)}
                                title="إعادة فتح الاستمارة للتعديل"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                إعادة فتح
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isRowBusy}
                              onClick={() => void handleDeleteAssessment(a)}
                              title="حذف الاستمارة"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* نافذة تأكيد الإرسال الجماعي إلى أولياء الأمور */}
          <Modal
            open={sendConfirmOpen}
            onClose={() => !sendingBatch && setSendConfirmOpen(false)}
            title="تأكيد إرسال الاستمارات إلى أولياء الأمور"
            size="md"
          >
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-emerald-900">
                سيتم إرسال{' '}
                <strong>{selectedEligibleAssessments.length}</strong> استمارة
                مكتملة ومصادق عليها إلى حسابات أولياء الأمور المعنيين، وستظهر
                لديهم مباشرة.
              </div>

              {selectedIneligibleAssessments.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  <div className="mb-1.5 flex items-center gap-1.5 font-bold">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      تم استبعاد {selectedIneligibleAssessments.length} استمارة
                      غير مؤهلة للإرسال:
                    </span>
                  </div>
                  <ul className="list-disc space-y-1 pr-4 text-[11px]">
                    {selectedIneligibleAssessments.map((a) => (
                      <li key={a.id}>
                        <strong>{a.childName}</strong> ({a.specialty}):{' '}
                        {getAssessmentIneligibleReason(a)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="max-h-52 overflow-y-auto rounded-xl border border-sage-200">
                <table className="w-full text-right text-xs">
                  <thead className="bg-sage-50 text-emerald-deep">
                    <tr>
                      <th className="px-3 py-2 font-semibold">الطفل</th>
                      <th className="px-3 py-2 font-semibold">القسم</th>
                      <th className="px-3 py-2 font-semibold">التخصص</th>
                      <th className="px-3 py-2 font-semibold">الفترة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-100">
                    {selectedEligibleAssessments.map((a) => (
                      <tr key={a.id}>
                        <td className="px-3 py-2 font-semibold text-emerald-deep">
                          {a.childName}
                        </td>
                        <td className="px-3 py-2 font-mono">{a.classCode}</td>
                        <td className="px-3 py-2">{a.specialty}</td>
                        <td className="px-3 py-2" dir="ltr">
                          {a.periodNameFr}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  disabled={sendingBatch}
                  onClick={() => setSendConfirmOpen(false)}
                >
                  إلغاء
                </Button>
                <Button
                  variant="primary"
                  disabled={sendingBatch || selectedEligibleAssessments.length === 0}
                  onClick={() =>
                    void handleBatchSendToParents(
                      selectedEligibleAssessments.map((a) => a.id)
                    )
                  }
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {sendingBatch
                      ? 'جاري الإرسال...'
                      : `تأكيد الإرسال (${selectedEligibleAssessments.length})`}
                  </span>
                </Button>
              </div>
            </div>
          </Modal>

          {/* نافذة تعديل الاستمارة من طرف الإدارة */}
          <Modal
            open={Boolean(editingAssessment)}
            onClose={() => !savingAdminEdit && setEditingAssessment(null)}
            title={
              editingAssessment
                ? `تعديل استمارة: ${editingAssessment.summary.childName} (${editingAssessment.summary.specialty})`
                : 'تعديل الاستمارة'
            }
            size="md"
          >
            {editingAssessment && (
              <form onSubmit={handleSaveAdminEdit} className="space-y-3 text-xs">
                <div className="rounded-xl border border-sage-200 bg-sage-50/50 p-3 text-slate-700">
                  القسم: <strong>{editingAssessment.summary.classCode}</strong> • الفترة:{' '}
                  <strong dir="ltr">{editingAssessment.summary.periodNameFr}</strong> • المربية:{' '}
                  <strong>{editingAssessment.summary.teacherName}</strong>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-emerald-deep">
                    الملاحظات العامة
                  </label>
                  <textarea
                    rows={2}
                    value={editingAssessment.generalNotes}
                    onChange={(e) =>
                      setEditingAssessment((prev) =>
                        prev ? { ...prev, generalNotes: e.target.value } : prev
                      )
                    }
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-xs focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-emerald-deep">
                    الصعوبات الملاحظة
                  </label>
                  <textarea
                    rows={2}
                    value={editingAssessment.difficulties}
                    onChange={(e) =>
                      setEditingAssessment((prev) =>
                        prev ? { ...prev, difficulties: e.target.value } : prev
                      )
                    }
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-xs focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-emerald-deep">
                    الدعم المطلوب
                  </label>
                  <textarea
                    rows={2}
                    value={editingAssessment.supportNeeded}
                    onChange={(e) =>
                      setEditingAssessment((prev) =>
                        prev ? { ...prev, supportNeeded: e.target.value } : prev
                      )
                    }
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-xs focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-emerald-deep">
                    التوصيات للأسرة
                  </label>
                  <textarea
                    rows={2}
                    value={editingAssessment.recommendations}
                    onChange={(e) =>
                      setEditingAssessment((prev) =>
                        prev ? { ...prev, recommendations: e.target.value } : prev
                      )
                    }
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-xs focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingAssessment.shareWithParent}
                    onChange={(e) =>
                      setEditingAssessment((prev) =>
                        prev ? { ...prev, shareWithParent: e.target.checked } : prev
                      )
                    }
                    className="h-4 w-4 rounded border-sage-300 accent-emerald-brand"
                  />
                  <span>مشاركة الملاحظات مع ولي الأمر</span>
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingAdminEdit}
                    onClick={() => setEditingAssessment(null)}
                  >
                    إلغاء
                  </Button>
                  <Button type="submit" variant="primary" disabled={savingAdminEdit}>
                    {savingAdminEdit ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                  </Button>
                </div>
              </form>
            )}
          </Modal>
        </div>
      )}

      {/* نافذة معاينة بيانات الدخول وتفاصيل حساب المربية / الأستاذ */}
      <Modal
        open={Boolean(viewingTeacher)}
        onClose={() => setViewingTeacher(null)}
        title="معاينة بيانات الدخول وتفاصيل المربية / الأستاذ"
        size="md"
      >
        {viewingTeacher && (() => {
          const currentPin =
            teacherSessionPasswords[viewingTeacher.id] || viewingTeacher.savedPin || null;
          return (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-sage-200 bg-sage-50/50 p-3.5">
              <div>
                <div className="text-[10px] text-slate-500">الاسم الكامل</div>
                <div className="font-bold text-emerald-deep">{viewingTeacher.fullName}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">اسم المستخدم</div>
                <div className="font-mono font-bold text-slate-800" dir="ltr">
                  {viewingTeacher.username || '—'}
                </div>
              </div>
              <div className="col-span-2 rounded-lg border border-emerald-200 bg-white p-2.5">
                <div className="text-[10px] text-slate-500">كلمة المرور الحالية (5 أرقام)</div>
                {currentPin ? (
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-extrabold tracking-widest text-emerald-deep" dir="ltr">
                      {currentPin}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              `الاسم: ${viewingTeacher.fullName}\nاسم المستخدم: ${viewingTeacher.username || ''}\nكلمة المرور: ${currentPin}`
                            );
                            notify('تم نسخ بيانات الدخول بنجاح.');
                          } catch {
                            notify('تعذّر النسخ التلقائي.', 'warning');
                          }
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        نسخ
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          downloadCredentialsTextFile(
                            `بيانات_دخول_${viewingTeacher.fullName.replace(/\s+/g, '_')}.txt`,
                            [
                              data.institution.nameAr,
                              '----------------------------------------',
                              `الاسم الكامل: ${viewingTeacher.fullName}`,
                              `اسم المستخدم: ${viewingTeacher.username || ''}`,
                              `كلمة المرور: ${currentPin}`,
                            ]
                          );
                          notify('تم تنزيل ملف بيانات الدخول بنجاح.');
                        }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        تنزيل
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-amber-800">
                    <span>مشفّرة بنظام Hash آمن — اضغط «تجديد كلمة المرور» لتوليد رمز جديد من 5 أرقام.</span>
                  </div>
                )}
              </div>
              <div>
                <div className="text-[10px] text-slate-500">البريد الإلكتروني</div>
                <div className="font-mono text-slate-700" dir="ltr">
                  {viewingTeacher.email || '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الحالة</div>
                <div className="font-bold">
                  {viewingTeacher.isActive ? 'مفعّل' : 'معطّل'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">تاريخ الإنشاء</div>
                <div>
                  {viewingTeacher.createdAt
                    ? new Date(viewingTeacher.createdAt).toLocaleDateString('ar-MA')
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">آخر تسجيل دخول</div>
                <div>
                  {viewingTeacher.lastLogin
                    ? new Date(viewingTeacher.lastLogin).toLocaleString('ar-MA')
                    : 'لم يسجل الدخول بعد'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const target = viewingTeacher;
                    setViewingTeacher(null);
                    openEditTeacher(target);
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  تعديل اسم المستخدم / البيانات
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleResetTeacherPassword(viewingTeacher)}
                >
                  <KeyRound className="h-3.5 w-3.5 text-amber-700" />
                  تجديد كلمة المرور (5 أرقام)
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void handlePrintSingleTeacherCredentials(viewingTeacher)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  طباعة A4
                </Button>
              </div>
              <Button variant="outline" onClick={() => setViewingTeacher(null)}>
                إغلاق
              </Button>
            </div>
          </div>
          );
        })()}
      </Modal>

      {/* ==================== النوافذ المنبثقة (Modals) ==================== */}

      {/* نافذة تسجيل / تعديل طفل */}
      <Modal
        open={childModalOpen}
        onClose={() => setChildModalOpen(false)}
        title={
          editingChild
            ? 'تعديل بيانات الطفل'
            : 'تسجيل طفل جديد — Inscription Enfant'
        }
        size="md"
      >
        <form onSubmit={handleSaveChild} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              Nom et prénom de l'enfant (الاسم الكامل للطفل) *
            </label>
            <input
              type="text"
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              placeholder="الاسم واللقب"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                Niveau scolaire (المستوى الدراسي) *
              </label>
              <select
                value={chLevelId}
                onChange={(e) => {
                  const nextLvl = e.target.value;
                  setChLevelId(nextLvl);
                  const firstInLvl = data.classes.find(
                    (c) => c.levelId === nextLvl
                  );
                  if (firstInLvl) setChClassId(firstInLvl.id);
                }}
                className="h-10 w-full rounded-xl border border-sage-200 px-3 text-xs font-semibold"
                required
              >
                {data.levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nameFr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                Classe (القسم) *
              </label>
              <select
                value={chClassId}
                onChange={(e) => setChClassId(e.target.value)}
                className="h-10 w-full rounded-xl border border-sage-200 px-3 font-mono text-sm font-bold"
                required
              >
                {data.classes
                  .filter((c) => !chLevelId || c.levelId === chLevelId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {!editingChild && (
            <div className="space-y-3 rounded-xl border border-sage-200 bg-sage-50/70 p-3.5">
              <div className="text-xs font-bold text-emerald-deep">
                توليد حساب ولي الأمر تلقائياً (اسم مستخدم فريد + كلمة مرور عشوائية مشفّرة)
              </div>
              <p className="text-[11px] text-slate-600">
                اترك الحقول التالية فارغة ليولّد النظام تلقائياً اسم مستخدم فريداً وكلمة مرور مؤقتة قوية مرتبطة بهذا الطفل.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="email"
                  value={chParentEmail}
                  onChange={(e) => setChParentEmail(e.target.value)}
                  placeholder="بريد ولي الأمر (اختياري)"
                  dir="ltr"
                  className="h-9 rounded-lg border border-sage-200 bg-white px-3 text-left text-xs"
                />
                <input
                  type="password"
                  value={chParentPassword}
                  onChange={(e) => setChParentPassword(e.target.value)}
                  placeholder="كلمة مرور مخصصة (اختياري)"
                  dir="ltr"
                  className="h-9 rounded-lg border border-sage-200 bg-white px-3 text-left text-xs"
                />
              </div>
              <input
                type="text"
                value={chParentName}
                onChange={(e) => setChParentName(e.target.value)}
                placeholder="اسم ولي الأمر (اختياري)"
                className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3 text-xs"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-sage-100 pt-3">
            <Button variant="outline" onClick={() => setChildModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ</Button>
          </div>
        </form>
      </Modal>

      {/* نافذة إضافة مستوى */}
      <Modal
        open={levelModalOpen}
        onClose={() => setLevelModalOpen(false)}
        title="إضافة مستوى دراسي"
        size="sm"
      >
        <form onSubmit={handleCreateLevel} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">الرمز *</label>
            <input
              type="text"
              value={lvlCode}
              onChange={(e) => setLvlCode(e.target.value)}
              placeholder="مثال: TPS"
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left font-mono text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              التسمية بالفرنسية *
            </label>
            <input
              type="text"
              value={lvlNameFr}
              onChange={(e) => setLvlNameFr(e.target.value)}
              placeholder="La Toute Petite Section (TPS)"
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              التسمية بالعربية
            </label>
            <input
              type="text"
              value={lvlNameAr}
              onChange={(e) => setLvlNameAr(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setLevelModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">إضافة</Button>
          </div>
        </form>
      </Modal>

      {/* نافذة إضافة قسم */}
      <Modal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title="إنشاء قسم جديد"
        size="sm"
      >
        <form onSubmit={handleCreateClass} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">
              المستوى الدراسي *
            </label>
            <select
              value={clsLevelId}
              onChange={(e) => setClsLevelId(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-xs font-semibold"
              required
            >
              {data.levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nameFr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              رمز القسم (مثال: CLM3) *
            </label>
            <input
              type="text"
              value={clsCode}
              onChange={(e) => setClsCode(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left font-mono text-sm"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setClassModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">إنشاء</Button>
          </div>
        </form>
      </Modal>

      {/* نافذة إضافة / تعديل مربية أو أستاذ */}
      <Modal
        open={teacherModalOpen}
        onClose={() => setTeacherModalOpen(false)}
        title={
          editingTeacher
            ? 'تعديل حساب المربية / الأستاذ'
            : 'إنشاء حساب مربية / أستاذ'
        }
        size="md"
      >
        <form onSubmit={handleSaveTeacher} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              الاسم الكامل *
            </label>
            <input
              type="text"
              value={tName}
              onChange={(e) => setTName(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                اسم المستخدم للدخول {editingTeacher ? '*' : '(اختياري — يُولّد تلقائياً)'}
              </label>
              <input
                type="text"
                value={tUsername}
                onChange={(e) => setTUsername(e.target.value)}
                dir="ltr"
                placeholder="يولّد تلقائياً باسم الأستاذ نفسه"
                className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left font-mono text-sm"
                required={Boolean(editingTeacher)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                البريد الإلكتروني (اختياري)
              </label>
              <input
                type="email"
                value={tEmail}
                onChange={(e) => setTEmail(e.target.value)}
                dir="ltr"
                placeholder="example@sanabel.ma"
                className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              كلمة المرور {editingTeacher ? '(اتركها فارغة للإبقاء على الحالية)' : '(اختياري — تُولّد تلقائياً)'}
            </label>
            <input
              type="password"
              value={tPassword}
              onChange={(e) => setTPassword(e.target.value)}
              dir="ltr"
              placeholder="تُولّد تلقائياً من 5 أرقام فقط"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              التخصص (Spécialité) *
            </label>
            <div className="flex flex-wrap gap-2">
              {SPECIALTIES.map((sp) => {
                const checked = tSpecialties.includes(sp.code);
                return (
                  <button
                    key={sp.code}
                    type="button"
                    onClick={() => setTSpecialties([sp.code])}
                    className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      checked
                        ? 'border-emerald-brand bg-emerald-brand text-white shadow-xs'
                        : 'border-sage-200 bg-white text-slate-600 hover:bg-sage-50'
                    }`}
                  >
                    {sp.labelAr} ({sp.code})
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              المستويات التي يدرسها
            </label>
            <div className="flex flex-wrap gap-2">
              {data.levels.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() =>
                    setTLevels((prev) =>
                      prev.includes(l.code)
                        ? prev.filter((x) => x !== l.code)
                        : [...prev, l.code]
                    )
                  }
                  className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    tLevels.includes(l.code)
                      ? 'border-gold-brand bg-gold-soft text-gold-dark'
                      : 'border-sage-200 bg-white text-slate-600'
                  }`}
                >
                  {l.nameFr}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              الأقسام المسندة (للتخصص الأساسي: {tSpecialties[0] ?? '—'})
            </label>
            <div className="flex flex-wrap gap-2">
              {data.classes
                .filter(
                  (c) =>
                    !(
                      c.levelCode === 'PS' &&
                      tSpecialties[0] === 'Coran' &&
                      !tSpecialties.includes('Arabe')
                    )
                )
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setTClassIds((prev) =>
                        prev.includes(c.id)
                          ? prev.filter((x) => x !== c.id)
                          : [...prev, c.id]
                      )
                    }
                    className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold ${
                      tClassIds.includes(c.id)
                        ? 'border-emerald-brand bg-emerald-brand text-white'
                        : 'border-sage-200 bg-white text-slate-600'
                    }`}
                  >
                    {c.code}
                  </button>
                ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-sage-100 pt-3">
            <Button
              variant="outline"
              onClick={() => setTeacherModalOpen(false)}
            >
              إلغاء
            </Button>
            <Button type="submit">حفظ الحساب</Button>
          </div>
        </form>
      </Modal>

      {/* نافذة إنشاء حساب ولي أمر */}
      <Modal
        open={parentModalOpen}
        onClose={() => setParentModalOpen(false)}
        title="إنشاء حساب ولي أمر وربطه بطفل"
        size="sm"
      >
        <form onSubmit={handleCreateParent} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">
              الطفل المرتبط *
            </label>
            <select
              value={pChildId}
              onChange={(e) => setPChildId(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-xs font-semibold"
              required
            >
              {data.children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} — {c.classCode}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              اسم ولي الأمر *
            </label>
            <input
              type="text"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              البريد الإلكتروني للدخول *
            </label>
            <input
              type="email"
              value={pEmail}
              onChange={(e) => setPEmail(e.target.value)}
              dir="ltr"
              placeholder="parent@exemple.ma"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              كلمة المرور (تُحفظ مشفّرة) *
            </label>
            <input
              type="password"
              value={pPassword}
              onChange={(e) => setPPassword(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setParentModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">إنشاء وربط الحساب</Button>
          </div>
        </form>
      </Modal>

      {/* نافذة عرض بيانات الدخول المولّدة تلقائياً فور تسجيل الطفل */}
      <Modal
        open={Boolean(createdCredModal)}
        onClose={() => setCreatedCredModal(null)}
        title="تم إنشاء حساب ولي الأمر تلقائياً"
        subtitle="احفظ أو اطبع هذه البيانات — كلمة المرور محفوظة مشفّرة في قاعدة البيانات"
        size="sm"
      >
        {createdCredModal && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-sage-200 bg-sage-50 p-4 space-y-2">
              <div>
                <strong>الطفل:</strong> {createdCredModal.childName} ({createdCredModal.classCode})
              </div>
              <div className="flex items-center justify-between border-t border-sage-200 pt-2">
                <span>اسم المستخدم (Identifiant):</span>
                <strong className="font-mono text-sm text-emerald-deep" dir="ltr">
                  {createdCredModal.username}
                </strong>
              </div>
              <div className="flex items-center justify-between border-t border-sage-200 pt-2">
                <span>كلمة المرور المؤقتة:</span>
                <strong className="font-mono text-sm text-emerald-brand" dir="ltr">
                  {createdCredModal.temporaryPassword}
                </strong>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `الطفل: ${createdCredModal.childName}\nاسم المستخدم: ${createdCredModal.username}\nكلمة المرور: ${createdCredModal.temporaryPassword}`
                  );
                  notify('تم نسخ بيانات الدخول.');
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                نسخ
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  downloadCredentialsTextFile(
                    `identifiants_${createdCredModal.childName.replace(/\s+/g, '_')}.txt`,
                    [
                      `${data.institution.nameAr} — ${data.institution.nameFr}`,
                      '========================================',
                      `الطفل: ${createdCredModal.childName} (${createdCredModal.classCode})`,
                      `اسم المستخدم: ${createdCredModal.username}`,
                      `كلمة المرور المؤقتة: ${createdCredModal.temporaryPassword || ''}`,
                    ]
                  );
                  notify('تم تنزيل ملف بيانات الدخول.');
                }}
              >
                <Download className="h-3.5 w-3.5" />
                تنزيل
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => printCredentialsBatch(data.institution, [createdCredModal])}
              >
                <Printer className="h-3.5 w-3.5" />
                طباعة البطاقة PDF
              </Button>
              <Button size="sm" onClick={() => setCreatedCredModal(null)}>
                تم
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* نافذة بيانات الدخول المولّدة تلقائياً للمربية أو الأستاذ */}
      <Modal
        open={Boolean(createdTeacherCredModal)}
        onClose={() => setCreatedTeacherCredModal(null)}
        title="تم إنشاء حساب الأستاذ(ة) تلقائياً"
        subtitle="كلمة المرور محفوظة مشفّرة في قاعدة البيانات ويمكن للأستاذ تغييرها بعد الدخول"
        size="sm"
      >
        {createdTeacherCredModal && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2 rounded-xl border border-sage-200 bg-sage-50 p-4">
              <div>
                <strong>الأستاذ(ة):</strong> {createdTeacherCredModal.fullName} (
                {createdTeacherCredModal.specialties.join(' / ')})
              </div>
              <div className="flex items-center justify-between border-t border-sage-200 pt-2">
                <span>اسم المستخدم:</span>
                <strong className="font-mono text-sm text-emerald-deep" dir="ltr">
                  {createdTeacherCredModal.username}
                </strong>
              </div>
              <div className="flex items-center justify-between border-t border-sage-200 pt-2">
                <span>كلمة المرور الأولية:</span>
                <strong className="font-mono text-sm text-emerald-brand" dir="ltr">
                  {createdTeacherCredModal.temporaryPassword}
                </strong>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `الأستاذ(ة): ${createdTeacherCredModal.fullName}\nاسم المستخدم: ${createdTeacherCredModal.username}\nكلمة المرور: ${createdTeacherCredModal.temporaryPassword}`
                  );
                  notify('تم نسخ بيانات دخول الأستاذ(ة).');
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                نسخ
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  downloadCredentialsTextFile(
                    `identifiants_${createdTeacherCredModal.fullName.replace(/\s+/g, '_')}.txt`,
                    [
                      `${data.institution.nameAr} — ${data.institution.nameFr}`,
                      '========================================',
                      `الأستاذ(ة): ${createdTeacherCredModal.fullName}`,
                      `التخصص: ${createdTeacherCredModal.specialties.join(' / ')}`,
                      `اسم المستخدم: ${createdTeacherCredModal.username}`,
                      `كلمة المرور: ${createdTeacherCredModal.temporaryPassword || ''}`,
                    ]
                  );
                  notify('تم تنزيل ملف بيانات دخول الأستاذ(ة).');
                }}
              >
                <Download className="h-3.5 w-3.5" />
                تنزيل
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  printTeacherCredentialsBatch(data.institution, [
                    createdTeacherCredModal,
                  ])
                }
              >
                <Printer className="h-3.5 w-3.5" />
                طباعة البطاقة PDF
              </Button>
              <Button size="sm" onClick={() => setCreatedTeacherCredModal(null)}>
                تم
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* نافذة تفاصيل تقويم مسجل */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={
          detailModal
            ? `${detailModal.summary.childName} — ${detailModal.summary.specialty} (${detailModal.summary.periodNameFr})`
            : ''
        }
        subtitle={
          detailModal
            ? `القسم: ${detailModal.summary.classCode} • المربية: ${detailModal.summary.teacherName}`
            : undefined
        }
        size="lg"
      >
        {detailModal && (
          <div className="space-y-4 text-xs">
            <div className="divide-y divide-sage-100 rounded-xl border border-sage-200">
              {detailModal.results.map((r) => {
                const meta = getStatusMeta(r.scale_type, r.status);
                return (
                  <div
                    key={r.skill_id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div>
                      <div className="text-[10px] text-slate-400">
                        {r.domain_ar}
                      </div>
                      <div className="font-semibold text-slate-800">
                        {r.title_ar}
                      </div>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-bold ${meta.badgeClass}`}
                    >
                      {meta.labelAr}
                    </span>
                  </div>
                );
              })}
            </div>

            {(detailModal.summary.generalNotes ||
              detailModal.summary.difficulties ||
              detailModal.summary.supportNeeded ||
              detailModal.summary.recommendations) && (
              <div className="space-y-2 rounded-xl bg-ivory p-4">
                {detailModal.summary.generalNotes && (
                  <p>
                    <strong>ملاحظات عامة:</strong>{' '}
                    {detailModal.summary.generalNotes}
                  </p>
                )}
                {detailModal.summary.difficulties && (
                  <p>
                    <strong>الصعوبات المسجلة:</strong>{' '}
                    {detailModal.summary.difficulties}
                  </p>
                )}
                {detailModal.summary.supportNeeded && (
                  <p>
                    <strong>جوانب الدعم:</strong>{' '}
                    {detailModal.summary.supportNeeded}
                  </p>
                )}
                {detailModal.summary.recommendations && (
                  <p>
                    <strong>التوصيات التربوية:</strong>{' '}
                    {detailModal.summary.recommendations}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {certModalReport && certModalReport.selectedChild && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-5">
            <div className="mb-2 flex items-center justify-between border-b border-sage-100 pb-2.5">
              <div className="text-sm font-extrabold text-emerald-deep">
                الشهادات التقديرية — {certModalReport.selectedChild.fullName}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCertModalReport(null)}
              >
                إغلاق
              </Button>
            </div>
            <ChildCertificatesSection
              institution={certModalReport.institution}
              childName={certModalReport.selectedChild.fullName}
              levelNameFr={certModalReport.selectedChild.levelNameFr}
              classCode={certModalReport.selectedChild.classCode}
              schoolYearLabel={certModalReport.activeSchoolYear.label}
              periodLabelAr={
                certModalReport.periods.find((p) => p.id === certModalReport.selectedPeriodId)
                  ?.nameAr || ''
              }
              periodLabelFr={
                certModalReport.periods.find((p) => p.id === certModalReport.selectedPeriodId)
                  ?.nameFr || ''
              }
              certificates={certModalReport.certificates || []}
              onNotify={(msg, tone) => notify(msg, tone)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
