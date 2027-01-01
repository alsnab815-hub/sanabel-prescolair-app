import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openSanabelDatabase } from './db.mjs';
import { createSanabelServer } from './app.mjs';
import { sanitizeErrorForLog } from './security.mjs';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sanabel-stage4-'));
const tempDbPath = path.join(tempDir, 'stage4.sqlite');

async function reqRaw(baseUrl, method, urlPath, { headers = {}, body } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function main() {
  console.log('=== Stage 4 Security & Production Readiness Tests ===');

  // 1. التحقق من عدم وجود كلمة مرور مدير ثابتة في server/db.mjs وفرض SANABEL_ADMIN_PASSWORD في الإنتاج
  const dbSource = fs.readFileSync(path.resolve(process.cwd(), 'server/db.mjs'), 'utf8');
  assert.ok(
    !dbSource.includes('Sanabel@2026'),
    'server/db.mjs must NOT contain any hardcoded default admin password'
  );

  const prevNodeEnv = process.env.NODE_ENV;
  const prevAdminPass = process.env.SANABEL_ADMIN_PASSWORD;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.SANABEL_ADMIN_PASSWORD;
    const prodTempDb = path.join(tempDir, 'prod-no-pass.sqlite');
    let threw = false;
    try {
      openSanabelDatabase(prodTempDb);
    } catch (err) {
      threw = /SANABEL_ADMIN_PASSWORD/.test(String(err?.message || ''));
    }
    assert.ok(threw, 'Production bootstrap must refuse creating admin without SANABEL_ADMIN_PASSWORD');
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }

  // إنشاء قاعدة مؤقتة نظيفة بكلمة مرور من متغير البيئة
  const envPass = 'StrongProdTest#9876';
  process.env.SANABEL_ADMIN_PASSWORD = envPass;
  const db = openSanabelDatabase(tempDbPath);
  if (prevAdminPass === undefined) delete process.env.SANABEL_ADMIN_PASSWORD;
  else process.env.SANABEL_ADMIN_PASSWORD = prevAdminPass;

  console.log('✓ [1/8] تأمين كلمة مرور المدير عبر SANABEL_ADMIN_PASSWORD دون كلمة مرور ثابتة في الكود');

  const server = createSanabelServer(db, {
    corsAllowedOrigins: ['https://sanabel.example.ma'],
    loginRateLimit: { windowMs: 60_000, maxAttempts: 3, maxIpAttempts: 10 },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 2. HTTP Security Headers (محلي HTTP + محاكاة HTTPS عبر X-Forwarded-Proto)
    const httpHealth = await reqRaw(baseUrl, 'GET', '/api/health');
    assert.equal(httpHealth.status, 200);
    assert.equal(httpHealth.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(httpHealth.headers.get('x-frame-options'), 'DENY');
    assert.equal(httpHealth.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok(httpHealth.headers.get('permissions-policy'));
    assert.equal(httpHealth.headers.get('cache-control'), 'no-store');
    assert.equal(
      httpHealth.headers.get('strict-transport-security'),
      null,
      'HSTS should not be sent on plain local HTTP'
    );

    const httpsHealth = await reqRaw(baseUrl, 'GET', '/api/health', {
      headers: { 'X-Forwarded-Proto': 'https' },
    });
    assert.ok(
      String(httpsHealth.headers.get('strict-transport-security') || '').includes('max-age='),
      'HSTS must be sent when behind HTTPS proxy'
    );
    console.log('✓ [2/8] ترويسات الأمان HTTP Security Headers وHSTS تعمل بدقة');

    // 3. Secure Cookies عبر HTTPS مع التوافق مع HTTP المحلي
    const loginHttp = await reqRaw(baseUrl, 'POST', '/api/auth/login', {
      body: { identifier: 'admin@alsanabel.ma', password: envPass },
    });
    assert.equal(loginHttp.status, 200);
    const httpCookie = loginHttp.headers.get('set-cookie') || '';
    assert.ok(httpCookie.includes('HttpOnly'), 'Cookie must be HttpOnly');
    assert.ok(httpCookie.includes('SameSite=Lax'), 'Cookie must be SameSite=Lax');
    assert.ok(!httpCookie.includes('Secure'), 'Local HTTP cookie must stay usable without Secure');

    const loginHttps = await reqRaw(baseUrl, 'POST', '/api/auth/login', {
      headers: { 'X-Forwarded-Proto': 'https' },
      body: { identifier: 'admin@alsanabel.ma', password: envPass },
    });
    assert.equal(loginHttps.status, 200);
    const httpsCookie = loginHttps.headers.get('set-cookie') || '';
    assert.ok(httpsCookie.includes('Secure'), 'HTTPS cookie must include Secure flag');
    const adminToken = loginHttps.json.token;
    console.log('✓ [3/8] تفعيل Secure Cookies عند HTTPS مع الحفاظ على توافق التطوير المحلي');

    // 4. Rate Limiting لحماية تسجيل الدخول من التخمين المتكرر
    for (let i = 0; i < 3; i++) {
      const fail = await reqRaw(baseUrl, 'POST', '/api/auth/login', {
        headers: { 'X-Forwarded-For': '203.0.113.55' },
        body: { identifier: 'admin@alsanabel.ma', password: `WrongPass_${i}` },
      });
      assert.equal(fail.status, 401);
    }
    const blocked = await reqRaw(baseUrl, 'POST', '/api/auth/login', {
      headers: { 'X-Forwarded-For': '203.0.113.55' },
      body: { identifier: 'admin@alsanabel.ma', password: envPass },
    });
    assert.equal(blocked.status, 429, '4th login attempt must be rate-limited with 429');
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1, 'Retry-After header must be set');
    console.log('✓ [4/8] حماية تسجيل الدخول بـ Rate Limiting (429 + Retry-After) تعمل بنجاح');

    // 5. تصدير النسخة الاحتياطية الآمنة (حصرية للمدير فقط + SHA-256 + حجب رموز الجلسات)
    const unauthBackup = await reqRaw(baseUrl, 'GET', '/api/admin/backup/export');
    assert.equal(unauthBackup.status, 401, 'Unauthenticated backup export must be 401');

    // إنشاء حساب أستاذ وحساب ولي أمر للتأكد من رفضهما بـ 403
    const createTeacher = await reqRaw(baseUrl, 'POST', '/api/admin/teachers', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        fullName: 'أستاذة اختبار الأمان',
        specialties: ['Arabe'],
        levels: ['PS'],
        autoGenerateCredentials: true,
      },
    });
    assert.equal(createTeacher.status, 201);
    const teacherLogin = await reqRaw(baseUrl, 'POST', '/api/auth/login', {
      body: {
        identifier: createTeacher.json.generatedCredentials.username,
        password: createTeacher.json.generatedCredentials.temporaryPassword,
      },
    });
    assert.equal(teacherLogin.status, 200);

    const teacherBackup = await reqRaw(baseUrl, 'GET', '/api/admin/backup/export', {
      headers: { Authorization: `Bearer ${teacherLogin.json.token}` },
    });
    assert.equal(teacherBackup.status, 403, 'Teacher must be forbidden (403) from backup export');

    const adminBackup = await reqRaw(baseUrl, 'GET', '/api/admin/backup/export', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminBackup.status, 200);
    const shaHeader = adminBackup.headers.get('x-sanabel-backup-sha256') || '';
    const computedSha = crypto.createHash('sha256').update(adminBackup.text, 'utf8').digest('hex');
    assert.equal(shaHeader, computedSha, 'Backup SHA-256 checksum header must match body');
    assert.equal(adminBackup.json.meta.tableCount, 19);
    assert.equal(adminBackup.json.meta.sessionsRedacted, true);
    assert.equal(
      adminBackup.json.tables.sessions.length,
      0,
      'Active session token hashes must NEVER be exported in backups'
    );
    console.log('✓ [5/8] تصدير النسخة الاحتياطية الآمنة (حصرية للمدير + SHA-256 + حجب الجلسات)');

    // 6. حماية ملفات النسخ الاحتياطي والبيئة وقاعدة البيانات من الوصول العام
    for (const badPath of [
      '/.env',
      '/backups/sanabel-backup.sqlite',
      '/data/sanabel.sqlite',
      '/server/app.mjs',
      '/supabase/migrations/202701010001_sanabel_postgres_production.sql',
      '/..%2F.env',
    ]) {
      const r = await reqRaw(baseUrl, 'GET', badPath);
      assert.equal(r.status, 403, `Public access to ${badPath} must be blocked with 403`);
    }
    console.log('✓ [6/8] منع الوصول العام إلى ملفات النسخ الاحتياطي و.env وقواعد البيانات (403)');

    // 7. فحص سياسة CORS (لا wildcard * + السماح للأصل المحدد فقط)
    const badOrigin = await reqRaw(baseUrl, 'GET', '/api/health', {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(
      badOrigin.headers.get('access-control-allow-origin'),
      null,
      'Unknown origin must NOT receive Access-Control-Allow-Origin'
    );
    const goodOrigin = await reqRaw(baseUrl, 'OPTIONS', '/api/health', {
      headers: { Origin: 'https://sanabel.example.ma' },
    });
    assert.equal(goodOrigin.status, 204);
    assert.equal(
      goodOrigin.headers.get('access-control-allow-origin'),
      'https://sanabel.example.ma'
    );
    assert.equal(goodOrigin.headers.get('access-control-allow-credentials'), 'true');
    console.log('✓ [7/8] سياسة CORS الصارمة (قائمة مسموحة فقط بدون wildcard *) تعمل بدقة');

    // 8. تنقية الأسرار من سجلات الأخطاء
    const leaked = new Error(
      'Failed postgresql://postgres:SuperSecret99@host:5432/db with scrypt$aa$bb and sb_secret_xyz123 and Bearer tok999'
    );
    const safe = sanitizeErrorForLog(leaked);
    assert.ok(!safe.includes('SuperSecret99'), 'Postgres password must be redacted');
    assert.ok(!safe.includes('scrypt$aa$bb'), 'scrypt hash must be redacted');
    assert.ok(!safe.includes('sb_secret_xyz123'), 'sb_secret must be redacted');
    assert.ok(!safe.includes('tok999'), 'Bearer token must be redacted');
    console.log('✓ [8/10] حجب الأسرار وكلمات المرور من سجلات الأخطاء يعمل بدقة');

    // 9. اختبار نقطة الشعار الثنائية السريعة (/api/institution/logo) مع ETag و304 + مؤشر driver في /api/health
    assert.equal(httpHealth.json.driver, 'sqlite');
    const emptyLogo = await reqRaw(baseUrl, 'GET', '/api/institution/logo');
    assert.equal(emptyLogo.status, 204, 'Empty logo must return 204 No Content');

    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const upInst = await reqRaw(baseUrl, 'PUT', '/api/admin/institution', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { logoDataUrl: tinyPng },
    });
    assert.equal(upInst.status, 200);
    assert.ok(upInst.json.institution.logoUrl.startsWith('/api/institution/logo?v='));

    const binLogo = await reqRaw(baseUrl, 'GET', '/api/institution/logo');
    assert.equal(binLogo.status, 200);
    assert.equal(binLogo.headers.get('content-type'), 'image/png');
    const etag = binLogo.headers.get('etag');
    assert.ok(etag, 'Logo response must include ETag');
    const cachedLogo = await reqRaw(baseUrl, 'GET', '/api/institution/logo', {
      headers: { 'If-None-Match': etag },
    });
    assert.equal(cachedLogo.status, 304, 'Logo ETag must return 304 Not Modified');
    console.log('✓ [9/10] نقطة الشعار السريعة (/api/institution/logo + ETag/304) ومؤشر /api/health يعملان بدقة');

    // 10. اختبار إدارة الأساتذة الكاملة: منع تكرار username (400 بدل 500)، تعطيل الجلسة، والحذف الآمن
    const dupUpdate = await reqRaw(baseUrl, 'PUT', `/api/admin/teachers/${createTeacher.json.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { username: 'admin' },
    });
    assert.equal(dupUpdate.status, 400, 'Duplicate teacher username must return 400, not 500');

    const deactivate = await reqRaw(baseUrl, 'PUT', `/api/admin/teachers/${createTeacher.json.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { isActive: false },
    });
    assert.equal(deactivate.status, 200);
    const revokedMe = await reqRaw(baseUrl, 'GET', '/api/auth/me', {
      headers: { Authorization: `Bearer ${teacherLogin.json.token}` },
    });
    assert.equal(revokedMe.status, 401, 'Deactivating a teacher must immediately revoke active sessions');

    const delTeacher = await reqRaw(baseUrl, 'DELETE', `/api/admin/teachers/${createTeacher.json.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delTeacher.status, 200, 'Deleting an unused teacher must succeed cleanly');
    console.log('✓ [10/11] إدارة الأساتذة (منع التكرار 400، التعطيل مع إلغاء الجلسة، والحذف الآمن) تعمل بدقة');

    // 11. اختبار بيانات الدخول الجديدة: أسماء المستخدمين بالاسم الحقيقي + معالجة التكرار + 4 أرقام للأطفال + 5 أرقام للأساتذة
    const bootRes = await reqRaw(baseUrl, 'GET', '/api/admin/bootstrap', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const firstClassId = bootRes.json.classes[0].id;

    // طفلان بنفس الاسم -> اسم المستخدم = الاسم ثم "الاسم 2"، وكلمة المرور = 4 أرقام فقط
    const ch1 = await reqRaw(baseUrl, 'POST', '/api/admin/children', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { fullName: 'آدم العلوي', classId: firstClassId, autoGenerateParent: true },
    });
    assert.equal(ch1.status, 201);
    assert.equal(ch1.json.generatedCredentials.username, 'آدم العلوي');
    assert.match(ch1.json.generatedCredentials.temporaryPassword, /^\d{4}$/, 'Child PIN must be exactly 4 digits');

    const ch2 = await reqRaw(baseUrl, 'POST', '/api/admin/children', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { fullName: 'آدم العلوي', classId: firstClassId, autoGenerateParent: true },
    });
    assert.equal(ch2.status, 201);
    assert.equal(ch2.json.generatedCredentials.username, 'آدم العلوي 2');
    assert.match(ch2.json.generatedCredentials.temporaryPassword, /^\d{4}$/, 'Duplicate child PIN must be exactly 4 digits');

    const ch1Login = await reqRaw(baseUrl, 'POST', '/api/auth/login', {
      body: {
        identifier: ch1.json.generatedCredentials.username,
        password: ch1.json.generatedCredentials.temporaryPassword,
      },
    });
    assert.equal(ch1Login.status, 200, 'Child/Parent must log in with child name + 4-digit PIN');

    // أستاذتان بنفس الاسم -> اسم المستخدم = الاسم ثم "الاسم 2"، وكلمة المرور = 5 أرقام فقط
    const t1 = await reqRaw(baseUrl, 'POST', '/api/admin/teachers', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { fullName: 'أ. سلمى الإدريسي', specialties: ['Arabe'], levels: ['PS'] },
    });
    assert.equal(t1.status, 201);
    assert.equal(t1.json.generatedCredentials.username, 'أ. سلمى الإدريسي');
    assert.match(t1.json.generatedCredentials.temporaryPassword, /^\d{5}$/, 'Teacher PIN must be exactly 5 digits');

    const t2 = await reqRaw(baseUrl, 'POST', '/api/admin/teachers', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { fullName: 'أ. سلمى الإدريسي', specialties: ['Français'], levels: ['MS'] },
    });
    assert.equal(t2.status, 201);
    assert.equal(t2.json.generatedCredentials.username, 'أ. سلمى الإدريسي 2');
    assert.match(t2.json.generatedCredentials.temporaryPassword, /^\d{5}$/, 'Duplicate teacher PIN must be exactly 5 digits');

    const t1LoginOld = await reqRaw(baseUrl, 'POST', '/api/auth/login', {
      body: {
        identifier: t1.json.generatedCredentials.username,
        password: t1.json.generatedCredentials.temporaryPassword,
      },
    });
    assert.equal(t1LoginOld.status, 200);

    // منع غير المدير من إعادة تعيين كلمة المرور (403)
    const forbiddenReset = await reqRaw(baseUrl, 'POST', `/api/admin/teachers/${t2.json.id}/reset-password`, {
      headers: { Authorization: `Bearer ${t1LoginOld.json.token}` },
      body: {},
    });
    assert.equal(forbiddenReset.status, 403, 'Only admin can reset teacher password');

    // إعادة تعيين كلمة مرور الأستاذة من الإدارة -> 5 أرقام جديدة + إلغاء القديمة والجلسة + سجل دون كلمة المرور
    const t1Reset = await reqRaw(baseUrl, 'POST', `/api/admin/teachers/${t1.json.id}/reset-password`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {},
    });
    assert.equal(t1Reset.status, 200);
    assert.match(t1Reset.json.temporaryPassword, /^\d{5}$/, 'Reset teacher PIN must be 5 digits');

    const oldTokenCheck = await reqRaw(baseUrl, 'GET', '/api/auth/me', {
      headers: { Authorization: `Bearer ${t1LoginOld.json.token}` },
    });
    assert.equal(oldTokenCheck.status, 401, 'Old teacher session must be invalidated after reset');

    const t1LoginNew = await reqRaw(baseUrl, 'POST', '/api/auth/login', {
      body: {
        identifier: t1.json.generatedCredentials.username,
        password: t1Reset.json.temporaryPassword,
      },
    });
    assert.equal(t1LoginNew.status, 200, 'New 5-digit PIN must allow login immediately');

    const logRow = db
      .prepare("SELECT metadata_json FROM activity_logs WHERE event_type = 'admin_teacher_password_reset' ORDER BY created_at DESC LIMIT 1")
      .get();
    assert.ok(logRow, 'Teacher password reset must be recorded in activity_logs');
    assert.ok(
      !String(logRow.metadata_json).includes(t1Reset.json.temporaryPassword),
      'Activity log must NEVER store the plaintext password'
    );
    console.log('✓ [11/11] بيانات الدخول الرقمية (4 أرقام للأطفال، 5 أرقام للأساتذة، معالجة التكرار، إعادة التعيين الآمنة)');

    console.log('\n=================================================');
    console.log('ALL STAGE 4 & PRODUCTION FIX TESTS PASSED (11/11)');
    console.log('=================================================');
  } finally {
    server.close();
    db.close();
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore Windows temp lock on cleanup
    }
  }
}

main().catch((err) => {
  console.error('[STAGE 4 SECURITY TEST FAILED]', err);
  process.exit(1);
});
