import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useAuth } from '../../application/AuthContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useAuth();
  if (toasts.length === 0) return null;

  return (
    <div className="no-print fixed bottom-5 left-4 z-[60] flex max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const toneStyles = {
          success: 'border-emerald-300 bg-white text-emerald-deep',
          info: 'border-sage-200 bg-white text-slate-700',
          warning: 'border-amber-300 bg-amber-50 text-amber-900',
          error: 'border-red-300 bg-red-50 text-red-800',
        }[t.tone];

        const icon = {
          success: <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803d]" />,
          info: <Info className="h-4 w-4 shrink-0 text-sage-600" />,
          warning: <AlertTriangle className="h-4 w-4 shrink-0 text-[#ea580c]" />,
          error: <AlertTriangle className="h-4 w-4 shrink-0 text-[#dc2626]" />,
        }[t.tone];

        return (
          <div
            key={t.id}
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-md ${toneStyles}`}
          >
            {icon}
            <span className="flex-1 leading-relaxed">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="cursor-pointer rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="إغلاق"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
