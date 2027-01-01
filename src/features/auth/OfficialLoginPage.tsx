import { useState } from 'react';
import { Lock, LogIn, Mail, MapPin } from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { Button, Card } from '../../components/ui/Primitives';

export function OfficialLoginPage() {
  const { login, institution } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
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
      await login(identifier.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تسجيل الدخول.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-sage-50 via-white to-ivory px-4 py-8 sm:py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <SanabelLogo size={72} />
          <h1 className="mt-4 text-xl font-bold text-emerald-deep sm:text-2xl">
            {institution.nameAr}
          </h1>
          <p
            className="mt-1 text-xs font-semibold text-sage-600"
            dir="ltr"
          >
            {institution.nameFr}
          </p>
          {institution.address && (
            <div className="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full border border-sage-200 bg-sage-50 px-3.5 py-1.5 text-[11px] font-medium text-sage-700">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
              <span className="leading-snug">{institution.address}</span>
            </div>
          )}
        </div>

        <Card className="overflow-hidden border-sage-200 p-0 shadow-md">
          <div className="h-1.5 bg-gradient-to-l from-emerald-brand via-emerald-deep to-gold-brand" />
          <div className="p-6">
            <div className="mb-5 border-b border-sage-100 pb-4 text-center">
              <h2 className="text-base font-bold text-emerald-deep">
                تسجيل الدخول — Connexion
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                الإدارة • المربية / الأستاذ • ولي الأمر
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
                  <Mail className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-sage-600" />
                  <input
                    id="login-identifier"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="sanabel-12345"
                    dir="ltr"
                    className="h-11 w-full rounded-xl border border-sage-200 bg-sage-50/40 pr-9 pl-3 text-left text-sm focus:border-emerald-brand focus:bg-white focus:outline-none"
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
                  <Lock className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-sage-600" />
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    dir="ltr"
                    className="h-11 w-full rounded-xl border border-sage-200 bg-sage-50/40 pr-9 pl-3 text-left text-sm focus:border-emerald-brand focus:bg-white focus:outline-none"
                    required
                  />
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                <LogIn className="h-4 w-4" />
                {busy ? 'جاري التحقق...' : 'دخول — Se connecter'}
              </Button>
            </form>
          </div>
        </Card>
      </div>
    </div>
  );
}
