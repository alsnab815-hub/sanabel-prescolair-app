import {
  ACADEMIC_YEAR,
  DEFAULT_ACADEMIC_YEARS,
  DEFAULT_APP_SETTINGS,
  DEFAULT_QURAN_INDICATORS,
  EVALUATION_CATEGORIES,
  PERIODS,
} from '../../domain/constants/catalog';
import { buildInitialEvaluationItems } from '../../domain/constants/skills';
import type {
  Assessment,
  AssessmentLevel,
  AuthAccount,
  Child,
  ChildEnrollment,
  Classroom,
  ParentComment,
  PeriodObservation,
  SanabelDataset,
  Teacher,
} from '../../domain/models/types';
import { hashMockPassword } from './credentials';

export const DEMO_LOGIN_HINTS = {
  admin: { username: 'admin', password: 'Password123' },
  teacher: { username: 'm_ps01', password: 'Password123' },
  parent: { username: 'p_ps01', password: 'Password123' },
} as const;

export function buildInvitationDraft(params: {
  fullName: string;
  username: string;
  roleLabel: string;
  contextLabel: string;
}): { subject: string; body: string } {
  const subject = `دعوة تفعيل حسابك في نظام مؤسسة السنابل (${params.roleLabel})`;
  const body = [
    `السلام عليكم ورحمة الله وبركاته ${params.fullName}،`,
    '',
    `تم إنشاء حسابكم في بطاقة تقييم مكتسبات الأطفال بمؤسسة السنابل للتربية والتعليم الأولي.`,
    `التفاصيل: ${params.contextLabel}`,
    `اسم المستخدم: ${params.username}`,
    '',
    `حفاظاً على أمان حسابكم، لا نرسل كلمات المرور كنص مكشوف عبر البريد الإلكتروني.`,
    `يرجى استعمال رابط التفعيل الآمن أو كود التفعيل المسلّم لكم من الإدارة لتعيين كلمة مروركم الخاصة.`,
    '',
    `مع أطيب التحيات،`,
    `إدارة مؤسسة السنابل للتربية والتعليم الأولي`,
  ].join('\n');
  return { subject, body };
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function createDemoDataset(): SanabelDataset {
  const now = new Date().toISOString();
  const demoPassHash = hashMockPassword('Password123');
  const evaluationItems = buildInitialEvaluationItems();

  const accounts: AuthAccount[] = [
    {
      id: 'acc_admin',
      username: 'admin',
      fullName: 'إدارة مؤسسة السنابل (تجريبي)',
      role: 'admin',
      isActive: true,
      isVerified: true,
      mustChangePassword: false,
      invitationStatus: 'verified',
      passwordHash: demoPassHash,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'acc_t_ps',
      username: 'm_ps01',
      fullName: 'أ. سلمى الإدريسي (تجريبي)',
      role: 'teacher',
      teacherId: 'tch_ps',
      isActive: true,
      isVerified: true,
      mustChangePassword: false,
      invitationStatus: 'verified',
      passwordHash: demoPassHash,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'acc_t_ms',
      username: 'm_ms01',
      fullName: 'أ. أمينة بنعلي (تجريبي)',
      role: 'teacher',
      teacherId: 'tch_ms',
      isActive: true,
      isVerified: true,
      mustChangePassword: false,
      invitationStatus: 'verified',
      passwordHash: demoPassHash,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'acc_t_gs',
      username: 'm_gs01',
      fullName: 'أ. خديجة التازي (تجريبي)',
      role: 'teacher',
      teacherId: 'tch_gs',
      isActive: true,
      isVerified: true,
      mustChangePassword: false,
      invitationStatus: 'verified',
      passwordHash: demoPassHash,
      createdAt: now,
      updatedAt: now,
    },
    ...[
      ['acc_p_ps1', 'p_ps01', 'ولي أمر آدم العمراني', 'ch_ps_1'],
      ['acc_p_ps2', 'p_ps02', 'ولي أمر لينا بنسعيد', 'ch_ps_2'],
      ['acc_p_ms1', 'p_ms01', 'ولي أمر ريان الشرايبي', 'ch_ms_1'],
      ['acc_p_ms2', 'p_ms02', 'ولي أمر إيناس المرابط', 'ch_ms_2'],
      ['acc_p_gs1', 'p_gs01', 'ولي أمر ياسين التواتي', 'ch_gs_1'],
      ['acc_p_gs2', 'p_gs02', 'ولي أمر سارة الورايني', 'ch_gs_2'],
    ].map(([id, username, fullName, childId]) => ({
      id,
      username,
      fullName,
      role: 'parent' as const,
      linkedChildIds: [childId],
      isActive: true,
      isVerified: true,
      mustChangePassword: false,
      invitationStatus: 'verified' as const,
      passwordHash: demoPassHash,
      createdAt: now,
      updatedAt: now,
    })),
  ];

  const teachers: Teacher[] = [
    {
      id: 'tch_ps',
      accountId: 'acc_t_ps',
      employeeCode: 'TCH-01',
      fullName: 'أ. سلمى الإدريسي (تجريبي)',
      notes: 'مربية قسم Petite Section (PS).',
      isActive: true,
      createdAt: now,
    },
    {
      id: 'tch_ms',
      accountId: 'acc_t_ms',
      employeeCode: 'TCH-02',
      fullName: 'أ. أمينة بنعلي (تجريبي)',
      notes: 'مربية قسم Moyenne Section (MS).',
      isActive: true,
      createdAt: now,
    },
    {
      id: 'tch_gs',
      accountId: 'acc_t_gs',
      employeeCode: 'TCH-03',
      fullName: 'أ. خديجة التازي (تجريبي)',
      notes: 'مربية قسم Grande Section (GS).',
      isActive: true,
      createdAt: now,
    },
  ];

  const classrooms: Classroom[] = [
    {
      id: 'cls_ps_1',
      code: 'PS-1',
      nameAr: 'رياض الأطفال – فوج 1',
      level: 'PS',
      academicYear: ACADEMIC_YEAR,
      teacherId: 'tch_ps',
      createdAt: now,
    },
    {
      id: 'cls_ms_1',
      code: 'MS-1',
      nameAr: 'الأولى أولي – فوج 1',
      level: 'MS',
      academicYear: ACADEMIC_YEAR,
      teacherId: 'tch_ms',
      createdAt: now,
    },
    {
      id: 'cls_gs_1',
      code: 'GS-1',
      nameAr: 'الثانية أولي – فوج 1',
      level: 'GS',
      academicYear: ACADEMIC_YEAR,
      teacherId: 'tch_gs',
      createdAt: now,
    },
  ];

  const children: Child[] = [
    { id: 'ch_ps_1', code: 'SNB-PS-01', fullName: 'آدم العمراني', birthDate: '2023-03-14', gender: 'male', classroomId: 'cls_ps_1', academicYear: ACADEMIC_YEAR, parentAccountId: 'acc_p_ps1', guardianName: 'ولي أمر آدم العمراني (تجريبي)', enrollmentDate: '2026-09-07', generalNotes: 'ملف تجريبي لا يخص طفلاً حقيقياً.', isActive: true, isDemoData: true },
    { id: 'ch_ps_2', code: 'SNB-PS-02', fullName: 'لينا بنسعيد', birthDate: '2023-05-22', gender: 'female', classroomId: 'cls_ps_1', academicYear: ACADEMIC_YEAR, parentAccountId: 'acc_p_ps2', guardianName: 'ولية أمر لينا بنسعيد (تجريبي)', enrollmentDate: '2026-09-07', generalNotes: 'ملف تجريبي لا يخص طفلاً حقيقياً.', isActive: true, isDemoData: true },
    { id: 'ch_ms_1', code: 'SNB-MS-01', fullName: 'ريان الشرايبي', birthDate: '2022-04-11', gender: 'male', classroomId: 'cls_ms_1', academicYear: ACADEMIC_YEAR, parentAccountId: 'acc_p_ms1', guardianName: 'ولي أمر ريان الشرايبي (تجريبي)', enrollmentDate: '2026-09-07', generalNotes: 'ملف تجريبي لا يخص طفلاً حقيقياً.', isActive: true, isDemoData: true },
    { id: 'ch_ms_2', code: 'SNB-MS-02', fullName: 'إيناس المرابط', birthDate: '2022-02-18', gender: 'female', classroomId: 'cls_ms_1', academicYear: ACADEMIC_YEAR, parentAccountId: 'acc_p_ms2', guardianName: 'ولية أمر إيناس المرابط (تجريبي)', enrollmentDate: '2026-09-07', generalNotes: 'ملف تجريبي لا يخص طفلاً حقيقياً.', isActive: true, isDemoData: true },
    { id: 'ch_gs_1', code: 'SNB-GS-01', fullName: 'ياسين التواتي', birthDate: '2021-01-19', gender: 'male', classroomId: 'cls_gs_1', academicYear: ACADEMIC_YEAR, parentAccountId: 'acc_p_gs1', guardianName: 'ولي أمر ياسين التواتي (تجريبي)', enrollmentDate: '2026-09-07', generalNotes: 'ملف تجريبي لا يخص طفلاً حقيقياً.', isActive: true, isDemoData: true },
    { id: 'ch_gs_2', code: 'SNB-GS-02', fullName: 'سارة الورايني', birthDate: '2021-03-25', gender: 'female', classroomId: 'cls_gs_1', academicYear: ACADEMIC_YEAR, parentAccountId: 'acc_p_gs2', guardianName: 'ولية أمر سارة الورايني (تجريبي)', enrollmentDate: '2026-09-07', generalNotes: 'ملف تجريبي لا يخص طفلاً حقيقياً.', isActive: true, isDemoData: true },
  ];

  const enrollments: ChildEnrollment[] = children.map((ch) => ({
    id: `enr_${ch.id}_${ACADEMIC_YEAR}`,
    childId: ch.id,
    classroomId: ch.classroomId,
    level: classrooms.find((c) => c.id === ch.classroomId)!.level,
    academicYear: ACADEMIC_YEAR,
    startDate: ch.enrollmentDate,
    isCurrent: true,
  }));

  const assessments: Assessment[] = [];
  const clsMap = new Map(classrooms.map((c) => [c.id, c]));
  const teacherById = new Map(teachers.map((t) => [t.id, t]));

  for (const ch of children) {
    const cls = clsMap.get(ch.classroomId);
    if (!cls) continue;
    const teacher = cls.teacherId ? teacherById.get(cls.teacherId) : undefined;
    const childItems = evaluationItems.filter((i) => i.levels.includes(cls.level));

    for (const item of childItems) {
      const h1 = deterministicHash(`${ch.id}-${item.id}-1`) % 100;
      let p1: AssessmentLevel =
        h1 >= 88
          ? 'not_evaluated'
          : h1 >= 52
            ? 'acquired'
            : h1 >= 22
              ? 'in_progress'
              : 'not_acquired';

      const h2 = deterministicHash(`${ch.id}-${item.id}-2`) % 100;
      let p2: AssessmentLevel = p1;
      if (p1 === 'not_evaluated') p2 = h2 > 45 ? 'in_progress' : 'not_evaluated';
      else if (p1 === 'not_acquired') p2 = h2 < 50 ? 'in_progress' : h2 < 65 ? 'acquired' : 'not_acquired';
      else if (p1 === 'in_progress') p2 = h2 < 60 ? 'acquired' : 'in_progress';

      assessments.push({
        id: `as_${ch.id}_${item.id}_p1`,
        childId: ch.id,
        itemId: item.id,
        periodId: 'period_1',
        academicYear: ACADEMIC_YEAR,
        level: p1,
        updatedAt: '2027-01-18T10:00:00.000Z',
        updatedByAccountId: teacher?.accountId ?? 'acc_admin',
        updatedByName: teacher?.fullName ?? 'الإدارة',
      });
      assessments.push({
        id: `as_${ch.id}_${item.id}_p2`,
        childId: ch.id,
        itemId: item.id,
        periodId: 'period_2',
        academicYear: ACADEMIC_YEAR,
        level: p2,
        updatedAt: '2027-05-20T10:30:00.000Z',
        updatedByAccountId: teacher?.accountId ?? 'acc_admin',
        updatedByName: teacher?.fullName ?? 'الإدارة',
      });
    }
  }

  const observations: PeriodObservation[] = [
    {
      id: 'obs_ps1_p2',
      childId: 'ch_ps_1',
      periodId: 'period_2',
      academicYear: ACADEMIC_YEAR,
      strengths: 'تفاعل اجتماعي دافئ وتقدم واضح في التواصل والنطق والالتزام بقواعد القسم.',
      supportNeeded: 'الاستمرار في تدريبات التحكم في القلم والتصنيف البصري.',
      teacherNote: 'تطور مطمئن وملموس عبر فترات التقييم.',
      teacherNoteAuthor: 'أ. سلمى الإدريسي (تجريبي)',
      teacherNoteUpdatedAt: '2027-05-22T14:00:00.000Z',
      adminNote: 'مستعد بإذن الله للانتقال الإيجابي إلى المستوى الموالي.',
      adminNoteAuthor: 'إدارة مؤسسة السنابل (تجريبي)',
      adminNoteUpdatedAt: '2027-05-23T09:30:00.000Z',
      parentGuidance: 'تشجيع الطفل في المنزل على الحكي اليومي البسيط والمحافظة على روتين النوم الهادئ.',
      updatedByAccountId: 'acc_admin',
      updatedAt: '2027-05-23T09:30:00.000Z',
    },
  ];

  const parentComments: ParentComment[] = [
    {
      id: 'pc_demo_1',
      childId: 'ch_ps_1',
      periodId: 'period_2',
      authorAccountId: 'acc_p_ps1',
      authorName: 'ولي أمر آدم العمراني',
      text: 'شكراً لكم على المتابعة الدقيقة والتوجيهات المفيدة. سنواصل التدريب في المنزل بإذن الله.',
      createdAt: '2027-05-24T18:10:00.000Z',
    },
  ];

  return {
    schemaVersion: 4,
    academicYear: ACADEMIC_YEAR,
    academicYears: DEFAULT_ACADEMIC_YEARS.map((y) => ({ ...y })),
    isDemoDataset: true,
    exportedAt: now,
    settings: { ...DEFAULT_APP_SETTINGS },
    accounts,
    teachers,
    classrooms,
    periods: PERIODS.map((p) => ({ ...p })),
    children,
    enrollments,
    transfers: [],
    categories: EVALUATION_CATEGORIES.map((c) => ({ ...c })),
    quranIndicators: DEFAULT_QURAN_INDICATORS.map((q) => ({ ...q })),
    evaluationItems,
    assessments,
    observations,
    parentComments,
    auditLogs: [
      {
        id: 'log_init',
        actorAccountId: 'acc_admin',
        actorName: 'النظام',
        actorRole: 'admin',
        action: 'SEED_DEMO',
        targetType: 'dataset',
        targetId: ACADEMIC_YEAR,
        summary: 'تهيئة بطاقة التقييم بالمجالات الستة والقيم مع إبقاء الإنجليزية والقرآن الكريم مفتوحَين للإدخال.',
        createdAt: now,
      },
    ],
  };
}
