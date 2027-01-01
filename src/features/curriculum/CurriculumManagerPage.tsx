import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarPlus,
  Edit3,
  Eye,
  EyeOff,
  FolderPlus,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  evaluationCategoryFormSchema,
  evaluationItemFormSchema,
  periodFormSchema,
} from '../../application/validators/schemas';
import {
  EDUCATION_LEVELS,
  EVALUATION_ITEM_KIND_LABELS,
} from '../../domain/constants/catalog';
import type {
  CategoryCode,
  EducationLevel,
  EvaluationGroupKind,
  EvaluationItem,
  EvaluationItemKind,
} from '../../domain/models/types';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  Modal,
  PageHeader,
} from '../../components/ui/Primitives';

export function CurriculumManagerPage() {
  const {
    dataset,
    createCategory,
    createEvaluationItem,
    updateEvaluationItem,
    toggleEvaluationItemActive,
    reorderEvaluationItem,
    deleteEvaluationItem,
    upsertQuranIndicator,
    deleteQuranIndicator,
    createPeriod,
  } = useSanabel();

  const [activeCode, setActiveCode] = useState<CategoryCode>('dom_self_env');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editing, setEditing] = useState<EvaluationItem | null>(null);
  const [kind, setKind] = useState<EvaluationItemKind>('skill');
  const [titleAr, setTitleAr] = useState('');
  const [titleFr, setTitleFr] = useState('');
  const [quranReference, setQuranReference] = useState('');
  const [description, setDescription] = useState('');
  const [levels, setLevels] = useState<EducationLevel[]>(['PS', 'MS', 'GS']);
  const [error, setError] = useState<string | null>(null);

  // إضافة مجال جديد
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catNameAr, setCatNameAr] = useState('');
  const [catNameFr, setCatNameFr] = useState('');
  const [catKind, setCatKind] = useState<EvaluationGroupKind>('domain');
  const [catDesc, setCatDesc] = useState('');

  // إضافة فترة تقييم جديدة
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [perNameAr, setPerNameAr] = useState('');
  const [perNameFr, setPerNameFr] = useState('');
  const [perStart, setPerStart] = useState('2027-03-01');
  const [perEnd, setPerEnd] = useState('2027-06-25');
  const [perNote, setPerNote] = useState('');

  // إضافة مؤشر قرآني
  const [newIndTitle, setNewIndTitle] = useState('');
  const [newIndDesc, setNewIndDesc] = useState('');

  if (!dataset) return null;

  const domainCats = dataset.categories.filter((c) => c.kind === 'domain');
  const otherCats = dataset.categories.filter((c) => c.kind !== 'domain');
  const activeCat =
    dataset.categories.find((c) => c.code === activeCode) ??
    dataset.categories[0];

  const items = dataset.evaluationItems
    .filter((i) => i.categoryCode === activeCat?.code)
    .sort((a, b) => a.order - b.order);

  const openCreateItem = () => {
    setEditing(null);
    setKind(
      activeCat?.code === 'quran'
        ? 'quran_surah'
        : activeCat?.kind === 'values'
          ? 'behavior_indicator'
          : 'skill'
    );
    setTitleAr('');
    setTitleFr('');
    setQuranReference('');
    setDescription('');
    setLevels(['PS', 'MS', 'GS']);
    setError(null);
    setItemModalOpen(true);
  };

  const openEditItem = (item: EvaluationItem) => {
    setEditing(item);
    setKind(item.kind);
    setTitleAr(item.titleAr);
    setTitleFr(item.titleFr ?? '');
    setQuranReference(item.quranReference ?? '');
    setDescription(item.description);
    setLevels([...item.levels]);
    setError(null);
    setItemModalOpen(true);
  };

  const toggleLevel = (lvl: EducationLevel) => {
    setLevels((prev) =>
      prev.includes(lvl) ? prev.filter((x) => x !== lvl) : [...prev, lvl]
    );
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCat) return;
    setError(null);
    const parsed = evaluationItemFormSchema.safeParse({
      categoryCode: activeCat.code,
      kind,
      titleAr,
      titleFr,
      quranReference: activeCat.code === 'quran' ? quranReference : undefined,
      description,
      levels,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'يرجى التحقق من البيانات.');
      return;
    }
    if (editing) await updateEvaluationItem(editing.id, parsed.data);
    else await createEvaluationItem(parsed.data);
    setItemModalOpen(false);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = evaluationCategoryFormSchema.safeParse({
      nameAr: catNameAr,
      nameFr: catNameFr,
      kind: catKind,
      description: catDesc,
    });
    if (!parsed.success) return;
    await createCategory(parsed.data);
    setCatNameAr('');
    setCatNameFr('');
    setCatDesc('');
    setCatModalOpen(false);
  };

  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = periodFormSchema.safeParse({
      nameAr: perNameAr,
      nameFr: perNameFr,
      startDate: perStart,
      endDate: perEnd,
      durationNote: perNote,
    });
    if (!parsed.success) return;
    await createPeriod(parsed.data);
    setPerNameAr('');
    setPerNameFr('');
    setPerNote('');
    setPeriodModalOpen(false);
  };

  const handleAddQuranIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIndTitle.trim()) return;
    await upsertQuranIndicator({
      titleAr: newIndTitle,
      description: newIndDesc,
      order: dataset.quranIndicators.length + 1,
      isActive: true,
    });
    setNewIndTitle('');
    setNewIndDesc('');
  };

  const renderPill = (cat: (typeof dataset.categories)[number]) => {
    const count = dataset.evaluationItems.filter(
      (i) => i.categoryCode === cat.code && i.isActive
    ).length;
    const active = cat.code === activeCat?.code;
    return (
      <button
        key={cat.code}
        type="button"
        onClick={() => setActiveCode(cat.code)}
        className={`cursor-pointer rounded-xl border p-3 text-right transition-all ${
          active
            ? 'border-emerald-brand bg-emerald-brand text-white shadow-sm'
            : 'border-sage-200 bg-white text-slate-800 hover:bg-sage-50'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-bold">{cat.nameAr}</span>
          <span
            className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-bold ${
              active
                ? 'bg-white/15 text-gold-light'
                : 'bg-sage-100 text-sage-600'
            }`}
          >
            {count}
          </span>
        </div>
        {cat.contentPendingFromAdmin && count === 0 && (
          <div
            className={`mt-1 text-[10px] ${
              active ? 'text-gold-light' : 'text-gold-dark'
            }`}
          >
            بانتظار الإدخال
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="إدارة مجالات التقييم والمهارات والفترات"
        subtitle="المجالات الستة + الإنجليزية + القرآن الكريم (الحزب الأخير ومؤشراته) + القيم والعبادات والسلوكات + إدارة فترات التقييم"
        actions={
          <>
            <Button variant="outline" onClick={() => setPeriodModalOpen(true)}>
              <CalendarPlus className="h-4 w-4" />
              إضافة فترة تقييم
            </Button>
            <Button variant="secondary" onClick={() => setCatModalOpen(true)}>
              <FolderPlus className="h-4 w-4" />
              إضافة مجال جديد
            </Button>
            <Button onClick={openCreateItem}>
              <Plus className="h-4 w-4" />
              {activeCat?.code === 'quran'
                ? 'إضافة سورة / مقطع'
                : 'إضافة مهارة / مؤشر'}
            </Button>
          </>
        }
      />

      {/* فترات التقييم المسجّلة */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-emerald-deep">
            فترات التقييم المسجّلة ({dataset.periods.length}) — لا تُحذف الفترات
            السابقة عند إضافة فترة جديدة:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {dataset.periods.map((p) => (
              <span
                key={p.id}
                className="rounded-full border border-sage-200 bg-ivory px-3 py-1 text-[11px] font-semibold text-emerald-deep"
              >
                {p.nameAr}{' '}
                <span className="font-mono text-[10px] text-slate-400">
                  ({p.startDate} → {p.endDate})
                </span>
              </span>
            ))}
          </div>
        </div>
      </Card>

      {/* المجالات الستة + المحاور الإضافية */}
      <div className="space-y-3">
        <div>
          <div className="mb-2 text-xs font-bold text-emerald-deep">
            أ. المجالات الستة للتعليم الأولي
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {domainCats.map(renderPill)}
          </div>
        </div>
        <div>
          <div className="mb-2 text-xs font-bold text-emerald-deep">
            ب. اللغة الإنجليزية والقرآن الكريم والقيم والعبادات والسلوكات
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {otherCats.map(renderPill)}
          </div>
        </div>
      </div>

      {/* إدارة مؤشرات القرآن الكريم عند تحديد محور القرآن */}
      {activeCat?.code === 'quran' && (
        <Card>
          <CardHeader
            title="المؤشرات التربوية لتقييم القرآن الكريم (قابلة للتعديل)"
            subtitle="تُطبّق هذه المؤشرات على السور والمقاطع المبرمجة بدلاً من الاقتصار على الحفظ فقط"
            icon={<Sparkles className="h-4 w-4 text-gold-dark" />}
          />
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap gap-2">
              {dataset.quranIndicators.map((qi) => (
                <div
                  key={qi.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-gold-light bg-gold-soft/70 px-3 py-1.5 text-xs font-semibold text-emerald-deep"
                >
                  <span>{qi.titleAr}</span>
                  <button
                    type="button"
                    onClick={() => deleteQuranIndicator(qi.id)}
                    className="cursor-pointer text-lvl-not-acquired hover:opacity-80"
                    title="حذف المؤشر"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
            <form
              onSubmit={handleAddQuranIndicator}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={newIndTitle}
                onChange={(e) => setNewIndTitle(e.target.value)}
                placeholder="إضافة مؤشر تربوي جديد (مثال: احترام الوقف والابتداء)..."
                className="h-9 flex-1 rounded-xl border border-sage-200 px-3 text-xs"
              />
              <input
                type="text"
                value={newIndDesc}
                onChange={(e) => setNewIndDesc(e.target.value)}
                placeholder="وصف مختصر (اختياري)"
                className="h-9 flex-1 rounded-xl border border-sage-200 px-3 text-xs"
              />
              <Button size="sm" type="submit" variant="gold">
                <Plus className="h-3.5 w-3.5" />
                إضافة مؤشر
              </Button>
            </form>
          </div>
        </Card>
      )}

      {/* قائمة عناصر التقييم */}
      {items.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title={`لا توجد عناصر مضافة في «${activeCat?.nameAr ?? ''}» بعد`}
          description="أضف المهارات أو السور والمقاطع المعتمدة من الزر أعلاه لتظهر للمربيات وفي بطاقة الطفل."
          action={<Button onClick={openCreateItem}>إضافة أول عنصر</Button>}
        />
      ) : (
        <Card>
          <CardHeader
            title={activeCat?.nameAr ?? ''}
            subtitle={`${activeCat?.nameFr ?? ''} • ${items.length} عنصر`}
          />
          <div className="divide-y divide-sage-100">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                  !item.isActive ? 'bg-slate-50/70 opacity-65' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums text-xs font-bold text-slate-400">
                      {idx + 1}.
                    </span>
                    <span className="text-sm font-semibold text-emerald-deep">
                      {item.titleAr}
                    </span>
                    <span className="rounded-full border border-sage-200 bg-sage-50 px-2 py-0.5 text-[10px] font-medium text-sage-600">
                      {EVALUATION_ITEM_KIND_LABELS[item.kind]}
                    </span>
                    {!item.isActive && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        مخفية
                      </span>
                    )}
                    {item.quranReference && (
                      <span className="rounded-full border border-gold-light bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold-dark">
                        {item.quranReference}
                      </span>
                    )}
                  </div>
                  {item.description && (
                    <p className="mt-1 text-xs text-slate-500">
                      {item.description}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.levels.map((lvl) => (
                      <span
                        key={lvl}
                        className="rounded-md bg-emerald-soft px-2 py-0.5 text-[10px] font-bold text-emerald-deep"
                      >
                        {lvl}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={idx === 0}
                    onClick={() => reorderEvaluationItem(item.id, 'up')}
                    title="أعلى"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={idx === items.length - 1}
                    onClick={() => reorderEvaluationItem(item.id, 'down')}
                    title="أسفل"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      toggleEvaluationItemActive(item.id, !item.isActive)
                    }
                    title={item.isActive ? 'إخفاء المهارة' : 'إظهار المهارة'}
                  >
                    {item.isActive ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEditItem(item)}
                    title="تعديل"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-lvl-not-acquired hover:bg-lvl-not-acquired-bg"
                    onClick={() => deleteEvaluationItem(item.id)}
                    title="حذف"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* نافذة إضافة / تعديل مهارة */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={
          editing
            ? `تعديل — ${activeCat?.nameAr ?? ''}`
            : `إضافة عنصر — ${activeCat?.nameAr ?? ''}`
        }
        size="md"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-lvl-not-acquired-border bg-lvl-not-acquired-bg px-3 py-2 text-xs text-lvl-not-acquired">
              {error}
            </div>
          )}
          {activeCat?.code === 'quran' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                  نوع العنصر
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(['quran_surah', 'quran_passage', 'skill'] as const).map(
                    (k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKind(k)}
                        className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                          kind === k
                            ? 'border-emerald-brand bg-emerald-brand text-white'
                            : 'border-sage-200 bg-white text-slate-600'
                        }`}
                      >
                        {EVALUATION_ITEM_KIND_LABELS[k]}
                      </button>
                    )
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                  المرجع / الآيات (اختياري)
                </label>
                <input
                  type="text"
                  value={quranReference}
                  onChange={(e) => setQuranReference(e.target.value)}
                  placeholder="مثال: الآيات 1-10"
                  className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              العنوان بالعربية *
            </label>
            <input
              type="text"
              value={titleAr}
              onChange={(e) => setTitleAr(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              العنوان بالفرنسية أو الإنجليزية (اختياري)
            </label>
            <input
              type="text"
              value={titleFr}
              onChange={(e) => setTitleFr(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              المستويات المستهدفة *
            </label>
            <div className="flex flex-wrap gap-2">
              {EDUCATION_LEVELS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => toggleLevel(l.id)}
                  className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    levels.includes(l.id)
                      ? 'border-emerald-brand bg-emerald-soft text-emerald-deep'
                      : 'border-sage-200 bg-white text-slate-500'
                  }`}
                >
                  {l.nameFr}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              وصف مختصر للملاحظة التربوية
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-sage-200 p-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-sage-100 pt-3">
            <Button variant="outline" onClick={() => setItemModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">{editing ? 'حفظ' : 'إضافة'}</Button>
          </div>
        </form>
      </Modal>

      {/* نافذة إضافة مجال جديد */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="إضافة مجال تقييم جديد"
        size="sm"
      >
        <form onSubmit={handleCreateCategory} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              اسم المجال بالعربية *
            </label>
            <input
              type="text"
              value={catNameAr}
              onChange={(e) => setCatNameAr(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              الاسم بالفرنسية (اختياري)
            </label>
            <input
              type="text"
              value={catNameFr}
              onChange={(e) => setCatNameFr(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              التصنيف
            </label>
            <select
              value={catKind}
              onChange={(e) =>
                setCatKind(e.target.value as EvaluationGroupKind)
              }
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
            >
              <option value="domain">مجال تربوي</option>
              <option value="subject">مادة / لغة</option>
              <option value="values">قيم وسلوكات</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              وصف مختصر
            </label>
            <textarea
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-sage-200 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCatModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">إضافة المجال</Button>
          </div>
        </form>
      </Modal>

      {/* نافذة إضافة فترة تقييم جديدة */}
      <Modal
        open={periodModalOpen}
        onClose={() => setPeriodModalOpen(false)}
        title="إضافة فترة تقييم جديدة"
        subtitle="تُضاف الفترة الجديدة دون حذف أي تقييمات من الفترات السابقة"
        size="sm"
      >
        <form onSubmit={handleCreatePeriod} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              اسم الفترة بالعربية *
            </label>
            <input
              type="text"
              value={perNameAr}
              onChange={(e) => setPerNameAr(e.target.value)}
              placeholder="مثال: التقييم التشخيصي / الدورة الثالثة"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              الاسم بالفرنسية (اختياري)
            </label>
            <input
              type="text"
              value={perNameFr}
              onChange={(e) => setPerNameFr(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                تاريخ البداية *
              </label>
              <input
                type="date"
                value={perStart}
                onChange={(e) => setPerStart(e.target.value)}
                className="h-10 w-full rounded-xl border border-sage-200 px-2.5 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                تاريخ النهاية *
              </label>
              <input
                type="date"
                value={perEnd}
                onChange={(e) => setPerEnd(e.target.value)}
                className="h-10 w-full rounded-xl border border-sage-200 px-2.5 text-xs"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPeriodModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ الفترة</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
