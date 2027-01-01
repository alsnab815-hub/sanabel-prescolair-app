import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { Button, Modal } from '../../components/ui/Primitives';

const ROLE_LABELS = {
  admin: { ar: 'الإدارة', fr: 'Administration' },
  teacher: { ar: 'المربية / الأستاذ', fr: 'Éducatrice / Enseignant' },
  parent: { ar: 'ولي الأمر', fr: 'Espace Parent' },
} as const;

export function OfficialHeader() {
  const { user, logout, changePassword } = useAuth();
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdErr, setPwdErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  const roleMeta = ROLE_LABELS[user.role];

  const handleChangePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr(null);
    if (newPwd.length < 6) {
      setPwdErr('كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف.');
      return;
    }
    try {
      setBusy(true);
      await changePassword(currentPwd, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      setPwdOpen(false);
    } catch (err) {
      setPwdErr(err instanceof Error ? err.message : 'فشل التحديث.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-emerald-deep/20 bg-emerald-brand text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <SanabelLogo size={42} showText inverted />

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-sky-200/60 bg-sky-100/20 text-xs font-extrabold text-white">
                {user.fullName
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('') || 'م'}
              </div>
              <div className="hidden text-left sm:block">
                <div className="text-xs font-bold text-white">
                  {user.fullName}
                </div>
                <div className="text-[11px] text-sky-100">
                  {roleMeta.ar} • <span dir="ltr">{roleMeta.fr}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPwdOpen(true)}
              title="تغيير كلمة المرور"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">كلمة المرور</span>
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-200/30 bg-emerald-deep/70 px-3 text-xs font-semibold text-white transition hover:bg-emerald-deep"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      <Modal
        open={pwdOpen}
        onClose={() => setPwdOpen(false)}
        title="تغيير كلمة المرور"
        size="sm"
      >
        <form onSubmit={handleChangePwd} className="space-y-3.5">
          {pwdErr && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {pwdErr}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              كلمة المرور الحالية
            </label>
            <input
              type="password"
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-deep">
              كلمة المرور الجديدة (6 أحرف على الأقل)
            </label>
            <input
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPwdOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={busy}>
              حفظ
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
