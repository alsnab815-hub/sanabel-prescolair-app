/**
 * اختبار شامل لثبات بيانات الدخول عبر تحديثات التطبيق وخيار «تذكر بيانات تسجيل الدخول»:
 * 1. بقاء بيانات دخول الطفل (اسم المستخدم + كلمة المرور) كما هي بعد تعديل بيانات الطفل (الاسم/القسم/المستوى)
 *    وبعد محاكاة تحديث التطبيق وإعادة فتح قاعدة البيانات وتشغيل ترقياتها.
 * 2. بقاء بيانات دخول الأستاذ/المربية كما هي بعد تحديث التطبيق وتعديل بياناته وأقسامه.
 * 3. عدم إعادة توليد كلمات المرور عند إعادة تشغيل/إعادة نشر التطبيق أو فتح لوحة طباعة البيانات.
 * 4. عمل خيار «تذكر بيانات تسجيل الدخول» عند تفعيله (كوكي HttpOnly دائم Max-Age=2592000 + جلسة 30 يوماً).
 * 5. عدم حفظ جلسة دائمة عند ترك الخيار غير مفعّل (كوكي جلسة مؤقتة بدون Max-Age + جلسة 12 ساعة).
 * 6. سلامة تسجيل الخروج (حذف الجلسة من الخادم + Max-Age=0 + رفض 401 بعد الخروج) ورفض الجلسات المنتهية الصلاحية.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openSanabelDatabase } from './db.mjs';
import { createSanabelServer } from './app.mjs';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sanabel-cred-remember-test-'));
const dbPath = path.join(tempDir, 'persist.sqlite');
const TEST_ADMIN_PASSWORD = process.env.SANABEL_ADMIN_PASSWORD || 'Sanabel@2026';
process.env.SANABEL_ADMIN_PASSWORD = TEST_ADMIN_PASSWORD;

async function startInstance() {
  const db = openSanabelDatabase(dbPath);
  const server = createSanabelServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    db,
    server,
    baseUrl,
    async close() {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      db.close();
    },
  };
}

async function req(baseUrl, urlPath, { method = 'GET', token, cookie, body, headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (cookie) h.Cookie = cookie;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return {
    status: res.status,
    json,
    setCookie: res.headers.get('set-cookie') || '',
  };
}

try {
  console.log('[CRED-REMEMBER-TEST] Starting credential persistence & Remember-Me tests...');

  // =========================================================================
  // التشغيل الأول (الإصدار 1): إنشاء حساب طفل وحساب أستاذ وتسجيل الدخول بهما
  // =========================================================================
  let inst = await startInstance();

  const adminLogin = await req(inst.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { identifier: 'admin@alsanabel.ma', password: TEST_ADMIN_PASSWORD },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token;

  const boot = await req(inst.baseUrl, '/api/admin/bootstrap', { token: adminToken });
  const clsPS = boot.json.classes.find((c) => c.code === 'CLP1');
  const clsMS = boot.json.classes.find((c) => c.code === 'CLM1');
  assert.ok(clsPS && clsMS);

  // إنشاء طفل (يولّد حساب ولي الأمر تلقائياً مرة واحدة فقط)
  const childRes = await req(inst.baseUrl, '/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'سلمى بنعلي', classId: clsPS.id },
  });
  assert.equal(childRes.status, 201);
  const childCred = childRes.json.generatedCredentials;
  assert.ok(childCred?.username && /^\d{4}$/.test(childCred.temporaryPassword));

  // إنشاء أستاذة (يولّد كلمة مرور رقمية مرة واحدة فقط)
  const teacherRes = await req(inst.baseUrl, '/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. فاطمة الزهراء',
      specialties: ['Arabe'],
      levels: ['PS', 'MS'],
    },
  });
  assert.equal(teacherRes.status, 201);
  const teacherCred = teacherRes.json.generatedCredentials;
  assert.ok(teacherCred?.username && /^\d{5}$/.test(teacherCred.temporaryPassword));

  const parentHashBefore = inst.db
    .prepare('SELECT username, password_hash FROM users WHERE id = ?')
    .get(childCred.parentId);
  const teacherHashBefore = inst.db
    .prepare('SELECT username, password_hash FROM users WHERE id = ?')
    .get(teacherRes.json.id);

  // تسجيل الدخول الأولي قبل التحديث
  assert.equal(
    (
      await req(inst.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { identifier: childCred.username, password: childCred.temporaryPassword },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await req(inst.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { identifier: teacherCred.username, password: teacherCred.temporaryPassword },
      })
    ).status,
    200
  );

  // التحقق من قاعدة اسم المستخدم من كلمة واحدة للأطفال ومعالجة التكرار (بدون مسافات)
  assert.ok(!/\s/.test(childCred.username), `Child username must be a single word without spaces: ${childCred.username}`);
  const childDup = await req(inst.baseUrl, '/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'سلمى بنعلي', classId: clsPS.id },
  });
  assert.equal(childDup.status, 201);
  assert.equal(childDup.json.generatedCredentials.username, `${childCred.username}2`);

  // اختبار طباعة بيانات دخول الأساتذة جماعياً (بدون تغيير كلمات المرور) + تعديل اسم المستخدم + تجديد كلمة المرور
  const teacherBatchPrint = await req(inst.baseUrl, '/api/admin/teachers/credentials/reset', {
    method: 'POST',
    token: adminToken,
    body: { teacherIds: [teacherRes.json.id], resetPasswords: false },
  });
  assert.equal(teacherBatchPrint.status, 200);
  assert.equal(
    teacherBatchPrint.json.credentials[0].temporaryPassword,
    teacherCred.temporaryPassword,
    'Teacher batch print must return existing PIN without changing password'
  );

  // تعديل اسم مستخدم الأستاذة مع الاحتفاظ بكلمة المرور الحالية
  const renameTeacher = await req(inst.baseUrl, `/api/admin/teachers/${teacherRes.json.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      fullName: 'أ. فاطمة الزهراء',
      username: 'fatima.renamed',
      specialties: ['Arabe'],
      levels: ['PS', 'MS'],
    },
  });
  assert.equal(renameTeacher.status, 200);
  assert.equal(
    (
      await req(inst.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { identifier: 'fatima.renamed', password: teacherCred.temporaryPassword },
      })
    ).status,
    200,
    'Teacher must be able to login with new username and old password'
  );
  // إعادة الاسم الأصلي لمتابعة باقي الاختبارات
  await req(inst.baseUrl, `/api/admin/teachers/${teacherRes.json.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      fullName: 'أ. فاطمة الزهراء',
      username: teacherCred.username,
      specialties: ['Arabe'],
      levels: ['PS', 'MS'],
    },
  });

  // منع غير المدير (ولي أمر أو أستاذ) من استخدام نقاط إدارة بيانات الدخول (403)
  const parentTokTmp = (
    await req(inst.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: childCred.username, password: childCred.temporaryPassword },
    })
  ).json.token;
  assert.equal(
    (
      await req(inst.baseUrl, '/api/admin/teachers/credentials/reset', {
        method: 'POST',
        token: parentTokTmp,
        body: { resetPasswords: false },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await req(inst.baseUrl, `/api/admin/teachers/${teacherRes.json.id}/reset-password`, {
        method: 'POST',
        token: parentTokTmp,
        body: {},
      })
    ).status,
    403
  );

  // تعديل بيانات الطفل (تغيير الاسم والقسم والمستوى) -> لا تتغير بيانات الدخول
  const editChild = await req(inst.baseUrl, `/api/admin/children/${childRes.json.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { fullName: 'سلمى بنعلي المحدثة', classId: clsMS.id },
  });
  assert.equal(editChild.status, 200);

  // جلب بيانات الإدارة بعد التعديل + اختبار الطباعة الجماعية -> لا يُعيد توليد كلمات المرور بل يُرجع نفس الرمز الأصلي دون تغيير
  const bootAfterEdit = await req(inst.baseUrl, '/api/admin/bootstrap', { token: adminToken });
  assert.equal(bootAfterEdit.status, 200);
  const editedChildRow = bootAfterEdit.json.children.find((c) => c.id === childRes.json.id);
  assert.equal(editedChildRow.fullName, 'سلمى بنعلي المحدثة');
  assert.equal(editedChildRow.classCode, 'CLM1');
  assert.equal(
    editedChildRow.parents[0].username,
    childCred.username,
    'Editing child name/class/level must NEVER change parent username'
  );
  assert.equal(
    editedChildRow.parents[0].savedPin,
    childCred.temporaryPassword,
    'Admin bootstrap must return the exact same original PIN from encrypted vault without changing it'
  );

  // استدعاء نقطة الطباعة الجماعية بدون forceReset -> تُرجع نفس الرمز الأصلي دون تغيير password_hash
  const bulkPrintRes = await req(inst.baseUrl, '/api/admin/credentials/reset', {
    method: 'POST',
    token: adminToken,
    body: { childIds: [childRes.json.id], resetPasswords: true },
  });
  assert.equal(bulkPrintRes.status, 200);
  assert.equal(
    bulkPrintRes.json.credentials[0].temporaryPassword,
    childCred.temporaryPassword,
    'Bulk print must NEVER change existing child password'
  );

  // تعديل بيانات الأستاذة دون إدخال كلمة مرور جديدة -> لا تتغير كلمة مرورها
  const editTeacher = await req(inst.baseUrl, `/api/admin/teachers/${teacherRes.json.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      fullName: 'أ. فاطمة الزهراء المحدثة',
      specialties: ['Arabe', 'Coran'],
      levels: ['PS', 'MS'],
      classIds: [clsPS.id],
    },
  });
  assert.equal(editTeacher.status, 200);

  // =========================================================================
  // محاكاة تحديث التطبيق وإعادة النشر وإعادة فتح قاعدة البيانات وتشغيل الترقيات
  // =========================================================================
  await inst.close();
  inst = await startInstance();

  const parentHashAfter = inst.db
    .prepare('SELECT username, password_hash FROM users WHERE id = ?')
    .get(childCred.parentId);
  const teacherHashAfter = inst.db
    .prepare('SELECT username, password_hash FROM users WHERE id = ?')
    .get(teacherRes.json.id);

  assert.deepEqual(parentHashAfter, parentHashBefore, 'Child/Parent credentials must remain identical after update');
  assert.deepEqual(teacherHashAfter, teacherHashBefore, 'Teacher credentials must remain identical after update');

  // تسجيل الدخول بعد التحديث بنفس البيانات القديمة تماماً
  const childLoginAfter = await req(inst.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { identifier: childCred.username, password: childCred.temporaryPassword },
  });
  assert.equal(childLoginAfter.status, 200, 'Child login must still work with original credentials after app update');

  const teacherLoginAfter = await req(inst.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { identifier: teacherCred.username, password: teacherCred.temporaryPassword },
  });
  assert.equal(teacherLoginAfter.status, 200, 'Teacher login must still work with original credentials after app update');
  console.log('✓ [1/4] ثبات بيانات دخول الطفل والأستاذة بعد تعديل الملفات وإعادة التشغيل وتحديث التطبيق');

  // =========================================================================
  // اختبار خيار «تذكر بيانات تسجيل الدخول» غير مفعّل (افتراضي)
  // =========================================================================
  const loginNoRemember = await req(inst.baseUrl, '/api/auth/login', {
    method: 'POST',
    headers: { 'X-Forwarded-Proto': 'https' },
    body: {
      identifier: childCred.username,
      password: childCred.temporaryPassword,
      rememberMe: false,
    },
  });
  assert.equal(loginNoRemember.status, 200);
  assert.equal(loginNoRemember.json.rememberMe, false);
  assert.ok(loginNoRemember.setCookie.includes('HttpOnly'), 'Session cookie must be HttpOnly');
  assert.ok(loginNoRemember.setCookie.includes('SameSite=Lax'), 'Session cookie must set SameSite=Lax');
  assert.ok(loginNoRemember.setCookie.includes('Secure'), 'Session cookie must set Secure on HTTPS');
  assert.ok(
    !loginNoRemember.setCookie.includes('Max-Age='),
    'When rememberMe is false, cookie must be session-only (no Max-Age)'
  );
  console.log('✓ [2/4] عدم تفعيل خيار التذكر ينشئ كوكي جلسة مؤقتة HttpOnly بدون Max-Age');

  // =========================================================================
  // اختبار خيار «تذكر بيانات تسجيل الدخول» مفعّل (rememberMe: true)
  // =========================================================================
  const loginRemember = await req(inst.baseUrl, '/api/auth/login', {
    method: 'POST',
    headers: { 'X-Forwarded-Proto': 'https' },
    body: {
      identifier: childCred.username,
      password: childCred.temporaryPassword,
      rememberMe: true,
    },
  });
  assert.equal(loginRemember.status, 200);
  assert.equal(loginRemember.json.rememberMe, true);
  assert.ok(loginRemember.setCookie.includes('HttpOnly'));
  assert.ok(loginRemember.setCookie.includes('SameSite=Lax'));
  assert.ok(loginRemember.setCookie.includes('Secure'));
  assert.ok(
    loginRemember.setCookie.includes('Max-Age=2592000'),
    'When rememberMe is true, cookie must persist for 30 days (Max-Age=2592000)'
  );

  // الدخول اللاحق عبر الكوكي فقط (دون إعادة إدخال كلمة المرور)
  const sidCookie = loginRemember.setCookie.split(';')[0];
  const meWithCookie = await req(inst.baseUrl, '/api/auth/me', { cookie: sidCookie });
  assert.equal(meWithCookie.status, 200);
  assert.equal(meWithCookie.json.user.id, childCred.parentId);
  console.log('✓ [3/4] تفعيل خيار «تذكر بيانات تسجيل الدخول» ينشئ جلسة دائمة HttpOnly لمدة 30 يوماً دون حفظ كلمة المرور');

  // =========================================================================
  // اختبار تسجيل الخروج اليدوي وانتهاء صلاحية الجلسة
  // =========================================================================
  const logoutRes = await req(inst.baseUrl, '/api/auth/logout', {
    method: 'POST',
    cookie: sidCookie,
    headers: { 'X-Forwarded-Proto': 'https' },
  });
  assert.equal(logoutRes.status, 200);
  assert.ok(logoutRes.setCookie.includes('Max-Age=0'), 'Logout must clear session cookie immediately');

  const meAfterLogout = await req(inst.baseUrl, '/api/auth/me', { cookie: sidCookie });
  assert.equal(meAfterLogout.status, 401, 'Session must be rejected with 401 after manual logout');

  // محاكاة انتهاء صلاحية جلسة rememberMe -> يجب رفضها بـ 401
  const loginToExpire = await req(inst.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: {
      identifier: teacherCred.username,
      password: teacherCred.temporaryPassword,
      rememberMe: true,
    },
  });
  const expCookie = loginToExpire.setCookie.split(';')[0];
  inst.db
    .prepare("UPDATE sessions SET expires_at = '2020-01-01T00:00:00.000Z' WHERE user_id = ?")
    .run(teacherRes.json.id);
  const meExpired = await req(inst.baseUrl, '/api/auth/me', { cookie: expCookie });
  assert.equal(meExpired.status, 401, 'Expired remembered session must be rejected with 401');
  console.log('✓ [4/4] سلامة تسجيل الخروج (مسح الجلسة والكوكي) ورفض الجلسات المنتهية الصلاحية (401)');

  console.log('\n==============================================================');
  console.log('ALL CREDENTIAL PERSISTENCE & REMEMBER-ME TESTS PASSED (4/4)');
  console.log('==============================================================');
} finally {
  if (typeof inst !== 'undefined' && inst) {
    try {
      await inst.close();
    } catch {
      // ignore
    }
  }
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // ignore Windows temp cleanup lock
  }
}
process.exit(0);
