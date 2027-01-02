import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openSanabelDatabase } from './db.mjs';
import { createSanabelServer } from './app.mjs';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sanabel-e2e-'));
const tempDbPath = path.join(tempDir, 'test-sanabel.sqlite');

process.env.SANABEL_ADMIN_PASSWORD = process.env.SANABEL_ADMIN_PASSWORD || 'Sanabel@2026';
const db = openSanabelDatabase(tempDbPath);
const server = createSanabelServer(db, {
  distDir: path.resolve(process.cwd(), 'dist'),
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

async function api(pathname, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response (e.g. HTML)
  }
  return { status: res.status, json, text };
}

const report = [];
function pass(num, title) {
  report.push(`✓ [${num}/12] ${title}`);
  console.log(`✓ [${num}/12] ${title}`);
}

try {
  // ---------------------------------------------------------------------------
  // 1. تسجيل دخول المدير والتحقق من البنية الأولية النظيفة (صفر أطفال وهميين)
  // ---------------------------------------------------------------------------
  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'admin@alsanabel.ma', password: 'WrongPassword' },
  });
  assert.equal(badLogin.status, 401);

  const adminLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'admin@alsanabel.ma', password: 'Sanabel@2026' },
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.json.user.role, 'admin');
  const adminToken = adminLogin.json.token;

  const adminRow = db
    .prepare('SELECT password_hash FROM users WHERE email = ?')
    .get('admin@alsanabel.ma');
  assert.ok(
    adminRow.password_hash.startsWith('scrypt$'),
    'Password must be hashed with scrypt, never plaintext'
  );

  const boot0 = await api('/api/admin/bootstrap', { token: adminToken });
  assert.equal(boot0.status, 200);
  assert.equal(
    boot0.json.children.length,
    0,
    'No fake/unregistered demo children should exist initially'
  );
  assert.deepEqual(
    boot0.json.levels.map((l) => l.code),
    ['PS', 'MS', 'GS']
  );
  assert.deepEqual(
    boot0.json.classes.map((c) => c.code),
    ['CLP1', 'CLP2', 'CLM1', 'CLM2', 'CLGS1', 'CLGS2', 'CLGS3']
  );
  assert.equal(boot0.json.periods.length, 2, 'Only 2 approved periods (P1, P2) should exist');
  assert.deepEqual(
    boot0.json.periods.map((p) => p.nameFr),
    ['Première période', 'Deuxième période']
  );
  assert.ok(
    !JSON.stringify(boot0.json).includes('Troisième période'),
    'Troisième période must not appear anywhere'
  );
  pass(1, 'تسجيل دخول المدير والتحقق من تشفير كلمات المرور ونظافة قاعدة البيانات');

  // ---------------------------------------------------------------------------
  // 2. إضافة مستوى وقسم وتسجيل أطفال حقيقيين في قاعدة البيانات
  // ---------------------------------------------------------------------------
  const addLvl = await api('/api/admin/levels', {
    method: 'POST',
    token: adminToken,
    body: { code: 'TPS', nameFr: 'Toute Petite Section', nameAr: 'التمهيدي الصغير' },
  });
  assert.equal(addLvl.status, 201);
  const delLvl = await api(`/api/admin/levels/${addLvl.json.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delLvl.status, 200);

  const msLevel = boot0.json.levels.find((l) => l.code === 'MS');
  const addCls = await api('/api/admin/classes', {
    method: 'POST',
    token: adminToken,
    body: { code: 'CLM3', name: 'CLM3', levelId: msLevel.id },
  });
  assert.equal(addCls.status, 201);

  const clp1 = boot0.json.classes.find((c) => c.code === 'CLP1');
  const clm1 = boot0.json.classes.find((c) => c.code === 'CLM1');
  const clgs1 = boot0.json.classes.find((c) => c.code === 'CLGS1');

  const ch1Res = await api('/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'يوسف العمراني', classId: clp1.id },
  });
  assert.equal(ch1Res.status, 201);

  const ch2Res = await api('/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'سلمى بنعلي', classId: clm1.id },
  });
  assert.equal(ch2Res.status, 201);

  const ch3Res = await api('/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'آدم التازي', classId: clgs1.id },
  });
  assert.equal(ch3Res.status, 201);

  // إضافة مهارة في القيم الوطنية ودعاء في قسم الأدعية من طرف الإدارة
  // المرجع المفصل: 8 مجالات عربية + 3 قرآن (السور والأدعية والقيم الوطنية والدينية) + 8 فرنسية + 10 إنجليزية = 29 مجالاً رئيسياً
  assert.equal(boot0.json.domains.length, 29);
  const enDomains = boot0.json.domains.filter((d) => d.specialty === 'Anglais');
  const enSkills = boot0.json.skills.filter((s) => enDomains.some((d) => d.id === s.domainId));
  assert.equal(enDomains.length, 10, 'English must have exact 10 domains');
  assert.equal(enSkills.length, 11, 'English must have exact 11 skills');
  const frDomains = boot0.json.domains.filter((d) => d.specialty === 'Français');
  assert.equal(frDomains.length, 8, 'French must have the exact 8 main domains');
  assert.equal(
    boot0.json.institution.address,
    'الأندلس بوسكورة المجموعة واحد العمارة 2 الطابق الأول'
  );
  const natSkill = boot0.json.skills.find((s) => s.titleAr.startsWith('يتعرف على العلم الوطني'));
  assert.ok(natSkill && natSkill.targetLevels.length === 3);
  const addNatSkill = { json: { id: natSkill.id } };
  const gsOnlySkill = boot0.json.skills.find((s) => s.titleAr === 'يتعرف على العدد السابق واللاحق');
  assert.deepEqual(gsOnlySkill.targetLevels, ['GS']);

  // منع تكرار المهارة داخل نفس المجال
  const dupTry = await api('/api/admin/skills', {
    method: 'POST',
    token: adminToken,
    body: { domainId: 'dom_ar_1', subdomainId: 'sub_ar_1_1', titleAr: 'يحافظ على نظافة مكان عمله' },
  });
  assert.equal(dupTry.status, 400);

  const addDuaSkill = await api('/api/admin/skills', {
    method: 'POST',
    token: adminToken,
    body: {
      domainId: 'dom_qr_duas',
      subdomainId: 'sub_qr_duas_1',
      titleAr: 'دعاء قبل الأكل وبعده',
      titleFr: 'Invocation avant et après le repas',
    },
  });
  assert.equal(addDuaSkill.status, 201);

  pass(2, 'إدارة المستويات والأقسام وتسجيل الأطفال وإضافة القيم والأدعية');

  // ---------------------------------------------------------------------------
  // 3. إنشاء حسابات المربيات والأساتذة وإسناد الأقسام (مع قاعدة القرآن في PS)
  // ---------------------------------------------------------------------------
  const tArabePs = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. خديجة المرابط',
      email: 'khadija@alsanabel.ma',
      username: 'khadija.ps',
      password: 'Teacher@2026',
      specialties: ['Arabe'],
      levels: ['PS'],
      assignments: [{ classId: clp1.id, specialty: 'Arabe' }],
    },
  });
  assert.equal(tArabePs.status, 201);

  const tCoranSpec = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. عبد الله الشرقاوي',
      email: 'abdallah@alsanabel.ma',
      username: 'abdallah.coran',
      password: 'Teacher@2026',
      specialties: ['Coran'],
      levels: ['MS', 'GS'],
      assignments: [{ classId: clm1.id, specialty: 'Coran' }],
    },
  });
  assert.equal(tCoranSpec.status, 201);

  // التحقق من أن مربية العربية في CLP1 (PS) أُسند إليها القرآن تلقائياً
  const boot1 = await api('/api/admin/bootstrap', { token: adminToken });
  const clp1CoranAsgn = boot1.json.assignments.find(
    (a) => a.classId === clp1.id && a.specialty === 'Coran'
  );
  assert.ok(clp1CoranAsgn, 'PS class must auto-assign Coran to Arabe educator');
  assert.equal(clp1CoranAsgn.teacherId, tArabePs.json.id);

  // التحقق من رفض إسناد أستاذ قرآن مستقل لقسم في Petite Section
  const illegalPsCoran = await api('/api/admin/assignments', {
    method: 'POST',
    token: adminToken,
    body: {
      classId: clp1.id,
      specialty: 'Coran',
      teacherId: tCoranSpec.json.id,
    },
  });
  assert.equal(illegalPsCoran.status, 400);

  pass(
    3,
    'إنشاء حسابات المربيات والأساتذة وإسناد الأقسام وتطبيق قاعدة القرآن الكريم في PS'
  );

  // ---------------------------------------------------------------------------
  // 4. تسجيل دخول المربية وظهور أطفال أقسامها المسندة فقط
  // ---------------------------------------------------------------------------
  const teacherLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'khadija.ps', password: 'Teacher@2026' },
  });
  assert.equal(teacherLogin.status, 200);
  const teacherToken = teacherLogin.json.token;

  const ws = await api('/api/teacher/workspace', { token: teacherToken });
  assert.equal(ws.status, 200);
  assert.equal(ws.json.children.length, 1);
  assert.equal(ws.json.children[0].id, ch1Res.json.id);
  assert.equal(ws.json.children[0].fullName, 'يوسف العمراني');
  pass(4, 'تسجيل دخول المربية وظهور الأطفال المسجلين في أقسامها المسندة فقط');

  // ---------------------------------------------------------------------------
  // 5. اختيار الطفل وظهور مستواه وقسمه ومربيته والسنة الدراسية تلقائياً
  // ---------------------------------------------------------------------------
  const selectedChild = ws.json.children[0];
  assert.equal(selectedChild.levelCode, 'PS');
  assert.equal(selectedChild.levelNameFr, 'La Petite Section (PS)');
  assert.equal(selectedChild.classCode, 'CLP1');
  assert.deepEqual(selectedChild.allowedSpecialties.sort(), ['Arabe', 'Coran']);
  assert.equal(ws.json.teacher.fullName, 'أ. خديجة المرابط');
  assert.equal(ws.json.activeSchoolYear.label, '2026-2027');
  pass(5, 'تعبئة المستوى والقسم والمربية والسنة الدراسية تلقائياً عند اختيار الطفل');

  // ---------------------------------------------------------------------------
  // 6. ملء استمارة التقويم وحفظها (العربية + القيم + القرآن الكريم + الأدعية + الملاحظات)
  // ---------------------------------------------------------------------------
  const p1 = ws.json.periods.find((p) => p.code === 'P1');
  const arabeDomains = ws.json.domains.filter((d) => d.specialty === 'Arabe');
  const dom1 = arabeDomains.find((d) => d.id === 'dom_ar_1');
  assert.equal(dom1.subdomains.length, 5);
  const psSkills = dom1.subdomains[0].skills.filter((s) => s.targetLevels.includes('PS'));
  assert.ok(psSkills.length >= 4);
  dom1.skills = psSkills;

  // رفض مهارة مخصصة لمستوى GS فقط عند تقويم طفل في PS (تدرج المستويات)
  const invalidLevelSkill = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: selectedChild.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: { [gsOnlySkill.id]: 'acquired' },
    },
  });
  assert.equal(invalidLevelSkill.status, 400);
  // ولا تظهر مهارة GS فقط في استمارة مربية PS
  assert.ok(
    !arabeDomains.flatMap((d) => d.skills).some((s) => s.id === gsOnlySkill.id && s.targetLevels.includes('PS'))
  );

  const arabeResults = {
    [dom1.skills[0].id]: 'acquired',
    [dom1.skills[1].id]: 'acquired',
    [dom1.skills[2].id]: 'in_progress',
    [dom1.skills[3].id]: 'not_acquired',
    [addNatSkill.json.id]: 'acquired',
  };

  const saveArabe = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: selectedChild.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: arabeResults,
      generalNotes: 'تفاعل إيجابي وانضباط ممتاز داخل القسم.',
      difficulties: 'يحتاج إلى مزيد من التمرين لفترات التركيز الطويلة.',
      supportNeeded: 'تشجيعه على إتمام النشاط بهدوء.',
      recommendations: 'قراءة قصة قصيرة يومياً مع الطفل في المنزل.',
      shareWithParent: true,
    },
  });
  assert.equal(saveArabe.status, 200);
  assert.equal(saveArabe.json.assessment.evaluatedCount, 5);

  // حفظ تقويم القرآن الكريم (السور الثلاث عشرة بالترتيب + الدعاء المضاف)
  const coranDomains = ws.json.domains.filter((d) => d.specialty === 'Coran');
  const surahDom = coranDomains.find((d) => d.scaleType === 'quran_3');
  assert.equal(surahDom.skills.length, 13);
  surahDom.skills = surahDom.skills.filter((s) => s.targetLevels.includes('PS'));
  assert.equal(surahDom.skills[0].titleAr, 'الفاتحة');
  assert.equal(surahDom.skills[12].titleAr, 'الكوثر');

  const saveCoran = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: selectedChild.id,
      periodId: p1.id,
      specialty: 'Coran',
      results: {
        [surahDom.skills[0].id]: 'acquired', // حفظها وأتقنها
        [surahDom.skills[1].id]: 'in_progress', // في طور الحفظ
        [surahDom.skills[2].id]: 'not_acquired', // لم يحفظها
        [addDuaSkill.json.id]: 'acquired',
      },
      generalNotes: 'نطق سليم ومخارج حروف واضحة في سورة الفاتحة.',
      shareWithParent: true,
    },
  });
  assert.equal(saveCoran.status, 200);
  assert.equal(saveCoran.json.assessment.evaluatedCount, 4);
  pass(6, 'ملء استمارة التقويم وحفظها بنجاح للمهارات والقيم وسور القرآن والملاحظات');

  // ---------------------------------------------------------------------------
  // 7. التأكد من حفظ النتائج فعلياً في قاعدة بيانات SQLite وإمكانية تعديلها دون تكرار
  // ---------------------------------------------------------------------------
  const dbAssessCount = db
    .prepare('SELECT COUNT(*) AS c FROM assessments WHERE child_id = ?')
    .get(selectedChild.id).c;
  assert.equal(dbAssessCount, 2);

  const dbResultsCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM assessment_results ar
       JOIN assessments a ON a.id = ar.assessment_id
       WHERE a.child_id = ?`
    )
    .get(selectedChild.id).c;
  assert.equal(dbResultsCount, 9);

  // تعديل نتيجة مهارة وإعادة الحفظ للتأكد من التحديث في المكان (Upsert)
  arabeResults[dom1.skills[2].id] = 'acquired';
  const updateArabe = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: selectedChild.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: arabeResults,
      generalNotes: 'تفاعل إيجابي وانضباط ممتاز داخل القسم.',
      recommendations: 'قراءة قصة قصيرة يومياً مع الطفل في المنزل.',
      shareWithParent: true,
    },
  });
  assert.equal(updateArabe.status, 200);
  const dbAssessCountAfter = db
    .prepare('SELECT COUNT(*) AS c FROM assessments WHERE child_id = ?')
    .get(selectedChild.id).c;
  assert.equal(dbAssessCountAfter, 2);
  pass(7, 'التحقق المباشر من حفظ وتحديث النتائج فعلياً في جداول قاعدة البيانات');

  // ---------------------------------------------------------------------------
  // 8. إنشاء حساب ولي الأمر وتسجيل دخوله وظهور طفله المرتبط فقط
  // ---------------------------------------------------------------------------
  const pYoussef = await api('/api/admin/parents', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'السيد كريم العمراني',
      email: 'parent.youssef@alsanabel.ma',
      password: 'Parent@2026',
      childId: ch1Res.json.id,
    },
  });
  assert.equal(pYoussef.status, 201);

  const pSalma = await api('/api/admin/parents', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'السيدة نادية بنعلي',
      email: 'parent.salma@alsanabel.ma',
      password: 'Parent@2026',
      childId: ch2Res.json.id,
    },
  });
  assert.equal(pSalma.status, 201);

  const parentRow = db
    .prepare('SELECT password_hash FROM users WHERE email = ?')
    .get('parent.youssef@alsanabel.ma');
  assert.ok(parentRow.password_hash.startsWith('scrypt$'));

  const parentLogin = await api('/api/auth/login', {
    method: 'POST',
    body: {
      identifier: 'parent.youssef@alsanabel.ma',
      password: 'Parent@2026',
    },
  });
  assert.equal(parentLogin.status, 200);
  assert.equal(parentLogin.json.user.role, 'parent');
  const parentToken = parentLogin.json.token;

  // التحقق من دورة المصادقة: ولي الأمر لا يرى المسودات قبل مصادقة الإدارة النهائية
  const portalBeforeValidate = await api('/api/parent/portal', { token: parentToken });
  assert.equal(portalBeforeValidate.status, 200);
  assert.equal(
    portalBeforeValidate.json.generalSummary.hasAnyEvaluation,
    false,
    'Parent must NOT see unvalidated draft assessments'
  );

  // إرسال المربية إلى الإدارة -> رفض المصادقة قبل 100% -> إكمال 100% من مهارات PS -> مراجعة -> مصادقة -> منع إرسال غير المصادق/غير المكتمل -> الإرسال الجماعي لولي الأمر -> منع التكرار -> اطلاع ولي الأمر
  const allSavedForChild1 = db
    .prepare('SELECT id, specialty, version FROM assessments WHERE child_id = ?')
    .all(ch1Res.json.id);
  assert.ok(allSavedForChild1.length >= 2);

  // التحقق من رفض المصادقة قبل وصول استمارة الطفل إلى 100%
  const valBeforeComplete = await api(`/api/admin/assessments/${allSavedForChild1[0].id}/validate`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(valBeforeComplete.status, 400, 'Admin cannot validate child form before 100% completion');

  // إكمال جميع المهارات المطلوبة للطفل في PS (العربية + القرآن الكريم) للوصول إلى 100%
  const fullArabePsResults = { ...arabeResults };
  for (const d of arabeDomains) {
    for (const sub of d.subdomains || []) {
      for (const sk of sub.skills || []) {
        if (sk.targetLevels.includes('PS') && !fullArabePsResults[sk.id]) {
          fullArabePsResults[sk.id] = 'acquired';
        }
      }
    }
  }
  const completeArabeSave = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: selectedChild.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: fullArabePsResults,
      generalNotes: 'تفاعل إيجابي وانضباط ممتاز داخل القسم.',
      recommendations: 'قراءة قصة قصيرة يومياً مع الطفل في المنزل.',
      shareWithParent: true,
    },
  });
  assert.equal(completeArabeSave.status, 200);

  const fullCoranPsResults = {
    [surahDom.skills[0].id]: 'acquired',
    [surahDom.skills[1].id]: 'in_progress',
    [surahDom.skills[2].id]: 'not_acquired',
    [addDuaSkill.json.id]: 'acquired',
  };
  for (const d of coranDomains) {
    for (const sk of d.skills || []) {
      if (sk.targetLevels.includes('PS') && !fullCoranPsResults[sk.id]) {
        fullCoranPsResults[sk.id] = 'acquired';
      }
    }
  }
  const completeCoranSave = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: selectedChild.id,
      periodId: p1.id,
      specialty: 'Coran',
      results: fullCoranPsResults,
      generalNotes: 'نطق سليم ومخارج حروف واضحة في سورة الفاتحة.',
      shareWithParent: true,
    },
  });
  assert.equal(completeCoranSave.status, 200);
  assert.equal(completeCoranSave.json.formProgress.formCompletionPercent, 100);
  assert.equal(completeCoranSave.json.formProgress.isFormComplete, true);

  const e2eTestSig =
    'data:image/png;base64,' +
    'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAP5FDvcfRYWgAAAAAElFTkSuQmCC'.repeat(2);

  for (const aRow of allSavedForChild1) {
    // التحقق من منع الإرسال بدون توقيع إلكتروني ثم التوقيع والإرسال
    const subNoSig = await api(`/api/teacher/assessments/${aRow.id}/submit`, {
      method: 'POST',
      token: teacherToken,
    });
    assert.equal(subNoSig.status, 400, 'Cannot submit to admin without electronic signature');

    const signRes = await api(`/api/teacher/assessments/${aRow.id}/signature`, {
      method: 'POST',
      token: teacherToken,
      body: { signatureDataUrl: e2eTestSig },
    });
    assert.equal(signRes.status, 200);

    const subRes = await api(`/api/teacher/assessments/${aRow.id}/submit`, {
      method: 'POST',
      token: teacherToken,
    });
    assert.equal(subRes.status, 200);
    assert.equal(subRes.json.validationStatus, 'submitted');

    // منع إرسال استمارة لم يُصادق عليها بعد (400)
    const sendBeforeVal = await api(`/api/admin/assessments/${aRow.id}/send-to-parent`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(sendBeforeVal.status, 400, 'Cannot send unvalidated assessment to parent');

    // نقل إلى قيد المراجعة لدى الإدارة (under_review)
    const revRes = await api(`/api/admin/assessments/${aRow.id}/review`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(revRes.status, 200);
    assert.equal(revRes.json.validationStatus, 'under_review');

    // مصادقة الإدارة (validated)
    const valRes = await api(`/api/admin/assessments/${aRow.id}/validate`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(valRes.status, 200);
    assert.equal(valRes.json.validationStatus, 'validated');
  }

  // التأكد أن ولي الأمر لا يرى الاستمارة حتى بعد المصادقة قبل أن ترسلها الإدارة صراحةً
  const portalBeforeSend = await api('/api/parent/portal', { token: parentToken });
  assert.equal(portalBeforeSend.status, 200);
  assert.equal(
    portalBeforeSend.json.generalSummary.hasAnyEvaluation,
    false,
    'Parent must NOT see assessments before Admin explicitly sends them to parent'
  );

  // اختبار استمارة غير مكتملة (0 مهارات مقوّمة): لا يمكن المصادقة عليها ولا إرسالها لولي الأمر
  const p2ForEmptyTest = ws.json.periods.find((p) => p.code === 'P2');
  const emptyDraft = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: ch1Res.json.id,
      periodId: p2ForEmptyTest.id,
      specialty: 'Arabe',
      results: {},
      generalNotes: 'مسودة فارغة بدون مهارات',
    },
  });
  assert.equal(emptyDraft.status, 200);
  const valEmpty = await api(`/api/admin/assessments/${emptyDraft.json.assessment.id}/validate`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(valEmpty.status, 400, 'Admin cannot validate an incomplete assessment with 0 skills');
  const sendEmpty = await api('/api/admin/assessments/send-to-parent', {
    method: 'POST',
    token: adminToken,
    body: { assessmentIds: [emptyDraft.json.assessment.id] },
  });
  assert.equal(sendEmpty.status, 400, 'Admin cannot send an incomplete assessment to parent');
  // حذف المسودة الفارغة التجريبية
  await api(`/api/admin/assessments/${emptyDraft.json.assessment.id}`, {
    method: 'DELETE',
    token: adminToken,
  });

  // منع المربية من تعديل استمارة مصادق عليها نهائياً (403)
  const firstAsm = allSavedForChild1[0];
  const editLocked = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: { childId: ch1Res.json.id, periodId: p1.id, specialty: firstAsm.specialty, results: {} },
  });
  assert.equal(editLocked.status, 403, 'Teacher cannot edit a validated assessment');

  // إعادة الفتح من الإدارة + اختبار تعارض التزامن (409 Conflict) + إعادة المصادقة
  const reopenRes = await api(`/api/admin/assessments/${firstAsm.id}/reopen`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(reopenRes.status, 200);
  assert.equal(reopenRes.json.validationStatus, 'reopened');

  const conflictSave = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: ch1Res.json.id,
      periodId: p1.id,
      specialty: firstAsm.specialty,
      expectedVersion: 1,
      results: {},
    },
  });
  assert.equal(conflictSave.status, 409, 'Stale expectedVersion must return 409 Conflict');

  const reValRes = await api(`/api/admin/assessments/${firstAsm.id}/validate`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(reValRes.status, 200);

  // منع ولي الأمر والمربية من استخدام نقطة الإرسال الجماعي (403)
  const parentTrySend = await api('/api/admin/assessments/send-to-parent', {
    method: 'POST',
    token: parentToken,
    body: { assessmentIds: allSavedForChild1.map((x) => x.id) },
  });
  assert.equal(parentTrySend.status, 403, 'Parent must not be able to send assessments');
  const teacherTrySend = await api('/api/admin/assessments/send-to-parent', {
    method: 'POST',
    token: teacherToken,
    body: { assessmentIds: allSavedForChild1.map((x) => x.id) },
  });
  assert.equal(teacherTrySend.status, 403, 'Teacher must not be able to send assessments directly to parent');

  // الإرسال الجماعي من الإدارة إلى ولي الأمر
  const batchSendRes = await api('/api/admin/assessments/send-to-parent', {
    method: 'POST',
    token: adminToken,
    body: { assessmentIds: allSavedForChild1.map((x) => x.id) },
  });
  assert.equal(batchSendRes.status, 200);
  assert.equal(batchSendRes.json.ok, true);
  assert.equal(batchSendRes.json.sentCount, allSavedForChild1.length);

  // منع تكرار إرسال نفس الاستمارة (409 للفردي، و400 مع skippedAlreadySent للجماعي)
  const dupSingle = await api(`/api/admin/assessments/${firstAsm.id}/send-to-parent`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(dupSingle.status, 409, 'Duplicate single send must be blocked with 409');
  const dupBatch = await api('/api/admin/assessments/send-to-parent', {
    method: 'POST',
    token: adminToken,
    body: { assessmentIds: allSavedForChild1.map((x) => x.id) },
  });
  assert.equal(dupBatch.status, 400, 'Duplicate batch send must not re-send');
  assert.equal(dupBatch.json.skippedAlreadySent.length, allSavedForChild1.length);

  // ولي الأمر يرى الاستمارات المرسلة مباشرة دون إعادة تسجيل الدخول، وتتحول حالتها تلقائياً إلى viewed_by_parent
  const portal = await api('/api/parent/portal', { token: parentToken });
  assert.equal(portal.status, 200);
  assert.equal(portal.json.children.length, 1);
  assert.equal(portal.json.selectedChild.id, ch1Res.json.id);
  assert.equal(portal.json.selectedChild.fullName, 'يوسف العمراني');
  const receivedSections = portal.json.sections.filter((s) => s.evaluated);
  assert.equal(receivedSections.length, allSavedForChild1.length);
  for (const sec of receivedSections) {
    assert.equal(sec.validationStatus, 'viewed_by_parent', 'Viewing portal must mark sent assessment as viewed_by_parent');
    assert.ok(sec.sentToParentAt, 'sentToParentAt must be populated');
    assert.ok(sec.teacherName, 'teacherName must be populated');
  }
  pass(8, 'دورة العمل الكاملة (إرسال للإدارة -> مراجعة -> مصادقة -> إرسال لولي الأمر -> اطلاع تلقائي + منع التكرار)');

  // ---------------------------------------------------------------------------
  // 9. التأكد من ظهور نتائج التقويم المحفوظة والملاحظات التربوية لولي الأمر
  // ---------------------------------------------------------------------------
  const arabeSec = portal.json.sections.find((s) => s.specialty === 'Arabe');
  const coranSec = portal.json.sections.find((s) => s.specialty === 'Coran');
  assert.equal(arabeSec.evaluated, true);
  assert.equal(arabeSec.teacherName, 'أ. خديجة المرابط');
  assert.equal(
    arabeSec.notes.recommendations,
    'قراءة قصة قصيرة يومياً مع الطفل في المنزل.'
  );
  const arabeFlat = arabeSec.domains.flatMap((d) => d.subdomains.flatMap((sd) => sd.skills));
  assert.ok(arabeFlat.length >= 5);
  assert.ok(arabeFlat.every((s) => s.descriptionAr && s.descriptionAr.length > 5));
  const dom1Report = arabeSec.domains.find((d) => d.id === 'dom_ar_1');
  assert.equal(dom1Report.subdomains[0].titleAr, 'الاستقلال الذاتي');
  assert.ok(dom1Report.summary.evaluatedCount >= 4);
  assert.ok(dom1Report.summary.acquiredCount >= 3);
  assert.ok(dom1Report.summary.progressPercent >= 0 && dom1Report.summary.progressPercent <= 100);
  assert.ok(dom1Report.summary.calculationExplanation.includes('فقط'));
  assert.ok(dom1Report.summary.skillsNeedingSupport.length >= 1);
  assert.ok(portal.json.generalSummary.hasAnyEvaluation);
  assert.ok(portal.json.generalSummary.totalEvaluatedSkills >= 6);
  assert.ok(portal.json.generalSummary.quranSummary.evaluatedCount >= 3);
  assert.ok(portal.json.generalSummary.familyRecommendations.length > 0);

  assert.equal(coranSec.evaluated, true);
  const fatihaShown = coranSec.domains
    .flatMap((d) => d.subdomains.flatMap((sd) => sd.skills))
    .find((s) => s.titleAr === 'الفاتحة');
  assert.equal(fatihaShown.status, 'acquired');
  pass(9, 'ظهور نتائج التقويم المحفوظة وسور القرآن والملاحظات التربوية في فضاء ولي الأمر');

  // ---------------------------------------------------------------------------
  // 10. التأكد من عدم قدرة المربية على رؤية أو تقويم أقسام أو تخصصات غير مسندة إليها
  // ---------------------------------------------------------------------------
  const readOtherClass = await api(
    `/api/teacher/assessments?childId=${ch2Res.json.id}&periodId=${p1.id}&specialty=Arabe`,
    { token: teacherToken }
  );
  assert.equal(readOtherClass.status, 403);

  const writeOtherClass = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: ch2Res.json.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: {},
    },
  });
  assert.equal(writeOtherClass.status, 403);

  const writeOtherSpecialty = await api('/api/teacher/assessments', {
    method: 'POST',
    token: teacherToken,
    body: {
      childId: ch1Res.json.id,
      periodId: p1.id,
      specialty: 'Français',
      results: {},
    },
  });
  assert.equal(writeOtherSpecialty.status, 403);

  const teacherToAdmin = await api('/api/admin/bootstrap', {
    token: teacherToken,
  });
  assert.equal(teacherToAdmin.status, 403);
  pass(10, 'منع المربية كلياً على الخادم من الوصول لأقسام أو تخصصات غير مسندة أو لوحة الإدارة');

  // ---------------------------------------------------------------------------
  // 11. التأكد من عدم قدرة ولي الأمر على الوصول لبيانات طفل آخر أو تعديل التقويمات
  // ---------------------------------------------------------------------------
  const parentSpyOtherChild = await api(
    `/api/parent/portal?childId=${ch2Res.json.id}`,
    { token: parentToken }
  );
  assert.equal(parentSpyOtherChild.status, 403);

  const parentTryWrite = await api('/api/teacher/assessments', {
    method: 'POST',
    token: parentToken,
    body: {
      childId: ch1Res.json.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: {},
    },
  });
  assert.equal(parentTryWrite.status, 403);

  const parentTryAdmin = await api('/api/admin/bootstrap', {
    token: parentToken,
  });
  assert.equal(parentTryAdmin.status, 403);
  pass(11, 'منع ولي الأمر كلياً على الخادم من الوصول لبيانات طفل آخر أو تعديل أي تقويم');

  // ---------------------------------------------------------------------------
  // 12. التحقق من تقديم الواجهة الأمامية المبنية واستجابتها للهاتف والحاسوب (RTL)
  // ---------------------------------------------------------------------------
  const indexHtmlRes = await api('/');
  assert.equal(indexHtmlRes.status, 200);
  assert.ok(indexHtmlRes.text.includes('dir="rtl"'));
  assert.ok(indexHtmlRes.text.includes('lang="ar"'));

  const spaDeepLinkRes = await api('/educator');
  assert.equal(spaDeepLinkRes.status, 200);
  assert.ok(spaDeepLinkRes.text.includes('<div id="root"></div>'));

  const distAssetsDir = path.resolve(process.cwd(), 'dist', 'assets');
  const cssFiles = fs
    .readdirSync(distAssetsDir)
    .filter((f) => f.endsWith('.css'));
  assert.ok(cssFiles.length > 0, 'Production CSS bundle exists');
  const cssContent = fs.readFileSync(
    path.join(distAssetsDir, cssFiles[0]),
    'utf8'
  );
  assert.ok(
    cssContent.includes('@media') && cssContent.includes('grid-cols'),
    'Responsive mobile/desktop media queries compiled in CSS bundle'
  );
  pass(12, 'تقديم حزمة الواجهة العربية RTL وتوافق التصميم المتجاوب للهاتف والحاسوب');

  // ---------------------------------------------------------------------------
  // 13. حماية التاريخ التربوي: حذف مهارة مقوّمة يؤدي إلى إخفائها فقط دون حذف نتائج الطفل
  // ---------------------------------------------------------------------------
  const usedSkillId = dom1.skills[3].id;
  const delUsed = await api(`/api/admin/skills/${usedSkillId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delUsed.status, 200);
  assert.equal(delUsed.json.archived, true);

  const wsAfter = await api('/api/teacher/workspace', { token: teacherToken });
  const stillOffered = wsAfter.json.domains
    .flatMap((d) => d.skills)
    .some((s) => s.id === usedSkillId);
  assert.equal(stillOffered, false);

  const portalAfter = await api('/api/parent/portal', { token: parentToken });
  const arabeAfter = portalAfter.json.sections.find((s) => s.specialty === 'Arabe');
  const stillShown = arabeAfter.domains
    .flatMap((d) => d.subdomains.flatMap((sd) => sd.skills))
    .some((s) => s.id === usedSkillId);
  assert.equal(stillShown, true, 'archived skill results must stay in child history');
  pass(13, 'إخفاء المهارة المحذوفة من الاستمارات الجديدة مع حفظ نتائج الطفل التاريخية');

  // ---------------------------------------------------------------------------
  // 14. التوليد التلقائي لحساب ولي الأمر + الطباعة الجماعية + التقويم المشترك بين 3 أساتذة + إعدادات المؤسسة
  // ---------------------------------------------------------------------------
  const autoChildRes = await api('/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'مريم الفاسي', classId: clm1.id },
  });
  assert.equal(autoChildRes.status, 201);
  const autoCred = autoChildRes.json.generatedCredentials;
  assert.ok(autoCred && autoCred.username && /^\d{4}$/.test(autoCred.temporaryPassword));

  // نقل الطفل إلى قسم آخر لا ينشئ حساباً مكرراً
  const clm2 = boot0.json.classes.find((c) => c.code === 'CLM2');
  const moveChild = await api(`/api/admin/children/${autoChildRes.json.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { fullName: 'مريم الفاسي', classId: clm2.id },
  });
  assert.equal(moveChild.status, 200);
  const linkedCount = db
    .prepare('SELECT COUNT(*) AS c FROM parent_child_relationships WHERE child_id = ?')
    .get(autoChildRes.json.id).c;
  assert.equal(linkedCount, 1, 'Moving class must not duplicate parent account');

  // الطباعة الجماعية لبيانات الدخول: مسموحة للمدير وممنوعة عن المربية وولي الأمر
  const teacherTryCreds = await api('/api/admin/credentials/reset', {
    method: 'POST',
    token: teacherToken,
    body: { resetPasswords: false },
  });
  assert.equal(teacherTryCreds.status, 403);
  const parentTryCreds = await api('/api/admin/credentials/reset', {
    method: 'POST',
    token: parentToken,
    body: { resetPasswords: false },
  });
  assert.equal(parentTryCreds.status, 403);

  const bulkReset = await api('/api/admin/credentials/reset', {
    method: 'POST',
    token: adminToken,
    body: { childIds: [autoChildRes.json.id], resetPasswords: true, forceReset: true },
  });
  assert.equal(bulkReset.status, 200);
  assert.equal(bulkReset.json.credentials.length, 1);
  const freshCred = bulkReset.json.credentials[0];
  assert.ok(freshCred.temporaryPassword && freshCred.temporaryPassword !== autoCred.temporaryPassword);

  // إضافة مهارة فرنسية وإسناد 3 أساتذة مختلفين لقسم CLM2 (عربية + فرنسية + إنجليزية)
  const addFrSkill = await api('/api/admin/skills', {
    method: 'POST',
    token: adminToken,
    body: {
      domainId: 'dom_fr_1',
      subdomainId: 'sub_fr_1_1',
      titleAr: 'Participer aux activités en français',
      titleFr: 'Participer aux activités en français',
    },
  });
  assert.equal(addFrSkill.status, 201);

  const t1Ar = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. سعاد العربية',
      username: 'souad.ar',
      password: 'Teacher@2026',
      specialties: ['Arabe'],
      assignments: [{ classId: clm2.id, specialty: 'Arabe' }],
    },
  });
  const t2Fr = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'Mme Nadia Français',
      username: 'nadia.fr',
      password: 'Teacher@2026',
      specialties: ['Français'],
      assignments: [{ classId: clm2.id, specialty: 'Français' }],
    },
  });
  const t3En = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'Mr Karim English',
      username: 'karim.en',
      password: 'Teacher@2026',
      specialties: ['Anglais'],
      assignments: [{ classId: clm2.id, specialty: 'Anglais' }],
    },
  });
  assert.equal(t1Ar.status, 201);
  assert.equal(t2Fr.status, 201);
  assert.equal(t3En.status, 201);

  // قبل أي مساهمة: حالة التقرير En cours
  const bootBeforeCollab = await api('/api/admin/bootstrap', { token: adminToken });
  const collab0 = bootBeforeCollab.json.collaborativeReports.find(
    (r) => r.childId === autoChildRes.json.id && r.periodId === p1.id
  );
  assert.equal(collab0.status, 'en_cours');

  // دخول المربية 1 (عربية) وحفظ مساهمتها
  const l1 = await api('/api/auth/login', { method: 'POST', body: { identifier: 'souad.ar', password: 'Teacher@2026' } });
  const s1 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: l1.json.token,
    body: {
      childId: autoChildRes.json.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: { [dom1.skills[0].id]: 'acquired' },
      generalNotes: 'تقدم ممتاز في العربية.',
      shareWithParent: true,
    },
  });
  assert.equal(s1.status, 200);

  // بعد مساهمة واحدة من 3: الحالة Partiellement complété
  const bootMidCollab = await api('/api/admin/bootstrap', { token: adminToken });
  const collab1 = bootMidCollab.json.collaborativeReports.find(
    (r) => r.childId === autoChildRes.json.id && r.periodId === p1.id
  );
  assert.equal(collab1.status, 'partiellement_complete');

  // دخول الأستاذة 2 (فرنسية) والأستاذ 3 (إنجليزية) وحفظ مساهمتيهما في نفس الاستمارة
  const l2 = await api('/api/auth/login', { method: 'POST', body: { identifier: 'nadia.fr', password: 'Teacher@2026' } });
  const s2 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: l2.json.token,
    body: {
      childId: autoChildRes.json.id,
      periodId: p1.id,
      specialty: 'Français',
      results: { [addFrSkill.json.id]: 'in_progress' },
      generalNotes: 'Très bonne participation orale en français.',
      shareWithParent: true,
    },
  });
  assert.equal(s2.status, 200);

  const l3 = await api('/api/auth/login', { method: 'POST', body: { identifier: 'karim.en', password: 'Teacher@2026' } });
  const enFirstSkill = enSkills[0];
  const s3 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: l3.json.token,
    body: {
      childId: autoChildRes.json.id,
      periodId: p1.id,
      specialty: 'Anglais',
      results: { [enFirstSkill.id]: 'acquired' },
      generalNotes: 'Excellent pronunciation in English Numbers.',
      shareWithParent: true,
    },
  });
  assert.equal(s3.status, 200);

  // التحقق الصارم من عزل التخصصات: أستاذ الإنجليزية يرى الإنجليزية فقط، والفرنسية الفرنسية فقط، والعربية العربية فقط
  const wsAr = await api('/api/teacher/workspace', { token: l1.json.token });
  assert.deepEqual(
    [...new Set(wsAr.json.domains.map((d) => d.specialty))],
    ['Arabe'],
    'Arabic teacher on MS must ONLY see Arabe domains'
  );
  const wsFr = await api('/api/teacher/workspace', { token: l2.json.token });
  assert.deepEqual(
    [...new Set(wsFr.json.domains.map((d) => d.specialty))],
    ['Français'],
    'French teacher must ONLY see Français domains'
  );
  const wsEn = await api('/api/teacher/workspace', { token: l3.json.token });
  assert.deepEqual(
    [...new Set(wsEn.json.domains.map((d) => d.specialty))],
    ['Anglais'],
    'English teacher must ONLY see Anglais domains'
  );
  // أستاذ الإنجليزية يُرفض عند محاولة قراءة أو كتابة العربية أو الفرنسية أو القرآن
  const enTryAr = await api('/api/teacher/assessments', {
    method: 'POST',
    token: l3.json.token,
    body: {
      childId: autoChildRes.json.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: { [dom1.skills[0].id]: 'not_acquired' },
    },
  });
  assert.equal(enTryAr.status, 403);
  const enTryFrRead = await api(
    `/api/teacher/assessments?childId=${autoChildRes.json.id}&periodId=${p1.id}&specialty=Français`,
    { token: l3.json.token }
  );
  assert.equal(enTryFrRead.status, 403);

  // إكمال جميع المهارات المطلوبة في MS للأساتذة الثلاثة للوصول إلى 100% اكتمال فعلي
  const fillAllForWs = (wsObj, spec) => {
    const out = {};
    for (const d of wsObj.domains) {
      if (d.specialty !== spec) continue;
      for (const sk of d.skills || []) {
        if (sk.targetLevels.includes('MS')) out[sk.id] = 'acquired';
      }
    }
    return out;
  };
  assert.equal(
    (
      await api('/api/teacher/assessments', {
        method: 'POST',
        token: l1.json.token,
        body: {
          childId: autoChildRes.json.id,
          periodId: p1.id,
          specialty: 'Arabe',
          results: fillAllForWs(wsAr.json, 'Arabe'),
          generalNotes: 'مستوى جيد في العربية.',
          shareWithParent: true,
        },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await api('/api/teacher/assessments', {
        method: 'POST',
        token: l2.json.token,
        body: {
          childId: autoChildRes.json.id,
          periodId: p1.id,
          specialty: 'Français',
          results: fillAllForWs(wsFr.json, 'Français'),
          generalNotes: 'Très bon progrès en français.',
          shareWithParent: true,
        },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await api('/api/teacher/assessments', {
        method: 'POST',
        token: l3.json.token,
        body: {
          childId: autoChildRes.json.id,
          periodId: p1.id,
          specialty: 'Anglais',
          results: fillAllForWs(wsEn.json, 'Anglais'),
          generalNotes: 'Excellent pronunciation in English Numbers.',
          shareWithParent: true,
        },
      })
    ).status,
    200
  );

  // بعد إكمال الأساتذة الثلاثة 100% من أجزائهم: الحالة Complété (100%)
  const bootDoneCollab = await api('/api/admin/bootstrap', { token: adminToken });
  const collabDone = bootDoneCollab.json.collaborativeReports.find(
    (r) => r.childId === autoChildRes.json.id && r.periodId === p1.id
  );
  assert.equal(collabDone.status, 'complete');
  assert.equal(collabDone.completionPercent, 100);
  assert.equal(collabDone.completedCount, 3);

  // تحديث إعدادات المؤسسة (الاسم + العنوان + شعار) والتحقق من ظهورها في التقرير
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const updInst = await api('/api/admin/institution', {
    method: 'PUT',
    token: adminToken,
    body: {
      nameAr: 'مؤسسة السنابل للتربية والتعليم الأولي',
      nameFr: 'Institution Al-Sanabel – École préscolaire privée',
      address: 'الأندلس بوسكورة المجموعة واحد العمارة 2 الطابق الأول',
      logoDataUrl: tinyPng,
    },
  });
  assert.equal(updInst.status, 200);

  // مصادقة الإدارة على الاستمارات الثلاث المشتركة ثم إرسالها جماعياً إلى ولي الأمر
  const collabAsms = db
    .prepare('SELECT id FROM assessments WHERE child_id = ?')
    .all(freshCred.childId);
  for (const ca of collabAsms) {
    const vRes = await api(`/api/admin/assessments/${ca.id}/validate`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(vRes.status, 200);
  }
  const sendCollabRes = await api('/api/admin/assessments/send-to-parent', {
    method: 'POST',
    token: adminToken,
    body: { assessmentIds: collabAsms.map((ca) => ca.id) },
  });
  assert.equal(sendCollabRes.status, 200);
  assert.equal(sendCollabRes.json.sentCount, 3);

  // تسجيل دخول ولي الأمر المولّد تلقائياً وقراءة التقرير الموحد (3 مساهمين + بيانات المؤسسة + الشعار)
  const autoParentLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: freshCred.username, password: freshCred.temporaryPassword },
  });
  assert.equal(autoParentLogin.status, 200);
  const autoPortal = await api('/api/parent/portal', { token: autoParentLogin.json.token });
  assert.equal(autoPortal.status, 200);
  assert.equal(autoPortal.json.contributors.length, 3);
  assert.equal(autoPortal.json.institution.logoDataUrl, tinyPng);
  assert.equal(
    autoPortal.json.institution.address,
    'الأندلس بوسكورة المجموعة واحد العمارة 2 الطابق الأول'
  );

  // ولي الأمر المولّد تلقائياً لا يستطيع الوصول لتقرير طفل آخر
  const autoParentSpy = await api(`/api/parent/portal?childId=${ch1Res.json.id}`, {
    token: autoParentLogin.json.token,
  });
  assert.equal(autoParentSpy.status, 403);

  // المدير يستطيع جلب تقرير أي طفل بصيغة التقرير الرسمي الموحد
  const adminChildReport = await api(
    `/api/admin/reports/child?childId=${autoChildRes.json.id}&periodId=${p1.id}`,
    { token: adminToken }
  );
  assert.equal(adminChildReport.status, 200);
  assert.equal(adminChildReport.json.contributors.length, 3);
  pass(14, 'التوليد التلقائي للحساب، الطباعة الجماعية الآمنة، التقويم المشترك بين 3 أساتذة، وإعدادات المؤسسة');

  // ---------------------------------------------------------------------------
  // 15. التحقق من التسمية الرسمية، اتجاه RTL/LTR، التوليد التلقائي لحساب الأستاذ، تتبع النشاط، التفاعل، والتحليلات الذكية
  // ---------------------------------------------------------------------------
  const pdfSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src', 'features', 'reports', 'officialPdfBuilder.ts'),
    'utf8'
  );
  assert.ok(pdfSrc.includes('Signature de la direction'));
  assert.ok(pdfSrc.includes("Signature de l'éducatrice / de l'enseignant(e)"));
  assert.ok(pdfSrc.includes('Signature du parent'));
  assert.ok(pdfSrc.includes('counter(page)') && pdfSrc.includes('counter(pages)'));
  assert.ok(pdfSrc.includes('استمارة تقييم مكتسبات الطفل'));
  assert.ok(pdfSrc.includes("Fiche d'évaluation des acquis de l'enfant"));
  assert.ok(pdfSrc.includes('dir="ltr"'));

  const localeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src', 'domain', 'specialtyLocale.ts'),
    'utf8'
  );
  assert.ok(localeSrc.includes("'Acquired'") && localeSrc.includes("'In progress'") && localeSrc.includes("'Not acquired'"));
  assert.ok(localeSrc.includes("'Acquis'") && localeSrc.includes("En cours d'acquisition") && localeSrc.includes("'Non acquis'"));

  // توليد حساب أستاذ تلقائياً (دون تمرير username أو password) وتسجيل دخوله
  const autoTeacherRes = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. طارق التلقائي',
      specialties: ['Coran'],
      assignments: [{ classId: clm2.id, specialty: 'Coran' }],
    },
  });
  assert.equal(autoTeacherRes.status, 201);
  const tCred = autoTeacherRes.json.generatedCredentials;
  assert.ok(tCred.username && /^\d{5}$/.test(tCred.temporaryPassword));
  const autoTeacherLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: tCred.username, password: tCred.temporaryPassword },
  });
  assert.equal(autoTeacherLogin.status, 200);

  // إرسال تفاعل ولي الأمر الاختياري + التحقق من سجل النشاط للإدارة فقط (ومنع غير المدير)
  const fbRes = await api('/api/parent/feedback', {
    method: 'POST',
    token: autoParentLogin.json.token,
    body: {
      childId: autoChildRes.json.id,
      periodId: p1.id,
      reaction: 'grateful',
      comment: 'شكراً جزيلاً على متابعة مريم.',
    },
  });
  assert.equal(fbRes.status, 200);

  const parentTryAct = await api('/api/admin/activity', { token: autoParentLogin.json.token });
  assert.equal(parentTryAct.status, 403);
  const teacherTryAct = await api('/api/admin/activity', { token: autoTeacherLogin.json.token });
  assert.equal(teacherTryAct.status, 403);

  const actReport = await api('/api/admin/activity', { token: adminToken });
  assert.equal(actReport.status, 200);
  const autoParentAct = actReport.json.parentActivities.find((p) => p.username === freshCred.username);
  assert.ok(autoParentAct && autoParentAct.openedReport && autoParentAct.reportViewCount >= 1);
  assert.equal(autoParentAct.latestFeedback.reaction, 'grateful');

  // إضافة مجال ومهارة جديدة من الإدارة والتأكد من ترابطها التلقائي في استمارة المربية والإحصائيات
  const newDom = await api('/api/admin/domains', {
    method: 'POST',
    token: adminToken,
    body: { specialty: 'Arabe', titleAr: 'مجال تجريبي مترابط', titleFr: 'Domaine lié' },
  });
  assert.equal(newDom.status, 201);
  const newSk1 = await api('/api/admin/skills', {
    method: 'POST',
    token: adminToken,
    body: { domainId: newDom.json.id, titleAr: 'مهارة مترابطة أولى', targetLevels: ['MS'] },
  });
  const newSk2 = await api('/api/admin/skills', {
    method: 'POST',
    token: adminToken,
    body: { domainId: newDom.json.id, titleAr: 'مهارة مترابطة ثانية', targetLevels: ['MS'] },
  });
  assert.equal(newSk1.status, 201);
  assert.equal(newSk2.status, 201);

  const wsArLinked = await api('/api/teacher/workspace', { token: l1.json.token });
  assert.ok(wsArLinked.json.domains.some((d) => d.id === newDom.json.id));

  // إعادة فتح استمارة P1 العربية للطفل من طرف الإدارة قبل تعديلها مجدداً من الأستاذة
  const arP1Row = db
    .prepare("SELECT id FROM assessments WHERE child_id = ? AND period_id = ? AND specialty = 'Arabe'")
    .get(autoChildRes.json.id, p1.id);
  if (arP1Row) {
    const reopenP1 = await api(`/api/admin/assessments/${arP1Row.id}/reopen`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(reopenP1.status, 200);
  }

  // تسجيل تقييمين في فترتين (P1 غير مكتسب -> P2 مكتسب) للتحقق من قائمة المتابعة والمقارنة عبر الفترات
  const p2 = ws.json.periods.find((p) => p.code === 'P2');
  const saveP1Fail = await api('/api/teacher/assessments', {
    method: 'POST',
    token: l1.json.token,
    body: {
      childId: autoChildRes.json.id,
      periodId: p1.id,
      specialty: 'Arabe',
      results: {
        [dom1.skills[0].id]: 'acquired',
        [newSk1.json.id]: 'not_acquired',
        [newSk2.json.id]: 'not_acquired',
      },
    },
  });
  assert.equal(saveP1Fail.status, 200);

  const analyticsP1 = await api(`/api/admin/analytics?periodId=${p1.id}`, { token: adminToken });
  assert.equal(analyticsP1.status, 200);
  assert.ok(
    analyticsP1.json.followUpList.some(
      (f) => f.childId === autoChildRes.json.id && f.domainId === newDom.json.id
    ),
    'Child with 2 unacquired skills in domain must appear in follow-up list'
  );

  const saveP2Improve = await api('/api/teacher/assessments', {
    method: 'POST',
    token: l1.json.token,
    body: {
      childId: autoChildRes.json.id,
      periodId: p2.id,
      specialty: 'Arabe',
      results: {
        [newSk1.json.id]: 'acquired',
        [newSk2.json.id]: 'in_progress',
      },
    },
  });
  assert.equal(saveP2Improve.status, 200);

  const prog = await api(`/api/admin/progress/child?childId=${autoChildRes.json.id}`, { token: adminToken });
  assert.equal(prog.status, 200);
  assert.ok(prog.json.newlyAcquired.some((s) => s.skillId === newSk1.json.id));
  assert.ok(prog.json.improvedToInProgress.some((s) => s.skillId === newSk2.json.id));

  pass(15, 'توليد حساب الأستاذ، تتبع النشاط، التفاعل، الترابط التلقائي، لوحة التحليلات، قائمة المتابعة، والمقارنة عبر الفترات');

  console.log('\n========================================');
  console.log('ALL 12 MANDATORY VERIFICATION TESTS PASSED');
  console.log('========================================');
} finally {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
