import { useState } from 'react';
import { Edit3, Plus, School, Users } from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import { classroomFormSchema } from '../../application/validators/schemas';
import {
  EDUCATION_LEVELS,
  EDUCATION_LEVEL_MAP,
} from '../../domain/constants/catalog';
import type { Classroom, EducationLevel } from '../../domain/models/types';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
} from '../../components/ui/Primitives';

export function ClassroomsPage() {
  const {
    dataset,
    createClassroom,
    updateClassroom,
    assignTeacherToClassroom,
    notify,
  } = useSanabel();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [nameAr, setNameAr] = useState('');
  const [level, setLevel] = useState<EducationLevel>('PS');
  const [teacherId, setTeacherId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  if (!dataset) return null;

  const openCreate = () => {
    setEditing(null);
    setNameAr('');
    setLevel('PS');
    setTeacherId('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (cls: Classroom) => {
    setEditing(cls);
    setNameAr(cls.nameAr);
    setLevel(cls.level);
    setTeacherId(cls.teacherId ?? '');
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = classroomFormSchema.safeParse({
      nameAr,
      level,
      teacherId: teacherId || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'بيانات القسم غير مكتملة.');
      return;
    }
    try {
      if (editing) {
        await updateClassroom(editing.id, parsed.data);
      } else {
        await createClassroom(parsed.data);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ القسم.');
    }
  };

  const handleAssign = async (classroomId: string, nextTeacherId: string) => {
    try {
      await assignTeacherToClassroom(classroomId, nextTeacherId || null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر التعيين.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="إدارة الأقسام والمستويات"
        subtitle="إنشاء الأقسام ضمن Petite Section (PS) و Moyenne Section (MS) و Grande Section (GS) وتعيين مربية لكل قسم"
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            إنشاء قسم جديد
          </Button>
        }
      />

      {dataset.classrooms.length === 0 ? (
        <EmptyState
          icon={<School className="h-6 w-6" />}
          title="لا توجد أقسام بعد"
          description="أنشئ أول قسم وحدد مستواه (PS أو MS أو GS) ثم عيّن له مربية."
          action={<Button onClick={openCreate}>إنشاء قسم</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dataset.classrooms.map((cls) => {
            const levelMeta = EDUCATION_LEVEL_MAP[cls.level];
            const childCount = dataset.children.filter(
              (c) => c.classroomId === cls.id
            ).length;
            const assignedTeacher = dataset.teachers.find(
              (t) => t.id === cls.teacherId
            );

            return (
              <Card key={cls.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-full border border-gold-light bg-gold-soft px-2.5 py-0.5 text-[11px] font-bold text-gold-dark">
                        {levelMeta.nameFr}
                      </span>
                      <h3 className="mt-2 text-base font-bold text-emerald-deep">
                        {cls.nameAr}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        الرمز: <span className="font-mono">{cls.code}</span> •{' '}
                        {levelMeta.ageRangeAr}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEdit(cls)}
                      aria-label="تعديل القسم"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="mt-4 flex items-center gap-2 rounded-xl bg-sage-50 px-3 py-2 text-xs text-sage-600">
                    <Users className="h-4 w-4 text-emerald-brand" />
                    <span>
                      عدد الأطفال المسجلين:{' '}
                      <strong className="tabular-nums text-emerald-deep">
                        {childCount}
                      </strong>
                    </span>
                  </div>

                  <div className="mt-4">
                    <label className="mb-1.5 block text-[11px] font-semibold text-emerald-deep">
                      المربية المعيّنة للقسم
                    </label>
                    <select
                      value={cls.teacherId ?? ''}
                      onChange={(e) => handleAssign(cls.id, e.target.value)}
                      className="h-10 w-full cursor-pointer rounded-xl border border-sage-200 bg-white px-3 text-xs font-medium text-emerald-deep focus:border-emerald-brand focus:outline-none"
                    >
                      <option value="">— غير معيّنة بعد —</option>
                      {dataset.teachers
                        .filter((t) => t.isActive || t.id === cls.teacherId)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.fullName} ({t.employeeCode})
                          </option>
                        ))}
                    </select>
                    {assignedTeacher && (
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        يرتبط جميع أطفال هذا القسم تلقائياً بـ{' '}
                        <strong className="text-emerald-deep">
                          {assignedTeacher.fullName}
                        </strong>
                        .
                      </p>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'تعديل القسم' : 'إنشاء قسم جديد'}
        size="sm"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-lvl-not-acquired-border bg-lvl-not-acquired-bg px-3 py-2 text-xs text-lvl-not-acquired">
              {error}
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              اسم القسم *
            </label>
            <input
              type="text"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="مثال: رياض الأطفال – فوج 2"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              المستوى *
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as EducationLevel)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
            >
              {EDUCATION_LEVELS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nameAr} — {l.nameFr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              المربية المسندة (اختياري)
            </label>
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
            >
              <option value="">— تُعيَّن لاحقاً —</option>
              {dataset.teachers
                .filter((t) => t.isActive)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-sage-100 pt-3">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">{editing ? 'حفظ' : 'إنشاء القسم'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
