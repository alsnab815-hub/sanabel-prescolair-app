import { useState } from 'react';
import { changePasswordSchema } from '../../application/validators/schemas';
import { useSanabel } from '../../application/context/SanabelContext';
import { Button, Modal } from '../../components/ui/Primitives';

export function ChangePasswordModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { changeOwnPassword } = useSanabel();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'يرجى التحقق من البيانات.');
      return;
    }
    try {
      setBusy(true);
      await changeOwnPassword(parsed.data.currentPassword, parsed.data.newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تغيير كلمة المرور.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تغيير كلمة المرور"
      subtitle="يُنصح بتغيير كلمة المرور المؤقتة فور أول تسجيل دخول"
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
            كلمة المرور الحالية
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            dir="ltr"
            className="h-10 w-full rounded-xl border border-sage-200 px-3 text-right text-sm focus:border-emerald-brand focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
            كلمة المرور الجديدة
          </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            dir="ltr"
            className="h-10 w-full rounded-xl border border-sage-200 px-3 text-right text-sm focus:border-emerald-brand focus:outline-none"
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
            تأكيد كلمة المرور الجديدة
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            dir="ltr"
            className="h-10 w-full rounded-xl border border-sage-200 px-3 text-right text-sm focus:border-emerald-brand focus:outline-none"
            required
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-sage-100 pt-3">
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" disabled={busy}>
            حفظ كلمة المرور
          </Button>
        </div>
      </form>
    </Modal>
  );
}
