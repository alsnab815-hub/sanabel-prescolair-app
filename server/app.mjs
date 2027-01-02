import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';
import { uid } from './ids.mjs';
import { ensureDbClient, parseJsonArray } from './dbClient.mjs';
import { REQUIRED_SANABEL_TABLES } from './pgAdapter.mjs';
import {
  getAdminAiGovernance,
  getAiSettings,
  handleSanabelAiChat,
  resolveAuthorizedSpaceMode,
} from './sanabel-ai/index.mjs';
import { getActiveAiProviderInfo } from './sanabel-ai/provider.mjs';
import {
  buildCorsHeaders,
  buildSecurityHeaders,
  buildSessionCookie,
  createLoginRateLimiter,
  decryptPinFromVault,
  encryptPinForVault,
  generateChildPin,
  generateParentUsername,
  generateSessionToken,
  generateStrongTempPassword,
  generateTeacherPin,
  generateTeacherUsername,
  getClientIp,
  hashPassword,
  hashSessionToken,
  isBlockedPublicPath,
  isHttpsRequest,
  normalizeLoginIdentifier,
  sanitizeErrorForLog,
  verifyPassword,
} from './security.mjs';
import {
  buildAdminActivityReport,
  buildAdminAnalytics,
  buildChildPeriodComparison,
  logActivity,
  updateAlertSettings,
} from './analytics.mjs';

const VALID_SPECIALTIES = ['Arabe', 'Français', 'Anglais', 'Coran'];
const VALID_STATUSES = ['acquired', 'in_progress', 'not_acquired', 'not_evaluated'];
const DEFAULT_LEVEL_CODES = ['PS', 'MS', 'GS'];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

async function readJsonBody(req) {
  if (req && req.body !== undefined) {
    if (typeof req.body === 'object' && req.body !== null && !Buffer.isBuffer(req.body)) {
      return req.body;
    }
    const rawPre = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8').trim()
      : String(req.body || '').trim();
    if (!rawPre) return {};
    try {
      return JSON.parse(rawPre);
    } catch {
      throw new HttpError(400, 'صيغة البيانات المرسلة (JSON) غير صالحة.');
    }
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 2 * 1024 * 1024) {
      throw new HttpError(413, 'حجم الطلب يتجاوز الحد المسموح به.');
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'صيغة البيانات المرسلة (JSON) غير صالحة.');
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email || null,
    username: row.username || null,
    fullName: row.full_name,
    role: row.role,
    specialties: parseJsonArray(row.specialties_json, []),
    levels: parseJsonArray(row.levels_json, []),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

async function runInTransaction(db, fn) {
  return db.transaction(fn);
}

async function getLevelMaps(db) {
  const rows = await db.all('SELECT id, code FROM levels ORDER BY sort_order ASC');
  const idToCode = new Map(rows.map((r) => [r.id, r.code]));
  const codeToId = new Map(rows.map((r) => [r.code, r.id]));
  const allCodes = rows.map((r) => r.code);
  return { idToCode, codeToId, allCodes: allCodes.length > 0 ? allCodes : DEFAULT_LEVEL_CODES };
}

function parseSkillTargetLevels(skillRow, idToCode, fallbackAllCodes) {
  if (skillRow.level_id && idToCode.has(skillRow.level_id)) {
    const single = idToCode.get(skillRow.level_id);
    try {
      const parsed = parseJsonArray(skillRow.levels_json, []);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.length < fallbackAllCodes.length) {
        return parsed;
      }
    } catch {
      // fall back to level_id
    }
    return [single];
  }
  try {
    const parsed = parseJsonArray(skillRow.levels_json, []);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore malformed json
  }
  return fallbackAllCodes;
}

function normalizeIncomingTargetLevels(body, idToCode, allCodes) {
  if (Array.isArray(body.targetLevels) && body.targetLevels.length > 0) {
    const cleaned = [...new Set(body.targetLevels.map((c) => String(c).trim().toUpperCase()).filter(Boolean))];
    if (cleaned.length > 0) return cleaned;
  }
  if (body.levelId) {
    const code = idToCode.get(String(body.levelId));
    if (code) return [code];
  }
  return allCodes;
}

/**
 * حساب نسبة التقدم التربوي حصرياً من المهارات التي تم تقييمها فعلاً (دون احتساب غير المقوّمة):
 * - مكتسب = 100% (1 نقطة)
 * - في طور الاكتساب = 50% (0.5 نقطة)
 * - غير مكتسب = 0% (0 نقطة)
 */
function computeDomainProgressStats(evaluatedSkills, scaleType) {
  let acquiredCount = 0;
  let inProgressCount = 0;
  let notAcquiredCount = 0;
  let notEvaluatedCount = 0;

  for (const sk of evaluatedSkills) {
    if (sk.status === 'acquired') acquiredCount++;
    else if (sk.status === 'in_progress') inProgressCount++;
    else if (sk.status === 'not_acquired') notAcquiredCount++;
    else if (sk.status === 'not_evaluated') notEvaluatedCount++;
  }

  // استثناء "غير مقوّم / Non évalué" من مقام نسبة التقدم حتى لا يخفض النتيجة
  const evaluatedCount = acquiredCount + inProgressCount + notAcquiredCount;
  const weightedPoints = acquiredCount * 1 + inProgressCount * 0.5;
  const progressPercent =
    evaluatedCount > 0 ? Math.round((weightedPoints / evaluatedCount) * 100) : 0;

  const isQuran = scaleType === 'quran_3';
  const calculationExplanation =
    evaluatedCount === 0
      ? 'لم يتم تقويم أي عنصر في هذا المجال خلال هذه الفترة بعد.'
      : isQuran
        ? `احتُسبت نسبة التقدم على أساس السور المقوَّمة فقط (${evaluatedCount} سورة): «حفظها وأتقنها» = 100%، و«في طور الحفظ» = 50%، دون احتساب السور غير المقوَّمة.`
        : `احتُسبت نسبة التقدم على أساس المهارات المقوَّمة فقط (${evaluatedCount} مهارة): «مكتسب» = 100%، و«في طور الاكتساب» = 50%، دون احتساب المهارات التي لم يتم تقييمها بعد.`;

  const skillsNeedingSupport = evaluatedSkills
    .filter((s) => s.status === 'not_acquired' || s.status === 'in_progress')
    .sort((a, b) => (a.status === 'not_acquired' ? -1 : 1) - (b.status === 'not_acquired' ? -1 : 1))
    .map((s) => ({
      id: s.id,
      titleAr: s.titleAr,
      status: s.status,
      supportTipAr: s.supportTipAr || '',
    }));

  return {
    evaluatedCount,
    acquiredCount,
    inProgressCount,
    notAcquiredCount,
    progressPercent,
    calculationExplanation,
    skillsNeedingSupport,
  };
}

async function getInstitutionSettings(db) {
  const row = await db.get('SELECT * FROM institution_settings WHERE id = 1');
  if (!row) {
    return {
      nameAr: 'مؤسسة السنابل للتربية والتعليم الأولي',
      nameFr: 'Institution Al-Sanabel – École préscolaire privée',
      nameEn: 'Al-Sanabel Private Preschool Institution',
      address: 'الأندلس بوسكورة المجموعة واحد العمارة 2 الطابق الأول',
      logoDataUrl: null,
    };
  }
  return {
    nameAr: row.name_ar,
    nameFr: row.name_fr,
    nameEn: row.name_en,
    address: row.address,
    logoDataUrl: row.logo_data_url || null,
    logoUrl: row.logo_data_url
      ? `/api/institution/logo?v=${encodeURIComponent(String(row.updated_at || '1'))}`
      : null,
    updatedAt: row.updated_at,
  };
}

async function buildRequiredSkillSetsByLevelAndSpecialty(db) {
  const { idToCode, allCodes } = await getLevelMaps(db);
  const rows = await db.all(
    `SELECT s.id, s.level_id, s.levels_json, d.specialty
     FROM skills s
     JOIN assessment_domains d ON d.id = s.domain_id
     LEFT JOIN assessment_subdomains sd ON sd.id = s.subdomain_id
     WHERE d.is_active = TRUE AND d.is_archived = FALSE
       AND s.is_active = TRUE AND s.is_archived = FALSE
       AND (s.subdomain_id IS NULL OR (sd.is_active = TRUE AND sd.is_archived = FALSE))`
  );
  const map = new Map();
  for (const r of rows) {
    const targets = parseSkillTargetLevels(r, idToCode, allCodes);
    for (const lvl of targets) {
      const key = `${lvl}::${r.specialty}`;
      if (!map.has(key)) map.set(key, new Set());
      map.get(key).add(r.id);
    }
  }
  return map;
}

async function computeCompletionStatus(
  db,
  childId,
  classId,
  schoolYearId,
  periodId,
  { skillSetsByLevelSpec = null, levelCode = null, preloaded = null } = {}
) {
  let resolvedLevelCode = levelCode;
  if (!resolvedLevelCode) {
    const clsRow = await db.get(
      `SELECT l.code AS level_code
       FROM classes c
       JOIN levels l ON l.id = c.level_id
       WHERE c.id = ?`,
      classId
    );
    resolvedLevelCode = clsRow?.level_code || '';
  }

  const skillSets =
    skillSetsByLevelSpec || (await buildRequiredSkillSetsByLevelAndSpecialty(db));

  // المربيات والأساتذة المسندون فعلياً لهذا القسم (مع منع احتساب نفس التخصص مرتين)
  const rawSlots = preloaded?.slotsByClassId
    ? preloaded.slotsByClassId.get(classId) || []
    : await db.all(
        `SELECT ta.specialty, ta.teacher_id, u.full_name AS teacher_name
         FROM teacher_assignments ta
         JOIN users u ON u.id = ta.teacher_id
         WHERE ta.class_id = ? AND u.is_active = TRUE
         ORDER BY ta.specialty ASC`,
        classId
      );
  const uniqueSlotsBySpec = new Map();
  for (const s of rawSlots) {
    if (!uniqueSlotsBySpec.has(s.specialty)) {
      uniqueSlotsBySpec.set(s.specialty, s);
    }
  }
  const slots = Array.from(uniqueSlotsBySpec.values());

  // المهارات المقوّمة فعلياً لكل تخصص في هذه الاستمارة (مع إزالة أي تكرار عبر Set)
  const bulkKey = `${childId}::${schoolYearId}::${periodId}`;
  const assessRows = preloaded?.assessByKey
    ? preloaded.assessByKey.get(bulkKey) || []
    : await db.all(
        `SELECT a.id, a.specialty, a.updated_at, a.validation_status,
                a.teacher_signature_data_url, a.teacher_signed_at, a.teacher_signed_by
         FROM assessments a
         WHERE a.child_id = ? AND a.school_year_id = ? AND a.period_id = ?`,
        childId,
        schoolYearId,
        periodId
      );
  const assessBySp = new Map(assessRows.map((r) => [r.specialty, r]));

  const evaluatedSkillsBySp = new Map();
  if (preloaded?.evalSkillsByKey) {
    const preMap = preloaded.evalSkillsByKey.get(bulkKey);
    if (preMap) {
      for (const [sp, skSet] of preMap.entries()) {
        evaluatedSkillsBySp.set(sp, skSet);
      }
    }
  } else if (assessRows.length > 0) {
    const resultRows = await db.all(
      `SELECT a.specialty, ar.skill_id
       FROM assessment_results ar
       JOIN assessments a ON a.id = ar.assessment_id
       WHERE a.child_id = ? AND a.school_year_id = ? AND a.period_id = ?`,
      childId,
      schoolYearId,
      periodId
    );
    for (const r of resultRows) {
      if (!evaluatedSkillsBySp.has(r.specialty)) {
        evaluatedSkillsBySp.set(r.specialty, new Set());
      }
      evaluatedSkillsBySp.get(r.specialty).add(r.skill_id);
    }
  }

  const detailedSlots = [];
  let totalRequiredSkills = 0;
  let totalEvaluatedSkills = 0;

  for (const s of slots) {
    const requiredSet = skillSets.get(`${resolvedLevelCode}::${s.specialty}`) || new Set();
    const requiredCount = requiredSet.size;
    // الأجزاء التي لا تحتوي على مهارات نشطة لهذا المستوى لا تُعطّل الاكتمال
    if (requiredCount === 0) continue;

    const found = assessBySp.get(s.specialty);
    const evalSet = evaluatedSkillsBySp.get(s.specialty) || new Set();
    let evaluatedRequiredCount = 0;
    for (const skId of evalSet) {
      if (requiredSet.has(skId)) evaluatedRequiredCount++;
    }

    const partComplete = evaluatedRequiredCount >= requiredCount;
    const rawPartPercent = Math.round((evaluatedRequiredCount / requiredCount) * 100);
    const partPercent = partComplete ? 100 : Math.min(99, rawPartPercent);

    totalRequiredSkills += requiredCount;
    totalEvaluatedSkills += Math.min(evaluatedRequiredCount, requiredCount);

    detailedSlots.push({
      specialty: s.specialty,
      teacherId: s.teacher_id,
      teacherName: s.teacher_name,
      completed: partComplete,
      evaluatedCount: evaluatedRequiredCount,
      requiredCount,
      partPercent,
      validationStatus: found?.validation_status || null,
      signed: Boolean(found?.teacher_signature_data_url && found?.teacher_signed_at),
      signedAt: found?.teacher_signed_at || null,
      updatedAt: found?.updated_at || null,
    });
  }

  const totalAssignedCount = detailedSlots.length;
  const completedCount = detailedSlots.filter((s) => s.completed).length;
  const signedPartsCount = detailedSlots.filter((s) => s.signed).length;
  const allRequiredSignaturesComplete =
    totalAssignedCount > 0 && signedPartsCount === totalAssignedCount;
  const unsignedParts = detailedSlots
    .filter((s) => !s.signed)
    .map((s) => ({
      specialty: s.specialty,
      teacherName: s.teacherName,
    }));
  const isFormComplete =
    totalAssignedCount > 0 &&
    completedCount === totalAssignedCount &&
    totalRequiredSkills > 0;

  const rawPercent =
    totalRequiredSkills > 0
      ? Math.round((totalEvaluatedSkills / totalRequiredSkills) * 100)
      : 0;
  const completionPercent = isFormComplete ? 100 : Math.min(99, rawPercent);

  let status = 'en_cours';
  let labelFr = 'Incomplète';
  let labelAr = 'غير مكتملة';
  if (isFormComplete) {
    status = 'complete';
    labelFr = 'Complète (100%)';
    labelAr = 'مكتملة (100%)';
  } else if (totalEvaluatedSkills > 0) {
    status = 'partiellement_complete';
    labelFr = `Incomplète (${completionPercent}%)`;
    labelAr = `غير مكتملة (${completionPercent}%)`;
  }

  const completedTeachers = detailedSlots
    .filter((s) => s.completed)
    .map((s) => ({
      teacherId: s.teacherId,
      teacherName: s.teacherName,
      specialty: s.specialty,
      partPercent: 100,
    }));

  const pendingTeachers = detailedSlots
    .filter((s) => !s.completed)
    .map((s) => ({
      teacherId: s.teacherId,
      teacherName: s.teacherName,
      specialty: s.specialty,
      partPercent: s.partPercent,
      evaluatedCount: s.evaluatedCount,
      requiredCount: s.requiredCount,
    }));

  return {
    status,
    labelFr,
    labelAr,
    isFormComplete,
    completionPercent,
    totalRequiredSkills,
    totalEvaluatedSkills,
    completedCount,
    totalAssignedCount,
    signedPartsCount,
    allRequiredSignaturesComplete,
    unsignedParts,
    completedTeachers,
    pendingTeachers,
    slots: detailedSlots,
  };
}

async function computeSafeTeacherFormProgress(
  db,
  { childId, classId, levelCode, schoolYearId, periodId, specialty }
) {
  const compute = () =>
    computeCompletionStatus(db, childId, classId, schoolYearId, periodId, {
      levelCode,
    });
  const full =
    db.driver === 'postgres' && typeof db.withUserContext === 'function'
      ? await db.withUserContext({ userId: 'sys_completion_summary', role: 'admin' }, compute)
      : await compute();

  const ownSlot = full.slots.find((s) => s.specialty === specialty) || null;
  const completedParts = full.slots
    .filter((s) => s.completed)
    .map((s) => ({
      specialty: s.specialty,
      teacherName: s.teacherName,
      partPercent: 100,
      evaluatedCount: s.evaluatedCount,
      requiredCount: s.requiredCount,
      remainingCount: 0,
    }));
  const missingParts = full.slots
    .filter((s) => !s.completed)
    .map((s) => ({
      specialty: s.specialty,
      teacherName: s.teacherName,
      partPercent: s.partPercent,
      evaluatedCount: s.evaluatedCount,
      requiredCount: s.requiredCount,
      remainingCount: Math.max(0, s.requiredCount - s.evaluatedCount),
    }));
  return {
    formCompletionPercent: full.completionPercent,
    isFormComplete: full.isFormComplete,
    totalRequiredSkills: full.totalRequiredSkills,
    totalEvaluatedSkills: full.totalEvaluatedSkills,
    completedPartsCount: full.completedCount,
    totalAssignedParts: full.totalAssignedCount,
    ownPartComplete: ownSlot ? ownSlot.completed : false,
    ownPartPercent: ownSlot ? ownSlot.partPercent : 0,
    ownEvaluatedCount: ownSlot ? ownSlot.evaluatedCount : 0,
    ownRequiredCount: ownSlot ? ownSlot.requiredCount : 0,
    ownSigned: ownSlot ? Boolean(ownSlot.signed) : false,
    signedPartsCount: full.signedPartsCount,
    allRequiredSignaturesComplete: full.allRequiredSignaturesComplete,
    unsignedParts: full.unsignedParts,
    completedParts,
    missingParts,
  };
}

function validateSignatureDataUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) {
    throw new HttpError(400, 'يرجى رسم التوقيع الإلكتروني قبل الحفظ.');
  }
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(val)) {
    throw new HttpError(400, 'صيغة التوقيع الإلكتروني غير صالحة (يجب أن تكون صورة PNG).');
  }
  if (val.length < 120 || val.length > 250_000) {
    throw new HttpError(400, 'حجم التوقيع الإلكتروني غير صالح.');
  }
  return val;
}

/**
 * استخراج الشهادات التقديرية الذكية للطفل استناداً فقط إلى الاستمارات المعتمدة فعلياً.
 * - لا تُصدر أي شهادة قبل اعتماد الإدارة للاستمارة (validated / sent_to_parent / viewed_by_parent).
 * - كل طفل أُكملت استمارته واعتُمدت يحصل دون استثناء على شهادة تشجيعية أساسية صادقة تناسب مستواه وتقدمه،
 *   بالإضافة إلى شهادات التميّز الخاصة بالمجالات التي أتقنها فعلياً.
 */
function computeChildCertificates(
  sections,
  generalSummary,
  childFullName,
  meta = {}
) {
  if (!generalSummary || !generalSummary.hasAnyEvaluation) return [];

  const validatedSections = (sections || []).filter(
    (s) =>
      s.evaluated &&
      ['validated', 'sent_to_parent', 'viewed_by_parent'].includes(s.validationStatus || '')
  );
  if (validatedSections.length === 0) return [];

  const latestIssuedMs = validatedSections.reduce((max, s) => {
    const raw = s.validatedAt || s.sentToParentAt || s.updatedAt;
    const t = raw ? new Date(raw).getTime() : 0;
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  const issuedAt = latestIssuedMs
    ? new Date(latestIssuedMs).toISOString()
    : new Date().toISOString();

  const periodId = meta.periodId || null;
  const periodNameAr = meta.periodNameAr || '';
  const periodNameFr = meta.periodNameFr || '';
  const schoolYearId = meta.schoolYearId || null;
  const schoolYearLabel = meta.schoolYearLabel || '';
  const idSuffix = periodId ? `_${periodId}` : '';

  const attachMeta = (cert) => ({
    ...cert,
    id: `${cert.id}${idSuffix}`,
    periodId,
    periodNameAr,
    periodNameFr,
    schoolYearId,
    schoolYearLabel,
    issuedAt,
  });

  // تجميع إحصائيات المجالات الثمانية حسب رقم المجال (1..8) عبر العربية والفرنسية
  const domainBucket = new Map();
  const addDomainMetrics = (idx, stats) => {
    if (!stats || stats.evaluatedCount <= 0) return;
    const prev = domainBucket.get(idx) || { evaluated: 0, acquired: 0 };
    prev.evaluated += stats.evaluatedCount;
    prev.acquired += stats.acquiredCount;
    domainBucket.set(idx, prev);
  };

  let englishMetrics = { evaluated: 0, acquired: 0 };

  for (const sec of validatedSections) {
    for (const dom of sec.domains || []) {
      const allSkills = (dom.subdomains || []).flatMap((sd) => sd.skills || []);
      const actuallyEvaluated = allSkills.filter((sk) => sk.status !== 'not_evaluated');
      if (actuallyEvaluated.length === 0) continue;
      const acq = actuallyEvaluated.filter((sk) => sk.status === 'acquired').length;
      const stats = { evaluatedCount: actuallyEvaluated.length, acquiredCount: acq };

      if (sec.specialty === 'Anglais') {
        englishMetrics.evaluated += stats.evaluatedCount;
        englishMetrics.acquired += stats.acquiredCount;
        continue;
      }
      if (sec.specialty === 'Coran') continue;

      const idMatch = String(dom.id || '').match(/^dom_(?:ar|fr)_([1-8])$/);
      if (idMatch) {
        addDomainMetrics(Number(idMatch[1]), stats);
        continue;
      }

      const hay = `${dom.titleAr || ''} ${dom.titleFr || ''}`.toLowerCase();
      if (/استقلالي|autonomie|comportement scolaire/.test(hay)) addDomainMetrics(1, stats);
      else if (/استكشاف الذات|découverte de soi|environnement/.test(hay)) addDomainMetrics(2, stats);
      else if (/منطق|رياضي|mathématique|logique/.test(hay)) addDomainMetrics(3, stats);
      else if (/تعبير|تواصل|linguistique|communication/.test(hay)) addDomainMetrics(4, stats);
      else if (/حسي|فني|جمالي|sensorimoteur|artistique|esthétique/.test(hay)) addDomainMetrics(5, stats);
      else if (/قيم|عيش مشترك|valeurs|vivre-ensemble/.test(hay)) addDomainMetrics(6, stats);
      else if (/تخطيط|تنظيم|تنفيذ|planification|organisation|exécutive/.test(hay)) addDomainMetrics(7, stats);
      else if (/ملاحظة|قدرات|observation pédagogique|facultés/.test(hay)) addDomainMetrics(8, stats);
    }
  }

  const getPct = (m) => (m && m.evaluated > 0 ? Math.round((m.acquired / m.evaluated) * 100) : 0);
  const isMastered = (idx) => {
    const m = domainBucket.get(idx);
    return Boolean(m && m.evaluated > 0 && m.acquired >= 1 && getPct(m) >= 75);
  };

  const masteredDomainIds = [1, 2, 3, 4, 5, 6, 7, 8].filter(isMastered);
  const certs = [];
  const name = childFullName || 'الطفل';
  const overallPct = generalSummary.overallProgressPercent || 0;

  // 0. الشهادة التشجيعية الأساسية المضمونة لكل طفل أُعتمدت استمارته (دون استثناء وبصدق تربوي تام)
  if (overallPct >= 80) {
    certs.push(
      attachMeta({
        id: 'cert_encouragement',
        code: 'encouragement',
        isPrimary: true,
        titleAr: 'شهادة التألق والتميّز التربوي',
        titleFr: "Certificat d'Excellence et de Réussite",
        messageAr: `أحسنت يا ${name}، واصل التألق! لقد أظهرت تميّزاً جميلاً وحماساً رائعاً في اكتساب المهارات والمشاركة الإيجابية في أنشطة القسم خلال هذه الفترة.`,
        messageFr: `Bravo ${name}, continue de briller ! Tu as fait preuve d'un bel élan et d'une remarquable réussite dans tes apprentissages durant cette période.`,
        reasonAr: `تقدير لمكتسبات متميزة في المهارات المقوَّمة خلال هذه الدورة (${overallPct}%)`,
        reasonFr: `Félicitations pour de très beaux acquis évalués sur cette période (${overallPct}%)`,
        accentColor: '#7A1C32',
        scorePercent: overallPct,
      })
    );
  } else if (overallPct >= 45) {
    certs.push(
      attachMeta({
        id: 'cert_encouragement',
        code: 'encouragement',
        isPrimary: true,
        titleAr: 'شهادة التقدّم والاجتهاد',
        titleFr: "Certificat de Progrès et d'Efforts",
        messageAr: `أنت تتقدم بخطوات جميلة يا ${name}! نعتزّ بمجهودك المتواصل وتطوّرك الإيجابي في أنشطة القسم، واصل التعلم والاكتشاف بنفس الحماس.`,
        messageFr: `Tu avances à beaux pas, ${name} ! Nous sommes fiers de tes progrès réguliers et de tes efforts quotidiens en classe.`,
        reasonAr: `تقدير لتقدّم إيجابي ومثابرة مستمرة خلال هذه الدورة (${overallPct}%)`,
        reasonFr: `Reconnaissance d'une belle progression et d'efforts constants (${overallPct}%)`,
        accentColor: '#0284C7',
        scorePercent: overallPct,
      })
    );
  } else {
    certs.push(
      attachMeta({
        id: 'cert_encouragement',
        code: 'encouragement',
        isPrimary: true,
        titleAr: 'شهادة التشجيع والخطوات الواعدة',
        titleFr: "Certificat d'Encouragement et de Persévérance",
        messageAr: `كل محاولة تقربك من النجاح يا ${name}! نشجعك بكل محبة على مواصلة التعلم والاكتشاف بخطوات واثقة، ونحن فخورون بمشاركتك وحضورك الجميل معنا.`,
        messageFr: `Chaque essai te rapproche de la réussite, ${name} ! Nous t'encourageons chaleureusement à poursuivre tes découvertes avec confiance et sourire.`,
        reasonAr: 'شهادة تشجيعية تربوية لمواكبة مسار التعلّم وتعزيز الثقة بالنفس',
        reasonFr: "Certificat d'encouragement bienveillant pour accompagner tes apprentissages",
        accentColor: '#0F766E',
        scorePercent: overallPct,
      })
    );
  }

  // 1. شهادة الاستقلالية (المجال 1)
  if (isMastered(1)) {
    const pct = getPct(domainBucket.get(1));
    certs.push(attachMeta({
      id: 'cert_autonomy',
      code: 'autonomy',
      titleAr: 'شهادة الاستقلالية',
      titleFr: "Certificat d'Autonomie",
      messageAr: `تقديراً لـ ${name} على اعتمادك الجميل على نفسك، وانضباطك الإيجابي، وثقتك المتنامية في إنجاز أنشطتك اليومية داخل القسم.`,
      messageFr: `Félicitations à ${name} pour son autonomie remarquable, son sens des responsabilités et sa belle assurance au quotidien en classe.`,
      reasonAr: `تميّز في مجال السلوك المدرسي والاستقلالية (${pct}%)`,
      reasonFr: `Excellence en comportement scolaire et autonomie (${pct}%)`,
      accentColor: '#0284C7',
      scorePercent: pct,
    }));
  }

  // 2. شهادة المثابرة والاجتهاد (المجال 7 أو التقدم العام القوي)
  const overallStrong =
    generalSummary.totalEvaluatedSkills >= 3 &&
    generalSummary.acquiredCount >= 3 &&
    generalSummary.overallProgressPercent >= 75;
  if (isMastered(7) || overallStrong) {
    const pct = isMastered(7)
      ? getPct(domainBucket.get(7))
      : generalSummary.overallProgressPercent;
    certs.push(attachMeta({
      id: 'cert_perseverance',
      code: 'perseverance',
      titleAr: 'شهادة المثابرة والاجتهاد',
      titleFr: "Certificat de Persévérance et d'Assiduité",
      messageAr: `أحسنت يا ${name}! لقد أظهرت اجتهاداً متواصلاً وحماساً رائعاً في التعلّم وإتمام أنشطتك بكل همّة وإتقان.`,
      messageFr: `Bravo ${name} ! Ton sérieux, ta persévérance et tes efforts constants tout au long de cette période font notre grande fierté.`,
      reasonAr: isMastered(7)
        ? `تميّز في مجال التخطيط والتنظيم والوظائف التنفيذية (${pct}%)`
        : `تقدم عام متميز في المكتسبات المقوَّمة (${pct}%)`,
      reasonFr: isMastered(7)
        ? `Excellence en planification, organisation et fonctions exécutives (${pct}%)`
        : `Progression globale remarquable sur les acquis évalués (${pct}%)`,
      accentColor: '#7A1C32',
      scorePercent: pct,
    }));
  }

  // 3. شهادة الصبر (المجال 2 أو المجال 8 أو التميز في حفظ القرآن الكريم)
  const quranSum = generalSummary.quranSummary;
  const quranMastered =
    quranSum &&
    quranSum.evaluatedCount > 0 &&
    quranSum.memorizedCount >= 1 &&
    Math.round((quranSum.memorizedCount / quranSum.evaluatedCount) * 100) >= 75;
  if (isMastered(2) || isMastered(8) || quranMastered) {
    const pct = quranMastered
      ? Math.round((quranSum.memorizedCount / quranSum.evaluatedCount) * 100)
      : isMastered(8)
        ? getPct(domainBucket.get(8))
        : getPct(domainBucket.get(2));
    certs.push(attachMeta({
      id: 'cert_patience',
      code: 'patience',
      titleAr: 'شهادة الصبر',
      titleFr: 'Certificat de Patience',
      messageAr: `هنيئاً لك يا ${name} على هدوئك وصبرك الجميل، وقدرتك على التركيز والمتابعة بثبات في مختلف الأنشطة التربوية.`,
      messageFr: `Félicitations à ${name} pour sa patience admirable, son calme et sa capacité à persévérer avec sérénité dans chaque activité.`,
      reasonAr: quranMastered
        ? `إتقان مميز في حفظ القرآن الكريم (${quranSum.memorizedCount}/${quranSum.evaluatedCount})`
        : `تميّز في التركيز واكتشاف الذات والمحيط (${pct}%)`,
      reasonFr: quranMastered
        ? `Belle maîtrise en mémorisation du Coran (${quranSum.memorizedCount}/${quranSum.evaluatedCount})`
        : `Excellence en découverte de soi et attention pédagogique (${pct}%)`,
      accentColor: '#0F766E',
      scorePercent: pct,
    }));
  }

  // 4. شهادة الرسام الصغير (المجال 5)
  if (isMastered(5)) {
    const pct = getPct(domainBucket.get(5));
    certs.push(attachMeta({
      id: 'cert_little_artist',
      code: 'little_artist',
      titleAr: 'شهادة الرسام الصغير',
      titleFr: 'Certificat du Petit Artiste',
      messageAr: `إبداع رائع يا ${name}! لقد برزت موهبتك الجميلة في الرسم والتلوين والذوق الفني والجمالي بكل إتقان وتناسق.`,
      messageFr: `Magnifique talent, ${name} ! Ta sensibilité artistique, ta créativité graphique et ton sens esthétique illuminent la classe.`,
      reasonAr: `تميّز في المجال الحسي الحركي والذوق الفني والجمالي (${pct}%)`,
      reasonFr: `Excellence en développement sensorimoteur et goût artistique (${pct}%)`,
      accentColor: '#B45309',
      scorePercent: pct,
    }));
  }

  // 5. شهادة المبدع الصغير (التميز في مجالين على الأقل منها الإبداع/الاكتشاف/التخطيط)
  const hasCreativeAnchor = isMastered(5) || isMastered(2) || isMastered(7);
  if (hasCreativeAnchor && masteredDomainIds.length >= 2) {
    const avgPct = Math.round(
      masteredDomainIds.reduce((acc, idx) => acc + getPct(domainBucket.get(idx)), 0) /
        masteredDomainIds.length
    );
    certs.push(attachMeta({
      id: 'cert_little_creator',
      code: 'little_creator',
      titleAr: 'شهادة المبدع الصغير',
      titleFr: 'Certificat du Petit Créateur',
      messageAr: `مبارك لك يا ${name}! خيالك الواسع وفضولك المعرفي وتميّزك في عدة مجالات يجعل منك مبدعاً صغيراً نفخر به.`,
      messageFr: `Bravo ${name} ! Ton imagination, ta curiosité et ton aisance dans plusieurs domaines font de toi un véritable petit créateur.`,
      reasonAr: `تميّز متعدد المجالات (${masteredDomainIds.length} مجالات تربوية مكتسبة بنسبة ${avgPct}%)`,
      reasonFr: `Excellence pluridisciplinaire (${masteredDomainIds.length} domaines maîtrisés à ${avgPct}%)`,
      accentColor: '#7C3AED',
      scorePercent: avgPct,
    }));
  }

  // 6. شهادة التواصل والتعبير (المجال 4 أو اللغة الإنجليزية)
  const englishMastered =
    englishMetrics.evaluated > 0 &&
    englishMetrics.acquired >= 1 &&
    getPct(englishMetrics) >= 75;
  if (isMastered(4) || englishMastered) {
    const pct = isMastered(4) ? getPct(domainBucket.get(4)) : getPct(englishMetrics);
    certs.push(attachMeta({
      id: 'cert_communication',
      code: 'communication',
      titleAr: 'شهادة التواصل والتعبير',
      titleFr: "Certificat de Communication et d'Expression",
      messageAr: `أبدعت يا ${name} في التعبير الشفهي والتواصل الواضح واللباقة في الحديث والإنصات داخل القسم.`,
      messageFr: `Bravo ${name} pour la richesse de ton expression, ton aisance à communiquer et ta belle participation aux échanges en classe.`,
      reasonAr: `تميّز في مجال التعبير اللغوي والتواصل (${pct}%)`,
      reasonFr: `Excellence en expression linguistique et communication (${pct}%)`,
      accentColor: '#0369A1',
      scorePercent: pct,
    }));
  }

  // 7. شهادة التفكير المنطقي (المجال 3)
  if (isMastered(3)) {
    const pct = getPct(domainBucket.get(3));
    certs.push(attachMeta({
      id: 'cert_logical_thinking',
      code: 'logical_thinking',
      titleAr: 'شهادة التفكير المنطقي',
      titleFr: 'Certificat de Pensée Logique',
      messageAr: `ذكي ومتألق يا ${name}! لقد أظهرت قدرة رائعة على الملاحظة والترتيب والتفكير الرياضي والمنطقي السليم.`,
      messageFr: `Félicitations ${name} ! Tu fais preuve d'un esprit curieux et d'une belle maîtrise du raisonnement logique et mathématique.`,
      reasonAr: `تميّز في مجال بناء أدوات التفكير الرياضي والمنطقي (${pct}%)`,
      reasonFr: `Excellence en raisonnement mathématique et logique (${pct}%)`,
      accentColor: '#1D4ED8',
      scorePercent: pct,
    }));
  }

  // 8. شهادة روح التعاون (المجال 6)
  if (isMastered(6)) {
    const pct = getPct(domainBucket.get(6));
    certs.push(attachMeta({
      id: 'cert_cooperation',
      code: 'cooperation',
      titleAr: 'شهادة روح التعاون',
      titleFr: "Certificat d'Esprit de Coopération",
      messageAr: `شكراً لك يا ${name} على أخلاقك الجميلة، ومساعدتك لأصدقائك، واحترامك لقواعد العيش المشترك داخل المؤسسة.`,
      messageFr: `Bravo ${name} pour ta bienveillance, ton sens du partage et ton respect exemplaire des règles du vivre-ensemble.`,
      reasonAr: `تميّز في مجال القيم وقواعد العيش المشترك (${pct}%)`,
      reasonFr: `Excellence en valeurs et règles du vivre-ensemble (${pct}%)`,
      accentColor: '#15803D',
      scorePercent: pct,
    }));
  }

  return certs;
}

const EIGHT_DOMAINS_META = [
  {
    idx: 1,
    shortLabelAr: 'الاستقلالية',
    shortLabelFr: 'Autonomie',
    titleAr: 'السلوك المدرسي والاستقلالية',
    titleFr: 'Comportement scolaire et autonomie',
    activityTitleAr: 'روتين الاستقلالية اليومي',
    activityTitleFr: "Routine quotidienne d'autonomie",
    homeTipAr: 'اشرك الطفل في ترتيب أدواته وملابسه وحقيبته لمدة 10 دقائق يومياً مع تشجيعه على إتمام المهمة بمفرده.',
    homeTipFr: "Impliquez l'enfant 10 min par jour dans le rangement de ses affaires en l'encourageant à terminer seul.",
    frequencyAr: '10 دقائق يومياً لمدة أسبوعين',
  },
  {
    idx: 2,
    shortLabelAr: 'اكتشاف الذات',
    shortLabelFr: 'Découverte',
    titleAr: 'استكشاف الذات والمحيط',
    titleFr: 'Découverte de soi et de son environnement',
    activityTitleAr: 'لعبة المستكشف الصغير',
    activityTitleFr: 'Jeu du petit explorateur',
    homeTipAr: 'تحدّث مع الطفل حول الأشياء المحيطة به (النباتات، الفصول، الحواس) واطلب منه تسميتها ووصفها بأسلوب ممتع.',
    homeTipFr: "Observez ensemble l'environnement (saisons, nature, sens) et invitez l'enfant à nommer et décrire ce qu'il voit.",
    frequencyAr: '3 مرات أسبوعياً',
  },
  {
    idx: 3,
    shortLabelAr: 'التفكير المنطقي',
    shortLabelFr: 'Logique',
    titleAr: 'بناء أدوات التفكير الرياضي والمنطقي',
    titleFr: 'Raisonnement mathématique et logique',
    activityTitleAr: 'ألعاب الفرز والعدّ والترتيب',
    activityTitleFr: 'Jeux de tri, comptage et classement',
    homeTipAr: 'استعمل أشياء منزلية آمنة (أزرار كبيرة، مكعبات، فواكه) لفرزها حسب اللون والحجم والعدّ معاً بطريقة لعبية.',
    homeTipFr: 'Utilisez des objets du quotidien (cubes, fruits) pour trier par couleur/taille et compter en jouant.',
    frequencyAr: '10 دقائق • 4 مرات أسبوعياً',
  },
  {
    idx: 4,
    shortLabelAr: 'التواصل اللغوي',
    shortLabelFr: 'Langage',
    titleAr: 'التعبير اللغوي والتواصل',
    titleFr: 'Expression linguistique et communication',
    activityTitleAr: 'قصة قصيرة وحوار يومي',
    activityTitleFr: 'Histoire courte et dialogue quotidien',
    homeTipAr: 'اقرأ للطفل قصة قصيرة قبل النوم واطلب منه إعادة حكاية حدثين منها بجمل بسيطة، مع تسمية الصور والكلمات الجديدة.',
    homeTipFr: "Lisez une courte histoire le soir puis demandez à l'enfant de raconter deux moments avec ses propres mots.",
    frequencyAr: '10 دقائق كل مساء',
  },
  {
    idx: 5,
    shortLabelAr: 'الحسي والفني',
    shortLabelFr: 'Artistique',
    titleAr: 'السلوك الحسي الحركي والذوق الفني',
    titleFr: 'Sensorimoteur et goût artistique',
    activityTitleAr: 'تمارين الرسم والقصّ والخطوط',
    activityTitleFr: 'Ateliers dessin, tracés et motricité fine',
    homeTipAr: 'خصّص وقتاً للتلوين داخل الإطار، رسم الخطوط المستقيمة والمنحنية، وتشكيل العجين لتقوية عضلات اليد ومسك القلم.',
    homeTipFr: 'Pratiquez le coloriage, le tracé de lignes et la pâte à modeler pour renforcer la motricité fine et la tenue du crayon.',
    frequencyAr: '15 دقيقة • 3 مرات أسبوعياً',
  },
  {
    idx: 6,
    shortLabelAr: 'العيش المشترك',
    shortLabelFr: 'Vivre-ensemble',
    titleAr: 'القيم وقواعد العيش المشترك',
    titleFr: 'Valeurs et règles du vivre-ensemble',
    activityTitleAr: 'ألعاب الأدوار واحترام الدور',
    activityTitleFr: 'Jeux de rôle et partage',
    homeTipAr: 'مارسوا ألعاباً عائلية بسيطة تعتمد على انتظار الدور، استخدام عبارات اللطف (شكراً، من فضلك)، والتعاون في مهمة مشتركة.',
    homeTipFr: 'Jouez à des jeux de société simples pour pratiquer le tour de rôle, la politesse et entraide.',
    frequencyAr: '3 مرات أسبوعياً',
  },
  {
    idx: 7,
    shortLabelAr: 'التخطيط والتنظيم',
    shortLabelFr: 'Organisation',
    titleAr: 'التخطيط والتنظيم والوظائف التنفيذية',
    titleFr: 'Planification et fonctions exécutives',
    activityTitleAr: 'تحدي الخطوتين والتركيز',
    activityTitleFr: 'Défi des étapes et concentration',
    homeTipAr: 'أعطِ الطفل تعليمات بسيطة من خطوتين متتاليتين (مثلاً: ضع الكأس ثم اغسل يديك) وألعاب الذاكرة والتركيز القصيرة.',
    homeTipFr: 'Donnez des consignes simples en 2 étapes et proposez de courts jeux de mémoire ou de puzzle.',
    frequencyAr: '10 دقائق • 3 مرات أسبوعياً',
  },
  {
    idx: 8,
    shortLabelAr: 'الملاحظة والقدرات',
    shortLabelFr: 'Observation',
    titleAr: 'الملاحظة التربوية وقدرات الطفل',
    titleFr: "Observation pédagogique et facultés",
    activityTitleAr: 'لعبة الملاحظة والاختلافات',
    activityTitleFr: "Jeu d'observation et des différences",
    homeTipAr: 'شجّع الطفل على ملاحظة التفاصيل في الصور (البحث عن الاختلافات أو الأشياء المتشابهة) لتنمية الانتباه والفضول.',
    homeTipFr: "Encouragez l'enfant à observer les détails d'une image (jeu des différences) pour stimuler son attention.",
    frequencyAr: '10 دقائق • 3 مرات أسبوعياً',
  },
];

function classifyDomainIndex(dom) {
  const idMatch = String(dom.id || '').match(/^dom_(?:ar|fr)_([1-8])$/);
  if (idMatch) return Number(idMatch[1]);
  const hay = `${dom.titleAr || ''} ${dom.titleFr || ''}`.toLowerCase();
  if (/استقلالي|autonomie|comportement scolaire/.test(hay)) return 1;
  if (/استكشاف الذات|découverte de soi|environnement/.test(hay)) return 2;
  if (/منطق|رياضي|mathématique|logique/.test(hay)) return 3;
  if (/تعبير|تواصل|linguistique|communication/.test(hay)) return 4;
  if (/حسي|فني|جمالي|sensorimoteur|artistique|esthétique/.test(hay)) return 5;
  if (/قيم|عيش مشترك|valeurs|vivre-ensemble/.test(hay)) return 6;
  if (/تخطيط|تنظيم|تنفيذ|planification|organisation|exécutive/.test(hay)) return 7;
  if (/ملاحظة|قدرات|observation pédagogique|facultés/.test(hay)) return 8;
  return null;
}

/**
 * بناء الرؤى التربوية للطفل انطلاقاً من نتائجه الفعلية فقط (دون أي تخمين):
 * 1. رادار المجالات التربوية الثمانية (Profil de l'enfant)
 * 2. خطة دعم فردية منزلية لمدة أسبوعين للمهارات التي تحتاج مواكبة
 * 3. مؤشر جاهزية الانتقال إلى التعليم الابتدائي (خاص بمستوى Grande Section - GS فقط)
 */
function computePedagogicalInsights(sections, generalSummary, levelCode) {
  if (!generalSummary || !generalSummary.hasAnyEvaluation) return null;

  const bucket = new Map();
  for (const m of EIGHT_DOMAINS_META) {
    bucket.set(m.idx, {
      evaluated: 0,
      acquired: 0,
      weighted: 0,
      weakSkills: [],
    });
  }

  for (const sec of sections || []) {
    if (!sec.evaluated) continue;
    for (const dom of sec.domains || []) {
      const idx = classifyDomainIndex(dom);
      if (!idx) continue;
      const entry = bucket.get(idx);
      const allSkills = (dom.subdomains || []).flatMap((sd) => sd.skills || []);
      for (const sk of allSkills) {
        if (sk.status === 'not_evaluated') continue;
        entry.evaluated++;
        if (sk.status === 'acquired') {
          entry.acquired++;
          entry.weighted += 1;
        } else if (sk.status === 'in_progress') {
          entry.weighted += 0.5;
          if (entry.weakSkills.length < 4) {
            entry.weakSkills.push(sk.titleAr || sk.titleFr);
          }
        } else if (sk.status === 'not_acquired') {
          if (entry.weakSkills.length < 4) {
            entry.weakSkills.push(sk.titleAr || sk.titleFr);
          }
        }
      }
    }
  }

  // 1. رادار المجالات الثمانية
  const radarAxes = EIGHT_DOMAINS_META.map((m) => {
    const b = bucket.get(m.idx);
    const pct = b.evaluated > 0 ? Math.round((b.weighted / b.evaluated) * 100) : null;
    return {
      domainIndex: m.idx,
      shortLabelAr: m.shortLabelAr,
      shortLabelFr: m.shortLabelFr,
      titleAr: m.titleAr,
      titleFr: m.titleFr,
      evaluatedCount: b.evaluated,
      acquiredCount: b.acquired,
      percent: pct,
    };
  });

  // 2. خطة الدعم الفردية التلقائية (تُبنى فقط من المجالات التي فيها مهارات غير مكتسبة أو في طور الاكتساب)
  const supportPlan = EIGHT_DOMAINS_META.map((m) => {
    const b = bucket.get(m.idx);
    const pct = b.evaluated > 0 ? Math.round((b.weighted / b.evaluated) * 100) : 100;
    return { meta: m, b, pct };
  })
    .filter((item) => item.b.evaluated > 0 && item.b.weakSkills.length > 0 && item.pct < 85)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 4)
    .map(({ meta, b }) => ({
      id: `plan_dom_${meta.idx}`,
      domainIndex: meta.idx,
      domainTitleAr: meta.titleAr,
      domainTitleFr: meta.titleFr,
      activityTitleAr: meta.activityTitleAr,
      activityTitleFr: meta.activityTitleFr,
      homeTipAr: meta.homeTipAr,
      homeTipFr: meta.homeTipFr,
      frequencyAr: meta.frequencyAr,
      relatedSkills: b.weakSkills,
    }));

  // 3. مؤشر جاهزية الانتقال إلى الابتدائي (خاص بقسم Grande Section - GS فقط)
  let gsReadiness = null;
  if (String(levelCode || '').toUpperCase() === 'GS') {
    const combineDomains = (indices) => {
      let ev = 0;
      let w = 0;
      for (const i of indices) {
        const b = bucket.get(i);
        if (b) {
          ev += b.evaluated;
          w += b.weighted;
        }
      }
      return {
        evaluatedCount: ev,
        percent: ev > 0 ? Math.round((w / ev) * 100) : null,
      };
    };

    const pillars = [
      {
        key: 'autonomy',
        labelAr: 'الاستقلالية والتركيز',
        labelFr: 'Autonomie & Concentration',
        ...combineDomains([1, 7]),
      },
      {
        key: 'literacy',
        labelAr: 'الاستعداد للقراءة والكتابة',
        labelFr: "Préparation lecture & écriture",
        ...combineDomains([4, 5]),
      },
      {
        key: 'logic',
        labelAr: 'التفكير المنطقي والعدّ',
        labelFr: 'Logique & Calcul',
        ...combineDomains([3]),
      },
      {
        key: 'social',
        labelAr: 'التواصل والاندماج الاجتماعي',
        labelFr: 'Communication & Vie sociale',
        ...combineDomains([6, 2]),
      },
    ];

    const validPillars = pillars.filter((p) => p.percent !== null);
    if (validPillars.length > 0) {
      const overallPercent = Math.round(
        validPillars.reduce((sum, p) => sum + p.percent, 0) / validPillars.length
      );
      let levelLabelAr = 'جاهزية جيدة مع مواصلة التمرّن';
      let levelLabelFr = 'Bonne préparation — à consolider';
      let summaryAr =
        'يُظهر الطفل تقدّماً مشجّعاً نحو التعليم الابتدائي؛ يُنصح بمواصلة التمرّن المنزلي الهادئ على المحاور التي ما زالت في طور الاكتساب.';
      let summaryFr =
        "L'enfant progresse bien vers le primaire ; une consolidation régulière et ludique à la maison est recommandée.";

      if (overallPercent >= 80) {
        levelLabelAr = 'جاهز بثقة للانتقال إلى التعليم الابتدائي';
        levelLabelFr = 'Prêt avec confiance pour le primaire';
        summaryAr =
          'مكتسبات متينة ومتوازنة تؤهّل الطفل للالتحاق بالسنة الأولى ابتدائي بثقة واستقلالية عالية.';
        summaryFr =
          "Des acquis solides et équilibrés qui préparent l'enfant à entrer en 1re année primaire avec confiance.";
      } else if (overallPercent < 55) {
        levelLabelAr = 'يحتاج إلى مواكبة ودعم مركّز قبل الانتقال';
        levelLabelFr = 'Accompagnement renforcé recommandé';
        summaryAr =
          'يحتاج الطفل إلى مرافقة تربوية منتظمة بين المؤسسة والأسرة لتعزيز المهارات الأساسية قبل الالتحاق بالابتدائي.';
        summaryFr =
          'Un accompagnement régulier entre la famille et les éducatrices aidera à renforcer les bases avant le primaire.';
      }

      gsReadiness = {
        overallPercent,
        levelLabelAr,
        levelLabelFr,
        summaryAr,
        summaryFr,
        pillars,
      };
    }
  }

  return {
    radarAxes,
    supportPlan,
    gsReadiness,
  };
}

async function buildChildReportData(
  db,
  selectedChild,
  schoolYearRow,
  selectedPeriod,
  { includePrivateNotes = false, onlyValidated = false, onlySentToParent = false } = {}
) {
  const allStandardEvaluatedSkills = [];
  const allDomainSummaries = [];
  let quranEvaluatedCount = 0;
  let quranMemorizedCount = 0;
  let quranInProgressCount = 0;
  let quranNotMemorizedCount = 0;
  const educatorObservations = [];
  const contributors = [];
  const familyRecommendationsSet = new Set();

  const statusFilterSql = onlySentToParent
    ? "AND a.validation_status IN ('sent_to_parent', 'viewed_by_parent')"
    : onlyValidated
      ? "AND a.validation_status IN ('validated', 'sent_to_parent', 'viewed_by_parent')"
      : '';

  const sections = [];
  for (const specialty of VALID_SPECIALTIES) {
    const assessment = selectedPeriod
      ? await db.get(
            `SELECT a.*,
                    COALESCE(NULLIF(u.full_name, ''), NULLIF(a.teacher_name_snapshot, ''), 'المربية / الأستاذ') AS teacher_name
             FROM assessments a
             LEFT JOIN users u ON u.id = a.teacher_id
             WHERE a.child_id = ? AND a.school_year_id = ? AND a.period_id = ? AND a.specialty = ?
             ${statusFilterSql}`
          , selectedChild.id, schoolYearRow.id, selectedPeriod.id, specialty)
      : null;

    const evaluatedRows = assessment
      ? await db.all(
            `SELECT ar.skill_id, ar.status,
                    ar.skill_title_snapshot, ar.skill_desc_snapshot,
                    ar.subdomain_title_snapshot, ar.domain_title_snapshot,
                    s.domain_id, s.subdomain_id, s.title_ar, s.title_fr,
                    s.description_ar, s.support_tip_ar, s.sort_order AS skill_sort,
                    d.title_ar AS dom_ar, d.title_fr AS dom_fr, d.description_ar AS dom_desc,
                    d.scale_type, d.sort_order AS dom_sort,
                    sd.title_ar AS sub_ar, sd.title_fr AS sub_fr, sd.description_ar AS sub_desc,
                    sd.sort_order AS sub_sort
             FROM assessment_results ar
             JOIN skills s ON s.id = ar.skill_id
             JOIN assessment_domains d ON d.id = s.domain_id
             LEFT JOIN assessment_subdomains sd ON sd.id = s.subdomain_id
             WHERE ar.assessment_id = ?
             ORDER BY d.sort_order ASC, COALESCE(sd.sort_order, 999) ASC, s.sort_order ASC`
          , assessment.id)
      : [];

    const domainMap = new Map();
    for (const r of evaluatedRows) {
      if (!domainMap.has(r.domain_id)) {
        domainMap.set(r.domain_id, {
          id: r.domain_id,
          titleAr: r.dom_ar || r.domain_title_snapshot,
          titleFr: r.dom_fr || '',
          descriptionAr: r.dom_desc || '',
          scaleType: r.scale_type || 'skill_3',
          subdomainMap: new Map(),
          flatSkills: [],
        });
      }
      const domEntry = domainMap.get(r.domain_id);
      const subKey = r.subdomain_id || `sub_general_${r.domain_id}`;
      if (!domEntry.subdomainMap.has(subKey)) {
        domEntry.subdomainMap.set(subKey, {
          id: subKey,
          titleAr: r.sub_ar || r.subdomain_title_snapshot || 'المهارات المقوَّمة',
          titleFr: r.sub_fr || '',
          descriptionAr: r.sub_desc || '',
          skills: [],
        });
      }

      const skillItem = {
        id: r.skill_id,
        titleAr: r.title_ar || r.skill_title_snapshot,
        titleFr: r.title_fr || '',
        descriptionAr: r.description_ar || r.skill_desc_snapshot || '',
        supportTipAr: r.support_tip_ar || '',
        status: r.status,
      };

      domEntry.subdomainMap.get(subKey).skills.push(skillItem);
      domEntry.flatSkills.push(skillItem);

      if (r.scale_type === 'quran_3') {
        quranEvaluatedCount++;
        if (r.status === 'acquired') quranMemorizedCount++;
        else if (r.status === 'in_progress') quranInProgressCount++;
        else quranNotMemorizedCount++;
      } else {
        allStandardEvaluatedSkills.push({
          ...skillItem,
          domainTitleAr: domEntry.titleAr,
        });
      }
    }

    const domains = Array.from(domainMap.values()).map((domEntry) => {
      const summary = computeDomainProgressStats(domEntry.flatSkills, domEntry.scaleType);
      if (domEntry.scaleType !== 'quran_3' && summary.evaluatedCount > 0) {
        allDomainSummaries.push({
          id: domEntry.id,
          titleAr: domEntry.titleAr,
          ...summary,
        });
      }
      return {
        id: domEntry.id,
        titleAr: domEntry.titleAr,
        titleFr: domEntry.titleFr,
        descriptionAr: domEntry.descriptionAr,
        scaleType: domEntry.scaleType,
        subdomains: Array.from(domEntry.subdomainMap.values()),
        summary,
      };
    });

    const canShowNotes = Boolean(assessment && (includePrivateNotes || assessment.share_with_parent));
    const sharedNotes = canShowNotes
      ? {
          generalNotes: assessment.general_notes,
          difficulties: assessment.difficulties,
          supportNeeded: assessment.support_needed,
          recommendations: assessment.recommendations,
        }
      : null;

    if (assessment) {
      contributors.push({
        teacherId: assessment.teacher_id,
        teacherName: assessment.teacher_name,
        specialty,
        evaluatedDomains: domains.map((d) => d.titleAr),
        evaluatedCount: evaluatedRows.length,
        updatedAt: assessment.updated_at,
        generalNotes: sharedNotes?.generalNotes || '',
        difficulties: sharedNotes?.difficulties || '',
        supportNeeded: sharedNotes?.supportNeeded || '',
        recommendations: sharedNotes?.recommendations || '',
        teacherSignatureDataUrl: assessment.teacher_signature_data_url || null,
        teacherSignedAt: assessment.teacher_signed_at || null,
      });
    }

    if (
      sharedNotes &&
      (sharedNotes.generalNotes ||
        sharedNotes.difficulties ||
        sharedNotes.supportNeeded ||
        sharedNotes.recommendations)
    ) {
      educatorObservations.push({
        specialty,
        teacherName: assessment.teacher_name,
        ...sharedNotes,
      });
      if (sharedNotes.recommendations) {
        familyRecommendationsSet.add(sharedNotes.recommendations);
      }
    }

    sections.push({
      specialty,
      evaluated: Boolean(assessment),
      assessmentId: assessment?.id || null,
      teacherName: assessment?.teacher_name || null,
      updatedAt: assessment?.updated_at || null,
      validationStatus: assessment?.validation_status || null,
      validatedAt: assessment?.validated_at || null,
      submittedAt: assessment?.submitted_at || null,
      reviewedAt: assessment?.reviewed_at || null,
      sentToParentAt: assessment?.sent_to_parent_at || null,
      viewedByParentAt: assessment?.viewed_by_parent_at || null,
      version: assessment?.version ?? null,
      teacherSignatureDataUrl: assessment?.teacher_signature_data_url || null,
      teacherSignedAt: assessment?.teacher_signed_at || null,
      domains,
      notes: sharedNotes,
    });
  }

  const overallStats = computeDomainProgressStats(allStandardEvaluatedSkills, 'skill_3');

  const progressingDomains = allDomainSummaries
    .filter((d) => d.acquiredCount > 0 && d.progressPercent >= 60)
    .sort((a, b) => b.progressPercent - a.progressPercent)
    .map((d) => ({
      id: d.id,
      titleAr: d.titleAr,
      progressPercent: d.progressPercent,
      acquiredCount: d.acquiredCount,
      evaluatedCount: d.evaluatedCount,
    }));

  const domainsNeedingSupport = allDomainSummaries
    .filter((d) => d.notAcquiredCount > 0 || d.progressPercent < 60)
    .map((d) => ({
      id: d.id,
      titleAr: d.titleAr,
      notAcquiredCount: d.notAcquiredCount,
      inProgressCount: d.inProgressCount,
    }));

  const skillsInTraining = allStandardEvaluatedSkills
    .filter((s) => s.status === 'in_progress')
    .map((s) => ({
      id: s.id,
      titleAr: s.titleAr,
      domainTitleAr: s.domainTitleAr,
      supportTipAr: s.supportTipAr,
    }));

  const skillsNeedingSupport = allStandardEvaluatedSkills
    .filter((s) => s.status === 'not_acquired')
    .map((s) => ({
      id: s.id,
      titleAr: s.titleAr,
      domainTitleAr: s.domainTitleAr,
      supportTipAr: s.supportTipAr,
    }));

  for (const sk of [...skillsNeedingSupport, ...skillsInTraining]) {
    if (sk.supportTipAr && familyRecommendationsSet.size < 6) {
      familyRecommendationsSet.add(sk.supportTipAr);
    }
  }

  const hasAnyEvaluation =
    overallStats.evaluatedCount > 0 ||
    quranEvaluatedCount > 0 ||
    educatorObservations.length > 0;

  const generalSummary = {
    hasAnyEvaluation,
    totalEvaluatedSkills: overallStats.evaluatedCount,
    acquiredCount: overallStats.acquiredCount,
    inProgressCount: overallStats.inProgressCount,
    notAcquiredCount: overallStats.notAcquiredCount,
    overallProgressPercent: overallStats.progressPercent,
    calculationExplanation: overallStats.calculationExplanation,
    progressingDomains,
    domainsNeedingSupport,
    skillsInTraining,
    skillsNeedingSupport,
    quranSummary: {
      evaluatedCount: quranEvaluatedCount,
      memorizedCount: quranMemorizedCount,
      inProgressCount: quranInProgressCount,
      notMemorizedCount: quranNotMemorizedCount,
    },
    educatorObservations,
    familyRecommendations: Array.from(familyRecommendationsSet),
  };

  const completion = selectedPeriod
    ? await computeCompletionStatus(db, selectedChild.id, selectedChild.class_id, schoolYearRow.id, selectedPeriod.id)
    : undefined;

  const certificates = computeChildCertificates(
    sections,
    generalSummary,
    selectedChild.full_name,
    {
      periodId: selectedPeriod?.id || null,
      periodNameAr: selectedPeriod?.nameAr || selectedPeriod?.name_ar || '',
      periodNameFr: selectedPeriod?.nameFr || selectedPeriod?.name_fr || '',
      schoolYearId: schoolYearRow?.id || null,
      schoolYearLabel: schoolYearRow?.label || '',
    }
  );

  const pedagogicalInsights = computePedagogicalInsights(
    sections,
    generalSummary,
    selectedChild.level_code
  );
  const absenceSummary = await buildChildAbsenceSummary(db, selectedChild.id);

  return {
    institution: await getInstitutionSettings(db),
    generalSummary,
    contributors,
    certificates,
    pedagogicalInsights,
    absenceSummary,
    completion: completion
      ? {
          status: completion.status,
          labelFr: completion.labelFr,
          labelAr: completion.labelAr,
          completedCount: completion.completedCount,
          totalAssignedCount: completion.totalAssignedCount,
        }
      : undefined,
    sections,
  };
}

function computeIsoWeekKeyServer(isoDate) {
  const parts = String(isoDate || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return '';
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function summarizeAbsenceRows(rows) {
  const byDate = new Map();
  const byWeek = new Map();
  const records = [];

  for (const r of rows) {
    const absenceDate = String(r.absence_date || '').slice(0, 10);
    const sessionPeriod = String(r.session_period || 'full_day');
    const weekKey = r.week_key || computeIsoWeekKeyServer(absenceDate);
    records.push({
      id: r.id,
      childId: r.child_id,
      childName: r.child_name || undefined,
      arabicName: r.arabic_name || null,
      classId: r.class_id || undefined,
      classCode: r.class_code || undefined,
      levelCode: r.level_code || undefined,
      absenceDate,
      sessionPeriod,
      weekKey,
      reason: r.reason || '',
      source: r.source || 'educator',
      recordedByName: r.recorded_by_name || null,
      createdAt: r.created_at || null,
    });
    if (!byDate.has(absenceDate)) byDate.set(absenceDate, new Set());
    byDate.get(absenceDate).add(sessionPeriod);
  }

  let totalDays = 0;
  for (const [date, periods] of byDate.entries()) {
    const dayWeight =
      periods.has('full_day') || (periods.has('morning') && periods.has('afternoon')) ? 1 : 0.5;
    totalDays += dayWeight;
    const wk = computeIsoWeekKeyServer(date);
    if (!byWeek.has(wk)) {
      byWeek.set(wk, { weekKey: wk, days: 0, sessions: 0, dates: [] });
    }
    const entry = byWeek.get(wk);
    entry.days = Math.round((entry.days + dayWeight) * 10) / 10;
    entry.sessions += periods.size;
    entry.dates.push({
      date,
      periods: Array.from(periods),
      dayWeight,
    });
  }

  const weeklyBreakdown = Array.from(byWeek.values())
    .sort((a, b) => b.weekKey.localeCompare(a.weekKey))
    .map((w) => ({
      ...w,
      dates: w.dates.sort((a, b) => b.date.localeCompare(a.date)),
    }));

  return {
    totalDays: Math.round(totalDays * 10) / 10,
    totalSessions: records.length,
    totalDates: byDate.size,
    weeksCount: weeklyBreakdown.length,
    weeklyBreakdown,
    records,
  };
}

async function buildChildAbsenceSummary(db, childId) {
  if (!childId) {
    return {
      totalDays: 0,
      totalSessions: 0,
      totalDates: 0,
      weeksCount: 0,
      weeklyBreakdown: [],
      records: [],
    };
  }
  const rows = await db.all(
    `SELECT ca.id, ca.child_id, ca.absence_date, ca.session_period, ca.week_key, ca.reason, ca.source, ca.created_at,
            u.full_name AS recorded_by_name
     FROM child_absences ca
     LEFT JOIN users u ON u.id = ca.recorded_by
     WHERE ca.child_id = ?
     ORDER BY ca.absence_date DESC, ca.session_period ASC`,
    childId
  );
  return summarizeAbsenceRows(rows);
}

function isTeacherAuthorizedForSpecialty(teacherRow, specialty, levelCode) {
  let specs = [];
  try {
    specs = parseJsonArray(teacherRow?.specialties_json, []);
  } catch {
    specs = [];
  }
  if (!Array.isArray(specs) || specs.length === 0) return false;
  if (specs.includes(specialty)) return true;
  if (levelCode === 'PS' && specialty === 'Coran' && specs.includes('Arabe')) {
    return true;
  }
  return false;
}

/**
 * تطبيق قاعدة إسناد القرآن الكريم في Petite Section (PS):
 * - في PS: مربية اللغة العربية هي نفسها المكلفة بتقويم القرآن الكريم تلقائياً.
 * - في MS و GS: يمكن إسناد القرآن الكريم لأستاذ أو مربية متخصصة مستقلة.
 */
async function assignTeacherWithPsRule(db, { classId, specialty, teacherId }) {
  if (!VALID_SPECIALTIES.includes(specialty)) {
    throw new HttpError(400, 'التخصص غير صالح.');
  }

  const cls = await db.get(
      `SELECT c.id, c.code, l.code AS level_code
       FROM classes c
       JOIN levels l ON l.id = c.level_id
       WHERE c.id = ?`
    , classId);

  if (!cls) throw new HttpError(404, 'القسم المطلوب غير موجود.');

  if (teacherId) {
    const teacher = await db.get("SELECT id, role, is_active, specialties_json FROM users WHERE id = ? AND role = 'teacher'", teacherId);
    if (!teacher || !teacher.is_active) {
      throw new HttpError(400, 'حساب المربية أو الأستاذ غير موجود أو غير مفعل.');
    }
    if (!isTeacherAuthorizedForSpecialty(teacher, specialty, cls.level_code)) {
      throw new HttpError(
        400,
        'لا يمكن إسناد هذا التخصص لحساب أستاذ غير مسجل بهذا التخصص.'
      );
    }
  }

  const isPS = cls.level_code === 'PS';

  if (isPS && specialty === 'Coran') {
    const arabeRow = await db.get(
        "SELECT teacher_id FROM teacher_assignments WHERE class_id = ? AND specialty = 'Arabe'"
      , classId);

    if (!teacherId) {
      if (arabeRow) {
        throw new HttpError(
          400,
          'في Petite Section (PS)، يرتبط تقويم القرآن الكريم تلقائياً بمربية اللغة العربية المسندة للقسم.'
        );
      }
      await db.run(
        "DELETE FROM teacher_assignments WHERE class_id = ? AND specialty = 'Coran'"
      , classId);
      return;
    }

    if (!arabeRow || arabeRow.teacher_id !== teacherId) {
      throw new HttpError(
        400,
        'قاعدة Petite Section (PS): المربية المكلفة باللغة العربية هي نفسها المكلفة بتقويم القرآن الكريم في هذا المستوى.'
      );
    }
  }

  if (!teacherId) {
    await db.run(
      'DELETE FROM teacher_assignments WHERE class_id = ? AND specialty = ?'
    , classId, specialty);

    if (isPS && specialty === 'Arabe') {
      await db.run(
        "DELETE FROM teacher_assignments WHERE class_id = ? AND specialty = 'Coran'"
      , classId);
    }
    return;
  }

  const upsertSql = `
    INSERT INTO teacher_assignments (id, teacher_id, class_id, specialty)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(class_id, specialty) DO UPDATE SET teacher_id = excluded.teacher_id
  `;

  await db.run(upsertSql, uid('asgn'), teacherId, classId, specialty);

  if (isPS && specialty === 'Arabe') {
    await db.run(upsertSql, uid('asgn'), teacherId, classId, 'Coran');
  }
}

export function createSanabelRequestHandler(dbOrRaw, options = {}) {
  const db = ensureDbClient(dbOrRaw);
  const distDir = options.distDir || path.resolve(process.cwd(), 'dist');
  const allowedOrigins = Array.isArray(options.corsAllowedOrigins)
    ? options.corsAllowedOrigins
    : String(process.env.CORS_ALLOWED_ORIGINS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  const loginRateLimiter = createLoginRateLimiter(options.loginRateLimit || {});

  async function getAuthUser(req) {
    const authHeader = req.headers.authorization || '';
    let token = '';
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      token = authHeader.slice(7).trim();
    } else {
      const cookies = parseCookies(req.headers.cookie);
      token = cookies.sanabel_sid || '';
    }
    if (!token) return null;

    const tokenHash = hashSessionToken(token);
    const row = await db.get(
        `SELECT u.*, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      , tokenHash);

    if (!row) return null;
    if (!row.is_active || new Date(row.expires_at).getTime() < Date.now()) {
      await db.run('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
      return null;
    }
    return { row, tokenHash };
  }

  async function requireAuth(req) {
    const found = await getAuthUser(req);
    if (!found) throw new HttpError(401, 'انتهت الجلسة أو لم يتم تسجيل الدخول.');
    return found;
  }

  async function requireRole(req, ...roles) {
    const found = await requireAuth(req);
    if (!roles.includes(found.row.role)) {
      throw new HttpError(403, 'غير مصرح لك بالوصول إلى هذه الوظيفة.');
    }
    return found;
  }

  async function getActiveSchoolYear() {
    const yr =
      await db.get('SELECT * FROM school_years WHERE is_active = TRUE LIMIT 1') ||
      await db.get('SELECT * FROM school_years ORDER BY label DESC LIMIT 1');
    if (!yr) throw new HttpError(500, 'لم يتم تحديد سنة دراسية نشطة.');
    return yr;
  }

  return async function sanabelRequestHandler(req, res) {
    const isHttps = isHttpsRequest(req);
    const baseHeaders = {
      ...buildSecurityHeaders({ isHttps }),
      ...buildCorsHeaders(req, allowedOrigins),
    };
    const sendSecureJson = (status, payload, extraHeaders = {}) =>
      sendJson(res, status, payload, { ...baseHeaders, ...extraHeaders });

    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;
      const method = (req.method || 'GET').toUpperCase();

      if (method === 'OPTIONS') {
        res.writeHead(204, baseHeaders);
        res.end();
        return;
      }

      if (!pathname.startsWith('/api/')) {
        if (isBlockedPublicPath(pathname)) {
          sendSecureJson(403, { error: 'الوصول إلى هذا المسار محظور.' });
          return;
        }
        if (fs.existsSync(distDir)) {
          const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
          const candidate = path.resolve(distDir, safeRel);
          if (
            candidate.startsWith(distDir) &&
            fs.existsSync(candidate) &&
            fs.statSync(candidate).isFile()
          ) {
            const ext = path.extname(candidate).toLowerCase();
            const mime =
              {
                '.html': 'text/html; charset=utf-8',
                '.js': 'application/javascript; charset=utf-8',
                '.css': 'text/css; charset=utf-8',
                '.svg': 'image/svg+xml',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.webp': 'image/webp',
                '.ico': 'image/x-icon',
                '.woff': 'font/woff',
                '.woff2': 'font/woff2',
                '.json': 'application/json; charset=utf-8',
              }[ext] || 'application/octet-stream';
            res.writeHead(200, { ...baseHeaders, 'Content-Type': mime });
            fs.createReadStream(candidate).pipe(res);
            return;
          }
          const indexHtml = path.resolve(distDir, 'index.html');
          if (fs.existsSync(indexHtml)) {
            res.writeHead(200, { ...baseHeaders, 'Content-Type': 'text/html; charset=utf-8' });
            fs.createReadStream(indexHtml).pipe(res);
            return;
          }
        }
        sendSecureJson(404, { error: 'المسار غير موجود.' });
        return;
      }

      // تطبيق ترويسات الأمان وCORS على جميع استجابات JSON
      const origWriteHead = res.writeHead.bind(res);
      res.writeHead = (statusCode, headersArg) => {
        if (headersArg && typeof headersArg === 'object' && !Array.isArray(headersArg)) {
          return origWriteHead(statusCode, { ...baseHeaders, ...headersArg });
        }
        return origWriteHead(statusCode, headersArg);
      };

      // =========================================================================
      // 1. المصادقة والجلسات (/api/auth/*)
      // =========================================================================
      if (pathname === '/api/health' && method === 'GET') {
        let dbAlive = undefined;
        if (url.searchParams.get('ping') === 'db') {
          try {
            await db.get('SELECT 1 AS alive');
            dbAlive = true;
          } catch {
            dbAlive = false;
          }
        }
        sendJson(res, 200, {
          ok: true,
          institution: 'Institution Al-Sanabel',
          driver: db.driver,
          ...(dbAlive !== undefined ? { dbAlive } : {}),
        });
        return;
      }

      if (pathname === '/api/institution/logo' && method === 'GET') {
        const inst = await getInstitutionSettings(db);
        if (!inst.logoDataUrl) {
          res.writeHead(204, { 'Cache-Control': 'no-cache' });
          res.end();
          return;
        }
        const match = String(inst.logoDataUrl).match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
        if (!match) {
          res.writeHead(204, { 'Cache-Control': 'no-cache' });
          res.end();
          return;
        }
        const contentType = match[1];
        const buf = Buffer.from(match[2], 'base64');
        const etag = `"${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16)}"`;
        if (req.headers['if-none-match'] === etag) {
          res.writeHead(304, {
            ETag: etag,
            'Cache-Control': 'public, max-age=300',
          });
          res.end();
          return;
        }
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': String(buf.length),
          ETag: etag,
          'Cache-Control': 'public, max-age=300',
        });
        res.end(buf);
        return;
      }

      if (pathname === '/api/institution' && method === 'GET') {
        const inst = await getInstitutionSettings(db);
        const includeData = url.searchParams.get('includeDataUrl') === '1';
        sendJson(res, 200, {
          institution: includeData ? inst : { ...inst, logoDataUrl: null },
        });
        return;
      }

      // تنفيذ جميع الطلبات المصادق عليها داخل سياق مستخدم RLS آمن (SET LOCAL ROLE + app.user_id/role)
      const isPublicAuthRoute =
        (pathname === '/api/auth/login' && method === 'POST') ||
        (pathname === '/api/auth/logout' && method === 'POST');
      const preAuth = isPublicAuthRoute ? null : await getAuthUser(req);

      const handleAuthenticatedOrAuthRoute = async () => {
      if (pathname === '/api/admin/institution' && method === 'PUT') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const cur = await getInstitutionSettings(db);
        const nameAr = String(b.nameAr ?? cur.nameAr).trim();
        const nameFr = String(b.nameFr ?? cur.nameFr).trim();
        const nameEn = String(b.nameEn ?? cur.nameEn).trim();
        const address = String(b.address ?? cur.address).trim();
        let logoDataUrl = cur.logoDataUrl;
        if (b.logoDataUrl !== undefined) {
          if (b.logoDataUrl === null || b.logoDataUrl === '') {
            logoDataUrl = null;
          } else {
            const raw = String(b.logoDataUrl);
            if (!raw.startsWith('data:image/')) {
              throw new HttpError(400, 'صيغة الشعار غير مدعومة (يرجى رفع صورة PNG / JPG / SVG / WebP).');
            }
            if (raw.length > 1_500_000) {
              throw new HttpError(400, 'حجم صورة الشعار كبير جداً (الحد الأقصى 1 ميغابايت).');
            }
            logoDataUrl = raw;
          }
        }
        if (!nameAr || !nameFr) {
          throw new HttpError(400, 'يرجى إدخال اسم المؤسسة بالعربية والفرنسية.');
        }
        await db.run(
          `UPDATE institution_settings
           SET name_ar = ?, name_fr = ?, name_en = ?, address = ?, logo_data_url = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = 1`
        , nameAr, nameFr, nameEn, address, logoDataUrl);
        sendJson(res, 200, { ok: true, institution: await getInstitutionSettings(db) });
        return;
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const identifier = normalizeLoginIdentifier(body.identifier || body.email || '');
        const password = String(body.password || '');
        const clientIp = getClientIp(req);

        if (!identifier || !password) {
          throw new HttpError(400, 'يرجى إدخال البريد الإلكتروني / اسم المستخدم وكلمة المرور.');
        }

        const rateCheck = loginRateLimiter.check(clientIp, identifier);
        if (!rateCheck.allowed) {
          sendJson(
            res,
            429,
            {
              error: `تم تجاوز عدد محاولات تسجيل الدخول المسموح بها. يرجى المحاولة مجدداً بعد ${rateCheck.retryAfterSec} ثانية.`,
              retryAfterSec: rateCheck.retryAfterSec,
            },
            { 'Retry-After': String(rateCheck.retryAfterSec) }
          );
          return;
        }

        const userRow = await db.get(
            'SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1'
          , identifier, identifier);

        if (!userRow || !verifyPassword(password, userRow.password_hash)) {
          loginRateLimiter.recordFailure(clientIp, identifier);
          if (userRow) {
            await logActivity(db, {
              userId: userRow.id,
              role: userRow.role,
              eventType: 'login_failed',
              metadata: { reason: 'wrong_password' },
            });
          }
          throw new HttpError(401, 'بيانات الدخول غير صحيحة.');
        }
        if (!userRow.is_active) {
          loginRateLimiter.recordFailure(clientIp, identifier);
          await logActivity(db, {
            userId: userRow.id,
            role: userRow.role,
            eventType: 'login_failed',
            metadata: { reason: 'account_disabled' },
          });
          throw new HttpError(403, 'هذا الحساب معطّل من طرف الإدارة.');
        }

        loginRateLimiter.recordSuccess(clientIp, identifier);

        const rememberMe = Boolean(body.rememberMe);
        const sessionTtlSec = rememberMe ? 30 * 24 * 3600 : 12 * 3600;
        const token = generateSessionToken();
        const tokenHash = hashSessionToken(token);
        const expiresAt = new Date(Date.now() + sessionTtlSec * 1000).toISOString();

        await db.run(
          'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'
        , tokenHash, userRow.id, expiresAt);

        await logActivity(db, {
          userId: userRow.id,
          role: userRow.role,
          eventType: 'login',
          metadata: { rememberMe },
        });

        const cookie = buildSessionCookie(token, {
          isHttps,
          maxAge: rememberMe ? sessionTtlSec : null,
        });

        sendJson(
          res,
          200,
          { token, rememberMe, expiresAt, user: sanitizeUser(userRow) },
          { 'Set-Cookie': cookie }
        );
        return;
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        const found = await requireAuth(req);
        sendJson(res, 200, { user: sanitizeUser(found.row) });
        return;
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const found = await getAuthUser(req);
        if (found) {
          await logActivity(db, {
            userId: found.row.id,
            role: found.row.role,
            eventType: 'logout',
          });
          await db.run('DELETE FROM sessions WHERE token_hash = ?', found.tokenHash);
        }
        sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': buildSessionCookie('', { isHttps, maxAge: 0 }) }
        );
        return;
      }

      if (pathname === '/api/auth/password' && method === 'POST') {
        const found = await requireAuth(req);
        const body = await readJsonBody(req);
        const currentPassword = String(body.currentPassword || '');
        const newPassword = String(body.newPassword || '');
        if (!verifyPassword(currentPassword, found.row.password_hash)) {
          throw new HttpError(400, 'كلمة المرور الحالية غير صحيحة.');
        }
        if (newPassword.length < 6) {
          throw new HttpError(400, 'كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف.');
        }
        await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(newPassword),
          found.row.id);
        sendJson(res, 200, { ok: true });
        return;
      }

      // =========================================================================
      // 2. واجهة الإدارة (/api/admin/*) — محمية حصرياً للمدير
      // =========================================================================
      if (pathname === '/api/admin/backup/export' && method === 'GET') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const exportedAt = new Date().toISOString();
        const tables = {};
        const tableCounts = {};

        for (const tableName of REQUIRED_SANABEL_TABLES) {
          if (tableName === 'sessions') {
            // لا تُصدَّر رموز الجلسات النشطة في ملف النسخة الاحتياطية لحماية الجلسات
            tables[tableName] = [];
            tableCounts[tableName] = 0;
            continue;
          }
          const rows = await db.all(`SELECT * FROM ${tableName}`);
          tables[tableName] = rows;
          tableCounts[tableName] = rows.length;
        }

        const payloadObj = {
          meta: {
            institution: 'Institution Al-Sanabel – École préscolaire privée',
            exportedAt,
            driver: db.driver,
            tableCount: REQUIRED_SANABEL_TABLES.length,
            sessionsRedacted: true,
          },
          tableCounts,
          tables,
        };
        const jsonBody = JSON.stringify(payloadObj, null, 2);
        const sha256 = crypto.createHash('sha256').update(jsonBody, 'utf8').digest('hex');
        const stamp = exportedAt.replace(/[:.]/g, '-');

        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'admin_backup_export',
          metadata: { driver: db.driver, sha256: sha256.slice(0, 16) },
        });

        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="sanabel-backup-${stamp}.json"`,
          'X-Sanabel-Backup-Sha256': sha256,
          'Cache-Control': 'no-store',
        });
        res.end(jsonBody);
        return;
      }

      if (pathname === '/api/admin/bootstrap' && method === 'GET') {
        await requireRole(req, 'admin');
        const { idToCode, allCodes } = await getLevelMaps(db);

        const schoolYears = (await db.all('SELECT * FROM school_years ORDER BY label DESC'))
          .map((y) => ({
            id: y.id,
            label: y.label,
            isActive: Boolean(y.is_active),
          }));

        const periods = (await db.all("SELECT * FROM periods WHERE is_active = TRUE AND code != 'P3' ORDER BY sort_order ASC"))
          .map((p) => ({
            id: p.id,
            schoolYearId: p.school_year_id,
            code: p.code,
            nameFr: p.name_fr,
            nameAr: p.name_ar,
            sortOrder: p.sort_order,
            isActive: Boolean(p.is_active),
          }));

        const levels = (await db.all('SELECT * FROM levels ORDER BY sort_order ASC'))
          .map((l) => ({
            id: l.id,
            code: l.code,
            nameFr: l.name_fr,
            nameAr: l.name_ar,
            sortOrder: l.sort_order,
          }));

        const classes = (await db.all(
            `SELECT c.*, l.code AS level_code, l.name_fr AS level_name_fr, l.name_ar AS level_name_ar,
                    (SELECT COUNT(*) FROM children ch WHERE ch.class_id = c.id) AS child_count
             FROM classes c
             JOIN levels l ON l.id = c.level_id
             ORDER BY l.sort_order ASC, c.sort_order ASC, c.code ASC`
          ))
          .map((c) => ({
            id: c.id,
            code: c.code,
            name: c.name,
            levelId: c.level_id,
            levelCode: c.level_code,
            levelNameFr: c.level_name_fr,
            levelNameAr: c.level_name_ar,
            childCount: c.child_count,
          }));

        const assignments = (await db.all(
            `SELECT ta.*, u.full_name AS teacher_name, c.code AS class_code, l.code AS level_code
             FROM teacher_assignments ta
             JOIN users u ON u.id = ta.teacher_id
             JOIN classes c ON c.id = ta.class_id
             JOIN levels l ON l.id = c.level_id`
          ))
          .map((a) => ({
            id: a.id,
            teacherId: a.teacher_id,
            teacherName: a.teacher_name,
            classId: a.class_id,
            classCode: a.class_code,
            levelCode: a.level_code,
            specialty: a.specialty,
          }));

        // استعلام واحد مجمّع لعلاقات أولياء الأمور والأطفال بدل 216 استعلاماً متسلسلاً (N+1 -> 1)
        const allPcrRows = await db.all(
          `SELECT pcr.child_id, pcr.parent_id,
                  u.full_name AS parent_full_name, u.email AS parent_email,
                  u.username AS parent_username, u.pin_encrypted AS parent_pin_encrypted,
                  ch.full_name AS child_full_name, c.code AS child_class_code
           FROM parent_child_relationships pcr
           JOIN users u ON u.id = pcr.parent_id
           JOIN children ch ON ch.id = pcr.child_id
           JOIN classes c ON c.id = ch.class_id`
        );
        const parentsByChildId = new Map();
        const childrenByParentId = new Map();
        for (const r of allPcrRows) {
          if (!parentsByChildId.has(r.child_id)) parentsByChildId.set(r.child_id, []);
          parentsByChildId.get(r.child_id).push({
            id: r.parent_id,
            fullName: r.parent_full_name,
            email: r.parent_email,
            username: r.parent_username || r.parent_email,
            savedPin: decryptPinFromVault(r.parent_pin_encrypted),
          });
          if (!childrenByParentId.has(r.parent_id)) childrenByParentId.set(r.parent_id, []);
          childrenByParentId.get(r.parent_id).push({
            id: r.child_id,
            fullName: r.child_full_name,
            classCode: r.child_class_code,
          });
        }

        const childRows = await db.all(
          `SELECT ch.*, c.code AS class_code, c.name AS class_name,
                  l.id AS level_id, l.code AS level_code, l.name_fr AS level_name_fr, l.name_ar AS level_name_ar
           FROM children ch
           JOIN classes c ON c.id = ch.class_id
           JOIN levels l ON l.id = c.level_id
           ORDER BY l.sort_order ASC, c.code ASC, ch.full_name ASC`
        );
        const children = childRows.map((ch) => ({
          id: ch.id,
          fullName: ch.full_name,
          classId: ch.class_id,
          classCode: ch.class_code,
          className: ch.class_name,
          levelId: ch.level_id,
          levelCode: ch.level_code,
          levelNameFr: ch.level_name_fr,
          levelNameAr: ch.level_name_ar,
          photoUrl: ch.photo_url || null,
          massarCode: ch.massar_code || '',
          birthDate: ch.birth_date || null,
          gender: ch.gender || '',
          birthPlace: ch.birth_place || '',
          parents: parentsByChildId.get(ch.id) || [],
        }));

        const teacherLoginRows = await db.all(
          "SELECT user_id, MAX(created_at) AS last_login FROM activity_logs WHERE event_type = 'login' GROUP BY user_id"
        );
        const lastLoginByUser = new Map(teacherLoginRows.map((r) => [r.user_id, r.last_login]));

        const teachers = (await db.all("SELECT * FROM users WHERE role = 'teacher' ORDER BY full_name ASC"))
          .map((t) => ({
            ...sanitizeUser(t),
            savedPin: decryptPinFromVault(t.pin_encrypted),
            lastLogin: lastLoginByUser.get(t.id) || null,
            assignments: assignments.filter((a) => a.teacherId === t.id),
          }));

        const parentRows = await db.all(
          "SELECT * FROM users WHERE role = 'parent' ORDER BY full_name ASC"
        );
        const parents = parentRows.map((p) => ({
          ...sanitizeUser(p),
          children: childrenByParentId.get(p.id) || [],
        }));

        const domains = (await db.all(
            'SELECT * FROM assessment_domains WHERE is_archived = FALSE ORDER BY specialty ASC, sort_order ASC'
          ))
          .map((d) => ({
            id: d.id,
            specialty: d.specialty,
            titleAr: d.title_ar,
            titleFr: d.title_fr,
            descriptionAr: d.description_ar || '',
            scaleType: d.scale_type,
            sortOrder: d.sort_order,
            isActive: Boolean(d.is_active),
          }));

        const subdomains = (await db.all(
            'SELECT * FROM assessment_subdomains WHERE is_archived = FALSE ORDER BY domain_id ASC, sort_order ASC'
          ))
          .map((sd) => ({
            id: sd.id,
            domainId: sd.domain_id,
            titleAr: sd.title_ar,
            titleFr: sd.title_fr || '',
            descriptionAr: sd.description_ar || '',
            sortOrder: sd.sort_order,
            isActive: Boolean(sd.is_active),
          }));

        const skills = (await db.all(
            'SELECT * FROM skills WHERE is_archived = FALSE ORDER BY domain_id ASC, subdomain_id ASC, sort_order ASC'
          ))
          .map((s) => ({
            id: s.id,
            domainId: s.domain_id,
            subdomainId: s.subdomain_id || null,
            levelId: s.level_id || null,
            targetLevels: parseSkillTargetLevels(s, idToCode, allCodes),
            titleAr: s.title_ar,
            titleFr: s.title_fr || '',
            descriptionAr: s.description_ar || '',
            supportTipAr: s.support_tip_ar || '',
            sortOrder: s.sort_order,
            isActive: Boolean(s.is_active),
          }));

        const assessmentsSummary = (await db.all(
            `SELECT a.*, ch.full_name AS child_name, c.code AS class_code,
                    l.code AS level_code, l.name_fr AS level_name_fr,
                    COALESCE(NULLIF(u.full_name, ''), NULLIF(a.teacher_name_snapshot, ''), 'المربية / الأستاذ') AS teacher_name,
                    p.name_fr AS period_name_fr, p.name_ar AS period_name_ar,
                    sy.label AS school_year_label,
                    (SELECT COUNT(*) FROM assessment_results ar WHERE ar.assessment_id = a.id) AS result_count,
                    (SELECT COUNT(*) FROM assessment_results ar WHERE ar.assessment_id = a.id AND ar.status = 'acquired') AS acquired_count,
                    (SELECT COUNT(*) FROM assessment_results ar WHERE ar.assessment_id = a.id AND ar.status = 'in_progress') AS in_progress_count,
                    (SELECT COUNT(*) FROM assessment_results ar WHERE ar.assessment_id = a.id AND ar.status = 'not_acquired') AS not_acquired_count,
                    (SELECT COUNT(*) FROM parent_child_relationships pcr WHERE pcr.child_id = a.child_id) AS parent_count
             FROM assessments a
             JOIN children ch ON ch.id = a.child_id
             JOIN classes c ON c.id = a.class_id
             JOIN levels l ON l.id = a.level_id
             LEFT JOIN users u ON u.id = a.teacher_id
             JOIN periods p ON p.id = a.period_id
             JOIN school_years sy ON sy.id = a.school_year_id
             ORDER BY a.updated_at DESC`
          ))
          .map((a) => ({
            id: a.id,
            childId: a.child_id,
            childName: a.child_name,
            classId: a.class_id,
            classCode: a.class_code,
            levelCode: a.level_code,
            levelNameFr: a.level_name_fr,
            teacherId: a.teacher_id,
            teacherName: a.teacher_name,
            schoolYearId: a.school_year_id,
            schoolYearLabel: a.school_year_label,
            periodId: a.period_id,
            periodNameFr: a.period_name_fr,
            periodNameAr: a.period_name_ar,
            specialty: a.specialty,
            generalNotes: a.general_notes,
            difficulties: a.difficulties,
            supportNeeded: a.support_needed,
            recommendations: a.recommendations,
            shareWithParent: Boolean(a.share_with_parent),
            validationStatus: a.validation_status || 'draft',
            validatedBy: a.validated_by || null,
            validatedAt: a.validated_at || null,
            submittedAt: a.submitted_at || null,
            reviewedBy: a.reviewed_by || null,
            reviewedAt: a.reviewed_at || null,
            sentToParentBy: a.sent_to_parent_by || null,
            sentToParentAt: a.sent_to_parent_at || null,
            viewedByParentAt: a.viewed_by_parent_at || null,
            version: a.version ?? 1,
            resultCount: Number(a.result_count || 0),
            isComplete: Number(a.result_count || 0) > 0,
            hasLinkedParent: Number(a.parent_count || 0) > 0,
            acquiredCount: Number(a.acquired_count || 0),
            inProgressCount: Number(a.in_progress_count || 0),
            notAcquiredCount: Number(a.not_acquired_count || 0),
            updatedAt: a.updated_at,
          }));

        // تحميل مجمّع مسبق لحساب اكتمال جميع الاستمارات في الذاكرة (بدل 430+ استعلاماً متسلسلاً!)
        const [skillSetsByLevelSpec, activeSlotsRows, allAssessBulkRows, allEvalBulkRows] =
          await Promise.all([
            buildRequiredSkillSetsByLevelAndSpecialty(db),
            db.all(
              `SELECT ta.class_id, ta.specialty, ta.teacher_id, u.full_name AS teacher_name
               FROM teacher_assignments ta
               JOIN users u ON u.id = ta.teacher_id
               WHERE u.is_active = TRUE
               ORDER BY ta.specialty ASC`
            ),
            db.all(
              `SELECT a.id, a.child_id, a.school_year_id, a.period_id, a.specialty,
                      a.updated_at, a.validation_status,
                      a.teacher_signature_data_url, a.teacher_signed_at, a.teacher_signed_by
               FROM assessments a`
            ),
            db.all(
              `SELECT a.child_id, a.school_year_id, a.period_id, a.specialty, ar.skill_id
               FROM assessment_results ar
               JOIN assessments a ON a.id = ar.assessment_id`
            ),
          ]);

        const slotsByClassId = new Map();
        for (const r of activeSlotsRows) {
          if (!slotsByClassId.has(r.class_id)) slotsByClassId.set(r.class_id, []);
          slotsByClassId.get(r.class_id).push(r);
        }
        const assessByKey = new Map();
        for (const r of allAssessBulkRows) {
          const k = `${r.child_id}::${r.school_year_id}::${r.period_id}`;
          if (!assessByKey.has(k)) assessByKey.set(k, []);
          assessByKey.get(k).push(r);
        }
        const evalSkillsByKey = new Map();
        for (const r of allEvalBulkRows) {
          const k = `${r.child_id}::${r.school_year_id}::${r.period_id}`;
          if (!evalSkillsByKey.has(k)) evalSkillsByKey.set(k, new Map());
          const spMap = evalSkillsByKey.get(k);
          if (!spMap.has(r.specialty)) spMap.set(r.specialty, new Set());
          spMap.get(r.specialty).add(r.skill_id);
        }
        const preloadedCompletion = { slotsByClassId, assessByKey, evalSkillsByKey };

        const completionCache = new Map();
        const getCompletionCached = async (cId, clsId, lvlCode, syId, perId) => {
          const key = `${cId}::${syId}::${perId}`;
          if (!completionCache.has(key)) {
            completionCache.set(
              key,
              await computeCompletionStatus(db, cId, clsId, syId, perId, {
                skillSetsByLevelSpec,
                levelCode: lvlCode,
                preloaded: preloadedCompletion,
              })
            );
          }
          return completionCache.get(key);
        };

        const activeYear = await getActiveSchoolYear();
        const activePeriods = periods.filter((p) => p.schoolYearId === activeYear.id);
        const collaborativeReports = [];
        for (const ch of children) {
          for (const per of activePeriods) {
            const comp = await getCompletionCached(
              ch.id,
              ch.classId,
              ch.levelCode,
              activeYear.id,
              per.id
            );
            collaborativeReports.push({
              childId: ch.id,
              childName: ch.fullName,
              classId: ch.classId,
              classCode: ch.classCode,
              levelCode: ch.levelCode,
              levelNameFr: ch.levelNameFr,
              schoolYearId: activeYear.id,
              periodId: per.id,
              periodNameFr: per.nameFr,
              periodNameAr: per.nameAr,
              ...comp,
            });
          }
        }

        // ربط كل استمارة بنسبة اكتمال استمارة الطفل الإجمالية وأسماء المربيات المكتملات والمتبقيات
        for (const a of assessmentsSummary) {
          const comp = await getCompletionCached(
            a.childId,
            a.classId,
            a.levelCode,
            a.schoolYearId,
            a.periodId
          );
          const ownSlot = comp.slots.find((s) => s.specialty === a.specialty) || null;
          a.formCompletionPercent = comp.completionPercent;
          a.isFormComplete = comp.isFormComplete;
          a.isComplete = comp.isFormComplete;
          a.completedPartsCount = comp.completedCount;
          a.totalAssignedParts = comp.totalAssignedCount;
          a.completedTeachers = comp.completedTeachers;
          a.pendingTeachers = comp.pendingTeachers;
          a.ownRequiredSkillCount = ownSlot ? ownSlot.requiredCount : 0;
          a.ownPartPercent = ownSlot ? ownSlot.partPercent : 0;
          a.ownPartComplete = ownSlot ? ownSlot.completed : false;
        }

        sendJson(res, 200, {
          institution: await getInstitutionSettings(db),
          schoolYears,
          periods,
          levels,
          classes,
          assignments,
          children,
          teachers,
          parents,
          domains,
          subdomains,
          skills,
          assessments: assessmentsSummary,
          collaborativeReports,
        });
        return;
      }

      // تقرير الطفل الموحد الرسمي للمدير (للمعاينة والطباعة وتنزيل PDF)
      if (pathname === '/api/admin/reports/child' && method === 'GET') {
        await requireRole(req, 'admin');
        const childId = url.searchParams.get('childId') || '';
        if (!childId) throw new HttpError(400, 'يرجى تحديد الطفل.');

        const selectedChild = await db.get(
            `SELECT ch.id, ch.full_name, ch.photo_url, ch.class_id,
                    ch.massar_code, ch.birth_date, ch.gender, ch.birth_place,
                    c.code AS class_code, c.name AS class_name,
                    l.id AS level_id, l.code AS level_code, l.name_fr AS level_name_fr, l.name_ar AS level_name_ar
             FROM children ch
             JOIN classes c ON c.id = ch.class_id
             JOIN levels l ON l.id = c.level_id
             WHERE ch.id = ?`
          , childId);
        if (!selectedChild) throw new HttpError(404, 'ملف الطفل غير موجود.');

        const schoolYears = (await db.all('SELECT * FROM school_years ORDER BY label DESC'))
          .map((y) => ({ id: y.id, label: y.label, isActive: Boolean(y.is_active) }));

        const requestedYearId = url.searchParams.get('schoolYearId');
        const selectedYear =
          schoolYears.find((y) => y.id === requestedYearId) ||
          schoolYears.find((y) => y.isActive) ||
          schoolYears[0];
        if (!selectedYear) throw new HttpError(500, 'لا توجد سنة دراسية مسجلة.');

        const periods = (await db.all(
            "SELECT * FROM periods WHERE school_year_id = ? AND is_active = TRUE AND code != 'P3' ORDER BY sort_order ASC"
          , selectedYear.id))
          .map((p) => ({
            id: p.id,
            schoolYearId: p.school_year_id,
            code: p.code,
            nameFr: p.name_fr,
            nameAr: p.name_ar,
          }));

        const requestedPeriodId = url.searchParams.get('periodId');
        const selectedPeriod =
          periods.find((p) => p.id === requestedPeriodId) || periods[0] || null;

        const reportPayload = await buildChildReportData(db, selectedChild, selectedYear, selectedPeriod, {
          includePrivateNotes: true,
        });

        sendJson(res, 200, {
          ...reportPayload,
          schoolYears,
          selectedSchoolYearId: selectedYear.id,
          activeSchoolYear: { id: selectedYear.id, label: selectedYear.label },
          periods,
          selectedPeriodId: selectedPeriod?.id || null,
          children: [
            {
              id: selectedChild.id,
              fullName: selectedChild.full_name,
              photoUrl: selectedChild.photo_url,
              classCode: selectedChild.class_code,
              className: selectedChild.class_name,
              levelCode: selectedChild.level_code,
              levelNameFr: selectedChild.level_name_fr,
              levelNameAr: selectedChild.level_name_ar,
              massarCode: selectedChild.massar_code || '',
              birthDate: selectedChild.birth_date || null,
              gender: selectedChild.gender || '',
              birthPlace: selectedChild.birth_place || '',
            },
          ],
          selectedChild: {
            id: selectedChild.id,
            fullName: selectedChild.full_name,
            photoUrl: selectedChild.photo_url,
            classCode: selectedChild.class_code,
            className: selectedChild.class_name,
            levelCode: selectedChild.level_code,
            levelNameFr: selectedChild.level_name_fr,
            levelNameAr: selectedChild.level_name_ar,
            massarCode: selectedChild.massar_code || '',
            birthDate: selectedChild.birth_date || null,
            gender: selectedChild.gender || '',
            birthPlace: selectedChild.birth_place || '',
          },
        });
        return;
      }

      // استخراج وإعادة تعيين بيانات دخول أولياء الأمور للطباعة الجماعية — الإدارة فقط
      if (pathname === '/api/admin/credentials/reset' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const levelId = b.levelId && b.levelId !== 'all' ? String(b.levelId) : null;
        const classId = b.classId && b.classId !== 'all' ? String(b.classId) : null;
        const search = String(b.search || '').trim().toLowerCase();
        const childIds = Array.isArray(b.childIds) && b.childIds.length > 0 ? new Set(b.childIds.map(String)) : null;
        const resetPasswords = Boolean(b.resetPasswords);

        const allChildren = await db.all(
            `SELECT ch.id, ch.full_name, ch.class_id,
                    c.code AS class_code,
                    l.id AS level_id, l.code AS level_code, l.name_fr AS level_name_fr
             FROM children ch
             JOIN classes c ON c.id = ch.class_id
             JOIN levels l ON l.id = c.level_id
             ORDER BY l.sort_order ASC, c.code ASC, ch.full_name ASC`
          );

        const filtered = allChildren.filter((ch) => {
          if (levelId && ch.level_id !== levelId) return false;
          if (classId && ch.class_id !== classId) return false;
          if (search && !ch.full_name.toLowerCase().includes(search)) return false;
          if (childIds && !childIds.has(ch.id)) return false;
          return true;
        });

        const credentials = await runInTransaction(db, async () => {
          const out = [];
          for (const ch of filtered) {
            let parent = await db.get(
                `SELECT u.id, u.full_name, u.username, u.email, u.pin_encrypted
                 FROM parent_child_relationships pcr
                 JOIN users u ON u.id = pcr.parent_id
                 WHERE pcr.child_id = ?
                 ORDER BY u.created_at ASC
                 LIMIT 1`
              , ch.id);

            let temporaryPassword = null;

            if (!parent) {
              const parentId = uid('usr');
              const username = await generateParentUsername(db, ch.full_name);
              temporaryPassword = generateChildPin();
              const parentFullName = `ولي أمر ${ch.full_name}`;
              await db.run(
                `INSERT INTO users (id, email, username, password_hash, pin_encrypted, full_name, role)
                 VALUES (?, NULL, ?, ?, ?, ?, 'parent')`
              , parentId, username, hashPassword(temporaryPassword), encryptPinForVault(temporaryPassword), parentFullName);
              await db.run(
                'INSERT INTO parent_child_relationships (parent_id, child_id) VALUES (?, ?) ON CONFLICT (parent_id, child_id) DO NOTHING'
              , parentId, ch.id);
              parent = { id: parentId, full_name: parentFullName, username, email: null };
            } else {
              // الحفاظ الدائم على كلمة المرور الحالية للأطفال — ممنوع إعادة التعيين الجماعي التلقائي.
              // لا يُسمح بالتجديد إلا لطلب فردي صريح لطفل واحد محدد فقط (childIds.length === 1 + forceReset).
              const isExplicitSingleReset =
                Array.isArray(b.childIds) &&
                b.childIds.length === 1 &&
                Boolean(b.forceReset) &&
                resetPasswords;
              const existingPin = decryptPinFromVault(parent.pin_encrypted);
              if (isExplicitSingleReset) {
                temporaryPassword = generateChildPin();
                await db.run(
                  'UPDATE users SET password_hash = ?, pin_encrypted = ?, is_active = TRUE WHERE id = ?',
                  hashPassword(temporaryPassword),
                  encryptPinForVault(temporaryPassword),
                  parent.id
                );
                await db.run('DELETE FROM sessions WHERE user_id = ?', parent.id);
              } else {
                temporaryPassword = existingPin || null;
              }
            }

            out.push({
              childId: ch.id,
              childName: ch.full_name,
              levelCode: ch.level_code,
              levelNameFr: ch.level_name_fr,
              classCode: ch.class_code,
              parentId: parent.id,
              parentFullName: parent.full_name,
              username: parent.username || parent.email || '',
              email: parent.email || null,
              temporaryPassword,
            });
          }
          return out;
        });

        sendJson(res, 200, {
          ok: true,
          institution: await getInstitutionSettings(db),
          credentials,
        });
        return;
      }

      // إعادة تعيين كلمة مرور ولي أمر واحد من طرف الإدارة (4 أرقام فقط + إلغاء الجلسات القديمة + سجل العمليات)
      const parentResetMatch = pathname.match(/^\/api\/admin\/parents\/([^/]+)\/reset-password$/);
      if (parentResetMatch && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const id = parentResetMatch[1];
        const b = await readJsonBody(req);
        const existing = await db.get("SELECT * FROM users WHERE id = ? AND role = 'parent'", id);
        if (!existing) throw new HttpError(404, 'حساب ولي الأمر غير موجود.');

        const tempPwd =
          b.password && /^\d{4}$/.test(String(b.password).trim())
            ? String(b.password).trim()
            : generateChildPin();

        await runInTransaction(db, async () => {
          await db.run(
            'UPDATE users SET password_hash = ?, pin_encrypted = ?, is_active = TRUE WHERE id = ?',
            hashPassword(tempPwd),
            encryptPinForVault(tempPwd),
            id
          );
          await db.run('DELETE FROM sessions WHERE user_id = ?', id);
        });
        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'admin_parent_password_reset',
          metadata: { targetUserId: id, targetUsername: existing.username || existing.email || '' },
        });
        sendJson(res, 200, {
          ok: true,
          parentId: id,
          username: existing.username || existing.email,
          temporaryPassword: tempPwd,
        });
        return;
      }

      // =========================================================================
      // إدارة سير عمل الاستمارات (مراجعة / مصادقة / إعادة فتح / إرسال لولي الأمر فردياً أو جماعياً)
      // =========================================================================
      if (pathname === '/api/admin/assessments/send-to-parent' && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const rawIds = Array.isArray(b.assessmentIds) ? b.assessmentIds : [];
        const uniqueIds = Array.from(
          new Set(rawIds.map((x) => String(x || '').trim()).filter(Boolean))
        );
        if (uniqueIds.length === 0) {
          throw new HttpError(400, 'يرجى تحديد استمارة واحدة على الأقل للإرسال إلى ولي الأمر.');
        }

        const now = new Date().toISOString();
        const sent = [];
        const skippedAlreadySent = [];
        const rejected = [];

        for (const assessmentId of uniqueIds) {
          const existing = await db.get(
            `SELECT a.*, ch.full_name AS child_name,
                    (SELECT COUNT(*) FROM assessment_results ar WHERE ar.assessment_id = a.id) AS result_count
             FROM assessments a
             JOIN children ch ON ch.id = a.child_id
             WHERE a.id = ?`,
            assessmentId
          );
          if (!existing) {
            rejected.push({ id: assessmentId, childName: '', reason: 'الاستمارة غير موجودة.' });
            continue;
          }
          if (
            existing.validation_status === 'sent_to_parent' ||
            existing.validation_status === 'viewed_by_parent'
          ) {
            skippedAlreadySent.push({
              id: existing.id,
              childName: existing.child_name,
              specialty: existing.specialty,
              reason: 'تم إرسال هذه الاستمارة مسبقاً إلى ولي الأمر.',
            });
            continue;
          }
          const comp = await computeCompletionStatus(
            db,
            existing.child_id,
            existing.class_id,
            existing.school_year_id,
            existing.period_id
          );
          if (!comp.isFormComplete || comp.completionPercent < 100) {
            const pendingNames = comp.pendingTeachers
              .map((t) => `${t.teacherName} (${t.specialty})`)
              .join('، ');
            rejected.push({
              id: existing.id,
              childName: existing.child_name,
              specialty: existing.specialty,
              reason: `استمارة الطفل غير مكتملة (${comp.completionPercent}% — لم يُكمل بعد: ${pendingNames || 'أجزاء مطلوبة'}).`,
            });
            continue;
          }
          if (existing.validation_status !== 'validated') {
            rejected.push({
              id: existing.id,
              childName: existing.child_name,
              specialty: existing.specialty,
              reason: 'لا يمكن إرسال استمارة غير مصادق عليها من طرف الإدارة.',
            });
            continue;
          }
          const linkedParents = await db.all(
            'SELECT parent_id FROM parent_child_relationships WHERE child_id = ?',
            existing.child_id
          );
          if (linkedParents.length === 0) {
            rejected.push({
              id: existing.id,
              childName: existing.child_name,
              specialty: existing.specialty,
              reason: 'لا يوجد حساب ولي أمر مرتبط بهذا الطفل.',
            });
            continue;
          }

          const nextVersion = Number(existing.version || 1) + 1;
          await db.run(
            `UPDATE assessments
             SET validation_status = 'sent_to_parent',
                 sent_to_parent_by = ?,
                 sent_to_parent_at = ?,
                 updated_at = ?,
                 version = ?
             WHERE id = ? AND validation_status = 'validated'`,
            adminUser.id,
            now,
            now,
            nextVersion,
            existing.id
          );

          await logActivity(db, {
            userId: adminUser.id,
            role: 'admin',
            eventType: 'assessment_sent_to_parent',
            childId: existing.child_id,
            periodId: existing.period_id,
            specialty: existing.specialty,
            metadata: {
              assessmentId: existing.id,
              parentIds: linkedParents.map((p) => p.parent_id),
              version: nextVersion,
            },
          });

          sent.push({
            id: existing.id,
            childId: existing.child_id,
            childName: existing.child_name,
            specialty: existing.specialty,
            sentToParentAt: now,
            parentCount: linkedParents.length,
            version: nextVersion,
          });
        }

        if (sent.length === 0) {
          const firstReason =
            rejected[0]?.reason ||
            skippedAlreadySent[0]?.reason ||
            'لم يتم إرسال أي استمارة.';
          sendJson(res, 400, {
            ok: false,
            error: firstReason,
            sentCount: 0,
            sent,
            skippedAlreadySent,
            rejected,
          });
          return;
        }

        sendJson(res, 200, {
          ok: true,
          sentCount: sent.length,
          sent,
          skippedAlreadySent,
          rejected,
        });
        return;
      }

      const adminAssessReviewMatch = pathname.match(/^\/api\/admin\/assessments\/([^/]+)\/review$/);
      if (adminAssessReviewMatch && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const assessmentId = adminAssessReviewMatch[1];
        const existing = await db.get('SELECT * FROM assessments WHERE id = ?', assessmentId);
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        if (
          existing.validation_status === 'sent_to_parent' ||
          existing.validation_status === 'viewed_by_parent'
        ) {
          throw new HttpError(409, 'الاستمارة مرسلة بالفعل إلى ولي الأمر.');
        }
        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;
        await db.run(
          `UPDATE assessments
           SET validation_status = 'under_review', reviewed_by = ?, reviewed_at = ?, updated_at = ?, version = ?
           WHERE id = ?`,
          adminUser.id,
          now,
          now,
          nextVersion,
          assessmentId
        );
        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'assessment_under_review',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId, version: nextVersion },
        });
        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          validationStatus: 'under_review',
          reviewedAt: now,
          version: nextVersion,
        });
        return;
      }

      const adminAssessSendSingleMatch = pathname.match(
        /^\/api\/admin\/assessments\/([^/]+)\/send-to-parent$/
      );
      if (adminAssessSendSingleMatch && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const assessmentId = adminAssessSendSingleMatch[1];
        const existing = await db.get(
          `SELECT a.*,
                  (SELECT COUNT(*) FROM assessment_results ar WHERE ar.assessment_id = a.id) AS result_count
           FROM assessments a
           WHERE a.id = ?`,
          assessmentId
        );
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        if (
          existing.validation_status === 'sent_to_parent' ||
          existing.validation_status === 'viewed_by_parent'
        ) {
          throw new HttpError(409, 'تم إرسال هذه الاستمارة مسبقاً إلى ولي الأمر.');
        }
        const singleComp = await computeCompletionStatus(
          db,
          existing.child_id,
          existing.class_id,
          existing.school_year_id,
          existing.period_id
        );
        if (!singleComp.isFormComplete || singleComp.completionPercent < 100) {
          const pendingNames = singleComp.pendingTeachers
            .map((t) => `${t.teacherName} (${t.specialty})`)
            .join('، ');
          throw new HttpError(
            400,
            `لا يمكن إرسال استمارة الطفل قبل اكتمالها بنسبة 100% من جميع المربيات والأساتذة المكلفين (الحالي: ${singleComp.completionPercent}%${pendingNames ? ` — المتبقي: ${pendingNames}` : ''}).`
          );
        }
        if (existing.validation_status !== 'validated') {
          throw new HttpError(400, 'لا يمكن إرسال استمارة غير مصادق عليها من طرف الإدارة.');
        }
        const linkedParents = await db.all(
          'SELECT parent_id FROM parent_child_relationships WHERE child_id = ?',
          existing.child_id
        );
        if (linkedParents.length === 0) {
          throw new HttpError(400, 'لا يوجد حساب ولي أمر مرتبط بهذا الطفل.');
        }

        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;
        await db.run(
          `UPDATE assessments
           SET validation_status = 'sent_to_parent',
               sent_to_parent_by = ?,
               sent_to_parent_at = ?,
               updated_at = ?,
               version = ?
           WHERE id = ?`,
          adminUser.id,
          now,
          now,
          nextVersion,
          assessmentId
        );
        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'assessment_sent_to_parent',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: {
            assessmentId,
            parentIds: linkedParents.map((p) => p.parent_id),
            version: nextVersion,
          },
        });
        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          validationStatus: 'sent_to_parent',
          sentToParentAt: now,
          parentCount: linkedParents.length,
          version: nextVersion,
        });
        return;
      }

      // تفاصيل تقويم واحد للمدير (بما فيها أي مهارات أُرشفت لاحقاً حفاظاً على التاريخ التربوي)
      const adminAssessValidateMatch = pathname.match(/^\/api\/admin\/assessments\/([^/]+)\/validate$/);
      if (adminAssessValidateMatch && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const assessmentId = adminAssessValidateMatch[1];
        const existing = await db.get(
          `SELECT a.*,
                  (SELECT COUNT(*) FROM assessment_results ar WHERE ar.assessment_id = a.id) AS result_count
           FROM assessments a
           WHERE a.id = ?`,
          assessmentId
        );
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        const valComp = await computeCompletionStatus(
          db,
          existing.child_id,
          existing.class_id,
          existing.school_year_id,
          existing.period_id
        );
        if (!valComp.isFormComplete || valComp.completionPercent < 100) {
          const pendingNames = valComp.pendingTeachers
            .map((t) => `${t.teacherName} (${t.specialty})`)
            .join('، ');
          throw new HttpError(
            400,
            `لا يمكن المصادقة النهائية قبل اكتمال استمارة الطفل بنسبة 100% من طرف جميع المربيات والأساتذة المكلفين (نسبة الاكتمال الحالية: ${valComp.completionPercent}%${pendingNames ? ` — المتبقي: ${pendingNames}` : ''}).`
          );
        }
        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;
        await db.run(
          `UPDATE assessments
           SET validation_status = 'validated', validated_by = ?, validated_at = ?, updated_at = ?, version = ?
           WHERE id = ?`,
          adminUser.id,
          now,
          now,
          nextVersion,
          assessmentId
        );
        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'assessment_validated',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId, version: nextVersion },
        });
        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          validationStatus: 'validated',
          validatedAt: now,
          version: nextVersion,
        });
        return;
      }

      const adminAssessReopenMatch = pathname.match(/^\/api\/admin\/assessments\/([^/]+)\/reopen$/);
      if (adminAssessReopenMatch && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const assessmentId = adminAssessReopenMatch[1];
        const existing = await db.get('SELECT * FROM assessments WHERE id = ?', assessmentId);
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;
        await db.run(
          `UPDATE assessments
           SET validation_status = 'reopened', updated_at = ?, version = ?
           WHERE id = ?`,
          now,
          nextVersion,
          assessmentId
        );
        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'assessment_reopened',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId, version: nextVersion },
        });
        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          validationStatus: 'reopened',
          version: nextVersion,
        });
        return;
      }

      const adminAssessMatch = pathname.match(/^\/api\/admin\/assessments\/([^/]+)$/);
      if (adminAssessMatch && method === 'PUT') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const assessmentId = adminAssessMatch[1];
        const existing = await db.get('SELECT * FROM assessments WHERE id = ?', assessmentId);
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        const b = await readJsonBody(req);
        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;

        const generalNotes =
          b.generalNotes !== undefined ? String(b.generalNotes).trim() : existing.general_notes;
        const difficulties =
          b.difficulties !== undefined ? String(b.difficulties).trim() : existing.difficulties;
        const supportNeeded =
          b.supportNeeded !== undefined ? String(b.supportNeeded).trim() : existing.support_needed;
        const recommendations =
          b.recommendations !== undefined
            ? String(b.recommendations).trim()
            : existing.recommendations;
        const shareWithParent =
          b.shareWithParent !== undefined
            ? Boolean(b.shareWithParent)
            : Boolean(existing.share_with_parent);

        await runInTransaction(db, async () => {
          await db.run(
            `UPDATE assessments
             SET general_notes = ?, difficulties = ?, support_needed = ?,
                 recommendations = ?, share_with_parent = ?,
                 updated_at = ?, version = ?
             WHERE id = ?`,
            generalNotes,
            difficulties,
            supportNeeded,
            recommendations,
            shareWithParent,
            now,
            nextVersion,
            assessmentId
          );

          if (b.results && typeof b.results === 'object') {
            for (const [skillId, status] of Object.entries(b.results)) {
              if (!VALID_STATUSES.includes(status)) {
                throw new HttpError(400, 'قيمة التقويم المختارة غير معتمدة.');
              }
              await db.run(
                `UPDATE assessment_results
                 SET status = ?
                 WHERE assessment_id = ? AND skill_id = ?`,
                status,
                assessmentId,
                skillId
              );
            }
          }
        });

        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'assessment_edited_by_admin',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId, version: nextVersion },
        });
        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          updatedAt: now,
          version: nextVersion,
        });
        return;
      }
      if (adminAssessMatch && method === 'DELETE') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const assessmentId = adminAssessMatch[1];
        const existing = await db.get('SELECT * FROM assessments WHERE id = ?', assessmentId);
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        await runInTransaction(db, async () => {
          await db.run('DELETE FROM assessment_results WHERE assessment_id = ?', assessmentId);
          await db.run('DELETE FROM assessments WHERE id = ?', assessmentId);
        });
        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'assessment_deleted',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId },
        });
        sendJson(res, 200, { ok: true, deletedId: assessmentId });
        return;
      }
      if (adminAssessMatch && method === 'GET') {
        await requireRole(req, 'admin');
        const assessmentId = adminAssessMatch[1];
        const a = await db.get('SELECT * FROM assessments WHERE id = ?', assessmentId);
        if (!a) throw new HttpError(404, 'التقويم غير موجود.');
        const rows = await db.all(
            `SELECT ar.skill_id, ar.status,
                    COALESCE(NULLIF(s.title_ar, ''), ar.skill_title_snapshot) AS title_ar,
                    s.title_fr,
                    COALESCE(sd.title_ar, ar.subdomain_title_snapshot, '') AS subdomain_ar,
                    COALESCE(d.title_ar, ar.domain_title_snapshot) AS domain_ar,
                    d.title_fr AS domain_fr,
                    COALESCE(d.scale_type, 'skill_3') AS scale_type
             FROM assessment_results ar
             JOIN skills s ON s.id = ar.skill_id
             JOIN assessment_domains d ON d.id = s.domain_id
             LEFT JOIN assessment_subdomains sd ON sd.id = s.subdomain_id
             WHERE ar.assessment_id = ?
             ORDER BY d.sort_order ASC, COALESCE(sd.sort_order, 0) ASC, s.sort_order ASC`
          , assessmentId);
        sendJson(res, 200, { assessment: a, results: rows });
        return;
      }

      // --- إدارة المستويات ---
      if (pathname === '/api/admin/levels' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const code = String(b.code || '').trim().toUpperCase();
        const nameFr = String(b.nameFr || '').trim();
        const nameAr = String(b.nameAr || nameFr).trim();
        if (!code || !nameFr) throw new HttpError(400, 'يرجى تحديد رمز واسم المستوى.');
        const exists = await db.get('SELECT id FROM levels WHERE UPPER(code) = ?', code);
        if (exists) throw new HttpError(400, 'رمز المستوى موجود مسبقاً.');
        const id = uid('lvl');
        const maxOrd = (await db.get('SELECT COALESCE(MAX(sort_order), 0) AS m FROM levels')).m;
        await db.run(
          'INSERT INTO levels (id, code, name_fr, name_ar, sort_order) VALUES (?, ?, ?, ?, ?)'
        , id, code, nameFr, nameAr, maxOrd + 1);
        sendJson(res, 201, { id, code, nameFr, nameAr });
        return;
      }

      const levelMatch = pathname.match(/^\/api\/admin\/levels\/([^/]+)$/);
      if (levelMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = levelMatch[1];
        const b = await readJsonBody(req);
        const code = String(b.code || '').trim().toUpperCase();
        const nameFr = String(b.nameFr || '').trim();
        const nameAr = String(b.nameAr || nameFr).trim();
        if (!code || !nameFr) throw new HttpError(400, 'يرجى تحديد رمز واسم المستوى.');
        await db.run('UPDATE levels SET code = ?, name_fr = ?, name_ar = ? WHERE id = ?', code,
          nameFr,
          nameAr,
          id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (levelMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        const id = levelMatch[1];
        const cCount = (await db.get('SELECT COUNT(*) AS c FROM classes WHERE level_id = ?', id)).c;
        if (cCount > 0) {
          throw new HttpError(400, 'لا يمكن حذف مستوى مرتبط بأقسام قائمة.');
        }
        await db.run('DELETE FROM levels WHERE id = ?', id);
        sendJson(res, 200, { ok: true });
        return;
      }

      // --- إدارة الأقسام ---
      if (pathname === '/api/admin/classes' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const code = String(b.code || '').trim().toUpperCase();
        const name = String(b.name || code).trim();
        const levelId = String(b.levelId || '').trim();
        if (!code || !levelId) throw new HttpError(400, 'يرجى تحديد رمز القسم والمستوى الدراسي.');
        const lvl = await db.get('SELECT id FROM levels WHERE id = ?', levelId);
        if (!lvl) throw new HttpError(400, 'المستوى الدراسي غير صالح.');
        const exists = await db.get('SELECT id FROM classes WHERE UPPER(code) = ?', code);
        if (exists) throw new HttpError(400, 'رمز القسم مسجل مسبقاً.');
        const id = uid('cls');
        const maxOrd = (await db.get('SELECT COALESCE(MAX(sort_order), 0) AS m FROM classes')).m;
        await db.run(
          'INSERT INTO classes (id, code, name, level_id, sort_order) VALUES (?, ?, ?, ?, ?)'
        , id, code, name, levelId, maxOrd + 1);
        sendJson(res, 201, { id, code, name, levelId });
        return;
      }

      const classMatch = pathname.match(/^\/api\/admin\/classes\/([^/]+)$/);
      if (classMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = classMatch[1];
        const b = await readJsonBody(req);
        const code = String(b.code || '').trim().toUpperCase();
        const name = String(b.name || code).trim();
        const levelId = String(b.levelId || '').trim();
        if (!code || !levelId) throw new HttpError(400, 'يرجى تحديد رمز القسم والمستوى.');
        await db.run('UPDATE classes SET code = ?, name = ?, level_id = ? WHERE id = ?', code,
          name,
          levelId,
          id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (classMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        const id = classMatch[1];
        const childCount = (await db.get('SELECT COUNT(*) AS c FROM children WHERE class_id = ?', id)).c;
        if (childCount > 0) {
          throw new HttpError(
            400,
            'لا يمكن حذف قسم يضم أطفالاً مسجلين. يرجى نقل الأطفال أولاً حفاظاً على سلامة البيانات.'
          );
        }
        await db.run('DELETE FROM teacher_assignments WHERE class_id = ?', id);
        await db.run('DELETE FROM classes WHERE id = ?', id);
        sendJson(res, 200, { ok: true });
        return;
      }

      // --- إدارة الأطفال (مع التوليد التلقائي الآمن لحساب ولي الأمر) ---
      if (pathname === '/api/admin/children' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const fullName = String(b.fullName || '').trim();
        const classId = String(b.classId || '').trim();
        const photoUrl = b.photoUrl ? String(b.photoUrl).trim() : null;
        if (!fullName || !classId) {
          throw new HttpError(400, 'يرجى إدخال اسم الطفل الكامل واختيار القسم.');
        }
        const cls = await db.get(
            `SELECT c.id, c.code, l.code AS level_code, l.name_fr AS level_name_fr
             FROM classes c
             JOIN levels l ON l.id = c.level_id
             WHERE c.id = ?`
          , classId);
        if (!cls) throw new HttpError(400, 'القسم المحدد غير موجود.');

        const created = await runInTransaction(db, async () => {
          const childId = uid('ch');
          await db.run(
            'INSERT INTO children (id, full_name, class_id, photo_url) VALUES (?, ?, ?, ?)'
          , childId, fullName, classId, photoUrl);

          const parentEmail = String(b.parentEmail || '').trim().toLowerCase();
          const parentPassword = String(b.parentPassword || '');
          const parentFullName =
            String(b.parentFullName || '').trim() || `ولي أمر ${fullName}`;
          const autoGenerate = b.autoGenerateParent !== false;

          let generatedCredentials = null;

          if (parentEmail) {
            if (parentPassword.length < 6) {
              throw new HttpError(400, 'كلمة مرور حساب ولي الأمر يجب ألا تقل عن 6 أحرف.');
            }
            const existingUser = await db.get('SELECT id, role, username FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?', parentEmail, parentEmail);

            let parentId;
            let username = parentEmail;
            if (existingUser) {
              if (existingUser.role !== 'parent') {
                throw new HttpError(400, 'هذا البريد الإلكتروني مستعمل لحساب غير ولي أمر.');
              }
              parentId = existingUser.id;
              username = existingUser.username || parentEmail;
            } else {
              parentId = uid('usr');
              await db.run(
                `INSERT INTO users (id, email, username, password_hash, pin_encrypted, full_name, role)
                 VALUES (?, ?, ?, ?, ?, ?, 'parent')`
              , parentId, parentEmail, parentEmail, hashPassword(parentPassword), encryptPinForVault(parentPassword), parentFullName);
            }

            await db.run(
              'INSERT INTO parent_child_relationships (parent_id, child_id) VALUES (?, ?) ON CONFLICT (parent_id, child_id) DO NOTHING'
            , parentId, childId);

            generatedCredentials = {
              childId,
              childName: fullName,
              levelCode: cls.level_code,
              levelNameFr: cls.level_name_fr,
              classCode: cls.code,
              parentId,
              parentFullName,
              username,
              email: parentEmail,
              temporaryPassword: parentPassword,
            };
          } else if (autoGenerate) {
            const parentId = uid('usr');
            const username = await generateParentUsername(db, fullName);
            const tempPwd = generateChildPin();
            await db.run(
              `INSERT INTO users (id, email, username, password_hash, pin_encrypted, full_name, role)
               VALUES (?, NULL, ?, ?, ?, ?, 'parent')`
            , parentId, username, hashPassword(tempPwd), encryptPinForVault(tempPwd), parentFullName);

            await db.run(
              'INSERT INTO parent_child_relationships (parent_id, child_id) VALUES (?, ?) ON CONFLICT (parent_id, child_id) DO NOTHING'
            , parentId, childId);

            generatedCredentials = {
              childId,
              childName: fullName,
              levelCode: cls.level_code,
              levelNameFr: cls.level_name_fr,
              classCode: cls.code,
              parentId,
              parentFullName,
              username,
              email: null,
              temporaryPassword: tempPwd,
            };
          }

          return { id: childId, fullName, classId, generatedCredentials };
        });

        sendJson(res, 201, created);
        return;
      }

      const childMatch = pathname.match(/^\/api\/admin\/children\/([^/]+)$/);
      if (childMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = childMatch[1];
        const b = await readJsonBody(req);
        const fullName = String(b.fullName || '').trim();
        const classId = String(b.classId || '').trim();
        const photoUrl = b.photoUrl ? String(b.photoUrl).trim() : null;
        if (!fullName || !classId) {
          throw new HttpError(400, 'يرجى تحديد الاسم الكامل والقسم.');
        }
        const cls = await db.get('SELECT id FROM classes WHERE id = ?', classId);
        if (!cls) throw new HttpError(400, 'القسم غير موجود.');
        await db.run(
          'UPDATE children SET full_name = ?, class_id = ?, photo_url = ? WHERE id = ?'
        , fullName, classId, photoUrl, id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (childMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        const id = childMatch[1];
        await db.run('DELETE FROM children WHERE id = ?', id);
        sendJson(res, 200, { ok: true });
        return;
      }

      // =========================================================================
      // لوحة القيادة التربوية الذكية، سجل النشاط (للإدارة فقط)، والمقارنة عبر الفترات
      // =========================================================================
      if (pathname === '/api/admin/activity' && method === 'GET') {
        await requireRole(req, 'admin');
        sendJson(res, 200, await buildAdminActivityReport(db));
        return;
      }

      if (pathname === '/api/admin/analytics' && method === 'GET') {
        await requireRole(req, 'admin');
        const filters = {
          schoolYearId: url.searchParams.get('schoolYearId') || undefined,
          periodId: url.searchParams.get('periodId') || undefined,
          levelId: url.searchParams.get('levelId') || undefined,
          classId: url.searchParams.get('classId') || undefined,
          childId: url.searchParams.get('childId') || undefined,
          specialty: url.searchParams.get('specialty') || undefined,
          domainId: url.searchParams.get('domainId') || undefined,
        };
        sendJson(res, 200, await buildAdminAnalytics(db, filters));
        return;
      }

      if (pathname === '/api/admin/alert-settings' && method === 'PUT') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const updated = await updateAlertSettings(db, b);
        sendJson(res, 200, { ok: true, alertSettings: updated });
        return;
      }

      if (pathname === '/api/admin/progress/child' && method === 'GET') {
        await requireRole(req, 'admin');
        const childId = url.searchParams.get('childId') || '';
        if (!childId) throw new HttpError(400, 'يرجى تحديد الطفل.');
        const yearId =
          url.searchParams.get('schoolYearId') || (await getActiveSchoolYear()).id;
        sendJson(res, 200, await buildChildPeriodComparison(db, childId, yearId));
        return;
      }

      // طباعة وإعادة تعيين بيانات دخول المربيات والأساتذة (للإدارة فقط)
      if (pathname === '/api/admin/teachers/credentials/reset' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const resetPasswords = Boolean(b.resetPasswords);
        const teacherIds =
          Array.isArray(b.teacherIds) && b.teacherIds.length > 0
            ? new Set(b.teacherIds.map(String))
            : null;

        const teachers = (await db.all("SELECT * FROM users WHERE role = 'teacher' ORDER BY full_name ASC"))
          .filter((t) => !teacherIds || teacherIds.has(t.id));

        const credentials = await runInTransaction(db, async () => {
          const out = [];
          for (const t of teachers) {
            let temporaryPassword = decryptPinFromVault(t.pin_encrypted);
            if ((!temporaryPassword || b.forceReset) && resetPasswords) {
              temporaryPassword = generateTeacherPin();
              await db.run(
                'UPDATE users SET password_hash = ?, pin_encrypted = ?, is_active = TRUE WHERE id = ?',
                hashPassword(temporaryPassword),
                encryptPinForVault(temporaryPassword),
                t.id
              );
              await db.run('DELETE FROM sessions WHERE user_id = ?', t.id);
            }
            const classes = (await db.all(
                `SELECT c.code FROM teacher_assignments ta JOIN classes c ON c.id = ta.class_id WHERE ta.teacher_id = ?`
              , t.id))
              .map((r) => r.code);
            out.push({
              teacherId: t.id,
              fullName: t.full_name,
              username: t.username || t.email || '',
              specialties: parseJsonArray(t.specialties_json, []),
              classes: [...new Set(classes)],
              temporaryPassword,
            });
          }
          return out;
        });

        sendJson(res, 200, {
          ok: true,
          institution: await getInstitutionSettings(db),
          credentials,
        });
        return;
      }

      const teacherResetMatch = pathname.match(/^\/api\/admin\/teachers\/([^/]+)\/reset-password$/);
      if (teacherResetMatch && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const id = teacherResetMatch[1];
        const b = await readJsonBody(req);
        const existing = await db.get("SELECT * FROM users WHERE id = ? AND role = 'teacher'", id);
        if (!existing) throw new HttpError(404, 'حساب الأستاذ غير موجود.');
        const tempPwd =
          b.password && /^\d{5}$/.test(String(b.password).trim())
            ? String(b.password).trim()
            : generateTeacherPin();
        await runInTransaction(db, async () => {
          await db.run(
            'UPDATE users SET password_hash = ?, pin_encrypted = ?, is_active = TRUE WHERE id = ?',
            hashPassword(tempPwd),
            encryptPinForVault(tempPwd),
            id
          );
          await db.run('DELETE FROM sessions WHERE user_id = ?', id);
        });
        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'admin_teacher_password_reset',
          metadata: { targetUserId: id, targetName: existing.full_name },
        });
        sendJson(res, 200, {
          ok: true,
          teacherId: id,
          fullName: existing.full_name,
          username: existing.username || existing.email,
          temporaryPassword: tempPwd,
        });
        return;
      }

      // --- إدارة المربيات والأساتذة وإسناد الأقسام (مع التوليد التلقائي الآمن لبيانات الدخول) ---
      if (pathname === '/api/admin/teachers' && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const fullName = String(b.fullName || '').trim();
        const rawEmailInput = normalizeLoginIdentifier(b.email || '');
        const email = rawEmailInput && rawEmailInput.includes('@') ? rawEmailInput : null;
        const autoGenerate = b.autoGenerate !== false;
        const rawUsername = String(b.username || '').replace(/[\u200B-\u200F\uFEFF]/g, '').trim().replace(/\s+/g, ' ') || email || '';
        const username = rawUsername || (autoGenerate ? await generateTeacherUsername(db, fullName) : '');
        const rawPassword = String(b.password || '').trim();
        const password =
          rawPassword.length >= 5
            ? rawPassword
            : !rawPassword && autoGenerate
              ? generateTeacherPin()
              : rawPassword;
        const specialties = Array.isArray(b.specialties)
          ? b.specialties.filter((s) => VALID_SPECIALTIES.includes(s))
          : [];
        const levels = Array.isArray(b.levels) ? b.levels : [];
        const assignments = Array.isArray(b.assignments) ? b.assignments : [];

        if (!fullName || !username || password.length < 5) {
          throw new HttpError(
            400,
            'يرجى إدخال الاسم الكامل، وكلمة مرور من 5 أرقام على الأقل (أو تركها للتوليد التلقائي من 5 أرقام).'
          );
        }
        if (specialties.length === 0) {
          throw new HttpError(400, 'يرجى تحديد تخصص واحد على الأقل للمربية أو الأستاذ.');
        }

        const dup = await db.get(
            'SELECT id FROM users WHERE (email IS NOT NULL AND LOWER(email) = ?) OR LOWER(username) = ?'
          , email || '__none__', username.toLowerCase());
        if (dup) throw new HttpError(400, 'بيانات الدخول مستعملة مسبقاً لحساب آخر.');

        const created = await runInTransaction(db, async () => {
          const teacherId = uid('usr');
          await db.run(
            `INSERT INTO users (id, email, username, password_hash, pin_encrypted, full_name, role, specialties_json, levels_json)
             VALUES (?, ?, ?, ?, ?, ?, 'teacher', ?, ?)`
          , teacherId,
            email,
            username,
            hashPassword(password),
            encryptPinForVault(password),
            fullName,
            JSON.stringify(specialties),
            JSON.stringify(levels));

          for (const item of assignments) {
            if (item && item.classId && item.specialty) {
              await assignTeacherWithPsRule(db, {
                classId: item.classId,
                specialty: item.specialty,
                teacherId,
              });
            }
          }
          const assignedCodes = (await db.all(
              'SELECT c.code FROM teacher_assignments ta JOIN classes c ON c.id = ta.class_id WHERE ta.teacher_id = ?'
            , teacherId))
            .map((r) => r.code);
          return {
            id: teacherId,
            fullName,
            username,
            email,
            generatedCredentials: {
              teacherId,
              fullName,
              username,
              specialties,
              classes: [...new Set(assignedCodes)],
              temporaryPassword: password,
            },
          };
        });

        await logActivity(db, {
          userId: adminUser.id,
          role: 'admin',
          eventType: 'admin_teacher_created',
          metadata: { targetUserId: created.id, targetName: fullName, specialties },
        });

        sendJson(res, 201, created);
        return;
      }

      const teacherMatch = pathname.match(/^\/api\/admin\/teachers\/([^/]+)$/);
      if (teacherMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = teacherMatch[1];
        const b = await readJsonBody(req);
        const existing = await db.get("SELECT * FROM users WHERE id = ? AND role = 'teacher'", id);
        if (!existing) throw new HttpError(404, 'حساب المربية غير موجود.');

        const fullName = String(b.fullName ?? existing.full_name).trim();
        if (!fullName) throw new HttpError(400, 'يرجى إدخال الاسم الكامل.');

        let email = existing.email;
        if (b.email !== undefined) {
          const cleanEmail = normalizeLoginIdentifier(b.email || '');
          email = cleanEmail && cleanEmail.includes('@') ? cleanEmail : null;
        }

        let username = existing.username;
        if (b.username !== undefined) {
          const cleanUsername = normalizeLoginIdentifier(b.username || '');
          username = cleanUsername || email || existing.username;
        }
        if (!username) {
          throw new HttpError(400, 'يرجى تحديد اسم مستخدم صالح لتسجيل الدخول.');
        }

        const dupTeacher = await db.get(
          'SELECT id FROM users WHERE id != ? AND ((email IS NOT NULL AND LOWER(email) = ?) OR LOWER(username) = ?)',
          id,
          email || '__none__',
          username
        );
        if (dupTeacher) {
          throw new HttpError(400, 'اسم المستخدم أو البريد الإلكتروني مستعمل مسبقاً لحساب آخر.');
        }

        const specialties = Array.isArray(b.specialties)
          ? b.specialties.filter((s) => VALID_SPECIALTIES.includes(s))
          : parseJsonArray(existing.specialties_json, []);
        if (specialties.length === 0) {
          throw new HttpError(400, 'يرجى تحديد تخصص واحد على الأقل للمربية أو الأستاذ.');
        }
        const levels = Array.isArray(b.levels)
          ? b.levels
          : parseJsonArray(existing.levels_json, []);
        const isActive =
          b.isActive !== undefined ? Boolean(b.isActive) : Boolean(existing.is_active);
        const hasClassIdsUpdate = Array.isArray(b.classIds);

        await runInTransaction(db, async () => {
          await db.run(
            `UPDATE users
             SET full_name = ?, email = ?, username = ?, specialties_json = ?, levels_json = ?, is_active = ?
             WHERE id = ?`
          , fullName,
            email,
            username,
            JSON.stringify(specialties),
            JSON.stringify(levels),
            isActive,
            id);

          if (!isActive) {
            await db.run('DELETE FROM sessions WHERE user_id = ?', id);
          }

          if (b.password && String(b.password).trim().length >= 5) {
            await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(b.password).trim()),
              id);
            await db.run('DELETE FROM sessions WHERE user_id = ?', id);
          }

          // مزامنة الإسنادات مع التخصصات الجديدة: لا يُسمح ببقاء إسناد لتخصص لم يعد في حساب الأستاذ
          const updatedRow = { specialties_json: JSON.stringify(specialties) };
          const curAsgns = await db.all(
              `SELECT ta.id, ta.class_id, ta.specialty, l.code AS level_code
               FROM teacher_assignments ta
               JOIN classes c ON c.id = ta.class_id
               JOIN levels l ON l.id = c.level_id
               WHERE ta.teacher_id = ?`
            , id);

          for (const a of curAsgns) {
            if (isTeacherAuthorizedForSpecialty(updatedRow, a.specialty, a.level_code)) {
              continue;
            }
            if (
              specialties.length === 1 &&
              !(a.level_code === 'PS' && specialties[0] === 'Coran')
            ) {
              const targetSpec = specialties[0];
              const conflict = await db.get(
                  'SELECT id FROM teacher_assignments WHERE class_id = ? AND specialty = ? AND id != ?'
                , a.class_id, targetSpec, a.id);
              if (!conflict) {
                await db.run('UPDATE teacher_assignments SET specialty = ? WHERE id = ?', targetSpec,
                  a.id);
                continue;
              }
            }
            await db.run('DELETE FROM teacher_assignments WHERE id = ?', a.id);
          }

          // تحديث الأقسام المسندة مباشرة من نافذة التعديل عند إرسال classIds
          if (hasClassIdsUpdate) {
            const primarySpec = specialties[0];
            const desiredClassIds = new Set(b.classIds.map(String));
            const refreshedAsgns = await db.all(
              'SELECT id, class_id, specialty FROM teacher_assignments WHERE teacher_id = ? AND specialty = ?',
              id,
              primarySpec
            );
            for (const a of refreshedAsgns) {
              if (!desiredClassIds.has(a.class_id)) {
                await assignTeacherWithPsRule(db, {
                  classId: a.class_id,
                  specialty: primarySpec,
                  teacherId: null,
                });
              }
            }
            for (const cid of desiredClassIds) {
              await assignTeacherWithPsRule(db, {
                classId: cid,
                specialty: primarySpec,
                teacherId: id,
              });
            }
          }
        });

        sendJson(res, 200, { ok: true });
        return;
      }

      if (teacherMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        const id = teacherMatch[1];
        const existing = await db.get("SELECT id FROM users WHERE id = ? AND role = 'teacher'", id);
        if (!existing) throw new HttpError(404, 'حساب المربية أو الأستاذ غير موجود.');

        const assessCount = (
          await db.get('SELECT COUNT(*) AS c FROM assessments WHERE teacher_id = ?', id)
        )?.c || 0;
        if (assessCount > 0) {
          throw new HttpError(
            400,
            'لا يمكن حذف هذا الحساب لارتباطه بتقييمات محفوظة؛ يمكنك تعطيله بدلاً من الحذف للحفاظ على سجل الأطفال.'
          );
        }

        await runInTransaction(db, async () => {
          await db.run('DELETE FROM teacher_assignments WHERE teacher_id = ?', id);
          await db.run('DELETE FROM sessions WHERE user_id = ?', id);
          await db.run("DELETE FROM users WHERE id = ? AND role = 'teacher'", id);
        });
        sendJson(res, 200, { ok: true });
        return;
      }

      if (pathname === '/api/admin/assignments' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const classId = String(b.classId || '');
        const specialty = String(b.specialty || '');
        const teacherId = b.teacherId ? String(b.teacherId) : null;

        await runInTransaction(db, async () => {
          await assignTeacherWithPsRule(db, { classId, specialty, teacherId });
        });

        sendJson(res, 200, { ok: true });
        return;
      }

      // --- إدارة حسابات أولياء الأمور ---
      if (pathname === '/api/admin/parents' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const fullName = String(b.fullName || '').trim();
        const email = String(b.email || '').trim().toLowerCase();
        const password = String(b.password || '');
        const childId = String(b.childId || '').trim();

        if (!fullName || !email || !email.includes('@') || password.length < 6 || !childId) {
          throw new HttpError(
            400,
            'يرجى إدخال اسم ولي الأمر، بريد إلكتروني صحيح، كلمة مرور (6 أحرف على الأقل)، والطفل المرتبط.'
          );
        }

        const child = await db.get('SELECT id FROM children WHERE id = ?', childId);
        if (!child) throw new HttpError(404, 'ملف الطفل المحدد غير موجود.');

        const created = await runInTransaction(db, async () => {
          const existing = await db.get('SELECT id, role FROM users WHERE LOWER(email) = ?', email);
          let parentId;
          if (existing) {
            if (existing.role !== 'parent') {
              throw new HttpError(400, 'هذا البريد الإلكتروني مرتبط بحساب مربية أو إدارة.');
            }
            parentId = existing.id;
            await db.run(
              'UPDATE users SET full_name = ?, password_hash = ?, is_active = TRUE WHERE id = ?'
            , fullName, hashPassword(password), parentId);
          } else {
            parentId = uid('usr');
            await db.run(
              `INSERT INTO users (id, email, username, password_hash, full_name, role)
               VALUES (?, ?, ?, ?, ?, 'parent')`
            , parentId, email, email, hashPassword(password), fullName);
          }

          await db.run(
            'INSERT INTO parent_child_relationships (parent_id, child_id) VALUES (?, ?) ON CONFLICT (parent_id, child_id) DO NOTHING'
          , parentId, childId);

          return { id: parentId, fullName, email, childId };
        });

        sendJson(res, 201, created);
        return;
      }

      const parentMatch = pathname.match(/^\/api\/admin\/parents\/([^/]+)$/);
      if (parentMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = parentMatch[1];
        const b = await readJsonBody(req);
        const existing = await db.get("SELECT * FROM users WHERE id = ? AND role = 'parent'", id);
        if (!existing) throw new HttpError(404, 'حساب ولي الأمر غير موجود.');

        const fullName = String(b.fullName ?? existing.full_name).trim();
        const emailRaw = normalizeLoginIdentifier(b.email ?? existing.email ?? '');
        const email = emailRaw && emailRaw.includes('@') ? emailRaw : null;
        const username = normalizeLoginIdentifier(b.username ?? '') || email || existing.username;
        const isActive =
          b.isActive !== undefined ? Boolean(b.isActive) : Boolean(existing.is_active);

        const dupParent = await db.get(
          'SELECT id FROM users WHERE id != ? AND ((email IS NOT NULL AND LOWER(email) = ?) OR LOWER(username) = ?)',
          id,
          email || '__none__',
          username || '__none__'
        );
        if (dupParent) {
          throw new HttpError(400, 'اسم المستخدم أو البريد الإلكتروني مستعمل مسبقاً لحساب آخر.');
        }

        await runInTransaction(db, async () => {
          await db.run(
            'UPDATE users SET full_name = ?, email = ?, username = ?, is_active = ? WHERE id = ?'
          , fullName, email, username, isActive, id);

          if (!isActive) {
            await db.run('DELETE FROM sessions WHERE user_id = ?', id);
          }

          if (b.password && String(b.password).trim().length >= 5) {
            await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(b.password).trim()),
              id);
            await db.run('DELETE FROM sessions WHERE user_id = ?', id);
          }

          if (Array.isArray(b.childIds)) {
            await db.run('DELETE FROM parent_child_relationships WHERE parent_id = ?', id);
            const insSql =
              'INSERT INTO parent_child_relationships (parent_id, child_id) VALUES (?, ?) ON CONFLICT (parent_id, child_id) DO NOTHING';
            for (const cid of b.childIds) {
              await db.run(insSql, id, String(cid));
            }
          }
        });

        sendJson(res, 200, { ok: true });
        return;
      }

      // --- إدارة السنوات والفترات الدراسية ---
      if (pathname === '/api/admin/school-years' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const label = String(b.label || '').trim();
        if (!label) throw new HttpError(400, 'يرجى تحديد اسم السنة الدراسية.');
        const id = uid('sy');
        await runInTransaction(db, async () => {
          if (b.makeActive) {
            await db.run('UPDATE school_years SET is_active = FALSE');
          }
          await db.run('INSERT INTO school_years (id, label, is_active) VALUES (?, ?, ?)', id,
            label,
            Boolean(b.makeActive));

          const insPSql =
            'INSERT INTO periods (id, school_year_id, code, name_fr, name_ar, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, TRUE)';
          await db.run(insPSql, uid('per'), id, 'P1', 'Première période', 'الفترة الأولى – Première période', 1);
          await db.run(insPSql, uid('per'), id, 'P2', 'Deuxième période', 'الفترة الثانية – Deuxième période', 2);
        });
        sendJson(res, 201, { id, label });
        return;
      }

      const syActivateMatch = pathname.match(/^\/api\/admin\/school-years\/([^/]+)\/activate$/);
      if (syActivateMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = syActivateMatch[1];
        await runInTransaction(db, async () => {
          await db.run('UPDATE school_years SET is_active = FALSE');
          await db.run('UPDATE school_years SET is_active = TRUE WHERE id = ?', id);
        });
        sendJson(res, 200, { ok: true });
        return;
      }

      const periodMatch = pathname.match(/^\/api\/admin\/periods\/([^/]+)$/);
      if (periodMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = periodMatch[1];
        const b = await readJsonBody(req);
        await db.run(
          'UPDATE periods SET name_fr = COALESCE(?, name_fr), name_ar = COALESCE(?, name_ar), is_active = COALESCE(?, is_active) WHERE id = ?'
        , b.nameFr ? String(b.nameFr).trim() : null,
          b.nameAr ? String(b.nameAr).trim() : null,
          b.isActive !== undefined ? Boolean(b.isActive) : null,
          id);
        sendJson(res, 200, { ok: true });
        return;
      }

      // =========================================================================
      // إدارة المرجع التربوي المفصل (المجالات الرئيسية، الفرعية، والمهارات)
      // =========================================================================

      // --- 1. المجالات الرئيسية (Main Domains) ---
      if (pathname === '/api/admin/domains' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const specialty = String(b.specialty || '');
        const titleAr = String(b.titleAr || '').trim();
        const titleFr = String(b.titleFr || titleAr).trim();
        const descriptionAr = String(b.descriptionAr || '').trim();
        const scaleType = ['skill_3', 'value_2', 'quran_3'].includes(b.scaleType)
          ? b.scaleType
          : 'skill_3';
        if (!VALID_SPECIALTIES.includes(specialty) || !titleAr) {
          throw new HttpError(400, 'يرجى تحديد التخصص وعنوان المجال الرئيسي.');
        }
        const maxOrd = (await db.get(
            'SELECT COALESCE(MAX(sort_order), 0) AS m FROM assessment_domains WHERE specialty = ? AND is_archived = FALSE'
          , specialty)).m;
        const id = uid('dom');
        await db.run(
          `INSERT INTO assessment_domains
           (id, specialty, title_ar, title_fr, description_ar, scale_type, sort_order, is_active, is_archived)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)`
        , id, specialty, titleAr, titleFr, descriptionAr, scaleType, maxOrd + 1);
        sendJson(res, 201, { id });
        return;
      }

      const domainReorderMatch = pathname.match(/^\/api\/admin\/domains\/([^/]+)\/reorder$/);
      if (domainReorderMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = domainReorderMatch[1];
        const b = await readJsonBody(req);
        const dir = b.direction === 'up' ? 'up' : 'down';
        const cur = await db.get('SELECT id, specialty, sort_order FROM assessment_domains WHERE id = ?', id);
        if (!cur) throw new HttpError(404, 'المجال غير موجود.');

        const list = await db.all(
            'SELECT id, sort_order FROM assessment_domains WHERE specialty = ? AND is_archived = FALSE ORDER BY sort_order ASC, id ASC'
          , cur.specialty);
        const idx = list.findIndex((x) => x.id === id);
        const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
        if (idx !== -1 && swapIdx >= 0 && swapIdx < list.length) {
          await runInTransaction(db, async () => {
            for (let i = 0; i < list.length; i++) {
              const item = list[i];
              let ord = i + 1;
              if (i === idx) ord = swapIdx + 1;
              else if (i === swapIdx) ord = idx + 1;
              await db.run('UPDATE assessment_domains SET sort_order = ? WHERE id = ?', ord,
                item.id);
            }
          });
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      const domainMatch = pathname.match(/^\/api\/admin\/domains\/([^/]+)$/);
      if (domainMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = domainMatch[1];
        const b = await readJsonBody(req);
        const existing = await db.get('SELECT * FROM assessment_domains WHERE id = ?', id);
        if (!existing) throw new HttpError(404, 'المجال غير موجود.');

        const specialty =
          b.specialty && VALID_SPECIALTIES.includes(b.specialty)
            ? b.specialty
            : existing.specialty;
        const scaleType =
          b.scaleType && ['skill_3', 'value_2', 'quran_3'].includes(b.scaleType)
            ? b.scaleType
            : existing.scale_type;

        await db.run(
          `UPDATE assessment_domains
           SET specialty = ?,
               title_ar = ?,
               title_fr = ?,
               description_ar = ?,
               scale_type = ?,
               is_active = ?
           WHERE id = ?`
        , specialty,
          b.titleAr !== undefined ? String(b.titleAr).trim() : existing.title_ar,
          b.titleFr !== undefined ? String(b.titleFr).trim() : existing.title_fr,
          b.descriptionAr !== undefined
            ? String(b.descriptionAr).trim()
            : existing.description_ar,
          scaleType,
          b.isActive !== undefined ? Boolean(b.isActive) : Boolean(existing.is_active),
          id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (domainMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        const id = domainMatch[1];
        const usedCount = (await db.get(
            `SELECT COUNT(*) AS c
             FROM assessment_results ar
             JOIN skills s ON s.id = ar.skill_id
             WHERE s.domain_id = ?`
          , id)).c;

        if (usedCount > 0) {
          await runInTransaction(db, async () => {
            await db.run(
              'UPDATE skills SET is_active = FALSE, is_archived = TRUE WHERE domain_id = ?'
            , id);
            await db.run(
              'UPDATE assessment_subdomains SET is_active = FALSE, is_archived = TRUE WHERE domain_id = ?'
            , id);
            await db.run(
              'UPDATE assessment_domains SET is_active = FALSE, is_archived = TRUE WHERE id = ?'
            , id);
          });
          sendJson(res, 200, { ok: true, archived: true });
        } else {
          await runInTransaction(db, async () => {
            await db.run('DELETE FROM skills WHERE domain_id = ?', id);
            await db.run('DELETE FROM assessment_subdomains WHERE domain_id = ?', id);
            await db.run('DELETE FROM assessment_domains WHERE id = ?', id);
          });
          sendJson(res, 200, { ok: true, archived: false });
        }
        return;
      }

      // --- 2. المجالات الفرعية (Subdomains) ---
      if (pathname === '/api/admin/subdomains' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const domainId = String(b.domainId || '').trim();
        const titleAr = String(b.titleAr || '').trim();
        const titleFr = String(b.titleFr || '').trim();
        const descriptionAr = String(b.descriptionAr || '').trim();

        if (!domainId || !titleAr) {
          throw new HttpError(400, 'يرجى تحديد المجال الرئيسي وعنوان المجال الفرعي.');
        }
        const dom = await db.get('SELECT id FROM assessment_domains WHERE id = ?', domainId);
        if (!dom) throw new HttpError(404, 'المجال الرئيسي المحدد غير موجود.');

        const maxOrd = (await db.get(
            'SELECT COALESCE(MAX(sort_order), 0) AS m FROM assessment_subdomains WHERE domain_id = ? AND is_archived = FALSE'
          , domainId)).m;
        const id = uid('sub');
        await db.run(
          `INSERT INTO assessment_subdomains
           (id, domain_id, title_ar, title_fr, description_ar, sort_order, is_active, is_archived)
           VALUES (?, ?, ?, ?, ?, ?, 1, 0)`
        , id, domainId, titleAr, titleFr, descriptionAr, maxOrd + 1);
        sendJson(res, 201, { id });
        return;
      }

      const subReorderMatch = pathname.match(/^\/api\/admin\/subdomains\/([^/]+)\/reorder$/);
      if (subReorderMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = subReorderMatch[1];
        const b = await readJsonBody(req);
        const dir = b.direction === 'up' ? 'up' : 'down';
        const cur = await db.get('SELECT id, domain_id FROM assessment_subdomains WHERE id = ?', id);
        if (!cur) throw new HttpError(404, 'المجال الفرعي غير موجود.');

        const list = await db.all(
            'SELECT id FROM assessment_subdomains WHERE domain_id = ? AND is_archived = FALSE ORDER BY sort_order ASC, id ASC'
          , cur.domain_id);
        const idx = list.findIndex((x) => x.id === id);
        const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
        if (idx !== -1 && swapIdx >= 0 && swapIdx < list.length) {
          await runInTransaction(db, async () => {
            for (let i = 0; i < list.length; i++) {
              const item = list[i];
              let ord = i + 1;
              if (i === idx) ord = swapIdx + 1;
              else if (i === swapIdx) ord = idx + 1;
              await db.run('UPDATE assessment_subdomains SET sort_order = ? WHERE id = ?', ord,
                item.id);
            }
          });
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      const subMatch = pathname.match(/^\/api\/admin\/subdomains\/([^/]+)$/);
      if (subMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = subMatch[1];
        const b = await readJsonBody(req);
        const existing = await db.get('SELECT * FROM assessment_subdomains WHERE id = ?', id);
        if (!existing) throw new HttpError(404, 'المجال الفرعي غير موجود.');

        await db.run(
          `UPDATE assessment_subdomains
           SET domain_id = ?,
               title_ar = ?,
               title_fr = ?,
               description_ar = ?,
               is_active = ?
           WHERE id = ?`
        , b.domainId ? String(b.domainId) : existing.domain_id,
          b.titleAr !== undefined ? String(b.titleAr).trim() : existing.title_ar,
          b.titleFr !== undefined ? String(b.titleFr).trim() : existing.title_fr,
          b.descriptionAr !== undefined
            ? String(b.descriptionAr).trim()
            : existing.description_ar,
          b.isActive !== undefined ? Boolean(b.isActive) : Boolean(existing.is_active),
          id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (subMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        const id = subMatch[1];
        const usedCount = (await db.get(
            `SELECT COUNT(*) AS c
             FROM assessment_results ar
             JOIN skills s ON s.id = ar.skill_id
             WHERE s.subdomain_id = ?`
          , id)).c;

        if (usedCount > 0) {
          await runInTransaction(db, async () => {
            await db.run(
              'UPDATE skills SET is_active = FALSE, is_archived = TRUE WHERE subdomain_id = ?'
            , id);
            await db.run(
              'UPDATE assessment_subdomains SET is_active = FALSE, is_archived = TRUE WHERE id = ?'
            , id);
          });
          sendJson(res, 200, { ok: true, archived: true });
        } else {
          await runInTransaction(db, async () => {
            await db.run('DELETE FROM skills WHERE subdomain_id = ?', id);
            await db.run('DELETE FROM assessment_subdomains WHERE id = ?', id);
          });
          sendJson(res, 200, { ok: true, archived: false });
        }
        return;
      }

      // --- 3. المهارات المحددة والسور والأدعية (Skills) ---
      if (pathname === '/api/admin/skills' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const { idToCode, codeToId, allCodes } = await getLevelMaps(db);

        let domainId = String(b.domainId || '').trim();
        let subdomainId = b.subdomainId ? String(b.subdomainId).trim() : null;
        const titleAr = String(b.titleAr || '').trim();
        const titleFr = String(b.titleFr || '').trim();
        const descriptionAr = String(b.descriptionAr || '').trim();
        const supportTipAr = String(b.supportTipAr || '').trim();

        if (subdomainId && !domainId) {
          const sd = await db.get('SELECT domain_id FROM assessment_subdomains WHERE id = ?', subdomainId);
          if (sd) domainId = sd.domain_id;
        }

        if (!domainId || !titleAr) {
          throw new HttpError(400, 'يرجى تحديد المجال وعنوان المهارة.');
        }
        const dom = await db.get('SELECT id FROM assessment_domains WHERE id = ?', domainId);
        if (!dom) throw new HttpError(404, 'المجال المحدد غير موجود.');

        // إذا لم يُحدد مجال فرعي، نربط المهارة بأول مجال فرعي نشط أو ننشئ مجالاً فرعياً عاماً داخل المجال
        if (!subdomainId) {
          const firstSub = await db.get(
              'SELECT id FROM assessment_subdomains WHERE domain_id = ? AND is_archived = FALSE ORDER BY sort_order ASC LIMIT 1'
            , domainId);
          if (firstSub) {
            subdomainId = firstSub.id;
          } else {
            subdomainId = uid('sub');
            await db.run(
              `INSERT INTO assessment_subdomains (id, domain_id, title_ar, title_fr, description_ar, sort_order, is_active, is_archived)
               VALUES (?, ?, 'المهارات المقررة', 'Compétences programmées', '', 1, 1, 0)`
            , subdomainId, domainId);
          }
        }

        // منع تكرار نفس المهارة مرتين داخل نفس المجال
        const dupSkill = await db.get(
            'SELECT id FROM skills WHERE domain_id = ? AND is_archived = FALSE AND TRIM(title_ar) = ?'
          , domainId, titleAr);
        if (dupSkill) {
          throw new HttpError(400, 'هذه المهارة مسجلة مسبقاً في هذا المجال (يُمنع تكرار المهارة).');
        }

        const targetLevels = normalizeIncomingTargetLevels(b, idToCode, allCodes);
        const singleLevelId =
          targetLevels.length === 1 ? codeToId.get(targetLevels[0]) || null : null;

        const maxOrd = (await db.get(
            "SELECT COALESCE(MAX(sort_order), 0) AS m FROM skills WHERE domain_id = ? AND COALESCE(subdomain_id, '') = COALESCE(?, '') AND is_archived = FALSE"
          , domainId, subdomainId)).m;

        const id = uid('sk');
        await db.run(
          `INSERT INTO skills
           (id, domain_id, subdomain_id, level_id, levels_json, title_ar, title_fr, description_ar, support_tip_ar, sort_order, is_active, is_archived)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`
        , id,
          domainId,
          subdomainId,
          singleLevelId,
          JSON.stringify(targetLevels),
          titleAr,
          titleFr,
          descriptionAr,
          supportTipAr,
          maxOrd + 1);
        sendJson(res, 201, { id });
        return;
      }

      const skillReorderMatch = pathname.match(/^\/api\/admin\/skills\/([^/]+)\/reorder$/);
      if (skillReorderMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = skillReorderMatch[1];
        const b = await readJsonBody(req);
        const dir = b.direction === 'up' ? 'up' : 'down';
        const cur = await db.get('SELECT id, domain_id, subdomain_id FROM skills WHERE id = ?', id);
        if (!cur) throw new HttpError(404, 'المهارة غير موجودة.');

        const list = await db.all(
            `SELECT id FROM skills
             WHERE domain_id = ? AND COALESCE(subdomain_id, '') = COALESCE(?, '') AND is_archived = FALSE
             ORDER BY sort_order ASC, id ASC`
          , cur.domain_id, cur.subdomain_id);

        const idx = list.findIndex((x) => x.id === id);
        const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
        if (idx !== -1 && swapIdx >= 0 && swapIdx < list.length) {
          await runInTransaction(db, async () => {
            for (let i = 0; i < list.length; i++) {
              const item = list[i];
              let ord = i + 1;
              if (i === idx) ord = swapIdx + 1;
              else if (i === swapIdx) ord = idx + 1;
              await db.run('UPDATE skills SET sort_order = ? WHERE id = ?', ord, item.id);
            }
          });
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      const skillMatch = pathname.match(/^\/api\/admin\/skills\/([^/]+)$/);
      if (skillMatch && method === 'PUT') {
        await requireRole(req, 'admin');
        const id = skillMatch[1];
        const b = await readJsonBody(req);
        const existing = await db.get('SELECT * FROM skills WHERE id = ?', id);
        if (!existing) throw new HttpError(404, 'المهارة غير موجودة.');

        const { idToCode, codeToId, allCodes } = await getLevelMaps(db);
        const targetLevels =
          b.targetLevels !== undefined || b.levelId !== undefined
            ? normalizeIncomingTargetLevels(b, idToCode, allCodes)
            : parseSkillTargetLevels(existing, idToCode, allCodes);

        const singleLevelId =
          targetLevels.length === 1 ? codeToId.get(targetLevels[0]) || null : null;

        const nextTitleAr =
          b.titleAr !== undefined ? String(b.titleAr).trim() : existing.title_ar;
        const nextDomainId = b.domainId ? String(b.domainId) : existing.domain_id;
        const nextSubdomainId =
          b.subdomainId !== undefined
            ? b.subdomainId
              ? String(b.subdomainId)
              : null
            : existing.subdomain_id;

        if (!nextTitleAr) throw new HttpError(400, 'عنوان المهارة لا يمكن أن يكون فارغاً.');

        const dup = await db.get(
            'SELECT id FROM skills WHERE domain_id = ? AND id != ? AND is_archived = FALSE AND TRIM(title_ar) = ?'
          , nextDomainId, id, nextTitleAr);
        if (dup) {
          throw new HttpError(400, 'يوجد عنصر آخر بنفس الاسم في هذا المجال.');
        }

        await db.run(
          `UPDATE skills
           SET domain_id = ?,
               subdomain_id = ?,
               level_id = ?,
               levels_json = ?,
               title_ar = ?,
               title_fr = ?,
               description_ar = ?,
               support_tip_ar = ?,
               is_active = ?
           WHERE id = ?`
        , nextDomainId,
          nextSubdomainId,
          singleLevelId,
          JSON.stringify(targetLevels),
          nextTitleAr,
          b.titleFr !== undefined ? String(b.titleFr).trim() : existing.title_fr,
          b.descriptionAr !== undefined
            ? String(b.descriptionAr).trim()
            : existing.description_ar,
          b.supportTipAr !== undefined
            ? String(b.supportTipAr).trim()
            : existing.support_tip_ar,
          b.isActive !== undefined ? Boolean(b.isActive) : Boolean(existing.is_active),
          id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (skillMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        const id = skillMatch[1];
        // حماية صارمة للتاريخ التربوي للطفل: إذا كانت المهارة مقوّمة سابقاً نؤرشفها ولا نحذف نتائج الأطفال
        const usedCount = (await db.get('SELECT COUNT(*) AS c FROM assessment_results WHERE skill_id = ?', id)).c;
        if (usedCount > 0) {
          await db.run('UPDATE skills SET is_active = FALSE, is_archived = TRUE WHERE id = ?', id);
          sendJson(res, 200, {
            ok: true,
            archived: true,
            message: 'تم إخفاء المهارة من القوائم الجديدة مع الاحتفاظ بنتائج التقويمات السابقة للأطفال.',
          });
        } else {
          await db.run('DELETE FROM skills WHERE id = ?', id);
          sendJson(res, 200, { ok: true, archived: false });
        }
        return;
      }

      // =========================================================================
      // 3. واجهة المربية / الأستاذ (/api/teacher/*) — صلاحيات صارمة وتدرج مستويات
      // =========================================================================
      if (pathname === '/api/teacher/workspace' && method === 'GET') {
        const { row: user } = await requireRole(req, 'teacher');
        const activeYear = await getActiveSchoolYear();
        const { idToCode, allCodes } = await getLevelMaps(db);

        const periods = (await db.all(
            "SELECT * FROM periods WHERE school_year_id = ? AND is_active = TRUE AND code != 'P3' ORDER BY sort_order ASC"
          , activeYear.id))
          .map((p) => ({
            id: p.id,
            code: p.code,
            nameFr: p.name_fr,
            nameAr: p.name_ar,
          }));

        const assignments = (await db.all(
            `SELECT ta.class_id, ta.specialty, c.code AS class_code, c.name AS class_name,
                    l.id AS level_id, l.code AS level_code, l.name_fr AS level_name_fr, l.name_ar AS level_name_ar
             FROM teacher_assignments ta
             JOIN classes c ON c.id = ta.class_id
             JOIN levels l ON l.id = c.level_id
             WHERE ta.teacher_id = ?
             ORDER BY l.sort_order ASC, c.code ASC`
          , user.id))
          .map((a) => ({
            classId: a.class_id,
            classCode: a.class_code,
            className: a.class_name,
            levelId: a.level_id,
            levelCode: a.level_code,
            levelNameFr: a.level_name_fr,
            levelNameAr: a.level_name_ar,
            specialty: a.specialty,
          }))
          .filter((a) => isTeacherAuthorizedForSpecialty(user, a.specialty, a.levelCode));

        const assignedClassIds = [...new Set(assignments.map((a) => a.classId))];
        const assignedSpecialties = [...new Set(assignments.map((a) => a.specialty))];

        let children = [];
        if (assignedClassIds.length > 0) {
          const placeholders = assignedClassIds.map(() => '?').join(',');
          children = (await db.all(
              `SELECT ch.id, ch.full_name, ch.photo_url, ch.class_id,
                      ch.massar_code, ch.birth_date, ch.gender, ch.birth_place,
                      c.code AS class_code, c.name AS class_name,
                      l.id AS level_id, l.code AS level_code, l.name_fr AS level_name_fr, l.name_ar AS level_name_ar
               FROM children ch
               JOIN classes c ON c.id = ch.class_id
               JOIN levels l ON l.id = c.level_id
               WHERE ch.class_id IN (${placeholders})
               ORDER BY l.sort_order ASC, c.code ASC, ch.full_name ASC`
            , ...assignedClassIds))
            .map((ch) => ({
              id: ch.id,
              fullName: ch.full_name,
              photoUrl: ch.photo_url,
              massarCode: ch.massar_code || '',
              birthDate: ch.birth_date || null,
              gender: ch.gender || '',
              birthPlace: ch.birth_place || '',
              classId: ch.class_id,
              classCode: ch.class_code,
              className: ch.class_name,
              levelId: ch.level_id,
              levelCode: ch.level_code,
              levelNameFr: ch.level_name_fr,
              levelNameAr: ch.level_name_ar,
              allowedSpecialties: assignments
                .filter((a) => a.classId === ch.class_id)
                .map((a) => a.specialty),
            }));
        }

        let domains = [];
        if (assignedSpecialties.length > 0) {
          const spPlaceholders = assignedSpecialties.map(() => '?').join(',');
          const domRows = await db.all(
              `SELECT * FROM assessment_domains
               WHERE is_active = TRUE AND is_archived = FALSE AND specialty IN (${spPlaceholders})
               ORDER BY sort_order ASC`
            , ...assignedSpecialties);

          const subSql =
            'SELECT * FROM assessment_subdomains WHERE domain_id = ? AND is_active = TRUE AND is_archived = FALSE ORDER BY sort_order ASC';
          const skillSql =
            'SELECT * FROM skills WHERE domain_id = ? AND is_active = TRUE AND is_archived = FALSE ORDER BY sort_order ASC';

          for (const d of domRows) {
            const subRows = await db.all(subSql, d.id);
            const activeSubIds = new Set(subRows.map((sr) => sr.id));
            const allDomSkills = (await db.all(skillSql, d.id))
              .filter((s) => !s.subdomain_id || activeSubIds.has(s.subdomain_id))
              .map((s) => ({
                id: s.id,
                domainId: s.domain_id,
                subdomainId: s.subdomain_id || null,
                levelId: s.level_id || null,
                targetLevels: parseSkillTargetLevels(s, idToCode, allCodes),
                titleAr: s.title_ar,
                titleFr: s.title_fr || '',
                descriptionAr: s.description_ar || '',
                supportTipAr: s.support_tip_ar || '',
                sortOrder: s.sort_order,
                isActive: true,
              }));

            const subdomains = subRows.map((sr) => ({
              id: sr.id,
              domainId: sr.domain_id,
              titleAr: sr.title_ar,
              titleFr: sr.title_fr || '',
              descriptionAr: sr.description_ar || '',
              sortOrder: sr.sort_order,
              isActive: true,
              skills: allDomSkills.filter((sk) => sk.subdomainId === sr.id),
            }));

            const orphanSkills = allDomSkills.filter((sk) => !sk.subdomainId);
            if (orphanSkills.length > 0) {
              subdomains.push({
                id: `sub_general_${d.id}`,
                domainId: d.id,
                titleAr: 'مهارات المجال',
                titleFr: 'Compétences du domaine',
                descriptionAr: '',
                sortOrder: subdomains.length + 1,
                isActive: true,
                skills: orphanSkills,
              });
            }

            domains.push({
              id: d.id,
              specialty: d.specialty,
              titleAr: d.title_ar,
              titleFr: d.title_fr,
              descriptionAr: d.description_ar || '',
              scaleType: d.scale_type,
              sortOrder: d.sort_order,
              isActive: true,
              subdomains,
              skills: allDomSkills,
            });
          }
        }

        const savedAssessments =
          assignedClassIds.length > 0 && assignedSpecialties.length > 0
            ? (await db.all(
                  `SELECT a.id, a.child_id, a.period_id, a.specialty, a.updated_at,
                          a.validation_status, a.validated_at, a.submitted_at, a.version,
                          (SELECT COUNT(*) FROM assessment_results ar WHERE ar.assessment_id = a.id) AS count
                   FROM assessments a
                   JOIN teacher_assignments ta
                     ON ta.class_id = a.class_id AND ta.specialty = a.specialty AND ta.teacher_id = ?
                   WHERE a.school_year_id = ?`
                , user.id, activeYear.id))
                .map((r) => ({
                  id: r.id,
                  childId: r.child_id,
                  periodId: r.period_id,
                  specialty: r.specialty,
                  updatedAt: r.updated_at,
                  validationStatus: r.validation_status || 'draft',
                  validatedAt: r.validated_at || null,
                  submittedAt: r.submitted_at || null,
                  version: r.version ?? 1,
                  evaluatedCount: r.count,
                }))
            : [];

        const weakSkillsSummary =
          assignedClassIds.length > 0 && assignedSpecialties.length > 0
            ? (
                await db.all(
                  `SELECT a.class_id, a.period_id, a.specialty, ar.skill_id,
                          COALESCE(NULLIF(s.title_ar, ''), ar.skill_title_snapshot) AS skill_title,
                          COALESCE(NULLIF(d.title_ar, ''), ar.domain_title_snapshot) AS domain_title,
                          COUNT(*) AS cnt
                   FROM assessment_results ar
                   JOIN assessments a ON a.id = ar.assessment_id
                   JOIN teacher_assignments ta
                     ON ta.class_id = a.class_id AND ta.specialty = a.specialty AND ta.teacher_id = ?
                   LEFT JOIN skills s ON s.id = ar.skill_id
                   LEFT JOIN assessment_domains d ON d.id = s.domain_id
                   WHERE a.school_year_id = ? AND ar.status = 'not_acquired'
                   GROUP BY a.class_id, a.period_id, a.specialty, ar.skill_id,
                            COALESCE(NULLIF(s.title_ar, ''), ar.skill_title_snapshot),
                            COALESCE(NULLIF(d.title_ar, ''), ar.domain_title_snapshot)
                   ORDER BY cnt DESC
                   LIMIT 30`,
                  user.id,
                  activeYear.id
                )
              ).map((r) => ({
                classId: r.class_id,
                periodId: r.period_id,
                specialty: r.specialty,
                skillId: r.skill_id,
                skillTitle: r.skill_title || '',
                domainTitle: r.domain_title || '',
                notAcquiredCount: Number(r.cnt || 0),
              }))
            : [];

        const teachingMasterySummary =
          assignedClassIds.length > 0 && assignedSpecialties.length > 0
            ? (
                await db.all(
                  `SELECT a.class_id, a.period_id, a.specialty,
                          COUNT(*) AS total_eval,
                          SUM(CASE WHEN ar.status = 'acquired' THEN 1 ELSE 0 END) AS acquired_cnt,
                          SUM(CASE WHEN ar.status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_cnt,
                          SUM(CASE WHEN ar.status = 'not_acquired' THEN 1 ELSE 0 END) AS not_acquired_cnt
                   FROM assessment_results ar
                   JOIN assessments a ON a.id = ar.assessment_id
                   JOIN teacher_assignments ta
                     ON ta.class_id = a.class_id AND ta.specialty = a.specialty AND ta.teacher_id = ?
                   WHERE a.school_year_id = ? AND ar.status != 'not_evaluated'
                   GROUP BY a.class_id, a.period_id, a.specialty`,
                  user.id,
                  activeYear.id
                )
              ).map((r) => ({
                classId: r.class_id,
                periodId: r.period_id,
                specialty: r.specialty,
                totalEvaluated: Number(r.total_eval || 0),
                acquiredCount: Number(r.acquired_cnt || 0),
                inProgressCount: Number(r.in_progress_cnt || 0),
                notAcquiredCount: Number(r.not_acquired_cnt || 0),
              }))
            : [];

        sendJson(res, 200, {
          teacher: sanitizeUser(user),
          activeSchoolYear: {
            id: activeYear.id,
            label: activeYear.label,
          },
          periods,
          assignments,
          children,
          domains,
          savedAssessments,
          weakSkillsSummary,
          teachingMasterySummary,
        });
        return;
      }

      if (pathname === '/api/teacher/assessments' && method === 'GET') {
        const { row: user } = await requireRole(req, 'teacher', 'admin');
        const childId = url.searchParams.get('childId') || '';
        const periodId = url.searchParams.get('periodId') || '';
        const specialty = url.searchParams.get('specialty') || '';

        if (!childId || !periodId || !VALID_SPECIALTIES.includes(specialty)) {
          throw new HttpError(400, 'معلمات التقويم غير مكتملة.');
        }

        const child = await db.get(
            `SELECT ch.id, ch.class_id, l.code AS level_code
             FROM children ch
             JOIN classes c ON c.id = ch.class_id
             JOIN levels l ON l.id = c.level_id
             WHERE ch.id = ?`
          , childId);
        if (!child) throw new HttpError(404, 'الطفل غير مسجل في قاعدة البيانات.');

        if (user.role === 'teacher') {
          if (!isTeacherAuthorizedForSpecialty(user, specialty, child.level_code)) {
            throw new HttpError(
              403,
              'غير مصرح لك بالاطلاع على تخصص غير مسجل في حسابك.'
            );
          }
          const allowed = await db.get(
              'SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? AND specialty = ?'
            , user.id, child.class_id, specialty);
          if (!allowed) {
            throw new HttpError(
              403,
              'غير مصرح لك بالاطلاع على تقويم هذا القسم أو هذا التخصص.'
            );
          }
        }

        if (user.role === 'teacher') {
          await logActivity(db, {
            userId: user.id,
            role: 'teacher',
            eventType: 'assessment_started',
            childId,
            periodId,
            specialty,
          });
        }

        const activeYear = await getActiveSchoolYear();
        const assessment = await db.get(
            `SELECT * FROM assessments
             WHERE child_id = ? AND school_year_id = ? AND period_id = ? AND specialty = ?`
          , childId, activeYear.id, periodId, specialty);

        const formProgress = await computeSafeTeacherFormProgress(db, {
          childId,
          classId: child.class_id,
          levelCode: child.level_code,
          schoolYearId: activeYear.id,
          periodId,
          specialty,
        });
        const absenceSummary = await buildChildAbsenceSummary(db, childId);

        if (!assessment) {
          sendJson(res, 200, { assessment: null, results: {}, formProgress, absenceSummary });
          return;
        }

        const rows = await db.all('SELECT skill_id, status FROM assessment_results WHERE assessment_id = ?', assessment.id);
        const results = {};
        for (const r of rows) {
          results[r.skill_id] = r.status;
        }

        sendJson(res, 200, {
          assessment: {
            id: assessment.id,
            childId: assessment.child_id,
            periodId: assessment.period_id,
            specialty: assessment.specialty,
            generalNotes: assessment.general_notes,
            difficulties: assessment.difficulties,
            supportNeeded: assessment.support_needed,
            recommendations: assessment.recommendations,
            shareWithParent: Boolean(assessment.share_with_parent),
            validationStatus: assessment.validation_status || 'draft',
            validatedAt: assessment.validated_at || null,
            submittedAt: assessment.submitted_at || null,
            version: assessment.version ?? 1,
            updatedAt: assessment.updated_at,
            teacherSignatureDataUrl: assessment.teacher_signature_data_url || null,
            teacherSignedAt: assessment.teacher_signed_at || null,
            teacherSignedBy: assessment.teacher_signed_by || null,
          },
          results,
          formProgress,
          absenceSummary,
        });
        return;
      }

      // حفظ أو مسح التوقيع الإلكتروني للمربية أو الأستاذ (مربوط بحسابه الشخصي فقط دون السماح بالإنابة)
      const teacherSigMatch = pathname.match(/^\/api\/teacher\/assessments\/([^/]+)\/signature$/);
      if (teacherSigMatch && method === 'POST') {
        const { row: user } = await requireRole(req, 'teacher');
        const assessmentId = teacherSigMatch[1];
        const existing = await db.get(
          `SELECT a.*, l.code AS level_code
           FROM assessments a
           JOIN levels l ON l.id = a.level_id
           WHERE a.id = ?`,
          assessmentId
        );
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        if (
          ['submitted', 'under_review', 'validated', 'sent_to_parent', 'viewed_by_parent'].includes(
            existing.validation_status
          )
        ) {
          throw new HttpError(
            403,
            'لا يمكن تعديل التوقيع الإلكتروني بعد إرسال الاستمارة إلى الإدارة.'
          );
        }
        if (!isTeacherAuthorizedForSpecialty(user, existing.specialty, existing.level_code)) {
          throw new HttpError(403, 'لا يمكنك التوقيع على تخصص غير مسند لحسابك.');
        }
        const allowed = await db.get(
          'SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? AND specialty = ?',
          user.id,
          existing.class_id,
          existing.specialty
        );
        if (!allowed) {
          throw new HttpError(
            403,
            'لا يمكنك التوقيع نيابة عن مربية أو أستاذ آخر أو خارج أقسامك المسندة.'
          );
        }
        if (existing.teacher_id && existing.teacher_id !== user.id) {
          throw new HttpError(
            403,
            'لا يمكن التوقيع نيابة عن شخص آخر — يجب على كل مربية أو أستاذ التوقيع بحسابه الخاص.'
          );
        }

        const b = await readJsonBody(req);
        const signatureDataUrl = validateSignatureDataUrl(b.signatureDataUrl);
        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;

        await db.run(
          `UPDATE assessments
           SET teacher_signature_data_url = ?,
               teacher_signed_at = ?,
               teacher_signed_by = ?,
               updated_at = ?,
               version = ?
           WHERE id = ?`,
          signatureDataUrl,
          now,
          user.id,
          now,
          nextVersion,
          assessmentId
        );

        await logActivity(db, {
          userId: user.id,
          role: 'teacher',
          eventType: 'assessment_signed',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId, signedAt: now },
        });

        const formProgress = await computeSafeTeacherFormProgress(db, {
          childId: existing.child_id,
          classId: existing.class_id,
          levelCode: existing.level_code,
          schoolYearId: existing.school_year_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
        });

        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          teacherSignatureDataUrl: signatureDataUrl,
          teacherSignedAt: now,
          teacherSignedBy: user.id,
          version: nextVersion,
          formProgress,
        });
        return;
      }

      if (teacherSigMatch && method === 'DELETE') {
        const { row: user } = await requireRole(req, 'teacher');
        const assessmentId = teacherSigMatch[1];
        const existing = await db.get(
          `SELECT a.*, l.code AS level_code
           FROM assessments a
           JOIN levels l ON l.id = a.level_id
           WHERE a.id = ?`,
          assessmentId
        );
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        if (
          ['submitted', 'under_review', 'validated', 'sent_to_parent', 'viewed_by_parent'].includes(
            existing.validation_status
          )
        ) {
          throw new HttpError(
            403,
            'لا يمكن مسح التوقيع الإلكتروني بعد إرسال الاستمارة إلى الإدارة.'
          );
        }
        if (existing.teacher_id && existing.teacher_id !== user.id) {
          throw new HttpError(403, 'لا يمكنك مسح توقيع مستخدم آخر.');
        }
        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;
        await db.run(
          `UPDATE assessments
           SET teacher_signature_data_url = NULL,
               teacher_signed_at = NULL,
               teacher_signed_by = NULL,
               updated_at = ?,
               version = ?
           WHERE id = ?`,
          now,
          nextVersion,
          assessmentId
        );
        const formProgress = await computeSafeTeacherFormProgress(db, {
          childId: existing.child_id,
          classId: existing.class_id,
          levelCode: existing.level_code,
          schoolYearId: existing.school_year_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
        });
        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          version: nextVersion,
          formProgress,
        });
        return;
      }

      // إرسال الاستمارة للمصادقة من طرف المربية (submitted)
      const teacherSubmitMatch = pathname.match(/^\/api\/teacher\/assessments\/([^/]+)\/submit$/);
      if (teacherSubmitMatch && method === 'POST') {
        const { row: user } = await requireRole(req, 'teacher', 'admin');
        const assessmentId = teacherSubmitMatch[1];
        const existing = await db.get(
          `SELECT a.*, l.code AS level_code
           FROM assessments a
           JOIN levels l ON l.id = a.level_id
           WHERE a.id = ?`,
          assessmentId
        );
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        if (user.role === 'teacher') {
          if (
            ['submitted', 'under_review', 'validated', 'sent_to_parent', 'viewed_by_parent'].includes(
              existing.validation_status
            )
          ) {
            throw new HttpError(
              403,
              'لا يمكن للمربية حذف الاستمارة بعد حفظها وإرسالها نهائياً — تبقى صلاحية الحذف لدى الإدارة فقط.'
            );
          }
          if (!isTeacherAuthorizedForSpecialty(user, existing.specialty, existing.level_code)) {
            throw new HttpError(403, 'غير مصرح لك بالمصادقة على هذا التخصص.');
          }
          const allowed = await db.get(
            'SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? AND specialty = ?',
            user.id,
            existing.class_id,
            existing.specialty
          );
          if (!allowed) {
            throw new HttpError(403, 'غير مصرح لك بتعديل استمارة خارج أقسامك المسندة.');
          }
          if (['validated', 'sent_to_parent', 'viewed_by_parent'].includes(existing.validation_status)) {
            throw new HttpError(403, 'الاستمارة مصادق عليها أو مرسلة بالفعل من طرف الإدارة.');
          }
          if (!existing.teacher_signature_data_url || existing.teacher_signed_by !== user.id) {
            throw new HttpError(
              400,
              'لا يمكن إرسال الاستمارة إلى الإدارة قبل إضافة وتأكيد توقيعك الإلكتروني.'
            );
          }
        }
        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;
        await db.run(
          `UPDATE assessments
           SET validation_status = 'submitted', submitted_at = ?, updated_at = ?, version = ?
           WHERE id = ?`,
          now,
          now,
          nextVersion,
          assessmentId
        );
        await logActivity(db, {
          userId: user.id,
          role: user.role,
          eventType: 'assessment_submitted',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId, version: nextVersion },
        });
        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          validationStatus: 'submitted',
          submittedAt: now,
          version: nextVersion,
        });
        return;
      }

      // مصادقة المربية على الاستمارة بعد اكتمال جميع الأجزاء المطلوبة (100%) وإرسالها للإدارة
      const teacherValidateMatch = pathname.match(/^\/api\/teacher\/assessments\/([^/]+)\/validate$/);
      if (teacherValidateMatch && method === 'POST') {
        const { row: user } = await requireRole(req, 'teacher', 'admin');
        const assessmentId = teacherValidateMatch[1];
        const existing = await db.get(
          `SELECT a.*, l.code AS level_code
           FROM assessments a
           JOIN levels l ON l.id = a.level_id
           WHERE a.id = ?`,
          assessmentId
        );
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        if (user.role === 'teacher') {
          if (
            ['submitted', 'under_review', 'validated', 'sent_to_parent', 'viewed_by_parent'].includes(
              existing.validation_status
            )
          ) {
            throw new HttpError(
              403,
              'لا يمكن للمربية حذف الاستمارة بعد حفظها وإرسالها نهائياً — تبقى صلاحية الحذف لدى الإدارة فقط.'
            );
          }
          if (!isTeacherAuthorizedForSpecialty(user, existing.specialty, existing.level_code)) {
            throw new HttpError(403, 'غير مصرح لك بالمصادقة على هذا التخصص.');
          }
          const allowed = await db.get(
            'SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? AND specialty = ?',
            user.id,
            existing.class_id,
            existing.specialty
          );
          if (!allowed) {
            throw new HttpError(403, 'غير مصرح لك بالمصادقة على استمارة خارج أقسامك المسندة.');
          }
          if (['validated', 'sent_to_parent', 'viewed_by_parent'].includes(existing.validation_status)) {
            throw new HttpError(409, 'الاستمارة مصادق عليها أو مرسلة بالفعل من طرف الإدارة.');
          }
        }

        const formProgress = await computeSafeTeacherFormProgress(db, {
          childId: existing.child_id,
          classId: existing.class_id,
          levelCode: existing.level_code,
          schoolYearId: existing.school_year_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
        });
        if (!formProgress.isFormComplete || formProgress.formCompletionPercent < 100) {
          throw new HttpError(
            400,
            `لا يمكن المصادقة على الاستمارة قبل اكتمال جميع الأجزاء المطلوبة من طرف جميع المربيات والأساتذة (نسبة الاكتمال الحالية: ${formProgress.formCompletionPercent}% — ${formProgress.completedPartsCount}/${formProgress.totalAssignedParts} أجزاء مكتملة).`
          );
        }
        if (
          user.role === 'teacher' &&
          (!existing.teacher_signature_data_url || existing.teacher_signed_by !== user.id)
        ) {
          throw new HttpError(
            400,
            'لا يمكن المصادقة أو الإرسال إلى الإدارة قبل إضافة وتأكيد توقيعك الإلكتروني.'
          );
        }
        if (!formProgress.allRequiredSignaturesComplete) {
          const missingNames = (formProgress.unsignedParts || [])
            .map((p) => `${p.specialty}${p.teacherName ? ` (${p.teacherName})` : ''}`)
            .join('، ');
          throw new HttpError(
            400,
            `لا يمكن إرسال الاستمارة المكتملة إلى الإدارة قبل استكمال جميع التوقيعات الإلكترونية المطلوبة (ينقص توقيع: ${missingNames}).`
          );
        }

        const now = new Date().toISOString();
        const nextVersion = Number(existing.version || 1) + 1;
        await db.run(
          `UPDATE assessments
           SET validation_status = 'submitted', submitted_at = COALESCE(submitted_at, ?), updated_at = ?, version = ?
           WHERE id = ?`,
          now,
          now,
          nextVersion,
          assessmentId
        );
        await logActivity(db, {
          userId: user.id,
          role: user.role,
          eventType: 'assessment_teacher_validated',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId, version: nextVersion, formCompletionPercent: 100 },
        });
        sendJson(res, 200, {
          ok: true,
          id: assessmentId,
          validationStatus: 'submitted',
          submittedAt: now,
          version: nextVersion,
          formProgress,
        });
        return;
      }

      // حذف نهائي للاستمارة من قاعدة البيانات (للمربية المخوّلة أو الإدارة فقط) مع تنظيف النتائج المرتبطة دون سجلات يتيمة
      const teacherDelMatch = pathname.match(/^\/api\/teacher\/assessments\/([^/]+)$/);
      if (teacherDelMatch && method === 'DELETE') {
        const { row: user } = await requireRole(req, 'teacher', 'admin');
        const assessmentId = teacherDelMatch[1];
        const existing = await db.get(
          `SELECT a.*, l.code AS level_code
           FROM assessments a
           JOIN levels l ON l.id = a.level_id
           WHERE a.id = ?`,
          assessmentId
        );
        if (!existing) throw new HttpError(404, 'الاستمارة غير موجودة.');
        if (user.role === 'teacher') {
          if (
            ['submitted', 'under_review', 'validated', 'sent_to_parent', 'viewed_by_parent'].includes(
              existing.validation_status
            )
          ) {
            throw new HttpError(
              403,
              'لا يمكن للمربية حذف الاستمارة بعد حفظها وإرسالها نهائياً — تبقى صلاحية الحذف لدى الإدارة فقط.'
            );
          }
          if (!isTeacherAuthorizedForSpecialty(user, existing.specialty, existing.level_code)) {
            throw new HttpError(403, 'غير مصرح لك بحذف استمارة خارج تخصصك.');
          }
          const allowed = await db.get(
            'SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? AND specialty = ?',
            user.id,
            existing.class_id,
            existing.specialty
          );
          if (!allowed) {
            throw new HttpError(403, 'غير مصرح لك بحذف استمارة خارج أقسامك المسندة.');
          }
        }
        await runInTransaction(db, async () => {
          await db.run('DELETE FROM assessment_results WHERE assessment_id = ?', assessmentId);
          await db.run('DELETE FROM assessments WHERE id = ?', assessmentId);
        });
        await logActivity(db, {
          userId: user.id,
          role: user.role,
          eventType: 'assessment_deleted',
          childId: existing.child_id,
          periodId: existing.period_id,
          specialty: existing.specialty,
          metadata: { assessmentId },
        });
        sendJson(res, 200, { ok: true, deletedId: assessmentId });
        return;
      }

      if (pathname === '/api/teacher/assessments' && method === 'POST') {
        const { row: user } = await requireRole(req, 'teacher', 'admin');
        const b = await readJsonBody(req);
        const childId = String(b.childId || '').trim();
        const periodId = String(b.periodId || '').trim();
        const specialty = String(b.specialty || '').trim();
        const resultsObj = b.results && typeof b.results === 'object' ? b.results : {};

        if (!childId || !periodId || !VALID_SPECIALTIES.includes(specialty)) {
          throw new HttpError(400, 'يرجى اختيار الطفل والفترة الدراسية والتخصص.');
        }

        const child = await db.get(
            `SELECT ch.id, ch.full_name, ch.class_id, c.code AS class_code, c.level_id, l.code AS level_code
             FROM children ch
             JOIN classes c ON c.id = ch.class_id
             JOIN levels l ON l.id = c.level_id
             WHERE ch.id = ?`
          , childId);

        if (!child) {
          throw new HttpError(404, 'الطفل المحدد غير مسجل في قاعدة البيانات.');
        }

        if (user.role === 'teacher') {
          if (!isTeacherAuthorizedForSpecialty(user, specialty, child.level_code)) {
            throw new HttpError(
              403,
              'غير مصرح لك بتقييم تخصص غير مسجل في حسابك.'
            );
          }
          const allowed = await db.get(
              'SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? AND specialty = ?'
            , user.id, child.class_id, specialty);
          if (!allowed) {
            throw new HttpError(
              403,
              'غير مصرح لك بتسجيل تقويم خارج الأقسام أو التخصصات المسندة إليك.'
            );
          }
        }

        const activeYear = await getActiveSchoolYear();
        const period = await db.get("SELECT id FROM periods WHERE id = ? AND school_year_id = ? AND is_active = TRUE AND code != 'P3'", periodId, activeYear.id);
        if (!period) {
          throw new HttpError(400, 'الفترة الدراسية غير مفعّلة أو غير مرتبطة بالسنة الدراسية النشطة.');
        }

        const { idToCode, allCodes } = await getLevelMaps(db);
        const candidateSkills = await db.all(
            `SELECT s.*, d.scale_type, d.title_ar AS domain_title_ar,
                    COALESCE(sd.title_ar, '') AS subdomain_title_ar
             FROM skills s
             JOIN assessment_domains d ON d.id = s.domain_id
             LEFT JOIN assessment_subdomains sd ON sd.id = s.subdomain_id
             WHERE d.specialty = ? AND d.is_active = TRUE AND d.is_archived = FALSE
               AND s.is_active = TRUE AND s.is_archived = FALSE
               AND (s.subdomain_id IS NULL OR (sd.is_active = TRUE AND sd.is_archived = FALSE))`
          , specialty);

        const validSkillMap = new Map();
        for (const sRow of candidateSkills) {
          const targetLevels = parseSkillTargetLevels(sRow, idToCode, allCodes);
          if (targetLevels.includes(child.level_code)) {
            validSkillMap.set(sRow.id, sRow);
          }
        }

        const entries = Object.entries(resultsObj);
        for (const [skillId, status] of entries) {
          const meta = validSkillMap.get(skillId);
          if (!meta) {
            throw new HttpError(
              400,
              'تتضمن الاستمارة مهارة غير مناسبة للمستوى الدراسي للطفل أو غير تابعة لهذا التخصص.'
            );
          }
          if (!VALID_STATUSES.includes(status)) {
            throw new HttpError(400, 'قيمة التقويم المختارة غير معتمدة.');
          }
          if (status === 'not_evaluated' && meta.scale_type !== 'domain_4') {
            throw new HttpError(
              400,
              'خيار «غير مقوّم / Non évalué» مخصص للمجالات التربوية الثمانية فقط.'
            );
          }
          if (meta.scale_type === 'value_2' && status === 'in_progress') {
            throw new HttpError(
              400,
              'هذا العنصر يقبل فقط (مكتسب) أو (غير مكتسب).'
            );
          }
        }

        const saved = await runInTransaction(db, async () => {
          const now = new Date().toISOString();
          const existing = await db.get(
              `SELECT id, validation_status, version, teacher_signature_data_url, teacher_signed_at, teacher_signed_by
               FROM assessments
               WHERE child_id = ? AND school_year_id = ? AND period_id = ? AND specialty = ?`
            , childId, activeYear.id, periodId, specialty);

          const generalNotes = String(b.generalNotes || '').trim();
          const difficulties = String(b.difficulties || '').trim();
          const supportNeeded = String(b.supportNeeded || '').trim();
          const recommendations = String(b.recommendations || '').trim();
          const shareWithParent = b.shareWithParent !== false;
          const isAutoSave = Boolean(b.isAutoSave);
          const submitNow = !isAutoSave && Boolean(b.submitForValidation || b.validationStatus === 'submitted');
          const expectedVersion =
            b.expectedVersion !== undefined && b.expectedVersion !== null
              ? Number(b.expectedVersion)
              : null;

          let nextSigDataUrl = existing?.teacher_signature_data_url || null;
          let nextSignedAt = existing?.teacher_signed_at || null;
          let nextSignedBy = existing?.teacher_signed_by || null;

          if (b.signatureDataUrl && user.role === 'teacher') {
            nextSigDataUrl = validateSignatureDataUrl(b.signatureDataUrl);
            nextSignedAt = now;
            nextSignedBy = user.id;
          }

          if (submitNow && user.role === 'teacher') {
            if (!nextSigDataUrl || nextSignedBy !== user.id) {
              throw new HttpError(
                400,
                'لا يمكن إرسال الاستمارة إلى الإدارة قبل إضافة وتأكيد توقيعك الإلكتروني.'
              );
            }
          }

          let assessmentId;
          let nextStatus = submitNow ? 'submitted' : 'draft';
          let nextVersion = 1;

          if (existing) {
            if (b.createOnly === true && !isAutoSave) {
              throw new HttpError(409, 'هذا التلميذ تم اختياره مسبقاً');
            }
            if (
              user.role === 'teacher' &&
              ['submitted', 'under_review', 'validated', 'sent_to_parent', 'viewed_by_parent'].includes(
                existing.validation_status
              )
            ) {
              throw new HttpError(
                403,
                'تم إرسال هذه الاستمارة ولا يمكن تعديلها إلا بعد إعادة فتحها من طرف الإدارة.'
              );
            }
            const currentVersion = Number(existing.version || 1);
            if (expectedVersion !== null && expectedVersion !== currentVersion) {
              throw new HttpError(
                409,
                'تم تعديل هذه الاستمارة من طرف مستخدم آخر قبل الحفظ. يرجى تحديث الصفحة لعرض أحدث نسخة.'
              );
            }
            assessmentId = existing.id;
            nextVersion = currentVersion + 1;
            if (!submitNow && existing.validation_status === 'reopened') {
              nextStatus = 'reopened';
            }
            if (
              user.role === 'admin' &&
              ['validated', 'sent_to_parent', 'viewed_by_parent'].includes(existing.validation_status) &&
              !b.validationStatus
            ) {
              nextStatus = existing.validation_status;
            }
            await db.run(
              `UPDATE assessments
               SET teacher_id = ?, teacher_name_snapshot = ?, class_id = ?, level_id = ?,
                   general_notes = ?, difficulties = ?, support_needed = ?,
                   recommendations = ?, share_with_parent = ?,
                   validation_status = ?, submitted_at = COALESCE(?, submitted_at),
                   teacher_signature_data_url = ?, teacher_signed_at = ?, teacher_signed_by = ?,
                   version = ?, updated_at = ?
               WHERE id = ?`
            , user.id,
              user.full_name || '',
              child.class_id,
              child.level_id,
              generalNotes,
              difficulties,
              supportNeeded,
              recommendations,
              shareWithParent,
              nextStatus,
              submitNow ? now : null,
              nextSigDataUrl,
              nextSignedAt,
              nextSignedBy,
              nextVersion,
              now,
              assessmentId);
          } else {
            assessmentId = uid('asm');
            await db.run(
              `INSERT INTO assessments
               (id, child_id, teacher_id, teacher_name_snapshot, class_id, level_id, school_year_id, period_id, specialty,
                general_notes, difficulties, support_needed, recommendations, share_with_parent,
                validation_status, submitted_at, teacher_signature_data_url, teacher_signed_at, teacher_signed_by,
                version, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
            , assessmentId,
              childId,
              user.id,
              user.full_name || '',
              child.class_id,
              child.level_id,
              activeYear.id,
              periodId,
              specialty,
              generalNotes,
              difficulties,
              supportNeeded,
              recommendations,
              shareWithParent,
              nextStatus,
              submitNow ? now : null,
              nextSigDataUrl,
              nextSignedAt,
              nextSignedBy,
              now,
              now);
          }

          await db.run('DELETE FROM assessment_results WHERE assessment_id = ?', assessmentId);
          const insResSql = `INSERT INTO assessment_results
             (id, assessment_id, skill_id, status, skill_title_snapshot, skill_desc_snapshot, subdomain_title_snapshot, domain_title_snapshot)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
          for (const [skillId, status] of entries) {
            const meta = validSkillMap.get(skillId);
            await db.run(
              insResSql,
              uid('res'),
              assessmentId,
              skillId,
              status,
              meta.title_ar,
              meta.description_ar || '',
              meta.subdomain_title_ar || '',
              meta.domain_title_ar || ''
            );
          }

          return {
            id: assessmentId,
            updatedAt: now,
            validationStatus: nextStatus,
            version: nextVersion,
            evaluatedCount: entries.length,
            teacherSignatureDataUrl: nextSigDataUrl,
            teacherSignedAt: nextSignedAt,
            teacherSignedBy: nextSignedBy,
          };
        });

        if (user.role === 'teacher' && !b.isAutoSave) {
          await logActivity(db, {
            userId: user.id,
            role: 'teacher',
            eventType: saved.validationStatus === 'submitted' ? 'assessment_submitted' : 'assessment_saved',
            childId,
            periodId,
            specialty,
            metadata: {
              assessmentId: saved.id,
              evaluatedCount: saved.evaluatedCount,
              validationStatus: saved.validationStatus,
            },
          });
          // إشعار فوري للمدير عند تعبئة أو إرسال المربية لاستمارة تقييم طفل
          try {
            const isSub = saved.validationStatus === 'submitted';
            const notifTitle = isSub
              ? `إرسال استمارة تقييم للمراجعة — ${user.full_name}`
              : `تعبئة وحفظ استمارة تقييم — ${user.full_name}`;
            const notifBody = `الطفل: ${child.full_name} (${child.class_code}) • التخصص: ${specialty} • ${saved.evaluatedCount} مهارة مقوَّمة`;
            await db.run(
              `INSERT INTO admin_notifications (id, event_type, actor_user_id, actor_name, title, body, target_tab, entity_id, is_read, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 'results', ?, FALSE, ?)`,
              uid('ntf'),
              isSub ? 'assessment_submitted' : 'assessment_saved',
              user.id,
              user.full_name,
              notifTitle,
              notifBody,
              saved.id,
              new Date().toISOString()
            );
          } catch {
            // non-fatal
          }
        }

        const formProgress = await computeSafeTeacherFormProgress(db, {
          childId,
          classId: child.class_id,
          levelCode: child.level_code,
          schoolYearId: activeYear.id,
          periodId,
          specialty,
        });

        sendJson(res, 200, { ok: true, assessment: saved, formProgress });
        return;
      }

      // =========================================================================
      // 4. واجهة ولي الأمر (/api/parent/*) — تقرير تربوي مفصل وموحد لطفله فقط
      // =========================================================================
      if (pathname === '/api/parent/portal' && method === 'GET') {
        const { row: user } = await requireRole(req, 'parent');

        const schoolYears = (await db.all('SELECT * FROM school_years ORDER BY label DESC'))
          .map((y) => ({ id: y.id, label: y.label, isActive: Boolean(y.is_active) }));

        const requestedYearId = url.searchParams.get('schoolYearId');
        const selectedYear =
          schoolYears.find((y) => y.id === requestedYearId) ||
          schoolYears.find((y) => y.isActive) ||
          schoolYears[0];
        if (!selectedYear) throw new HttpError(500, 'لم يتم تحديد سنة دراسية.');

        const linkedChildren = await db.all(
            `SELECT ch.id, ch.full_name, ch.photo_url, ch.class_id,
                    ch.massar_code, ch.birth_date, ch.gender, ch.birth_place,
                    c.code AS class_code, c.name AS class_name,
                    l.id AS level_id, l.code AS level_code, l.name_fr AS level_name_fr, l.name_ar AS level_name_ar
             FROM parent_child_relationships pcr
             JOIN children ch ON ch.id = pcr.child_id
             JOIN classes c ON c.id = ch.class_id
             JOIN levels l ON l.id = c.level_id
             WHERE pcr.parent_id = ?
             ORDER BY ch.full_name ASC`
          , user.id);

        const requestedChildId = url.searchParams.get('childId');
        if (
          requestedChildId &&
          !linkedChildren.some((c) => c.id === requestedChildId)
        ) {
          throw new HttpError(403, 'غير مصرح لك بالوصول إلى بيانات طفل آخر.');
        }

        const periods = (await db.all(
            "SELECT * FROM periods WHERE school_year_id = ? AND is_active = TRUE AND code != 'P3' ORDER BY sort_order ASC"
          , selectedYear.id))
          .map((p) => ({
            id: p.id,
            schoolYearId: p.school_year_id,
            code: p.code,
            nameFr: p.name_fr,
            nameAr: p.name_ar,
          }));

        if (linkedChildren.length === 0) {
          sendJson(res, 200, {
            institution: await getInstitutionSettings(db),
            schoolYears,
            selectedSchoolYearId: selectedYear.id,
            children: [],
            activeSchoolYear: { id: selectedYear.id, label: selectedYear.label },
            periods,
            selectedChild: null,
            selectedPeriodId: periods[0]?.id || null,
            generalSummary: null,
            contributors: [],
            sections: [],
          });
          return;
        }

        const selectedChild =
          linkedChildren.find((c) => c.id === requestedChildId) || linkedChildren[0];
        const requestedPeriodId = url.searchParams.get('periodId');
        const selectedPeriod =
          periods.find((p) => p.id === requestedPeriodId) || periods[0] || null;

        // تسجيل اطلاع ولي الأمر على الاستمارات المرسلة إليه فقط (دون منحه صلاحية تعديل عامة)
        if (selectedPeriod) {
          if (db.driver === 'postgres') {
            await db.get(
              'SELECT public.mark_assessments_viewed_by_parent(?, ?, ?) AS updated_count',
              selectedChild.id,
              selectedYear.id,
              selectedPeriod.id
            );
          } else {
            await db.run(
              `UPDATE assessments
               SET validation_status = 'viewed_by_parent',
                   viewed_by_parent_at = COALESCE(viewed_by_parent_at, ?)
               WHERE child_id = ? AND school_year_id = ? AND period_id = ?
                 AND validation_status = 'sent_to_parent'`,
              new Date().toISOString(),
              selectedChild.id,
              selectedYear.id,
              selectedPeriod.id
            );
          }
        }

        const reportPayload = await buildChildReportData(db, selectedChild, selectedYear, selectedPeriod, {
          includePrivateNotes: false,
          onlySentToParent: true,
        });

        // تسجيل صامت لاطلاع ولي الأمر على الاستمارة (داخلي وحصري للإدارة فقط)
        await logActivity(db, {
          userId: user.id,
          role: 'parent',
          eventType: 'report_view',
          childId: selectedChild.id,
          periodId: selectedPeriod?.id || null,
        });

        const existingFeedback = selectedPeriod
          ? await db.get(
                `SELECT reaction, comment, updated_at
                 FROM parent_feedback
                 WHERE parent_id = ? AND child_id = ? AND school_year_id = ? AND period_id = ?`
              , user.id, selectedChild.id, selectedYear.id, selectedPeriod.id)
          : null;

        const periodComparison = await buildChildPeriodComparison(
          db,
          selectedChild.id,
          selectedYear.id,
          { onlySentToParent: true }
        );

        // أرشيف الشهادات المرتبطة بكل دورة مُرسلة إلى ولي الأمر (للاحتفاظ بالشهادات السابقة عند صدور دورة جديدة)
        const certificateHistory = [];
        for (const p of periods) {
          if (selectedPeriod && p.id === selectedPeriod.id) {
            if ((reportPayload.certificates || []).length > 0) {
              certificateHistory.push({
                periodId: p.id,
                periodCode: p.code,
                periodNameAr: p.nameAr,
                periodNameFr: p.nameFr,
                schoolYearLabel: selectedYear.label,
                issuedAt: reportPayload.certificates[0]?.issuedAt || null,
                certificates: reportPayload.certificates,
              });
            }
          } else {
            const pReport = await buildChildReportData(db, selectedChild, selectedYear, p, {
              includePrivateNotes: false,
              onlySentToParent: true,
            });
            if ((pReport.certificates || []).length > 0) {
              certificateHistory.push({
                periodId: p.id,
                periodCode: p.code,
                periodNameAr: p.nameAr,
                periodNameFr: p.nameFr,
                schoolYearLabel: selectedYear.label,
                issuedAt: pReport.certificates[0]?.issuedAt || null,
                certificates: pReport.certificates,
              });
            }
          }
        }

        sendJson(res, 200, {
          ...reportPayload,
          certificateHistory,
          periodComparison,
          feedback: existingFeedback
            ? {
                reaction: existingFeedback.reaction,
                comment: existingFeedback.comment,
                updatedAt: existingFeedback.updated_at,
              }
            : null,
          schoolYears,
          selectedSchoolYearId: selectedYear.id,
          children: linkedChildren.map((c) => ({
            id: c.id,
            fullName: c.full_name,
            photoUrl: c.photo_url,
            classCode: c.class_code,
            className: c.class_name,
            levelCode: c.level_code,
            levelNameFr: c.level_name_fr,
            levelNameAr: c.level_name_ar,
            massarCode: c.massar_code || '',
            birthDate: c.birth_date || null,
            gender: c.gender || '',
            birthPlace: c.birth_place || '',
          })),
          activeSchoolYear: { id: selectedYear.id, label: selectedYear.label },
          periods,
          selectedChild: {
            id: selectedChild.id,
            fullName: selectedChild.full_name,
            photoUrl: selectedChild.photo_url,
            classCode: selectedChild.class_code,
            className: selectedChild.class_name,
            levelCode: selectedChild.level_code,
            levelNameFr: selectedChild.level_name_fr,
            levelNameAr: selectedChild.level_name_ar,
            massarCode: selectedChild.massar_code || '',
            birthDate: selectedChild.birth_date || null,
            gender: selectedChild.gender || '',
            birthPlace: selectedChild.birth_place || '',
          },
          selectedPeriodId: selectedPeriod?.id || null,
        });
        return;
      }

      // =========================================================================
      // المساعد الذكي المركزي Sanabel AI (محادثات مؤقتة Ephemeral بدون تخزين رسائل في DB)
      // =========================================================================
      if (pathname === '/api/ai/status' && method === 'GET') {
        const { row: user } = await requireRole(req, 'admin', 'teacher', 'parent');
        const requestedMode = url.searchParams.get('spaceMode') || '';
        const spaceMode = resolveAuthorizedSpaceMode(user.role, requestedMode);
        const settings = await getAiSettings(db);
        const providerInfo = getActiveAiProviderInfo();
        const limitMap = {
          admin: settings.dailyLimitAdmin,
          teacher: settings.dailyLimitTeacher,
          parent: settings.dailyLimitParent,
          child: settings.dailyLimitChild,
        };
        const dailyLimit = limitMap[spaceMode] ?? 30;
        const todayIsoStart = new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
        const usedRow = await db.get(
          `SELECT COUNT(*) AS cnt FROM ai_usage_logs WHERE user_id = ? AND created_at >= ?`,
          user.id,
          todayIsoStart
        );
        const usedToday = Number(usedRow?.cnt || 0);
        const enabledForUser =
          user.role === 'admin'
            ? true
            : settings.isEnabled &&
              (spaceMode === 'teacher'
                ? settings.allowTeacher
                : spaceMode === 'child'
                  ? settings.allowChild
                  : settings.allowParent);

        sendJson(res, 200, {
          enabled: enabledForUser,
          globalEnabled: settings.isEnabled,
          allowChildMode: user.role === 'admin' || (settings.isEnabled && settings.allowChild),
          spaceMode,
          dailyLimit,
          usedToday,
          remainingToday: Math.max(0, dailyLimit - usedToday),
          provider: providerInfo.provider,
          model: providerInfo.model,
          ephemeral: true,
        });
        return;
      }

      if (pathname === '/api/ai/chat' && method === 'POST') {
        const { row: user } = await requireRole(req, 'admin', 'teacher', 'parent');
        const b = await readJsonBody(req);
        const result = await handleSanabelAiChat(db, {
          user,
          requestedSpaceMode: b.spaceMode,
          message: b.message,
          history: b.history,
        });
        sendJson(res, result.status, result.body);
        return;
      }

      if (pathname === '/api/admin/ai/governance' && method === 'GET') {
        await requireRole(req, 'admin');
        const gov = await getAdminAiGovernance(db);
        sendJson(res, 200, gov);
        return;
      }

      if (pathname === '/api/admin/ai/settings' && method === 'PUT') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const cur = await getAiSettings(db);
        const clamp = (val, min, max, fallback) => {
          const n = Number(val);
          if (!Number.isFinite(n)) return fallback;
          return Math.max(min, Math.min(max, Math.round(n)));
        };
        const isEnabled = b.isEnabled !== undefined ? Boolean(b.isEnabled) : cur.isEnabled;
        const allowTeacher = b.allowTeacher !== undefined ? Boolean(b.allowTeacher) : cur.allowTeacher;
        const allowParent = b.allowParent !== undefined ? Boolean(b.allowParent) : cur.allowParent;
        const allowChild = b.allowChild !== undefined ? Boolean(b.allowChild) : cur.allowChild;
        const dailyLimitAdmin = clamp(b.dailyLimitAdmin, 5, 1000, cur.dailyLimitAdmin);
        const dailyLimitTeacher = clamp(b.dailyLimitTeacher, 5, 500, cur.dailyLimitTeacher);
        const dailyLimitParent = clamp(b.dailyLimitParent, 5, 200, cur.dailyLimitParent);
        const dailyLimitChild = clamp(b.dailyLimitChild, 5, 200, cur.dailyLimitChild);
        const retentionDays = clamp(b.retentionDays, 7, 90, cur.retentionDays);

        await db.run(
          `UPDATE ai_settings
           SET is_enabled = ?, allow_teacher = ?, allow_parent = ?, allow_child = ?,
               daily_limit_admin = ?, daily_limit_teacher = ?, daily_limit_parent = ?, daily_limit_child = ?,
               retention_days = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = 1`,
          isEnabled,
          allowTeacher,
          allowParent,
          allowChild,
          dailyLimitAdmin,
          dailyLimitTeacher,
          dailyLimitParent,
          dailyLimitChild,
          retentionDays
        );
        const gov = await getAdminAiGovernance(db);
        sendJson(res, 200, { ok: true, ...gov });
        return;
      }

      // =========================================================================
      // نظام تدبير غياب الأطفال الموحد (المربية + الإدارة)
      // =========================================================================
      if (pathname === '/api/teacher/absences' && method === 'GET') {
        const { row: user } = await requireRole(req, 'teacher');
        const classId = (url.searchParams.get('classId') || '').trim();
        const childId = (url.searchParams.get('childId') || '').trim();
        const fromDate = (url.searchParams.get('from') || '').trim();
        const toDate = (url.searchParams.get('to') || '').trim();

        const assignedClassRows = await db.all(
          'SELECT DISTINCT class_id FROM teacher_assignments WHERE teacher_id = ?',
          user.id
        );
        const assignedClassIds = assignedClassRows.map((r) => r.class_id);
        if (assignedClassIds.length === 0) {
          sendJson(res, 200, { records: [], childrenSummaries: [] });
          return;
        }
        if (classId && !assignedClassIds.includes(classId)) {
          throw new HttpError(403, 'غير مصرح لك بالاطلاع على غياب قسم غير مسند إليك.');
        }

        const placeholders = assignedClassIds.map(() => '?').join(', ');
        const params = [...assignedClassIds];
        let whereSql = `ch.class_id IN (${placeholders})`;
        if (classId) {
          whereSql += ' AND ch.class_id = ?';
          params.push(classId);
        }
        if (childId) {
          whereSql += ' AND ca.child_id = ?';
          params.push(childId);
        }
        if (fromDate) {
          whereSql += ' AND ca.absence_date >= ?';
          params.push(fromDate);
        }
        if (toDate) {
          whereSql += ' AND ca.absence_date <= ?';
          params.push(toDate);
        }

        const rows = await db.all(
          `SELECT ca.id, ca.child_id, ca.absence_date, ca.session_period, ca.week_key, ca.reason, ca.source, ca.created_at,
                  ch.full_name AS child_name, ch.arabic_name, ch.class_id, c.code AS class_code, l.code AS level_code,
                  u.full_name AS recorded_by_name
           FROM child_absences ca
           JOIN children ch ON ch.id = ca.child_id
           JOIN classes c ON c.id = ch.class_id
           JOIN levels l ON l.id = c.level_id
           LEFT JOIN users u ON u.id = ca.recorded_by
           WHERE ${whereSql}
           ORDER BY ca.absence_date DESC, ch.full_name ASC`,
          ...params
        );

        const byChild = new Map();
        for (const r of rows) {
          if (!byChild.has(r.child_id)) byChild.set(r.child_id, []);
          byChild.get(r.child_id).push(r);
        }
        const childrenSummaries = Array.from(byChild.entries()).map(([cid, list]) => {
          const sum = summarizeAbsenceRows(list);
          return {
            childId: cid,
            childName: list[0].child_name,
            arabicName: list[0].arabic_name || null,
            classId: list[0].class_id,
            classCode: list[0].class_code,
            levelCode: list[0].level_code,
            ...sum,
          };
        });

        sendJson(res, 200, {
          records: summarizeAbsenceRows(rows).records,
          childrenSummaries,
        });
        return;
      }

      if (pathname === '/api/teacher/absences' && method === 'POST') {
        const { row: user } = await requireRole(req, 'teacher');
        const b = await readJsonBody(req);
        const childIds = Array.isArray(b.childIds)
          ? b.childIds.map((x) => String(x || '').trim()).filter(Boolean)
          : b.childId
            ? [String(b.childId).trim()]
            : [];
        const absenceDate = String(b.absenceDate || '').trim().slice(0, 10);
        const sessionPeriod = ['morning', 'afternoon', 'full_day'].includes(String(b.sessionPeriod || ''))
          ? String(b.sessionPeriod)
          : 'full_day';
        const reason = String(b.reason || '').trim().slice(0, 500);

        if (childIds.length === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(absenceDate)) {
          throw new HttpError(400, 'يرجى تحديد طفل واحد على الأقل وتاريخ غياب صحيح.');
        }

        const assignedClassRows = await db.all(
          'SELECT DISTINCT class_id FROM teacher_assignments WHERE teacher_id = ?',
          user.id
        );
        const assignedClassSet = new Set(assignedClassRows.map((r) => r.class_id));
        const weekKey = computeIsoWeekKeyServer(absenceDate);
        const now = new Date().toISOString();

        const savedIds = [];
        for (const cid of Array.from(new Set(childIds))) {
          const child = await db.get('SELECT id, class_id FROM children WHERE id = ?', cid);
          if (!child) throw new HttpError(404, 'أحد الأطفال المحددين غير موجود.');
          if (!assignedClassSet.has(child.class_id)) {
            throw new HttpError(403, 'غير مصرح لك بتسجيل غياب طفل من قسم غير مسند إليك.');
          }
          const id = uid('abs');
          await db.run(
            `INSERT INTO child_absences (id, child_id, absence_date, session_period, week_key, reason, source, recorded_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'educator', ?, ?, ?)
             ON CONFLICT (child_id, absence_date, session_period) DO UPDATE SET
               reason = excluded.reason,
               recorded_by = excluded.recorded_by,
               updated_at = excluded.updated_at`,
            id,
            cid,
            absenceDate,
            sessionPeriod,
            weekKey,
            reason,
            user.id,
            now,
            now
          );
          savedIds.push(cid);
        }

        sendJson(res, 200, { ok: true, count: savedIds.length, absenceDate, sessionPeriod, weekKey });
        return;
      }

      const teacherAbsenceDeleteMatch = pathname.match(/^\/api\/teacher\/absences\/([^/]+)$/);
      if (teacherAbsenceDeleteMatch && method === 'DELETE') {
        const { row: user } = await requireRole(req, 'teacher');
        const absId = teacherAbsenceDeleteMatch[1];
        const existing = await db.get(
          `SELECT ca.id, ch.class_id
           FROM child_absences ca
           JOIN children ch ON ch.id = ca.child_id
           WHERE ca.id = ?`,
          absId
        );
        if (!existing) throw new HttpError(404, 'سجل الغياب غير موجود.');
        const allowed = await db.get(
          'SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? LIMIT 1',
          user.id,
          existing.class_id
        );
        if (!allowed) {
          throw new HttpError(403, 'غير مصرح لك بحذف سجل غياب من قسم غير مسند إليك.');
        }
        await db.run('DELETE FROM child_absences WHERE id = ?', absId);
        sendJson(res, 200, { ok: true, deletedId: absId });
        return;
      }

      if (pathname === '/api/admin/absences' && method === 'GET') {
        await requireRole(req, 'admin');
        const classId = (url.searchParams.get('classId') || '').trim();
        const teacherId = (url.searchParams.get('teacherId') || '').trim();
        const fromDate = (url.searchParams.get('from') || '').trim();
        const toDate = (url.searchParams.get('to') || '').trim();
        const search = (url.searchParams.get('search') || '').trim().toLowerCase();

        const params = [];
        const clauses = ['1=1'];
        if (classId) {
          clauses.push('ch.class_id = ?');
          params.push(classId);
        }
        if (teacherId) {
          clauses.push('ch.class_id IN (SELECT DISTINCT class_id FROM teacher_assignments WHERE teacher_id = ?)');
          params.push(teacherId);
        }
        if (fromDate) {
          clauses.push('ca.absence_date >= ?');
          params.push(fromDate);
        }
        if (toDate) {
          clauses.push('ca.absence_date <= ?');
          params.push(toDate);
        }

        const rows = await db.all(
          `SELECT ca.id, ca.child_id, ca.absence_date, ca.session_period, ca.week_key, ca.reason, ca.source, ca.created_at,
                  ch.full_name AS child_name, ch.arabic_name, ch.class_id, c.code AS class_code, l.code AS level_code,
                  u.full_name AS recorded_by_name
           FROM child_absences ca
           JOIN children ch ON ch.id = ca.child_id
           JOIN classes c ON c.id = ch.class_id
           JOIN levels l ON l.id = c.level_id
           LEFT JOIN users u ON u.id = ca.recorded_by
           WHERE ${clauses.join(' AND ')}
           ORDER BY ca.absence_date DESC, ch.full_name ASC`,
          ...params
        );

        const filteredRows = search
          ? rows.filter(
              (r) =>
                String(r.child_name || '').toLowerCase().includes(search) ||
                String(r.arabic_name || '').toLowerCase().includes(search) ||
                String(r.class_code || '').toLowerCase().includes(search)
            )
          : rows;

        const byChild = new Map();
        for (const r of filteredRows) {
          if (!byChild.has(r.child_id)) byChild.set(r.child_id, []);
          byChild.get(r.child_id).push(r);
        }
        const childrenSummaries = Array.from(byChild.entries())
          .map(([cid, list]) => {
            const sum = summarizeAbsenceRows(list);
            return {
              childId: cid,
              childName: list[0].child_name,
              arabicName: list[0].arabic_name || null,
              classId: list[0].class_id,
              classCode: list[0].class_code,
              levelCode: list[0].level_code,
              ...sum,
            };
          })
          .sort((a, b) => b.totalDays - a.totalDays || a.childName.localeCompare(b.childName));

        const totalDaysAll = Math.round(
          childrenSummaries.reduce((acc, c) => acc + c.totalDays, 0) * 10
        ) / 10;

        sendJson(res, 200, {
          stats: {
            totalRecords: filteredRows.length,
            totalDays: totalDaysAll,
            childrenAffected: childrenSummaries.length,
            excelImportedCount: filteredRows.filter((r) => r.source === 'excel_import').length,
            appRecordedCount: filteredRows.filter((r) => r.source !== 'excel_import').length,
          },
          childrenSummaries,
          records: summarizeAbsenceRows(filteredRows).records,
        });
        return;
      }

      if (pathname === '/api/admin/absences' && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const childId = String(b.childId || '').trim();
        const absenceDate = String(b.absenceDate || '').trim().slice(0, 10);
        const sessionPeriod = ['morning', 'afternoon', 'full_day'].includes(String(b.sessionPeriod || ''))
          ? String(b.sessionPeriod)
          : 'full_day';
        const reason = String(b.reason || '').trim().slice(0, 500);

        if (!childId || !/^\d{4}-\d{2}-\d{2}$/.test(absenceDate)) {
          throw new HttpError(400, 'يرجى تحديد الطفل وتاريخ الغياب.');
        }
        const child = await db.get('SELECT id FROM children WHERE id = ?', childId);
        if (!child) throw new HttpError(404, 'الطفل غير موجود.');

        const weekKey = computeIsoWeekKeyServer(absenceDate);
        const now = new Date().toISOString();
        await db.run(
          `INSERT INTO child_absences (id, child_id, absence_date, session_period, week_key, reason, source, recorded_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'admin', ?, ?, ?)
           ON CONFLICT (child_id, absence_date, session_period) DO UPDATE SET
             reason = excluded.reason,
             recorded_by = excluded.recorded_by,
             updated_at = excluded.updated_at`,
          uid('abs'),
          childId,
          absenceDate,
          sessionPeriod,
          weekKey,
          reason,
          adminUser.id,
          now,
          now
        );
        sendJson(res, 200, { ok: true, childId, absenceDate, sessionPeriod, weekKey });
        return;
      }

      const adminAbsenceDeleteMatch = pathname.match(/^\/api\/admin\/absences\/([^/]+)$/);
      if (adminAbsenceDeleteMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        await db.run('DELETE FROM child_absences WHERE id = ?', adminAbsenceDeleteMatch[1]);
        sendJson(res, 200, { ok: true, deletedId: adminAbsenceDeleteMatch[1] });
        return;
      }

      // =========================================================================
      // الجذاذات التربوية وفق الإطار المنهاجي المغربي + إشعارات الإدارة الفورية
      // =========================================================================
      if (pathname === '/api/teacher/lesson-plans' && method === 'GET') {
        const { row: user } = await requireRole(req, 'teacher');
        const rows = await db.all(
          `SELECT lp.*, c.code AS class_code
           FROM lesson_plans lp
           LEFT JOIN classes c ON c.id = lp.class_id
           WHERE lp.teacher_id = ?
           ORDER BY lp.updated_at DESC
           LIMIT 100`,
          user.id
        );
        sendJson(res, 200, {
          lessonPlans: rows.map((r) => ({
            id: r.id,
            teacherId: r.teacher_id,
            teacherName: user.full_name,
            classId: r.class_id || null,
            classCode: r.class_code || null,
            levelCode: r.level_code,
            specialty: r.specialty,
            projectTheme: r.project_theme,
            subTheme: r.sub_theme || '',
            learningDomain: r.learning_domain,
            activityTitle: r.activity_title,
            weekLabel: r.week_label || '',
            durationMinutes: Number(r.duration_minutes || 30),
            objectives: r.objectives || '',
            didacticTools: r.didactic_tools || '',
            phaseObservation: r.phase_observation || '',
            phasePractice: r.phase_practice || '',
            phaseApplication: r.phase_application || '',
            evaluationNotes: r.evaluation_notes || '',
            status: r.status || 'draft',
            adminFeedback: r.admin_feedback || '',
            submittedAt: r.submitted_at || null,
            reviewedAt: r.reviewed_at || null,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          })),
        });
        return;
      }

      if (pathname === '/api/teacher/lesson-plans' && method === 'POST') {
        const { row: user } = await requireRole(req, 'teacher');
        const b = await readJsonBody(req);
        const existingId = b.id ? String(b.id).trim() : null;
        const classId = b.classId ? String(b.classId).trim() : null;
        const levelCode = ['PS', 'MS', 'GS'].includes(String(b.levelCode || '').toUpperCase())
          ? String(b.levelCode).toUpperCase()
          : 'GS';
        const specialty = VALID_SPECIALTIES.includes(String(b.specialty || ''))
          ? String(b.specialty)
          : 'Arabe';
        const projectTheme = String(b.projectTheme || '').trim().slice(0, 180);
        const subTheme = String(b.subTheme || '').trim().slice(0, 180);
        const learningDomain = String(b.learningDomain || '').trim().slice(0, 200);
        const activityTitle = String(b.activityTitle || '').trim().slice(0, 220);
        const weekLabel = String(b.weekLabel || '').trim().slice(0, 80);
        const durationMinutes = Math.max(5, Math.min(180, Number(b.durationMinutes) || 30));
        const objectives = String(b.objectives || '').trim().slice(0, 2000);
        const didacticTools = String(b.didacticTools || '').trim().slice(0, 1200);
        const phaseObservation = String(b.phaseObservation || '').trim().slice(0, 2500);
        const phasePractice = String(b.phasePractice || '').trim().slice(0, 2500);
        const phaseApplication = String(b.phaseApplication || '').trim().slice(0, 2500);
        const evaluationNotes = String(b.evaluationNotes || '').trim().slice(0, 1500);
        const submitToAdmin = Boolean(b.submitToAdmin);

        if (!projectTheme || !learningDomain || !activityTitle) {
          throw new HttpError(400, 'يرجى تحديد المشروع الموضوعاتي والمجال التعلمي وعنوان النشاط.');
        }

        const now = new Date().toISOString();
        const planId = existingId || uid('lpn');
        let nextStatus = submitToAdmin ? 'submitted' : 'draft';

        if (existingId) {
          const existing = await db.get(
            'SELECT * FROM lesson_plans WHERE id = ? AND teacher_id = ?',
            existingId,
            user.id
          );
          if (!existing) throw new HttpError(404, 'الجذاذة غير موجودة.');
          if (existing.status === 'approved') {
            throw new HttpError(403, 'لا يمكن تعديل جذاذة تمت المصادقة عليها من طرف المدير.');
          }
          if (!submitToAdmin && existing.status === 'submitted') {
            nextStatus = 'submitted';
          }
          await db.run(
            `UPDATE lesson_plans
             SET class_id = ?, level_code = ?, specialty = ?, project_theme = ?, sub_theme = ?,
                 learning_domain = ?, activity_title = ?, week_label = ?, duration_minutes = ?,
                 objectives = ?, didactic_tools = ?, phase_observation = ?, phase_practice = ?,
                 phase_application = ?, evaluation_notes = ?, status = ?,
                 submitted_at = COALESCE(?, submitted_at), updated_at = ?
             WHERE id = ? AND teacher_id = ?`,
            classId,
            levelCode,
            specialty,
            projectTheme,
            subTheme,
            learningDomain,
            activityTitle,
            weekLabel,
            durationMinutes,
            objectives,
            didacticTools,
            phaseObservation,
            phasePractice,
            phaseApplication,
            evaluationNotes,
            nextStatus,
            submitToAdmin ? now : null,
            now,
            existingId,
            user.id
          );
        } else {
          await db.run(
            `INSERT INTO lesson_plans
             (id, teacher_id, class_id, level_code, specialty, project_theme, sub_theme, learning_domain,
              activity_title, week_label, duration_minutes, objectives, didactic_tools, phase_observation,
              phase_practice, phase_application, evaluation_notes, status, submitted_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            planId,
            user.id,
            classId,
            levelCode,
            specialty,
            projectTheme,
            subTheme,
            learningDomain,
            activityTitle,
            weekLabel,
            durationMinutes,
            objectives,
            didacticTools,
            phaseObservation,
            phasePractice,
            phaseApplication,
            evaluationNotes,
            nextStatus,
            submitToAdmin ? now : null,
            now,
            now
          );
        }

        if (submitToAdmin) {
          try {
            await db.run(
              `INSERT INTO admin_notifications (id, event_type, actor_user_id, actor_name, title, body, target_tab, entity_id, is_read, created_at)
               VALUES (?, 'lesson_plan_submitted', ?, ?, ?, ?, 'lesson_plans', ?, FALSE, ?)`,
              uid('ntf'),
              user.id,
              user.full_name,
              `جذاذة تربوية جديدة من ${user.full_name}`,
              `${activityTitle} • ${levelCode} • ${learningDomain}`,
              planId,
              now
            );
          } catch {
            // non-fatal
          }
        }

        sendJson(res, existingId ? 200 : 201, {
          ok: true,
          id: planId,
          status: nextStatus,
        });
        return;
      }

      const teacherPlanDelMatch = pathname.match(/^\/api\/teacher\/lesson-plans\/([^/]+)$/);
      if (teacherPlanDelMatch && method === 'DELETE') {
        const { row: user } = await requireRole(req, 'teacher');
        const id = decodeURIComponent(teacherPlanDelMatch[1]);
        const existing = await db.get(
          'SELECT id, status FROM lesson_plans WHERE id = ? AND teacher_id = ?',
          id,
          user.id
        );
        if (!existing) throw new HttpError(404, 'الجذاذة غير موجودة.');
        if (existing.status === 'approved') {
          throw new HttpError(403, 'لا يمكن حذف جذاذة مصادق عليها من طرف الإدارة.');
        }
        await db.run('DELETE FROM lesson_plans WHERE id = ? AND teacher_id = ?', id, user.id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (pathname === '/api/admin/lesson-plans' && method === 'GET') {
        await requireRole(req, 'admin');
        const rows = await db.all(
          `SELECT lp.*, u.full_name AS teacher_name, c.code AS class_code
           FROM lesson_plans lp
           JOIN users u ON u.id = lp.teacher_id
           LEFT JOIN classes c ON c.id = lp.class_id
           WHERE lp.status != 'draft'
           ORDER BY COALESCE(lp.submitted_at, lp.updated_at) DESC
           LIMIT 200`
        );
        sendJson(res, 200, {
          lessonPlans: rows.map((r) => ({
            id: r.id,
            teacherId: r.teacher_id,
            teacherName: r.teacher_name,
            classId: r.class_id || null,
            classCode: r.class_code || null,
            levelCode: r.level_code,
            specialty: r.specialty,
            projectTheme: r.project_theme,
            subTheme: r.sub_theme || '',
            learningDomain: r.learning_domain,
            activityTitle: r.activity_title,
            weekLabel: r.week_label || '',
            durationMinutes: Number(r.duration_minutes || 30),
            objectives: r.objectives || '',
            didacticTools: r.didactic_tools || '',
            phaseObservation: r.phase_observation || '',
            phasePractice: r.phase_practice || '',
            phaseApplication: r.phase_application || '',
            evaluationNotes: r.evaluation_notes || '',
            status: r.status,
            adminFeedback: r.admin_feedback || '',
            submittedAt: r.submitted_at || null,
            reviewedAt: r.reviewed_at || null,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          })),
        });
        return;
      }

      const adminPlanReviewMatch = pathname.match(/^\/api\/admin\/lesson-plans\/([^/]+)\/review$/);
      if (adminPlanReviewMatch && method === 'POST') {
        await requireRole(req, 'admin');
        const id = decodeURIComponent(adminPlanReviewMatch[1]);
        const b = await readJsonBody(req);
        const status = b.status === 'approved' ? 'approved' : 'reviewed';
        const adminFeedback = String(b.adminFeedback || '').trim().slice(0, 1500);
        const now = new Date().toISOString();
        await db.run(
          'UPDATE lesson_plans SET status = ?, admin_feedback = ?, reviewed_at = ?, updated_at = ? WHERE id = ?',
          status,
          adminFeedback,
          now,
          now,
          id
        );
        sendJson(res, 200, { ok: true, status });
        return;
      }

      const adminPlanDelMatch = pathname.match(/^\/api\/admin\/lesson-plans\/([^/]+)$/);
      if (adminPlanDelMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        const id = decodeURIComponent(adminPlanDelMatch[1]);
        await db.run('DELETE FROM lesson_plans WHERE id = ?', id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (pathname === '/api/admin/notifications' && method === 'GET') {
        await requireRole(req, 'admin');
        const rows = await db.all(
          `SELECT * FROM admin_notifications
           ORDER BY created_at DESC
           LIMIT 35`
        );
        const unreadRow = await db.get(
          'SELECT COUNT(*) AS cnt FROM admin_notifications WHERE is_read = FALSE'
        );
        sendJson(res, 200, {
          unreadCount: Number(unreadRow?.cnt || 0),
          notifications: rows.map((r) => ({
            id: r.id,
            eventType: r.event_type,
            actorUserId: r.actor_user_id || null,
            actorName: r.actor_name || '',
            title: r.title,
            body: r.body || '',
            targetTab: r.target_tab || 'results',
            entityId: r.entity_id || null,
            isRead: Boolean(r.is_read),
            createdAt: r.created_at,
          })),
        });
        return;
      }

      if (pathname === '/api/admin/notifications/read' && method === 'POST') {
        await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        if (b.all) {
          await db.run('UPDATE admin_notifications SET is_read = TRUE WHERE is_read = FALSE');
        } else if (b.id) {
          await db.run('UPDATE admin_notifications SET is_read = TRUE WHERE id = ?', String(b.id));
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      // =========================================================================
      // إعلانات وإشعارات المؤسسة (/api/announcements و /api/admin/announcements)
      // =========================================================================
      if (pathname === '/api/announcements' && method === 'GET') {
        const { row: user } = await requireAuth(req);
        const rows = await db.all(
          `SELECT a.*, l.code AS target_level_code, c.code AS target_class_code
           FROM announcements a
           LEFT JOIN levels l ON l.id = a.target_level_id
           LEFT JOIN classes c ON c.id = a.target_class_id
           WHERE a.is_active = TRUE
           ORDER BY CASE WHEN a.priority = 'important' THEN 0 ELSE 1 END, a.created_at DESC
           LIMIT 30`
        );

        let allowedClassIds = new Set();
        let allowedLevelIds = new Set();

        if (user.role === 'parent') {
          const kids = await db.all(
            `SELECT ch.class_id, c.level_id
             FROM parent_child_relationships pcr
             JOIN children ch ON ch.id = pcr.child_id
             JOIN classes c ON c.id = ch.class_id
             WHERE pcr.parent_id = ?`,
            user.id
          );
          for (const k of kids) {
            allowedClassIds.add(k.class_id);
            allowedLevelIds.add(k.level_id);
          }
        } else if (user.role === 'teacher') {
          const asgns = await db.all(
            `SELECT ta.class_id, c.level_id
             FROM teacher_assignments ta
             JOIN classes c ON c.id = ta.class_id
             WHERE ta.teacher_id = ?`,
            user.id
          );
          for (const a of asgns) {
            allowedClassIds.add(a.class_id);
            allowedLevelIds.add(a.level_id);
          }
        }

        const filtered = rows
          .filter((r) => {
            if (user.role === 'admin') return true;
            if (r.target_audience === 'all') return true;
            if (r.target_audience === 'parents') return user.role === 'parent';
            if (r.target_audience === 'teachers') return user.role === 'teacher';
            if (r.target_audience === 'level') {
              return Boolean(r.target_level_id && allowedLevelIds.has(r.target_level_id));
            }
            if (r.target_audience === 'class') {
              return Boolean(r.target_class_id && allowedClassIds.has(r.target_class_id));
            }
            return false;
          })
          .map((r) => ({
            id: r.id,
            title: r.title,
            body: r.body,
            targetAudience: r.target_audience,
            targetLevelId: r.target_level_id || null,
            targetLevelCode: r.target_level_code || null,
            targetClassId: r.target_class_id || null,
            targetClassCode: r.target_class_code || null,
            priority: r.priority || 'normal',
            isActive: Boolean(r.is_active),
            createdAt: r.created_at,
          }));

        sendJson(res, 200, { announcements: filtered });
        return;
      }

      if (pathname === '/api/admin/announcements' && method === 'GET') {
        await requireRole(req, 'admin');
        const rows = await db.all(
          `SELECT a.*, l.code AS target_level_code, c.code AS target_class_code
           FROM announcements a
           LEFT JOIN levels l ON l.id = a.target_level_id
           LEFT JOIN classes c ON c.id = a.target_class_id
           ORDER BY a.created_at DESC
           LIMIT 100`
        );
        sendJson(res, 200, {
          announcements: rows.map((r) => ({
            id: r.id,
            title: r.title,
            body: r.body,
            targetAudience: r.target_audience,
            targetLevelId: r.target_level_id || null,
            targetLevelCode: r.target_level_code || null,
            targetClassId: r.target_class_id || null,
            targetClassCode: r.target_class_code || null,
            priority: r.priority || 'normal',
            isActive: Boolean(r.is_active),
            createdAt: r.created_at,
          })),
        });
        return;
      }

      if (pathname === '/api/admin/announcements' && method === 'POST') {
        const { row: adminUser } = await requireRole(req, 'admin');
        const b = await readJsonBody(req);
        const title = String(b.title || '').trim().slice(0, 160);
        const body = String(b.body || '').trim().slice(0, 2000);
        const targetAudience = ['all', 'parents', 'teachers', 'level', 'class'].includes(
          b.targetAudience
        )
          ? b.targetAudience
          : 'all';
        const targetLevelId =
          targetAudience === 'level' && b.targetLevelId ? String(b.targetLevelId).trim() : null;
        const targetClassId =
          targetAudience === 'class' && b.targetClassId ? String(b.targetClassId).trim() : null;
        const priority = b.priority === 'important' ? 'important' : 'normal';

        if (!title || !body) {
          throw new HttpError(400, 'يرجى إدخال عنوان ونص الإعلان.');
        }
        if (targetAudience === 'level' && !targetLevelId) {
          throw new HttpError(400, 'يرجى اختيار المستوى المستهدف.');
        }
        if (targetAudience === 'class' && !targetClassId) {
          throw new HttpError(400, 'يرجى اختيار القسم المستهدف.');
        }

        const id = uid('ann');
        const now = new Date().toISOString();
        await db.run(
          `INSERT INTO announcements
           (id, title, body, target_audience, target_level_id, target_class_id, priority, is_active, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?)`,
          id,
          title,
          body,
          targetAudience,
          targetLevelId,
          targetClassId,
          priority,
          adminUser.id,
          now
        );
        sendJson(res, 201, {
          ok: true,
          announcement: {
            id,
            title,
            body,
            targetAudience,
            targetLevelId,
            targetClassId,
            priority,
            isActive: true,
            createdAt: now,
          },
        });
        return;
      }

      const annDeleteMatch = pathname.match(/^\/api\/admin\/announcements\/([^/]+)$/);
      if (annDeleteMatch && method === 'DELETE') {
        await requireRole(req, 'admin');
        await db.run('DELETE FROM announcements WHERE id = ?', annDeleteMatch[1]);
        sendJson(res, 200, { ok: true, deletedId: annDeleteMatch[1] });
        return;
      }

      // تفاعل ولي الأمر الاختياري مع استمارة طفله (لا يكشف أي بيانات تتبع)
      if (pathname === '/api/parent/feedback' && method === 'POST') {
        const { row: user } = await requireRole(req, 'parent');
        const b = await readJsonBody(req);
        const childId = String(b.childId || '').trim();
        const schoolYearId = String(b.schoolYearId || '').trim() || (await getActiveSchoolYear()).id;
        const periodId = String(b.periodId || '').trim();
        const reaction = String(b.reaction || '').trim();
        const comment = String(b.comment || '').trim().slice(0, 1000);

        if (!['happy', 'neutral', 'concerned', 'grateful'].includes(reaction)) {
          throw new HttpError(400, 'يرجى اختيار انطباع صالح.');
        }
        if (!childId || !periodId) {
          throw new HttpError(400, 'يرجى تحديد الطفل والفترة الدراسية.');
        }

        const linked = await db.get(
            'SELECT child_id FROM parent_child_relationships WHERE parent_id = ? AND child_id = ?'
          , user.id, childId);
        if (!linked) {
          throw new HttpError(403, 'غير مصرح لك بإرسال تفاعل لطفل غير مرتبط بحسابك.');
        }

        await db.run(
          `INSERT INTO parent_feedback (id, parent_id, child_id, school_year_id, period_id, reaction, comment, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(parent_id, child_id, school_year_id, period_id) DO UPDATE SET
             reaction = excluded.reaction,
             comment = excluded.comment,
             updated_at = CURRENT_TIMESTAMP`
        , uid('fb'), user.id, childId, schoolYearId, periodId, reaction, comment);

        sendJson(res, 200, { ok: true, reaction, comment });
        return;
      }

      sendJson(res, 404, { error: 'نقطة النهاية غير موجودة.' });
      };

      if (preAuth) {
        await db.withUserContext(
          { userId: preAuth.row.id, role: preAuth.row.role },
          handleAuthenticatedOrAuthRoute
        );
      } else {
        await handleAuthenticatedOrAuthRoute();
      }
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, { error: err.message });
        return;
      }
      if (err && typeof err === 'object') {
        if (err.code === '23505') {
          sendJson(res, 400, { error: 'القيمة المدخلة مستعملة مسبقاً ولا يمكن تكرارها.' });
          return;
        }
        if (err.code === '23503') {
          sendJson(res, 400, { error: 'لا يمكن إتمام العملية لارتباط السجل ببيانات أخرى.' });
          return;
        }
        const rawMsg = String(err.message || '');
        if (
          ['ETIMEDOUT', 'ECONNREFUSED', 'ENOTFOUND', 'ECONNRESET', '57P01'].includes(
            String(err.code || '')
          ) ||
          /timeout exceeded when trying to connect|Connection terminated unexpectedly/i.test(rawMsg)
        ) {
          console.error('[SANABEL API DB TRANSIENT ERROR]', sanitizeErrorForLog(err));
          sendJson(res, 503, {
            error: 'تعذّر الاتصال مؤقتاً بخادم قاعدة البيانات. يرجى المحاولة مجدداً بعد لحظات.',
          });
          return;
        }
      }
      console.error('[SANABEL API ERROR]', sanitizeErrorForLog(err));
      sendJson(res, 500, {
        error: 'حدث خطأ غير متوقع في الخادم. يرجى المحاولة مرة أخرى.',
      });
    }
  };
}

export function createSanabelServer(dbOrRaw, options = {}) {
  return http.createServer(createSanabelRequestHandler(dbOrRaw, options));
}
