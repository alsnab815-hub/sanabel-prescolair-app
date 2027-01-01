import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Users,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  getAssessmentKey,
  getItemsForLevel,
} from '../../domain/calculations/progress';
import { EVALUATION_ITEM_KIND_LABELS } from '../../domain/constants/catalog';
import type {
  AssessmentLevel,
  CategoryCode,
} from '../../domain/models/types';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
} from '../../components/ui/Primitives';
import {
  AssessmentLegend,
  LevelSelector,
} from '../../components/assessment/AssessmentControls';

export function AssessmentWorkspace() {
  const {
    session,
    dataset,
    assessmentMap,
    activePeriodId,
    saveAssessment,
  } = useSanabel();

  const [selectedClassroomId, setSelectedClassroomId] = useState('');
  const [selectedChildId, setSelectedChildId] = useState('');
  const [categoryCode, setCategoryCode] = useState<CategoryCode>('dom_self_env');

  const classrooms = dataset?.classrooms ?? [];
  const effectiveClassroomId =
    selectedClassroomId && classrooms.some((c) => c.id === selectedClassroomId)
      ? selectedClassroomId
      : classrooms[0]?.id ?? '';

  const activeClassroom = classrooms.find((c) => c.id === effectiveClassroomId);
  const classroomChildren = useMemo(
    () =>
      (dataset?.children ?? []).filter(
        (c) => c.classroomId === effectiveClassroomId
      ),
    [dataset, effectiveClassroomId]
  );

  const childIdx = classroomChildren.findIndex((c) => c.id === selectedChildId);
  const activeChild =
    childIdx !== -1 ? classroomChildren[childIdx] : classroomChildren[0] ?? null;
  const effectiveChildIdx = activeChild
    ? classroomChildren.findIndex((c) => c.id === activeChild.id)
    : -1;

  const activeCategory =
    dataset?.categories.find((c) => c.code === categoryCode) ??
    dataset?.categories[0];

  const items = useMemo(() => {
    if (!dataset || !activeClassroom || !activeCategory) return [];
    return getItemsForLevel(dataset.evaluationItems, activeClassroom.level).filter(
      (i) => i.categoryCode === activeCategory.code
    );
  }, [dataset, activeClassroom, activeCategory]);

  if (!dataset || !session) return null;

  const activePeriod = dataset.periods.find((p) => p.id === activePeriodId);
  const isAdmin = session.role === 'admin';
  const activeQuranIndicators = dataset.quranIndicators.filter((q) => q.isActive);

  const countPending = (catCode: CategoryCode) => {
    if (!activeChild || !activeClassroom) return 0;
    const catItems = getItemsForLevel(
      dataset.evaluationItems,
      activeClassroom.level
    ).filter((i) => i.categoryCode === catCode);
    return catItems.filter((item) => {
      const a = assessmentMap.get(
        getAssessmentKey(activeChild.id, item.id, activePeriodId)
      );
      return !a || a.level === 'not_evaluated';
    }).length;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="التقييم السريع لمكتسبات الطفل"
        subtitle={`${activePeriod?.nameAr ?? ''} — المجالات الستة • الإنجليزية • القرآن الكريم بمؤشراته • القيم والعبادات والسلوكات`}
        actions={
          classrooms.length > 0 && (
            <select
              value={effectiveClassroomId}
              onChange={(e) => {
                setSelectedClassroomId(e.target.value);
                setSelectedChildId('');
              }}
              className="h-10 cursor-pointer rounded-xl border border-sage-200 bg-white px-3 text-sm font-semibold text-emerald-deep"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameAr} — {c.level} ({c.code})
                </option>
              ))}
            </select>
          )
        }
      />

      {!activeChild || !activeClassroom ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="لا يوجد أطفال في هذا القسم"
          description="أضف أطفالاً للبدء في التقييم."
        />
      ) : (
        <>
          <Card className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    effectiveChildIdx > 0 &&
                    setSelectedChildId(classroomChildren[effectiveChildIdx - 1].id)
                  }
                  disabled={effectiveChildIdx <= 0}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <select
                  value={activeChild.id}
                  onChange={(e) => setSelectedChildId(e.target.value)}
                  className="h-10 min-w-[200px] cursor-pointer rounded-xl border border-emerald-muted bg-emerald-soft/60 px-3 text-sm font-bold text-emerald-deep"
                >
                  {classroomChildren.map((c, idx) => (
                    <option key={c.id} value={c.id}>
                      {idx + 1}. {c.fullName}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    effectiveChildIdx < classroomChildren.length - 1 &&
                    setSelectedChildId(classroomChildren[effectiveChildIdx + 1].id)
                  }
                  disabled={effectiveChildIdx >= classroomChildren.length - 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Link to={`/children/${activeChild.id}`}>
                  <Button size="sm" variant="secondary">
                    بطاقة الطفل والملاحظات
                  </Button>
                </Link>
                <Link to={`/reports/${activeChild.id}`}>
                  <Button size="sm" variant="gold">
                    <FileText className="h-3.5 w-3.5" />
                    تقرير PDF
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          <div className="flex flex-wrap gap-1.5">
            {dataset.categories.map((cat) => {
              const pending = countPending(cat.code);
              const active = cat.code === activeCategory?.code;
              return (
                <button
                  key={cat.code}
                  type="button"
                  onClick={() => setCategoryCode(cat.code)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-emerald-brand bg-emerald-brand text-white shadow-xs'
                      : 'border-sage-200 bg-white text-slate-700 hover:bg-sage-50'
                  }`}
                >
                  <span>{cat.nameAr}</span>
                  {pending > 0 && (
                    <span
                      className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active
                          ? 'bg-gold-brand text-white'
                          : 'bg-gold-soft text-gold-dark'
                      }`}
                    >
                      {pending}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <Card className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-deep">
                سلم التقييم الموحّد (4 مستويات فقط):
              </span>
              <AssessmentLegend />
            </div>
          </Card>

          {items.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title={`لا توجد عناصر مضافة في «${activeCategory?.nameAr ?? ''}» بعد`}
              description={
                isAdmin
                  ? 'أضف المهارات أو السور والمقاطع القرآنية من صفحة «المجالات والمهارات».'
                  : 'ستظهر عناصر التقييم فور إضافتها من الإدارة.'
              }
              action={
                isAdmin ? (
                  <Link to="/curriculum">
                    <Button variant="gold">إدارة المجالات والمهارات</Button>
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <Card>
              <CardHeader
                title={`${activeCategory?.nameAr ?? ''} — ${activeChild.fullName}`}
                subtitle={`${activeCategory?.nameFr ?? ''} • ${items.length} عنصر`}
              />
              <div className="divide-y divide-sage-100">
                {items.map((item, idx) => {
                  const found = assessmentMap.get(
                    getAssessmentKey(activeChild.id, item.id, activePeriodId)
                  );
                  const level: AssessmentLevel =
                    found?.level ?? 'not_evaluated';
                  const isQuran = activeCategory?.code === 'quran';

                  return (
                    <div key={item.id} className="space-y-3 px-5 py-4">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums text-xs font-bold text-slate-400">
                              {idx + 1}.
                            </span>
                            <span className="text-sm font-semibold text-slate-800">
                              {item.titleAr}
                            </span>
                            <span className="rounded-full bg-sage-50 px-2 py-0.5 text-[10px] text-sage-600">
                              {EVALUATION_ITEM_KIND_LABELS[item.kind]}
                            </span>
                            {item.quranReference && (
                              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold-dark">
                                {item.quranReference}
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {item.description}
                            </p>
                          )}
                        </div>
                        <LevelSelector
                          value={level}
                          compact
                          onChange={(next) =>
                            saveAssessment({
                              childId: activeChild.id,
                              itemId: item.id,
                              periodId: activePeriodId,
                              level: next,
                            })
                          }
                        />
                      </div>

                      {/* مؤشرات تقييم القرآن الكريم التفصيلية */}
                      {isQuran && activeQuranIndicators.length > 0 && (
                        <div className="rounded-xl border border-gold-light/80 bg-ivory/80 p-3">
                          <div className="mb-2 text-[11px] font-bold text-gold-dark">
                            المؤشرات التربوية لهذا المقطع / السورة:
                          </div>
                          <div className="space-y-2">
                            {activeQuranIndicators.map((qi) => {
                              const indLevel: AssessmentLevel =
                                found?.indicatorLevels?.[qi.id] ??
                                'not_evaluated';
                              return (
                                <div
                                  key={qi.id}
                                  className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <span className="text-xs font-medium text-emerald-deep">
                                    {qi.titleAr}
                                  </span>
                                  <LevelSelector
                                    value={indLevel}
                                    compact
                                    onChange={(next) =>
                                      saveAssessment({
                                        childId: activeChild.id,
                                        itemId: item.id,
                                        periodId: activePeriodId,
                                        level,
                                        indicatorLevels: { [qi.id]: next },
                                      })
                                    }
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
