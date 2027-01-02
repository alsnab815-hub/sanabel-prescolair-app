import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eraser, Lock, PenTool, RotateCcw } from 'lucide-react';
import { Button } from '../../components/ui/Primitives';

interface SignaturePadCardProps {
  teacherName: string;
  savedSignatureDataUrl: string | null;
  savedSignedAt: string | null;
  disabled?: boolean;
  saving?: boolean;
  dir?: 'rtl' | 'ltr';
  onSaveSignature: (dataUrl: string) => Promise<void>;
  onClearSavedSignature?: () => Promise<void>;
}

export function SignaturePadCard({
  teacherName,
  savedSignatureDataUrl,
  savedSignedAt,
  disabled = false,
  saving = false,
  dir = 'rtl',
  onSaveSignature,
  onClearSavedSignature,
}: SignaturePadCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [isRedrawing, setIsRedrawing] = useState(false);

  const showCanvas = !disabled && (!savedSignatureDataUrl || isRedrawing);

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(260, Math.round(rect.width || 560));
    const cssHeight = 148;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cssWidth, cssHeight);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    hasStrokeRef.current = false;
    setHasStroke(false);
  };

  useEffect(() => {
    if (showCanvas) {
      const id = window.requestAnimationFrame(initCanvas);
      return () => window.cancelAnimationFrame(id);
    }
  }, [showCanvas]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || saving) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPoint(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    if (!hasStrokeRef.current) {
      hasStrokeRef.current = true;
      setHasStroke(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled || saving) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleClearCanvas = () => {
    initCanvas();
  };

  const handleConfirmSignature = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) return;
    const dataUrl = canvas.toDataURL('image/png');
    await onSaveSignature(dataUrl);
    setIsRedrawing(false);
  };

  const formattedDate = savedSignedAt
    ? new Date(savedSignedAt).toLocaleString('ar-MA', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <section
      dir={dir}
      className="rounded-2xl border border-sage-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sage-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#7A1C32]">
            <PenTool className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-emerald-deep">
              التوقيع الإلكتروني للمربية / الأستاذ
            </h2>
            <p className="text-[11px] text-slate-500">
              ارسم توقيعك بالإصبع على الهاتف أو بالفأرة على الحاسوب ثم أكّده قبل الإرسال إلى الإدارة.
            </p>
          </div>
        </div>

        {savedSignatureDataUrl ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#86efac] bg-[#dcfce7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803d]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>تم التوقيع الإلكتروني</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
            <span>التوقيع مطلوب قبل الإرسال</span>
          </span>
        )}
      </div>

      {showCanvas ? (
        <div className="mt-3.5 space-y-3">
          <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-sage-300 bg-white">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-[148px] w-full cursor-crosshair touch-none select-none"
            />
            {!hasStroke && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-medium text-slate-400">
                وقّع هنا بالإصبع أو الفأرة — Signez ici
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              صاحب الحساب الموقّع: <strong className="text-emerald-deep">{teacherName}</strong>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {isRedrawing && savedSignatureDataUrl && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsRedrawing(false)}
                  disabled={saving}
                >
                  <span>إلغاء</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClearCanvas}
                disabled={saving || !hasStroke}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>مسح وإعادة الرسم</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void handleConfirmSignature()}
                disabled={saving || !hasStroke}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{saving ? 'جارٍ الحفظ...' : 'تأكيد وحفظ التوقيع'}</span>
              </Button>
            </div>
          </div>
        </div>
      ) : savedSignatureDataUrl ? (
        <div className="mt-3.5 rounded-xl border border-sage-200 bg-sage-50/50 p-3.5">
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <div className="flex items-center gap-3">
              <div className="overflow-hidden rounded-lg border border-sage-200 bg-white p-1.5 shadow-2xs">
                <img
                  src={savedSignatureDataUrl}
                  alt={`توقيع ${teacherName}`}
                  className="h-16 w-44 object-contain"
                />
              </div>
              <div className="text-xs">
                <div className="font-bold text-emerald-deep">{teacherName}</div>
                {formattedDate && (
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    تاريخ ووقت التوقيع: <span dir="ltr">{formattedDate}</span>
                  </div>
                )}
                {disabled && (
                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <Lock className="h-3 w-3" />
                    <span>توقيع موثّق ومغلق بعد الإرسال</span>
                  </div>
                )}
              </div>
            </div>

            {!disabled && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsRedrawing(true)}
                  disabled={saving}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>إعادة التوقيع</span>
                </Button>
                {onClearSavedSignature && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void onClearSavedSignature()}
                    disabled={saving}
                  >
                    <Eraser className="h-3.5 w-3.5 text-red-600" />
                    <span className="text-red-700">مسح التوقيع</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-xl border border-sage-200 bg-ivory p-3 text-xs text-slate-500">
          لم يُسجّل توقيع إلكتروني لهذه الاستمارة.
        </div>
      )}
    </section>
  );
}
