import {
  ACADEMIC_YEAR,
  APP_ROLE_META,
  DEFAULT_APP_SETTINGS,
} from '../../domain/constants/catalog';
import type {
  AppSettings,
  Assessment,
  AuditLogEntry,
  AuthAccount,
  AuthSession,
  Child,
  Classroom,
  ClassroomTransfer,
  EvaluationCategory,
  EvaluationItem,
  IssuedCredentials,
  ParentComment,
  Period,
  PeriodObservation,
  QuranIndicator,
  SanabelDataset,
  Teacher,
} from '../../domain/models/types';
import { getAssessmentKey } from '../../domain/calculations/progress';
import type {
  AddParentCommentInput,
  ChildInput,
  ClassroomInput,
  EvaluationCategoryInput,
  EvaluationItemInput,
  ISanabelRepository,
  PeriodInput,
  TeacherInput,
  TransferChildInput,
  UpsertAdminObservationInput,
  UpsertAssessmentInput,
  UpsertTeacherObservationInput,
} from '../repositories/interfaces';
import {
  generateTemporaryPassword,
  generateUsername,
  hashMockPassword,
} from './credentials';
import { buildInvitationDraft, createDemoDataset } from './seedData';

const STORAGE_KEY = 'sanabel_v4_dataset';
const SESSION_KEY = 'sanabel_v4_session';
const PUBLIC_SETTINGS_KEY = 'sanabel_v4_public_settings';
const FONT_MIGRATION_KEY = 'sanabel_v4_font_noto_v1';

function ensureNotoFontMigration(): void {
  try {
    if (window.localStorage.getItem(FONT_MIGRATION_KEY) === '1') return;
    const pubRaw = window.localStorage.getItem(PUBLIC_SETTINGS_KEY);
    if (pubRaw) {
      const pub = JSON.parse(pubRaw) as AppSettings;
      pub.arabicFont = 'Noto Sans Arabic';
      window.localStorage.setItem(PUBLIC_SETTINGS_KEY, JSON.stringify(pub));
    }
    const dsRaw = window.localStorage.getItem(STORAGE_KEY);
    if (dsRaw) {
      const ds = JSON.parse(dsRaw) as SanabelDataset;
      if (ds?.settings) {
        ds.settings.arabicFont = 'Noto Sans Arabic';
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ds));
      }
    }
    window.localStorage.setItem(FONT_MIGRATION_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

function generateActivationCode(): string {
  return `SNB-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function safeReadDataset(): SanabelDataset | null {
  ensureNotoFontMigration();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SanabelDataset;
    if (
      !parsed ||
      parsed.schemaVersion !== 4 ||
      !Array.isArray(parsed.accounts) ||
      !Array.isArray(parsed.classrooms) ||
      !Array.isArray(parsed.children)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function safeWriteDataset(dataset: SanabelDataset): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset));
    window.localStorage.setItem(
      PUBLIC_SETTINGS_KEY,
      JSON.stringify(dataset.settings)
    );
  } catch {
    // ignore quota errors
  }
}

export function readPublicSettings(): AppSettings {
  ensureNotoFontMigration();
  try {
    const raw = window.localStorage.getItem(PUBLIC_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_APP_SETTINGS, ...(JSON.parse(raw) as AppSettings) };
  } catch {
    // ignore
  }
  return { ...DEFAULT_APP_SETTINGS };
}

function toSession(account: AuthAccount): AuthSession {
  return {
    accountId: account.id,
    username: account.username,
    fullName: account.fullName,
    email: account.email,
    role: account.role,
    teacherId: account.teacherId,
    linkedChildIds: account.linkedChildIds,
    mustChangePassword: account.mustChangePassword,
  };
}

function sanitizeAccount(account: AuthAccount): AuthAccount {
  const { passwordHash: _omitted, ...safe } = account;
  return safe;
}

export class MockSanabelRepository implements ISanabelRepository {
  readonly mode = 'mock' as const;
  readonly supportsDemoReset = true;
  readonly emailDeliveryAvailable = false;

  private readAll(): SanabelDataset {
    const existing = safeReadDataset();
    if (existing) return existing;
    const seeded = createDemoDataset();
    safeWriteDataset(seeded);
    return seeded;
  }

  private commit(dataset: SanabelDataset): void {
    safeWriteDataset({ ...dataset, exportedAt: new Date().toISOString() });
  }

  private logAction(
    data: SanabelDataset,
    actor: AuthAccount,
    action: string,
    targetType: string,
    targetId: string,
    summary: string
  ) {
    const entry: AuditLogEntry = {
      id: genId('log'),
      actorAccountId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action,
      targetType,
      targetId,
      summary,
      createdAt: new Date().toISOString(),
    };
    data.auditLogs = [entry, ...(data.auditLogs ?? [])].slice(0, 150);
  }

  private getSessionAccount(): AuthAccount | null {
    try {
      const accountId = window.localStorage.getItem(SESSION_KEY);
      if (!accountId) return null;
      const data = this.readAll();
      const acc = data.accounts.find((a) => a.id === accountId);
      if (!acc || !acc.isActive || !acc.isVerified) return null;
      return acc;
    } catch {
      return null;
    }
  }

  private requireRole(...roles: AuthAccount['role'][]): AuthAccount {
    const acc = this.getSessionAccount();
    if (!acc) throw new Error('يجب تسجيل الدخول أولاً.');
    if (!roles.includes(acc.role)) {
      throw new Error('ليست لديك صلاحية لتنفيذ هذه العملية.');
    }
    return acc;
  }

  private getTeacherClassroomIds(
    data: SanabelDataset,
    teacherId?: string
  ): Set<string> {
    if (!teacherId) return new Set();
    return new Set(
      data.classrooms
        .filter((c) => c.teacherId === teacherId)
        .map((c) => c.id)
    );
  }

  private ensureCanAccessChild(
    data: SanabelDataset,
    acc: AuthAccount,
    childId: string,
    mode: 'read' | 'write'
  ): void {
    if (acc.role === 'admin') return;
    if (acc.role === 'teacher') {
      const allowed = this.getTeacherClassroomIds(data, acc.teacherId);
      const child = data.children.find((c) => c.id === childId);
      if (!child || !allowed.has(child.classroomId)) {
        throw new Error('لا يمكنك الوصول إلى طفل خارج القسم المسند إليك.');
      }
      return;
    }
    if (acc.role === 'parent') {
      if (mode === 'write') {
        throw new Error('حساب ولي الأمر للعرض وإضافة التعليق فقط.');
      }
      if (!(acc.linkedChildIds ?? []).includes(childId)) {
        throw new Error('لا يمكنك الاطلاع على بيانات طفل آخر.');
      }
    }
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const acc = this.getSessionAccount();
    return acc ? toSession(acc) : null;
  }

  async login(identifier: string, password: string): Promise<AuthSession> {
    const data = this.readAll();
    const normalized = identifier.trim().toLowerCase();
    const account = data.accounts.find(
      (a) =>
        a.username.toLowerCase() === normalized ||
        (a.email && a.email.toLowerCase() === normalized)
    );
    if (!account) throw new Error('اسم المستخدم أو البريد الإلكتروني غير مسجّل.');
    if (!account.isActive) throw new Error('هذا الحساب موقوف حالياً.');
    if (!account.isVerified) throw new Error('الحساب لم يُفعَّل بعد.');
    if (account.passwordHash !== hashMockPassword(password)) {
      throw new Error('كلمة المرور أو كود الدخول غير صحيح.');
    }
    window.localStorage.setItem(SESSION_KEY, account.id);
    return toSession(account);
  }

  async logout(): Promise<void> {
    window.localStorage.removeItem(SESSION_KEY);
  }

  async changeOwnPassword(currentPassword: string, newPassword: string): Promise<void> {
    const data = this.readAll();
    const acc = this.requireRole('admin', 'teacher', 'parent');
    const target = data.accounts.find((a) => a.id === acc.id);
    if (!target) throw new Error('الحساب غير موجود.');
    if (target.passwordHash !== hashMockPassword(currentPassword)) {
      throw new Error('كلمة المرور الحالية غير صحيحة.');
    }
    target.passwordHash = hashMockPassword(newPassword);
    target.mustChangePassword = false;
    target.updatedAt = new Date().toISOString();
    this.commit(data);
  }

  async loadDataset(): Promise<SanabelDataset> {
    const acc = this.requireRole('admin', 'teacher', 'parent');
    const data = this.readAll();

    if (acc.role === 'admin') {
      return {
        ...structuredClone(data),
        accounts: data.accounts.map(sanitizeAccount),
      };
    }

    if (acc.role === 'teacher') {
      const classroomIds = this.getTeacherClassroomIds(data, acc.teacherId);
      const classrooms = data.classrooms.filter((c) => classroomIds.has(c.id));
      const children = data.children.filter((c) => classroomIds.has(c.classroomId));
      const childIds = new Set(children.map((c) => c.id));
      const teachers = data.teachers.filter((t) => t.id === acc.teacherId);
      return {
        ...structuredClone(data),
        accounts: [sanitizeAccount(acc)],
        teachers: structuredClone(teachers),
        classrooms: structuredClone(classrooms),
        children: structuredClone(children),
        enrollments: structuredClone(data.enrollments.filter((e) => childIds.has(e.childId))),
        transfers: [],
        assessments: structuredClone(data.assessments.filter((a) => childIds.has(a.childId))),
        observations: structuredClone(data.observations.filter((o) => childIds.has(o.childId))),
        parentComments: structuredClone(data.parentComments.filter((c) => childIds.has(c.childId))),
        auditLogs: [],
      };
    }

    const childIds = new Set(acc.linkedChildIds ?? []);
    const children = data.children.filter((c) => childIds.has(c.id));
    const classroomIds = new Set(children.map((c) => c.classroomId));
    const classrooms = data.classrooms.filter((c) => classroomIds.has(c.id));
    const teacherIds = new Set(
      classrooms.map((c) => c.teacherId).filter((id): id is string => Boolean(id))
    );
    return {
      ...structuredClone(data),
      accounts: [sanitizeAccount(acc)],
      teachers: structuredClone(data.teachers.filter((t) => teacherIds.has(t.id))),
      classrooms: structuredClone(classrooms),
      children: structuredClone(children),
      enrollments: structuredClone(data.enrollments.filter((e) => childIds.has(e.childId))),
      transfers: [],
      assessments: structuredClone(data.assessments.filter((a) => childIds.has(a.childId))),
      observations: structuredClone(data.observations.filter((o) => childIds.has(o.childId))),
      parentComments: structuredClone(data.parentComments.filter((c) => childIds.has(c.childId))),
      auditLogs: [],
    };
  }

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    const admin = this.requireRole('admin');
    const data = this.readAll();
    data.settings = { ...settings, updatedAt: new Date().toISOString() };
    this.logAction(data, admin, 'UPDATE_SETTINGS', 'settings', 'global', 'تحديث إعدادات المظهر والهوية');
    this.commit(data);
    return structuredClone(data.settings);
  }

  async resetSettings(): Promise<AppSettings> {
    const admin = this.requireRole('admin');
    const data = this.readAll();
    data.settings = { ...DEFAULT_APP_SETTINGS, updatedAt: new Date().toISOString() };
    this.logAction(data, admin, 'RESET_SETTINGS', 'settings', 'global', 'استعادة التصميم الافتراضي');
    this.commit(data);
    return structuredClone(data.settings);
  }

  async createPeriod(input: PeriodInput): Promise<Period> {
    const admin = this.requireRole('admin');
    const data = this.readAll();
    const period: Period = {
      id: genId('per'),
      nameAr: input.nameAr.trim(),
      nameFr: input.nameFr.trim() || input.nameAr.trim(),
      academicYear: data.academicYear || ACADEMIC_YEAR,
      startDate: input.startDate,
      endDate: input.endDate,
      durationNote: input.durationNote.trim(),
      isActive: true,
      order: data.periods.length + 1,
    };
    data.periods.push(period);
    this.logAction(data, admin, 'CREATE_PERIOD', 'period', period.id, `إضافة فترة تقييم: ${period.nameAr}`);
    this.commit(data);
    return structuredClone(period);
  }

  async updatePeriod(id: string, input: PeriodInput): Promise<Period> {
    this.requireRole('admin');
    const data = this.readAll();
    const p = data.periods.find((x) => x.id === id);
    if (!p) throw new Error('فترة التقييم غير موجودة.');
    p.nameAr = input.nameAr.trim();
    p.nameFr = input.nameFr.trim() || p.nameFr;
    p.startDate = input.startDate;
    p.endDate = input.endDate;
    p.durationNote = input.durationNote.trim();
    this.commit(data);
    return structuredClone(p);
  }

  async createTeacher(input: TeacherInput): Promise<{ teacher: Teacher; credentials: IssuedCredentials }> {
    const admin = this.requireRole('admin');
    const data = this.readAll();
    const now = new Date().toISOString();
    const usernames = new Set(data.accounts.map((a) => a.username.toLowerCase()));
    const seq = String(data.teachers.length + 1).padStart(2, '0');
    const employeeCode = `TCH-${seq}`;
    const username = generateUsername('m', `t${seq}`, usernames);
    const temporaryPassword = generateTemporaryPassword(9);
    const activationCode = generateActivationCode();
    const cleanEmail = input.email?.trim() || undefined;
    const teacherId = genId('tch');
    const accountId = genId('acc');

    const account: AuthAccount = {
      id: accountId,
      username,
      fullName: input.fullName.trim(),
      email: cleanEmail,
      phone: input.phone?.trim() || undefined,
      role: 'teacher',
      teacherId,
      isActive: true,
      isVerified: true,
      mustChangePassword: true,
      activationCodeHint: activationCode,
      invitationStatus: cleanEmail ? 'pending_email_setup' : 'not_sent',
      passwordHash: hashMockPassword(temporaryPassword),
      createdAt: now,
      updatedAt: now,
    };
    const teacher: Teacher = {
      id: teacherId,
      accountId,
      employeeCode,
      fullName: input.fullName.trim(),
      email: cleanEmail,
      phone: input.phone?.trim() || undefined,
      notes: input.notes.trim(),
      isActive: true,
      createdAt: now,
    };
    data.accounts.push(account);
    data.teachers.push(teacher);
    this.logAction(data, admin, 'CREATE_TEACHER', 'teacher', teacherId, `إضافة المربية ${teacher.fullName}`);
    this.commit(data);

    const draft = buildInvitationDraft({
      fullName: teacher.fullName,
      username,
      roleLabel: APP_ROLE_META.teacher.labelAr,
      contextLabel: `حساب مربية — ${employeeCode}`,
    });

    return {
      teacher: structuredClone(teacher),
      credentials: {
        accountId,
        fullName: teacher.fullName,
        role: 'teacher',
        username,
        email: cleanEmail,
        temporaryPassword,
        activationCode,
        invitationStatus: account.invitationStatus,
        invitationSubject: draft.subject,
        invitationBody: draft.body,
        contextLabel: `حساب مربية — ${employeeCode}`,
        issuedAt: now,
      },
    };
  }

  async updateTeacher(id: string, input: TeacherInput): Promise<Teacher> {
    this.requireRole('admin');
    const data = this.readAll();
    const teacher = data.teachers.find((t) => t.id === id);
    if (!teacher) throw new Error('المربية غير موجودة.');
    teacher.fullName = input.fullName.trim();
    teacher.email = input.email?.trim() || undefined;
    teacher.phone = input.phone?.trim() || undefined;
    teacher.notes = input.notes.trim();
    const acc = data.accounts.find((a) => a.id === teacher.accountId);
    if (acc) {
      acc.fullName = teacher.fullName;
      acc.email = teacher.email;
      acc.phone = teacher.phone;
      acc.updatedAt = new Date().toISOString();
    }
    this.commit(data);
    return structuredClone(teacher);
  }

  async toggleTeacherActive(id: string, isActive: boolean): Promise<Teacher> {
    this.requireRole('admin');
    const data = this.readAll();
    const teacher = data.teachers.find((t) => t.id === id);
    if (!teacher) throw new Error('المربية غير موجودة.');
    teacher.isActive = isActive;
    const acc = data.accounts.find((a) => a.id === teacher.accountId);
    if (acc) {
      acc.isActive = isActive;
      acc.invitationStatus = isActive ? 'verified' : 'disabled';
    }
    this.commit(data);
    return structuredClone(teacher);
  }

  async createClassroom(input: ClassroomInput): Promise<Classroom> {
    const admin = this.requireRole('admin');
    const data = this.readAll();
    const count = data.classrooms.filter((c) => c.level === input.level).length;
    const cls: Classroom = {
      id: genId('cls'),
      code: `${input.level}-${count + 1}`,
      nameAr: input.nameAr.trim(),
      level: input.level,
      academicYear: data.academicYear || ACADEMIC_YEAR,
      teacherId: input.teacherId,
      createdAt: new Date().toISOString(),
    };
    data.classrooms.push(cls);
    this.logAction(data, admin, 'CREATE_CLASSROOM', 'classroom', cls.id, `إنشاء قسم ${cls.nameAr}`);
    this.commit(data);
    return structuredClone(cls);
  }

  async updateClassroom(id: string, input: ClassroomInput): Promise<Classroom> {
    this.requireRole('admin');
    const data = this.readAll();
    const cls = data.classrooms.find((c) => c.id === id);
    if (!cls) throw new Error('القسم غير موجود.');
    cls.nameAr = input.nameAr.trim();
    cls.level = input.level;
    cls.teacherId = input.teacherId;
    this.commit(data);
    return structuredClone(cls);
  }

  async assignTeacherToClassroom(classroomId: string, teacherId: string | null): Promise<Classroom> {
    this.requireRole('admin');
    const data = this.readAll();
    const cls = data.classrooms.find((c) => c.id === classroomId);
    if (!cls) throw new Error('القسم غير موجود.');
    cls.teacherId = teacherId;
    this.commit(data);
    return structuredClone(cls);
  }

  async createChild(input: ChildInput): Promise<{ child: Child; credentials: IssuedCredentials }> {
    const admin = this.requireRole('admin');
    const data = this.readAll();
    const classroom = data.classrooms.find((c) => c.id === input.classroomId);
    if (!classroom) throw new Error('يرجى اختيار قسم صالح.');

    const now = new Date().toISOString();
    const seq = String(
      data.children.filter(
        (c) => data.classrooms.find((cl) => cl.id === c.classroomId)?.level === classroom.level
      ).length + 1
    ).padStart(2, '0');
    const code = `SNB-${classroom.level}-${seq}`;
    const childId = genId('ch');
    const usernames = new Set(data.accounts.map((a) => a.username.toLowerCase()));
    const username = generateUsername('p', `${classroom.level.toLowerCase()}${seq}`, usernames);
    const temporaryPassword = generateTemporaryPassword(9);
    const activationCode = generateActivationCode();
    const parentAccountId = genId('acc');
    const guardianName = input.guardianName.trim() || `ولي أمر ${input.fullName.trim()}`;
    const cleanEmail = input.guardianEmail?.trim() || undefined;

    const parentAccount: AuthAccount = {
      id: parentAccountId,
      username,
      fullName: guardianName,
      email: cleanEmail,
      phone: input.guardianPhone?.trim() || undefined,
      role: 'parent',
      linkedChildIds: [childId],
      isActive: true,
      isVerified: true,
      mustChangePassword: true,
      activationCodeHint: activationCode,
      invitationStatus: cleanEmail ? 'pending_email_setup' : 'not_sent',
      passwordHash: hashMockPassword(temporaryPassword),
      createdAt: now,
      updatedAt: now,
    };

    const child: Child = {
      id: childId,
      code,
      fullName: input.fullName.trim(),
      photoUrl: input.photoUrl || undefined,
      birthDate: input.birthDate,
      gender: input.gender,
      classroomId: classroom.id,
      academicYear: data.academicYear || ACADEMIC_YEAR,
      parentAccountId,
      guardianName,
      guardianEmail: cleanEmail,
      guardianPhone: input.guardianPhone?.trim() || undefined,
      enrollmentDate: now.slice(0, 10),
      generalNotes: input.generalNotes.trim(),
      isActive: true,
      isDemoData: true,
    };

    data.accounts.push(parentAccount);
    data.children.push(child);
    data.enrollments.push({
      id: genId('enr'),
      childId,
      classroomId: classroom.id,
      level: classroom.level,
      academicYear: child.academicYear,
      startDate: child.enrollmentDate,
      isCurrent: true,
    });
    this.logAction(data, admin, 'CREATE_CHILD', 'child', childId, `تسجيل الطفل ${child.fullName}`);
    this.commit(data);

    const draft = buildInvitationDraft({
      fullName: guardianName,
      username,
      roleLabel: APP_ROLE_META.parent.labelAr,
      contextLabel: `ولي أمر الطفل: ${child.fullName} — ${classroom.nameAr}`,
    });

    return {
      child: structuredClone(child),
      credentials: {
        accountId: parentAccountId,
        fullName: guardianName,
        role: 'parent',
        username,
        email: cleanEmail,
        temporaryPassword,
        activationCode,
        invitationStatus: parentAccount.invitationStatus,
        invitationSubject: draft.subject,
        invitationBody: draft.body,
        contextLabel: `ولي أمر — ${child.fullName} (${classroom.nameAr})`,
        issuedAt: now,
      },
    };
  }

  async updateChild(id: string, input: ChildInput): Promise<Child> {
    this.requireRole('admin');
    const data = this.readAll();
    const child = data.children.find((c) => c.id === id);
    if (!child) throw new Error('الطفل غير موجود.');
    child.fullName = input.fullName.trim();
    child.photoUrl = input.photoUrl || undefined;
    child.birthDate = input.birthDate;
    child.gender = input.gender;
    child.classroomId = input.classroomId;
    child.guardianName = input.guardianName.trim() || child.guardianName;
    child.guardianEmail = input.guardianEmail?.trim() || undefined;
    child.guardianPhone = input.guardianPhone?.trim() || undefined;
    child.generalNotes = input.generalNotes.trim();
    this.commit(data);
    return structuredClone(child);
  }

  async transferChild(input: TransferChildInput): Promise<ClassroomTransfer> {
    const admin = this.requireRole('admin');
    const data = this.readAll();
    const child = data.children.find((c) => c.id === input.childId);
    if (!child) throw new Error('الطفل غير موجود.');
    const targetCls = data.classrooms.find((c) => c.id === input.toClassroomId);
    if (!targetCls) throw new Error('القسم الجديد غير موجود.');

    const now = new Date().toISOString();
    const transfer: ClassroomTransfer = {
      id: genId('tr'),
      childId: child.id,
      fromClassroomId: child.classroomId,
      toClassroomId: input.toClassroomId,
      transferredByAccountId: admin.id,
      reason: input.reason.trim(),
      transferredAt: now,
    };
    child.classroomId = input.toClassroomId;
    data.transfers.unshift(transfer);
    this.commit(data);
    return structuredClone(transfer);
  }

  async deleteChild(id: string): Promise<void> {
    this.requireRole('admin');
    const data = this.readAll();
    const child = data.children.find((c) => c.id === id);
    data.children = data.children.filter((c) => c.id !== id);
    data.assessments = data.assessments.filter((a) => a.childId !== id);
    data.observations = data.observations.filter((o) => o.childId !== id);
    data.parentComments = data.parentComments.filter((c) => c.childId !== id);
    if (child?.parentAccountId) {
      data.accounts = data.accounts.filter((a) => a.id !== child.parentAccountId);
    }
    this.commit(data);
  }

  async resetAccountPassword(accountId: string): Promise<IssuedCredentials> {
    this.requireRole('admin');
    const data = this.readAll();
    const account = data.accounts.find((a) => a.id === accountId);
    if (!account) throw new Error('الحساب غير موجود.');
    const temporaryPassword = generateTemporaryPassword(9);
    const activationCode = generateActivationCode();
    const now = new Date().toISOString();
    account.passwordHash = hashMockPassword(temporaryPassword);
    account.activationCodeHint = activationCode;
    account.mustChangePassword = true;
    account.updatedAt = now;
    this.commit(data);
    const draft = buildInvitationDraft({
      fullName: account.fullName,
      username: account.username,
      roleLabel: APP_ROLE_META[account.role].labelAr,
      contextLabel: 'إعادة إصدار كود التفعيل',
    });
    return {
      accountId: account.id,
      fullName: account.fullName,
      role: account.role,
      username: account.username,
      email: account.email,
      temporaryPassword,
      activationCode,
      invitationStatus: account.invitationStatus,
      invitationSubject: draft.subject,
      invitationBody: draft.body,
      contextLabel: 'كود تفعيل جديد (لا يُعرض مرة أخرى بعد الإغلاق)',
      issuedAt: now,
    };
  }

  async issueActivationCodeBatch(role: 'parent' | 'teacher'): Promise<IssuedCredentials[]> {
    this.requireRole('admin');
    const data = this.readAll();
    const now = new Date().toISOString();
    const results: IssuedCredentials[] = [];

    for (const acc of data.accounts) {
      if (acc.role !== role) continue;
      const activationCode = generateActivationCode();
      acc.activationCodeHint = activationCode;
      acc.updatedAt = now;

      let contextLabel = APP_ROLE_META[role].labelAr;
      if (role === 'parent') {
        const linked = (acc.linkedChildIds ?? [])
          .map((id) => {
            const ch = data.children.find((c) => c.id === id);
            const cls = ch ? data.classrooms.find((c) => c.id === ch.classroomId) : null;
            return ch ? `${ch.fullName} — ${cls?.nameAr ?? ''} (${cls?.level ?? ''})` : '';
          })
          .filter(Boolean)
          .join(' | ');
        contextLabel = linked || contextLabel;
      } else if (role === 'teacher') {
        const clsNames = data.classrooms
          .filter((c) => c.teacherId === acc.teacherId)
          .map((c) => `${c.nameAr} (${c.level})`)
          .join('، ');
        contextLabel = clsNames || 'غير مسندة لقسم بعد';
      }

      results.push({
        accountId: acc.id,
        fullName: acc.fullName,
        role: acc.role,
        username: acc.username,
        email: acc.email,
        activationCode,
        invitationStatus: acc.invitationStatus,
        contextLabel,
        issuedAt: now,
      });
    }

    this.commit(data);
    return results;
  }

  async resendInvitation(accountId: string): Promise<IssuedCredentials> {
    this.requireRole('admin');
    const data = this.readAll();
    const account = data.accounts.find((a) => a.id === accountId);
    if (!account) throw new Error('الحساب غير موجود.');
    const draft = buildInvitationDraft({
      fullName: account.fullName,
      username: account.username,
      roleLabel: APP_ROLE_META[account.role].labelAr,
      contextLabel: `تفعيل حساب ${APP_ROLE_META[account.role].labelAr}`,
    });
    return {
      accountId: account.id,
      fullName: account.fullName,
      role: account.role,
      username: account.username,
      email: account.email,
      invitationStatus: account.email ? 'pending_email_setup' : 'not_sent',
      invitationSubject: draft.subject,
      invitationBody: draft.body,
      contextLabel: 'مسودة دعوة (دون إرسال تلقائي لعدم ربط البريد)',
      issuedAt: new Date().toISOString(),
    };
  }

  async toggleAccountActive(accountId: string, isActive: boolean): Promise<void> {
    const admin = this.requireRole('admin');
    if (accountId === admin.id) throw new Error('لا يمكن إيقاف حساب الإدارة الحالي.');
    const data = this.readAll();
    const acc = data.accounts.find((a) => a.id === accountId);
    if (!acc) throw new Error('الحساب غير موجود.');
    acc.isActive = isActive;
    acc.invitationStatus = isActive ? 'verified' : 'disabled';
    this.commit(data);
  }

  async createCategory(input: EvaluationCategoryInput): Promise<EvaluationCategory> {
    this.requireRole('admin');
    const data = this.readAll();
    const code = `cat_${Date.now().toString(36)}`;
    const cat: EvaluationCategory = {
      code,
      kind: input.kind,
      nameAr: input.nameAr.trim(),
      nameFr: input.nameFr.trim(),
      description: input.description.trim(),
      order: data.categories.length + 1,
      isActive: true,
    };
    data.categories.push(cat);
    this.commit(data);
    return structuredClone(cat);
  }

  async createEvaluationItem(input: EvaluationItemInput): Promise<EvaluationItem> {
    this.requireRole('admin');
    const data = this.readAll();
    const peers = data.evaluationItems.filter((i) => i.categoryCode === input.categoryCode);
    const item: EvaluationItem = {
      id: genId('itm'),
      categoryCode: input.categoryCode,
      kind: input.kind,
      titleAr: input.titleAr.trim(),
      titleFr: input.titleFr?.trim() || undefined,
      description: input.description.trim(),
      quranReference: input.quranReference?.trim() || undefined,
      levels: [...input.levels],
      order: peers.length + 1,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    data.evaluationItems.push(item);
    this.commit(data);
    return structuredClone(item);
  }

  async updateEvaluationItem(id: string, input: EvaluationItemInput): Promise<EvaluationItem> {
    this.requireRole('admin');
    const data = this.readAll();
    const item = data.evaluationItems.find((i) => i.id === id);
    if (!item) throw new Error('العنصر غير موجود.');
    Object.assign(item, {
      categoryCode: input.categoryCode,
      kind: input.kind,
      titleAr: input.titleAr.trim(),
      titleFr: input.titleFr?.trim() || undefined,
      description: input.description.trim(),
      quranReference: input.quranReference?.trim() || undefined,
      levels: [...input.levels],
    });
    this.commit(data);
    return structuredClone(item);
  }

  async toggleEvaluationItemActive(id: string, isActive: boolean): Promise<void> {
    this.requireRole('admin');
    const data = this.readAll();
    const item = data.evaluationItems.find((i) => i.id === id);
    if (!item) throw new Error('العنصر غير موجود.');
    item.isActive = isActive;
    this.commit(data);
  }

  async reorderEvaluationItem(id: string, direction: 'up' | 'down'): Promise<void> {
    this.requireRole('admin');
    const data = this.readAll();
    const target = data.evaluationItems.find((i) => i.id === id);
    if (!target) return;
    const peers = data.evaluationItems
      .filter((i) => i.categoryCode === target.categoryCode)
      .sort((a, b) => a.order - b.order);
    const idx = peers.findIndex((i) => i.id === id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= peers.length) return;
    const tmp = peers[idx].order;
    peers[idx].order = peers[swapIdx].order;
    peers[swapIdx].order = tmp;
    this.commit(data);
  }

  async deleteEvaluationItem(id: string): Promise<void> {
    this.requireRole('admin');
    const data = this.readAll();
    data.evaluationItems = data.evaluationItems.filter((i) => i.id !== id);
    data.assessments = data.assessments.filter((a) => a.itemId !== id);
    this.commit(data);
  }

  async upsertQuranIndicator(
    indicator: Omit<QuranIndicator, 'id'> & { id?: string }
  ): Promise<QuranIndicator> {
    this.requireRole('admin');
    const data = this.readAll();
    if (indicator.id) {
      const existing = data.quranIndicators.find((q) => q.id === indicator.id);
      if (existing) {
        existing.titleAr = indicator.titleAr.trim();
        existing.description = indicator.description.trim();
        existing.isActive = indicator.isActive;
        this.commit(data);
        return structuredClone(existing);
      }
    }
    const created: QuranIndicator = {
      id: genId('qi'),
      titleAr: indicator.titleAr.trim(),
      description: indicator.description.trim(),
      order: data.quranIndicators.length + 1,
      isActive: indicator.isActive,
    };
    data.quranIndicators.push(created);
    this.commit(data);
    return structuredClone(created);
  }

  async deleteQuranIndicator(id: string): Promise<void> {
    this.requireRole('admin');
    const data = this.readAll();
    data.quranIndicators = data.quranIndicators.filter((q) => q.id !== id);
    this.commit(data);
  }

  async upsertAssessment(input: UpsertAssessmentInput): Promise<Assessment> {
    const acc = this.requireRole('admin', 'teacher');
    const data = this.readAll();
    this.ensureCanAccessChild(data, acc, input.childId, 'write');
    const now = new Date().toISOString();
    const key = getAssessmentKey(input.childId, input.itemId, input.periodId);
    const existing = data.assessments.find(
      (a) => getAssessmentKey(a.childId, a.itemId, a.periodId) === key
    );
    let saved: Assessment;
    if (existing) {
      existing.level = input.level;
      if (input.indicatorLevels) {
        existing.indicatorLevels = {
          ...(existing.indicatorLevels ?? {}),
          ...input.indicatorLevels,
        };
      }
      if (input.note !== undefined) existing.note = input.note;
      existing.updatedAt = now;
      existing.updatedByAccountId = acc.id;
      existing.updatedByName = acc.fullName;
      saved = existing;
    } else {
      saved = {
        id: genId('as'),
        childId: input.childId,
        itemId: input.itemId,
        periodId: input.periodId,
        academicYear: data.academicYear || ACADEMIC_YEAR,
        level: input.level,
        indicatorLevels: input.indicatorLevels,
        note: input.note,
        updatedAt: now,
        updatedByAccountId: acc.id,
        updatedByName: acc.fullName,
      };
      data.assessments.push(saved);
    }
    this.commit(data);
    return structuredClone(saved);
  }

  async upsertTeacherObservation(
    input: UpsertTeacherObservationInput
  ): Promise<PeriodObservation> {
    const acc = this.requireRole('admin', 'teacher');
    const data = this.readAll();
    this.ensureCanAccessChild(data, acc, input.childId, 'write');
    const now = new Date().toISOString();
    let obs = data.observations.find(
      (o) => o.childId === input.childId && o.periodId === input.periodId
    );
    if (obs) {
      obs.strengths = input.strengths.trim();
      obs.supportNeeded = input.supportNeeded.trim();
      obs.teacherNote = input.teacherNote.trim();
      obs.teacherNoteAuthor = acc.fullName;
      obs.teacherNoteUpdatedAt = now;
      if (input.parentGuidance !== undefined) obs.parentGuidance = input.parentGuidance.trim();
      obs.updatedAt = now;
    } else {
      obs = {
        id: genId('obs'),
        childId: input.childId,
        periodId: input.periodId,
        academicYear: data.academicYear || ACADEMIC_YEAR,
        strengths: input.strengths.trim(),
        supportNeeded: input.supportNeeded.trim(),
        teacherNote: input.teacherNote.trim(),
        teacherNoteAuthor: acc.fullName,
        teacherNoteUpdatedAt: now,
        adminNote: '',
        parentGuidance: input.parentGuidance?.trim() ?? '',
        updatedByAccountId: acc.id,
        updatedAt: now,
      };
      data.observations.push(obs);
    }
    this.commit(data);
    return structuredClone(obs);
  }

  async upsertAdminObservation(
    input: UpsertAdminObservationInput
  ): Promise<PeriodObservation> {
    const admin = this.requireRole('admin');
    const data = this.readAll();
    const now = new Date().toISOString();
    let obs = data.observations.find(
      (o) => o.childId === input.childId && o.periodId === input.periodId
    );
    if (obs) {
      obs.adminNote = input.adminNote.trim();
      obs.adminNoteAuthor = admin.fullName;
      obs.adminNoteUpdatedAt = now;
      obs.parentGuidance = input.parentGuidance.trim();
      obs.updatedAt = now;
    } else {
      obs = {
        id: genId('obs'),
        childId: input.childId,
        periodId: input.periodId,
        academicYear: data.academicYear || ACADEMIC_YEAR,
        strengths: '',
        supportNeeded: '',
        teacherNote: '',
        adminNote: input.adminNote.trim(),
        adminNoteAuthor: admin.fullName,
        adminNoteUpdatedAt: now,
        parentGuidance: input.parentGuidance.trim(),
        updatedByAccountId: admin.id,
        updatedAt: now,
      };
      data.observations.push(obs);
    }
    this.commit(data);
    return structuredClone(obs);
  }

  async addParentComment(input: AddParentCommentInput): Promise<ParentComment> {
    const acc = this.requireRole('parent', 'admin');
    const data = this.readAll();
    if (acc.role === 'parent') {
      this.ensureCanAccessChild(data, acc, input.childId, 'read');
    }
    const text = input.text.trim();
    if (!text) throw new Error('يرجى كتابة نص التعليق.');
    const comment: ParentComment = {
      id: genId('pc'),
      childId: input.childId,
      periodId: input.periodId,
      authorAccountId: acc.id,
      authorName: acc.fullName,
      text,
      createdAt: new Date().toISOString(),
    };
    data.parentComments.push(comment);
    this.commit(data);
    return structuredClone(comment);
  }

  async exportDataset(): Promise<SanabelDataset> {
    this.requireRole('admin');
    const data = this.readAll();
    return {
      ...structuredClone(data),
      accounts: data.accounts.map(sanitizeAccount),
    };
  }

  async importDataset(
    dataset: SanabelDataset,
    options?: { allowOverwriteRealData?: boolean }
  ): Promise<SanabelDataset> {
    this.requireRole('admin');
    const current = this.readAll();
    if (!current.isDemoDataset && dataset.isDemoDataset && !options?.allowOverwriteRealData) {
      throw new Error('ممنوع استرجاع بيانات تجريبية فوق بيانات حقيقية.');
    }
    const existingHashes = new Map(current.accounts.map((a) => [a.id, a.passwordHash]));
    const next: SanabelDataset = {
      ...dataset,
      schemaVersion: 4,
      settings: { ...DEFAULT_APP_SETTINGS, ...(dataset.settings ?? {}) },
      accounts: dataset.accounts.map((a) => ({
        ...a,
        passwordHash: existingHashes.get(a.id) ?? hashMockPassword('Password123'),
      })),
      exportedAt: new Date().toISOString(),
    };
    this.commit(next);
    return this.loadDataset();
  }

  async resetToDemoSeed(): Promise<SanabelDataset> {
    this.requireRole('admin');
    const fresh = createDemoDataset();
    this.commit(fresh);
    return this.loadDataset();
  }
}
