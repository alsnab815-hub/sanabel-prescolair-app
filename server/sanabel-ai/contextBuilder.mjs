/**
 * Sanabel AI — RBAC-Enforced Data Minimization Context Layer
 *
 * Security invariants:
 * - Strictly scoped to verified session user (user.id, user.role) and active spaceMode.
 * - NEVER reads or exposes passwords, password hashes, PINs, tokens, or emails.
 * - NEVER executes dynamic SQL from AI or user input.
 * - Only queries DB when the question actually references institutional/child/absence/assessment data.
 */

function normText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

export function detectDbIntent(message, spaceMode) {
  if (spaceMode === 'child') return { needsDb: false, wantsAbsences: false, wantsAssessments: false };
  const q = normText(message);
  const wantsAbsences =
    /(غياب|حاضر|حضور|تغيب|ايام|اسبوع|absence|absent|presence|assiduite|ghiyab)/.test(q);
  const wantsAssessments =
    /(تقييم|تقويم|استمار|نتائج|نتيج|مهار|مكتسب|نقاط|تطور|تقدم|مستوى|ضعف|قوه|دعم|حفظ|قران|شهاد|evaluation|bilan|competence|acquis|progres|rapport|fiche)/.test(
      q
    );
  const wantsStats =
    /(احصائ|عدد|كم|قسم|اقسام|مربي|استاذ|اطفال|تلميذ|طفل|مؤسس|ملخص|تقرير|متابع|statistique|combien|classe|enfant|eleve|total|resume)/.test(
      q
    );
  const wantsSpecificChild = /(طفل|ابني|بنتي|ولدي|تلميذ|enfant|mon fils|ma fille|ps1|ps2|ms1|ms2|gs1|gs2|gs3)/.test(q);
  const needsDb = wantsAbsences || wantsAssessments || wantsStats || wantsSpecificChild;
  return { needsDb, wantsAbsences, wantsAssessments, wantsStats };
}

function summarizeAbsenceList(rows) {
  const byDate = new Map();
  for (const r of rows) {
    const d = String(r.absence_date || '').slice(0, 10);
    if (!byDate.has(d)) byDate.set(d, new Set());
    byDate.get(d).add(r.session_period);
  }
  let totalDays = 0;
  for (const periods of byDate.values()) {
    totalDays +=
      periods.has('full_day') || (periods.has('morning') && periods.has('afternoon')) ? 1 : 0.5;
  }
  return {
    totalDays: Math.round(totalDays * 10) / 10,
    totalSessions: rows.length,
    recentDates: Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a)).slice(0, 8),
  };
}

export async function buildScopedAiContext(db, { user, spaceMode, message }) {
  const intent = detectDbIntent(message, spaceMode);
  const qNorm = normText(message);

  // 1. CHILD SAFE MODE — ZERO sensitive data, minimal age/level hint only
  if (spaceMode === 'child') {
    let levelHint = 'PS/MS/GS';
    let firstName = '';
    if (user.role === 'parent') {
      const ch = await db.get(
        `SELECT ch.full_name, l.code AS level_code
         FROM parent_child_relationships pcr
         JOIN children ch ON ch.id = pcr.child_id
         JOIN classes c ON c.id = ch.class_id
         JOIN levels l ON l.id = c.level_id
         WHERE pcr.parent_id = ?
         ORDER BY ch.full_name ASC LIMIT 1`,
        user.id
      );
      if (ch) {
        levelHint = ch.level_code;
        firstName = String(ch.full_name || '').split(/\s+/)[0] || '';
      }
    }
    return {
      usedDbContext: false,
      summary: {
        role: 'child',
        levelCode: levelHint,
        childFirstName: firstName,
      },
    };
  }

  // 2. PARENT MODE — STRICTLY linked children & ONLY published/sent assessments
  if (spaceMode === 'parent' || user.role === 'parent') {
    const children = await db.all(
      `SELECT ch.id, ch.full_name, ch.arabic_name, c.code AS class_code, l.code AS level_code
       FROM parent_child_relationships pcr
       JOIN children ch ON ch.id = pcr.child_id
       JOIN classes c ON c.id = ch.class_id
       JOIN levels l ON l.id = c.level_id
       WHERE pcr.parent_id = ?
       ORDER BY ch.full_name ASC`,
      user.id
    );

    const childrenData = [];
    for (const ch of children) {
      const item = {
        fullName: ch.full_name,
        arabicName: ch.arabic_name || null,
        classCode: ch.class_code,
        levelCode: ch.level_code,
        publishedEvaluations: null,
        absences: null,
      };

      if (intent.needsDb) {
        // ONLY sent_to_parent or viewed_by_parent assessments!
        const skillRows = await db.all(
          `SELECT ar.status, s.title_ar, d.title_ar AS domain_ar
           FROM assessments a
           JOIN assessment_results ar ON ar.assessment_id = a.id
           JOIN skills s ON s.id = ar.skill_id
           JOIN subdomains sd ON sd.id = s.subdomain_id
           JOIN assessment_domains d ON d.id = sd.domain_id
           WHERE a.child_id = ?
             AND a.validation_status IN ('sent_to_parent', 'viewed_by_parent')`,
          ch.id
        );

        if (skillRows.length > 0) {
          const acquired = skillRows.filter((r) => r.status === 'acquired');
          const inProgress = skillRows.filter((r) => r.status === 'in_progress');
          const notAcquired = skillRows.filter((r) => r.status === 'not_acquired');
          item.publishedEvaluations = {
            totalEvaluated: skillRows.length,
            acquiredCount: acquired.length,
            inProgressCount: inProgress.length,
            notAcquiredCount: notAcquired.length,
            progressPercent: Math.round((acquired.length / skillRows.length) * 100),
            strengthsSample: acquired.slice(0, 6).map((r) => r.title_ar),
            needsSupportSample: [...notAcquired, ...inProgress]
              .slice(0, 6)
              .map((r) => `${r.title_ar} (${r.domain_ar})`),
          };
        } else {
          item.publishedEvaluations = {
            totalEvaluated: 0,
            note: 'لا توجد استمارة مصادق عليها ومُرسلة لولي الأمر بعد.',
          };
        }

        const absRows = await db.all(
          `SELECT absence_date, session_period FROM child_absences WHERE child_id = ? ORDER BY absence_date DESC LIMIT 60`,
          ch.id
        );
        item.absences = summarizeAbsenceList(absRows);
      }

      childrenData.push(item);
    }

    return {
      usedDbContext: intent.needsDb && childrenData.length > 0,
      summary: {
        role: 'parent',
        parentName: user.full_name,
        children: childrenData,
      },
    };
  }

  // 3. TEACHER MODE — STRICTLY assigned classes & assigned specialties only
  if (spaceMode === 'teacher' || user.role === 'teacher') {
    const assignments = await db.all(
      `SELECT ta.class_id, ta.specialty, c.code AS class_code, l.code AS level_code
       FROM teacher_assignments ta
       JOIN classes c ON c.id = ta.class_id
       JOIN levels l ON l.id = c.level_id
       WHERE ta.teacher_id = ?
       ORDER BY l.sort_order ASC, c.code ASC`,
      user.id
    );
    const assignedClassIds = Array.from(new Set(assignments.map((a) => a.class_id)));
    const assignedClassesSummary = assignments.map((a) => `${a.class_code} (${a.level_code} - ${a.specialty})`);

    if (!intent.needsDb || assignedClassIds.length === 0) {
      return {
        usedDbContext: false,
        summary: {
          role: 'teacher',
          teacherName: user.full_name,
          assignedClasses: assignedClassesSummary,
        },
      };
    }

    const placeholders = assignedClassIds.map(() => '?').join(', ');
    const myChildren = await db.all(
      `SELECT ch.id, ch.full_name, ch.arabic_name, ch.class_id, c.code AS class_code, l.code AS level_code
       FROM children ch
       JOIN classes c ON c.id = ch.class_id
       JOIN levels l ON l.id = c.level_id
       WHERE ch.class_id IN (${placeholders})
       ORDER BY c.code ASC, ch.full_name ASC`,
      ...assignedClassIds
    );

    // Check if the teacher mentioned a specific child in her assigned classes
    const matchedChildren = myChildren.filter((ch) => {
      const fr = normText(ch.full_name);
      const ar = normText(ch.arabic_name);
      const tokens = [...fr.split(' '), ...ar.split(' ')].filter((t) => t.length >= 3);
      return tokens.some((t) => qNorm.includes(t));
    });

    const focusedChildren = [];
    for (const ch of matchedChildren.slice(0, 3)) {
      const skills = await db.all(
        `SELECT ar.status, s.title_ar, d.title_ar AS domain_ar
         FROM assessments a
         JOIN assessment_results ar ON ar.assessment_id = a.id
         JOIN skills s ON s.id = ar.skill_id
         JOIN subdomains sd ON sd.id = s.subdomain_id
         JOIN assessment_domains d ON d.id = sd.domain_id
         WHERE a.child_id = ? AND a.teacher_id = ?`,
        ch.id,
        user.id
      );
      const absRows = await db.all(
        `SELECT absence_date, session_period FROM child_absences WHERE child_id = ? ORDER BY absence_date DESC LIMIT 40`,
        ch.id
      );
      focusedChildren.push({
        fullName: ch.full_name,
        arabicName: ch.arabic_name || null,
        classCode: ch.class_code,
        levelCode: ch.level_code,
        evaluatedSkills: skills.length,
        acquired: skills.filter((s) => s.status === 'acquired').length,
        inProgress: skills.filter((s) => s.status === 'in_progress').length,
        notAcquired: skills.filter((s) => s.status === 'not_acquired').length,
        weakSkills: skills
          .filter((s) => s.status === 'not_acquired' || s.status === 'in_progress')
          .slice(0, 6)
          .map((s) => `${s.title_ar} (${s.domain_ar})`),
        absences: summarizeAbsenceList(absRows),
      });
    }

    // Class-level weak skills for this teacher
    const topWeak = await db.all(
      `SELECT s.title_ar, COUNT(*) AS cnt
       FROM assessments a
       JOIN assessment_results ar ON ar.assessment_id = a.id
       JOIN skills s ON s.id = ar.skill_id
       WHERE a.teacher_id = ? AND ar.status IN ('not_acquired', 'in_progress')
       GROUP BY s.title_ar
       ORDER BY cnt DESC
       LIMIT 6`,
      user.id
    );

    const absSummaryRow = await db.get(
      `SELECT COUNT(*) AS total_sessions, COUNT(DISTINCT ca.child_id) AS children_with_absences
       FROM child_absences ca
       JOIN children ch ON ch.id = ca.child_id
       WHERE ch.class_id IN (${placeholders})`,
      ...assignedClassIds
    );

    return {
      usedDbContext: true,
      summary: {
        role: 'teacher',
        teacherName: user.full_name,
        assignedClasses: assignedClassesSummary,
        assignedChildrenCount: myChildren.length,
        focusedChildren,
        topWeakSkillsInMyClasses: topWeak.map((w) => ({
          skill: w.title_ar,
          count: Number(w.cnt || 0),
        })),
        myClassesAbsences: {
          totalSessions: Number(absSummaryRow?.total_sessions || 0),
          childrenWithAbsences: Number(absSummaryRow?.children_with_absences || 0),
        },
      },
    };
  }

  // 4. ADMIN MODE — Institution-wide analytical read-only summary
  if (!intent.needsDb) {
    return {
      usedDbContext: false,
      summary: {
        role: 'admin',
        adminName: user.full_name,
      },
    };
  }

  const [counts, classBreakdown, assessmentStats, absenceStats, topAbsent] = await Promise.all([
    db.get(
      `SELECT
        (SELECT COUNT(*) FROM children) AS children_count,
        (SELECT COUNT(*) FROM classes) AS classes_count,
        (SELECT COUNT(*) FROM users WHERE role = 'teacher' AND is_active = TRUE) AS teachers_count,
        (SELECT COUNT(*) FROM assessments) AS assessments_count`
    ),
    db.all(
      `SELECT c.code AS class_code, l.code AS level_code, COUNT(ch.id) AS children_count
       FROM classes c
       JOIN levels l ON l.id = c.level_id
       LEFT JOIN children ch ON ch.class_id = c.id
       GROUP BY c.id, c.code, l.code, l.sort_order
       ORDER BY l.sort_order ASC, c.code ASC`
    ),
    db.all(
      `SELECT validation_status, COUNT(*) AS cnt FROM assessments GROUP BY validation_status`
    ),
    db.get(
      `SELECT COUNT(*) AS total_sessions,
              COUNT(DISTINCT child_id) AS children_affected,
              SUM(CASE WHEN source = 'excel_import' THEN 1 ELSE 0 END) AS excel_count
       FROM child_absences`
    ),
    db.all(
      `SELECT ch.full_name, c.code AS class_code, COUNT(*) AS sessions_count
       FROM child_absences ca
       JOIN children ch ON ch.id = ca.child_id
       JOIN classes c ON c.id = ch.class_id
       GROUP BY ch.id, ch.full_name, c.code
       ORDER BY sessions_count DESC
       LIMIT 6`
    ),
  ]);

  return {
    usedDbContext: true,
    summary: {
      role: 'admin',
      adminName: user.full_name,
      institutionStats: {
        totalChildren: Number(counts?.children_count || 0),
        totalClasses: Number(counts?.classes_count || 0),
        activeTeachers: Number(counts?.teachers_count || 0),
        totalAssessments: Number(counts?.assessments_count || 0),
      },
      classes: classBreakdown.map((c) => ({
        classCode: c.class_code,
        levelCode: c.level_code,
        childrenCount: Number(c.children_count || 0),
      })),
      assessmentsByStatus: assessmentStats.map((s) => ({
        status: s.validation_status,
        count: Number(s.cnt || 0),
      })),
      absencesOverview: {
        totalSessions: Number(absenceStats?.total_sessions || 0),
        childrenAffected: Number(absenceStats?.children_affected || 0),
        excelImportedSessions: Number(absenceStats?.excel_count || 0),
        topAbsentChildren: topAbsent.map((t) => ({
          childName: t.full_name,
          classCode: t.class_code,
          sessions: Number(t.sessions_count || 0),
        })),
      },
    },
  };
}
