import { useState } from 'react';
import {
  Edit3,
  GraduationCap,
  KeyRound,
  Mail,
  Plus,
  Power,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import { teacherFormSchema } from '../../application/validators/schemas';
import type { Teacher } from '../../domain/models/types';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
} from '../../components/ui/Primitives';

export function TeachersPage() {
  const {
    dataset,
    createTeacher,
    updateTeacher,
    toggleTeacherActive,
    resetAccountPassword,
    resendInvitation,
  } = useSanabel();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!dataset) return null;

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (t: Teacher) => {
    setEditing(t);
    setFullName(t.fullName);
    setEmail(t.email ?? '');
    setPhone(t.phone ?? '');
    setNotes(t.notes);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = teacherFormSchema.safeParse({
      fullName,
      email,
      phone,
      notes,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'يرجى التحقق من البيانات.');
      return;
    }
    try {
      if (editing) {
        await updateTeacher(editing.id, parsed.data);
      } else {
        await createTeacher(parsed.data);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ بيانات المربية.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="إدارة المربيات"
        subtitle="إنشاء حساب المربية تلقائياً وتجهيز مسودة دعوة البريد الحقيقي وربطها بقسمها"
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            إضافة مربية
          </Button>
        }
      />

      {dataset.teachers.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="h-6 w-6" />}
          title="لا توجد مربيات بعد"
          description="أضف مربية لإنشاء حسابها تلقائياً وإسنادها لقسم."
          action={<Button onClick={openCreate}>إضافة مربية</Button>}
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-xs">
              <thead className="border-b border-sage-200 bg-sage-50/80 text-emerald-deep">
                <tr>
                  <th className="px-4 py-3 font-semibold">المربية</th>
                  <th className="px-4 py-3 font-semibold">التواصل</th>
                  <th className="px-4 py-3 font-semibold">اسم المستخدم</th>
                  <th className="px-4 py-3 font-semibold">الأقسام المسندة</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sage-100">
                {dataset.teachers.map((t) => {
                  const acc = dataset.accounts.find((a) => a.id === t.accountId);
                  const assignedClasses = dataset.classrooms.filter(
                    (c) => c.teacherId === t.id
                  );
                  return (
                    <tr key={t.id} className="hover:bg-ivory/70">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-emerald-deep">
                          {t.fullName}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                          {t.employeeCode}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {t.email ? (
                          <div className="font-mono text-[11px]" dir="ltr">
                            {t.email}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">
                            لم يُسجّل بريد
                          </div>
                        )}
                        {t.phone && (
                          <div className="font-mono text-[11px]" dir="ltr">
                            {t.phone}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className="rounded-lg bg-sage-50 px-2 py-1 font-mono font-semibold text-emerald-deep"
                          dir="ltr"
                        >
                          {acc?.username ?? '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {assignedClasses.length === 0 ? (
                          <span className="text-slate-400">غير مسندة</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {assignedClasses.map((c) => (
                              <span
                                key={c.id}
                                className="rounded-full border border-gold-light bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold-dark"
                              >
                                {c.nameAr} ({c.level})
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                            t.isActive
                              ? 'border-lvl-acquired-border bg-lvl-acquired-bg text-lvl-acquired'
                              : 'border-slate-200 bg-slate-100 text-slate-500'
                          }`}
                        >
                          {t.isActive ? 'نشط' : 'موقوف'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEdit(t)}
                            title="تعديل"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => resendInvitation(t.accountId)}
                            title="مسودة دعوة الدخول"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            دعوة
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => resetAccountPassword(t.accountId)}
                            title="إصدار كلمة مرور مؤقتة"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleTeacherActive(t.id, !t.isActive)}
                            title={t.isActive ? 'تعطيل الحساب' : 'تفعيل الحساب'}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'تعديل بيانات المربية' : 'إضافة مربية جديدة'}
        subtitle="أدخل البريد الحقيقي إن توفر؛ لن ينشئ النظام أي عنوان بريد وهمي."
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
              الاسم الكامل *
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثال: أ. حنان العلوي"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              البريد الإلكتروني الحقيقي (اختياري)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teacher@example.com"
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm focus:border-emerald-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              رقم الهاتف (اختياري)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="06XXXXXXXX"
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm focus:border-emerald-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
              ملاحظات
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-sage-200 p-3 text-sm focus:border-emerald-brand focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-sage-100 pt-3">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">
              {editing ? 'حفظ' : 'إضافة وإنشاء الحساب'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
