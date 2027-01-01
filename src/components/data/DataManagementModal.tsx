import { useRef, useState } from 'react';
import {
  Database,
  Download,
  RefreshCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import { Button, Modal } from '../ui/Primitives';

export function DataManagementModal() {
  const {
    dataset,
    session,
    dataModalOpen,
    setDataModalOpen,
    dataSourceMode,
    supportsDemoReset,
    exportBackupJson,
    importBackupJson,
    resetDemoData,
    notify,
  } = useSanabel();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);

  if (session?.role !== 'admin') return null;

  const handleExport = async () => {
    try {
      setBusy(true);
      const json = await exportBackupJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sanabel-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      notify('تم تصدير النسخة الاحتياطية (JSON) بنجاح.');
    } catch {
      notify('تعذّر تصدير النسخة الاحتياطية.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setBusy(true);
      const text = await file.text();
      await importBackupJson(text);
    } catch {
      notify('ملف النسخة الاحتياطية غير صالح.', 'error');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReset = async () => {
    try {
      setBusy(true);
      await resetDemoData();
      setConfirmReset(false);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'تعذّر إعادة ضبط البيانات.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={dataModalOpen}
      onClose={() => {
        setConfirmReset(false);
        setDataModalOpen(false);
      }}
      title="إدارة البيانات والنسخ الاحتياطي"
      subtitle="صلاحية الإدارة فقط — فصل كامل بين التجريب المحلي وقاعدة بيانات Supabase"
      size="md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-sage-200 bg-sage-50 p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
            <Database className="h-4 w-4" />
          </div>
          <div className="text-xs leading-relaxed text-slate-600">
            <div className="text-sm font-semibold text-emerald-deep">
              مصدر البيانات:{' '}
              {dataSourceMode === 'mock'
                ? 'وضع تجريبي محلي (Mock / localStorage)'
                : 'Supabase'}
            </div>
            {dataset && (
              <div className="mt-2 flex flex-wrap gap-3 font-medium text-emerald-deep">
                <span>الأقسام: {dataset.classrooms.length}</span>
                <span>المربيات: {dataset.teachers.length}</span>
                <span>الأطفال: {dataset.children.length}</span>
                <span>المهارات/السور: {dataset.evaluationItems.length}</span>
                <span>التقييمات: {dataset.assessments.length}</span>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-sage-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-emerald-deep">
            تصدير واسترجاع النسخة الاحتياطية (JSON)
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            لا يتضمن التصدير تجزئات كلمات المرور حفاظاً على الأمان.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={handleExport} disabled={busy}>
              <Download className="h-4 w-4" />
              تصدير نسخة احتياطية
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              استرجاع من ملف JSON
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
        </div>

        {supportsDemoReset && (
          <div className="rounded-xl border border-gold-light bg-gold-soft/50 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-deep">
              <ShieldCheck className="h-4 w-4 text-gold-dark" />
              إعادة ضبط البيانات التجريبية المحلية
            </div>
            <p className="mt-1 text-xs text-slate-600">
              متاحة فقط قبل ربط Supabase، ومعطّلة تلقائياً في وضع الإنتاج.
            </p>
            {confirmReset ? (
              <div className="mt-3 rounded-xl border border-lvl-not-acquired-border bg-lvl-not-acquired-bg p-3 text-xs text-lvl-not-acquired">
                <p className="font-semibold">
                  هل تؤكد إعادة البيانات التجريبية إلى وضعها الأولي؟
                </p>
                <div className="mt-2.5 flex gap-2">
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    onClick={handleReset}
                  >
                    تأكيد
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmReset(false)}
                  >
                    إلغاء
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                className="mt-3"
                size="sm"
                variant="secondary"
                onClick={() => setConfirmReset(true)}
              >
                <RefreshCcw className="h-3.5 w-3.5" />
                إعادة ضبط البيانات التجريبية
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
