import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { uid } from './ids.mjs';
import { generateStrongTempPassword, hashPassword } from './security.mjs';
import {
  ENGLISH_REFERENTIAL,
  FRENCH_REFERENTIAL,
  FULL_OFFICIAL_REFERENTIAL,
} from './referentialData.mjs';

export function openSanabelDatabase(customDbPath) {
  const dbPath =
    customDbPath ||
    process.env.SANABEL_DB_PATH ||
    path.resolve(process.cwd(), 'data', 'sanabel.sqlite');

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  initSchema(db);
  ensureColumnUpgrades(db);
  seedReferenceStructure(db);
  upgradeToDetailedReferential(db);
  upgradeFrenchAndEnglishV3(db);
  repairTeacherAssignmentSpecialties(db);
  deactivateThirdPeriodSafely(db);

  return db;
}

function hasColumn(db, tableName, columnName) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return cols.some((c) => c.name === columnName);
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- إعدادات المؤسسة القابلة للتعديل من لوحة الإدارة
    CREATE TABLE IF NOT EXISTS institution_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name_ar TEXT NOT NULL DEFAULT 'مؤسسة السنابل للتربية والتعليم الأولي',
      name_fr TEXT NOT NULL DEFAULT 'Institution Al-Sanabel – École préscolaire privée',
      name_en TEXT NOT NULL DEFAULT 'Al-Sanabel Private Preschool Institution',
      address TEXT NOT NULL DEFAULT 'الأندلس بوسكورة المجموعة واحد العمارة 2 الطابق الأول',
      logo_data_url TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 1. السنوات الدراسية والفترات الدراسية (School Years and Periods)
    CREATE TABLE IF NOT EXISTS school_years (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS periods (
      id TEXT PRIMARY KEY,
      school_year_id TEXT NOT NULL REFERENCES school_years(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name_fr TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE (school_year_id, code)
    );

    -- 2. المستويات الدراسية (Levels: PS, MS, GS)
    CREATE TABLE IF NOT EXISTS levels (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name_fr TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    -- 3. الأقسام (Classes: CLP1, CLP2, CLM1, CLM2, CLGS1, CLGS2, CLGS3)
    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      level_id TEXT NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
      sort_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 4. المستخدمون (Users: admin, teacher, parent)
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      username TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'parent')),
      specialties_json TEXT NOT NULL DEFAULT '[]',
      levels_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- جلسات المصادقة الآمنة على الخادم
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 5. الأطفال (Children — مرتبطون بقسم واحد ومستوى واحد عبر القسم)
    CREATE TABLE IF NOT EXISTS children (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
      photo_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 6. إسناد المربيات والأساتذة للأقسام والتخصصات (Teacher Assignments)
    CREATE TABLE IF NOT EXISTS teacher_assignments (
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      specialty TEXT NOT NULL CHECK (specialty IN ('Arabe', 'Français', 'Anglais', 'Coran')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (class_id, specialty)
    );

    -- 7. ربط حسابات أولياء الأمور بالأطفال (Parent-Child Relationships)
    CREATE TABLE IF NOT EXISTS parent_child_relationships (
      parent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (parent_id, child_id)
    );

    -- 8. المجالات الرئيسية للتقويم (Main Assessment Domains)
    CREATE TABLE IF NOT EXISTS assessment_domains (
      id TEXT PRIMARY KEY,
      specialty TEXT NOT NULL CHECK (specialty IN ('Arabe', 'Français', 'Anglais', 'Coran')),
      title_ar TEXT NOT NULL,
      title_fr TEXT NOT NULL,
      description_ar TEXT NOT NULL DEFAULT '',
      scale_type TEXT NOT NULL DEFAULT 'skill_3' CHECK (scale_type IN ('skill_3', 'value_2', 'quran_3', 'domain_4')),
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_archived INTEGER NOT NULL DEFAULT 0
    );

    -- 9. المجالات الفرعية للتقويم (Subdomains)
    CREATE TABLE IF NOT EXISTS assessment_subdomains (
      id TEXT PRIMARY KEY,
      domain_id TEXT NOT NULL REFERENCES assessment_domains(id) ON DELETE CASCADE,
      title_ar TEXT NOT NULL,
      title_fr TEXT NOT NULL DEFAULT '',
      description_ar TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_archived INTEGER NOT NULL DEFAULT 0
    );

    -- 10. المهارات المحددة والسور والأدعية (Skills)
    CREATE TABLE IF NOT EXISTS skills (
      id TEXT PRIMARY KEY,
      domain_id TEXT NOT NULL REFERENCES assessment_domains(id) ON DELETE CASCADE,
      subdomain_id TEXT REFERENCES assessment_subdomains(id) ON DELETE SET NULL,
      level_id TEXT REFERENCES levels(id) ON DELETE SET NULL,
      levels_json TEXT NOT NULL DEFAULT '["PS","MS","GS"]',
      title_ar TEXT NOT NULL,
      title_fr TEXT NOT NULL DEFAULT '',
      description_ar TEXT NOT NULL DEFAULT '',
      support_tip_ar TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_archived INTEGER NOT NULL DEFAULT 0
    );

    -- 11. استمارات التقويم المحفوظة (Assessments)
    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
      level_id TEXT NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
      school_year_id TEXT NOT NULL REFERENCES school_years(id) ON DELETE RESTRICT,
      period_id TEXT NOT NULL REFERENCES periods(id) ON DELETE RESTRICT,
      specialty TEXT NOT NULL CHECK (specialty IN ('Arabe', 'Français', 'Anglais', 'Coran')),
      general_notes TEXT NOT NULL DEFAULT '',
      difficulties TEXT NOT NULL DEFAULT '',
      support_needed TEXT NOT NULL DEFAULT '',
      recommendations TEXT NOT NULL DEFAULT '',
      share_with_parent INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (child_id, school_year_id, period_id, specialty)
    );

    -- 12. نتائج التقويم التفصيلية مع حفظ لقطة تاريخية لحماية أرشيف الطفل
    CREATE TABLE IF NOT EXISTS assessment_results (
      id TEXT PRIMARY KEY,
      assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
      skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE RESTRICT,
      status TEXT NOT NULL CHECK (status IN ('acquired', 'in_progress', 'not_acquired', 'not_evaluated')),
      skill_title_snapshot TEXT NOT NULL DEFAULT '',
      skill_desc_snapshot TEXT NOT NULL DEFAULT '',
      subdomain_title_snapshot TEXT NOT NULL DEFAULT '',
      domain_title_snapshot TEXT NOT NULL DEFAULT '',
      UNIQUE (assessment_id, skill_id)
    );

    -- 13. سجل نشاط المستخدمين (داخلي وحصري للإدارة فقط)
    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'parent')),
      event_type TEXT NOT NULL,
      child_id TEXT REFERENCES children(id) ON DELETE SET NULL,
      period_id TEXT REFERENCES periods(id) ON DELETE SET NULL,
      specialty TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 14. تفاعلات وانطباعات أولياء الأمور الاختيارية على استمارة التقييم
    CREATE TABLE IF NOT EXISTS parent_feedback (
      id TEXT PRIMARY KEY,
      parent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      school_year_id TEXT NOT NULL REFERENCES school_years(id) ON DELETE CASCADE,
      period_id TEXT NOT NULL REFERENCES periods(id) ON DELETE CASCADE,
      reaction TEXT NOT NULL CHECK (reaction IN ('happy', 'neutral', 'concerned', 'grateful')),
      comment TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (parent_id, child_id, school_year_id, period_id)
    );

    -- 15. معايير التنبيه التربوي الذكي (قابلة للتعديل من طرف الإدارة)
    CREATE TABLE IF NOT EXISTS alert_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      min_evaluated_for_alert INTEGER NOT NULL DEFAULT 3,
      support_not_acquired_min INTEGER NOT NULL DEFAULT 2,
      intensive_not_acquired_min INTEGER NOT NULL DEFAULT 4,
      urgent_not_acquired_min INTEGER NOT NULL DEFAULT 5,
      urgent_not_acquired_ratio REAL NOT NULL DEFAULT 0.6,
      class_weakness_ratio REAL NOT NULL DEFAULT 0.4,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 19. إعلانات وإشعارات المؤسسة الرسمية (Administration Announcements)
    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      target_audience TEXT NOT NULL DEFAULT 'all' CHECK (target_audience IN ('all', 'parents', 'teachers', 'level', 'class')),
      target_level_id TEXT REFERENCES levels(id) ON DELETE SET NULL,
      target_class_id TEXT REFERENCES classes(id) ON DELETE SET NULL,
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 20. الجذاذات التربوية وفق الإطار المنهاجي للتعليم الأولي بالمغرب
    CREATE TABLE IF NOT EXISTS lesson_plans (
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id TEXT REFERENCES classes(id) ON DELETE SET NULL,
      level_code TEXT NOT NULL DEFAULT 'GS',
      specialty TEXT NOT NULL DEFAULT 'Arabe',
      project_theme TEXT NOT NULL,
      sub_theme TEXT NOT NULL DEFAULT '',
      learning_domain TEXT NOT NULL,
      activity_title TEXT NOT NULL,
      week_label TEXT NOT NULL DEFAULT '',
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      objectives TEXT NOT NULL DEFAULT '',
      didactic_tools TEXT NOT NULL DEFAULT '',
      phase_observation TEXT NOT NULL DEFAULT '',
      phase_practice TEXT NOT NULL DEFAULT '',
      phase_application TEXT NOT NULL DEFAULT '',
      evaluation_notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'reviewed', 'approved')),
      admin_feedback TEXT NOT NULL DEFAULT '',
      submitted_at TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 21. إشعارات وتنبيهات الإدارة الفورية (جذاذات + استمارات)
    CREATE TABLE IF NOT EXISTS admin_notifications (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL CHECK (event_type IN ('lesson_plan_submitted', 'assessment_saved', 'assessment_submitted')),
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      target_tab TEXT NOT NULL DEFAULT 'results',
      entity_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 22. السجل المركزي الموحّد لغيابات الأطفال (Excel + المربيات + الإدارة)
    CREATE TABLE IF NOT EXISTS child_absences (
      id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      absence_date TEXT NOT NULL,
      session_period TEXT NOT NULL DEFAULT 'full_day' CHECK (session_period IN ('morning', 'afternoon', 'full_day')),
      week_key TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'educator' CHECK (source IN ('excel_import', 'educator', 'admin')),
      recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      recorded_by_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (child_id, absence_date, session_period)
    );

    -- 23. إعدادات وحوكمة المساعد الذكي المركزي Sanabel AI
    CREATE TABLE IF NOT EXISTS ai_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      is_enabled INTEGER NOT NULL DEFAULT 1,
      allow_teacher INTEGER NOT NULL DEFAULT 1,
      allow_parent INTEGER NOT NULL DEFAULT 1,
      allow_child INTEGER NOT NULL DEFAULT 1,
      daily_limit_admin INTEGER NOT NULL DEFAULT 150,
      daily_limit_teacher INTEGER NOT NULL DEFAULT 60,
      daily_limit_parent INTEGER NOT NULL DEFAULT 30,
      daily_limit_child INTEGER NOT NULL DEFAULT 25,
      retention_days INTEGER NOT NULL DEFAULT 30,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT OR IGNORE INTO ai_settings (id) VALUES (1);

    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_role TEXT NOT NULL CHECK (user_role IN ('admin', 'teacher', 'parent')),
      space_mode TEXT NOT NULL CHECK (space_mode IN ('admin', 'teacher', 'parent', 'child')),
      provider TEXT NOT NULL DEFAULT 'sanabel_local',
      model TEXT NOT NULL DEFAULT 'grounded-v1',
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_cost_usd REAL NOT NULL DEFAULT 0,
      used_db_context INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

/**
 * ترقية الجداول القائمة بأمان دون فقدان أي بيانات مسجلة سابقاً.
 */
function ensureColumnUpgrades(db) {
  if (!hasColumn(db, 'children', 'arabic_name')) {
    db.exec("ALTER TABLE children ADD COLUMN arabic_name TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'children', 'massar_code')) {
    db.exec("ALTER TABLE children ADD COLUMN massar_code TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'children', 'birth_date')) {
    db.exec('ALTER TABLE children ADD COLUMN birth_date TEXT;');
  }
  if (!hasColumn(db, 'children', 'gender')) {
    db.exec("ALTER TABLE children ADD COLUMN gender TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'children', 'birth_place')) {
    db.exec("ALTER TABLE children ADD COLUMN birth_place TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'assessment_domains', 'description_ar')) {
    db.exec("ALTER TABLE assessment_domains ADD COLUMN description_ar TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'assessment_domains', 'is_archived')) {
    db.exec('ALTER TABLE assessment_domains ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;');
  }

  if (!hasColumn(db, 'skills', 'subdomain_id')) {
    db.exec('ALTER TABLE skills ADD COLUMN subdomain_id TEXT REFERENCES assessment_subdomains(id) ON DELETE SET NULL;');
  }
  if (!hasColumn(db, 'skills', 'levels_json')) {
    db.exec(`ALTER TABLE skills ADD COLUMN levels_json TEXT NOT NULL DEFAULT '["PS","MS","GS"]';`);
  }
  if (!hasColumn(db, 'skills', 'description_ar')) {
    db.exec("ALTER TABLE skills ADD COLUMN description_ar TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'skills', 'support_tip_ar')) {
    db.exec("ALTER TABLE skills ADD COLUMN support_tip_ar TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'skills', 'is_archived')) {
    db.exec('ALTER TABLE skills ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;');
  }

  if (!hasColumn(db, 'assessment_results', 'skill_title_snapshot')) {
    db.exec("ALTER TABLE assessment_results ADD COLUMN skill_title_snapshot TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'assessment_results', 'skill_desc_snapshot')) {
    db.exec("ALTER TABLE assessment_results ADD COLUMN skill_desc_snapshot TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'assessment_results', 'subdomain_title_snapshot')) {
    db.exec("ALTER TABLE assessment_results ADD COLUMN subdomain_title_snapshot TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'assessment_results', 'domain_title_snapshot')) {
    db.exec("ALTER TABLE assessment_results ADD COLUMN domain_title_snapshot TEXT NOT NULL DEFAULT '';");
  }

  // دورة المصادقة والإرسال على الاستمارات والتحكم بالتزامن (ترقية غير مدمرة)
  if (!hasColumn(db, 'assessments', 'validation_status')) {
    db.exec("ALTER TABLE assessments ADD COLUMN validation_status TEXT NOT NULL DEFAULT 'validated';");
  }
  if (!hasColumn(db, 'assessments', 'validated_by')) {
    db.exec('ALTER TABLE assessments ADD COLUMN validated_by TEXT REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (!hasColumn(db, 'assessments', 'validated_at')) {
    db.exec('ALTER TABLE assessments ADD COLUMN validated_at TEXT;');
  }
  if (!hasColumn(db, 'assessments', 'submitted_at')) {
    db.exec('ALTER TABLE assessments ADD COLUMN submitted_at TEXT;');
  }
  if (!hasColumn(db, 'assessments', 'version')) {
    db.exec('ALTER TABLE assessments ADD COLUMN version INTEGER NOT NULL DEFAULT 1;');
  }
  if (!hasColumn(db, 'assessments', 'teacher_name_snapshot')) {
    db.exec("ALTER TABLE assessments ADD COLUMN teacher_name_snapshot TEXT NOT NULL DEFAULT '';");
  }
  if (!hasColumn(db, 'assessments', 'reviewed_by')) {
    db.exec('ALTER TABLE assessments ADD COLUMN reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (!hasColumn(db, 'assessments', 'reviewed_at')) {
    db.exec('ALTER TABLE assessments ADD COLUMN reviewed_at TEXT;');
  }
  if (!hasColumn(db, 'assessments', 'sent_to_parent_by')) {
    db.exec('ALTER TABLE assessments ADD COLUMN sent_to_parent_by TEXT REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (!hasColumn(db, 'assessments', 'sent_to_parent_at')) {
    db.exec('ALTER TABLE assessments ADD COLUMN sent_to_parent_at TEXT;');
  }
  if (!hasColumn(db, 'assessments', 'viewed_by_parent_at')) {
    db.exec('ALTER TABLE assessments ADD COLUMN viewed_by_parent_at TEXT;');
  }
  if (!hasColumn(db, 'assessments', 'teacher_signature_data_url')) {
    db.exec('ALTER TABLE assessments ADD COLUMN teacher_signature_data_url TEXT;');
  }
  if (!hasColumn(db, 'assessments', 'teacher_signed_at')) {
    db.exec('ALTER TABLE assessments ADD COLUMN teacher_signed_at TEXT;');
  }
  if (!hasColumn(db, 'assessments', 'teacher_signed_by')) {
    db.exec('ALTER TABLE assessments ADD COLUMN teacher_signed_by TEXT REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (!hasColumn(db, 'users', 'pin_encrypted')) {
    db.exec('ALTER TABLE users ADD COLUMN pin_encrypted TEXT;');
  }

  // ملء لقطة اسم المربية للاستمارات الموجودة مسبقاً دون المساس بأي بيانات أخرى
  db.exec(`
    UPDATE assessments
    SET teacher_name_snapshot = COALESCE(
      (SELECT u.full_name FROM users u WHERE u.id = assessments.teacher_id),
      ''
    )
    WHERE COALESCE(teacher_name_snapshot, '') = '';
  `);
}

// uid مُستورد ومُعاد تصديره من ./ids.mjs للحفاظ على التوافق الكامل

/**
 * تهيئة البنية الإدارية الأساسية (المدير، المستويات، الأقسام، السنة والفترات) دون أي أطفال وهميين.
 */
function seedReferenceStructure(db) {
  // إعدادات المؤسسة الافتراضية
  const inst = db.prepare('SELECT id FROM institution_settings WHERE id = 1').get();
  if (!inst) {
    db.prepare(
      `INSERT INTO institution_settings (id, name_ar, name_fr, name_en, address, logo_data_url)
       VALUES (1, ?, ?, ?, ?, NULL)`
    ).run(
      'مؤسسة السنابل للتربية والتعليم الأولي',
      'Institution Al-Sanabel – École préscolaire privée',
      'Al-Sanabel Private Preschool Institution',
      'الأندلس بوسكورة المجموعة واحد العمارة 2 الطابق الأول'
    );
  }

  // معايير التنبيه التربوي الافتراضية (قابلة للتخصيص من الإدارة)
  const alertCfg = db.prepare('SELECT id FROM alert_settings WHERE id = 1').get();
  if (!alertCfg) {
    db.prepare(
      `INSERT INTO alert_settings (id, min_evaluated_for_alert, support_not_acquired_min, intensive_not_acquired_min, urgent_not_acquired_min, urgent_not_acquired_ratio, class_weakness_ratio)
       VALUES (1, 3, 2, 4, 5, 0.6, 0.4)`
    ).run();
  }

  const existingAdmin = db
    .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    .get();
  if (!existingAdmin) {
    const envAdminPass = String(process.env.SANABEL_ADMIN_PASSWORD || '').trim();
    if (!envAdminPass && process.env.NODE_ENV === 'production') {
      throw new Error(
        'متغير البيئة SANABEL_ADMIN_PASSWORD مطلوب لإنشاء حساب المدير في بيئة الإنتاج.'
      );
    }
    const initialAdminPass = envAdminPass || generateStrongTempPassword(14);
    db.prepare(
      `INSERT INTO users (id, email, username, password_hash, full_name, role)
       VALUES (?, ?, ?, ?, ?, 'admin')`
    ).run(
      'usr_admin_root',
      'admin@alsanabel.ma',
      'admin',
      hashPassword(initialAdminPass),
      'إدارة مؤسسة السنابل'
    );
  }

  const levelCount = db.prepare('SELECT COUNT(*) AS c FROM levels').get().c;
  if (levelCount === 0) {
    const insLevel = db.prepare(
      'INSERT INTO levels (id, code, name_fr, name_ar, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    insLevel.run('lvl_ps', 'PS', 'La Petite Section (PS)', 'التمهيدي الأول – Petite Section', 1);
    insLevel.run('lvl_ms', 'MS', 'La Moyenne Section (MS)', 'الأولى أولي – Moyenne Section', 2);
    insLevel.run('lvl_gs', 'GS', 'La Grande Section (GS)', 'الثانية أولي – Grande Section', 3);
  }

  const classCount = db.prepare('SELECT COUNT(*) AS c FROM classes').get().c;
  if (classCount === 0) {
    const insClass = db.prepare(
      'INSERT INTO classes (id, code, name, level_id, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    insClass.run('cls_clp1', 'CLP1', 'CLP1', 'lvl_ps', 1);
    insClass.run('cls_clp2', 'CLP2', 'CLP2', 'lvl_ps', 2);
    insClass.run('cls_clm1', 'CLM1', 'CLM1', 'lvl_ms', 3);
    insClass.run('cls_clm2', 'CLM2', 'CLM2', 'lvl_ms', 4);
    insClass.run('cls_clgs1', 'CLGS1', 'CLGS1', 'lvl_gs', 5);
    insClass.run('cls_clgs2', 'CLGS2', 'CLGS2', 'lvl_gs', 6);
    insClass.run('cls_clgs3', 'CLGS3', 'CLGS3', 'lvl_gs', 7);
  }

  const yearCount = db.prepare('SELECT COUNT(*) AS c FROM school_years').get().c;
  if (yearCount === 0) {
    db.prepare(
      'INSERT INTO school_years (id, label, is_active) VALUES (?, ?, 1)'
    ).run('sy_2026_2027', '2026-2027');

    const insPeriod = db.prepare(
      'INSERT INTO periods (id, school_year_id, code, name_fr, name_ar, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)'
    );
    insPeriod.run('per_1', 'sy_2026_2027', 'P1', 'Première période', 'الفترة الأولى – Première période', 1);
    insPeriod.run('per_2', 'sy_2026_2027', 'P2', 'Deuxième période', 'الفترة الثانية – Deuxième période', 2);
  }
}

/**
 * تهيئة أو ترقية المرجع التربوي المفصل (المجالات الرئيسية <- المجالات الفرعية <- المهارات المحددة)
 * مع الحفاظ التام على أي نتائج تقويمات سابقة إن وجدت.
 */
function upgradeToDetailedReferential(db) {
  const marker = db
    .prepare("SELECT value FROM schema_meta WHERE key = 'referential_v2_detailed'")
    .get();
  if (marker?.value === '1') return;

  db.exec('BEGIN IMMEDIATE');
  try {
    // في حال وجود مهارات أو مجالات قديمة من النسخة الأولية:
    // - إذا كانت مرتبطة بتقويم سابق، نؤرشفها (is_active = 0, is_archived = 1) حفاظاً على التاريخ التربوي
    // - إذا لم تكن مرتبطة بأي تقويم، نحذف العناصر الأولية القديمة قبل إدراج المرجع المفصل الكامل
    const oldSkills = db.prepare('SELECT id FROM skills').all();
    const hasResultStmt = db.prepare(
      'SELECT COUNT(*) AS c FROM assessment_results WHERE skill_id = ?'
    );
    const delSkillStmt = db.prepare('DELETE FROM skills WHERE id = ?');
    const archiveSkillStmt = db.prepare(
      'UPDATE skills SET is_active = 0, is_archived = 1 WHERE id = ?'
    );

    for (const sk of oldSkills) {
      const used = hasResultStmt.get(sk.id).c > 0;
      if (used) {
        archiveSkillStmt.run(sk.id);
      } else {
        delSkillStmt.run(sk.id);
      }
    }

    // حذف المجالات القديمة غير المرتبطة بأي مهارات مؤرشفة والتي لم تعد مستعملة
    const newDomainIds = new Set(FULL_OFFICIAL_REFERENTIAL.map((d) => d.id));
    const existingDomains = db.prepare('SELECT id FROM assessment_domains').all();
    for (const d of existingDomains) {
      if (!newDomainIds.has(d.id)) {
        const skCount = db
          .prepare('SELECT COUNT(*) AS c FROM skills WHERE domain_id = ?')
          .get(d.id).c;
        if (skCount === 0) {
          db.prepare('DELETE FROM assessment_domains WHERE id = ?').run(d.id);
        } else {
          db.prepare(
            'UPDATE assessment_domains SET is_active = 0, is_archived = 1 WHERE id = ?'
          ).run(d.id);
        }
      }
    }

    const upsertDomain = db.prepare(`
      INSERT INTO assessment_domains
        (id, specialty, title_ar, title_fr, description_ar, scale_type, sort_order, is_active, is_archived)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)
      ON CONFLICT(id) DO UPDATE SET
        specialty = excluded.specialty,
        title_ar = excluded.title_ar,
        title_fr = excluded.title_fr,
        description_ar = excluded.description_ar,
        scale_type = excluded.scale_type,
        sort_order = excluded.sort_order,
        is_active = 1,
        is_archived = 0
    `);

    const upsertSubdomain = db.prepare(`
      INSERT INTO assessment_subdomains
        (id, domain_id, title_ar, title_fr, description_ar, sort_order, is_active, is_archived)
      VALUES (?, ?, ?, ?, ?, ?, 1, 0)
      ON CONFLICT(id) DO UPDATE SET
        domain_id = excluded.domain_id,
        title_ar = excluded.title_ar,
        title_fr = excluded.title_fr,
        description_ar = excluded.description_ar,
        sort_order = excluded.sort_order,
        is_active = 1,
        is_archived = 0
    `);

    const upsertSkill = db.prepare(`
      INSERT INTO skills
        (id, domain_id, subdomain_id, level_id, levels_json, title_ar, title_fr, description_ar, support_tip_ar, sort_order, is_active, is_archived)
      VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 1, 0)
      ON CONFLICT(id) DO UPDATE SET
        domain_id = excluded.domain_id,
        subdomain_id = excluded.subdomain_id,
        levels_json = excluded.levels_json,
        title_ar = excluded.title_ar,
        title_fr = excluded.title_fr,
        description_ar = excluded.description_ar,
        support_tip_ar = excluded.support_tip_ar,
        sort_order = excluded.sort_order,
        is_active = 1,
        is_archived = 0
    `);

    const ordBySpecialty = {};
    for (const dom of FULL_OFFICIAL_REFERENTIAL) {
      ordBySpecialty[dom.specialty] = (ordBySpecialty[dom.specialty] || 0) + 1;
      upsertDomain.run(
        dom.id,
        dom.specialty,
        dom.titleAr,
        dom.titleFr,
        dom.descriptionAr || '',
        dom.scaleType || 'skill_3',
        ordBySpecialty[dom.specialty]
      );

      (dom.subdomains || []).forEach((sub, subIdx) => {
        upsertSubdomain.run(
          sub.id,
          dom.id,
          sub.titleAr,
          sub.titleFr || '',
          sub.descriptionAr || '',
          subIdx + 1
        );

        (sub.skills || []).forEach((skill, skIdx) => {
          const skillId =
            dom.id === 'dom_qr_surahs'
              ? `sk_qr_s_${skIdx + 1}`
              : `sk_${sub.id}_${skIdx + 1}`;
          upsertSkill.run(
            skillId,
            dom.id,
            sub.id,
            JSON.stringify(skill.levels || ['PS', 'MS', 'GS']),
            skill.titleAr,
            skill.titleFr || '',
            skill.descriptionAr || '',
            skill.supportTipAr || '',
            skIdx + 1
          );
        });
      });
    }

    db.prepare(
      "INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('referential_v2_detailed', '1')"
    ).run();

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * ترقية مرجع الفرنسية (نفس المجالات الثمانية العربية) ومرجع الإنجليزية الرسمي (10 مجالات و11 مهارة)
 * مع الحفاظ الكامل على أي نتائج أو مهارات عربية أو قرآنية موجودة مسبقاً.
 */
function upgradeFrenchAndEnglishV3(db) {
  const marker = db
    .prepare("SELECT value FROM schema_meta WHERE key = 'referential_v3_fr_en'")
    .get();
  if (marker?.value === '1') return;

  db.exec('BEGIN IMMEDIATE');
  try {
    const upsertDomain = db.prepare(`
      INSERT INTO assessment_domains
        (id, specialty, title_ar, title_fr, description_ar, scale_type, sort_order, is_active, is_archived)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)
      ON CONFLICT(id) DO UPDATE SET
        specialty = excluded.specialty,
        title_ar = excluded.title_ar,
        title_fr = excluded.title_fr,
        description_ar = excluded.description_ar,
        scale_type = excluded.scale_type,
        sort_order = excluded.sort_order,
        is_active = 1,
        is_archived = 0
    `);

    const upsertSubdomain = db.prepare(`
      INSERT INTO assessment_subdomains
        (id, domain_id, title_ar, title_fr, description_ar, sort_order, is_active, is_archived)
      VALUES (?, ?, ?, ?, ?, ?, 1, 0)
      ON CONFLICT(id) DO UPDATE SET
        domain_id = excluded.domain_id,
        title_ar = excluded.title_ar,
        title_fr = excluded.title_fr,
        description_ar = excluded.description_ar,
        sort_order = excluded.sort_order,
        is_active = 1,
        is_archived = 0
    `);

    const upsertSkill = db.prepare(`
      INSERT INTO skills
        (id, domain_id, subdomain_id, level_id, levels_json, title_ar, title_fr, description_ar, support_tip_ar, sort_order, is_active, is_archived)
      VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 1, 0)
      ON CONFLICT(id) DO UPDATE SET
        domain_id = excluded.domain_id,
        subdomain_id = excluded.subdomain_id,
        levels_json = excluded.levels_json,
        title_ar = excluded.title_ar,
        title_fr = excluded.title_fr,
        description_ar = excluded.description_ar,
        support_tip_ar = excluded.support_tip_ar,
        sort_order = excluded.sort_order,
        is_active = 1,
        is_archived = 0
    `);

    // إزالة المجال الفرعي الإنجليزي القديم الفارغ فقط إذا لم يكن مستعملاً في تقويم سابق
    const oldEnSub = db
      .prepare("SELECT id FROM assessment_subdomains WHERE id = 'sub_en_1_1'")
      .get();
    if (oldEnSub) {
      const skCount = db
        .prepare("SELECT COUNT(*) AS c FROM skills WHERE subdomain_id = 'sub_en_1_1'")
        .get().c;
      if (skCount === 0) {
        db.prepare("DELETE FROM assessment_subdomains WHERE id = 'sub_en_1_1'").run();
      }
    }

    const targets = [...FRENCH_REFERENTIAL, ...ENGLISH_REFERENTIAL];
    const ordBySpecialty = {};
    for (const dom of targets) {
      ordBySpecialty[dom.specialty] = (ordBySpecialty[dom.specialty] || 0) + 1;
      upsertDomain.run(
        dom.id,
        dom.specialty,
        dom.titleAr,
        dom.titleFr,
        dom.descriptionAr || '',
        dom.scaleType || 'skill_3',
        ordBySpecialty[dom.specialty]
      );

      (dom.subdomains || []).forEach((sub, subIdx) => {
        upsertSubdomain.run(
          sub.id,
          dom.id,
          sub.titleAr,
          sub.titleFr || '',
          sub.descriptionAr || '',
          subIdx + 1
        );

        (sub.skills || []).forEach((skill, skIdx) => {
          upsertSkill.run(
            `sk_${sub.id}_${skIdx + 1}`,
            dom.id,
            sub.id,
            JSON.stringify(skill.levels || ['PS', 'MS', 'GS']),
            skill.titleAr,
            skill.titleFr || '',
            skill.descriptionAr || '',
            skill.supportTipAr || '',
            skIdx + 1
          );
        });
      });
    }

    db.prepare(
      "INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('referential_v3_fr_en', '1')"
    ).run();

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * تصحيح وتناسق إسنادات الأساتذة مع التخصص المسجل فعلياً في حساب كل أستاذ/مربية.
 * يضمن عدم بقاء أي إسناد لتخصص غير مسجل في حساب الأستاذ بعد تعديل تخصصه.
 */
function repairTeacherAssignmentSpecialties(db) {
  const teachers = db
    .prepare("SELECT id, specialties_json FROM users WHERE role = 'teacher'")
    .all();

  const getAssignments = db.prepare(
    `SELECT ta.id, ta.class_id, ta.specialty, l.code AS level_code
     FROM teacher_assignments ta
     JOIN classes c ON c.id = ta.class_id
     JOIN levels l ON l.id = c.level_id
     WHERE ta.teacher_id = ?`
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const t of teachers) {
      let specs = [];
      try {
        specs = JSON.parse(t.specialties_json || '[]');
      } catch {
        specs = [];
      }
      if (!Array.isArray(specs) || specs.length === 0) continue;

      const rows = getAssignments.all(t.id);
      for (const r of rows) {
        const allowed =
          specs.includes(r.specialty) ||
          (r.level_code === 'PS' && r.specialty === 'Coran' && specs.includes('Arabe'));
        if (allowed) continue;

        // إسناد قديم لا يطابق تخصص الأستاذ الحالي
        if (specs.length === 1 && !(r.level_code === 'PS' && specs[0] === 'Coran')) {
          const targetSpec = specs[0];
          const conflict = db
            .prepare(
              'SELECT id FROM teacher_assignments WHERE class_id = ? AND specialty = ? AND id != ?'
            )
            .get(r.class_id, targetSpec, r.id);
          if (!conflict) {
            db.prepare('UPDATE teacher_assignments SET specialty = ? WHERE id = ?').run(
              targetSpec,
              r.id
            );
            continue;
          }
        }
        db.prepare('DELETE FROM teacher_assignments WHERE id = ?').run(r.id);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * إلغاء تفعيل الفترة الثالثة نهائياً مع الاحتفاظ بأي تقييمات تاريخية مسجلة فيها للأرشفة دون حذفها.
 */
function deactivateThirdPeriodSafely(db) {
  const p3Rows = db
    .prepare("SELECT id FROM periods WHERE code = 'P3' OR name_fr LIKE '%Troisième%'")
    .all();
  for (const p of p3Rows) {
    const used = db
      .prepare('SELECT COUNT(*) AS c FROM assessments WHERE period_id = ?')
      .get(p.id).c;
    if (used > 0) {
      db.prepare('UPDATE periods SET is_active = 0 WHERE id = ?').run(p.id);
    } else {
      db.prepare('DELETE FROM periods WHERE id = ?').run(p.id);
    }
  }
}

export { uid };
