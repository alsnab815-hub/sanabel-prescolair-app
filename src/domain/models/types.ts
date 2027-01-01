/**
 * مستويات التقييم الأربعة المعتمدة حصراً في مؤسسة السنابل.
 * يمنع إضافة أي مستوى خامس.
 */
export type AssessmentLevel =
  | 'not_acquired'
  | 'in_progress'
  | 'acquired'
  | 'not_evaluated';

export type EducationLevel = 'PS' | 'MS' | 'GS';

export type EvaluationGroupKind = 'domain' | 'subject' | 'values';

/**
 * رموز مرنة تدعم المجالات الستة + المحاور الإضافية + أي مجال جديد تضيفه الإدارة لاحقاً.
 */
export type CategoryCode = string;

export type PeriodId = string;

export type EvaluationItemKind =
  | 'skill'
  | 'quran_surah'
  | 'quran_passage'
  | 'behavior_indicator';

export type AppRole = 'admin' | 'teacher' | 'parent';

export type DataSourceMode = 'mock' | 'supabase';

export type InvitationStatus =
  | 'not_sent'
  | 'pending_email_setup'
  | 'invited'
  | 'verified'
  | 'disabled';

export interface AcademicYear {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface AuthAccount {
  id: string;
  username: string;
  fullName: string;
  email?: string;
  phone?: string;
  role: AppRole;
  isActive: boolean;
  isVerified: boolean;
  mustChangePassword: boolean;
  invitationStatus: InvitationStatus;
  lastInvitedAt?: string;
  /** كود تفعيل مرئي لمرة واحدة أو بصمة تفعيل آمنة (لا تُخزّن كلمات المرور كنص مكشوف في الإنتاج) */
  activationCodeHint?: string;
  passwordHash?: string;
  teacherId?: string;
  linkedChildIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface IssuedCredentials {
  accountId: string;
  fullName: string;
  role: AppRole;
  username: string;
  email?: string;
  temporaryPassword?: string;
  activationCode?: string;
  invitationStatus: InvitationStatus;
  invitationSubject?: string;
  invitationBody?: string;
  contextLabel: string;
  issuedAt: string;
}

export interface AuthSession {
  accountId: string;
  username: string;
  fullName: string;
  email?: string;
  role: AppRole;
  teacherId?: string;
  linkedChildIds?: string[];
  mustChangePassword: boolean;
}

export interface Teacher {
  id: string;
  accountId: string;
  employeeCode: string;
  fullName: string;
  email?: string;
  phone?: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
}

export interface Classroom {
  id: string;
  code: string;
  nameAr: string;
  level: EducationLevel;
  academicYear: string;
  teacherId: string | null;
  createdAt: string;
}

export interface Period {
  id: PeriodId;
  nameAr: string;
  nameFr: string;
  academicYear: string;
  startDate: string;
  endDate: string;
  durationNote: string;
  isActive: boolean;
  order?: number;
}

export interface ChildEnrollment {
  id: string;
  childId: string;
  classroomId: string;
  level: EducationLevel;
  academicYear: string;
  startDate: string;
  endDate?: string;
  isCurrent: boolean;
}

export interface Child {
  id: string;
  code: string;
  fullName: string;
  photoUrl?: string;
  birthDate: string;
  gender: 'male' | 'female';
  classroomId: string;
  academicYear: string;
  parentAccountId: string | null;
  guardianName: string;
  guardianEmail?: string;
  guardianPhone?: string;
  enrollmentDate: string;
  generalNotes: string;
  isActive: boolean;
  isDemoData: boolean;
}

export interface ClassroomTransfer {
  id: string;
  childId: string;
  fromClassroomId: string | null;
  toClassroomId: string;
  transferredByAccountId: string;
  reason: string;
  transferredAt: string;
}

export interface EvaluationCategory {
  code: CategoryCode;
  kind: EvaluationGroupKind;
  nameAr: string;
  nameFr: string;
  description: string;
  order: number;
  isActive?: boolean;
  contentPendingFromAdmin?: boolean;
}

/**
 * مؤشر تقييم تربوي للقرآن الكريم (مثلاً: سلامة النطق، صحة التلاوة، التذكر والاسترجاع...).
 */
export interface QuranIndicator {
  id: string;
  titleAr: string;
  description: string;
  order: number;
  isActive: boolean;
}

export interface EvaluationItem {
  id: string;
  categoryCode: CategoryCode;
  kind: EvaluationItemKind;
  titleAr: string;
  titleFr?: string;
  description: string;
  quranReference?: string;
  levels: EducationLevel[];
  order: number;
  isActive: boolean;
  isDemoItem?: boolean;
  createdAt: string;
}

export interface Assessment {
  id: string;
  childId: string;
  itemId: string;
  periodId: PeriodId;
  academicYear: string;
  level: AssessmentLevel;
  /** تقييم اختياري لمؤشرات القرآن الكريم التفصيلية لنفس المقطع/السورة */
  indicatorLevels?: Record<string, AssessmentLevel>;
  note?: string;
  updatedAt: string;
  updatedByAccountId: string;
  updatedByName?: string;
}

export interface PeriodObservation {
  id: string;
  childId: string;
  periodId: PeriodId;
  academicYear: string;
  strengths: string;
  supportNeeded: string;
  teacherNote: string;
  teacherNoteAuthor?: string;
  teacherNoteUpdatedAt?: string;
  adminNote: string;
  adminNoteAuthor?: string;
  adminNoteUpdatedAt?: string;
  parentGuidance: string;
  updatedByAccountId: string;
  updatedAt: string;
}

/**
 * تعليق ولي الأمر المرتبط بطفله وفترة التقييم (تفاعل منضبط دون دردشة).
 */
export interface ParentComment {
  id: string;
  childId: string;
  periodId: PeriodId;
  authorAccountId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface AppSettings {
  // الهوية والشعار
  institutionNameAr: string;
  appNameAr: string;
  institutionNameFr: string;
  logoUrl?: string;
  showLogoInApp: boolean;
  showLogoInReports: boolean;

  // الألوان
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  iconColor: string;
  buttonColor: string;
  appBgColor: string;
  cardBgColor: string;
  menuBgColor: string;

  // الخطوط والأحجام
  arabicFont:
    | 'IBM Plex Sans Arabic'
    | 'Cairo'
    | 'Tajawal'
    | 'Almarai'
    | 'Noto Sans Arabic';
  latinFont: 'Inter' | 'Plus Jakarta Sans' | 'Segoe UI';
  fontScale: 'sm' | 'md' | 'lg';
  headingScale: 'normal' | 'large';

  // التصميم والوضع
  cardStyle: 'rounded' | 'soft' | 'sharp';
  buttonStyle: 'rounded' | 'pill' | 'square';
  iconStyle: 'thin' | 'regular' | 'bold';
  spacingDensity: 'comfortable' | 'compact';
  themeMode: 'light' | 'dark';

  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorAccountId: string;
  actorName: string;
  actorRole: AppRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface SanabelDataset {
  schemaVersion: number;
  academicYear: string;
  academicYears: AcademicYear[];
  isDemoDataset: boolean;
  exportedAt: string;
  settings: AppSettings;
  accounts: AuthAccount[];
  teachers: Teacher[];
  classrooms: Classroom[];
  periods: Period[];
  children: Child[];
  enrollments: ChildEnrollment[];
  transfers: ClassroomTransfer[];
  categories: EvaluationCategory[];
  quranIndicators: QuranIndicator[];
  evaluationItems: EvaluationItem[];
  assessments: Assessment[];
  observations: PeriodObservation[];
  parentComments: ParentComment[];
  auditLogs: AuditLogEntry[];
}
