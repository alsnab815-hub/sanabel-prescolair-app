import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { applyAppSettingsToDocument } from '../../app/theme/applySettings';
import { readPublicSettings } from '../../data/mock/mockRepository';
import { getSanabelRepository } from '../../data/repositoryFactory';
import type {
  AddParentCommentInput,
  ChildInput,
  ClassroomInput,
  EvaluationCategoryInput,
  EvaluationItemInput,
  PeriodInput,
  TeacherInput,
  TransferChildInput,
  UpsertAdminObservationInput,
  UpsertAssessmentInput,
  UpsertTeacherObservationInput,
} from '../../data/repositories/interfaces';
import { indexAssessments } from '../../domain/calculations/progress';
import type {
  AppSettings,
  Assessment,
  AuthSession,
  DataSourceMode,
  IssuedCredentials,
  PeriodId,
  QuranIndicator,
  SanabelDataset,
} from '../../domain/models/types';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

interface SanabelContextValue {
  session: AuthSession | null;
  authChecked: boolean;
  dataset: SanabelDataset | null;
  assessmentMap: Map<string, Assessment>;
  isLoading: boolean;
  error: string | null;
  dataSourceMode: DataSourceMode;
  supportsDemoReset: boolean;
  emailDeliveryAvailable: boolean;

  activePeriodId: PeriodId;
  setActivePeriodId: (periodId: PeriodId) => void;

  dataModalOpen: boolean;
  setDataModalOpen: (open: boolean) => void;

  issuedCredentials: IssuedCredentials | null;
  setIssuedCredentials: (creds: IssuedCredentials | null) => void;

  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  login: (identifier: string, password: string) => Promise<AuthSession>;
  logout: () => Promise<void>;
  changeOwnPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<void>;

  updateSettings: (settings: AppSettings) => Promise<void>;
  resetSettings: () => Promise<void>;

  createPeriod: (input: PeriodInput) => Promise<void>;
  updatePeriod: (id: PeriodId, input: PeriodInput) => Promise<void>;

  createTeacher: (input: TeacherInput) => Promise<void>;
  updateTeacher: (id: string, input: TeacherInput) => Promise<void>;
  toggleTeacherActive: (id: string, isActive: boolean) => Promise<void>;

  createClassroom: (input: ClassroomInput) => Promise<void>;
  updateClassroom: (id: string, input: ClassroomInput) => Promise<void>;
  assignTeacherToClassroom: (
    classroomId: string,
    teacherId: string | null
  ) => Promise<void>;

  createChild: (input: ChildInput) => Promise<void>;
  updateChild: (id: string, input: ChildInput) => Promise<void>;
  transferChild: (input: TransferChildInput) => Promise<void>;
  deleteChild: (id: string) => Promise<void>;

  resetAccountPassword: (accountId: string) => Promise<void>;
  issueActivationCodeBatch: (
    role: 'parent' | 'teacher'
  ) => Promise<IssuedCredentials[]>;
  resendInvitation: (accountId: string) => Promise<void>;
  toggleAccountActive: (accountId: string, isActive: boolean) => Promise<void>;

  createCategory: (input: EvaluationCategoryInput) => Promise<void>;
  createEvaluationItem: (input: EvaluationItemInput) => Promise<void>;
  updateEvaluationItem: (
    id: string,
    input: EvaluationItemInput
  ) => Promise<void>;
  toggleEvaluationItemActive: (id: string, isActive: boolean) => Promise<void>;
  reorderEvaluationItem: (id: string, direction: 'up' | 'down') => Promise<void>;
  deleteEvaluationItem: (id: string) => Promise<void>;
  upsertQuranIndicator: (
    indicator: Omit<QuranIndicator, 'id'> & { id?: string }
  ) => Promise<void>;
  deleteQuranIndicator: (id: string) => Promise<void>;

  saveAssessment: (input: UpsertAssessmentInput) => Promise<void>;
  saveTeacherObservation: (
    input: UpsertTeacherObservationInput
  ) => Promise<void>;
  saveAdminObservation: (input: UpsertAdminObservationInput) => Promise<void>;
  addParentComment: (input: AddParentCommentInput) => Promise<void>;

  exportBackupJson: () => Promise<string>;
  importBackupJson: (jsonText: string) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const SanabelContext = createContext<SanabelContextValue | null>(null);

export function SanabelProvider({ children }: { children: React.ReactNode }) {
  const repository = useMemo(() => getSanabelRepository(), []);

  const [session, setSession] = useState<AuthSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [dataset, setDataset] = useState<SanabelDataset | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activePeriodId, setActivePeriodId] = useState<PeriodId>('period_2');
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [issuedCredentials, setIssuedCredentials] =
    useState<IssuedCredentials | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // تطبيق إعدادات المظهر المحفوظة فوراً (حتى في شاشة تسجيل الدخول)
  useEffect(() => {
    applyAppSettingsToDocument(dataset?.settings ?? readPublicSettings());
  }, [dataset?.settings]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => dismissToast(id), 3600);
    },
    [dismissToast]
  );

  const loadAuthorizedDataset = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await repository.loadDataset();
      setDataset(data);
      if (
        data.periods.length > 0 &&
        !data.periods.some((p) => p.id === activePeriodId)
      ) {
        const active = data.periods.find((p) => p.isActive) ?? data.periods[data.periods.length - 1];
        setActivePeriodId(active.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحميل البيانات.');
    } finally {
      setIsLoading(false);
    }
  }, [repository, activePeriodId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const current = await repository.getCurrentSession();
        if (!active) return;
        setSession(current);
        if (current) {
          await loadAuthorizedDataset();
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [repository, loadAuthorizedDataset]);

  const assessmentMap = useMemo(
    () => indexAssessments(dataset?.assessments ?? []),
    [dataset?.assessments]
  );

  const login = useCallback(
    async (identifier: string, password: string) => {
      const newSession = await repository.login(identifier, password);
      setSession(newSession);
      await loadAuthorizedDataset();
      notify(`مرحباً، ${newSession.fullName}`);
      return newSession;
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const logout = useCallback(async () => {
    await repository.logout();
    setSession(null);
    setDataset(null);
    setIssuedCredentials(null);
    setDataModalOpen(false);
  }, [repository]);

  const changeOwnPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      await repository.changeOwnPassword(currentPassword, newPassword);
      setSession((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      notify('تم تحديث كلمة المرور بنجاح.');
    },
    [repository, notify]
  );

  const updateSettings = useCallback(
    async (settings: AppSettings) => {
      const saved = await repository.updateSettings(settings);
      setDataset((prev) => (prev ? { ...prev, settings: saved } : prev));
      applyAppSettingsToDocument(saved);
      notify('تم حفظ وتطبيق إعدادات المظهر والهوية.');
    },
    [repository, notify]
  );

  const resetSettings = useCallback(async () => {
    const saved = await repository.resetSettings();
    setDataset((prev) => (prev ? { ...prev, settings: saved } : prev));
    applyAppSettingsToDocument(saved);
    notify('تمت استعادة التصميم الافتراضي لمؤسسة السنابل.', 'info');
  }, [repository, notify]);

  const createPeriod = useCallback(
    async (input: PeriodInput) => {
      const created = await repository.createPeriod(input);
      await loadAuthorizedDataset();
      setActivePeriodId(created.id);
      notify(`تمت إضافة فترة التقييم «${created.nameAr}» دون حذف الفترات السابقة.`);
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const updatePeriod = useCallback(
    async (id: PeriodId, input: PeriodInput) => {
      await repository.updatePeriod(id, input);
      await loadAuthorizedDataset();
      notify('تم تحديث بيانات فترة التقييم.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const createTeacher = useCallback(
    async (input: TeacherInput) => {
      const res = await repository.createTeacher(input);
      await loadAuthorizedDataset();
      setIssuedCredentials(res.credentials);
      notify(`تمت إضافة المربية «${res.teacher.fullName}» وإنشاء حسابها.`);
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const updateTeacher = useCallback(
    async (id: string, input: TeacherInput) => {
      await repository.updateTeacher(id, input);
      await loadAuthorizedDataset();
      notify('تم تحديث بيانات المربية.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const toggleTeacherActive = useCallback(
    async (id: string, isActive: boolean) => {
      await repository.toggleTeacherActive(id, isActive);
      await loadAuthorizedDataset();
      notify(isActive ? 'تم تفعيل حساب المربية.' : 'تم تعطيل حساب المربية.', 'info');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const createClassroom = useCallback(
    async (input: ClassroomInput) => {
      const cls = await repository.createClassroom(input);
      await loadAuthorizedDataset();
      notify(`تم إنشاء قسم «${cls.nameAr}» (${cls.level}).`);
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const updateClassroom = useCallback(
    async (id: string, input: ClassroomInput) => {
      await repository.updateClassroom(id, input);
      await loadAuthorizedDataset();
      notify('تم تحديث بيانات القسم.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const assignTeacherToClassroom = useCallback(
    async (classroomId: string, teacherId: string | null) => {
      await repository.assignTeacherToClassroom(classroomId, teacherId);
      await loadAuthorizedDataset();
      notify('تم تحديث المربية المسندة للقسم.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const createChild = useCallback(
    async (input: ChildInput) => {
      const res = await repository.createChild(input);
      await loadAuthorizedDataset();
      setIssuedCredentials(res.credentials);
      notify(`تم تسجيل «${res.child.fullName}» وإنشاء حساب ولي الأمر.`);
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const updateChild = useCallback(
    async (id: string, input: ChildInput) => {
      await repository.updateChild(id, input);
      await loadAuthorizedDataset();
      notify('تم تحديث ملف الطفل.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const transferChild = useCallback(
    async (input: TransferChildInput) => {
      await repository.transferChild(input);
      await loadAuthorizedDataset();
      notify('تم نقل الطفل وتحديث الربط بالمربية.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const deleteChild = useCallback(
    async (id: string) => {
      await repository.deleteChild(id);
      await loadAuthorizedDataset();
      notify('تم حذف ملف الطفل.', 'info');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const resetAccountPassword = useCallback(
    async (accountId: string) => {
      const creds = await repository.resetAccountPassword(accountId);
      await loadAuthorizedDataset();
      setIssuedCredentials(creds);
      notify('تم إصدار كود تفعيل / كلمة مرور مؤقتة جديدة.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const issueActivationCodeBatch = useCallback(
    async (role: 'parent' | 'teacher') => {
      const list = await repository.issueActivationCodeBatch(role);
      await loadAuthorizedDataset();
      notify(`تم تجهيز ${list.length} بطاقة دخول آمنة للطباعة أو التصدير.`);
      return list;
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const resendInvitation = useCallback(
    async (accountId: string) => {
      const creds = await repository.resendInvitation(accountId);
      await loadAuthorizedDataset();
      setIssuedCredentials(creds);
      notify('تم تجهيز مسودة دعوة الدخول.', 'info');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const toggleAccountActive = useCallback(
    async (accountId: string, isActive: boolean) => {
      await repository.toggleAccountActive(accountId, isActive);
      await loadAuthorizedDataset();
      notify(isActive ? 'تم تفعيل الحساب.' : 'تم تعطيل الحساب.', 'info');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const createCategory = useCallback(
    async (input: EvaluationCategoryInput) => {
      const cat = await repository.createCategory(input);
      await loadAuthorizedDataset();
      notify(`تمت إضافة المجال الجديد «${cat.nameAr}».`);
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const createEvaluationItem = useCallback(
    async (input: EvaluationItemInput) => {
      await repository.createEvaluationItem(input);
      await loadAuthorizedDataset();
      notify('تمت إضافة عنصر التقييم.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const updateEvaluationItem = useCallback(
    async (id: string, input: EvaluationItemInput) => {
      await repository.updateEvaluationItem(id, input);
      await loadAuthorizedDataset();
      notify('تم تحديث عنصر التقييم.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const toggleEvaluationItemActive = useCallback(
    async (id: string, isActive: boolean) => {
      await repository.toggleEvaluationItemActive(id, isActive);
      await loadAuthorizedDataset();
      notify(isActive ? 'تم إظهار المهارة.' : 'تم إخفاء المهارة غير المستعملة.', 'info');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const reorderEvaluationItem = useCallback(
    async (id: string, direction: 'up' | 'down') => {
      await repository.reorderEvaluationItem(id, direction);
      await loadAuthorizedDataset();
    },
    [repository, loadAuthorizedDataset]
  );

  const deleteEvaluationItem = useCallback(
    async (id: string) => {
      await repository.deleteEvaluationItem(id);
      await loadAuthorizedDataset();
      notify('تم حذف عنصر التقييم.', 'info');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const upsertQuranIndicator = useCallback(
    async (indicator: Omit<QuranIndicator, 'id'> & { id?: string }) => {
      await repository.upsertQuranIndicator(indicator);
      await loadAuthorizedDataset();
      notify('تم حفظ مؤشر تقييم القرآن الكريم.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const deleteQuranIndicator = useCallback(
    async (id: string) => {
      await repository.deleteQuranIndicator(id);
      await loadAuthorizedDataset();
      notify('تم حذف المؤشر.', 'info');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const saveAssessment = useCallback(
    async (input: UpsertAssessmentInput) => {
      try {
        const saved = await repository.upsertAssessment(input);
        setDataset((prev) => {
          if (!prev) return prev;
          const idx = prev.assessments.findIndex(
            (a) =>
              a.childId === saved.childId &&
              a.itemId === saved.itemId &&
              a.periodId === saved.periodId
          );
          const assessments = [...prev.assessments];
          if (idx !== -1) assessments[idx] = saved;
          else assessments.push(saved);
          return { ...prev, assessments };
        });
        notify('تم حفظ التقييم بنجاح.');
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'فشل حفظ التقييم.',
          'error'
        );
      }
    },
    [repository, notify]
  );

  const saveTeacherObservation = useCallback(
    async (input: UpsertTeacherObservationInput) => {
      await repository.upsertTeacherObservation(input);
      await loadAuthorizedDataset();
      notify('تم حفظ ملاحظات المربية.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const saveAdminObservation = useCallback(
    async (input: UpsertAdminObservationInput) => {
      await repository.upsertAdminObservation(input);
      await loadAuthorizedDataset();
      notify('تم حفظ ملاحظات الإدارة وتوجيهات الأسرة.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const addParentComment = useCallback(
    async (input: AddParentCommentInput) => {
      await repository.addParentComment(input);
      await loadAuthorizedDataset();
      notify('تمت إضافة تعليقك على التقييم.');
    },
    [repository, loadAuthorizedDataset, notify]
  );

  const exportBackupJson = useCallback(async () => {
    const exported = await repository.exportDataset();
    return JSON.stringify(exported, null, 2);
  }, [repository]);

  const importBackupJson = useCallback(
    async (jsonText: string) => {
      const parsed = JSON.parse(jsonText) as SanabelDataset;
      if (!parsed || !Array.isArray(parsed.children)) {
        throw new Error('ملف النسخة الاحتياطية غير صالح.');
      }
      const next = await repository.importDataset(parsed);
      setDataset(next);
      notify('تم استرجاع النسخة الاحتياطية بنجاح.');
    },
    [repository, notify]
  );

  const resetDemoData = useCallback(async () => {
    const next = await repository.resetToDemoSeed();
    setDataset(next);
    notify('تمت إعادة ضبط البيانات التجريبية.', 'info');
  }, [repository, notify]);

  return (
    <SanabelContext.Provider
      value={{
        session,
        authChecked,
        dataset,
        assessmentMap,
        isLoading,
        error,
        dataSourceMode: repository.mode,
        supportsDemoReset: repository.supportsDemoReset,
        emailDeliveryAvailable: repository.emailDeliveryAvailable,
        activePeriodId,
        setActivePeriodId,
        dataModalOpen,
        setDataModalOpen,
        issuedCredentials,
        setIssuedCredentials,
        toasts,
        notify,
        dismissToast,
        login,
        logout,
        changeOwnPassword,
        updateSettings,
        resetSettings,
        createPeriod,
        updatePeriod,
        createTeacher,
        updateTeacher,
        toggleTeacherActive,
        createClassroom,
        updateClassroom,
        assignTeacherToClassroom,
        createChild,
        updateChild,
        transferChild,
        deleteChild,
        resetAccountPassword,
        issueActivationCodeBatch,
        resendInvitation,
        toggleAccountActive,
        createCategory,
        createEvaluationItem,
        updateEvaluationItem,
        toggleEvaluationItemActive,
        reorderEvaluationItem,
        deleteEvaluationItem,
        upsertQuranIndicator,
        deleteQuranIndicator,
        saveAssessment,
        saveTeacherObservation,
        saveAdminObservation,
        addParentComment,
        exportBackupJson,
        importBackupJson,
        resetDemoData,
      }}
    >
      {children}
    </SanabelContext.Provider>
  );
}

export function useSanabel() {
  const ctx = useContext(SanabelContext);
  if (!ctx) throw new Error('useSanabel must be used inside SanabelProvider');
  return ctx;
}
