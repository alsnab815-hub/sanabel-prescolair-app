import type {
  Assessment,
  AssessmentLevel,
  CategoryCode,
  Child,
  Classroom,
  EducationLevel,
  EvaluationCategory,
  EvaluationItem,
  PeriodId,
} from '../models/types';

export interface LevelCounts {
  acquired: number;
  in_progress: number;
  not_acquired: number;
  not_evaluated: number;
  total: number;
}

export interface ProgressMetrics extends LevelCounts {
  evaluatedCount: number;
  acquisitionRate: number;
  completionRate: number;
}

export interface CategorySummary extends ProgressMetrics {
  category: EvaluationCategory;
  itemCount: number;
}

export interface SkillSupportItem {
  item: EvaluationItem;
  categoryNameAr: string;
  notAcquiredCount: number;
  inProgressCount: number;
  supportCount: number;
  evaluatedCount: number;
  supportRate: number;
}

export type ComparisonTrend =
  | 'improved'
  | 'stable'
  | 'needs_attention'
  | 'new'
  | 'pending';

export interface EvaluationComparisonRow {
  item: EvaluationItem;
  category: EvaluationCategory;
  period1Level: AssessmentLevel;
  period2Level: AssessmentLevel;
  trend: ComparisonTrend;
  period1Note?: string;
  period2Note?: string;
}

const LEVEL_RANK: Record<AssessmentLevel, number> = {
  not_evaluated: -1,
  not_acquired: 0,
  in_progress: 1,
  acquired: 2,
};

export function createEmptyCounts(): LevelCounts {
  return {
    acquired: 0,
    in_progress: 0,
    not_acquired: 0,
    not_evaluated: 0,
    total: 0,
  };
}

export function buildMetrics(counts: LevelCounts): ProgressMetrics {
  const evaluatedCount =
    counts.acquired + counts.in_progress + counts.not_acquired;
  const acquisitionRate =
    evaluatedCount > 0 ? Math.round((counts.acquired / evaluatedCount) * 100) : 0;
  const completionRate =
    counts.total > 0 ? Math.round((evaluatedCount / counts.total) * 100) : 0;
  return {
    ...counts,
    evaluatedCount,
    acquisitionRate,
    completionRate,
  };
}

export function getAssessmentKey(
  childId: string,
  itemId: string,
  periodId: PeriodId
): string {
  return `${childId}__${itemId}__${periodId}`;
}

export function indexAssessments(
  assessments: Assessment[]
): Map<string, Assessment> {
  const map = new Map<string, Assessment>();
  for (const a of assessments) {
    map.set(getAssessmentKey(a.childId, a.itemId, a.periodId), a);
  }
  return map;
}

export function getItemsForLevel(
  items: EvaluationItem[],
  level: EducationLevel
): EvaluationItem[] {
  return items
    .filter((i) => i.isActive && i.levels.includes(level))
    .sort((a, b) => a.order - b.order);
}

export function getChildLevel(
  child: Child,
  classroomMap: Map<string, Classroom>
): EducationLevel | null {
  return classroomMap.get(child.classroomId)?.level ?? null;
}

export function computeMetricsForScope(
  children: Child[],
  classrooms: Classroom[],
  items: EvaluationItem[],
  assessmentMap: Map<string, Assessment>,
  periodId: PeriodId
): ProgressMetrics {
  const classroomMap = new Map(classrooms.map((c) => [c.id, c]));
  const counts = createEmptyCounts();

  for (const child of children) {
    const level = getChildLevel(child, classroomMap);
    if (!level) continue;
    const childItems = getItemsForLevel(items, level);
    for (const item of childItems) {
      counts.total += 1;
      const found = assessmentMap.get(
        getAssessmentKey(child.id, item.id, periodId)
      );
      const lvl: AssessmentLevel = found?.level ?? 'not_evaluated';
      counts[lvl] += 1;
    }
  }

  return buildMetrics(counts);
}

export function computeCategorySummaries(
  children: Child[],
  classrooms: Classroom[],
  categories: EvaluationCategory[],
  items: EvaluationItem[],
  assessmentMap: Map<string, Assessment>,
  periodId: PeriodId
): CategorySummary[] {
  return [...categories]
    .sort((a, b) => a.order - b.order)
    .map((category) => {
      const catItems = items.filter(
        (i) => i.isActive && i.categoryCode === category.code
      );
      const metrics = computeMetricsForScope(
        children,
        classrooms,
        catItems,
        assessmentMap,
        periodId
      );
      return {
        category,
        itemCount: catItems.length,
        ...metrics,
      };
    });
}

export function computeItemsNeedingSupport(
  children: Child[],
  classrooms: Classroom[],
  categories: EvaluationCategory[],
  items: EvaluationItem[],
  assessmentMap: Map<string, Assessment>,
  periodId: PeriodId,
  limit = 6
): SkillSupportItem[] {
  const classroomMap = new Map(classrooms.map((c) => [c.id, c]));
  const catMap = new Map(categories.map((c) => [c.code, c]));
  const result: SkillSupportItem[] = [];

  for (const item of items) {
    if (!item.isActive) continue;
    let notAcquiredCount = 0;
    let inProgressCount = 0;
    let evaluatedCount = 0;

    for (const child of children) {
      const level = getChildLevel(child, classroomMap);
      if (!level || !item.levels.includes(level)) continue;
      const lvl =
        assessmentMap.get(getAssessmentKey(child.id, item.id, periodId))
          ?.level ?? 'not_evaluated';
      if (lvl === 'not_evaluated') continue;
      evaluatedCount += 1;
      if (lvl === 'not_acquired') notAcquiredCount += 1;
      else if (lvl === 'in_progress') inProgressCount += 1;
    }

    const supportCount = notAcquiredCount + inProgressCount;
    if (supportCount === 0) continue;

    result.push({
      item,
      categoryNameAr: catMap.get(item.categoryCode)?.nameAr ?? '',
      notAcquiredCount,
      inProgressCount,
      supportCount,
      evaluatedCount,
      supportRate:
        evaluatedCount > 0 ? Math.round((supportCount / evaluatedCount) * 100) : 0,
    });
  }

  return result
    .sort((a, b) => {
      if (b.notAcquiredCount !== a.notAcquiredCount) {
        return b.notAcquiredCount - a.notAcquiredCount;
      }
      return b.supportRate - a.supportRate;
    })
    .slice(0, limit);
}

export function compareLevels(
  period1Level: AssessmentLevel,
  period2Level: AssessmentLevel
): ComparisonTrend {
  if (period1Level === 'not_evaluated' && period2Level === 'not_evaluated') {
    return 'pending';
  }
  if (period1Level === 'not_evaluated' && period2Level !== 'not_evaluated') {
    return 'new';
  }
  if (period1Level !== 'not_evaluated' && period2Level === 'not_evaluated') {
    return 'pending';
  }
  const diff = LEVEL_RANK[period2Level] - LEVEL_RANK[period1Level];
  if (diff > 0) return 'improved';
  if (diff < 0) return 'needs_attention';
  return 'stable';
}

export function computeChildComparisonRows(
  child: Child,
  classroom: Classroom | undefined,
  categories: EvaluationCategory[],
  items: EvaluationItem[],
  assessmentMap: Map<string, Assessment>
): EvaluationComparisonRow[] {
  if (!classroom) return [];
  const catMap = new Map<CategoryCode, EvaluationCategory>(
    categories.map((c) => [c.code, c])
  );
  const childItems = getItemsForLevel(items, classroom.level);
  const rows: EvaluationComparisonRow[] = [];

  for (const item of childItems) {
    const category = catMap.get(item.categoryCode);
    if (!category) continue;
    const a1 = assessmentMap.get(
      getAssessmentKey(child.id, item.id, 'period_1')
    );
    const a2 = assessmentMap.get(
      getAssessmentKey(child.id, item.id, 'period_2')
    );
    const period1Level: AssessmentLevel = a1?.level ?? 'not_evaluated';
    const period2Level: AssessmentLevel = a2?.level ?? 'not_evaluated';
    rows.push({
      item,
      category,
      period1Level,
      period2Level,
      trend: compareLevels(period1Level, period2Level),
      period1Note: a1?.note,
      period2Note: a2?.note,
    });
  }

  return rows;
}

export function calculateAgeLabel(birthDateStr: string): string {
  const birth = new Date(birthDateStr);
  if (Number.isNaN(birth.getTime())) return '—';
  const ref = new Date('2026-12-27');
  let years = ref.getFullYear() - birth.getFullYear();
  let months = ref.getMonth() - birth.getMonth();
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return '—';
  if (years === 1) return months > 0 ? `سنة و${months} أشهر` : 'سنة واحدة';
  if (years === 2) return months > 0 ? `سنتان و${months} أشهر` : 'سنتان';
  const yearWord = years <= 10 ? 'سنوات' : 'سنة';
  if (months === 0) return `${years} ${yearWord}`;
  if (months === 1) return `${years} ${yearWord} وشهر`;
  if (months === 2) return `${years} ${yearWord} وشهران`;
  return `${years} ${yearWord} و${months} أشهر`;
}

export function formatArabicDate(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('ar-MA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d);
}
