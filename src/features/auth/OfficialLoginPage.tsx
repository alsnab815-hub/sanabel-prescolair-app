import { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  MapPin,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { PwaInstallButton } from '../../components/ui/PwaInstallButton';

/**
 * زخرفة زاوية مغربية رقيقة (SVG خفيف جداً دون صور خارجية)
 */
function MoroccanCornerOrnament({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`pointer-events-none h-10 w-10 ${className}`}
    >
      <path
        d="M4 4H40C28 4 20 12 20 20C12 20 4 28 4 40V4Z"
        fill="#C89B3C"
        fillOpacity="0.14"
      />
      <path
        d="M4 4H44M4 4V44"
        stroke="#C89B3C"
        strokeWidth="1.5"
        strokeOpacity="0.65"
      />
      <path
        d="M10 10H32M10 10V32"
        stroke="#7A1C32"
        strokeWidth="1"
        strokeOpacity="0.45"
      />
      <path
        d="M16 10L19 16L25 19L19 22L16 28L13 22L7 19L13 16L16 10Z"
        fill="#7A1C32"
        fillOpacity="0.22"
        stroke="#C89B3C"
        strokeWidth="0.9"
      />
    </svg>
  );
}

/**
 * نجمة زليج مغربية ثمانية متداخلة للزوايا الخلفية الهادئة
 */
function MoroccanMedallionBg({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 220 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`pointer-events-none select-none ${className}`}
    >
      <g stroke="#7A1C32" strokeWidth="1" strokeOpacity="0.28">
        <circle cx="110" cy="110" r="98" strokeDasharray="3 4" />
        <circle cx="110" cy="110" r="84" />
        <rect x="46" y="46" width="128" height="128" />
        <rect
          x="46"
          y="46"
          width="128"
          height="128"
          transform="rotate(45 110 110)"
        />
        <rect
          x="64"
          y="64"
          width="92"
          height="92"
          stroke="#C89B3C"
          strokeOpacity="0.45"
        />
        <rect
          x="64"
          y="64"
          width="92"
          height="92"
          transform="rotate(45 110 110)"
          stroke="#C89B3C"
          strokeOpacity="0.45"
        />
        <circle cx="110" cy="110" r="30" stroke="#C89B3C" strokeOpacity="0.5" />
      </g>
    </svg>
  );
}

export function OfficialLoginPage() {
  const { login, institution } = useAuth();
  const [lang, setLang] = useState<'ar' | 'fr'>('ar');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isFr = lang === 'fr';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError(
        isFr
          ? 'Veuillez saisir votre identifiant et votre mot de passe.'
          : 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني وكلمة المرور.'
      );
      return;
    }
    try {
      setBusy(true);
      await login(identifier.trim(), password, rememberMe);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isFr
            ? 'Échec de la connexion.'
            : 'تعذّر تسجيل الدخول.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir={isFr ? 'ltr' : 'rtl'}
      lang={isFr ? 'fr' : 'ar'}
      className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-gradient-to-br from-[#FFFDF9] via-[#FBF6EF] to-[#F6E9EC] px-3 py-5 sm:px-6 sm:py-10 lg:py-12"
    >
      {/* خلفية زليج مغربي هندسي هادئة وخفيفة جداً */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.065]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="sanabel-login-zellige"
            width="72"
            height="72"
            patternUnits="userSpaceOnUse"
          >
            {/* نجمة الخاتم المغربي الثمانية */}
            <path
              d="M36 6 L43 22 L60 15 L50 31 L66 36 L50 41 L60 57 L43 50 L36 66 L29 50 L12 57 L22 41 L6 36 L22 31 L12 15 L29 22 Z"
              fill="none"
              stroke="#7A1C32"
              strokeWidth="1.1"
            />
            <circle
              cx="36"
              cy="36"
              r="7.5"
              fill="none"
              stroke="#C89B3C"
              strokeWidth="1.1"
            />
            <path
              d="M0 0 L12 12 M72 0 L60 12 M0 72 L12 60 M72 72 L60 60"
              stroke="#C89B3C"
              strokeWidth="0.9"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sanabel-login-zellige)" />
      </svg>

      {/* نقوش هندسية شفافة فخمة في أطراف الصفحة */}
      <MoroccanMedallionBg className="absolute -top-20 -right-20 h-72 w-72 opacity-40 sm:h-96 sm:w-96" />
      <MoroccanMedallionBg className="absolute -bottom-24 -left-24 h-72 w-72 opacity-35 sm:h-96 sm:w-96" />

      {/* هالات لونية عنابية وذهبية ناعمة */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 -right-24 h-80 w-80 rounded-full bg-[#7A1C32]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1/4 -left-24 h-80 w-80 rounded-full bg-[#C89B3C]/12 blur-3xl"
      />

      {/* بطاقة تسجيل الدخول الوسطية تملأ ~75% من عرض الشاشة بتناسق مريح */}
      <div className="relative z-10 w-[88%] max-w-[560px] sm:w-[75%] lg:max-w-[560px]">
        {/* الإطار الخارجي الذهبي الرقيق */}
        <div className="rounded-[26px] bg-gradient-to-br from-[#C89B3C]/55 via-[#7A1C32]/30 to-[#C89B3C]/55 p-[1.5px] shadow-[0_22px_60px_-15px_rgba(92,18,36,0.22)] sm:rounded-[28px]">
          <div className="relative overflow-hidden rounded-[24.5px] bg-[#FFFDF9]/96 backdrop-blur-md sm:rounded-[26.5px]">
            {/* زخارف الزوايا المغربية الرقيقة داخل البطاقة */}
            <MoroccanCornerOrnament className="absolute top-2.5 right-2.5 z-20 opacity-80" />
            <MoroccanCornerOrnament className="absolute top-2.5 left-2.5 z-20 -scale-x-100 opacity-80" />
            <MoroccanCornerOrnament className="absolute right-2.5 bottom-2.5 z-20 -scale-y-100 opacity-65" />
            <MoroccanCornerOrnament className="absolute bottom-2.5 left-2.5 z-20 -scale-x-100 -scale-y-100 opacity-65" />

            {/* الشريط العلوي العنابي الفاخر بنقش الزليج الذهبي */}
            <div className="relative overflow-hidden bg-gradient-to-b from-[#7A1C32] via-[#661428] to-[#4A0E1D] px-5 pt-7 pb-6 text-center text-white sm:px-7 sm:pt-8 sm:pb-7">
              {/* نقش زليج ذهبي دقيق داخل الترويسة العنابية */}
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <pattern
                    id="sanabel-header-zellige-login"
                    width="48"
                    height="48"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M24 4 L29 15 L40 10 L33 21 L44 24 L33 27 L40 38 L29 33 L24 44 L19 33 L8 38 L15 27 L4 24 L15 21 L8 10 L19 15 Z"
                      fill="none"
                      stroke="#E5C878"
                      strokeWidth="0.9"
                    />
                    <circle cx="24" cy="24" r="3" fill="#E5C878" fillOpacity="0.45" />
                  </pattern>
                </defs>
                <rect
                  width="100%"
                  height="100%"
                  fill="url(#sanabel-header-zellige-login)"
                />
              </svg>

              <div className="relative z-10">
                {/* زر تبديل اللغة الأنيق (العربية / Français) */}
                <div className="mb-4 flex justify-center">
                  <div
                    role="group"
                    aria-label="تبديل اللغة / Changer de langue"
                    className="inline-flex items-center rounded-full border border-[#E5C878]/45 bg-black/20 p-1 backdrop-blur-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setLang('ar')}
                      className={`cursor-pointer rounded-full px-4 py-1 text-xs font-extrabold transition ${
                        !isFr
                          ? 'bg-[#E5C878] text-[#4A0E1D] shadow-xs'
                          : 'text-[#FDF6E7] hover:bg-white/10'
                      }`}
                    >
                      العربية
                    </button>
                    <button
                      type="button"
                      onClick={() => setLang('fr')}
                      className={`cursor-pointer rounded-full px-4 py-1 text-xs font-extrabold transition ${
                        isFr
                          ? 'bg-[#E5C878] text-[#4A0E1D] shadow-xs'
                          : 'text-[#FDF6E7] hover:bg-white/10'
                      }`}
                    >
                      Français
                    </button>
                  </div>
                </div>

                {/* حاوية مربعة بسيطة بإطار عنابي سميك، والشعار الأصلي داخلها كاملاً بـ object-fit: contain */}
                <div className="mx-auto flex h-[124px] w-[124px] items-center justify-center rounded-none border-[5px] border-[#4A0E1D] bg-white p-1.5 sm:h-[118px] sm:w-[118px]">
                  <SanabelLogo size={102} square />
                </div>

                <h1 className="mt-4 text-xl leading-snug font-extrabold tracking-tight text-white drop-shadow-xs sm:text-[21px]">
                  {institution.nameAr}
                </h1>
                <p
                  className="mt-1 text-[13px] font-semibold tracking-wide text-[#F3DC9B] sm:text-xs"
                  dir="ltr"
                >
                  {institution.nameFr}
                </p>

                {institution.address && (
                  <div className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E5C878]/35 bg-black/15 px-3.5 py-1.5 text-xs font-medium text-[#FDF6E7] backdrop-blur-xs sm:py-1 sm:text-[11.5px]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E5C878]" />
                    <span className="leading-snug">{institution.address}</span>
                  </div>
                )}
              </div>

              {/* خط زخرفي ذهبي رقيق يفصل الترويسة عن نموذج الدخول */}
              <div
                aria-hidden="true"
                className="absolute right-0 bottom-0 left-0 h-1 bg-gradient-to-l from-[#7A1C32] via-[#E5C878] to-[#7A1C32]"
              />
            </div>

            {/* جسم نموذج تسجيل الدخول */}
            <div className="relative z-10 px-5 pt-6 pb-7 sm:px-8 sm:pt-7 sm:pb-8">
              {/* عنوان أنيق مع فاصل زخرفي مغربي */}
              <div className="mb-6 text-center sm:mb-5">
                <h2 className="text-lg font-extrabold text-[#5C1224] sm:text-[19px]">
                  {isFr ? 'Connexion' : 'تسجيل الدخول'}
                </h2>
                <div
                  aria-hidden="true"
                  className="mx-auto mt-2 flex items-center justify-center gap-2"
                >
                  <span className="h-[1px] w-12 bg-gradient-to-l from-[#C89B3C]/80 to-transparent" />
                  <span className="h-1.5 w-1.5 rotate-45 bg-[#C89B3C]" />
                  <span className="h-2 w-2 rotate-45 border border-[#7A1C32] bg-[#FDF6F7]" />
                  <span className="h-1.5 w-1.5 rotate-45 bg-[#C89B3C]" />
                  <span className="h-[1px] w-12 bg-gradient-to-r from-[#C89B3C]/80 to-transparent" />
                </div>
                <p className="mt-2 text-xs font-medium text-slate-600 sm:text-[12px]">
                  {isFr
                    ? "Portail d'évaluation de l'enfant • Direction • Éducatrices • Parents"
                    : 'منصة تقويم مكتسبات الطفل • الإدارة • المربية / الأستاذ • ولي الأمر'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4.5 sm:space-y-4">
                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-[13px] font-semibold text-red-800 shadow-2xs sm:py-2.5 sm:text-xs">
                    {error}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-identifier"
                    className="mb-1.5 block text-[13.5px] font-bold text-[#5C1224] sm:text-xs"
                  >
                    {isFr
                      ? "Nom d'utilisateur ou Email"
                      : 'اسم المستخدم أو البريد الإلكتروني'}
                  </label>
                  <div className="group relative">
                    <Mail
                      className={`pointer-events-none absolute top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#9E6B77] transition group-focus-within:text-[#7A1C32] sm:h-4 sm:w-4 ${
                        isFr ? 'left-3.5' : 'right-3.5'
                      }`}
                    />
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={
                        isFr
                          ? "Identifiant de la carte (ex: YANIS)"
                          : 'اكتب اسم المستخدم الموجود في البطاقة (مثلاً: YANIS)'
                      }
                      className={`h-12.5 w-full rounded-xl border border-[#DFD2C3] bg-[#FBF8F3]/80 text-base font-medium text-slate-900 shadow-inner transition placeholder:text-xs placeholder:text-slate-400 focus:border-[#7A1C32] focus:bg-white focus:ring-3 focus:ring-[#7A1C32]/12 focus:outline-none sm:h-11.5 sm:text-sm ${
                        isFr ? 'pr-3.5 pl-11 text-left sm:pl-10' : 'pr-11 pl-3.5 text-right sm:pr-10'
                      }`}
                      required
                    />
                  </div>
                  <p className="mt-1.5 rounded-xl border border-[#EDE0CF] bg-[#FAF6EE]/80 px-3 py-1.5 text-[11.5px] leading-relaxed font-medium text-[#5C1224]/90 sm:text-xs">
                    {isFr ? (
                      <>
                        <strong>Pour les parents :</strong> saisissez le nom d&apos;utilisateur en{' '}
                        <strong>un seul mot</strong> indiqué sur la carte remise par l&apos;école (sans espaces).
                      </>
                    ) : (
                      <>
                        <strong>لولي الأمر:</strong> اكتب اسم المستخدم المكوّن من{' '}
                        <strong>كلمة واحدة</strong> كما هو مكتوب في بطاقة الدخول المسلّمة من المؤسسة (بدون مسافات).
                      </>
                    )}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 block text-[13.5px] font-bold text-[#5C1224] sm:text-xs"
                  >
                    {isFr ? 'Mot de passe' : 'كلمة المرور'}
                  </label>
                  <div className="group relative">
                    <Lock
                      className={`pointer-events-none absolute top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#9E6B77] transition group-focus-within:text-[#7A1C32] sm:h-4 sm:w-4 ${
                        isFr ? 'left-3.5' : 'right-3.5'
                      }`}
                    />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        isFr
                          ? 'Code secret (4 chiffres pour les parents)'
                          : 'كلمة المرور السرية (4 أرقام لولي الأمر)'
                      }
                      className={`h-12.5 w-full rounded-xl border border-[#DFD2C3] bg-[#FBF8F3]/80 text-base font-medium text-slate-900 shadow-inner transition placeholder:text-xs placeholder:text-slate-400 focus:border-[#7A1C32] focus:bg-white focus:ring-3 focus:ring-[#7A1C32]/12 focus:outline-none sm:h-11.5 sm:text-sm ${
                        isFr ? 'pr-12 pl-11 text-left sm:pr-11 sm:pl-10' : 'pr-11 pl-12 text-right sm:pr-10 sm:pl-11'
                      }`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword
                          ? isFr
                            ? 'Masquer le mot de passe'
                            : 'إخفاء كلمة المرور'
                          : isFr
                            ? 'Afficher le mot de passe'
                            : 'إظهار كلمة المرور'
                      }
                      title={
                        showPassword
                          ? isFr
                            ? 'Masquer le mot de passe'
                            : 'إخفاء كلمة المرور'
                          : isFr
                            ? 'Afficher le mot de passe'
                            : 'إظهار كلمة المرور'
                      }
                      className={`absolute top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[#7A1C32]/75 transition hover:bg-[#FDF2F4] hover:text-[#7A1C32] sm:h-8 sm:w-8 ${
                        isFr ? 'right-2 sm:right-2.5' : 'left-2 sm:left-2.5'
                      }`}
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5 sm:h-4 sm:w-4" />
                      ) : (
                        <Eye className="h-5 w-5 sm:h-4 sm:w-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1.5 rounded-xl border border-[#EDE0CF] bg-[#FAF6EE]/80 px-3 py-1.5 text-[11.5px] leading-relaxed font-medium text-[#5C1224]/90 sm:text-xs">
                    {isFr ? (
                      <>
                        <strong>Pour les parents :</strong> saisissez le code PIN de{' '}
                        <strong>4 chiffres</strong> inscrit sur la carte, puis cliquez sur l&apos;icône œil pour le vérifier.
                      </>
                    ) : (
                      <>
                        <strong>لولي الأمر:</strong> أدخل الرمز السري المكوّن من{' '}
                        <strong>4 أرقام</strong> الموجود في بطاقة الدخول، ويمكنك الضغط على أيقونة العين لإظهاره والتأكد منه.
                      </>
                    )}
                  </p>
                </div>

                {/* خيار تذكر بيانات تسجيل الدخول */}
                <div className="space-y-1.5 pt-0.5">
                  <label
                    htmlFor="login-remember-me"
                    className="inline-flex cursor-pointer items-center gap-2.5 text-[13.5px] font-semibold text-slate-700 select-none sm:gap-2 sm:text-xs"
                  >
                    <input
                      id="login-remember-me"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4.5 w-4.5 cursor-pointer rounded border-[#C89B3C] accent-[#7A1C32] sm:h-4 sm:w-4"
                    />
                    <span>
                      {isFr ? 'Rester connecté sur cet appareil' : 'تذكر بيانات تسجيل الدخول'}
                    </span>
                  </label>
                  {rememberMe && (
                    <p
                      className={`text-xs leading-relaxed text-[#5C1224]/85 sm:text-[11px] ${
                        isFr ? 'pl-6' : 'pr-6'
                      }`}
                    >
                      {isFr
                        ? 'Votre session sécurisée (HttpOnly) restera active pendant 30 jours sans enregistrer votre mot de passe.'
                        : 'سيُحفظ تسجيل دخولك بأمان عبر جلسة مشفّرة محمية (HttpOnly) لمدة 30 يوماً دون تخزين كلمة المرور، ويمكنك تسجيل الخروج في أي وقت.'}
                    </p>
                  )}
                </div>

                {/* زر تسجيل الدخول العنابي الفاخر */}
                <button
                  type="submit"
                  disabled={busy}
                  className="mt-2 flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#C89B3C]/45 bg-gradient-to-l from-[#7A1C32] via-[#68162A] to-[#521020] px-5 text-base font-extrabold text-white shadow-[0_8px_20px_-6px_rgba(122,28,50,0.55)] transition duration-200 hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-65 sm:h-12 sm:text-sm"
                >
                  <LogIn className="h-4.5 w-4.5 text-[#F3DC9B] sm:h-4 sm:w-4" />
                  <span>
                    {busy
                      ? isFr
                        ? 'Vérification...'
                        : 'جاري التحقق...'
                      : isFr
                        ? 'Se connecter'
                        : 'دخول'}
                  </span>
                </button>
              </form>

              {/* زر تثبيت التطبيق على الهاتف والتواصل عبر الواتساب وتذييل الأمان */}
              <div className="mt-6 space-y-3 border-t border-[#EADFD1] pt-4">
                <PwaInstallButton variant="login" />

                <div className="rounded-xl border border-[#E5D3B3] bg-[#FBF8F3] px-4 py-3 text-center sm:px-3.5 sm:py-2.5">
                  <p className="text-xs font-medium text-slate-600 sm:text-[11.5px]">
                    {isFr
                      ? 'En cas de difficulté de connexion, contactez-nous sur WhatsApp :'
                      : 'في حالة تعذّر تسجيل الدخول، يرجى التواصل عبر الواتساب:'}
                  </p>
                  <a
                    href="https://wa.me/212630480344"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[#166534] active:scale-[0.98] sm:mt-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs"
                  >
                    <MessageCircle className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    <span dir="ltr">0630480344</span>
                  </a>
                </div>

                <div className="rounded-xl border border-[#E4D4B7] bg-gradient-to-l from-[#FAF6EE] via-white to-[#FDF2F4]/60 px-3.5 py-2.5 text-center">
                  <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-extrabold">
                    <span className="rounded-full bg-gradient-to-l from-[#7A1C32] to-[#5C1224] px-2.5 py-0.5 text-[10px] text-[#FBF4E4]" dir="ltr">
                      v2.5
                    </span>
                    <span className="text-[#8F641B]">تحديث ملكي تنظيمي وبيداغوجي</span>
                  </div>
                  <div className="mt-1 text-[11px] font-bold text-[#5C1224]">
                    إصدار «السنابل الملكية» — Édition Royale &amp; Pédagogique
                  </div>
                </div>

                <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#7A1C32]/70 sm:text-[11px]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#C89B3C]" />
                  <span>بوابة تربوية مؤمّنة — Institution Al-Sanabel</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
