import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { Button, Modal } from '../../components/ui/Primitives';
import { PwaInstallButton } from '../../components/ui/PwaInstallButton';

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
      <header className="no-print relative sticky top-0 z-30 overflow-hidden border-b border-emerald-deep/25 bg-gradient-to-l from-[#7A1C32] via-[#68162A] to-[#4F1020] text-white shadow-sm">
        {/* زخرفة هندسية خفيفة مستوحاة من الزليج المغربي الأصيل (SVG خفيف جداً دون صور) */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.11]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="sanabel-zellige-pattern"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              {/* نجمة ثمانية مغربية (خاتم الزليج) */}
              <path
                d="M24 4 L29 15 L40 12 L33 22 L44 24 L33 26 L40 36 L29 33 L24 44 L19 33 L8 36 L15 26 L4 24 L15 22 L8 12 L19 15 Z"
                fill="none"
                stroke="#BAE6FD"
                strokeWidth="1"
              />
              <circle cx="24" cy="24" r="3" fill="#E0F2FE" fillOpacity="0.45" />
              <path
                d="M0 0 L6 6 M48 0 L42 6 M0 48 L6 42 M48 48 L42 42"
                stroke="#FDE68A"
                strokeWidth="0.8"
                strokeOpacity="0.55"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#sanabel-zellige-pattern)" />
        </svg>

        <div className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <SanabelLogo size={42} showText inverted />

          <div className="flex items-center gap-2.5">
            <PwaInstallButton />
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
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-200/30 bg-emerald-deep/75 px-3 text-xs font-semibold text-white transition hover:bg-emerald-deep"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {/* شريط زليج هندسي رفيع أسفل الترويسة بألوان المؤسسة */}
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-l from-[#38BDF8] via-[#BAE6FD] to-[#F59E0B]/70 opacity-85"
        />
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
