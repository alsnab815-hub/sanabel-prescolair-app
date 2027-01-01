import pg from 'pg';

const { Pool, types } = pg;

// تحويل قيم INT8 (مثل COUNT(*)) إلى أرقام JavaScript بأمان لتطابق سلوك SQLite
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));

export const REQUIRED_SANABEL_TABLES = [
  'schema_meta',
  'institution_settings',
  'alert_settings',
  'school_years',
  'periods',
  'levels',
  'classes',
  'users',
  'sessions',
  'children',
  'teacher_assignments',
  'parent_child_relationships',
  'assessment_domains',
  'assessment_subdomains',
  'skills',
  'assessments',
  'assessment_results',
  'activity_logs',
  'parent_feedback',
];

/**
 * إخفاء كلمة المرور من أي رابط اتصال PostgreSQL قبل كتابته في السجلات أو رسائل الخطأ.
 */
export function redactConnectionString(url) {
  if (!url) return '(غير محدد)';
  try {
    const parsed = new URL(url);
    if (parsed.password) parsed.password = '***';
    return parsed.toString();
  } catch {
    return String(url).replace(/:([^:@/]+)@/g, ':***@');
  }
}

/**
 * تحويل معاملات SQL من نمط SQLite (?) إلى نمط PostgreSQL ($1, $2, ...)
 * مع تجاهل أي علامة استفهام داخل النصوص المقتبسة ('...').
 */
export function convertSqlitePlaceholdersToPg(sql) {
  let out = '';
  let idx = 1;
  let inSingle = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingle && sql[i + 1] === "'") {
        out += sql[i + 1];
        i++;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }
    if (!inSingle && ch === '?') {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out.replace(/datetime\('now'\)/gi, 'NOW()');
}

/**
 * إنشاء مجمع اتصالات PostgreSQL مهيأ لـ Supabase (مع SSL وتجميع اتصالات آمن).
 */
export function createPostgresPool(connectionString, extraOptions = {}) {
  if (!connectionString || !String(connectionString).trim()) {
    throw new Error(
      'فشل الاتصال بـ PostgreSQL: متغير البيئة DATABASE_URL غير محدد.'
    );
  }

  const useSsl =
    extraOptions.ssl !== undefined
      ? extraOptions.ssl
      : !/localhost|127\.0\.0\.1/i.test(connectionString)
        ? { rejectUnauthorized: false }
        : false;

  return new Pool({
    connectionString,
    ssl: useSsl,
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: Number(extraOptions.connectionTimeoutMillis || 8_000),
  });
}

/**
 * التحقق من جاهزية اتصال PostgreSQL ووجود الجداول الـ 19 المعتمدة.
 * يمنع سقوط التطبيق على قاعدة بيانات فارغة دون تنبيه واضح.
 */
export async function verifyPostgresConnectionAndSchema(pool, { requireTables = true } = {}) {
  let client;
  try {
    client = await pool.connect();
    const ping = await client.query('SELECT current_database() AS db_name, version() AS pg_version');
    const existingRes = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
    );
    const existing = new Set(existingRes.rows.map((r) => r.table_name));
    const missingTables = REQUIRED_SANABEL_TABLES.filter((t) => !existing.has(t));

    if (requireTables && missingTables.length > 0) {
      throw new Error(
        `قاعدة PostgreSQL متصلة لكنها غير مهيأة بالكامل — الجداول الناقصة (${missingTables.length}): ${missingTables.join(', ')}`
      );
    }

    return {
      ok: true,
      database: ping.rows[0]?.db_name,
      version: ping.rows[0]?.pg_version,
      existingCount: existing.size,
      missingTables,
    };
  } catch (err) {
    const safeMsg = String(err?.message || err).replace(/:([^:@/\s]+)@/g, ':***@');
    throw new Error(`تعذّر التحقق من قاعدة PostgreSQL: ${safeMsg}`);
  } finally {
    if (client) client.release();
  }
}

/**
 * تنفيذ عملية داخل سياق RLS موثق لهوية المستخدم ودوره (دفاع متعمق).
 * يفعّل SET LOCAL ROLE authenticated داخل المعاملة لضمان عدم تجاوز RLS
 * حتى عند الاتصال بمستخدم يملك BYPASSRLS (مثل postgres على Supabase).
 */
export async function withPgUserContext(pool, { userId, role }, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // خفض الامتياز مؤقتاً داخل المعاملة إلى الدور authenticated الخاضع لـ RLS إن كان متاحاً
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
           AND pg_has_role(current_user, 'authenticated', 'MEMBER') THEN
          EXECUTE 'SET LOCAL ROLE authenticated';
        END IF;
      END $$;
    `);
    await client.query("SELECT set_config('app.user_id', $1, true)", [String(userId || '')]);
    await client.query("SELECT set_config('app.user_role', $1, true)", [String(role || '')]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  } finally {
    client.release();
  }
}
