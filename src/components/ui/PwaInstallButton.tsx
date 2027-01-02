import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * زر خفيف لتثبيت تطبيق مؤسسة السنابل على الهاتف (PWA) يظهر تلقائياً فقط عندما يدعم المتصفح التثبيت.
 */
export function PwaInstallButton() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (!deferredPrompt || installed) return null;

  const handleInstall = async () => {
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
    } catch {
      // ignore
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleInstall()}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#7A1C32]/30 bg-[#FDF2F4] px-2.5 py-1.5 text-xs font-bold text-[#7A1C32] transition hover:bg-[#FCE7EB]"
      title="تثبيت تطبيق مؤسسة السنابل على الهاتف"
    >
      <Smartphone className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">تثبيت التطبيق</span>
    </button>
  );
}
