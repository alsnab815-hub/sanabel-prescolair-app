import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  convertSqlitePlaceholdersToPg,
  redactConnectionString,
  REQUIRED_SANABEL_TABLES,
} from './pgAdapter.mjs';
import { openConfiguredDatabase } from './database.mjs';

console.log('=== Stage 2 Verification: PostgreSQL Schema, RLS & Dual Connection ===');

// 1. التحقق من توافق حزمة pg مع Node.js الحالي
const pgMod = await import('pg');
assert.ok(pgMod.default?.Pool, 'pg.Pool must be available');
console.log(`✓ [1/6] حزمة pg محمّلة ومتوافقة مع Node ${process.version}`);

// 2. التحقق من ملف الترحيل 202701010001_sanabel_postgres_production.sql
const sqlPath = path.resolve(
  process.cwd(),
  'supabase',
  'migrations',
  '202701010001_sanabel_postgres_production.sql'
);
assert.ok(fs.existsSync(sqlPath), 'Production migration file must exist');
const sql = fs.readFileSync(sqlPath, 'utf8');

for (const tbl of REQUIRED_SANABEL_TABLES) {
  assert.ok(
    sql.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`),
    `Missing table definition: ${tbl}`
  );
  assert.ok(
    sql.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`),
    `Missing RLS enablement on table: ${tbl}`
  );
}
assert.ok(sql.includes('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;'));
assert.ok(sql.includes("password_hash LIKE 'scrypt$%'"));
assert.ok(!sql.includes('USING (true)'), 'No unrestricted USING (true) policy allowed');
assert.ok(!sql.includes('auth.role()'), 'Deprecated auth.role() must not be used');
console.log(
  `✓ [2/6] مخطط PostgreSQL مكتمل (${REQUIRED_SANABEL_TABLES.length} جدولاً) مع RLS صارم ومنع الوصول العام (anon)`
);

// 3. التحقق من تحويل الاستعلامات وإخفاء كلمات المرور في السجلات
const converted = convertSqlitePlaceholdersToPg(
  "SELECT * FROM users WHERE email = ? AND note != 'why?' AND created_at <= datetime('now') AND role = ?"
);
assert.equal(
  converted,
  "SELECT * FROM users WHERE email = $1 AND note != 'why?' AND created_at <= NOW() AND role = $2"
);
const redacted = redactConnectionString(
  'postgresql://postgres:MySuperSecretPwd123@db.example.supabase.co:5432/postgres'
);
assert.ok(!redacted.includes('MySuperSecretPwd123'));
assert.ok(redacted.includes('***'));
console.log('✓ [3/6] تحويل الاستعلامات (? -> $n) وحجب كلمات المرور في السجلات يعملان بدقة');

// 4. التحقق من أن الوضع الافتراضي يحافظ على SQLite دون تعديل
const memConn = await openConfiguredDatabase({ driver: 'sqlite', sqlitePath: ':memory:' });
assert.equal(memConn.driver, 'sqlite');
assert.ok(memConn.sqlite);
await memConn.close();
console.log('✓ [4/6] الوضع الافتراضي يحافظ على SQLite كقاعدة تشغيل محلية');

// 5. التحقق من منع السقوط الصامت عند طلب PostgreSQL بدون DATABASE_URL أو بعنوان غير صالح
await assert.rejects(
  () => openConfiguredDatabase({ driver: 'postgres', databaseUrl: '' }),
  /DATABASE_URL/
);

let connErrMsg = '';
try {
  await openConfiguredDatabase({
    driver: 'postgres',
    databaseUrl: 'postgresql://postgres:TopSecret999@127.0.0.1:59999/postgres',
    connectionTimeoutMillis: 1500,
  });
  assert.fail('Should have rejected unreachable Postgres host');
} catch (err) {
  connErrMsg = String(err.message);
}
assert.ok(!connErrMsg.includes('TopSecret999'), 'Error message must never leak DB password');
console.log('✓ [5/6] منع السقوط الصامت عند فشل اتصال PostgreSQL وحماية سرية بيانات الاتصال');

// 6. اختبار اتصال PostgreSQL الحي إن كان DATABASE_URL مضبوطاً في البيئة
if (process.env.DATABASE_URL) {
  const pgConn = await openConfiguredDatabase({
    driver: 'postgres',
    databaseUrl: process.env.DATABASE_URL,
    requireTables: false,
  });
  console.log('✓ [6/6] تم الاتصال بقاعدة PostgreSQL الحية بنجاح:', pgConn.info);
  await pgConn.close();
} else {
  console.log(
    'ℹ [6/6] متغير DATABASE_URL غير مضبوط بعد (مطلوب في المرحلة 3 لاختبار الاتصال الحي بقاعدة Supabase).'
  );
}

console.log('\nSTAGE 2 VERIFICATION PASSED');
