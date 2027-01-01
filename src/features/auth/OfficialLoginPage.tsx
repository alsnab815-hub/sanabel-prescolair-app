import { useState } from 'react';
import { Eye, EyeOff, Lock, LogIn, Mail, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { Button, Card } from '../../components/ui/Primitives';

export function OfficialLoginPage() {
  const { login, institution } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError('يرجى إدخال اسم المستخدم أو البريد الإلكتروني وكلمة المرور.');
      return;
    }
    try {
      setBusy(true);
      await login(identifier.trim(), password, rememberMe);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تسجيل الدخول.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#F8FAFC] via-[#FFFDF9] to-[#E0F2FE]/55 px-4 py-8 sm:py-12">
      {/* لمسات خلفية هادئة بهوية المؤسسة */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#7A1C32]/6 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#0284C7]/10 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-md">
        <Card className="overflow-hidden border-sage-200/90 bg-white/95 p-0 shadow-xl shadow-slate-900/5 backdrop-blur-sm">
          {/* الشريط العلوي بهوية المؤسسة */}
          <div className="bg-gradient-to-l from-[#7A1C32] via-[#68162A] to-[#4F1020] px-6 pt-7 pb-6 text-center text-white">
            <div className="mx-auto inline-flex items-center justify-center rounded-3xl bg-white p-2 shadow-lg ring-4 ring-white/20">
              <SanabelLogo size={96} />
            </div>

            <h1 className="mt-4 text-lg font-extrabold tracking-tight text-white sm:text-xl">
              {institution.nameAr}
            </h1>
            <p
              className="mt-1 text-xs font-medium text-sky-100/95"
              dir="ltr"
            >
              {institution.nameFr}
            </p>

            {institution.address && (
              <div className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-medium text-sky-50 backdrop-blur-xs">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-200" />
                <span className="leading-snug">{institution.address}</span>
              </div>
            )}
          </div>

          {/* نموذج تسجيل الدخول */}
          <div className="p-6 sm:p-7">
            <div className="mb-5 text-center">
              <h2 className="text-base font-bold text-emerald-deep">
                تسجيل الدخول — Connexion
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                منصة تقويم مكتسبات الطفل • الإدارة • المربية / الأستاذ • ولي الأمر
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="login-identifier"
                  className="mb-1.5 block text-xs font-semibold text-emerald-deep"
                >
                  اسم المستخدم أو البريد الإلكتروني (Identifiant / Email)
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-identifier"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin@alsanabel.ma"
                    dir="ltr"
                    className="h-11 w-full rounded-xl border border-sage-200 bg-sage-50/40 pr-10 pl-3.5 text-left text-sm text-slate-800 transition focus:border-emerald-brand focus:bg-white focus:ring-2 focus:ring-emerald-brand/15 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-emerald-deep"
                >
                  كلمة المرور (Mot de passe)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    dir="ltr"
                    className="h-11 w-full rounded-xl border border-sage-200 bg-sage-50/40 pr-10 pl-10 text-left text-sm text-slate-800 transition focus:border-emerald-brand focus:bg-white focus:ring-2 focus:ring-emerald-brand/15 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute top-1/2 left-3 -translate-y-1/2 cursor-pointer text-slate-400 transition hover:text-emerald-deep"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-0.5">
                <label
                  htmlFor="login-remember-me"
                  className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 select-none"
                >
                  <input
                    id="login-remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 cursor-pointer rounded border-sage-300 accent-emerald-brand"
                  />
                  <span>تذكر بيانات تسجيل الدخول</span>
                </label>
                {rememberMe && (
                  <p className="pr-6 text-[11px] leading-relaxed text-emerald-deep/85">
                    سيُحفظ تسجيل دخولك بأمان عبر جلسة مشفّرة محمية (HttpOnly) لمدة 30 يوماً دون تخزين كلمة المرور، ويمكنك تسجيل الخروج في أي وقت.
                  </p>
                )}
              </div>

              <Button type="submit" size="lg" className="mt-2 w-full shadow-sm" disabled={busy}>
                <LogIn className="h-4 w-4" />
                {busy ? 'جاري التحقق...' : 'دخول — Se connecter'}
              </Button>
            </form>

            <div className="mt-5 space-y-3 border-t border-sage-100 pt-4">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-center">
                <p className="text-[11px] font-medium text-slate-600">
                  في حالة تعذّر تسجيل الدخول، يرجى التواصل عبر الواتساب:
                </p>
                <a
                  href="https://wa.me/212630480344"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#15803D]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span dir="ltr">0630480344</span>
                </a>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-brand" />
                <span>بوابة تربوية مؤمّنة — Institution Al-Sanabel</span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
