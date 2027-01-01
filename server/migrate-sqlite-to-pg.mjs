import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  createPostgresPool,
  redactConnectionString,
  REQUIRED_SANABEL_TABLES,
  verifyPostgresConnectionAndSchema,
} from './pgAdapter.mjs';

/**
 * ترتيب الجداول الـ 19 المعتمدة حسب تبعية المفاتيح الأجنبية (من الجذر إلى الفروع).
 * يضمن إدراج السجلات دون أي تعارض مع قيود FOREIGN KEY.
 */
export const MIGRATION_TABLES = [
  {
    name: 'schema_meta',
    pk: ['key'],
    columns: ['key', 'value'],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'institution_settings',
    pk: ['id'],
    columns: ['id', 'name_ar', 'name_fr', 'name_en', 'address', 'logo_data_url', 'updated_at'],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'alert_settings',
    pk: ['id'],
    columns: [
      'id',
      'min_evaluated_for_alert',
      'support_not_acquired_min',
      'intensive_not_acquired_min',
      'urgent_not_acquired_min',
      'urgent_not_acquired_ratio',
      'class_weakness_ratio',
      'updated_at',
    ],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'school_years',
    pk: ['id'],
    columns: ['id', 'label', 'is_active', 'created_at'],
    boolCols: ['is_active'],
    jsonCols: [],
  },
  {
    name: 'periods',
    pk: ['id'],
    columns: ['id', 'school_year_id', 'code', 'name_fr', 'name_ar', 'sort_order', 'is_active'],
    boolCols: ['is_active'],
    jsonCols: [],
  },
  {
    name: 'levels',
    pk: ['id'],
    columns: ['id', 'code', 'name_fr', 'name_ar', 'sort_order'],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'classes',
    pk: ['id'],
    columns: ['id', 'code', 'name', 'level_id', 'sort_order', 'created_at'],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'users',
    pk: ['id'],
    columns: [
      'id',
      'email',
      'username',
      'password_hash',
      'full_name',
      'role',
      'specialties_json',
      'levels_json',
      'is_active',
      'created_at',
    ],
    boolCols: ['is_active'],
    jsonCols: ['specialties_json', 'levels_json'],
  },
  {
    name: 'sessions',
    pk: ['token_hash'],
    columns: ['token_hash', 'user_id', 'expires_at', 'created_at'],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'children',
    pk: ['id'],
    columns: ['id', 'full_name', 'class_id', 'photo_url', 'created_at'],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'teacher_assignments',
    pk: ['id'],
    columns: ['id', 'teacher_id', 'class_id', 'specialty', 'created_at'],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'parent_child_relationships',
    pk: ['parent_id', 'child_id'],
    columns: ['parent_id', 'child_id', 'created_at'],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'assessment_domains',
    pk: ['id'],
    columns: [
      'id',
      'specialty',
      'title_ar',
      'title_fr',
      'description_ar',
      'scale_type',
      'sort_order',
      'is_active',
      'is_archived',
    ],
    boolCols: ['is_active', 'is_archived'],
    jsonCols: [],
  },
  {
    name: 'assessment_subdomains',
    pk: ['id'],
    columns: [
      'id',
      'domain_id',
      'title_ar',
      'title_fr',
      'description_ar',
      'sort_order',
      'is_active',
      'is_archived',
    ],
    boolCols: ['is_active', 'is_archived'],
    jsonCols: [],
  },
  {
    name: 'skills',
    pk: ['id'],
    columns: [
      'id',
      'domain_id',
      'subdomain_id',
      'level_id',
      'levels_json',
      'title_ar',
      'title_fr',
      'description_ar',
      'support_tip_ar',
      'sort_order',
      'is_active',
      'is_archived',
    ],
    boolCols: ['is_active', 'is_archived'],
    jsonCols: ['levels_json'],
  },
  {
    name: 'assessments',
    pk: ['id'],
    columns: [
      'id',
      'child_id',
      'teacher_id',
      'class_id',
      'level_id',
      'school_year_id',
      'period_id',
      'specialty',
      'general_notes',
      'difficulties',
      'support_needed',
      'recommendations',
      'share_with_parent',
      'created_at',
      'updated_at',
    ],
    boolCols: ['share_with_parent'],
    jsonCols: [],
  },
  {
    name: 'assessment_results',
    pk: ['id'],
    columns: [
      'id',
      'assessment_id',
      'skill_id',
      'status',
      'skill_title_snapshot',
      'skill_desc_snapshot',
      'subdomain_title_snapshot',
      'domain_title_snapshot',
    ],
    boolCols: [],
    jsonCols: [],
  },
  {
    name: 'activity_logs',
    pk: ['id'],
    columns: [
      'id',
      'user_id',
      'role',
      'event_type',
      'child_id',
      'period_id',
      'specialty',
      'metadata_json',
      'created_at',
    ],
    boolCols: [],
    jsonCols: ['metadata_json'],
  },
  {
    name: 'parent_feedback',
    pk: ['id'],
    columns: [
      'id',
      'parent_id',
      'child_id',
      'school_year_id',
      'period_id',
      'reaction',
      'comment',
      'updated_at',
    ],
    boolCols: [],
    jsonCols: [],
  },
];

function loadDotEnvIfPresent() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function convertRowForPostgres(tableSpec, row) {
  return tableSpec.columns.map((col) => {
    const v = row[col];
    if (v === undefined || v === null) return null;
    if (tableSpec.boolCols.includes(col)) {
      return Boolean(v);
    }
    if (tableSpec.jsonCols.includes(col)) {
      if (typeof v === 'string') {
        // التحقق من صلاحية JSON قبل إرساله إلى JSONB
        JSON.parse(v);
        return v;
      }
      return JSON.stringify(v);
    }
    return v;
  });
}

async function resetPostgresSequences(client) {
  const seqRes = await client.query(`
    SELECT c.relname AS table_name,
           a.attname AS column_name,
           pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) AS seq_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) IS NOT NULL
  `);

  for (const r of seqRes.rows) {
    await client.query(
      `SELECT setval($1, COALESCE((SELECT MAX(${r.column_name}) FROM public.${r.table_name}), 1), true)`,
      [r.seq_name]
    );
  }
  return seqRes.rows.length;
}

export async function verifyMigrationIntegrity(sqliteDb, pgPool) {
  const report = [];
  let allCountsMatch = true;

  for (const t of MIGRATION_TABLES) {
    const sqliteCount = sqliteDb.prepare(`SELECT COUNT(*) AS c FROM ${t.name}`).get().c;
    const pgRes = await pgPool.query(`SELECT COUNT(*) AS c FROM public.${t.name}`);
    const pgCount = Number(pgRes.rows[0].c);
    const match = sqliteCount === pgCount;
    if (!match) allCountsMatch = false;
    report.push({ table: t.name, sqliteCount, pgCount, match });
  }

  // التحقق من تطابق password_hash لجميع المستخدمين دون أي تغيير أو نص مكشوف
  const sqliteUsers = sqliteDb
    .prepare('SELECT id, username, role, password_hash FROM users ORDER BY id ASC')
    .all();
  const pgUsersRes = await pgPool.query(
    'SELECT id, username, role, password_hash FROM public.users ORDER BY id ASC'
  );
  const pgUserMap = new Map(pgUsersRes.rows.map((u) => [u.id, u]));

  let hashesExactMatch = sqliteUsers.length === pgUsersRes.rows.length;
  let plaintextCount = 0;
  for (const u of sqliteUsers) {
    const pgU = pgUserMap.get(u.id);
    if (!pgU || pgU.password_hash !== u.password_hash) {
      hashesExactMatch = false;
    }
    if (!pgU || !String(pgU.password_hash || '').startsWith('scrypt$')) {
      plaintextCount++;
    }
  }

  // التحقق من سلامة الروابط الأجنبية الأساسية
  const fkChecks = await pgPool.query(`
    SELECT
      (SELECT COUNT(*) FROM public.children ch LEFT JOIN public.classes c ON c.id = ch.class_id WHERE c.id IS NULL) AS orphan_children,
      (SELECT COUNT(*) FROM public.teacher_assignments ta LEFT JOIN public.users u ON u.id = ta.teacher_id LEFT JOIN public.classes c ON c.id = ta.class_id WHERE u.id IS NULL OR c.id IS NULL) AS orphan_assignments,
      (SELECT COUNT(*) FROM public.parent_child_relationships pcr LEFT JOIN public.users u ON u.id = pcr.parent_id LEFT JOIN public.children ch ON ch.id = pcr.child_id WHERE u.id IS NULL OR ch.id IS NULL) AS orphan_pcr,
      (SELECT COUNT(*) FROM public.assessments a LEFT JOIN public.children ch ON ch.id = a.child_id LEFT JOIN public.users u ON u.id = a.teacher_id WHERE ch.id IS NULL OR u.id IS NULL) AS orphan_assessments,
      (SELECT COUNT(*) FROM public.assessment_results ar LEFT JOIN public.assessments a ON a.id = ar.assessment_id LEFT JOIN public.skills s ON s.id = ar.skill_id WHERE a.id IS NULL OR s.id IS NULL) AS orphan_results
  `);
  const fkRow = fkChecks.rows[0];
  const totalOrphans =
    Number(fkRow.orphan_children) +
    Number(fkRow.orphan_assignments) +
    Number(fkRow.orphan_pcr) +
    Number(fkRow.orphan_assessments) +
    Number(fkRow.orphan_results);

  return {
    allCountsMatch,
    hashesExactMatch,
    plaintextCount,
    totalOrphans,
    tableReport: report,
    ok: allCountsMatch && hashesExactMatch && plaintextCount === 0 && totalOrphans === 0,
  };
}

async function runCli() {
  loadDotEnvIfPresent();
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const verifyOnly = args.has('--verify-only');
  const applySchema = args.has('--apply-schema');
  const cleanTarget = args.has('--clean');

  const sqlitePath = path.resolve(process.cwd(), process.env.SQLITE_PATH || 'data/sanabel.sqlite');
  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`ملف SQLite الأصلي غير موجود: ${sqlitePath}`);
  }

  // فتح SQLite بوضع القراءة فقط (Read-Only) لضمان عدم تعديل أو حذف أي بيانات أصلية إطلاقاً
  const sqliteDb = new DatabaseSync(sqlitePath, { readOnly: true });
  try {
    // التأكد من تطابق قائمة الجداول الـ 19 مع قاعدة SQLite الفعلية
    const actualTables = sqliteDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((r) => r.name);

    const expectedSet = new Set(MIGRATION_TABLES.map((t) => t.name));
    if (
      actualTables.length !== REQUIRED_SANABEL_TABLES.length ||
      actualTables.some((name) => !expectedSet.has(name))
    ) {
      throw new Error(
        `اختلاف في قائمة الجداول بين SQLite (${actualTables.length}) وخطة الترحيل (${MIGRATION_TABLES.length}).`
      );
    }

    const sqliteCounts = MIGRATION_TABLES.map((t) => {
      const rows = sqliteDb.prepare(`SELECT * FROM ${t.name}`).all();
      // اختبار تحويل كل صف مسبقاً
      rows.forEach((r) => convertRowForPostgres(t, r));
      return { table: t.name, count: rows.length };
    });

    if (dryRun) {
      console.log('=== DRY-RUN: خطة ترحيل SQLite -> PostgreSQL (19 جدولاً) ===');
      let total = 0;
      for (const c of sqliteCounts) {
        total += c.count;
        console.log(`  - ${c.table.padEnd(28, ' ')} : ${c.count} سجل`);
      }
      console.log(`الإجمالي الجاهز للترحيل: ${total} سجل (SQLite مفتوحة للقراءة فقط ولم يتم المساس بها).`);
      return;
    }

    const databaseUrl = process.env.DATABASE_URL || '';
    if (!databaseUrl) {
      throw new Error(
        'متغير البيئة DATABASE_URL غير مضبوط. يرجى إضافته إلى ملف .env (المستبعد من Git) قبل تشغيل الترحيل الفعلي.'
      );
    }

    console.log(`[MIGRATE] Connecting to PostgreSQL: ${redactConnectionString(databaseUrl)}`);
    const pgPool = createPostgresPool(databaseUrl, { connectionTimeoutMillis: 15_000 });

    try {
      if (applySchema) {
        const sqlPath = path.resolve(
          process.cwd(),
          'supabase/migrations/202701010001_sanabel_postgres_production.sql'
        );
        const schemaSql = fs.readFileSync(sqlPath, 'utf8');
        console.log('[MIGRATE] Applying production PostgreSQL schema & RLS policies...');
        await pgPool.query(schemaSql);
        console.log('[MIGRATE] Schema & RLS applied successfully.');
      }

      const check = await verifyPostgresConnectionAndSchema(pgPool, { requireTables: true });
      console.log(`[MIGRATE] Target DB verified: ${check.database} (${check.existingCount} public tables).`);

      if (!verifyOnly) {
        // فحص ما إذا كانت القاعدة الهدف تحتوي على بيانات مسبقة لمنع الاستبدال غير المقصود
        const existingUsers = Number((await pgPool.query('SELECT COUNT(*) AS c FROM public.users')).rows[0].c);
        const existingChildren = Number((await pgPool.query('SELECT COUNT(*) AS c FROM public.children')).rows[0].c);
        if ((existingUsers > 0 || existingChildren > 0) && !cleanTarget) {
          throw new Error(
            `قاعدة PostgreSQL الهدف تحتوي مسبقاً على بيانات (users=${existingUsers}, children=${existingChildren}). أوقف الترحيل لحماية البيانات؛ استخدم --verify-only للتحقق أو --clean فقط بعد موافقة صريحة.`
          );
        }

        const client = await pgPool.connect();
        try {
          await client.query('BEGIN');

          if (cleanTarget) {
            const reversed = [...MIGRATION_TABLES].reverse().map((t) => `public.${t.name}`);
            await client.query(`TRUNCATE TABLE ${reversed.join(', ')} CASCADE`);
          }

          for (const t of MIGRATION_TABLES) {
            const rows = sqliteDb.prepare(`SELECT * FROM ${t.name}`).all();
            if (rows.length === 0) continue;

            const colList = t.columns.join(', ');
            const placeholders = t.columns.map((_, idx) => `$${idx + 1}`).join(', ');
            const conflictCols = t.pk.join(', ');
            const insertSql = `INSERT INTO public.${t.name} (${colList}) VALUES (${placeholders}) ON CONFLICT (${conflictCols}) DO NOTHING`;

            for (const row of rows) {
              const values = convertRowForPostgres(t, row);
              await client.query(insertSql, values);
            }
          }

          const seqCount = await resetPostgresSequences(client);
          await client.query('COMMIT');
          console.log(`[MIGRATE] Transaction COMMITTED successfully (sequences reset: ${seqCount}).`);
        } catch (txErr) {
          await client.query('ROLLBACK').catch(() => {});
          throw txErr;
        } finally {
          client.release();
        }
      }

      const verification = await verifyMigrationIntegrity(sqliteDb, pgPool);
      console.log('\n=== تقرير التحقق بعد الترحيل (SQLite vs PostgreSQL) ===');
      for (const r of verification.tableReport) {
        const mark = r.match ? '✓' : '✗';
        console.log(
          `  ${mark} ${r.table.padEnd(28, ' ')} | SQLite: ${String(r.sqliteCount).padStart(4, ' ')} | PG: ${String(r.pgCount).padStart(4, ' ')}`
        );
      }
      console.log(`تطابق جميع كلمات المرور (password_hash scrypt): ${verification.hashesExactMatch ? 'نعم ✓' : 'لا ✗'} (كلمات مكشوفة: ${verification.plaintextCount})`);
      console.log(`سلامة المفاتيح الأجنبية (سجلات يتيمة): ${verification.totalOrphans}`);

      if (!verification.ok) {
        throw new Error('فشل التحقق بعد الترحيل — توجد اختلافات يجب معالجتها قبل الاعتماد.');
      }
      console.log('\n================================================');
      console.log('MIGRATION & VERIFICATION PASSED 100% (19 TABLES)');
      console.log('================================================');
    } finally {
      await pgPool.end().catch(() => {});
    }
  } finally {
    sqliteDb.close();
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectRun) {
  runCli().catch((err) => {
    console.error('[MIGRATE ERROR]', err?.message || err);
    process.exit(1);
  });
}
