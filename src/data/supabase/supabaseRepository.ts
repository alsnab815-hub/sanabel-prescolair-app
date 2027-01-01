import {
  ACADEMIC_YEAR,
  DEFAULT_APP_SETTINGS,
  DEFAULT_QURAN_INDICATORS,
} from '../../domain/constants/catalog';
import type {
  AppSettings,
  Assessment,
  AuthSession,
  Child,
  Classroom,
  ClassroomTransfer,
  EvaluationCategory,
  EvaluationItem,
  IssuedCredentials,
  ParentComment,
  Period,
  PeriodId,
  PeriodObservation,
  QuranIndicator,
  SanabelDataset,
  Teacher,
} from '../../domain/models/types';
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
import { getSupabaseClient } from './supabaseClient';

/**
 * مستودع البيانات الحقيقي المرتبط بـ Supabase Auth + PostgreSQL + RLS.
 * يعمل تلقائياً فور ضبط VITE_DATA_SOURCE=supabase وتوفير مفاتيح المشروع في .env
 * وتطبيق الترحيلين:
 *   - supabase/migrations/202612270001_sanabel_init.sql
 *   - supabase/migrations/202612270002_sanabel_v2_upgrades.sql
 */
export class SupabaseSanabelRepository implements ISanabelRepository {
  readonly mode = 'supabase' as const;
  readonly supportsDemoReset = false;
  readonly emailDeliveryAvailable = true;

  async getCurrentSession(): Promise<AuthSession | null> {
    const sb = getSupabaseClient();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) return null;

    const { data: profile, error } = await sb
      .from('profiles')
      .select('id, username, full_name, email, role, is_active')
      .eq('id', user.id)
      .single();

    if (error || !profile || !profile.is_active) return null;

    const { data: teacherRow } =
      profile.role === 'teacher'
        ? await sb
            .from('teachers')
            .select('id')
            .eq('profile_id', profile.id)
            .maybeSingle()
        : { data: null };

    const { data: links } =
      profile.role === 'parent'
        ? await sb
            .from('parent_child_links')
            .select('child_id')
            .eq('parent_profile_id', profile.id)
        : { data: null };

    return {
      accountId: profile.id,
      username: profile.username,
      fullName: profile.full_name,
      email: profile.email ?? undefined,
      role: profile.role,
      teacherId: teacherRow?.id,
      linkedChildIds: (links ?? []).map((l) => l.child_id),
      mustChangePassword: false,
    };
  }

  async login(identifier: string, password: string): Promise<AuthSession> {
    const sb = getSupabaseClient();
    const trimmed = identifier.trim();
    if (!trimmed.includes('@')) {
      throw new Error(
        'عند التفعيل مع Supabase Auth يرجى الدخول بالبريد الإلكتروني المفعّل عبر الدعوة (أو تفعيل دالة الدخول باسم المستخدم).'
      );
    }
    const { error } = await sb.auth.signInWithPassword({
      email: trimmed,
      password,
    });
    if (error) throw new Error('بيانات الدخول غير صحيحة أو الحساب غير مفعّل.');
    const session = await this.getCurrentSession();
    if (!session) {
      throw new Error('لم يتم العثور على ملف صلاحيات مفعّل لهذا الحساب.');
    }
    return session;
  }

  async logout(): Promise<void> {
    const sb = getSupabaseClient();
    await sb.auth.signOut();
  }

  async changeOwnPassword(
    _currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const sb = getSupabaseClient();
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw new Error('تعذّر تحديث كلمة المرور.');
  }

  async loadDataset(): Promise<SanabelDataset> {
    const sb = getSupabaseClient();
    const [
      settingsRes,
      yearsRes,
      periodsRes,
      profilesRes,
      teachersRes,
      classroomsRes,
      childrenRes,
      linksRes,
      enrollmentsRes,
      transfersRes,
      categoriesRes,
      quranIndRes,
      itemsRes,
      assessmentsRes,
      tObsRes,
      aObsRes,
      commentsRes,
      logsRes,
    ] = await Promise.all([
      sb.from('app_settings').select('settings').eq('id', 'global').maybeSingle(),
      sb.from('academic_years').select('*'),
      sb.from('periods').select('*'),
      sb.from('profiles').select('*'),
      sb.from('teachers').select('*'),
      sb.from('classrooms').select('*'),
      sb.from('children').select('*'),
      sb.from('parent_child_links').select('*'),
      sb.from('child_enrollments').select('*'),
      sb.from('classroom_transfers').select('*').order('transferred_at', { ascending: false }),
      sb.from('evaluation_categories').select('*').order('sort_order'),
      sb.from('quran_indicators').select('*').order('sort_order'),
      sb.from('evaluation_items').select('*').order('sort_order'),
      sb.from('assessments').select('*'),
      sb.from('teacher_observations').select('*'),
      sb.from('admin_observations').select('*'),
      sb.from('parent_comments').select('*').order('created_at', { ascending: true }),
      sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
    ]);

    const parentByChild = new Map<string, string>();
    const childrenByParent = new Map<string, string[]>();
    for (const l of linksRes.data ?? []) {
      parentByChild.set(l.child_id, l.parent_profile_id);
      const list = childrenByParent.get(l.parent_profile_id) ?? [];
      list.push(l.child_id);
      childrenByParent.set(l.parent_profile_id, list);
    }

    const tObsMap = new Map(
      (tObsRes.data ?? []).map((o) => [`${o.child_id}__${o.period_id}`, o])
    );
    const aObsMap = new Map(
      (aObsRes.data ?? []).map((o) => [`${o.child_id}__${o.period_id}`, o])
    );
    const obsKeys = new Set([...tObsMap.keys(), ...aObsMap.keys()]);
    const observations: PeriodObservation[] = Array.from(obsKeys).map((k) => {
      const t = tObsMap.get(k);
      const a = aObsMap.get(k);
      const [childId, periodId] = k.split('__') as [string, PeriodId];
      return {
        id: t?.id ?? a?.id ?? k,
        childId,
        periodId,
        academicYear: t?.academic_year ?? a?.academic_year ?? ACADEMIC_YEAR,
        strengths: t?.strengths ?? '',
        supportNeeded: t?.support_needed ?? '',
        teacherNote: t?.teacher_note ?? '',
        teacherNoteUpdatedAt: t?.updated_at,
        adminNote: a?.admin_note ?? '',
        adminNoteUpdatedAt: a?.updated_at,
        parentGuidance: a?.parent_guidance || t?.parent_guidance || '',
        updatedByAccountId: a?.updated_by ?? t?.updated_by ?? '',
        updatedAt: a?.updated_at ?? t?.updated_at ?? new Date().toISOString(),
      };
    });

    const years = (yearsRes.data ?? []).map((y) => ({
      id: y.id,
      label: y.label,
      startDate: y.start_date,
      endDate: y.end_date,
      isCurrent: y.is_current,
    }));

    const settings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...((settingsRes.data?.settings as Partial<AppSettings>) ?? {}),
    };

    const quranIndicators: QuranIndicator[] =
      (quranIndRes.data ?? []).length > 0
        ? (quranIndRes.data ?? []).map((q) => ({
            id: q.id,
            titleAr: q.title_ar,
            description: q.description ?? '',
            order: q.sort_order,
            isActive: q.is_active,
          }))
        : DEFAULT_QURAN_INDICATORS;

    return {
      schemaVersion: 4,
      academicYear: years.find((y) => y.isCurrent)?.id ?? ACADEMIC_YEAR,
      academicYears: years,
      isDemoDataset: false,
      exportedAt: new Date().toISOString(),
      settings,
      accounts: (profilesRes.data ?? []).map((p) => ({
        id: p.id,
        username: p.username,
        fullName: p.full_name,
        email: p.email ?? undefined,
        phone: p.phone ?? undefined,
        role: p.role,
        isActive: p.is_active,
        isVerified: p.is_verified,
        mustChangePassword: false,
        invitationStatus: p.invitation_status,
        lastInvitedAt: p.last_invited_at ?? undefined,
        linkedChildIds: childrenByParent.get(p.id),
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      })),
      teachers: (teachersRes.data ?? []).map((t) => ({
        id: t.id,
        accountId: t.profile_id,
        employeeCode: t.employee_code,
        fullName: t.full_name,
        email: t.email ?? undefined,
        phone: t.phone ?? undefined,
        notes: t.notes ?? '',
        isActive: t.is_active,
        createdAt: t.created_at,
      })),
      classrooms: (classroomsRes.data ?? []).map((c) => ({
        id: c.id,
        code: c.code,
        nameAr: c.name_ar,
        level: c.level,
        academicYear: c.academic_year,
        teacherId: c.teacher_id,
        createdAt: c.created_at,
      })),
      periods: (periodsRes.data ?? []).map((p) => ({
        id: p.id,
        nameAr: p.name_ar,
        nameFr: p.name_fr,
        academicYear: p.academic_year,
        startDate: p.start_date,
        endDate: p.end_date,
        durationNote: '',
        isActive: p.is_active,
      })),
      children: (childrenRes.data ?? []).map((c) => ({
        id: c.id,
        code: c.code,
        fullName: c.full_name,
        photoUrl: c.photo_path ?? undefined,
        birthDate: c.birth_date,
        gender: c.gender,
        classroomId: c.classroom_id,
        academicYear: c.academic_year,
        parentAccountId: parentByChild.get(c.id) ?? null,
        guardianName: c.guardian_name,
        guardianEmail: c.guardian_email ?? undefined,
        guardianPhone: c.guardian_phone ?? undefined,
        enrollmentDate: c.enrollment_date,
        generalNotes: c.general_notes ?? '',
        isActive: c.is_active,
        isDemoData: false,
      })),
      enrollments: (enrollmentsRes.data ?? []).map((e) => ({
        id: e.id,
        childId: e.child_id,
        classroomId: e.classroom_id,
        level: e.level,
        academicYear: e.academic_year,
        startDate: e.start_date,
        endDate: e.end_date ?? undefined,
        isCurrent: e.is_current,
      })),
      transfers: (transfersRes.data ?? []).map((t) => ({
        id: t.id,
        childId: t.child_id,
        fromClassroomId: t.from_classroom_id,
        toClassroomId: t.to_classroom_id,
        transferredByAccountId: t.transferred_by,
        reason: t.reason ?? '',
        transferredAt: t.transferred_at,
      })),
      categories: (categoriesRes.data ?? []).map((c) => ({
        code: c.code,
        kind: c.kind,
        nameAr: c.name_ar,
        nameFr: c.name_fr,
        description: c.description ?? '',
        order: c.sort_order,
        isActive: true,
        contentPendingFromAdmin: c.content_pending_from_admin,
      })),
      quranIndicators,
      evaluationItems: (itemsRes.data ?? []).map((i) => ({
        id: i.id,
        categoryCode: i.category_code,
        kind: i.kind,
        titleAr: i.title_ar,
        titleFr: i.title_fr ?? undefined,
        description: i.description ?? '',
        quranReference: i.quran_reference ?? undefined,
        levels: i.levels,
        order: i.sort_order,
        isActive: i.is_active,
        createdAt: i.created_at,
      })),
      assessments: (assessmentsRes.data ?? []).map((a) => ({
        id: a.id,
        childId: a.child_id,
        itemId: a.item_id,
        periodId: a.period_id,
        academicYear: a.academic_year,
        level: a.level,
        indicatorLevels: a.indicator_levels ?? undefined,
        note: a.note ?? undefined,
        updatedAt: a.updated_at,
        updatedByAccountId: a.updated_by,
      })),
      observations,
      parentComments: (commentsRes.data ?? []).map((c) => ({
        id: c.id,
        childId: c.child_id,
        periodId: c.period_id,
        authorAccountId: c.author_profile_id,
        authorName: c.author_name,
        text: c.comment_text,
        createdAt: c.created_at,
      })),
      auditLogs: (logsRes.data ?? []).map((l) => ({
        id: l.id,
        actorAccountId: l.actor_profile_id ?? '',
        actorName: l.actor_name,
        actorRole: l.actor_role,
        action: l.action,
        targetType: l.target_type,
        targetId: l.target_id,
        summary: l.summary,
        createdAt: l.created_at,
      })),
    };
  }

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    const sb = getSupabaseClient();
    const {
      data: { user },
    } = await sb.auth.getUser();
    const next = { ...settings, updatedAt: new Date().toISOString() };
    const { error } = await sb.from('app_settings').upsert({
      id: 'global',
      settings: next,
      updated_by: user?.id ?? null,
      updated_at: next.updatedAt,
    });
    if (error) throw new Error(error.message);
    return next;
  }

  async resetSettings(): Promise<AppSettings> {
    return this.updateSettings({ ...DEFAULT_APP_SETTINGS });
  }

  async createPeriod(input: PeriodInput): Promise<Period> {
    const sb = getSupabaseClient();
    const id = `period_${Date.now().toString(36)}`;
    const { data, error } = await sb
      .from('periods')
      .insert({
        id,
        academic_year: ACADEMIC_YEAR,
        name_ar: input.nameAr,
        name_fr: input.nameFr || input.nameAr,
        start_date: input.startDate,
        end_date: input.endDate,
        is_active: true,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      nameAr: data.name_ar,
      nameFr: data.name_fr,
      academicYear: data.academic_year,
      startDate: data.start_date,
      endDate: data.end_date,
      durationNote: input.durationNote,
      isActive: data.is_active,
    };
  }

  async updatePeriod(id: PeriodId, input: PeriodInput): Promise<Period> {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('periods')
      .update({
        name_ar: input.nameAr,
        name_fr: input.nameFr || input.nameAr,
        start_date: input.startDate,
        end_date: input.endDate,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      nameAr: data.name_ar,
      nameFr: data.name_fr,
      academicYear: data.academic_year,
      startDate: data.start_date,
      endDate: data.end_date,
      durationNote: input.durationNote,
      isActive: data.is_active,
    };
  }

  async createTeacher(
    input: TeacherInput
  ): Promise<{ teacher: Teacher; credentials: IssuedCredentials }> {
    const sb = getSupabaseClient();
    const { data, error } = await sb.functions.invoke('admin-manage-accounts', {
      body: { action: 'create_teacher', input },
    });
    if (error) {
      throw new Error(
        'إنشاء حساب المربية يتطلب نشر Edge Function (admin-manage-accounts) مع Supabase Auth.'
      );
    }
    return data as { teacher: Teacher; credentials: IssuedCredentials };
  }

  async updateTeacher(id: string, input: TeacherInput): Promise<Teacher> {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('teachers')
      .update({
        full_name: input.fullName,
        email: input.email || null,
        phone: input.phone || null,
        notes: input.notes,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      accountId: data.profile_id,
      employeeCode: data.employee_code,
      fullName: data.full_name,
      email: data.email ?? undefined,
      phone: data.phone ?? undefined,
      notes: data.notes ?? '',
      isActive: data.is_active,
      createdAt: data.created_at,
    };
  }

  async toggleTeacherActive(id: string, isActive: boolean): Promise<Teacher> {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('teachers')
      .update({ is_active: isActive })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    await sb
      .from('profiles')
      .update({ is_active: isActive })
      .eq('id', data.profile_id);
    return {
      id: data.id,
      accountId: data.profile_id,
      employeeCode: data.employee_code,
      fullName: data.full_name,
      notes: data.notes ?? '',
      isActive: data.is_active,
      createdAt: data.created_at,
    };
  }

  async createClassroom(input: ClassroomInput): Promise<Classroom> {
    const sb = getSupabaseClient();
    const code = `${input.level}-${Date.now().toString().slice(-3)}`;
    const { data, error } = await sb
      .from('classrooms')
      .insert({
        code,
        name_ar: input.nameAr,
        level: input.level,
        academic_year: ACADEMIC_YEAR,
        teacher_id: input.teacherId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      code: data.code,
      nameAr: data.name_ar,
      level: data.level,
      academicYear: data.academic_year,
      teacherId: data.teacher_id,
      createdAt: data.created_at,
    };
  }

  async updateClassroom(
    id: string,
    input: ClassroomInput
  ): Promise<Classroom> {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('classrooms')
      .update({
        name_ar: input.nameAr,
        level: input.level,
        teacher_id: input.teacherId,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      code: data.code,
      nameAr: data.name_ar,
      level: data.level,
      academicYear: data.academic_year,
      teacherId: data.teacher_id,
      createdAt: data.created_at,
    };
  }

  async assignTeacherToClassroom(
    classroomId: string,
    teacherId: string | null
  ): Promise<Classroom> {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('classrooms')
      .update({ teacher_id: teacherId })
      .eq('id', classroomId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      code: data.code,
      nameAr: data.name_ar,
      level: data.level,
      academicYear: data.academic_year,
      teacherId: data.teacher_id,
      createdAt: data.created_at,
    };
  }

  async createChild(
    input: ChildInput
  ): Promise<{ child: Child; credentials: IssuedCredentials }> {
    const sb = getSupabaseClient();
    const { data, error } = await sb.functions.invoke('admin-manage-accounts', {
      body: { action: 'create_child_with_parent', input },
    });
    if (error) {
      throw new Error(
        'تسجيل الطفل وإصدار حساب ولي الأمر يتطلب نشر Edge Function (admin-manage-accounts).'
      );
    }
    return data as { child: Child; credentials: IssuedCredentials };
  }

  async updateChild(id: string, input: ChildInput): Promise<Child> {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('children')
      .update({
        full_name: input.fullName,
        birth_date: input.birthDate,
        gender: input.gender,
        classroom_id: input.classroomId,
        guardian_name: input.guardianName,
        guardian_email: input.guardianEmail || null,
        guardian_phone: input.guardianPhone || null,
        general_notes: input.generalNotes,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      code: data.code,
      fullName: data.full_name,
      birthDate: data.birth_date,
      gender: data.gender,
      classroomId: data.classroom_id,
      academicYear: data.academic_year,
      parentAccountId: null,
      guardianName: data.guardian_name,
      guardianEmail: data.guardian_email ?? undefined,
      guardianPhone: data.guardian_phone ?? undefined,
      enrollmentDate: data.enrollment_date,
      generalNotes: data.general_notes ?? '',
      isActive: data.is_active,
      isDemoData: false,
    };
  }

  async transferChild(input: TransferChildInput): Promise<ClassroomTransfer> {
    const sb = getSupabaseClient();
    const {
      data: { user },
    } = await sb.auth.getUser();
    const { data: child } = await sb
      .from('children')
      .select('classroom_id')
      .eq('id', input.childId)
      .single();
    await sb
      .from('children')
      .update({ classroom_id: input.toClassroomId })
      .eq('id', input.childId);
    const { data, error } = await sb
      .from('classroom_transfers')
      .insert({
        child_id: input.childId,
        from_classroom_id: child?.classroom_id ?? null,
        to_classroom_id: input.toClassroomId,
        transferred_by: user?.id,
        reason: input.reason,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      childId: data.child_id,
      fromClassroomId: data.from_classroom_id,
      toClassroomId: data.to_classroom_id,
      transferredByAccountId: data.transferred_by,
      reason: data.reason ?? '',
      transferredAt: data.transferred_at,
    };
  }

  async deleteChild(id: string): Promise<void> {
    const sb = getSupabaseClient();
    const { error } = await sb.from('children').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async resetAccountPassword(accountId: string): Promise<IssuedCredentials> {
    const sb = getSupabaseClient();
    const { data, error } = await sb.functions.invoke('admin-manage-accounts', {
      body: { action: 'send_password_reset', accountId },
    });
    if (error) throw new Error(error.message);
    return data as IssuedCredentials;
  }

  async issueActivationCodeBatch(
    role: 'parent' | 'teacher'
  ): Promise<IssuedCredentials[]> {
    const sb = getSupabaseClient();
    const { data, error } = await sb.functions.invoke('admin-manage-accounts', {
      body: { action: 'issue_activation_batch', role },
    });
    if (error) {
      throw new Error(
        'توليد أكواد التفعيل الجماعية على Supabase يتطلب نشر Edge Function (admin-manage-accounts).'
      );
    }
    return data as IssuedCredentials[];
  }

  async resendInvitation(accountId: string): Promise<IssuedCredentials> {
    const sb = getSupabaseClient();
    const { data, error } = await sb.functions.invoke('admin-manage-accounts', {
      body: { action: 'resend_invite', accountId },
    });
    if (error) throw new Error(error.message);
    return data as IssuedCredentials;
  }

  async toggleAccountActive(accountId: string, isActive: boolean): Promise<void> {
    const sb = getSupabaseClient();
    const { error } = await sb
      .from('profiles')
      .update({
        is_active: isActive,
        invitation_status: isActive ? 'verified' : 'disabled',
      })
      .eq('id', accountId);
    if (error) throw new Error(error.message);
  }

  async createCategory(
    input: EvaluationCategoryInput
  ): Promise<EvaluationCategory> {
    const sb = getSupabaseClient();
    const code = `cat_${Date.now().toString(36)}`;
    const { data, error } = await sb
      .from('evaluation_categories')
      .insert({
        code,
        kind: input.kind === 'values' ? 'domain' : input.kind,
        name_ar: input.nameAr,
        name_fr: input.nameFr,
        description: input.description,
        sort_order: 20,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      code: data.code,
      kind: data.kind,
      nameAr: data.name_ar,
      nameFr: data.name_fr,
      description: data.description ?? '',
      order: data.sort_order,
      isActive: true,
    };
  }

  async createEvaluationItem(
    input: EvaluationItemInput
  ): Promise<EvaluationItem> {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('evaluation_items')
      .insert({
        category_code: input.categoryCode,
        kind: input.kind === 'behavior_indicator' ? 'skill' : input.kind,
        title_ar: input.titleAr,
        title_fr: input.titleFr || null,
        description: input.description,
        quran_reference: input.quranReference || null,
        levels: input.levels,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      categoryCode: data.category_code,
      kind: data.kind,
      titleAr: data.title_ar,
      titleFr: data.title_fr ?? undefined,
      description: data.description ?? '',
      quranReference: data.quran_reference ?? undefined,
      levels: data.levels,
      order: data.sort_order,
      isActive: data.is_active,
      createdAt: data.created_at,
    };
  }

  async updateEvaluationItem(
    id: string,
    input: EvaluationItemInput
  ): Promise<EvaluationItem> {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('evaluation_items')
      .update({
        category_code: input.categoryCode,
        kind: input.kind === 'behavior_indicator' ? 'skill' : input.kind,
        title_ar: input.titleAr,
        title_fr: input.titleFr || null,
        description: input.description,
        quran_reference: input.quranReference || null,
        levels: input.levels,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      categoryCode: data.category_code,
      kind: data.kind,
      titleAr: data.title_ar,
      titleFr: data.title_fr ?? undefined,
      description: data.description ?? '',
      quranReference: data.quran_reference ?? undefined,
      levels: data.levels,
      order: data.sort_order,
      isActive: data.is_active,
      createdAt: data.created_at,
    };
  }

  async toggleEvaluationItemActive(id: string, isActive: boolean): Promise<void> {
    const sb = getSupabaseClient();
    const { error } = await sb
      .from('evaluation_items')
      .update({ is_active: isActive })
      .eq('id', id);
    if (error) throw new Error(error.message);
  }

  async reorderEvaluationItem(id: string, direction: 'up' | 'down'): Promise<void> {
    const sb = getSupabaseClient();
    const { data: target } = await sb
      .from('evaluation_items')
      .select('id, category_code, sort_order')
      .eq('id', id)
      .single();
    if (!target) return;
    const { data: peers } = await sb
      .from('evaluation_items')
      .select('id, sort_order')
      .eq('category_code', target.category_code)
      .order('sort_order');
    if (!peers) return;
    const idx = peers.findIndex((p) => p.id === id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= peers.length) return;
    await Promise.all([
      sb
        .from('evaluation_items')
        .update({ sort_order: peers[swapIdx].sort_order })
        .eq('id', peers[idx].id),
      sb
        .from('evaluation_items')
        .update({ sort_order: peers[idx].sort_order })
        .eq('id', peers[swapIdx].id),
    ]);
  }

  async deleteEvaluationItem(id: string): Promise<void> {
    const sb = getSupabaseClient();
    const { error } = await sb.from('evaluation_items').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async upsertQuranIndicator(
    indicator: Omit<QuranIndicator, 'id'> & { id?: string }
  ): Promise<QuranIndicator> {
    const sb = getSupabaseClient();
    const payload = {
      ...(indicator.id ? { id: indicator.id } : {}),
      title_ar: indicator.titleAr,
      description: indicator.description,
      sort_order: indicator.order,
      is_active: indicator.isActive,
    };
    const { data, error } = await sb
      .from('quran_indicators')
      .upsert(payload)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      titleAr: data.title_ar,
      description: data.description ?? '',
      order: data.sort_order,
      isActive: data.is_active,
    };
  }

  async deleteQuranIndicator(id: string): Promise<void> {
    const sb = getSupabaseClient();
    const { error } = await sb.from('quran_indicators').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async upsertAssessment(input: UpsertAssessmentInput): Promise<Assessment> {
    const sb = getSupabaseClient();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) throw new Error('جلسة الدخول منتهية.');
    const { data, error } = await sb
      .from('assessments')
      .upsert(
        {
          child_id: input.childId,
          item_id: input.itemId,
          period_id: input.periodId,
          academic_year: ACADEMIC_YEAR,
          level: input.level,
          indicator_levels: input.indicatorLevels ?? null,
          note: input.note ?? null,
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'child_id,item_id,period_id,academic_year' }
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      childId: data.child_id,
      itemId: data.item_id,
      periodId: data.period_id,
      academicYear: data.academic_year,
      level: data.level,
      indicatorLevels: data.indicator_levels ?? undefined,
      note: data.note ?? undefined,
      updatedAt: data.updated_at,
      updatedByAccountId: data.updated_by,
    };
  }

  async upsertTeacherObservation(
    input: UpsertTeacherObservationInput
  ): Promise<PeriodObservation> {
    const sb = getSupabaseClient();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) throw new Error('جلسة الدخول منتهية.');
    const { data, error } = await sb
      .from('teacher_observations')
      .upsert(
        {
          child_id: input.childId,
          period_id: input.periodId,
          academic_year: ACADEMIC_YEAR,
          strengths: input.strengths,
          support_needed: input.supportNeeded,
          teacher_note: input.teacherNote,
          parent_guidance: input.parentGuidance ?? '',
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'child_id,period_id,academic_year' }
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      childId: data.child_id,
      periodId: data.period_id,
      academicYear: data.academic_year,
      strengths: data.strengths,
      supportNeeded: data.support_needed,
      teacherNote: data.teacher_note,
      adminNote: '',
      parentGuidance: data.parent_guidance,
      updatedByAccountId: data.updated_by,
      updatedAt: data.updated_at,
    };
  }

  async upsertAdminObservation(
    input: UpsertAdminObservationInput
  ): Promise<PeriodObservation> {
    const sb = getSupabaseClient();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) throw new Error('جلسة الدخول منتهية.');
    const { data, error } = await sb
      .from('admin_observations')
      .upsert(
        {
          child_id: input.childId,
          period_id: input.periodId,
          academic_year: ACADEMIC_YEAR,
          admin_note: input.adminNote,
          parent_guidance: input.parentGuidance,
          updated_by: user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'child_id,period_id,academic_year' }
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      childId: data.child_id,
      periodId: data.period_id,
      academicYear: data.academic_year,
      strengths: '',
      supportNeeded: '',
      teacherNote: '',
      adminNote: data.admin_note,
      parentGuidance: data.parent_guidance,
      updatedByAccountId: data.updated_by,
      updatedAt: data.updated_at,
    };
  }

  async addParentComment(input: AddParentCommentInput): Promise<ParentComment> {
    const sb = getSupabaseClient();
    const session = await this.getCurrentSession();
    if (!session) throw new Error('يجب تسجيل الدخول أولاً.');
    const { data, error } = await sb
      .from('parent_comments')
      .insert({
        child_id: input.childId,
        period_id: input.periodId,
        author_profile_id: session.accountId,
        author_name: session.fullName,
        comment_text: input.text.trim(),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      childId: data.child_id,
      periodId: data.period_id,
      authorAccountId: data.author_profile_id,
      authorName: data.author_name,
      text: data.comment_text,
      createdAt: data.created_at,
    };
  }

  async exportDataset(): Promise<SanabelDataset> {
    return this.loadDataset();
  }

  async importDataset(): Promise<SanabelDataset> {
    throw new Error(
      'يُمنع الاستيراد المباشر فوق قاعدة البيانات الحقيقية من الواجهة؛ يتم عبر أدوات الإدارة المؤمّنة.'
    );
  }

  async resetToDemoSeed(): Promise<SanabelDataset> {
    throw new Error('إعادة ضبط البيانات التجريبية محظورة في وضع الإنتاج.');
  }
}
