import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  ClipboardCheck,
  FileText,
  GitCompare,
  Lock,
  MessageSquare,
  Save,
  Trash2,
  User,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  calculateAgeLabel,
  computeChildComparisonRows,
  computeMetricsForScope,
  formatArabicDate,
  getAssessmentKey,
  getItemsForLevel,
} from '../../domain/calculations/progress';
import {
  EDUCATION_LEVEL_MAP,
  EVALUATION_ITEM_KIND_LABELS,
} from '../../domain/constants/catalog';
import type { AssessmentLevel } from '../../domain/models/types';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
} from '../../components/ui/Primitives';
import {
  AssessmentLegend,
  LevelBadge,
  LevelSelector,
  TrendBadge,
} from '../../components/assessment/AssessmentControls';

type TabId = 'domains' | 'subjects' | 'compare' | 'notes';

export function ChildProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    session,
    dataset,
    assessmentMap,
    activePeriodId,
    saveAssessment,
    saveTeacherObservation,
    saveAdminObservation,
    deleteChild,
  } = useSanabel();

  const [tab, setTab] = useState<TabId>('domains');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [strengths, setStrengths] = useState('');
  const [supportNeeded, setSupportNeeded] = useState('');
  const [teacherNote, setTeacherNote] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [parentGuidance, setParentGuidance] = useState('');
  const [savingTeacher, setSavingTeacher] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const child = dataset?.children.find((c) => c.id === id) ?? null;
  const isParent = session?.role === 'parent';
  const isAdmin = session?.role === 'admin';

  const currentObs = useMemo(
    () =>
      dataset?.observations.find(
        (o) => o.childId === child?.id && o.periodId === activePeriodId
      ) ?? null,
    [dataset?.observations, child?.id, activePeriodId]
  );

  useEffect(() => {
    setStrengths(currentObs?.strengths ?? '');
    setSupportNeeded(currentObs?.supportNeeded ?? '');
    setTeacherNote(currentObs?.teacherNote ?? '');
    setAdminNote(currentObs?.adminNote ?? '');
    setParentGuidance(currentObs?.parentGuidance ?? '');
  }, [currentObs]);

  const info = useMemo(() => {
    if (!dataset || !child) return null;
    const classroom = dataset.classrooms.find((c) => c.id === child.classroomId);
    const teacher = dataset.teachers.find((t) => t.id === classroom?.teacherId);
    const levelMeta = classroom ? EDUCATION_LEVEL_MAP[classroom.level] : null;
    const activePeriod = dataset.periods.find((p) => p.id === activePeriodId);
    const childItems = classroom
      ? getItemsForLevel(dataset.evaluationItems, classroom.level)
      : [];
    const p1 = computeMetricsForScope(
      [child],
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      'period_1'
    );
    const p2 = computeMetricsForScope(
      [child],
      dataset.classrooms,
      dataset.evaluationItems,
      assessmentMap,
      'period_2'
    );
    const compareRows = computeChildComparisonRows(
      child,
      classroom,
      dataset.categories,
      dataset.evaluationItems,
      assessmentMap
    );
    return {
      classroom,
      teacher,
      levelMeta,
      activePeriod,
      childItems,
      p1,
      p2,
      compareRows,
    };
  }, [dataset, child, assessmentMap, activePeriodId]);

  if (!dataset || !child || !info) {
    return (
      <EmptyState
        icon={<User className="h-6 w-6" />}
        title="لا يمكن عرض هذا الملف"
        description="الملف غير موجود أو لا تملك صلاحية الاطلاع عليه."
        action={
          <Link to={isParent ? '/parent' : '/children'}>
            <Button>العودة</Button>
          </Link>
        }
      />
    );
  }

  const handleSaveTeacherNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isParent) return;
    setSavingTeacher(true);
    try {
      await saveTeacherObservation({
        childId: child.id,
        periodId: activePeriodId,
        strengths,
        supportNeeded,
        teacherNote,
        parentGuidance: isAdmin ? undefined : parentGuidance,
      });
    } finally {
      setSavingTeacher(false);
    }
  };

  const handleSaveAdminNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingAdmin(true);
    try {
      await saveAdminObservation({
        childId: child.id,
        periodId: activePeriodId,
        adminNote,
        parentGuidance,
      });
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleDelete = async () => {
    await deleteChild(child.id);
    navigate('/children');
  };

  const renderCategoryGroup = (kind: 'domain' | 'subject') => {
    const cats = dataset.categories.filter((c) => c.kind === kind);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-200 bg-ivory px-4 py-3">
          <span className="text-xs font-semibold text-emerald-deep">
            الدورة: {info.activePeriod?.nameAr}
          </span>
          <AssessmentLegend />
        </div>
        {cats.map((cat) => {
          const items = info.childItems.filter(
            (i) => i.categoryCode === cat.code
          );
          return (
            <Card key={cat.code}>
              <CardHeader title={cat.nameAr} subtitle={cat.nameFr} />
              {items.length === 0 ? (
                <div className="px-5 py-4 text-xs text-slate-500">
                  {cat.contentPendingFromAdmin
                    ? 'لم تُضف قائمة تقييم لهذه المادة بعد (تُدخل من الإدارة).'
                    : 'لا توجد عناصر مضافة لهذا المستوى.'}
                </div>
              ) : (
                <div className="divide-y divide-sage-100">
                  {items.map((item) => {
                    const found = assessmentMap.get(
                      getAssessmentKey(child.id, item.id, activePeriodId)
                    );
                    const level: AssessmentLevel =
                      found?.level ?? 'not_evaluated';
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-800">
                              {item.titleAr}
                            </span>
                            <span className="rounded-full bg-sage-50 px-2 py-0.5 text-[10px] text-sage-600">
                              {EVALUATION_ITEM_KIND_LABELS[item.kind]}
                            </span>
                          </div>
                          {item.description && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {item.description}
                            </p>
                          )}
                        </div>
                        {isParent ? (
                          <LevelBadge level={level} />
                        ) : (
                          <LevelSelector
                            value={level}
                            compact
                            onChange={(next) =>
                              saveAssessment({
                                childId: child.id,
                                itemId: item.id,
                                periodId: activePeriodId,
                                level: next,
                              })
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isParent ? '/parent' : '/children'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-sage-600 hover:text-emerald-deep"
        >
          <ArrowRight className="h-4 w-4" />
          العودة
        </Link>
        <div className="flex items-center gap-2">
          <Link to={`/reports/${child.id}`}>
            <Button size="sm" variant="gold">
              <FileText className="h-3.5 w-3.5" />
              التقرير الفردي PDF
            </Button>
          </Link>
          {isAdmin && (
            <Button
              size="sm"
              variant="ghost"
              className="text-lvl-not-acquired hover:bg-lvl-not-acquired-bg"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {confirmDelete && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-lvl-not-acquired-border bg-lvl-not-acquired-bg px-4 py-3 text-xs text-lvl-not-acquired">
          <span className="font-semibold">
            حذف ملف الطفل «{child.fullName}» وحساب ولي الأمر المرتبط؟
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="danger" onClick={handleDelete}>
              تأكيد
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmDelete(false)}
            >
              إلغاء
            </Button>
          </div>
        </div>
      )}

      {/* بطاقة الطفل */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            {child.photoUrl ? (
              <img
                src={child.photoUrl}
                alt={child.fullName}
                className="h-16 w-16 rounded-2xl object-cover ring-2 ring-gold-brand/40"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-brand text-xl font-bold text-gold-light">
                {child.fullName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-emerald-deep sm:text-2xl">
                  {child.fullName}
                </h1>
                <span className="rounded-full border border-gold-light bg-gold-soft px-2.5 py-0.5 text-xs font-bold text-gold-dark">
                  {info.classroom?.nameAr} ({info.classroom?.level})
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                <span dir="ltr">{info.levelMeta?.nameFr}</span>
                <span>المربية: {info.teacher?.fullName ?? 'غير معيّنة'}</span>
                <span>السنة: {child.academicYear}</span>
                <span>العمر: {calculateAgeLabel(child.birthDate)}</span>
                <span>الميلاد: {formatArabicDate(child.birthDate)}</span>
              </div>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-3 sm:w-64">
            <div className="rounded-xl border border-gold-light bg-gold-soft/60 p-3 text-center">
              <div className="text-[11px] font-medium text-gold-dark">
                الدورة الأولى
              </div>
              <div className="tabular-nums mt-0.5 text-2xl font-bold text-emerald-deep">
                {info.p1.acquisitionRate}%
              </div>
            </div>
            <div className="rounded-xl border border-emerald-muted bg-emerald-soft/70 p-3 text-center">
              <div className="text-[11px] font-medium text-emerald-brand">
                الدورة الثانية
              </div>
              <div className="tabular-nums mt-0.5 text-2xl font-bold text-emerald-deep">
                {info.p2.acquisitionRate}%
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* التبويبات */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'domains', label: 'المجالات الستة (6)', icon: ClipboardCheck },
            { id: 'subjects', label: 'الإنجليزية والقرآن والقيم', icon: ClipboardCheck },
            { id: 'compare', label: 'مقارنة الفترات', icon: GitCompare },
            { id: 'notes', label: 'الملاحظات والتعليقات', icon: MessageSquare },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold ${
                active
                  ? 'border-emerald-brand bg-emerald-brand text-white'
                  : 'border-sage-200 bg-white text-slate-600'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'domains' && renderCategoryGroup('domain')}
      {tab === 'subjects' && (
        <div className="space-y-4">
          {renderCategoryGroup('subject')}
          {dataset.categories
            .filter((c) => c.kind === 'values')
            .map((cat) => {
              const items = info.childItems.filter(
                (i) => i.categoryCode === cat.code
              );
              return (
                <Card key={cat.code}>
                  <CardHeader title={cat.nameAr} subtitle={cat.nameFr} />
                  <div className="divide-y divide-sage-100">
                    {items.map((item) => {
                      const found = assessmentMap.get(
                        getAssessmentKey(child.id, item.id, activePeriodId)
                      );
                      const level: AssessmentLevel =
                        found?.level ?? 'not_evaluated';
                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-800">
                              {item.titleAr}
                            </div>
                            {item.description && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {item.description}
                              </p>
                            )}
                          </div>
                          {isParent ? (
                            <LevelBadge level={level} />
                          ) : (
                            <LevelSelector
                              value={level}
                              compact
                              onChange={(next) =>
                                saveAssessment({
                                  childId: child.id,
                                  itemId: item.id,
                                  periodId: activePeriodId,
                                  level: next,
                                })
                              }
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
        </div>
      )}

      {tab === 'compare' && (
        <Card>
          <CardHeader title="مقارنة الدورة الأولى والثانية" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-right text-xs">
              <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                <tr>
                  <th className="px-4 py-3 font-semibold">المجال / المادة</th>
                  <th className="px-4 py-3 font-semibold">المهارة / السورة</th>
                  <th className="px-4 py-3 font-semibold">الدورة 1</th>
                  <th className="px-4 py-3 font-semibold">الدورة 2</th>
                  <th className="px-4 py-3 font-semibold">المسار</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sage-100">
                {info.compareRows.map((row) => (
                  <tr key={row.item.id}>
                    <td className="px-4 py-3 font-medium text-sage-600">
                      {row.category.nameAr}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {row.item.titleAr}
                    </td>
                    <td className="px-4 py-3">
                      <LevelBadge level={row.period1Level} compact />
                    </td>
                    <td className="px-4 py-3">
                      <LevelBadge level={row.period2Level} compact />
                    </td>
                    <td className="px-4 py-3">
                      <TrendBadge trend={row.trend} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'notes' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* قسم ملاحظات المربية */}
          <Card>
            <CardHeader
              title={`ملاحظات المربية — ${info.activePeriod?.nameAr ?? ''}`}
              subtitle={
                currentObs?.teacherNoteAuthor
                  ? `آخر تحديث بواسطة: ${currentObs.teacherNoteAuthor}`
                  : 'نقاط القوة والصعوبات والتوجيهات التربوية'
              }
            />
            {isParent ? (
              <div className="space-y-3 p-5 text-xs leading-relaxed">
                <div className="rounded-xl bg-ivory p-3.5">
                  <div className="font-bold text-emerald-brand">نقاط القوة</div>
                  <p className="mt-1 text-slate-700">{strengths || '—'}</p>
                </div>
                <div className="rounded-xl bg-ivory p-3.5">
                  <div className="font-bold text-gold-dark">
                    جوانب تحتاج إلى دعم
                  </div>
                  <p className="mt-1 text-slate-700">{supportNeeded || '—'}</p>
                </div>
                <div className="rounded-xl bg-ivory p-3.5">
                  <div className="font-bold text-emerald-deep">
                    الملاحظة التربوية
                  </div>
                  <p className="mt-1 text-slate-700">{teacherNote || '—'}</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveTeacherNote} className="space-y-3.5 p-5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                    نقاط القوة
                  </label>
                  <textarea
                    value={strengths}
                    onChange={(e) => setStrengths(e.target.value)}
                    rows={2}
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-sm focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                    جوانب تحتاج إلى دعم
                  </label>
                  <textarea
                    value={supportNeeded}
                    onChange={(e) => setSupportNeeded(e.target.value)}
                    rows={2}
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-sm focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                    ملاحظة المربية
                  </label>
                  <textarea
                    value={teacherNote}
                    onChange={(e) => setTeacherNote(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-sm focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <Button type="submit" disabled={savingTeacher}>
                  <Save className="h-4 w-4" />
                  حفظ ملاحظات المربية
                </Button>
              </form>
            )}
          </Card>

          {/* قسم ملاحظات الإدارة والنصائح للأسرة (محمي من تعديل المربية) */}
          <Card>
            <CardHeader
              title={`ملاحظات الإدارة وتوجيهات الأسرة`}
              subtitle={
                currentObs?.adminNoteAuthor
                  ? `آخر تحديث بواسطة: ${currentObs.adminNoteAuthor}`
                  : 'خاصة بالإدارة — لا يمكن للمربية تعديلها'
              }
              icon={<Lock className="h-4 w-4 text-gold-dark" />}
            />
            {isAdmin ? (
              <form onSubmit={handleSaveAdminNote} className="space-y-3.5 p-5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                    الملاحظات الإدارية
                  </label>
                  <textarea
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-sm focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                    النصائح والتوجيهات الموجهة إلى الأسرة
                  </label>
                  <textarea
                    value={parentGuidance}
                    onChange={(e) => setParentGuidance(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-sage-200 p-2.5 text-sm focus:border-emerald-brand focus:outline-none"
                  />
                </div>
                <Button type="submit" variant="gold" disabled={savingAdmin}>
                  <Save className="h-4 w-4" />
                  حفظ ملاحظات الإدارة والتوجيهات
                </Button>
              </form>
            ) : (
              <div className="space-y-3 p-5 text-xs leading-relaxed">
                <div className="rounded-xl bg-ivory p-3.5">
                  <div className="font-bold text-emerald-deep">
                    ملاحظات الإدارة
                  </div>
                  <p className="mt-1 text-slate-700">{adminNote || '—'}</p>
                </div>
                <div className="rounded-xl border border-gold-light bg-gold-soft/60 p-3.5">
                  <div className="font-bold text-gold-dark">
                    النصائح والتوجيهات الموجهة إلى الأسرة
                  </div>
                  <p className="mt-1 text-slate-700">{parentGuidance || '—'}</p>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* تعليقات ولي الأمر المرتبطة بهذه الفترة */}
        <Card>
          <CardHeader
            title={`تعليقات ولي الأمر (${info.activePeriod?.nameAr ?? ''})`}
            subtitle="تفاعل تربوي منضبط مرتبط ببطاقة الطفل وفترة التقييم"
          />
          <div className="space-y-2.5 p-5">
            {dataset.parentComments.filter(
              (c) => c.childId === child.id && c.periodId === activePeriodId
            ).length === 0 ? (
              <p className="text-xs text-slate-500">
                لا توجد تعليقات من ولي الأمر لهذه الفترة بعد.
              </p>
            ) : (
              dataset.parentComments
                .filter(
                  (c) => c.childId === child.id && c.periodId === activePeriodId
                )
                .map((cm) => (
                  <div
                    key={cm.id}
                    className="rounded-xl border border-sage-200 bg-ivory/70 p-3 text-xs"
                  >
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <strong className="text-emerald-deep">
                        {cm.authorName}
                      </strong>
                      <span>
                        {new Date(cm.createdAt).toLocaleDateString('ar-MA')}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{cm.text}</p>
                  </div>
                ))
            )}
          </div>
        </Card>
        </div>
      )}
    </div>
  );
}
