import { FileSpreadsheet, Printer, Scissors, ShieldCheck } from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import { DEFAULT_APP_SETTINGS } from '../../domain/constants/catalog';
import type { IssuedCredentials } from '../../domain/models/types';
import { Button, Modal } from '../../components/ui/Primitives';

/**
 * استخراج بطاقات الدخول الجماعية القابلة للقص والتوزيع (PDF / طباعة) + ملف Excel (CSV UTF-8).
 * تستخدم أكواد تفعيل آمنة دون كشف كلمات المرور السرية المحفوظة.
 */
export function BatchCredentialsModal({
  open,
  onClose,
  role,
  items,
}: {
  open: boolean;
  onClose: () => void;
  role: 'parent' | 'teacher';
  items: IssuedCredentials[];
}) {
  const { dataset, notify } = useSanabel();
  const settings = dataset?.settings ?? DEFAULT_APP_SETTINGS;

  if (!open) return null;

  const roleTitle = role === 'parent' ? 'أولياء الأمور' : 'المربيات';

  const handleDownloadExcelCsv = () => {
    const headers =
      role === 'parent'
        ? ['اسم الطفل والقسم', 'اسم ولي الأمر', 'اسم المستخدم', 'كود التفعيل الآمن', 'تاريخ الإصدار']
        : ['اسم المربية', 'الأقسام المسندة', 'اسم المستخدم', 'كود التفعيل الآمن', 'تاريخ الإصدار'];

    const rows = items.map((item) =>
      role === 'parent'
        ? [
            item.contextLabel,
            item.fullName,
            item.username,
            item.activationCode ?? '—',
            item.issuedAt.slice(0, 10),
          ]
        : [
            item.fullName,
            item.contextLabel,
            item.username,
            item.activationCode ?? '—',
            item.issuedAt.slice(0, 10),
          ]
    );

    const escapeCell = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sanabel-${role}-credentials-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify('تم تنزيل ملف Excel (CSV UTF-8) لبيانات التفعيل بنجاح.');
  };

  const handlePrintCutoutPdf = () => {
    const win = window.open('', '_blank', 'width=960,height=780');
    if (!win) {
      window.print();
      return;
    }

    const cardsHtml = items
      .map(
        (item) => `
      <div class="cut-card">
        <div class="cut-header">
          <strong>${settings.institutionNameAr}</strong>
          <span>بطاقة دخول ${role === 'parent' ? 'ولي الأمر' : 'المربية'}</span>
        </div>
        <div class="cut-body">
          <div class="line"><span>${role === 'parent' ? 'الطفل / القسم:' : 'الأقسام:'}</span><strong>${item.contextLabel}</strong></div>
          <div class="line"><span>الاسم:</span><strong>${item.fullName}</strong></div>
          <div class="creds">
            <div class="line"><span>اسم المستخدم:</span><code dir="ltr">${item.username}</code></div>
            <div class="line"><span>كود التفعيل الآمن:</span><code dir="ltr">${item.activationCode ?? '—'}</code></div>
          </div>
          <p class="hint">يُستخدم هذا الكود لتفعيل الحساب وتعيين كلمة المرور الخاصة بك عند أول دخول. يرجى الحفاظ على سرية البطاقة.</p>
        </div>
      </div>`
      )
      .join('');

    win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>بطاقات دخول ${roleTitle} — ${settings.institutionNameAr}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  body { font-family: "${settings.arabicFont}", "Segoe UI", Tahoma, sans-serif; margin: 0; background: #fff; color: #1c2b26; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .cut-card { border: 1.5px dashed #0B6B53; border-radius: 10px; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
  .cut-header { background: ${settings.primaryColor}; color: #fff; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
  .cut-body { padding: 10px 12px; font-size: 11.5px; }
  .line { display: flex; justify-content: space-between; gap: 8px; margin: 5px 0; }
  .creds { background: #FAF8F3; border: 1px solid #C8DBD1; border-radius: 8px; padding: 6px 10px; margin: 8px 0; }
  code { font-family: ui-monospace, Consolas, monospace; font-weight: 700; font-size: 12.5px; color: #064E3B; }
  .hint { font-size: 9.5px; color: #64748B; margin: 6px 0 0; line-height: 1.45; }
</style>
</head>
<body>
  <div class="grid">${cardsHtml}</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`بطاقات دخول ${roleTitle} القابلة للقص والتوزيع (${items.length})`}
      subtitle="تتضمن اسم المستخدم وكود تفعيل آمن دون كشف كلمات المرور السرية المحفوظة"
      size="lg"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-muted bg-emerald-soft/60 p-3.5 text-xs text-emerald-deep">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-brand" />
            <span>
              كل بطاقة مستقلة بحدود متقطعة للقص، ويمكن تصديرها كـ PDF واحد أو
              جدول Excel.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="gold" onClick={handlePrintCutoutPdf}>
              <Printer className="h-3.5 w-3.5" />
              طباعة / حفظ PDF للقص
            </Button>
            <Button size="sm" variant="primary" onClick={handleDownloadExcelCsv}>
              <FileSpreadsheet className="h-3.5 w-3.5" />
              تصدير Excel (CSV)
            </Button>
          </div>
        </div>

        <div className="grid max-h-[55vh] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.accountId}
              className="rounded-xl border-2 border-dashed border-emerald-brand/50 bg-ivory/70 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between border-b border-sage-200 pb-2">
                <strong className="text-emerald-deep">{item.fullName}</strong>
                <Scissors className="h-3.5 w-3.5 text-sage-600" />
              </div>
              <div className="mt-2 text-[11px] text-slate-600">
                {item.contextLabel}
              </div>
              <div className="mt-2.5 space-y-1 rounded-lg bg-white p-2.5 ring-1 ring-sage-200">
                <div className="flex justify-between">
                  <span className="text-slate-500">اسم المستخدم:</span>
                  <code className="font-mono font-bold text-emerald-deep" dir="ltr">
                    {item.username}
                  </code>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">كود التفعيل الآمن:</span>
                  <code className="font-mono font-bold text-gold-dark" dir="ltr">
                    {item.activationCode ?? '—'}
                  </code>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
