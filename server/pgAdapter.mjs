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
 * تنظيف وتحليل DATABASE_URL بأمان (يعالج المسافات، علامات التنصيص، بادئة DATABASE_URL= العرضية،
 * الرموز الخاصة غير المرمّزة في كلمة المرور مثل @، ويمنع تعارض sslmode=require في pg v8.20+).
 * لا يكشف كلمة المرور في أي رسالة خطأ.
 */
export function parseSafePostgresConfig(rawUrl) {
  let cleaned = String(rawUrl || '').trim();
  const stripQuotes = (s) =>
    (s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))
      ? s.slice(1, -1).trim()
      : s;
  cleaned = stripQuotes(cleaned);
  if (/^DATABASE_URL\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^DATABASE_URL\s*=\s*/i, '').trim();
  }
  cleaned = stripQuotes(cleaned);
  if (!cleaned) {
    const err = new Error('متغير البيئة DATABASE_URL غير محدد.');
    err.diagnosticCode = 'MISSING_DATABASE_URL';
    throw err;
  }

  // تحليل آمن يتحمل وجود @ داخل كلمة المرور (باستخدام آخر @ قبل اسم المضيف)
  const m = cleaned.match(/^(postgresql?:\/\/)([^:@\s]+):(.*)@([^@/?#\s]+)(\/[^?#\s]*)?(\?[^#\s]*)?$/i);
  if (!m) {
    const err = new Error('صيغة DATABASE_URL غير صالحة.');
    err.diagnosticCode = 'INVALID_URL_FORMAT';
    throw err;
  }

  const [, , rawUser, rawPass, hostPort, rawDbPath = '/postgres'] = m;
  const colonIdx = hostPort.lastIndexOf(':');
  const host = colonIdx > 0 ? hostPort.slice(0, colonIdx) : hostPort;
  const port = colonIdx > 0 ? Number(hostPort.slice(colonIdx + 1)) || 5432 : 5432;
  const database = rawDbPath.replace(/^\/+/, '') || 'postgres';

  let user = rawUser;
  let password = rawPass;
  try {
    user = decodeURIComponent(rawUser);
  } catch {
    // keep rawUser
  }
  try {
    password = decodeURIComponent(rawPass);
  } catch {
    // keep rawPass if it has literal %
  }

  const isLocal = /^(localhost|127\.0\.0\.1)$/i.test(host);

  return {
    host,
    port,
    user,
    password,
    database,
    isLocal,
    safeTarget: `${host}:${port}/${database}`,
  };
}

/**
 * تصنيف أخطاء الاتصال بـ PostgreSQL بشكل آمن تماماً دون كشف أي أسرار أو كلمات مرور.
 */
export function classifyPostgresError(err) {
  const msg = String(err?.message || err || '');
  const code = String(err?.code || '');
  const existingDiag = err?.diagnosticCode;

  if (existingDiag) {
    return {
      diagnosticCode: existingDiag,
      pgCode: code || null,
      safeHint:
        existingDiag === 'MISSING_DATABASE_URL'
          ? 'متغير DATABASE_URL غير مضبوط في إعدادات البيئة.'
          : 'صيغة DATABASE_URL غير صحيحة (تحقق من عدم وجود مسافات أو نص زائد).',
    };
  }
  if (code === '28P01' || /password authentication failed/i.test(msg)) {
    return {
      diagnosticCode: 'AUTH_FAILED',
      pgCode: code || '28P01',
      safeHint: 'فشلت مصادقة قاعدة البيانات (تحقق من كلمة المرور أو اسم مستخدم Session Pooler).',
    };
  }
  if (/SELF_SIGNED_CERT|unable to verify|certificate/i.test(msg) || code === 'SELF_SIGNED_CERT_IN_CHAIN') {
    return {
      diagnosticCode: 'SSL_ERROR',
      pgCode: code || 'SSL',
      safeHint: 'خطأ في شهادة SSL مع خادم PostgreSQL.',
    };
  }
  if (/timeout|ETIMEDOUT/i.test(msg) || code === 'ETIMEDOUT') {
    return {
      diagnosticCode: 'CONNECTION_TIMEOUT',
      pgCode: code || 'ETIMEDOUT',
      safeHint: 'انتهت مهلة الاتصال بخادم Supabase (تحقق من استخدام Session Pooler منفذ 5432).',
    };
  }
  if (/ENOTFOUND|ECONNREFUSED|EHOSTUNREACH|EAI_AGAIN/i.test(msg) || ['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN'].includes(code)) {
    return {
      diagnosticCode: 'HOST_UNREACHABLE',
      pgCode: code || 'ENOTFOUND',
      safeHint: 'تعذّر الوصول إلى عنوان خادم Supabase (تحقق من اسم المضيف والمنفذ 5432).',
    };
  }
  if (/غير مهيأة بالكامل|الجداول الناقصة/i.test(msg)) {
    return {
      diagnosticCode: 'SCHEMA_MISSING',
      pgCode: code || null,
      safeHint: 'بعض الجداول المطلوبة غير موجودة في مخطط public.',
    };
  }
  if (code === 'XX000' || /Tenant or user not found/i.test(msg)) {
    return {
      diagnosticCode: 'TENANT_OR_USER_NOT_FOUND',
      pgCode: code || 'XX000',
      safeHint: 'اسم مستخدم Supabase Pooler غير مطابق (يجب أن يكون بصيغة postgres.<project_ref>).',
    };
  }
  return {
    diagnosticCode: 'DB_CONNECTION_ERROR',
    pgCode: code || null,
    safeHint: 'تعذّر الاتصال بقاعدة البيانات السحابية.',
  };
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
 * إنشاء مجمع اتصالات PostgreSQL مهيأ لـ Supabase وبيئات Serverless (Vercel / Render / SKYHOST).
 * يمرر إعدادات host/port/user/password/database/ssl صراحةً لتفادي تعارض sslmode=require في pg v8.20+.
 */
export function createPostgresPool(connectionString, extraOptions = {}) {
  const cfg = parseSafePostgresConfig(connectionString);

  const useSsl =
    extraOptions.ssl !== undefined
      ? extraOptions.ssl
      : !cfg.isLocal
        ? { rejectUnauthorized: false }
        : false;

  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const defaultMax = isServerless ? 2 : 4;
  const defaultIdleMs = isServerless ? 5_000 : 10_000;

  // استخدام Supabase Transaction Pooler (المنفذ 6543) تلقائياً لتفادي حد 15 جلسة في Session Pooler
  // لأن جميع معاملاتنا تستعمل SET LOCAL داخل BEGIN/COMMIT (متوافقة 100% مع Transaction Pooler)
  const useTransactionPooler =
    String(process.env.PG_USE_SESSION_POOLER || '').trim().toLowerCase() !== 'true' &&
    cfg.host.includes('pooler.supabase.com') &&
    cfg.port === 5432;
  const effectivePort = useTransactionPooler ? 6543 : cfg.port;

  const pool = new Pool({
    host: cfg.host,
    port: effectivePort,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    ssl: useSsl,
    max: Number(extraOptions.max || process.env.PG_POOL_MAX || defaultMax),
    idleTimeoutMillis: Number(extraOptions.idleTimeoutMillis || defaultIdleMs),
    connectionTimeoutMillis: Number(extraOptions.connectionTimeoutMillis || 15_000),
    allowExitOnIdle: true,
  });

  // منع تعطل العملية السحابية عند إغلاق اتصال خامل من طرف Supabase Supavisor
  pool.on('error', (err) => {
    const info = classifyPostgresError(err);
    console.error(`[SANABEL PG POOL IDLE ERROR] ${info.diagnosticCode} (${info.pgCode || 'no-code'})`);
  });

  return pool;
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
      const err = new Error(
        `قاعدة PostgreSQL متصلة لكنها غير مهيأة بالكامل — الجداول الناقصة (${missingTables.length}): ${missingTables.join(', ')}`
      );
      err.diagnosticCode = 'SCHEMA_MISSING';
      throw err;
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
    const wrapped = new Error(`تعذّر التحقق من قاعدة PostgreSQL: ${safeMsg}`);
    wrapped.code = err?.code;
    wrapped.diagnosticCode = err?.diagnosticCode;
    throw wrapped;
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
  let clientErrored = false;
  const onClientError = (err) => {
    clientErrored = true;
    const info = classifyPostgresError(err);
    console.error(`[SANABEL PG CLIENT ERROR] ${info.diagnosticCode} (${info.pgCode || 'no-code'})`);
  };
  client.on('error', onClientError);
  try {
    await client.query('BEGIN');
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
    clientErrored = true;
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  } finally {
    client.off('error', onClientError);
    client.release(clientErrored);
  }
}
