export type UserRole = 'admin' | 'teacher' | 'parent';

export type ValidationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'validated'
  | 'sent_to_parent'
  | 'viewed_by_parent'
  | 'reopened';

export function getValidationStatusMeta(status?: ValidationStatus | null): {
  labelAr: string;
  labelFr: string;
  badgeClass: string;
} {
  switch (status) {
    case 'viewed_by_parent':
      return {
        labelAr: 'تم الاطلاع عليها من طرف ولي الأمر',
        labelFr: 'Consultée par le parent',
        badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
      };
    case 'sent_to_parent':
      return {
        labelAr: 'مرسلة إلى ولي الأمر',
        labelFr: 'Envoyée au parent',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    case 'validated':
      return {
        labelAr: 'مصادق عليها',
        labelFr: 'Validée',
        badgeClass: 'bg-lime-50 text-lime-800 border-lime-300',
      };
    case 'under_review':
      return {
        labelAr: 'قيد المراجعة لدى الإدارة',
        labelFr: 'En cours de révision',
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      };
    case 'submitted':
      return {
        labelAr: 'مرسلة إلى الإدارة',
        labelFr: "Envoyée à l'administration",
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
      };
    case 'reopened':
      return {
        labelAr: 'مُعاد فتحها للتعديل',
        labelFr: 'Réouverte',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    default:
      return {
        labelAr: 'مسودة لدى المربية',
        labelFr: 'Brouillon',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export type Specialty = 'Arabe' | 'Français' | 'Anglais' | 'Coran';

export type ScaleType = 'skill_3' | 'value_2' | 'quran_3' | 'domain_4';

/**
 * حالات التقويم المعتمدة (3 مستويات للمهارات العادية وسور القرآن، و4 مستويات للمجالات التربوية الثمانية للفرنسية).
 */
export type EvaluationStatus =
  | 'acquired'
  | 'in_progress'
  | 'not_acquired'
  | 'not_evaluated';

export const SPECIALTIES: ReadonlyArray<{
  code: Specialty;
  labelAr: string;
  labelFr: string;
}> = [
  { code: 'Arabe', labelAr: 'اللغة العربية والمرجع التربوي', labelFr: 'Arabe & Référentiel' },
  { code: 'Français', labelAr: 'اللغة الفرنسية', labelFr: 'Français' },
  { code: 'Anglais', labelAr: 'اللغة الإنجليزية', labelFr: 'Anglais' },
  { code: 'Coran', labelAr: 'القرآن الكريم والأدعية', labelFr: 'Coran & Invocations' },
];

export interface ScaleOptionMeta {
  value: EvaluationStatus;
  labelAr: string;
  labelFr: string;
  activeClass: string;
  badgeClass: string;
  dotColor: string;
}

/**
 * خيارات وألوان التقويم الرسمية حسب نوع المجال:
 * - الأخضر: مكتسب / حفظها وأتقنها
 * - البرتقالي: في طور الاكتساب / في طور الحفظ
 * - الأحمر: غير مكتسب / لم يحفظها
 */
export function getScaleOptions(scaleType: ScaleType): ScaleOptionMeta[] {
  if (scaleType === 'quran_3') {
    return [
      {
        value: 'acquired',
        labelAr: 'حفظها وأتقنها',
        labelFr: 'Mémorisée et maîtrisée',
        activeClass: 'bg-[#15803d] text-white border-[#15803d] shadow-xs',
        badgeClass: 'bg-[#dcfce7] text-[#15803d] border-[#86efac]',
        dotColor: '#15803d',
      },
      {
        value: 'in_progress',
        labelAr: 'في طور الحفظ',
        labelFr: 'En cours de mémorisation',
        activeClass: 'bg-[#ea580c] text-white border-[#ea580c] shadow-xs',
        badgeClass: 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]',
        dotColor: '#ea580c',
      },
      {
        value: 'not_acquired',
        labelAr: 'لم يحفظها',
        labelFr: 'Non mémorisée',
        activeClass: 'bg-[#dc2626] text-white border-[#dc2626] shadow-xs',
        badgeClass: 'bg-[#fee2e2] text-[#b91c1c] border-[#fca5a5]',
        dotColor: '#dc2626',
      },
    ];
  }

  const threeOptions: ScaleOptionMeta[] = [
    {
      value: 'acquired',
      labelAr: 'مكتسب',
      labelFr: 'Acquis',
      activeClass: 'bg-[#15803d] text-white border-[#15803d] shadow-xs',
      badgeClass: 'bg-[#dcfce7] text-[#15803d] border-[#86efac]',
      dotColor: '#15803d',
    },
    {
      value: 'in_progress',
      labelAr: 'في طور الاكتساب',
      labelFr: "En cours d'acquisition",
      activeClass: 'bg-[#ea580c] text-white border-[#ea580c] shadow-xs',
      badgeClass: 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]',
      dotColor: '#ea580c',
    },
    {
      value: 'not_acquired',
      labelAr: 'غير مكتسب',
      labelFr: 'Non acquis',
      activeClass: 'bg-[#dc2626] text-white border-[#dc2626] shadow-xs',
      badgeClass: 'bg-[#fee2e2] text-[#b91c1c] border-[#fca5a5]',
      dotColor: '#dc2626',
    },
  ];

  if (scaleType === 'domain_4') {
    return [
      threeOptions[0],
      threeOptions[2],
      threeOptions[1],
      {
        value: 'not_evaluated',
        labelAr: 'لم يتم تقييمه بعد',
        labelFr: 'Non évalué',
        activeClass: 'bg-[#475569] text-white border-[#475569] shadow-xs',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
        dotColor: '#64748b',
      },
    ];
  }

  if (scaleType === 'value_2') {
    return threeOptions.filter((o) => o.value !== 'in_progress');
  }

  return threeOptions;
}

export function getStatusMeta(
  scaleType: ScaleType,
  status: EvaluationStatus
): ScaleOptionMeta {
  const opts = getScaleOptions(scaleType);
  return opts.find((o) => o.value === status) ?? opts[0];
}

export interface InstitutionSettingsDto {
  nameAr: string;
  nameFr: string;
  nameEn: string;
  address: string;
  logoDataUrl: string | null;
  logoUrl?: string | null;
  updatedAt?: string;
}

export interface TeacherGeneratedCredentialDto {
  teacherId: string;
  fullName: string;
  username: string;
  specialties: Specialty[];
  classes: string[];
  temporaryPassword: string | null;
}

export type ParentReaction = 'happy' | 'neutral' | 'concerned' | 'grateful';

export interface AnnouncementDto {
  id: string;
  title: string;
  body: string;
  targetAudience: 'all' | 'parents' | 'teachers' | 'level' | 'class';
  targetLevelId: string | null;
  targetLevelCode?: string | null;
  targetClassId: string | null;
  targetClassCode?: string | null;
  priority: 'normal' | 'important';
  isActive: boolean;
  createdAt: string;
}

export interface LessonPlanDto {
  id: string;
  teacherId: string;
  teacherName: string;
  classId: string | null;
  classCode: string | null;
  levelCode: string;
  specialty: Specialty;
  projectTheme: string;
  subTheme: string;
  learningDomain: string;
  activityTitle: string;
  weekLabel: string;
  durationMinutes: number;
  objectives: string;
  didacticTools: string;
  phaseObservation: string;
  phasePractice: string;
  phaseApplication: string;
  evaluationNotes: string;
  status: 'draft' | 'submitted' | 'reviewed' | 'approved';
  adminFeedback: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AbsenceSessionPeriod = 'morning' | 'afternoon' | 'full_day';

export interface ChildAbsenceRecordDto {
  id: string;
  childId: string;
  childName?: string;
  arabicName?: string | null;
  classId?: string;
  classCode?: string;
  levelCode?: string;
  absenceDate: string;
  sessionPeriod: AbsenceSessionPeriod;
  weekKey: string;
  reason: string;
  source: 'excel_import' | 'educator' | 'admin';
  recordedByName: string | null;
  createdAt: string | null;
}

export interface ChildAbsenceWeekDto {
  weekKey: string;
  days: number;
  sessions: number;
  dates: Array<{
    date: string;
    periods: AbsenceSessionPeriod[];
    dayWeight: number;
  }>;
}

export interface ChildAbsenceSummaryDto {
  totalDays: number;
  totalSessions: number;
  totalDates: number;
  weeksCount: number;
  weeklyBreakdown: ChildAbsenceWeekDto[];
  records: ChildAbsenceRecordDto[];
}

export interface AdminNotificationDto {
  id: string;
  eventType: 'lesson_plan_submitted' | 'assessment_saved' | 'assessment_submitted';
  actorUserId: string | null;
  actorName: string;
  title: string;
  body: string;
  targetTab: string;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ParentFeedbackDto {
  reaction: ParentReaction;
  comment: string;
  updatedAt?: string;
}

export interface AlertSettingsDto {
  minEvaluatedForAlert: number;
  supportNotAcquiredMin: number;
  intensiveNotAcquiredMin: number;
  urgentNotAcquiredMin: number;
  urgentNotAcquiredRatio: number;
  classWeaknessRatio: number;
  updatedAt?: string;
}

export interface ChildPeriodComparisonDto {
  periodSnapshots: Array<{
    periodId: string;
    code: string;
    nameFr: string;
    nameAr: string;
    evaluatedCount: number;
    acquiredCount: number;
    inProgressCount: number;
    notAcquiredCount: number;
    progressPercent: number;
  }>;
  improvedToInProgress: Array<{
    skillId: string;
    title: string;
    domainTitle: string;
    fromPeriod: string;
    toPeriod: string;
  }>;
  newlyAcquired: Array<{
    skillId: string;
    title: string;
    domainTitle: string;
    fromStatus: EvaluationStatus;
    fromPeriod: string;
    toPeriod: string;
  }>;
  noProgressYet: Array<{
    skillId: string;
    title: string;
    domainTitle: string;
    fromPeriod: string;
    toPeriod: string;
  }>;
  improvedDomains: Array<{
    domainId: string;
    domainTitle: string;
    fromPercent: number;
    toPercent: number;
    delta: number;
  }>;
  domainsNeedingFollowUp: Array<{
    domainId: string;
    domainTitle: string;
    notAcquiredCount: number;
    latestPercent: number;
  }>;
}

export interface AdminAnalyticsResponse {
  alertSettings: AlertSettingsDto;
  schoolYear?: { id: string; label: string };
  overview: {
    totalChildren: number;
    evaluatedChildrenCount: number;
    completedFormsCount: number;
    partiallyCompletedFormsCount: number;
    inProgressFormsCount: number;
    incompleteFormsCount: number;
    totalEvaluatedSkills: number;
    acquiredCount: number;
    inProgressCount: number;
    notAcquiredCount: number;
    acquiredPercent: number;
    inProgressPercent: number;
    notAcquiredPercent: number;
  } | null;
  byLevel: Array<{
    code: string;
    name: string;
    evaluated: number;
    acquired: number;
    inProgress: number;
    notAcquired: number;
    acquiredPercent: number;
    inProgressPercent: number;
    notAcquiredPercent: number;
  }>;
  byClass: Array<{
    classId: string;
    code: string;
    levelCode: string;
    evaluated: number;
    acquired: number;
    inProgress: number;
    notAcquired: number;
    acquiredPercent: number;
    inProgressPercent: number;
    notAcquiredPercent: number;
  }>;
  bySpecialty: Array<{
    specialty: Specialty;
    evaluated: number;
    acquired: number;
    inProgress: number;
    notAcquired: number;
    acquiredPercent: number;
    inProgressPercent: number;
    notAcquiredPercent: number;
  }>;
  byDomain: Array<{
    domainId: string;
    title: string;
    specialty: Specialty;
    evaluated: number;
    acquired: number;
    inProgress: number;
    notAcquired: number;
    acquiredPercent: number;
    inProgressPercent: number;
    notAcquiredPercent: number;
  }>;
  collectiveWeaknesses: Array<{
    classId: string;
    classCode: string;
    levelCode: string;
    specialty: Specialty;
    domainId: string;
    domainTitle: string;
    affectedCount: number;
    totalEvaluatedChildren: number;
    affectedPercent: number;
    affectedChildren: Array<{ childId: string; childName: string; skills: string[] }>;
    topUnacquiredSkills: Array<{ title: string; count: number }>;
  }>;
  followUpList: Array<{
    childId: string;
    childName: string;
    levelId: string;
    levelCode: string;
    levelNameFr: string;
    classId: string;
    classCode: string;
    specialty: Specialty;
    domainId: string;
    domainTitle: string;
    unacquiredSkills: string[];
    unacquiredCount: number;
    evaluatedCount: number;
    previousPeriodSummary: string | null;
    teacherName: string;
    lastAssessmentDate: string;
    priority: 'urgent' | 'intensive' | 'support' | 'normal';
    priorityLabelAr: string;
    priorityRank: number;
  }>;
}

export interface AdminActivityResponse {
  parentActivities: Array<{
    parentId: string;
    fullName: string;
    username: string;
    children: Array<{ id: string; fullName: string; classCode: string }>;
    lastLogin: string | null;
    lastLogout: string | null;
    failedLoginCount?: number;
    lastFailedLogin?: string | null;
    openedReport: boolean;
    openedCurrentPeriod: boolean;
    lastReportViewAt: string | null;
    reportViewCount: number;
    latestFeedback: {
      reaction: ParentReaction;
      comment: string;
      childName: string;
      periodNameFr: string;
      updatedAt: string;
    } | null;
  }>;
  teacherActivities: Array<{
    teacherId: string;
    fullName: string;
    username: string;
    specialties: Specialty[];
    lastLogin: string | null;
    failedLoginCount?: number;
    lastFailedLogin?: string | null;
    savedAssessmentsCount: number;
    recentWork: Array<{
      eventType: string;
      specialty: string | null;
      childName: string;
      periodNameFr: string;
      at: string;
    }>;
  }>;
  feedbackList: Array<{
    id: string;
    parentId: string;
    parentName: string;
    childId: string;
    childName: string;
    classCode: string;
    periodNameFr: string;
    schoolYearLabel: string;
    reaction: ParentReaction;
    comment: string;
    updatedAt: string;
  }>;
}

export interface GeneratedCredentialDto {
  childId: string;
  childName: string;
  levelCode: string;
  levelNameFr: string;
  classCode: string;
  parentId: string;
  parentFullName: string;
  username: string;
  email: string | null;
  temporaryPassword: string | null;
}

export type CompletionStatusCode =
  | 'en_cours'
  | 'partiellement_complete'
  | 'complete';

export interface ChildCertificateDto {
  id: string;
  code:
    | 'encouragement'
    | 'autonomy'
    | 'perseverance'
    | 'patience'
    | 'little_artist'
    | 'little_creator'
    | 'communication'
    | 'logical_thinking'
    | 'cooperation';
  isPrimary?: boolean;
  titleAr: string;
  titleFr: string;
  messageAr: string;
  messageFr: string;
  reasonAr: string;
  reasonFr: string;
  accentColor: string;
  scorePercent: number;
  periodId?: string | null;
  periodNameAr?: string;
  periodNameFr?: string;
  schoolYearId?: string | null;
  schoolYearLabel?: string;
  issuedAt?: string | null;
}

export interface ChildRadarAxisDto {
  domainIndex: number;
  shortLabelAr: string;
  shortLabelFr: string;
  titleAr: string;
  titleFr: string;
  evaluatedCount: number;
  acquiredCount: number;
  percent: number | null;
}

export interface ChildSupportPlanItemDto {
  id: string;
  domainIndex: number;
  domainTitleAr: string;
  domainTitleFr: string;
  activityTitleAr: string;
  activityTitleFr: string;
  homeTipAr: string;
  homeTipFr: string;
  frequencyAr: string;
  relatedSkills: string[];
}

export interface ChildGsReadinessPillarDto {
  key: 'autonomy' | 'literacy' | 'logic' | 'social';
  labelAr: string;
  labelFr: string;
  evaluatedCount: number;
  percent: number | null;
}

export interface ChildGsReadinessDto {
  overallPercent: number;
  levelLabelAr: string;
  levelLabelFr: string;
  summaryAr: string;
  summaryFr: string;
  pillars: ChildGsReadinessPillarDto[];
}

export interface ChildPedagogicalInsightsDto {
  radarAxes: ChildRadarAxisDto[];
  supportPlan: ChildSupportPlanItemDto[];
  gsReadiness: ChildGsReadinessDto | null;
}

export interface ChildPeriodCertificateArchiveDto {
  periodId: string;
  periodCode: string;
  periodNameAr: string;
  periodNameFr: string;
  schoolYearLabel: string;
  issuedAt: string | null;
  certificates: ChildCertificateDto[];
}

export interface ReportContributorDto {
  teacherId: string;
  teacherName: string;
  specialty: Specialty;
  evaluatedDomains: string[];
  evaluatedCount: number;
  updatedAt: string;
  generalNotes: string;
  difficulties: string;
  supportNeeded: string;
  recommendations: string;
  teacherSignatureDataUrl?: string | null;
  teacherSignedAt?: string | null;
}

export interface FormTeacherProgressDto {
  teacherId: string;
  teacherName: string;
  specialty: Specialty;
  partPercent: number;
  evaluatedCount?: number;
  requiredCount?: number;
}

export interface TeacherFormProgressSummaryDto {
  formCompletionPercent: number;
  isFormComplete: boolean;
  completedPartsCount: number;
  totalAssignedParts: number;
  ownPartComplete: boolean;
  ownPartPercent: number;
  ownEvaluatedCount: number;
  ownRequiredCount: number;
  ownSigned?: boolean;
  signedPartsCount?: number;
  allRequiredSignaturesComplete?: boolean;
  unsignedParts?: Array<{
    specialty: Specialty;
    teacherName: string;
  }>;
  totalRequiredSkills?: number;
  totalEvaluatedSkills?: number;
  completedParts?: Array<{
    specialty: Specialty;
    teacherName: string;
    partPercent: number;
    evaluatedCount: number;
    requiredCount: number;
    remainingCount: number;
  }>;
  missingParts?: Array<{
    specialty: Specialty;
    teacherName: string;
    partPercent: number;
    evaluatedCount: number;
    requiredCount: number;
    remainingCount: number;
  }>;
}

export interface CollaborativeReportStatusDto {
  childId: string;
  childName: string;
  classId: string;
  classCode: string;
  levelCode: string;
  levelNameFr: string;
  schoolYearId: string;
  periodId: string;
  periodNameFr: string;
  periodNameAr: string;
  status: CompletionStatusCode;
  labelFr: string;
  labelAr: string;
  isFormComplete?: boolean;
  completionPercent?: number;
  totalRequiredSkills?: number;
  totalEvaluatedSkills?: number;
  completedCount: number;
  totalAssignedCount: number;
  completedTeachers?: FormTeacherProgressDto[];
  pendingTeachers?: FormTeacherProgressDto[];
  slots: Array<{
    specialty: Specialty;
    teacherId: string;
    teacherName: string;
    completed: boolean;
    evaluatedCount: number;
    requiredCount?: number;
    partPercent?: number;
    updatedAt: string | null;
  }>;
}

export interface AuthUser {
  id: string;
  email: string | null;
  username: string | null;
  fullName: string;
  role: UserRole;
  specialties: Specialty[];
  levels: string[];
  isActive: boolean;
  createdAt: string;
}

export interface SchoolYearDto {
  id: string;
  label: string;
  isActive: boolean;
}

export interface PeriodDto {
  id: string;
  schoolYearId?: string;
  code: string;
  nameFr: string;
  nameAr: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface LevelDto {
  id: string;
  code: string;
  nameFr: string;
  nameAr: string;
  sortOrder: number;
}

export interface ClassDto {
  id: string;
  code: string;
  name: string;
  levelId: string;
  levelCode: string;
  levelNameFr: string;
  levelNameAr: string;
  childCount: number;
}

export interface AssignmentDto {
  id: string;
  teacherId: string;
  teacherName: string;
  classId: string;
  classCode: string;
  levelCode: string;
  specialty: Specialty;
}

export interface ChildDto {
  id: string;
  fullName: string;
  classId: string;
  classCode: string;
  className: string;
  levelId: string;
  levelCode: string;
  levelNameFr: string;
  levelNameAr: string;
  photoUrl: string | null;
  massarCode?: string;
  birthDate?: string | null;
  gender?: string;
  birthPlace?: string;
  parents?: Array<{
    id: string;
    fullName: string;
    email: string | null;
    username: string | null;
    savedPin?: string | null;
  }>;
  allowedSpecialties?: Specialty[];
}

export interface TeacherDto extends AuthUser {
  savedPin?: string | null;
  lastLogin?: string | null;
  assignments: AssignmentDto[];
}

export interface ParentDto extends AuthUser {
  children: Array<{ id: string; fullName: string; classCode: string }>;
}

export interface DomainDto {
  id: string;
  specialty: Specialty;
  titleAr: string;
  titleFr: string;
  descriptionAr: string;
  scaleType: ScaleType;
  sortOrder: number;
  isActive: boolean;
  subdomains?: SubdomainDto[];
  skills?: SkillDto[];
}

export interface SubdomainDto {
  id: string;
  domainId: string;
  titleAr: string;
  titleFr: string;
  descriptionAr: string;
  sortOrder: number;
  isActive: boolean;
  skills?: SkillDto[];
}

export interface SkillDto {
  id: string;
  domainId: string;
  subdomainId: string | null;
  levelId: string | null;
  targetLevels: string[];
  titleAr: string;
  titleFr: string;
  descriptionAr: string;
  supportTipAr: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AssessmentSummaryDto {
  id: string;
  childId: string;
  childName: string;
  classId: string;
  classCode: string;
  levelCode: string;
  levelNameFr: string;
  teacherId: string;
  teacherName: string;
  schoolYearId: string;
  schoolYearLabel: string;
  periodId: string;
  periodNameFr: string;
  periodNameAr: string;
  specialty: Specialty;
  generalNotes: string;
  difficulties: string;
  supportNeeded: string;
  recommendations: string;
  shareWithParent: boolean;
  validationStatus?: ValidationStatus;
  validatedBy?: string | null;
  validatedAt?: string | null;
  submittedAt?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  sentToParentBy?: string | null;
  sentToParentAt?: string | null;
  viewedByParentAt?: string | null;
  version?: number;
  resultCount: number;
  isComplete?: boolean;
  isFormComplete?: boolean;
  formCompletionPercent?: number;
  completedPartsCount?: number;
  totalAssignedParts?: number;
  completedTeachers?: FormTeacherProgressDto[];
  pendingTeachers?: FormTeacherProgressDto[];
  ownRequiredSkillCount?: number;
  ownPartPercent?: number;
  ownPartComplete?: boolean;
  hasLinkedParent?: boolean;
  acquiredCount: number;
  inProgressCount?: number;
  notAcquiredCount?: number;
  updatedAt: string;
}

export interface AdminBootstrapResponse {
  institution: InstitutionSettingsDto;
  schoolYears: SchoolYearDto[];
  periods: PeriodDto[];
  levels: LevelDto[];
  classes: ClassDto[];
  assignments: AssignmentDto[];
  children: ChildDto[];
  teachers: TeacherDto[];
  parents: ParentDto[];
  domains: DomainDto[];
  subdomains: SubdomainDto[];
  skills: SkillDto[];
  assessments: AssessmentSummaryDto[];
  collaborativeReports: CollaborativeReportStatusDto[];
}

export interface TeacherWorkspaceResponse {
  teacher: AuthUser;
  activeSchoolYear: { id: string; label: string };
  periods: PeriodDto[];
  assignments: Array<{
    classId: string;
    classCode: string;
    className: string;
    levelId: string;
    levelCode: string;
    levelNameFr: string;
    levelNameAr: string;
    specialty: Specialty;
  }>;
  children: ChildDto[];
  domains: Array<
    DomainDto & {
      subdomains: Array<SubdomainDto & { skills: SkillDto[] }>;
      skills: SkillDto[];
    }
  >;
  savedAssessments: Array<{
    id: string;
    childId: string;
    periodId: string;
    specialty: Specialty;
    updatedAt: string;
    validationStatus?: ValidationStatus;
    validatedAt?: string | null;
    submittedAt?: string | null;
    version?: number;
    evaluatedCount: number;
  }>;
  weakSkillsSummary?: Array<{
    classId: string;
    periodId: string;
    specialty: Specialty;
    skillId: string;
    skillTitle: string;
    domainTitle: string;
    notAcquiredCount: number;
  }>;
  teachingMasterySummary?: Array<{
    classId: string;
    periodId: string;
    specialty: Specialty;
    totalEvaluated: number;
    acquiredCount: number;
    inProgressCount: number;
    notAcquiredCount: number;
  }>;
}

export interface ParentEvaluatedSkillDto {
  id: string;
  titleAr: string;
  titleFr: string;
  descriptionAr: string;
  supportTipAr: string;
  status: EvaluationStatus;
}

export interface ParentSubdomainReportDto {
  id: string;
  titleAr: string;
  titleFr: string;
  descriptionAr: string;
  skills: ParentEvaluatedSkillDto[];
}

export interface ParentDomainSummaryStatsDto {
  evaluatedCount: number;
  acquiredCount: number;
  inProgressCount: number;
  notAcquiredCount: number;
  progressPercent: number;
  calculationExplanation: string;
  skillsNeedingSupport: Array<{
    id: string;
    titleAr: string;
    status: EvaluationStatus;
    supportTipAr: string;
  }>;
}

export interface ParentDomainReportDto {
  id: string;
  titleAr: string;
  titleFr: string;
  descriptionAr: string;
  scaleType: ScaleType;
  subdomains: ParentSubdomainReportDto[];
  summary: ParentDomainSummaryStatsDto;
}

export interface ParentGeneralSummaryDto {
  hasAnyEvaluation: boolean;
  totalEvaluatedSkills: number;
  acquiredCount: number;
  inProgressCount: number;
  notAcquiredCount: number;
  overallProgressPercent: number;
  calculationExplanation: string;
  progressingDomains: Array<{
    id: string;
    titleAr: string;
    progressPercent: number;
    acquiredCount: number;
    evaluatedCount: number;
  }>;
  domainsNeedingSupport: Array<{
    id: string;
    titleAr: string;
    notAcquiredCount: number;
    inProgressCount: number;
  }>;
  skillsInTraining: Array<{
    id: string;
    titleAr: string;
    domainTitleAr: string;
    supportTipAr: string;
  }>;
  skillsNeedingSupport: Array<{
    id: string;
    titleAr: string;
    domainTitleAr: string;
    supportTipAr: string;
  }>;
  quranSummary: {
    evaluatedCount: number;
    memorizedCount: number;
    inProgressCount: number;
    notMemorizedCount: number;
  };
  educatorObservations: Array<{
    specialty: Specialty;
    teacherName: string;
    generalNotes: string;
    difficulties: string;
    supportNeeded: string;
    recommendations: string;
  }>;
  familyRecommendations: string[];
}

export interface ParentPortalResponse {
  institution: InstitutionSettingsDto;
  schoolYears: SchoolYearDto[];
  selectedSchoolYearId: string;
  children: Array<{
    id: string;
    fullName: string;
    photoUrl: string | null;
    classCode: string;
    className: string;
    levelCode: string;
    levelNameFr: string;
    levelNameAr: string;
    massarCode?: string;
    birthDate?: string | null;
    gender?: string;
    birthPlace?: string;
  }>;
  activeSchoolYear: { id: string; label: string };
  periods: PeriodDto[];
  selectedChild: {
    id: string;
    fullName: string;
    photoUrl: string | null;
    classCode: string;
    className: string;
    levelCode: string;
    levelNameFr: string;
    levelNameAr: string;
    massarCode?: string;
    birthDate?: string | null;
    gender?: string;
    birthPlace?: string;
  } | null;
  selectedPeriodId: string | null;
  generalSummary: ParentGeneralSummaryDto | null;
  periodComparison?: ChildPeriodComparisonDto;
  feedback?: ParentFeedbackDto | null;
  contributors: ReportContributorDto[];
  certificates?: ChildCertificateDto[];
  certificateHistory?: ChildPeriodCertificateArchiveDto[];
  pedagogicalInsights?: ChildPedagogicalInsightsDto | null;
  absenceSummary?: ChildAbsenceSummaryDto | null;
  completion?: {
    status: CompletionStatusCode;
    labelFr: string;
    labelAr: string;
    completedCount: number;
    totalAssignedCount: number;
  };
  sections: Array<{
    specialty: Specialty;
    evaluated: boolean;
    assessmentId?: string | null;
    teacherName: string | null;
    updatedAt: string | null;
    validationStatus?: ValidationStatus | null;
    validatedAt?: string | null;
    submittedAt?: string | null;
    reviewedAt?: string | null;
    sentToParentAt?: string | null;
    viewedByParentAt?: string | null;
    version?: number | null;
    teacherSignatureDataUrl?: string | null;
    teacherSignedAt?: string | null;
    domains: ParentDomainReportDto[];
    notes: {
      generalNotes: string;
      difficulties: string;
      supportNeeded: string;
      recommendations: string;
    } | null;
  }>;
}
