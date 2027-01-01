import type {
  AppSettings,
  Assessment,
  AssessmentLevel,
  AuthSession,
  CategoryCode,
  Child,
  Classroom,
  ClassroomTransfer,
  DataSourceMode,
  EducationLevel,
  EvaluationCategory,
  EvaluationGroupKind,
  EvaluationItem,
  EvaluationItemKind,
  IssuedCredentials,
  ParentComment,
  Period,
  PeriodId,
  PeriodObservation,
  QuranIndicator,
  SanabelDataset,
  Teacher,
} from '../../domain/models/types';

export interface TeacherInput {
  fullName: string;
  email?: string;
  phone?: string;
  notes: string;
}

export interface ClassroomInput {
  nameAr: string;
  level: EducationLevel;
  teacherId: string | null;
}

export interface ChildInput {
  fullName: string;
  photoUrl?: string;
  birthDate: string;
  gender: 'male' | 'female';
  classroomId: string;
  guardianName: string;
  guardianEmail?: string;
  guardianPhone?: string;
  generalNotes: string;
}

export interface TransferChildInput {
  childId: string;
  toClassroomId: string;
  reason: string;
}

export interface EvaluationCategoryInput {
  nameAr: string;
  nameFr: string;
  kind: EvaluationGroupKind;
  description: string;
}

export interface EvaluationItemInput {
  categoryCode: CategoryCode;
  kind: EvaluationItemKind;
  titleAr: string;
  titleFr?: string;
  description: string;
  quranReference?: string;
  levels: EducationLevel[];
}

export interface PeriodInput {
  nameAr: string;
  nameFr: string;
  startDate: string;
  endDate: string;
  durationNote: string;
}

export interface UpsertAssessmentInput {
  childId: string;
  itemId: string;
  periodId: PeriodId;
  level: AssessmentLevel;
  indicatorLevels?: Record<string, AssessmentLevel>;
  note?: string;
}

export interface UpsertTeacherObservationInput {
  childId: string;
  periodId: PeriodId;
  strengths: string;
  supportNeeded: string;
  teacherNote: string;
  parentGuidance?: string;
}

export interface UpsertAdminObservationInput {
  childId: string;
  periodId: PeriodId;
  adminNote: string;
  parentGuidance: string;
}

export interface AddParentCommentInput {
  childId: string;
  periodId: PeriodId;
  text: string;
}

export interface ISanabelRepository {
  readonly mode: DataSourceMode;
  readonly supportsDemoReset: boolean;
  readonly emailDeliveryAvailable: boolean;

  getCurrentSession(): Promise<AuthSession | null>;
  login(identifier: string, password: string): Promise<AuthSession>;
  logout(): Promise<void>;
  changeOwnPassword(currentPassword: string, newPassword: string): Promise<void>;

  loadDataset(): Promise<SanabelDataset>;

  // إعدادات الهوية والمظهر (الإدارة فقط)
  updateSettings(settings: AppSettings): Promise<AppSettings>;
  resetSettings(): Promise<AppSettings>;

  // إدارة فترات التقييم (الإدارة فقط — لا تحذف التقييمات السابقة)
  createPeriod(input: PeriodInput): Promise<Period>;
  updatePeriod(id: PeriodId, input: PeriodInput): Promise<Period>;

  // إدارة المربيات
  createTeacher(
    input: TeacherInput
  ): Promise<{ teacher: Teacher; credentials: IssuedCredentials }>;
  updateTeacher(id: string, input: TeacherInput): Promise<Teacher>;
  toggleTeacherActive(id: string, isActive: boolean): Promise<Teacher>;

  // إدارة الأقسام
  createClassroom(input: ClassroomInput): Promise<Classroom>;
  updateClassroom(id: string, input: ClassroomInput): Promise<Classroom>;
  assignTeacherToClassroom(
    classroomId: string,
    teacherId: string | null
  ): Promise<Classroom>;

  // إدارة الأطفال
  createChild(
    input: ChildInput
  ): Promise<{ child: Child; credentials: IssuedCredentials }>;
  updateChild(id: string, input: ChildInput): Promise<Child>;
  transferChild(input: TransferChildInput): Promise<ClassroomTransfer>;
  deleteChild(id: string): Promise<void>;

  // الحسابات وأكواد التفعيل
  resetAccountPassword(accountId: string): Promise<IssuedCredentials>;
  issueActivationCodeBatch(role: 'parent' | 'teacher'): Promise<IssuedCredentials[]>;
  resendInvitation(accountId: string): Promise<IssuedCredentials>;
  toggleAccountActive(accountId: string, isActive: boolean): Promise<void>;

  // المجالات والمهارات ومؤشرات القرآن الكريم
  createCategory(input: EvaluationCategoryInput): Promise<EvaluationCategory>;
  createEvaluationItem(input: EvaluationItemInput): Promise<EvaluationItem>;
  updateEvaluationItem(
    id: string,
    input: EvaluationItemInput
  ): Promise<EvaluationItem>;
  toggleEvaluationItemActive(id: string, isActive: boolean): Promise<void>;
  reorderEvaluationItem(id: string, direction: 'up' | 'down'): Promise<void>;
  deleteEvaluationItem(id: string): Promise<void>;
  upsertQuranIndicator(indicator: Omit<QuranIndicator, 'id'> & { id?: string }): Promise<QuranIndicator>;
  deleteQuranIndicator(id: string): Promise<void>;

  // التقييمات والملاحظات وتعليقات ولي الأمر
  upsertAssessment(input: UpsertAssessmentInput): Promise<Assessment>;
  upsertTeacherObservation(
    input: UpsertTeacherObservationInput
  ): Promise<PeriodObservation>;
  upsertAdminObservation(
    input: UpsertAdminObservationInput
  ): Promise<PeriodObservation>;
  addParentComment(input: AddParentCommentInput): Promise<ParentComment>;

  // النسخ الاحتياطي
  exportDataset(): Promise<SanabelDataset>;
  importDataset(
    dataset: SanabelDataset,
    options?: { allowOverwriteRealData?: boolean }
  ): Promise<SanabelDataset>;
  resetToDemoSeed(): Promise<SanabelDataset>;
}
