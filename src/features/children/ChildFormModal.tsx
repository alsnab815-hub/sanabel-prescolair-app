import { useEffect, useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { childFormSchema } from '../../application/validators/schemas';
import { useSanabel } from '../../application/context/SanabelContext';
import type { Child } from '../../domain/models/types';
import { Button, Modal } from '../../components/ui/Primitives';

export function ChildFormModal({
  open,
  onClose,
  editingChild,
}: {
  open: boolean;
  onClose: () => void;
  editingChild?: Child | null;
}) {
  const { dataset, createChild, updateChild, notify } = useSanabel();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [birthDate, setBirthDate] = useState('2022-05-01');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [classroomId, setClassroomId] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingChild) {
      setFullName(editingChild.fullName);
      setPhotoUrl(editingChild.photoUrl);
      setBirthDate(editingChild.birthDate);
      setGender(editingChild.gender);
      setClassroomId(editingChild.classroomId);
      setGuardianName(editingChild.guardianName);
      setGuardianEmail(editingChild.guardianEmail ?? '');
      setGuardianPhone(editingChild.guardianPhone ?? '');
      setGeneralNotes(editingChild.generalNotes);
    } else {
      setFullName('');
      setPhotoUrl(undefined);
      setBirthDate('2022-05-01');
      setGender('male');
      setClassroomId(dataset?.classrooms[0]?.id ?? '');
      setGuardianName('');
      setGuardianEmail('');
      setGuardianPhone('');
      setGeneralNotes('');
    }
    setFormError(null);
  }, [open, editingChild, dataset?.classrooms]);

  const selectedClassroom = dataset?.classrooms.find((c) => c.id === classroomId);
  const linkedTeacher = dataset?.teachers.find(
    (t) => t.id === selectedClassroom?.teacherId
  );

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400 * 1024) {
      notify('يرجى اختيار صورة صغيرة (أقل من 400 كيلوبايت).', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = childFormSchema.safeParse({
      fullName,
      photoUrl,
      birthDate,
      gender,
      classroomId,
      guardianName,
      guardianEmail,
      guardianPhone,
      generalNotes,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'يرجى التحقق من البيانات.');
      return;
    }
    try {
      setSubmitting(true);
      if (editingChild) {
        await updateChild(editingChild.id, parsed.data);
      } else {
        await createChild(parsed.data);
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذّر حفظ الملف.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingChild ? 'تعديل ملف الطفل' : 'تسجيل طفل جديد'}
      subtitle={
        editingChild
          ? 'تغيير القسم ينقل الطفل تلقائياً للمربية الجديدة مع الاحتفاظ بأرشيفه.'
          : 'يُربط الطفل تلقائياً بالقسم والمربية ويُنشأ حساب ولي الأمر دون أي بريد وهمي.'
      }
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-xl border border-lvl-not-acquired-border bg-lvl-not-acquired-bg px-3.5 py-2.5 text-xs font-medium text-lvl-not-acquired">
            {formError}
          </div>
        )}

        {/* صورة الطفل اختيارية */}
        <div className="flex items-center gap-4 rounded-xl border border-sage-200 bg-ivory/70 p-3">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt="صورة الطفل"
              className="h-14 w-14 rounded-xl object-cover ring-1 ring-sage-200"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
              <Camera className="h-5 w-5" />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => fileRef.current?.click()}
            >
              {photoUrl ? 'تغيير الصورة' : 'إضافة صورة (اختياري)'}
            </Button>
            {photoUrl && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPhotoUrl(undefined)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoChange}
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
            الاسم الكامل للطفل *
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="مثال: كريم العمراني (تجريبي)"
            className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              تاريخ الميلاد *
            </label>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              الجنس
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'male' | 'female')}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
            >
              <option value="male">ذكر</option>
              <option value="female">أنثى</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
            المستوى والقسم (PS / MS / GS) *
          </label>
          <select
            value={classroomId}
            onChange={(e) => setClassroomId(e.target.value)}
            className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
            required
          >
            {dataset?.classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameAr} — {c.level} ({c.code})
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-sage-600">
            المربية المسؤولة تلقائياً:{' '}
            <strong className="text-emerald-deep">
              {linkedTeacher?.fullName ?? 'لم تُعيَّن مربية لهذا القسم بعد'}
            </strong>
          </p>
        </div>

        {/* معلومات ولي الأمر */}
        <div className="space-y-3 rounded-xl border border-sage-200 bg-sage-50/60 p-3.5">
          <div className="text-xs font-bold text-emerald-deep">
            معلومات ولي الأمر (اختياري للبريد والهاتف — لا تُنشأ عناوين وهمية)
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              اسم ولي الأمر
            </label>
            <input
              type="text"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              placeholder="مثال: والد/والدة الطفل"
              className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3 text-sm focus:border-emerald-brand focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                البريد الإلكتروني الحقيقي
              </label>
              <input
                type="email"
                value={guardianEmail}
                onChange={(e) => setGuardianEmail(e.target.value)}
                placeholder="parent@example.com"
                dir="ltr"
                className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3 text-left text-sm focus:border-emerald-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                رقم الهاتف
              </label>
              <input
                type="tel"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder="06XXXXXXXX"
                dir="ltr"
                className="h-9 w-full rounded-lg border border-sage-200 bg-white px-3 text-left text-sm focus:border-emerald-brand focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
            ملاحظات عامة
          </label>
          <textarea
            value={generalNotes}
            onChange={(e) => setGeneralNotes(e.target.value)}
            rows={2}
            className="w-full rounded-xl border border-sage-200 p-3 text-sm focus:border-emerald-brand focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-sage-100 pt-4">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            إلغاء
          </Button>
          <Button type="submit" disabled={submitting}>
            {editingChild ? 'حفظ التعديلات' : 'تسجيل الطفل وإنشاء حساب ولي الأمر'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
