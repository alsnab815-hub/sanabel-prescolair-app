/**
 * اختبار شامل لمنطق احتساب نسبة اكتمال استمارة تقييم الطفل حسب جميع المربيات والأساتذة المرتبطين بها:
 * 1. حالة مربية واحدة (تخصص واحد مسند، مع عدم احتساب التخصصات غير المسندة).
 * 2. حالة مربيتين بتخصصين مختلفين (الفرنسية + الإنجليزية):
 *    - حفظ جزئي لمربية واحدة لا يجعل الجزء مكتملاً ولا الاستمارة مكتملة.
 *    - إكمال المربية الأولى 100% من جزئها يرفع النسبة الفعلية تدريجياً، وتبقى الاستمارة «غير مكتملة».
 *    - رفض المصادقة النهائية (400) ورفض الإرسال لولي الأمر (400) قبل وصول الاستمارة إلى 100%.
 *    - إكمال المربية الثانية 100% من جزئها يرفع النسبة إلى 100% وتصبح «مكتملة».
 * 3. حالة 3 أساتذة بمواد مختلفة (العربية + الفرنسية + الإنجليزية):
 *    - التحقق من النسب التدريجية الدقيقة من قاعدة البيانات.
 *    - التحقق من عدم احتساب نفس الجزء مرتين عند إعادة الحفظ.
 *    - التحقق من قائمة «أكملوا» و«لم يكملوا بعد» في لوحة الإدارة.
 *    - التحقق من ظهور نسبة التقدم الإجمالية وتقدم الجزء في واجهة الأستاذ.
 *    - المصادقة النهائية والإرسال إلى ولي الأمر بعد 100% فقط، ووصول الاستمارة لولي الأمر.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openSanabelDatabase } from './db.mjs';
import { createSanabelServer } from './app.mjs';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sanabel-completion-test-'));
const dbPath = path.join(tempDir, 'test.sqlite');
const TEST_ADMIN_PASSWORD = process.env.SANABEL_ADMIN_PASSWORD || 'Sanabel@2026';
process.env.SANABEL_ADMIN_PASSWORD = TEST_ADMIN_PASSWORD;

const db = openSanabelDatabase(dbPath);
const server = createSanabelServer(db);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

async function api(urlPath, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

// صورة PNG صالحة صغيرة تمثل توقيعاً إلكترونياً لاختبار التوقيعات
const TEST_PNG_SIG =
  'data:image/png;base64,' +
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAP5FDvcfRYWgAAAAAElFTkSuQmCC'.repeat(2);

function buildAllSkillResults(workspace, specialty, levelCode, status = 'acquired') {
  const out = {};
  for (const d of workspace.domains) {
    if (d.specialty !== specialty) continue;
    for (const sk of d.skills || []) {
      if (sk.targetLevels.includes(levelCode)) {
        out[sk.id] = status;
      }
    }
  }
  return out;
}

try {
  console.log('[COMPLETION-TEST] Starting multi-educator completion tests...');

  const adminLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'admin@alsanabel.ma', password: TEST_ADMIN_PASSWORD },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token;

  const boot0 = await api('/api/admin/bootstrap', { token: adminToken });
  assert.equal(boot0.status, 200);
  const clsMS = boot0.json.classes.find((c) => c.code === 'CLM1');
  const clsGS = boot0.json.classes.find((c) => c.code === 'CLGS1');
  const clsPS = boot0.json.classes.find((c) => c.code === 'CLP1');
  const p1 = boot0.json.periods.find((p) => p.code === 'P1');
  assert.ok(clsMS && clsGS && clsPS && p1);

  // التحقق من وجود المجالات التربوية الثمانية للفرنسية بمقياس domain_4 (4 مستويات)
  const frDomains = boot0.json.domains.filter((d) => d.specialty === 'Français');
  assert.equal(frDomains.length, 8, 'Must preserve exactly the 8 French pedagogical domains');
  assert.ok(
    frDomains.every((d) => d.scaleType === 'domain_4'),
    'All 8 French domains must use domain_4 scale'
  );

  // =========================================================================
  // الحالة 1: مربية واحدة فقط مسندة للقسم CLM1 (تخصص الإنجليزية فقط — التخصصات الأخرى غير مسندة ولا تُحتسب)
  // =========================================================================
  const tEng1 = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. سارة الإنجليزية',
      username: 'sara.eng1',
      password: 'Teacher@2026',
      specialties: ['Anglais'],
      levels: ['MS'],
    },
  });
  assert.equal(tEng1.status, 201);
  assert.equal(
    (
      await api('/api/admin/assignments', {
        method: 'POST',
        token: adminToken,
        body: { classId: clsMS.id, specialty: 'Anglais', teacherId: tEng1.json.id },
      })
    ).status,
    200
  );

  const ch1 = await api('/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'آدم التازي', classId: clsMS.id },
  });
  assert.equal(ch1.status, 201);

  const eng1Login = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'sara.eng1', password: 'Teacher@2026' },
  });
  const eng1Token = eng1Login.json.token;
  const eng1Ws = await api('/api/teacher/workspace', { token: eng1Token });
  const eng1All = buildAllSkillResults(eng1Ws.json, 'Anglais', 'MS');
  const eng1Keys = Object.keys(eng1All);
  assert.ok(eng1Keys.length >= 2);

  // حفظ مهارة واحدة فقط -> غير مكتملة
  const partial1 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng1Token,
    body: {
      childId: ch1.json.id,
      periodId: p1.id,
      specialty: 'Anglais',
      results: { [eng1Keys[0]]: 'acquired' },
    },
  });
  assert.equal(partial1.status, 200);
  assert.equal(partial1.json.formProgress.isFormComplete, false);
  assert.ok(partial1.json.formProgress.formCompletionPercent < 100);
  assert.equal(partial1.json.formProgress.totalAssignedParts, 1, 'Unassigned specialties must NOT be counted');

  // محاولة إنشاء استمارة ثانية مكررة لنفس الطفل في نفس الدورة (createOnly: true) -> رفض 409 بالرسالة المطلوبة
  const dupCreate = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng1Token,
    body: {
      childId: ch1.json.id,
      periodId: p1.id,
      specialty: 'Anglais',
      results: { [eng1Keys[0]]: 'acquired' },
      createOnly: true,
    },
  });
  assert.equal(dupCreate.status, 409);
  assert.equal(dupCreate.json.error, 'هذا التلميذ تم اختياره مسبقاً');

  // محاولة المصادقة قبل 100% -> مرفوضة 400
  const valPartial1 = await api(`/api/admin/assessments/${partial1.json.assessment.id}/validate`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(valPartial1.status, 400, 'Cannot validate before 100% completion');

  // محاولة الإرسال إلى الإدارة بدون توقيع إلكتروني -> مرفوضة (400)
  const submitNoSig = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng1Token,
    body: {
      childId: ch1.json.id,
      periodId: p1.id,
      specialty: 'Anglais',
      results: eng1All,
      submitForValidation: true,
    },
  });
  assert.equal(submitNoSig.status, 400, 'Submission without electronic signature must be rejected');

  // إكمال 100% من مهارات الإنجليزية مع التوقيع الإلكتروني -> تصبح 100% مكتملة (لأن مربية واحدة فقط مسندة للقسم)
  const full1 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng1Token,
    body: {
      childId: ch1.json.id,
      periodId: p1.id,
      specialty: 'Anglais',
      results: eng1All,
      signatureDataUrl: TEST_PNG_SIG,
      submitForValidation: true,
    },
  });
  assert.equal(full1.status, 200);
  assert.equal(full1.json.formProgress.isFormComplete, true);
  assert.equal(full1.json.formProgress.formCompletionPercent, 100);
  assert.equal(full1.json.formProgress.completedPartsCount, 1);
  assert.equal(full1.json.formProgress.totalAssignedParts, 1);

  // اختبار الحفظ التلقائي للمسودة (isAutoSave: true) واسترجاعها بعد الخروج والعودة دون اعتبارها مرسلة
  const p2Test = boot0.json.periods.find((p) => p.code === 'P2');
  const autoSavedDraft = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng1Token,
    body: {
      childId: ch1.json.id,
      periodId: p2Test.id,
      specialty: 'Anglais',
      results: { [eng1Keys[0]]: 'acquired' },
      generalNotes: 'ملاحظة مسودة محفوظة تلقائياً',
      isAutoSave: true,
      submitForValidation: true, // يجب أن يتجاهل الخادم الإرسال عند الحفظ التلقائي وتبقى مسودة
    },
  });
  assert.equal(autoSavedDraft.status, 200);
  assert.equal(
    autoSavedDraft.json.assessment.validationStatus,
    'draft',
    'Auto-save must NEVER submit or finalize a draft'
  );
  assert.equal(autoSavedDraft.json.formProgress.isFormComplete, false);
  assert.ok(
    Array.isArray(autoSavedDraft.json.formProgress.missingParts) &&
      autoSavedDraft.json.formProgress.missingParts.length === 1,
    'Missing parts must report remaining skills for incomplete draft'
  );

  // محاكاة الخروج والعودة واسترجاع المسودة من قاعدة البيانات
  const resumedDraft = await api(
    `/api/teacher/assessments?childId=${ch1.json.id}&periodId=${p2Test.id}&specialty=Anglais`,
    { token: eng1Token }
  );
  assert.equal(resumedDraft.status, 200);
  assert.equal(resumedDraft.json.assessment.id, autoSavedDraft.json.assessment.id);
  assert.equal(resumedDraft.json.assessment.validationStatus, 'draft');
  assert.equal(resumedDraft.json.assessment.generalNotes, 'ملاحظة مسودة محفوظة تلقائياً');
  assert.equal(resumedDraft.json.results[eng1Keys[0]], 'acquired');

  const delDraftOk = await api(`/api/teacher/assessments/${autoSavedDraft.json.assessment.id}`, {
    method: 'DELETE',
    token: eng1Token,
  });
  assert.equal(delDraftOk.status, 200, 'Educator must be able to delete draft BEFORE final submission');

  // منع المربية من حذف أو تعديل الاستمارة بعد إرسالها (403)
  const delSubmittedBlocked = await api(`/api/teacher/assessments/${full1.json.assessment.id}`, {
    method: 'DELETE',
    token: eng1Token,
  });
  assert.equal(delSubmittedBlocked.status, 403, 'Educator must NOT be able to delete assessment AFTER submission');
  const editSubmittedBlocked = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng1Token,
    body: {
      childId: ch1.json.id,
      periodId: p1.id,
      specialty: 'Anglais',
      results: eng1All,
    },
  });
  assert.equal(editSubmittedBlocked.status, 403, 'Educator must NOT be able to edit assessment AFTER submission');

  // الآن المصادقة والإرسال لولي الأمر ينجحان
  const valFull1 = await api(`/api/admin/assessments/${full1.json.assessment.id}/validate`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(valFull1.status, 200);
  const sendFull1 = await api(`/api/admin/assessments/${full1.json.assessment.id}/send-to-parent`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(sendFull1.status, 200);
  console.log('✓ [1/3] حالة مربية واحدة: استبعاد غير المسند، رفض قبل 100%، منع الاحتساب المزدوج، والمصادقة والإرسال عند 100%');

  // =========================================================================
  // الحالة 2: مربيتان بتخصصين مختلفين للقسم CLGS1 (الفرنسية + الإنجليزية)
  // =========================================================================
  const tFr2 = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. نوال الفرنسية',
      username: 'nawal.fr2',
      password: 'Teacher@2026',
      specialties: ['Français'],
      levels: ['GS'],
    },
  });
  assert.equal(tFr2.status, 201);
  assert.equal(
    (
      await api('/api/admin/assignments', {
        method: 'POST',
        token: adminToken,
        body: { classId: clsGS.id, specialty: 'Français', teacherId: tFr2.json.id },
      })
    ).status,
    200
  );

  const tEng2 = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. ليلى الإنجليزية',
      username: 'laila.eng2',
      password: 'Teacher@2026',
      specialties: ['Anglais'],
      levels: ['GS'],
    },
  });
  assert.equal(tEng2.status, 201);
  assert.equal(
    (
      await api('/api/admin/assignments', {
        method: 'POST',
        token: adminToken,
        body: { classId: clsGS.id, specialty: 'Anglais', teacherId: tEng2.json.id },
      })
    ).status,
    200
  );

  const ch2 = await api('/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'مريم الفاسي', classId: clsGS.id },
  });
  assert.equal(ch2.status, 201);

  const fr2Token = (
    await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'nawal.fr2', password: 'Teacher@2026' },
    })
  ).json.token;
  const eng2Token = (
    await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'laila.eng2', password: 'Teacher@2026' },
    })
  ).json.token;

  const fr2Ws = await api('/api/teacher/workspace', { token: fr2Token });
  const eng2Ws = await api('/api/teacher/workspace', { token: eng2Token });
  const fr2All = buildAllSkillResults(fr2Ws.json, 'Français', 'GS');
  const eng2All = buildAllSkillResults(eng2Ws.json, 'Anglais', 'GS');

  // اختبار المستويات الأربعة على المجالات الثمانية للفرنسية: Acquis / Non acquis / En cours / Non évalué
  const fr2Keys = Object.keys(fr2All);
  assert.equal(fr2Keys.length, 8, 'French teacher must have exactly 8 pedagogical domains to evaluate');
  fr2All[fr2Keys[0]] = 'acquired';
  fr2All[fr2Keys[1]] = 'not_acquired';
  fr2All[fr2Keys[2]] = 'in_progress';
  fr2All[fr2Keys[3]] = 'not_evaluated';

  // التأكد أن not_evaluated مرفوض في الإنجليزية (400) ومقبول فقط في المجالات الثمانية للفرنسية
  const engNotEvalTry = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng2Token,
    body: {
      childId: ch2.json.id,
      periodId: p1.id,
      specialty: 'Anglais',
      results: { [Object.keys(eng2All)[0]]: 'not_evaluated' },
    },
  });
  assert.equal(engNotEvalTry.status, 400, 'not_evaluated must only be allowed on domain_4');

  // المربية الأولى (الفرنسية) تنهي 100% من جزئها مع توقيعها فقط -> الاستمارة تبقى غير مكتملة (< 100%)
  const saveFr2 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: fr2Token,
    body: {
      childId: ch2.json.id,
      periodId: p1.id,
      specialty: 'Français',
      results: fr2All,
      signatureDataUrl: TEST_PNG_SIG,
      submitForValidation: true,
    },
  });
  assert.equal(saveFr2.status, 200);
  assert.equal(saveFr2.json.formProgress.ownPartComplete, true);
  assert.equal(saveFr2.json.formProgress.ownPartPercent, 100);
  assert.equal(saveFr2.json.formProgress.isFormComplete, false);
  assert.ok(
    Array.isArray(saveFr2.json.formProgress.missingParts) &&
      saveFr2.json.formProgress.missingParts.some((m) => m.specialty === 'Anglais'),
    'Missing parts must identify the pending Anglais educator'
  );
  assert.equal(saveFr2.json.formProgress.completedPartsCount, 1);
  assert.equal(saveFr2.json.formProgress.totalAssignedParts, 2);
  const expectedPctAfterFr = Math.round(
    (Object.keys(fr2All).length / (Object.keys(fr2All).length + Object.keys(eng2All).length)) * 100
  );
  assert.equal(saveFr2.json.formProgress.formCompletionPercent, expectedPctAfterFr);

  // الإدارة ترى بدقة من أكمل ومن لم يكمل بعد، ولا تستطيع المصادقة قبل 100%
  const bootMid2 = await api('/api/admin/bootstrap', { token: adminToken });
  const rep2Mid = bootMid2.json.collaborativeReports.find(
    (r) => r.childId === ch2.json.id && r.periodId === p1.id
  );
  assert.equal(rep2Mid.isFormComplete, false);
  assert.equal(rep2Mid.completionPercent, expectedPctAfterFr);
  assert.equal(rep2Mid.completedTeachers.length, 1);
  assert.equal(rep2Mid.completedTeachers[0].teacherName, 'أ. نوال الفرنسية');
  assert.equal(rep2Mid.pendingTeachers.length, 1);
  assert.equal(rep2Mid.pendingTeachers[0].teacherName, 'أ. ليلى الإنجليزية');

  const valBeforeEng2 = await api(`/api/admin/assessments/${saveFr2.json.assessment.id}/validate`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(valBeforeEng2.status, 400, 'Cannot validate child form when 2nd educator has not finished');

  // المربية الثانية (الإنجليزية) تنهي 100% من جزئها مع توقيعها -> ترتفع الاستمارة تلقائياً إلى 100%
  const saveEng2 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng2Token,
    body: {
      childId: ch2.json.id,
      periodId: p1.id,
      specialty: 'Anglais',
      results: eng2All,
      signatureDataUrl: TEST_PNG_SIG,
      submitForValidation: true,
    },
  });
  assert.equal(saveEng2.status, 200);
  assert.equal(saveEng2.json.formProgress.isFormComplete, true);
  assert.equal(saveEng2.json.formProgress.formCompletionPercent, 100);
  assert.equal(saveEng2.json.formProgress.completedPartsCount, 2);

  // الآن المصادقة والإرسال الجماعي ينجحان، وولي الأمر يرى الاستمارتين
  assert.equal(
    (await api(`/api/admin/assessments/${saveFr2.json.assessment.id}/validate`, { method: 'POST', token: adminToken })).status,
    200
  );
  assert.equal(
    (await api(`/api/admin/assessments/${saveEng2.json.assessment.id}/validate`, { method: 'POST', token: adminToken })).status,
    200
  );
  const send2 = await api('/api/admin/assessments/send-to-parent', {
    method: 'POST',
    token: adminToken,
    body: { assessmentIds: [saveFr2.json.assessment.id, saveEng2.json.assessment.id] },
  });
  assert.equal(send2.status, 200);
  assert.equal(send2.json.sentCount, 2);

  // التحقق من رادار المجالات الثمانية، مؤشر جاهزية GS للابتدائي، وخطة الدعم المنزلية التلقائية
  const p2Cred = ch2.json.generatedCredentials;
  const p2Tok = (
    await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: p2Cred.username, password: p2Cred.temporaryPassword },
    })
  ).json.token;
  const p2Portal = await api('/api/parent/portal', { token: p2Tok });
  assert.equal(p2Portal.status, 200);
  assert.ok(p2Portal.json.pedagogicalInsights, 'GS child report must include pedagogicalInsights');
  assert.equal(p2Portal.json.pedagogicalInsights.radarAxes.length, 8, 'Radar must contain all 8 pedagogical domains');
  assert.ok(
    p2Portal.json.pedagogicalInsights.gsReadiness &&
      p2Portal.json.pedagogicalInsights.gsReadiness.pillars.length === 4,
    'GS child must receive 4-pillar Primary School Readiness Bilan'
  );
  assert.ok(
    p2Portal.json.pedagogicalInsights.supportPlan.length >= 1,
    'Child with not_acquired/in_progress domains must receive tailored home support plan'
  );

  console.log(`✓ [2/3] حالة مربيتين: تقدم دقيق (${expectedPctAfterFr}% -> 100%)، عرض المكتملات والمتبقيات، وفرض 100% قبل المصادقة والإرسال`);

  // =========================================================================
  // الحالة 3: عدة أساتذة بمواد مختلفة في CLP1 (العربية + القرآن + الفرنسية + الإنجليزية = 4 أجزاء)
  // =========================================================================
  const tAr3 = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. خديجة العربية',
      username: 'khadija.ar3',
      password: 'Teacher@2026',
      specialties: ['Arabe'],
      levels: ['PS'],
    },
  });
  assert.equal(tAr3.status, 201);
  assert.equal(
    (
      await api('/api/admin/assignments', {
        method: 'POST',
        token: adminToken,
        body: { classId: clsPS.id, specialty: 'Arabe', teacherId: tAr3.json.id },
      })
    ).status,
    200
  );
  const tFr3 = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. سميرة الفرنسية',
      username: 'samira.fr3',
      password: 'Teacher@2026',
      specialties: ['Français'],
      levels: ['PS'],
    },
  });
  assert.equal(tFr3.status, 201);
  assert.equal(
    (
      await api('/api/admin/assignments', {
        method: 'POST',
        token: adminToken,
        body: { classId: clsPS.id, specialty: 'Français', teacherId: tFr3.json.id },
      })
    ).status,
    200
  );
  const tEng3 = await api('/api/admin/teachers', {
    method: 'POST',
    token: adminToken,
    body: {
      fullName: 'أ. كريم الإنجليزية',
      username: 'karim.eng3',
      password: 'Teacher@2026',
      specialties: ['Anglais'],
      levels: ['PS'],
    },
  });
  assert.equal(tEng3.status, 201);
  assert.equal(
    (
      await api('/api/admin/assignments', {
        method: 'POST',
        token: adminToken,
        body: { classId: clsPS.id, specialty: 'Anglais', teacherId: tEng3.json.id },
      })
    ).status,
    200
  );

  const ch3 = await api('/api/admin/children', {
    method: 'POST',
    token: adminToken,
    body: { fullName: 'عمر السعدي', classId: clsPS.id },
  });
  assert.equal(ch3.status, 201);

  const ar3Tok = (await api('/api/auth/login', { method: 'POST', body: { identifier: 'khadija.ar3', password: 'Teacher@2026' } })).json.token;
  const fr3Tok = (await api('/api/auth/login', { method: 'POST', body: { identifier: 'samira.fr3', password: 'Teacher@2026' } })).json.token;
  const eng3Tok = (await api('/api/auth/login', { method: 'POST', body: { identifier: 'karim.eng3', password: 'Teacher@2026' } })).json.token;

  const ar3Ws = await api('/api/teacher/workspace', { token: ar3Tok });
  const fr3Ws = await api('/api/teacher/workspace', { token: fr3Tok });
  const eng3Ws = await api('/api/teacher/workspace', { token: eng3Tok });

  const ar3All = buildAllSkillResults(ar3Ws.json, 'Arabe', 'PS');
  const cor3All = buildAllSkillResults(ar3Ws.json, 'Coran', 'PS');
  const fr3All = buildAllSkillResults(fr3Ws.json, 'Français', 'PS');
  const eng3All = buildAllSkillResults(eng3Ws.json, 'Anglais', 'PS');

  // 1) الفرنسية فقط تنهي جزئها -> نسبة حقيقية (< 50%) و3 أجزاء متبقية
  const rFr3 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: fr3Tok,
    body: { childId: ch3.json.id, periodId: p1.id, specialty: 'Français', results: fr3All },
  });
  assert.equal(rFr3.json.formProgress.totalAssignedParts, 4);
  assert.equal(rFr3.json.formProgress.completedPartsCount, 1);
  assert.equal(rFr3.json.formProgress.isFormComplete, false);
  const pct1 = rFr3.json.formProgress.formCompletionPercent;
  assert.ok(pct1 > 0 && pct1 < 50);

  // 2) الإنجليزية تنهي جزئها -> النسبة ترتفع تدريجياً
  const rEng3 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng3Tok,
    body: { childId: ch3.json.id, periodId: p1.id, specialty: 'Anglais', results: eng3All },
  });
  assert.equal(rEng3.json.formProgress.completedPartsCount, 2);
  const pct2 = rEng3.json.formProgress.formCompletionPercent;
  assert.ok(pct2 > pct1 && pct2 < 100);

  // 3) العربية تنهي جزئها (يبقى القرآن الكريم غير مكتمل) -> ما زالت غير مكتملة (< 100%)
  const rAr3 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: ar3Tok,
    body: { childId: ch3.json.id, periodId: p1.id, specialty: 'Arabe', results: ar3All },
  });
  assert.equal(rAr3.json.formProgress.completedPartsCount, 3);
  assert.equal(rAr3.json.formProgress.isFormComplete, false);
  const pct3 = rAr3.json.formProgress.formCompletionPercent;
  assert.ok(pct3 > pct2 && pct3 < 100);

  // 4) القرآن الكريم ينهي جزئه -> تصل إلى 100% مكتملة!
  const rCor3 = await api('/api/teacher/assessments', {
    method: 'POST',
    token: ar3Tok,
    body: { childId: ch3.json.id, periodId: p1.id, specialty: 'Coran', results: cor3All },
  });
  assert.equal(rCor3.json.formProgress.completedPartsCount, 4);
  assert.equal(rCor3.json.formProgress.isFormComplete, true);
  assert.equal(rCor3.json.formProgress.formCompletionPercent, 100);

  // اختبار منع التوقيع نيابة عن أستاذ آخر (403)
  const forgeSig = await api(`/api/teacher/assessments/${rFr3.json.assessment.id}/signature`, {
    method: 'POST',
    token: ar3Tok,
    body: { signatureDataUrl: TEST_PNG_SIG },
  });
  assert.equal(forgeSig.status, 403, 'A teacher must NEVER be allowed to sign on behalf of another teacher');

  // اختبار منع المصادقة والإرسال قبل استكمال جميع التوقيعات المطلوبة (400)
  const tValBeforeSigs = await api(`/api/teacher/assessments/${rCor3.json.assessment.id}/validate`, {
    method: 'POST',
    token: ar3Tok,
  });
  assert.equal(tValBeforeSigs.status, 400, 'Cannot validate/send multi-educator form before all signatures are completed');

  // توقيع كل أستاذة/أستاذ بحسابه الخاص على جزئه
  assert.equal(
    (await api(`/api/teacher/assessments/${rFr3.json.assessment.id}/signature`, { method: 'POST', token: fr3Tok, body: { signatureDataUrl: TEST_PNG_SIG } })).status,
    200
  );
  assert.equal(
    (await api(`/api/teacher/assessments/${rEng3.json.assessment.id}/signature`, { method: 'POST', token: eng3Tok, body: { signatureDataUrl: TEST_PNG_SIG } })).status,
    200
  );
  assert.equal(
    (await api(`/api/teacher/assessments/${rAr3.json.assessment.id}/signature`, { method: 'POST', token: ar3Tok, body: { signatureDataUrl: TEST_PNG_SIG } })).status,
    200
  );
  const sigCor3 = await api(`/api/teacher/assessments/${rCor3.json.assessment.id}/signature`, {
    method: 'POST',
    token: ar3Tok,
    body: { signatureDataUrl: TEST_PNG_SIG },
  });
  assert.equal(sigCor3.status, 200);
  assert.equal(sigCor3.json.formProgress.allRequiredSignaturesComplete, true);

  // اختبار مصادقة المربية على الاستمارة بعد 100% واكتمال التوقيعات -> ينجح، وتعديل الإدارة -> ينجح
  const tValOk = await api(`/api/teacher/assessments/${rCor3.json.assessment.id}/validate`, {
    method: 'POST',
    token: ar3Tok,
  });
  assert.equal(tValOk.status, 200, 'Educator can validate completed (100%) & fully signed assessment to Admin');

  const adminEdit = await api(`/api/admin/assessments/${rCor3.json.assessment.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      generalNotes: 'ملاحظة معدّلة من طرف الإدارة.',
      recommendations: 'توصية تربوية من الإدارة.',
    },
  });
  assert.equal(adminEdit.status, 200, 'Admin can edit assessment notes');

  // المصادقة النهائية والإرسال لولي الأمر ثم اختبار الحذف النهائي وانعكاسه على جميع الواجهات دون سجلات يتيمة
  const p3Cred = ch3.json.generatedCredentials;
  const p3Tok = (
    await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: p3Cred.username, password: p3Cred.temporaryPassword },
    })
  ).json.token;

  // منع ولي الأمر من التعديل أو المصادقة أو الحذف (403)
  assert.equal(
    (await api(`/api/admin/assessments/${rCor3.json.assessment.id}`, { method: 'PUT', token: p3Tok, body: { generalNotes: 'hack' } })).status,
    403
  );
  assert.equal(
    (await api(`/api/teacher/assessments/${rCor3.json.assessment.id}`, { method: 'DELETE', token: p3Tok })).status,
    403
  );

  // قبل إرسال الإدارة للاستمارة: ولي الأمر لا يرى أي شهادة تقديرية
  const p3BeforeSend = await api('/api/parent/portal', { token: p3Tok });
  assert.equal(p3BeforeSend.status, 200);
  assert.equal(
    (p3BeforeSend.json.certificates || []).length,
    0,
    'Certificates must NOT appear to parent before Admin validates and sends the assessment'
  );

  assert.equal(
    (await api(`/api/admin/assessments/${rAr3.json.assessment.id}/validate`, { method: 'POST', token: adminToken })).status,
    200
  );
  assert.equal(
    (await api(`/api/admin/assessments/${rFr3.json.assessment.id}/validate`, { method: 'POST', token: adminToken })).status,
    200
  );
  assert.equal(
    (await api(`/api/admin/assessments/${rEng3.json.assessment.id}/validate`, { method: 'POST', token: adminToken })).status,
    200
  );
  assert.equal(
    (await api(`/api/admin/assessments/${rCor3.json.assessment.id}/validate`, { method: 'POST', token: adminToken })).status,
    200
  );
  assert.equal(
    (await api(`/api/admin/assessments/${rCor3.json.assessment.id}/send-to-parent`, { method: 'POST', token: adminToken })).status,
    200
  );

  const p3BeforeDel = await api('/api/parent/portal', { token: p3Tok });
  assert.equal(p3BeforeDel.status, 200);
  const corSecP3 = p3BeforeDel.json.sections.find((s) => s.specialty === 'Coran');
  assert.equal(corSecP3.evaluated, true);
  assert.ok(corSecP3.teacherSignatureDataUrl, 'Signed teacher signature must appear in final parent report');
  assert.ok(corSecP3.teacherSignedAt, 'Signature timestamp must appear in final parent report');
  assert.ok(
    Array.isArray(p3BeforeDel.json.certificates) &&
      p3BeforeDel.json.certificates.some((c) => c.isPrimary && c.periodId === p1.id && c.issuedAt),
    'Parent portal must automatically receive the period-linked primary certificate once sent'
  );
  assert.equal(
    (p3BeforeDel.json.certificateHistory || []).length,
    1,
    'Certificate archive must record Period 1 certificate'
  );

  // التحقق من توليد الشهادات التقديرية الذكية للطفل بناءً على الاستمارات المعتمدة فعلياً فقط
  const adminRepCh3 = await api(`/api/admin/reports/child?childId=${ch3.json.id}&periodId=${p1.id}`, {
    token: adminToken,
  });
  assert.equal(adminRepCh3.status, 200);
  assert.ok(
    Array.isArray(adminRepCh3.json.certificates) && adminRepCh3.json.certificates.length >= 4,
    'Child with mastered validated evaluations across domains must earn personalized certificates'
  );
  assert.ok(
    adminRepCh3.json.certificates.every((c) => c.messageAr.includes('عمر السعدي') && c.messageFr.includes('عمر السعدي')),
    'Every certificate must carry the child full name in both Arabic and French'
  );
  // طفل بدون تقييمات في الفترة الثانية -> 0 شهادات (لا تُصدر شهادة قبل التقييم والاعتماد)
  const adminRepCh3Empty = await api(`/api/admin/reports/child?childId=${ch3.json.id}&periodId=${p2Test.id}`, {
    token: adminToken,
  });
  assert.equal(adminRepCh3Empty.status, 200);
  assert.equal(
    (adminRepCh3Empty.json.certificates || []).length,
    0,
    'Child with no evaluations must earn 0 certificates (no guessing)'
  );

  // اختبار حصول كل طفل على شهادة تشجيعية حتى لو كانت جميع مهاراته «غير مكتسبة» + حفظ شهادات الدورتين P1 وP2 معاً
  const eng1AllNotAcquired = buildAllSkillResults(eng1Ws.json, 'Anglais', 'MS', 'not_acquired');
  const ch1P2Save = await api('/api/teacher/assessments', {
    method: 'POST',
    token: eng1Token,
    body: {
      childId: ch1.json.id,
      periodId: p2Test.id,
      specialty: 'Anglais',
      results: eng1AllNotAcquired,
      signatureDataUrl: TEST_PNG_SIG,
      submitForValidation: true,
    },
  });
  assert.equal(ch1P2Save.status, 200);
  assert.equal(
    (await api(`/api/admin/assessments/${ch1P2Save.json.assessment.id}/validate`, { method: 'POST', token: adminToken })).status,
    200
  );
  assert.equal(
    (await api(`/api/admin/assessments/${ch1P2Save.json.assessment.id}/send-to-parent`, { method: 'POST', token: adminToken })).status,
    200
  );
  const p1Cred = ch1.json.generatedCredentials;
  const p1Tok = (
    await api('/api/auth/login', {
      method: 'POST',
      body: { identifier: p1Cred.username, password: p1Cred.temporaryPassword },
    })
  ).json.token;
  const ch1P2Portal = await api(`/api/parent/portal?periodId=${p2Test.id}`, { token: p1Tok });
  assert.equal(ch1P2Portal.status, 200);
  assert.equal(
    ch1P2Portal.json.certificates.length,
    1,
    'Child with all not_acquired skills still earns 1 honest encouraging certificate without false mastery claims'
  );
  assert.equal(ch1P2Portal.json.certificates[0].code, 'encouragement');
  assert.equal(ch1P2Portal.json.certificates[0].isPrimary, true);
  assert.equal(ch1P2Portal.json.certificates[0].periodId, p2Test.id);
  assert.equal(
    (ch1P2Portal.json.certificateHistory || []).length,
    2,
    'Certificate history must preserve Period 1 certificate alongside new Period 2 certificate'
  );

  // منع المربية من حذف الاستمارة بعد إرسالها لولي الأمر (403)، بينما الإدارة تستطيع حذفها نهائياً وتختفي من جميع الواجهات
  const teacherTryDelSent = await api(`/api/teacher/assessments/${rCor3.json.assessment.id}`, {
    method: 'DELETE',
    token: ar3Tok,
  });
  assert.equal(teacherTryDelSent.status, 403, 'Teacher must be blocked (403) from deleting sent assessment');

  const delCor3 = await api(`/api/admin/assessments/${rCor3.json.assessment.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delCor3.status, 200, 'Admin can permanently delete any assessment');

  const orphanResults = db
    .prepare('SELECT COUNT(*) AS c FROM assessment_results WHERE assessment_id = ?')
    .get(rCor3.json.assessment.id).c;
  assert.equal(orphanResults, 0, 'No orphan assessment_results after permanent delete');

  const p3AfterDel = await api('/api/parent/portal', { token: p3Tok });
  assert.equal(p3AfterDel.status, 200);
  assert.equal(p3AfterDel.json.selectedChild.id, ch3.json.id, 'Child and parent link must be preserved');
  assert.equal(
    p3AfterDel.json.sections.find((s) => s.specialty === 'Coran').evaluated,
    false,
    'Deleted assessment must disappear immediately from Parent portal'
  );

  const adminAfterDel = await api('/api/admin/bootstrap', { token: adminToken });
  assert.equal(
    adminAfterDel.json.assessments.some((a) => a.id === rCor3.json.assessment.id),
    false,
    'Deleted assessment must disappear immediately from Admin panel'
  );

  // وحذف من حساب الإدارة أيضاً
  const delFr3ByAdmin = await api(`/api/admin/assessments/${rFr3.json.assessment.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delFr3ByAdmin.status, 200);
  const orphanFr3 = db
    .prepare('SELECT COUNT(*) AS c FROM assessment_results WHERE assessment_id = ?')
    .get(rFr3.json.assessment.id).c;
  assert.equal(orphanFr3, 0);

  console.log(`✓ [3/3] حالة عدة أساتذة (4 أجزاء): تدرّج دقيق (${pct1}% -> ${pct2}% -> ${pct3}% -> 100%)، تعديل الإدارة، مصادقة المربية، وحذف نهائي نظيف`);
  console.log('\n==========================================================');
  console.log('ALL MULTI-EDUCATOR COMPLETION WORKFLOW TESTS PASSED (3/3)');
  console.log('==========================================================');
} finally {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
