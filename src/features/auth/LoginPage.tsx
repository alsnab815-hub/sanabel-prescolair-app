import { useState } from 'react';
import { Lock, LogIn, ShieldCheck, User } from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import { loginFormSchema } from '../../application/validators/schemas';
import { DEMO_LOGIN_HINTS } from '../../data/mock/seedData';
import { INSTITUTION_INFO } from '../../domain/constants/catalog';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { Button, Card } from '../../components/ui/Primitives';

export function LoginPage() {
  const { login, dataSourceMode } = useSanabel();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = loginFormSchema.safeParse({
      username: identifier,
      password,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'يرجى إدخال بيانات الدخول.');
      return;
    }
    try {
      setBusy(true);
      await login(parsed.data.username, parsed.data.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تسجيل الدخول.');
    } finally {
      setBusy(false);
    }
  };

  const quickFill = (u: string, p: string) => {
    setIdentifier(u);
    setPassword(p);
    setError(null);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ivory px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <SanabelLogo size={64} />
          <h1 className="mt-4 text-xl font-bold text-emerald-deep">
            {INSTITUTION_INFO.nameAr}
          </h1>
          <p className="mt-1 text-sm font-medium text-gold-dark">
            {INSTITUTION_INFO.subtitleAr}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500" dir="ltr">
            {INSTITUTION_INFO.nameFr}
          </p>
        </div>

        <Card className="p-6 shadow-md">
          <div className="mb-5 text-center">
            <h2 className="text-base font-bold text-emerald-deep">
              تسجيل الدخول
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {dataSourceMode === 'supabase'
                ? 'ادخل ببريدك الإلكتروني المفعّل وكلمة المرور'
                : 'ادخل باسم المستخدم (أو البريد الحقيقي) وكلمة المرور'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-lvl-not-acquired-border bg-lvl-not-acquired-bg px-3.5 py-2.5 text-xs font-medium text-lvl-not-acquired">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="login-id"
                className="mb-1.5 block text-xs font-semibold text-emerald-deep"
              >
                {dataSourceMode === 'supabase'
                  ? 'البريد الإلكتروني'
                  : 'اسم المستخدم أو البريد الإلكتروني'}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-id"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    dataSourceMode === 'supabase'
                      ? 'name@example.com'
                      : 'admin / m_ps01 / p_ps01'
                  }
                  dir="ltr"
                  className="h-11 w-full rounded-xl border border-sage-200 bg-ivory/60 pr-9 pl-3 text-right text-sm focus:border-emerald-brand focus:bg-white focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold text-emerald-deep"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className="h-11 w-full rounded-xl border border-sage-200 bg-ivory/60 pr-9 pl-3 text-right text-sm focus:border-emerald-brand focus:bg-white focus:outline-none"
                  required
                />
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              <LogIn className="h-4 w-4" />
              {busy ? 'جاري التحقق...' : 'دخول'}
            </Button>
          </form>

          {dataSourceMode === 'mock' && (
            <div className="mt-6 rounded-xl border border-gold-light bg-gold-soft/60 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-gold-dark">
                <ShieldCheck className="h-4 w-4" />
                وضع الاختبار المحلي (Supabase غير مربوطة بعد)
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                هذه الحسابات الوهمية لتجربة الصلاحيات الثلاث محلياً فقط. المصادقة
                الحقيقية وRLS تُفعَّلان فور ربط Supabase وتطبيق الترحيل.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    quickFill(
                      DEMO_LOGIN_HINTS.admin.username,
                      DEMO_LOGIN_HINTS.admin.password
                    )
                  }
                  className="cursor-pointer rounded-lg border border-emerald-muted bg-white px-2 py-2 text-center text-[11px] font-semibold text-emerald-deep hover:bg-emerald-soft"
                >
                  الإدارة
                  <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {DEMO_LOGIN_HINTS.admin.username}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    quickFill(
                      DEMO_LOGIN_HINTS.teacher.username,
                      DEMO_LOGIN_HINTS.teacher.password
                    )
                  }
                  className="cursor-pointer rounded-lg border border-gold-light bg-white px-2 py-2 text-center text-[11px] font-semibold text-gold-dark hover:bg-gold-soft"
                >
                  مربية (PS)
                  <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {DEMO_LOGIN_HINTS.teacher.username}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    quickFill(
                      DEMO_LOGIN_HINTS.parent.username,
                      DEMO_LOGIN_HINTS.parent.password
                    )
                  }
                  className="cursor-pointer rounded-lg border border-sage-200 bg-white px-2 py-2 text-center text-[11px] font-semibold text-sage-600 hover:bg-sage-50"
                >
                  ولي أمر
                  <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {DEMO_LOGIN_HINTS.parent.username}
                  </div>
                </button>
              </div>
              <div className="mt-2 text-center text-[10px] text-slate-500">
                كلمة المرور التجريبية:{' '}
                <code className="font-mono font-semibold text-emerald-deep">
                  Password123
                </code>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
