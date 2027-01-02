import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  Filter,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AssignmentDto,
  ChildDto,
  ClassDto,
  LevelDto,
  TeacherDto,
} from '../../domain/officialTypes';
import { Button, Card, EmptyState } from '../../components/ui/Primitives';

interface AdminChildrenDirectoryProps {
  childrenList: ChildDto[];
  levels: LevelDto[];
  classes: ClassDto[];
  teachers: TeacherDto[];
  assignments: AssignmentDto[];
  onAddChild: () => void;
  onEditChild: (child: ChildDto) => void;
  onDeleteChild: (child: ChildDto) => void;
  onPrintChildrenList: (childrenToPrint: ChildDto[]) => void;
}

type GroupMode = 'class' | 'level' | 'none';

export function AdminChildrenDirectory({
  childrenList,
  levels,
  classes,
  teachers,
  assignments,
  onAddChild,
  onEditChild,
  onDeleteChild,
  onPrintChildrenList,
}: AdminChildrenDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [teacherFilter, setTeacherFilter] = useState('all');
  const [groupMode, setGroupMode] = useState<GroupMode>('class');
  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = useState(1);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // ربط كل قسم بأساتذته المسندين لتصفية سريعة وفورية
  const classIdsByTeacher = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const a of assignments) {
      if (!map.has(a.teacherId)) map.set(a.teacherId, new Set());
      map.get(a.teacherId)!.add(a.classId);
    }
    return map;
  }, [assignments]);

  const teacherNamesByClass = useMemo(() => {
    const map = new Map<string, string[]>();
    const nameMap = new Map(teachers.map((t) => [t.id, t.fullName]));
    for (const a of assignments) {
      const name = a.teacherName || nameMap.get(a.teacherId);
      if (!name) continue;
      if (!map.has(a.classId)) map.set(a.classId, []);
      const arr = map.get(a.classId)!;
      if (!arr.includes(name)) arr.push(name);
    }
    return map;
  }, [assignments, teachers]);

  const availableClasses = useMemo(
    () =>
      classes.filter(
        (c) => levelFilter === 'all' || c.levelId === levelFilter
      ),
    [classes, levelFilter]
  );

  const filteredChildren = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allowedClassesForTeacher =
      teacherFilter !== 'all' ? classIdsByTeacher.get(teacherFilter) || new Set<string>() : null;

    return childrenList.filter((ch) => {
      if (levelFilter !== 'all' && ch.levelId !== levelFilter) return false;
      if (classFilter !== 'all' && ch.classId !== classFilter) return false;
      if (allowedClassesForTeacher && !allowedClassesForTeacher.has(ch.classId)) {
        return false;
      }
      if (q) {
        const hay = `${ch.fullName} ${ch.massarCode || ''} ${ch.classCode} ${ch.levelNameFr} ${ch.levelCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [childrenList, levelFilter, classFilter, teacherFilter, searchQuery, classIdsByTeacher]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    levelFilter !== 'all' ||
    classFilter !== 'all' ||
    teacherFilter !== 'all';

  // إعادة الصفحة إلى 1 عند تغيّر أي تصفية
  useEffect(() => {
    setPage(1);
  }, [searchQuery, levelFilter, classFilter, teacherFilter, groupMode, pageSize]);

  const groupedChildren = useMemo(() => {
    if (groupMode === 'none') return [];
    const groups = new Map<
      string,
      { key: string; title: string; subtitle: string; items: ChildDto[] }
    >();

    for (const ch of filteredChildren) {
      const key = groupMode === 'level' ? ch.levelId : ch.classId;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          title:
            groupMode === 'level'
              ? `${ch.levelNameFr} (${ch.levelCode})`
              : `${ch.classCode} — ${ch.levelNameFr}`,
          subtitle:
            groupMode === 'level'
              ? ch.levelNameAr
              : (teacherNamesByClass.get(ch.classId) || []).slice(0, 3).join(' • '),
          items: [],
        });
      }
      groups.get(key)!.items.push(ch);
    }

    return Array.from(groups.values());
  }, [filteredChildren, groupMode, teacherNamesByClass]);

  // عند وجود بحث نصي أو تصفية محددة نفتح المجموعات المطابقة تلقائياً لتسهيل الوصول الفوري
  useEffect(() => {
    if (groupMode === 'none') return;
    if (hasActiveFilters && groupedChildren.length <= 3) {
      const next: Record<string, boolean> = {};
      for (const g of groupedChildren) next[g.key] = true;
      setExpandedGroups(next);
    } else if (!hasActiveFilters) {
      setExpandedGroups({});
    }
  }, [hasActiveFilters, groupedChildren, groupMode]);

  const totalPages = Math.max(1, Math.ceil(filteredChildren.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedFlatChildren = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredChildren.slice(start, start + pageSize);
  }, [filteredChildren, safePage, pageSize]);

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAllGroups = () => {
    const next: Record<string, boolean> = {};
    for (const g of groupedChildren) next[g.key] = true;
    setExpandedGroups(next);
  };

  const collapseAllGroups = () => {
    setExpandedGroups({});
  };

  const resetFilters = () => {
    setSearchQuery('');
    setLevelFilter('all');
    setClassFilter('all');
    setTeacherFilter('all');
    setPage(1);
  };

  const renderChildTable = (items: ChildDto[]) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[660px] text-right text-xs">
        <thead className="border-b border-sage-200 bg-sage-50/80 text-emerald-deep">
          <tr>
            <th className="px-4 py-2.5 font-semibold">الاسم الكامل للطفل</th>
            <th className="px-4 py-2.5 font-semibold">المستوى</th>
            <th className="px-4 py-2.5 font-semibold">القسم</th>
            <th className="px-4 py-2.5 font-semibold">حساب ولي الأمر</th>
            <th className="px-4 py-2.5 font-semibold">إجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sage-100">
          {items.map((ch) => (
            <tr key={ch.id} className="hover:bg-ivory/60">
              <td className="px-4 py-2.5 font-semibold text-emerald-deep">
                <div>{ch.fullName}</div>
                {(ch.massarCode || ch.birthDate) && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-normal text-slate-500" dir="ltr">
                    {ch.massarCode && (
                      <span className="rounded bg-[#FAF6EE] px-1.5 py-0.5 font-mono font-bold text-[#7A1C32]">
                        {ch.massarCode}
                      </span>
                    )}
                    {ch.birthDate && <span>🎂 {ch.birthDate}</span>}
                  </div>
                )}
              </td>
              <td className="px-4 py-2.5 text-slate-700" dir="ltr">
                {ch.levelNameFr}
              </td>
              <td className="px-4 py-2.5">
                <span className="rounded-lg border border-gold-light bg-gold-soft px-2.5 py-0.5 font-mono font-bold text-gold-dark">
                  {ch.classCode}
                </span>
              </td>
              <td className="px-4 py-2.5 text-slate-600">
                {ch.parents && ch.parents.length > 0 ? (
                  ch.parents.map((p) => (
                    <span
                      key={p.id}
                      className="inline-block rounded bg-emerald-soft px-2 py-0.5 font-mono text-[11px] text-emerald-deep"
                      dir="ltr"
                    >
                      {p.username || p.email}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">غير مربوط بعد</span>
                )}
              </td>
              <td className="px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onEditChild(ch)}
                    title="تعديل بيانات الطفل"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => onDeleteChild(ch)}
                    title="حذف الطفل"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* شريط البحث والتصفية المتقدمة */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sage-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
              <Filter className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-emerald-deep">
                دليل الأطفال المنظّم ({filteredChildren.length} من أصل {childrenList.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                ابحث بالاسم أو صفّ حسب المستوى والقسم والمربية، وافتح المجموعة المطلوبة فقط دون تمرير طويل.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onPrintChildrenList(filteredChildren)}
              disabled={filteredChildren.length === 0}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>طباعة اللائحة</span>
            </Button>
            <Button size="sm" onClick={onAddChild}>
              <Plus className="h-4 w-4" />
              <span>تسجيل طفل جديد</span>
            </Button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {/* خانة البحث بالاسم أو النسب */}
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم أو النسب..."
              className="h-10 w-full rounded-xl border border-sage-200 bg-ivory/40 pr-9 pl-3 text-xs font-medium text-slate-800 focus:border-emerald-brand focus:bg-white focus:outline-none"
            />
          </div>

          {/* تصفية حسب المستوى */}
          <select
            value={levelFilter}
            onChange={(e) => {
              setLevelFilter(e.target.value);
              setClassFilter('all');
            }}
            className="h-10 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">كل المستويات (PS / MS / GS)</option>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} — {l.nameFr}
              </option>
            ))}
          </select>

          {/* تصفية حسب القسم */}
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-10 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">كل الأقسام ({availableClasses.length})</option>
            {availableClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} ({c.levelCode})
              </option>
            ))}
          </select>

          {/* تصفية حسب المربية أو الأستاذ */}
          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="h-10 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">كل المربيات والأساتذة</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName}
              </option>
            ))}
          </select>
        </div>

        {/* شريط طريقة العرض والتحكم في المجموعات والصفحات */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-sage-100 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-600">طريقة العرض:</span>
            <select
              value={groupMode}
              onChange={(e) => setGroupMode(e.target.value as GroupMode)}
              className="h-8 rounded-lg border border-sage-200 bg-sage-50/70 px-2.5 text-xs font-bold text-emerald-deep"
            >
              <option value="class">مجموعات حسب القسم (قابلة للطيّ)</option>
              <option value="level">مجموعات حسب المستوى (PS / MS / GS)</option>
              <option value="none">قائمة مقسّمة إلى صفحات</option>
            </select>

            {groupMode !== 'none' && groupedChildren.length > 0 && (
              <>
                <Button size="sm" variant="outline" onClick={expandAllGroups}>
                  إظهار الكل
                </Button>
                <Button size="sm" variant="outline" onClick={collapseAllGroups}>
                  إخفاء الكل
                </Button>
              </>
            )}

            {groupMode === 'none' && (
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-8 rounded-lg border border-sage-200 bg-white px-2 text-xs font-semibold text-slate-700"
              >
                <option value={10}>10 أطفال / صفحة</option>
                <option value={15}>15 طفلاً / صفحة</option>
                <option value={25}>25 طفلاً / صفحة</option>
              </select>
            )}
          </div>

          {hasActiveFilters && (
            <Button size="sm" variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>مسح التصفيات</span>
            </Button>
          )}
        </div>
      </Card>

      {/* عرض النتائج */}
      {filteredChildren.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="لا توجد نتائج مطابقة للبحث"
          description={
            hasActiveFilters
              ? 'جرّب تعديل معايير البحث أو مسح التصفيات لعرض الأطفال.'
              : 'قم بتسجيل أطفال المؤسسة الفعليين ليظهروا هنا.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={resetFilters}>
                مسح التصفيات
              </Button>
            ) : (
              <Button onClick={onAddChild}>
                <Plus className="h-4 w-4" />
                إضافة أول طفل
              </Button>
            )
          }
        />
      ) : groupMode === 'none' ? (
        <Card>
          {renderChildTable(paginatedFlatChildren)}

          {/* شريط التنقل بين الصفحات */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sage-200 bg-sage-50/50 px-4 py-3 text-xs">
            <span className="font-semibold text-slate-600">
              عرض {(safePage - 1) * pageSize + 1} –{' '}
              {Math.min(safePage * pageSize, filteredChildren.length)} من أصل{' '}
              <strong className="text-emerald-deep">{filteredChildren.length}</strong> طفل
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronRight className="h-3.5 w-3.5" />
                <span>السابق</span>
              </Button>
              <span className="rounded-lg border border-sage-200 bg-white px-3 py-1 font-bold tabular-nums text-emerald-deep">
                صفحة {safePage} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>التالي</span>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {groupedChildren.map((grp) => {
            const isOpen = Boolean(expandedGroups[grp.key]);
            return (
              <Card key={grp.key} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleGroup(grp.key)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 bg-white px-4 py-3 text-right transition hover:bg-sage-50/60"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                    <div>
                      <div className="text-sm font-extrabold text-emerald-deep" dir="auto">
                        {grp.title}
                      </div>
                      {grp.subtitle && (
                        <div className="text-[11px] text-slate-500">{grp.subtitle}</div>
                      )}
                    </div>
                  </div>

                  <span className="rounded-full border border-sage-200 bg-sage-50 px-3 py-1 text-xs font-extrabold text-emerald-deep">
                    {grp.items.length} طفل
                  </span>
                </button>

                {isOpen && (
                  <div className="border-t border-sage-100">
                    {renderChildTable(grp.items)}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
