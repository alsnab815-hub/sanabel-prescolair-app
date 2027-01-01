import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openConfiguredDatabase } from './database.mjs';
import { createSanabelServer } from './app.mjs';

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

async function reqJson(baseUrl, method, urlPath, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function main() {
  loadDotEnvIfPresent();
  const databaseUrl = process.env.DATABASE_URL || '';
  if (!databaseUrl) {
    console.error('[PG-E2E] متغير DATABASE_URL غير مضبوط. أضفه في ملف .env لتشغيل اختبارات PostgreSQL الحية.');
    process.exit(1);
  }

  const configured = await openConfiguredDatabase({
    driver: 'postgres',
    databaseUrl,
    requireTables: true,
  });
  const server = createSanabelServer(configured.db);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    console.log(`[PG-E2E] Running live PostgreSQL E2E tests on ${baseUrl}...`);

    // 1. تسجيل دخول المدير بالحساب المرحّل
    const adminPassword = process.env.SANABEL_ADMIN_PASSWORD || 'Sanabel@2026';
    const adminLogin = await reqJson(baseUrl, 'POST', '/api/auth/login', {
      body: { identifier: 'admin@alsanabel.ma', password: adminPassword },
    });
    assert.equal(adminLogin.status, 200, 'Admin login on PostgreSQL must succeed');
    const adminToken = adminLogin.data.token;
    console.log('✓ [1/6] تسجيل دخول المدير على PostgreSQL بالحساب المرحّل');

    // 2. جلب لوحة الإدارة والتحليلات وسجل النشاط
    const boot = await reqJson(baseUrl, 'GET', '/api/admin/bootstrap', { token: adminToken });
    assert.equal(boot.status, 200);
    assert.ok(boot.data.levels.length >= 3, 'Levels present on PostgreSQL');
    assert.ok(boot.data.classes.length >= 7, 'Classes present on PostgreSQL');
    assert.ok(boot.data.periods.every((p) => p.code !== 'P3'), 'Only 2 approved periods active');

    const analytics = await reqJson(baseUrl, 'GET', '/api/admin/analytics', { token: adminToken });
    assert.equal(analytics.status, 200);
    assert.ok(analytics.data.overview !== null);

    const activity = await reqJson(baseUrl, 'GET', '/api/admin/activity', { token: adminToken });
    assert.equal(activity.status, 200);
    assert.ok(Array.isArray(activity.data.teacherActivities));
    console.log('✓ [2/6] لوحة الإدارة، التحليلات، وسجل النشاط تعمل على PostgreSQL');

    // 3. التحقق من فرض RLS فعلياً على قاعدة البيانات (دور authenticated + عزل ولي الأمر والأستاذ)
    const anyParent = boot.data.parents[0];
    const anyTeacher = boot.data.teachers[0];
    const allChildren = boot.data.children;

    if (anyParent && allChildren.length >= 2) {
      const parentChildIds = new Set(anyParent.children.map((c) => c.id));
      const otherChild = allChildren.find((c) => !parentChildIds.has(c.id));
      if (otherChild) {
        const visibleChildren = await configured.db.withUserContext(
          { userId: anyParent.id, role: 'parent' },
          () => configured.db.all('SELECT id FROM children')
        );
        assert.ok(
          visibleChildren.every((r) => parentChildIds.has(r.id)),
          'RLS must prevent parent from seeing any child not linked to them'
        );
        assert.ok(
          !visibleChildren.some((r) => r.id === otherChild.id),
          'RLS must block other child ID from parent query'
        );

        // التحقق من سياسة RLS الجديدة على الاستمارات: ولي الأمر لا يرى إلا sent_to_parent / viewed_by_parent لطفله فقط
        const visibleAssessments = await configured.db.withUserContext(
          { userId: anyParent.id, role: 'parent' },
          () =>
            configured.db.all(
              `SELECT a.id, a.child_id, a.validation_status,
                      COALESCE(NULLIF(u.full_name, ''), NULLIF(a.teacher_name_snapshot, ''), 'المربية / الأستاذ') AS teacher_name
               FROM assessments a
               LEFT JOIN users u ON u.id = a.teacher_id`
            )
        );
        assert.ok(
          visibleAssessments.every(
            (a) =>
              parentChildIds.has(a.child_id) &&
              (a.validation_status === 'sent_to_parent' || a.validation_status === 'viewed_by_parent') &&
              Boolean(a.teacher_name)
          ),
          'RLS must restrict parent assessments to own children AND sent_to_parent/viewed_by_parent with non-null teacher_name'
        );
      }
    }
    console.log('✓ [3/6] عزل ولي الأمر (الأطفال + الاستمارات المرسلة فقط + teacher_name_snapshot) مفروض على PostgreSQL RLS');

    if (anyTeacher) {
      const assignedClassIds = new Set(anyTeacher.assignments.map((a) => a.classId));
      const visibleByTeacher = await configured.db.withUserContext(
        { userId: anyTeacher.id, role: 'teacher' },
        () => configured.db.all('SELECT id, class_id FROM children')
      );
      assert.ok(
        visibleByTeacher.every((r) => assignedClassIds.has(r.class_id)),
        'RLS must restrict teacher to assigned classes only'
      );

      // التأكد أن الأستاذ لا يمكنه قراءة activity_logs تحت RLS
      const teacherLogs = await configured.db.withUserContext(
        { userId: anyTeacher.id, role: 'teacher' },
        () => configured.db.all('SELECT id FROM activity_logs')
      );
      assert.equal(teacherLogs.length, 0, 'RLS must block teacher from reading activity_logs');
    }
    console.log('✓ [4/6] عزل الأستاذ (الأقسام المسندة + منع سجل النشاط) مفروض على مستوى PostgreSQL RLS');

    // 5. اختبار التقرير الفردي والمقارنة عبر الفترتين
    if (allChildren.length > 0) {
      const ch = allChildren[0];
      const rep = await reqJson(
        baseUrl,
        'GET',
        `/api/admin/reports/child?childId=${encodeURIComponent(ch.id)}`,
        { token: adminToken }
      );
      assert.equal(rep.status, 200);
      assert.ok(Array.isArray(rep.data.sections));

      const cmp = await reqJson(
        baseUrl,
        'GET',
        `/api/admin/progress/child?childId=${encodeURIComponent(ch.id)}`,
        { token: adminToken }
      );
      assert.equal(cmp.status, 200);
      assert.ok(Array.isArray(cmp.data.periodSnapshots));
    }
    console.log('✓ [5/6] التقارير الفردية والمقارنة عبر الفترتين تعملان على PostgreSQL');

    // 6. التأكد من عدم قبول طلبات غير مصادق عليها + فحص /api/health و/api/institution/logo على PostgreSQL
    const unauth = await reqJson(baseUrl, 'GET', '/api/admin/bootstrap');
    assert.equal(unauth.status, 401);

    const health = await reqJson(baseUrl, 'GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.driver, 'postgres', '/api/health must confirm postgres driver');

    const logoRes = await fetch(`${baseUrl}/api/institution/logo`);
    assert.ok(logoRes.status === 200 || logoRes.status === 204, 'Logo endpoint must succeed on PostgreSQL');
    if (logoRes.status === 200) {
      assert.ok(String(logoRes.headers.get('content-type') || '').startsWith('image/'));
      assert.ok(logoRes.headers.get('etag'));
    }
    console.log('✓ [6/6] حماية المصادقة، /api/health (postgres)، و/api/institution/logo تعمل على PostgreSQL');

    console.log('\n=================================================');
    console.log('ALL POSTGRESQL LIVE VERIFICATION TESTS PASSED (6/6)');
    console.log('=================================================');
  } finally {
    server.close();
    await configured.close();
  }
}

main().catch((err) => {
  console.error('[PG-E2E FAILED]', err);
  process.exit(1);
});
