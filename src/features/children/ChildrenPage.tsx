import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Edit3,
  Eye,
  FileText,
  Mail,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  calculateAgeLabel,
  computeMetricsForScope,
} from '../../domain/calculations/progress';
import { EDUCATION_LEVEL_MAP } from '../../domain/constants/catalog';
import type { Child } from '../../domain/models/types';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
} from '../../components/ui/Primitives';
import { ProgressBar } from '../../components/assessment/AssessmentControls';
import { ChildFormModal } from './ChildFormModal';

export function ChildrenPage() {
  const {
    session,
    dataset,
    assessmentMap,
    activePeriodId,
    transferChild,
    resendInvitation,
    notify,
  } = useSanabel();

  const [search, setSearch] = useState('');
  const [classroomFilter, setClassroomFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingChild, setEditingChild] = useState<Child | null>(null);

  const [transferTarget, setTransferTarget] = useState<Child | null>(null);
  const [toClassroomId, setToClassroomId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const isAdmin = session?.role === 'admin';

  const rows = useMemo(() => {
    if (!dataset) return [];
    const q = search.trim().toLowerCase();
    return dataset.children
      .filter((c) => {
        if (classroomFilter !== 'all' && c.classroomId !== classroomFilter) {
          return false;
        }
        if (
          q &&
          !c.fullName.toLowerCase().includes(q) &&
          !c.code.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((child) => {
        const classroom = dataset.classrooms.find(
          (cl) => cl.id === child.classroomId
        );
        const teacher = dataset.teachers.find(
          (t) => t.id === classroom?.teacherId
        );
        const metrics = computeMetricsForScope(
          [child],
          dataset.classrooms,
          dataset.evaluationItems,
          assessmentMap,
          activePeriodId
        );
        return { child, classroom, teacher, metrics };
      });
  }, [dataset, assessmentMap, activePeriodId, search, classroomFilter]);

  if (!dataset) return null;

  const openTransfer = (child: Child) => {
    setTransferTarget(child);
    const other = dataset.classrooms.find((c) => c.id !== child.classroomId);
    setToClassroomId(other?.id ?? child.classroomId);
    setTransferReason('');
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    try {
      await transferChild({
        childId: transferTarget.id,
        toClassroomId,
        reason: transferReason,
      });
      setTransferTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر النقل.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? 'الأطفال والربط بالأقسام' : 'أطفال قسمي'}
        subtitle={
          isAdmin
            ? 'تسجيل الطفل ينشئ حساب ولي الأمر تلقائياً ويربطه بالقسم والمربية دون أي بريد وهمي'
            : 'أطفال القسم المسند إليك فقط'
        }
        actions={
          isAdmin && (
            <Button
              onClick={() => {
                setEditingChild(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              إضافة طفل
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 md:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو رمز الطفل..."
              className="h-10 w-full rounded-xl border border-sage-200 bg-ivory/60 pr-9 pl-3 text-sm focus:border-emerald-brand focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setClassroomFilter('all')}
              className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                classroomFilter === 'all'
                  ? 'border-emerald-brand bg-emerald-brand text-white'
                  : 'border-sage-200 bg-white text-slate-600'
              }`}
            >
              الكل ({dataset.children.length})
            </button>
            {dataset.classrooms.map((c) => {
              const count = dataset.children.filter(
                (ch) => ch.classroomId === c.id
              ).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setClassroomFilter(c.id)}
                  className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    classroomFilter === c.id
                      ? 'border-emerald-brand bg-emerald-brand text-white'
                      : 'border-sage-200 bg-white text-slate-600'
                  }`}
                >
                  {c.nameAr} ({c.level}) • {count}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="لا توجد ملفات أطفال مطابقة"
          description="أضف طفلاً جديداً أو غيّر كلمات البحث."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ child, classroom, teacher, metrics }) => {
            const levelMeta = classroom
              ? EDUCATION_LEVEL_MAP[classroom.level]
              : null;
            const initials = child.fullName
              .split(' ')
              .slice(0, 2)
              .map((w) => w[0])
              .join('');
            return (
              <Card
                key={child.id}
                className="flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      {child.photoUrl ? (
                        <img
                          src={child.photoUrl}
                          alt={child.fullName}
                          className="h-12 w-12 rounded-2xl object-cover ring-1 ring-sage-200"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-soft text-sm font-bold text-emerald-deep">
                          {initials}
                        </div>
                      )}
                      <div>
                        <h3 className="text-base font-bold text-emerald-deep">
                          {child.fullName}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {calculateAgeLabel(child.birthDate)} •{' '}
                          <span className="font-mono">{child.code}</span>
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-gold-light bg-gold-soft px-2.5 py-0.5 text-[11px] font-bold text-gold-dark">
                      {classroom?.level}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1 rounded-xl bg-sage-50/80 px-3 py-2 text-xs text-slate-600">
                    <div>
                      القسم:{' '}
                      <strong className="text-emerald-deep">
                        {classroom?.nameAr}
                      </strong>{' '}
                      <span className="text-[10px] text-slate-400" dir="ltr">
                        ({levelMeta?.nameFr})
                      </span>
                    </div>
                    <div>
                      المربية:{' '}
                      <strong className="text-slate-700">
                        {teacher?.fullName ?? 'غير معيّنة'}
                      </strong>
                    </div>
                    {isAdmin && child.guardianEmail && (
                      <div className="truncate font-mono text-[11px] text-slate-500" dir="ltr">
                        {child.guardianEmail}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-600">
                        نسبة الاكتساب ({metrics.evaluatedCount}/{metrics.total}{' '}
                        مُقيّم)
                      </span>
                      <span className="tabular-nums font-bold text-emerald-brand">
                        {metrics.acquisitionRate}%
                      </span>
                    </div>
                    <ProgressBar value={metrics.acquisitionRate} height="h-2" />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-sage-100 pt-3">
                  <Link to={`/children/${child.id}`} className="flex-1">
                    <Button size="sm" variant="primary" className="w-full">
                      <Eye className="h-3.5 w-3.5" />
                      الملف والتقييم
                    </Button>
                  </Link>
                  <Link to={`/reports/${child.id}`}>
                    <Button size="sm" variant="secondary" title="تقرير PDF">
                      <FileText className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                  {isAdmin && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openTransfer(child)}
                        title="نقل إلى قسم آخر"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingChild(child);
                          setModalOpen(true);
                        }}
                        title="تعديل"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      {child.parentAccountId && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            resendInvitation(child.parentAccountId!)
                          }
                          title="مسودة دعوة ولي الأمر"
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ChildFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingChild={editingChild}
      />

      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title={`نقل الطفل — ${transferTarget?.fullName ?? ''}`}
        subtitle="يحافظ النظام على السجل التاريخي للتقييمات والتنقلات دون تكرار ملف الطفل"
        size="sm"
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              القسم الجديد
            </label>
            <select
              value={toClassroomId}
              onChange={(e) => setToClassroomId(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
            >
              {dataset.classrooms
                .filter((c) => c.id !== transferTarget?.classroomId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameAr} — {c.level} ({c.code})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              سبب النقل (اختياري)
            </label>
            <input
              type="text"
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-sage-100 pt-3">
            <Button variant="outline" onClick={() => setTransferTarget(null)}>
              إلغاء
            </Button>
            <Button type="submit">تأكيد النقل</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
