import { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * زر خفيف لتثبيت تطبيق مؤسسة السنابل على الهاتف (PWA):
 * - في الشريط العلوي (`header`): يظهر تلقائياً عند دعم المتصفح للتثبيت المباشر.
 * - في صفحة تسجيل الدخول (`login`): يظهر دائماً مع تثبيت مباشر على Android أو دليل مختصر لـ iPhone وAndroid.
 */
export function PwaInstallButton({ variant = 'header' }: { variant?: 'header' | 'login' }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const isStandalone =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true);
    if (isStandalone) {
      setInstalled(true);
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setGuideOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (installed) return null;
  if (variant === 'header' && !deferredPrompt) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setInstalled(true);
        }
        setDeferredPrompt(null);
        return;
      } catch {
        // fallback to guide
      }
    }
    setGuideOpen(true);
  };

  return (
    <>
      {variant === 'login' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#34D399]/35 bg-gradient-to-l from-[#044732] via-[#065F46] to-[#047857] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_18px_-4px_rgba(4,71,50,0.45)] ring-1 ring-inset ring-white/15 transition duration-200 hover:brightness-110 active:scale-[0.99]"
        >
          <Smartphone className="h-4 w-4 shrink-0 text-[#A7F3D0]" />
          <span>تثبيت التطبيق على الهاتف — Installer l&apos;application</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#34D399]/35 bg-gradient-to-l from-[#044732] via-[#065F46] to-[#047857] px-3 py-1.5 text-xs font-extrabold text-white shadow-[0_4px_12px_-3px_rgba(4,71,50,0.4)] ring-1 ring-inset ring-white/15 transition duration-200 hover:brightness-110 active:scale-[0.99]"
          title="تثبيت تطبيق مؤسسة السنابل على الهاتف"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#A7F3D0]" />
          <span className="hidden sm:inline">تثبيت التطبيق</span>
        </button>
      )}

      {guideOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-sage-100 pb-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#5C1224]">
                <Smartphone className="h-4 w-4 text-[#7A1C32]" />
                <span>تثبيت تطبيق مؤسسة السنابل على الهاتف</span>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="إغلاق"
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-sage-50 hover:text-emerald-deep"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3.5 space-y-3 text-right text-xs leading-relaxed text-slate-700">
              <div className="rounded-xl border border-sage-200 bg-sage-50/60 p-3">
                <div className="font-extrabold text-emerald-deep">
                  على هواتف Android (متصفح Chrome):
                </div>
                <ol className="mt-1 list-decimal space-y-1 pr-4">
                  <li>اضغط على قائمة المتصفح (النقاط الثلاث ⋮ في الأعلى).</li>
                  <li>اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«إضافة إلى الشاشة الرئيسية»</strong>.</li>
                  <li>اضغط <strong>تثبيت</strong> وستظهر أيقونة السنابل على هاتفك.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                <div className="font-extrabold text-[#075985]">
                  على هواتف iPhone (متصفح Safari):
                </div>
                <ol className="mt-1 list-decimal space-y-1 pr-4">
                  <li>اضغط على زر <strong>المشاركة (Share)</strong> أسفل الشاشة.</li>
                  <li>اختر <strong>«إضافة إلى الشاشة الرئيسية»</strong> (Sur l&apos;écran d&apos;accueil).</li>
                  <li>اضغط <strong>إضافة</strong> (Ajouter) في الأعلى.</li>
                </ol>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="cursor-pointer rounded-xl bg-[#7A1C32] px-4 py-2 text-xs font-bold text-white hover:bg-[#5C1224]"
              >
                فهمت، شكراً
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
