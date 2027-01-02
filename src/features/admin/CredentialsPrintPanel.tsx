import { useMemo, useState } from 'react';
import { Copy, Download, Eye, KeyRound, Printer, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { apiRequest } from '../../data/apiClient';
import type {
  AdminBootstrapResponse,
  GeneratedCredentialDto,
  InstitutionSettingsDto,
  TeacherGeneratedCredentialDto,
} from '../../domain/officialTypes';
import {
  downloadCredentialsCsvFile,
  downloadCredentialsTextFile,
  downloadParentCredentialsPdfDirect,
  printCredentialsBatch,
  printTeacherCredentialsBatch,
} from '../reports/officialPdfBuilder';
import { Button, Card, CardHeader, Modal } from '../../components/ui/Primitives';

export function CredentialsPrintPanel({
  data,
  sessionPasswords,
  onRememberCredentials,
  onReload,
}: {
  data: AdminBootstrapResponse;
  sessionPasswords: Record<string, string>;
  onRememberCredentials: (creds: GeneratedCredentialDto[]) => void;
  onReload: () => Promise<void>;
}) {
  const { notify } = useAuth();
  const [levelId, setLevelId] = useState('all');
  const [classId, setClassId] = useState('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloadingCardsPdf, setDownloadingCardsPdf] = useState(false);
  const [previewChildId, setPreviewChildId] = useState<string | null>(null);

  const handleDownloadDirectPdf = async () => {
    if (filteredRows.length === 0 || downloadingCardsPdf) return;
    try {
      setDownloadingCardsPdf(true);
      const classSlug =
        classId !== 'all'
          ? data.classes.find((c) => c.id === classId)?.code || 'classe'
          : levelId !== 'all'
            ? data.levels.find((l) => l.id === levelId)?.code || 'niveau'
            : 'tous';
      const ok = await downloadParentCredentialsPdfDirect(
        data.institution,
        filteredRows,
        `بطاقات_دخول_الأطفال_${classSlug}.pdf`
      );
      if (ok) {
        notify(`تم تنزيل ${filteredRows.length} بطاقة دخول بصيغة PDF قابلة للقصّ بنجاح.`);
      }
    } catch {
      notify('تعذّر تنزيل ملف PDF مباشرة. يمكنك استخدام زر الطباعة.', 'error');
    } finally {
      setDownloadingCardsPdf(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.children
      .filter((ch) => {
        if (levelId !== 'all' && ch.levelId !== levelId) return false;
        if (classId !== 'all' && ch.classId !== classId) return false;
        if (q && !ch.fullName.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((ch) => {
        const parent = ch.parents?.[0];
        const username = parent?.username || parent?.email || '';
        const tempPwd = parent
          ? sessionPasswords[parent.id] || parent.savedPin || null
          : null;
        return {
          childId: ch.id,
          childName: ch.fullName,
          levelCode: ch.levelCode,
          levelNameFr: ch.levelNameFr,
          classCode: ch.classCode,
          parentId: parent?.id || '',
          parentFullName: parent?.fullName || `ولي أمر ${ch.fullName}`,
          username,
          email: parent?.email || null,
          temporaryPassword: tempPwd,
        } satisfies GeneratedCredentialDto;
      });
  }, [data.children, levelId, classId, search, sessionPasswords]);

  const handleBulkResetAndPrint = async (printImmediately: boolean) => {
    if (filteredRows.length === 0) {
      notify('لا يوجد أطفال مطابقون للفلتر الحالي.', 'warning');
      return;
    }
    if (
      !window.confirm(
        `سيتم إصدار كلمات مرور مؤقتة جديدة ومشفّرة لعدد (${filteredRows.length}) حساباً لتجهيز ملف الطباعة الآمن. متابعة؟`
      )
    ) {
      return;
    }
    try {
      setBusy(true);
      const res = await apiRequest<{
        ok: boolean;
        institution: InstitutionSettingsDto;
        credentials: GeneratedCredentialDto[];
      }>('/api/admin/credentials/reset', {
        method: 'POST',
        body: JSON.stringify({
          levelId,
          classId,
          search,
          resetPasswords: true,
        }),
      });
      onRememberCredentials(res.credentials);
      await onReload();
      notify(`تم تجهيز ${res.credentials.length} بطاقة دخول بكلمات مرور مؤقتة جديدة.`);
      if (printImmediately) {
        const opened = printCredentialsBatch(res.institution, res.credentials);
        if (!opened) {
          notify('يرجى السماح بالنوافذ المنبثقة لفتح ملف الطباعة PDF.', 'warning');
        }
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر إعادة تعيين الحسابات.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResetSingle = async (row: GeneratedCredentialDto) => {
    try {
      setBusy(true);
      if (!row.parentId) {
        const res = await apiRequest<{
          ok: boolean;
          credentials: GeneratedCredentialDto[];
        }>('/api/admin/credentials/reset', {
          method: 'POST',
          body: JSON.stringify({ childIds: [row.childId], resetPasswords: true }),
        });
        onRememberCredentials(res.credentials);
      } else {
        const res = await apiRequest<{
          ok: boolean;
          parentId: string;
          username: string;
          temporaryPassword: string;
        }>(`/api/admin/parents/${row.parentId}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        onRememberCredentials([
          {
            ...row,
            username: res.username,
            temporaryPassword: res.temporaryPassword,
          },
        ]);
      }
      await onReload();
      notify(`تم إصدار كلمة مرور مؤقتة جديدة لحساب «${row.childName}».`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'فشل إعادة التعيين.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePrintTeachersBatch = async () => {
    if (data.teachers.length === 0) {
      notify('لا توجد حسابات مربيات أو أساتذة بعد.', 'warning');
      return;
    }
    if (
      !window.confirm(
        `سيتم إصدار كلمات مرور أولية جديدة لعدد (${data.teachers.length}) أستاذ(ة) وتجهيز بطاقات الطباعة PDF. متابعة؟`
      )
    ) {
      return;
    }
    try {
      setBusy(true);
      const res = await apiRequest<{
        ok: boolean;
        institution: InstitutionSettingsDto;
        credentials: TeacherGeneratedCredentialDto[];
      }>('/api/admin/teachers/credentials/reset', {
        method: 'POST',
        body: JSON.stringify({ resetPasswords: true }),
      });
      const opened = printTeacherCredentialsBatch(res.institution, res.credentials);
      if (!opened) notify('يرجى السماح بالنوافذ المنبثقة لفتح ملف الطباعة PDF.', 'warning');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تجهيز بيانات الأساتذة.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const previewRow = useMemo(
    () => (previewChildId ? filteredRows.find((r) => r.childId === previewChildId) || null : null),
    [filteredRows, previewChildId]
  );

  const handleDownloadSingleTxt = (row: GeneratedCredentialDto) => {
    downloadCredentialsTextFile(
      `identifiants_${row.childName.replace(/\s+/g, '_')}.txt`,
      [
        `${data.institution.nameAr} — ${data.institution.nameFr}`,
        '========================================',
        `الطفل: ${row.childName}`,
        `المستوى / القسم: ${row.levelNameFr} (${row.classCode})`,
        `اسم المستخدم: ${row.username || '—'}`,
        `كلمة المرور المؤقتة: ${row.temporaryPassword || 'مشفّرة — أعد التعيين لإصدار كلمة جديدة'}`,
      ]
    );
    notify('تم تنزيل ملف بيانات الدخول بنجاح.');
  };

  const handleDownloadBatchCsv = () => {
    if (filteredRows.length === 0) {
      notify('لا توجد بيانات للتنزيل.', 'warning');
      return;
    }
    downloadCredentialsCsvFile(
      `sanabel_identifiants_${new Date().toISOString().slice(0, 10)}.csv`,
      ['اسم الطفل', 'المستوى', 'القسم', 'اسم المستخدم', 'كلمة المرور المؤقتة'],
      filteredRows.map((r) => [
        r.childName,
        r.levelNameFr,
        r.classCode,
        r.username || '',
        r.temporaryPassword || 'مشفّرة (أعد التعيين)',
      ])
    );
    notify(`تم تنزيل لائحة (${filteredRows.length}) حساب بصيغة CSV.`);
  };

  const handlePrintCurrent = () => {
    if (filteredRows.length === 0) {
      notify('لا توجد بطاقات للطباعة.', 'warning');
      return;
    }
    const opened = printCredentialsBatch(data.institution, filteredRows);
    if (!opened) {
      notify('يرجى السماح بالنوافذ المنبثقة لفتح ملف الطباعة PDF.', 'warning');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-2xl border border-sage-200 bg-sage-50 p-4 text-xs text-sage-700">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
        <div>
          <strong className="text-emerald-deep">حماية كلمات المرور:</strong> تُحفظ
          جميع كلمات المرور مشفّرة (scrypt) ولا يمكن استرجاع كلمات المرور القديمة.
          لإدراج كلمات مرور أولية في ملف الطباعة الجماعي، استعمل زر{' '}
          <strong>«إعادة تعيين وتجهيز الطباعة PDF»</strong> لإصدار كلمات مرور
          مؤقتة قوية وجديدة.
        </div>
      </div>

      <Card>
        <CardHeader
          title="طباعة بيانات الدخول — Impression des identifiants"
          subtitle="استخراج بطاقات دخول أولياء الأمور القابلة للقص والتوزيع بصيغة PDF (للإدارة فقط)"
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={downloadingCardsPdf || filteredRows.length === 0}
                onClick={() => void handleDownloadDirectPdf()}
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingCardsPdf
                  ? 'جارٍ إعداد PDF...'
                  : `تنزيل بطاقات الأطفال PDF (${filteredRows.length})`}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || filteredRows.length === 0}
                onClick={() => handleBulkResetAndPrint(true)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                إعادة تعيين جماعي وطباعة PDF ({filteredRows.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || data.teachers.length === 0}
                onClick={handlePrintTeachersBatch}
              >
                <Printer className="h-3.5 w-3.5" />
                بيانات الأساتذة PDF ({data.teachers.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={filteredRows.length === 0}
                onClick={handleDownloadBatchCsv}
              >
                <Download className="h-3.5 w-3.5" />
                تنزيل CSV
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={filteredRows.length === 0}
                onClick={handlePrintCurrent}
              >
                <Printer className="h-3.5 w-3.5" />
                طباعة القائمة الحالية PDF
              </Button>
            </div>
          }
        />

        <div className="flex flex-wrap items-center gap-2 border-b border-sage-100 bg-ivory/60 px-5 py-3">
          <select
            value={levelId}
            onChange={(e) => {
              setLevelId(e.target.value);
              setClassId('all');
            }}
            className="h-9 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">جميع المستويات</option>
            {data.levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nameFr}
              </option>
            ))}
          </select>

          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="h-9 rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
          >
            <option value="all">جميع الأقسام</option>
            {data.classes
              .filter((c) => levelId === 'all' || c.levelId === levelId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.levelCode}
                </option>
              ))}
          </select>

          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم الطفل..."
              className="h-9 w-full rounded-xl border border-sage-200 bg-white pr-8 pl-3 text-xs"
            />
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            لا يوجد أطفال مسجلون مطابقون للبحث.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-right text-xs">
              <thead className="border-b border-sage-200 bg-sage-50 text-emerald-deep">
                <tr>
                  <th className="px-4 py-3 font-semibold">اسم الطفل</th>
                  <th className="px-4 py-3 font-semibold">المستوى</th>
                  <th className="px-4 py-3 font-semibold">القسم</th>
                  <th className="px-4 py-3 font-semibold">اسم المستخدم</th>
                  <th className="px-4 py-3 font-semibold">كلمة المرور المؤقتة</th>
                  <th className="px-4 py-3 font-semibold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sage-100">
                {filteredRows.map((row) => (
                  <tr key={row.childId} className="hover:bg-ivory/50">
                    <td className="px-4 py-2.5 font-bold text-emerald-deep">
                      {row.childName}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600" dir="ltr">
                      {row.levelNameFr}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="rounded bg-gold-soft px-2 py-0.5 font-mono font-bold text-gold-dark">
                        {row.classCode}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-800" dir="ltr">
                      {row.username || '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      {row.temporaryPassword ? (
                        <span className="rounded bg-emerald-soft px-2 py-0.5 font-bold text-emerald-brand" dir="ltr">
                          {row.temporaryPassword}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          مشفّرة (أعد التعيين للطباعة)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewChildId(row.childId)}
                          title="معاينة بطاقة الدخول"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          معاينة
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDownloadSingleTxt(row)}
                          title="تنزيل بيانات الدخول"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => handleResetSingle(row)}
                          title="إصدار كلمة مرور جديدة (4 أرقام)"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          جديدة
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* نافذة معاينة وتنزيل بيانات الدخول */}
      <Modal
        open={Boolean(previewRow)}
        onClose={() => setPreviewChildId(null)}
        title="معاينة بطاقة بيانات الدخول"
        subtitle="يمكنك النسخ أو التنزيل أو الطباعة A4 مباشرة"
        size="sm"
      >
        {previewRow && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2 rounded-xl border border-sage-200 bg-sage-50 p-4">
              <div className="text-[11px] font-bold text-emerald-deep">
                {data.institution.nameAr}
              </div>
              <div className="border-t border-sage-200 pt-2">
                <strong>الطفل:</strong> {previewRow.childName} ({previewRow.classCode})
              </div>
              <div className="flex items-center justify-between border-t border-sage-200 pt-2">
                <span>اسم المستخدم:</span>
                <strong className="font-mono text-sm text-emerald-deep" dir="ltr">
                  {previewRow.username || '—'}
                </strong>
              </div>
              <div className="flex items-center justify-between border-t border-sage-200 pt-2">
                <span>كلمة المرور المؤقتة:</span>
                {previewRow.temporaryPassword ? (
                  <strong className="font-mono text-base text-emerald-brand" dir="ltr">
                    {previewRow.temporaryPassword}
                  </strong>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    مشفّرة — اضغط «كلمة مرور جديدة» لعرضها
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {!previewRow.temporaryPassword && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void handleResetSingle(previewRow)}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  كلمة مرور جديدة (4 أرقام)
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `الطفل: ${previewRow.childName}\nاسم المستخدم: ${previewRow.username}\nكلمة المرور: ${previewRow.temporaryPassword || '(مشفّرة)'}`
                  );
                  notify('تم نسخ بيانات الدخول.');
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                نسخ
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleDownloadSingleTxt(previewRow)}
              >
                <Download className="h-3.5 w-3.5" />
                تنزيل
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  const ok = printCredentialsBatch(data.institution, [previewRow]);
                  if (!ok) notify('يرجى السماح بالنوافذ المنبثقة للطباعة PDF.', 'warning');
                }}
              >
                <Printer className="h-3.5 w-3.5" />
                طباعة PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
