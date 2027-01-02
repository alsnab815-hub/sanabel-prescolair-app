import { uid } from './ids.mjs';
import { ensureDbClient, parseJsonArray } from './dbClient.mjs';

export async function logActivity(
  dbOrRaw,
  {
    userId,
    role,
    eventType,
    childId = null,
    periodId = null,
    specialty = null,
    metadata = {},
  }
) {
  const db = ensureDbClient(dbOrRaw);
  try {
    await db.run(
      `INSERT INTO activity_logs (id, user_id, role, event_type, child_id, period_id, specialty, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      uid('act'),
      userId,
      role,
      eventType,
      childId,
      periodId,
      specialty,
      JSON.stringify(metadata || {})
    );
  } catch {
    // لا يعطل التسجيل الصامت للنشاط العمليات الأساسية للمستخدم
  }
}

export async function getAlertSettings(dbOrRaw) {
  const db = ensureDbClient(dbOrRaw);
  const row = await db.get('SELECT * FROM alert_settings WHERE id = 1');
  if (!row) {
    return {
      minEvaluatedForAlert: 3,
      supportNotAcquiredMin: 2,
      intensiveNotAcquiredMin: 4,
      urgentNotAcquiredMin: 5,
      urgentNotAcquiredRatio: 0.6,
      classWeaknessRatio: 0.4,
    };
  }
  return {
    minEvaluatedForAlert: row.min_evaluated_for_alert,
    supportNotAcquiredMin: row.support_not_acquired_min,
    intensiveNotAcquiredMin: row.intensive_not_acquired_min,
    urgentNotAcquiredMin: row.urgent_not_acquired_min,
    urgentNotAcquiredRatio: row.urgent_not_acquired_ratio,
    classWeaknessRatio: row.class_weakness_ratio,
    updatedAt: row.updated_at,
  };
}

export async function updateAlertSettings(dbOrRaw, body) {
  const db = ensureDbClient(dbOrRaw);
  const cur = await getAlertSettings(db);
  const clampInt = (v, min, max, fallback) => {
    const n = Number.parseInt(v, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };
  const clampRatio = (v, min, max, fallback) => {
    const n = Number.parseFloat(v);
    if (Number.isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };

  const next = {
    minEvaluatedForAlert: clampInt(body.minEvaluatedForAlert, 1, 20, cur.minEvaluatedForAlert),
    supportNotAcquiredMin: clampInt(body.supportNotAcquiredMin, 1, 20, cur.supportNotAcquiredMin),
    intensiveNotAcquiredMin: clampInt(body.intensiveNotAcquiredMin, 2, 30, cur.intensiveNotAcquiredMin),
    urgentNotAcquiredMin: clampInt(body.urgentNotAcquiredMin, 2, 40, cur.urgentNotAcquiredMin),
    urgentNotAcquiredRatio: clampRatio(body.urgentNotAcquiredRatio, 0.2, 1.0, cur.urgentNotAcquiredRatio),
    classWeaknessRatio: clampRatio(body.classWeaknessRatio, 0.15, 1.0, cur.classWeaknessRatio),
  };

  await db.run(
    `UPDATE alert_settings
     SET min_evaluated_for_alert = ?,
         support_not_acquired_min = ?,
         intensive_not_acquired_min = ?,
         urgent_not_acquired_min = ?,
         urgent_not_acquired_ratio = ?,
         class_weakness_ratio = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = 1`,
    next.minEvaluatedForAlert,
    next.supportNotAcquiredMin,
    next.intensiveNotAcquiredMin,
    next.urgentNotAcquiredMin,
    next.urgentNotAcquiredRatio,
    next.classWeaknessRatio
  );

  return getAlertSettings(db);
}

/**
 * تصنيف أولوية المتابعة التربوية لطفل في مجال محدد وفق معايير الإدارة
 * (دون إصدار إنذار خطير اعتماداً على مهارة واحدة).
 */
function classifyDomainPriority(evaluatedCount, notAcquiredCount, settings) {
  if (evaluatedCount === 0 || notAcquiredCount === 0) {
    return { priority: 'normal', priorityLabelAr: 'متابعة عادية', rank: 0 };
  }
  const ratio = notAcquiredCount / evaluatedCount;
  const enoughContext = evaluatedCount >= settings.minEvaluatedForAlert;

  if (
    enoughContext &&
    (notAcquiredCount >= settings.urgentNotAcquiredMin ||
      (ratio >= settings.urgentNotAcquiredRatio &&
        notAcquiredCount >= settings.supportNotAcquiredMin))
  ) {
    return {
      priority: 'urgent',
      priorityLabelAr: 'حالة تستدعي الانتباه والتدخل التربوي',
      rank: 3,
    };
  }
  if (enoughContext && notAcquiredCount >= settings.intensiveNotAcquiredMin) {
    return {
      priority: 'intensive',
      priorityLabelAr: 'يحتاج إلى متابعة مكثفة',
      rank: 2,
    };
  }
  if (notAcquiredCount >= settings.supportNotAcquiredMin) {
    return {
      priority: 'support',
      priorityLabelAr: 'يحتاج إلى دعم',
      rank: 1,
    };
  }
  return { priority: 'normal', priorityLabelAr: 'متابعة عادية', rank: 0 };
}

/**
 * بناء لوحة القيادة التربوية الذكية + كشف التعثرات الجماعية + قائمة الأطفال الذين يحتاجون إلى متابعة.
 */
export async function buildAdminAnalytics(dbOrRaw, filters = {}) {
  const db = ensureDbClient(dbOrRaw);
  const alertSettings = await getAlertSettings(db);

  const schoolYears = await db.all('SELECT * FROM school_years ORDER BY label DESC');
  const activeYear =
    schoolYears.find((y) => y.id === filters.schoolYearId) ||
    schoolYears.find((y) => y.is_active) ||
    schoolYears[0];
  if (!activeYear) {
    return {
      alertSettings,
      overview: null,
      byLevel: [],
      byClass: [],
      bySpecialty: [],
      byDomain: [],
      collectiveWeaknesses: [],
      followUpList: [],
    };
  }

  const periods = await db.all(
    "SELECT * FROM periods WHERE school_year_id = ? AND is_active = TRUE AND code != 'P3' ORDER BY sort_order ASC",
    activeYear.id
  );

  const selectedPeriodId =
    filters.periodId && filters.periodId !== 'all' ? filters.periodId : null;
  const selectedPeriod = selectedPeriodId
    ? periods.find((p) => p.id === selectedPeriodId) || null
    : null;
  const previousPeriod = selectedPeriod
    ? periods.find((p) => p.sort_order === selectedPeriod.sort_order - 1) || null
    : null;

  // الأطفال المصفّون حسب المستوى / القسم / الطفل
  const allChildren = await db.all(
    `SELECT ch.id, ch.full_name, ch.class_id,
            c.code AS class_code, c.level_id,
            l.code AS level_code, l.name_fr AS level_name_fr
     FROM children ch
     JOIN classes c ON c.id = ch.class_id
     JOIN levels l ON l.id = c.level_id
     ORDER BY l.sort_order ASC, c.code ASC, ch.full_name ASC`
  );

  const filteredChildren = allChildren.filter((ch) => {
    if (filters.levelId && filters.levelId !== 'all' && ch.level_id !== filters.levelId)
      return false;
    if (filters.classId && filters.classId !== 'all' && ch.class_id !== filters.classId)
      return false;
    if (filters.childId && filters.childId !== 'all' && ch.id !== filters.childId)
      return false;
    return true;
  });
  const childIdSet = new Set(filteredChildren.map((c) => c.id));
  const childById = new Map(filteredChildren.map((c) => [c.id, c]));

  // جلب الإسنادات لحساب اكتمال الاستمارات بدقة
  const assignments = await db.all(
    'SELECT class_id, specialty, teacher_id FROM teacher_assignments'
  );
  const assignedByClass = new Map();
  for (const a of assignments) {
    if (!assignedByClass.has(a.class_id)) assignedByClass.set(a.class_id, []);
    assignedByClass.get(a.class_id).push(a);
  }

  // جلب التقييمات والنتائج المقوّمة فعلاً فقط
  const assessParams = [activeYear.id];
  let assessSql = `
    SELECT a.*, u.full_name AS teacher_name, p.code AS period_code, p.name_fr AS period_name_fr
    FROM assessments a
    JOIN users u ON u.id = a.teacher_id
    JOIN periods p ON p.id = a.period_id
    WHERE a.school_year_id = ?
  `;
  if (selectedPeriodId) {
    assessSql += ' AND a.period_id = ?';
    assessParams.push(selectedPeriodId);
  }
  if (filters.specialty && filters.specialty !== 'all') {
    assessSql += ' AND a.specialty = ?';
    assessParams.push(filters.specialty);
  }
  const assessments = (await db.all(assessSql, ...assessParams)).filter((a) =>
    childIdSet.has(a.child_id)
  );

  const resSql = `SELECT ar.skill_id, ar.status,
            COALESCE(NULLIF(s.title_ar, ''), ar.skill_title_snapshot) AS skill_title,
            s.domain_id,
            COALESCE(d.title_ar, ar.domain_title_snapshot) AS domain_title,
            d.specialty AS domain_specialty,
            d.scale_type
     FROM assessment_results ar
     JOIN skills s ON s.id = ar.skill_id
     JOIN assessment_domains d ON d.id = s.domain_id
     WHERE ar.assessment_id = ?`;

  // إحصاءات عامة ومجمّعات
  const evaluatedChildIds = new Set();
  const completedSlotsByChildPeriod = new Map();
  let totalEvaluatedSkills = 0;
  let totalAcquired = 0;
  let totalInProgress = 0;
  let totalNotAcquired = 0;

  const levelMap = new Map();
  const classMap = new Map();
  const specialtyMap = new Map();
  const domainMap = new Map();

  // تجميع حسب (childId, domainId) لتصنيف التنبيهات التربوية
  const childDomainGroups = new Map();
  // تجميع حسب (classId, domainId) لكشف التعثرات الجماعية داخل القسم
  const classDomainGroups = new Map();

  const bump = (map, key, meta, status) => {
    if (!map.has(key)) {
      map.set(key, {
        ...meta,
        evaluated: 0,
        acquired: 0,
        inProgress: 0,
        notAcquired: 0,
      });
    }
    const item = map.get(key);
    item.evaluated++;
    if (status === 'acquired') item.acquired++;
    else if (status === 'in_progress') item.inProgress++;
    else item.notAcquired++;
  };

  for (const a of assessments) {
    const ch = childById.get(a.child_id);
    if (!ch) continue;
    const rows = (await db.all(resSql, a.id)).filter((r) => {
      if (filters.domainId && filters.domainId !== 'all' && r.domain_id !== filters.domainId) {
        return false;
      }
      return true;
    });
    if (rows.length === 0) continue;

    evaluatedChildIds.add(ch.id);
    const cpKey = `${ch.id}::${a.period_id}`;
    if (!completedSlotsByChildPeriod.has(cpKey)) {
      completedSlotsByChildPeriod.set(cpKey, new Set());
    }
    completedSlotsByChildPeriod.get(cpKey).add(a.specialty);

    for (const r of rows) {
      totalEvaluatedSkills++;
      if (r.status === 'acquired') totalAcquired++;
      else if (r.status === 'in_progress') totalInProgress++;
      else totalNotAcquired++;

      bump(levelMap, ch.level_code, { code: ch.level_code, name: ch.level_name_fr }, r.status);
      bump(classMap, ch.class_code, { classId: ch.class_id, code: ch.class_code, levelCode: ch.level_code }, r.status);
      bump(specialtyMap, a.specialty, { specialty: a.specialty }, r.status);
      bump(
        domainMap,
        r.domain_id,
        { domainId: r.domain_id, title: r.domain_title, specialty: a.specialty },
        r.status
      );

      // تتبع (الطفل + المجال)
      const cdKey = `${ch.id}::${r.domain_id}`;
      if (!childDomainGroups.has(cdKey)) {
        childDomainGroups.set(cdKey, {
          child: ch,
          specialty: a.specialty,
          domainId: r.domain_id,
          domainTitle: r.domain_title,
          teacherName: a.teacher_name,
          lastAssessmentDate: a.updated_at,
          evaluatedCount: 0,
          acquiredCount: 0,
          inProgressCount: 0,
          notAcquiredCount: 0,
          unacquiredSkills: [],
        });
      }
      const cd = childDomainGroups.get(cdKey);
      cd.evaluatedCount++;
      if (r.status === 'acquired') cd.acquiredCount++;
      else if (r.status === 'in_progress') cd.inProgressCount++;
      else {
        cd.notAcquiredCount++;
        if (!cd.unacquiredSkills.includes(r.skill_title)) {
          cd.unacquiredSkills.push(r.skill_title);
        }
      }
      if (a.updated_at > cd.lastAssessmentDate) {
        cd.lastAssessmentDate = a.updated_at;
        cd.teacherName = a.teacher_name;
      }

      // تتبع (القسم + المجال) لكشف التعثرات الجماعية
      const cldKey = `${ch.class_id}::${r.domain_id}`;
      if (!classDomainGroups.has(cldKey)) {
        classDomainGroups.set(cldKey, {
          classId: ch.class_id,
          classCode: ch.class_code,
          levelCode: ch.level_code,
          specialty: a.specialty,
          domainId: r.domain_id,
          domainTitle: r.domain_title,
          evaluatedChildren: new Set(),
          strugglingChildren: new Map(),
          skillFailCounts: new Map(),
        });
      }
      const cld = classDomainGroups.get(cldKey);
      cld.evaluatedChildren.add(ch.id);
      if (r.status === 'not_acquired') {
        if (!cld.strugglingChildren.has(ch.id)) {
          cld.strugglingChildren.set(ch.id, {
            childId: ch.id,
            childName: ch.full_name,
            skills: [],
          });
        }
        const entry = cld.strugglingChildren.get(ch.id);
        if (!entry.skills.includes(r.skill_title)) entry.skills.push(r.skill_title);
        cld.skillFailCounts.set(
          r.skill_title,
          (cld.skillFailCounts.get(r.skill_title) || 0) + 1
        );
      }
    }
  }

  // حساب الاستمارات المكتملة وغير المكتملة للفترة المختارة (أو الفترة الأولى إن لم تُحدد)
  const targetPeriods = selectedPeriod ? [selectedPeriod] : periods.slice(0, 1);
  let completedFormsCount = 0;
  let partiallyCompletedFormsCount = 0;
  let inProgressFormsCount = 0;
  for (const ch of filteredChildren) {
    const reqSlots = assignedByClass.get(ch.class_id) || [];
    for (const per of targetPeriods) {
      const doneSet = completedSlotsByChildPeriod.get(`${ch.id}::${per.id}`) || new Set();
      if (reqSlots.length > 0 && reqSlots.every((s) => doneSet.has(s.specialty))) {
        completedFormsCount++;
      } else if (doneSet.size > 0) {
        partiallyCompletedFormsCount++;
      } else {
        inProgressFormsCount++;
      }
    }
  }

  const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);
  const finalizeGroup = (arr) =>
    arr.map((x) => ({
      ...x,
      acquiredPercent: pct(x.acquired, x.evaluated),
      inProgressPercent: pct(x.inProgress, x.evaluated),
      notAcquiredPercent: pct(x.notAcquired, x.evaluated),
    }));

  // مقارنة سريعة مع الفترة السابقة لقائمة المتابعة
  const prevNotAcquiredSql = `SELECT COUNT(*) AS total,
                SUM(CASE WHEN ar.status = 'not_acquired' THEN 1 ELSE 0 END) AS not_acq
         FROM assessment_results ar
         JOIN assessments a ON a.id = ar.assessment_id
         JOIN skills s ON s.id = ar.skill_id
         WHERE a.child_id = ? AND a.school_year_id = ? AND a.period_id = ? AND s.domain_id = ?`;

  const followUpList = [];
  for (const cd of childDomainGroups.values()) {
    const cls = classifyDomainPriority(cd.evaluatedCount, cd.notAcquiredCount, alertSettings);
    if (cls.rank === 0) continue;

    let previousPeriodSummary = null;
    if (previousPeriod) {
      const prevRow = await db.get(
        prevNotAcquiredSql,
        cd.child.id,
        activeYear.id,
        previousPeriod.id,
        cd.domainId
      );
      if (prevRow && prevRow.total > 0) {
        previousPeriodSummary = `${previousPeriod.name_fr}: ${prevRow.not_acq || 0} غير مكتسبة من ${prevRow.total}`;
      }
    }

    followUpList.push({
      childId: cd.child.id,
      childName: cd.child.full_name,
      levelId: cd.child.level_id,
      levelCode: cd.child.level_code,
      levelNameFr: cd.child.level_name_fr,
      classId: cd.child.class_id,
      classCode: cd.child.class_code,
      specialty: cd.specialty,
      domainId: cd.domainId,
      domainTitle: cd.domainTitle,
      unacquiredSkills: cd.unacquiredSkills,
      unacquiredCount: cd.notAcquiredCount,
      evaluatedCount: cd.evaluatedCount,
      previousPeriodSummary,
      teacherName: cd.teacherName,
      lastAssessmentDate: cd.lastAssessmentDate,
      priority: cls.priority,
      priorityLabelAr: cls.priorityLabelAr,
      priorityRank: cls.rank,
    });
  }
  followUpList.sort(
    (a, b) => b.priorityRank - a.priorityRank || b.unacquiredCount - a.unacquiredCount
  );

  // كشف التعثرات الجماعية داخل الأقسام
  const collectiveWeaknesses = [];
  for (const cld of classDomainGroups.values()) {
    const totalEvalCh = cld.evaluatedChildren.size;
    const affectedCount = cld.strugglingChildren.size;
    if (totalEvalCh < 2 || affectedCount < 2) continue;
    const affectedRatio = affectedCount / totalEvalCh;
    if (affectedRatio < alertSettings.classWeaknessRatio) continue;

    const topSkills = Array.from(cld.skillFailCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([title, count]) => ({ title, count }));

    collectiveWeaknesses.push({
      classId: cld.classId,
      classCode: cld.classCode,
      levelCode: cld.levelCode,
      specialty: cld.specialty,
      domainId: cld.domainId,
      domainTitle: cld.domainTitle,
      affectedCount,
      totalEvaluatedChildren: totalEvalCh,
      affectedPercent: Math.round(affectedRatio * 100),
      affectedChildren: Array.from(cld.strugglingChildren.values()),
      topUnacquiredSkills: topSkills,
    });
  }
  collectiveWeaknesses.sort((a, b) => b.affectedPercent - a.affectedPercent);

  return {
    alertSettings,
    schoolYear: { id: activeYear.id, label: activeYear.label },
    overview: {
      totalChildren: filteredChildren.length,
      evaluatedChildrenCount: evaluatedChildIds.size,
      completedFormsCount,
      partiallyCompletedFormsCount,
      inProgressFormsCount,
      incompleteFormsCount: partiallyCompletedFormsCount + inProgressFormsCount,
      totalEvaluatedSkills,
      acquiredCount: totalAcquired,
      inProgressCount: totalInProgress,
      notAcquiredCount: totalNotAcquired,
      acquiredPercent: pct(totalAcquired, totalEvaluatedSkills),
      inProgressPercent: pct(totalInProgress, totalEvaluatedSkills),
      notAcquiredPercent: pct(totalNotAcquired, totalEvaluatedSkills),
    },
    byLevel: finalizeGroup(Array.from(levelMap.values())),
    byClass: finalizeGroup(Array.from(classMap.values())),
    bySpecialty: finalizeGroup(Array.from(specialtyMap.values())),
    byDomain: finalizeGroup(Array.from(domainMap.values())).sort(
      (a, b) => b.notAcquiredPercent - a.notAcquiredPercent
    ),
    collectiveWeaknesses,
    followUpList,
  };
}

/**
 * مقارنة تطور الطفل الحقيقي عبر الفترات الثلاث (P1 -> P2 -> P3).
 */
export async function buildChildPeriodComparison(
  dbOrRaw,
  childId,
  schoolYearId,
  { onlySentToParent = false } = {}
) {
  const db = ensureDbClient(dbOrRaw);
  const periods = await db.all(
    "SELECT * FROM periods WHERE school_year_id = ? AND is_active = TRUE AND code != 'P3' ORDER BY sort_order ASC",
    schoolYearId
  );

  const periodSnapshots = [];
  // تتبع كل مهارة عبر الفترات: skillId -> { title, domainId, domainTitle, specialty, byPeriod: Map<periodCode, status> }
  const skillTimeline = new Map();
  const domainByPeriod = new Map();

  const qSql = `SELECT ar.skill_id, ar.status,
            COALESCE(NULLIF(s.title_ar, ''), ar.skill_title_snapshot) AS skill_title,
            s.domain_id,
            COALESCE(d.title_ar, ar.domain_title_snapshot) AS domain_title,
            a.specialty
     FROM assessment_results ar
     JOIN assessments a ON a.id = ar.assessment_id
     JOIN skills s ON s.id = ar.skill_id
     JOIN assessment_domains d ON d.id = s.domain_id
     WHERE a.child_id = ? AND a.school_year_id = ? AND a.period_id = ?
     ${onlySentToParent ? "AND a.validation_status IN ('sent_to_parent', 'viewed_by_parent')" : ''}`;

  for (const p of periods) {
    const rows = await db.all(qSql, childId, schoolYearId, p.id);
    let acq = 0;
    let prog = 0;
    let notAcq = 0;
    const domTotals = new Map();

    for (const r of rows) {
      if (r.status === 'acquired') acq++;
      else if (r.status === 'in_progress') prog++;
      else notAcq++;

      if (!skillTimeline.has(r.skill_id)) {
        skillTimeline.set(r.skill_id, {
          skillId: r.skill_id,
          title: r.skill_title,
          domainId: r.domain_id,
          domainTitle: r.domain_title,
          specialty: r.specialty,
          history: [],
        });
      }
      skillTimeline.get(r.skill_id).history.push({
        periodId: p.id,
        periodCode: p.code,
        periodNameFr: p.name_fr,
        status: r.status,
      });

      if (!domTotals.has(r.domain_id)) {
        domTotals.set(r.domain_id, {
          domainId: r.domain_id,
          domainTitle: r.domain_title,
          specialty: r.specialty,
          evaluated: 0,
          points: 0,
          notAcq: 0,
        });
      }
      const dt = domTotals.get(r.domain_id);
      dt.evaluated++;
      dt.points += r.status === 'acquired' ? 1 : r.status === 'in_progress' ? 0.5 : 0;
      if (r.status === 'not_acquired') dt.notAcq++;
    }

    const total = rows.length;
    const progressPercent =
      total > 0 ? Math.round(((acq + prog * 0.5) / total) * 100) : 0;

    periodSnapshots.push({
      periodId: p.id,
      code: p.code,
      nameFr: p.name_fr,
      nameAr: p.name_ar,
      evaluatedCount: total,
      acquiredCount: acq,
      inProgressCount: prog,
      notAcquiredCount: notAcq,
      progressPercent,
    });

    for (const [domId, dt] of domTotals.entries()) {
      if (!domainByPeriod.has(domId)) {
        domainByPeriod.set(domId, {
          domainId: domId,
          domainTitle: dt.domainTitle,
          specialty: dt.specialty,
          pointsHistory: [],
        });
      }
      domainByPeriod.get(domId).pointsHistory.push({
        periodCode: p.code,
        percent: Math.round((dt.points / dt.evaluated) * 100),
        notAcq: dt.notAcq,
      });
    }
  }

  const improvedToInProgress = [];
  const newlyAcquired = [];
  const noProgressYet = [];

  for (const item of skillTimeline.values()) {
    if (item.history.length < 2) continue;
    const first = item.history[0];
    const last = item.history[item.history.length - 1];
    if (first.status === 'not_acquired' && last.status === 'in_progress') {
      improvedToInProgress.push({
        skillId: item.skillId,
        title: item.title,
        domainTitle: item.domainTitle,
        fromPeriod: first.periodNameFr,
        toPeriod: last.periodNameFr,
      });
    } else if (first.status !== 'acquired' && last.status === 'acquired') {
      newlyAcquired.push({
        skillId: item.skillId,
        title: item.title,
        domainTitle: item.domainTitle,
        fromStatus: first.status,
        fromPeriod: first.periodNameFr,
        toPeriod: last.periodNameFr,
      });
    } else if (last.status === 'not_acquired') {
      noProgressYet.push({
        skillId: item.skillId,
        title: item.title,
        domainTitle: item.domainTitle,
        fromPeriod: first.periodNameFr,
        toPeriod: last.periodNameFr,
      });
    }
  }

  const improvedDomains = [];
  const domainsNeedingFollowUp = [];
  for (const d of domainByPeriod.values()) {
    if (d.pointsHistory.length >= 2) {
      const first = d.pointsHistory[0];
      const last = d.pointsHistory[d.pointsHistory.length - 1];
      if (last.percent > first.percent) {
        improvedDomains.push({
          domainId: d.domainId,
          domainTitle: d.domainTitle,
          fromPercent: first.percent,
          toPercent: last.percent,
          delta: last.percent - first.percent,
        });
      }
      if (last.notAcq > 0) {
        domainsNeedingFollowUp.push({
          domainId: d.domainId,
          domainTitle: d.domainTitle,
          notAcquiredCount: last.notAcq,
          latestPercent: last.percent,
        });
      }
    }
  }

  return {
    periodSnapshots,
    improvedToInProgress,
    newlyAcquired,
    noProgressYet,
    improvedDomains,
    domainsNeedingFollowUp,
  };
}

/**
 * سجل نشاط أولياء الأمور والمربيات والأساتذة (داخلي وحصري للإدارة فقط).
 */
export async function buildAdminActivityReport(dbOrRaw) {
  const db = ensureDbClient(dbOrRaw);
  const activeYear =
    (await db.get('SELECT * FROM school_years WHERE is_active = TRUE LIMIT 1')) ||
    (await db.get('SELECT * FROM school_years ORDER BY label DESC LIMIT 1'));
  const activePeriod = activeYear
    ? await db.get(
        'SELECT * FROM periods WHERE school_year_id = ? AND is_active = TRUE ORDER BY sort_order ASC LIMIT 1',
        activeYear.id
      )
    : null;

  // 1. نشاط أولياء الأمور
  const parents = await db.all(
    "SELECT id, full_name, username, email FROM users WHERE role = 'parent' ORDER BY full_name ASC"
  );

  const parentActivities = [];
  for (const p of parents) {
    const linked = await db.all(
      `SELECT ch.id, ch.full_name, c.code AS class_code
       FROM parent_child_relationships pcr
       JOIN children ch ON ch.id = pcr.child_id
       JOIN classes c ON c.id = ch.class_id
       WHERE pcr.parent_id = ?`,
      p.id
    );

    const lastLogin =
      (
        await db.get(
          "SELECT created_at FROM activity_logs WHERE user_id = ? AND event_type = 'login' ORDER BY created_at DESC LIMIT 1",
          p.id
        )
      )?.created_at || null;

    const lastLogout =
      (
        await db.get(
          "SELECT created_at FROM activity_logs WHERE user_id = ? AND event_type = 'logout' ORDER BY created_at DESC LIMIT 1",
          p.id
        )
      )?.created_at || null;

    const failedStats = await db.get(
      "SELECT COUNT(*) AS cnt, MAX(created_at) AS last_failed FROM activity_logs WHERE user_id = ? AND event_type = 'login_failed'",
      p.id
    );

    const reportStats = await db.get(
      "SELECT COUNT(*) AS cnt, MAX(created_at) AS last_view FROM activity_logs WHERE user_id = ? AND event_type = 'report_view'",
      p.id
    );

    const openedCurrentPeriod = activePeriod
      ? Boolean(
          await db.get(
            "SELECT id FROM activity_logs WHERE user_id = ? AND event_type = 'report_view' AND period_id = ? LIMIT 1",
            p.id,
            activePeriod.id
          )
        )
      : false;

    const latestFeedback = await db.get(
      `SELECT pf.*, ch.full_name AS child_name, per.name_fr AS period_name_fr
       FROM parent_feedback pf
       JOIN children ch ON ch.id = pf.child_id
       JOIN periods per ON per.id = pf.period_id
       WHERE pf.parent_id = ?
       ORDER BY pf.updated_at DESC
       LIMIT 1`,
      p.id
    );

    parentActivities.push({
      parentId: p.id,
      fullName: p.full_name,
      username: p.username || p.email || '',
      children: linked.map((c) => ({ id: c.id, fullName: c.full_name, classCode: c.class_code })),
      lastLogin,
      lastLogout,
      failedLoginCount: Number(failedStats?.cnt || 0),
      lastFailedLogin: failedStats?.last_failed || null,
      openedReport: (reportStats?.cnt || 0) > 0,
      openedCurrentPeriod,
      lastReportViewAt: reportStats?.last_view || null,
      reportViewCount: reportStats?.cnt || 0,
      latestFeedback: latestFeedback
        ? {
            reaction: latestFeedback.reaction,
            comment: latestFeedback.comment,
            childName: latestFeedback.child_name,
            periodNameFr: latestFeedback.period_name_fr,
            updatedAt: latestFeedback.updated_at,
          }
        : null,
    });
  }

  // 2. نشاط المربيات والأساتذة
  const teachers = await db.all(
    "SELECT id, full_name, username, specialties_json FROM users WHERE role = 'teacher' ORDER BY full_name ASC"
  );

  const teacherActivities = [];
  for (const t of teachers) {
    const lastLogin =
      (
        await db.get(
          "SELECT created_at FROM activity_logs WHERE user_id = ? AND event_type = 'login' ORDER BY created_at DESC LIMIT 1",
          t.id
        )
      )?.created_at || null;

    const failedStats = await db.get(
      "SELECT COUNT(*) AS cnt, MAX(created_at) AS last_failed FROM activity_logs WHERE user_id = ? AND event_type = 'login_failed'",
      t.id
    );

    const recentEvents = await db.all(
      `SELECT al.event_type, al.specialty, al.created_at, ch.full_name AS child_name, per.name_fr AS period_name_fr
       FROM activity_logs al
       LEFT JOIN children ch ON ch.id = al.child_id
       LEFT JOIN periods per ON per.id = al.period_id
       WHERE al.user_id = ? AND al.event_type IN ('assessment_started', 'assessment_saved')
       ORDER BY al.created_at DESC
       LIMIT 10`,
      t.id
    );

    const savedCount = activeYear
      ? (
          await db.get(
            'SELECT COUNT(*) AS c FROM assessments WHERE teacher_id = ? AND school_year_id = ?',
            t.id,
            activeYear.id
          )
        )?.c || 0
      : 0;

    teacherActivities.push({
      teacherId: t.id,
      fullName: t.full_name,
      username: t.username || '',
      specialties: parseJsonArray(t.specialties_json, []),
      lastLogin,
      failedLoginCount: Number(failedStats?.cnt || 0),
      lastFailedLogin: failedStats?.last_failed || null,
      savedAssessmentsCount: savedCount,
      recentWork: recentEvents.map((e) => ({
        eventType: e.event_type,
        specialty: e.specialty,
        childName: e.child_name || '—',
        periodNameFr: e.period_name_fr || '—',
        at: e.created_at,
      })),
    });
  }

  // 3. قائمة جميع تفاعلات أولياء الأمور
  const feedbackList = (
    await db.all(
      `SELECT pf.*, u.full_name AS parent_name, ch.full_name AS child_name, c.code AS class_code,
              per.name_fr AS period_name_fr, sy.label AS school_year_label
       FROM parent_feedback pf
       JOIN users u ON u.id = pf.parent_id
       JOIN children ch ON ch.id = pf.child_id
       JOIN classes c ON c.id = ch.class_id
       JOIN periods per ON per.id = pf.period_id
       JOIN school_years sy ON sy.id = pf.school_year_id
       ORDER BY pf.updated_at DESC`
    )
  ).map((f) => ({
      id: f.id,
      parentId: f.parent_id,
      parentName: f.parent_name,
      childId: f.child_id,
      childName: f.child_name,
      classCode: f.class_code,
      periodNameFr: f.period_name_fr,
      schoolYearLabel: f.school_year_label,
      reaction: f.reaction,
      comment: f.comment,
      updatedAt: f.updated_at,
    }));

  return {
    parentActivities,
    teacherActivities,
    feedbackList,
  };
}
