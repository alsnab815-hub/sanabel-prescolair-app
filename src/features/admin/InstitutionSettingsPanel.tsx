import { useState } from 'react';
import { Building2, Download, ImagePlus, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { apiRequest, getStoredToken } from '../../data/apiClient';
import type { InstitutionSettingsDto } from '../../domain/officialTypes';
import { SanabelLogo } from '../../components/brand/SanabelLogo';
import { Button, Card, CardHeader } from '../../components/ui/Primitives';

export function InstitutionSettingsPanel({
  initial,
  onSaved,
}: {
  initial: InstitutionSettingsDto;
  onSaved: () => Promise<void>;
}) {
  const { notify, setInstitutionDirect } = useAuth();
  const [nameAr, setNameAr] = useState(initial.nameAr);
  const [nameFr, setNameFr] = useState(initial.nameFr);
  const [nameEn, setNameEn] = useState(initial.nameEn || '');
  const [address, setAddress] = useState(initial.address || '');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(
    initial.logoDataUrl
  );
  const [saving, setSaving] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);

  const handleExportBackup = async () => {
    try {
      setExportingBackup(true);
      const token = getStoredToken();
      const res = await fetch('/api/admin/backup/export', {
        method: 'GET',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error || 'تعذّر تصدير النسخة الاحتياطية.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      a.href = url;
      a.download = `sanabel-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('تم تنزيل النسخة الاحتياطية الآمنة بنجاح (بدون رموز الجلسات النشطة).');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تصدير النسخة الاحتياطية.', 'error');
    } finally {
      setExportingBackup(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('يرجى اختيار ملف صورة صالح (PNG / JPG / SVG / WebP).', 'error');
      return;
    }
    if (file.size > 1_000_000) {
      notify('حجم الصورة يجب ألا يتجاوز 1 ميغابايت.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiRequest<{
        ok: boolean;
        institution: InstitutionSettingsDto;
      }>('/api/admin/institution', {
        method: 'PUT',
        body: JSON.stringify({
          nameAr,
          nameFr,
          nameEn,
          address,
          logoDataUrl,
        }),
      });
      setInstitutionDirect(res.institution);
      notify('تم حفظ إعدادات المؤسسة وستنعكس تلقائياً على الواجهات والتقارير.');
      await onSaved();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ الإعدادات.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewInst: InstitutionSettingsDto = {
    nameAr,
    nameFr,
    nameEn,
    address,
    logoDataUrl,
  };

  return (
    <div className="space-y-5">
    <Card>
      <CardHeader
        title="إعدادات المؤسسة — Paramètres de l'établissement"
        subtitle="تحديث الاسم الرسمي، الشعار، وعنوان المؤسسة لينعكس تلقائياً على تسجيل الدخول وجميع تقارير PDF"
      />
      <form onSubmit={handleSave} className="space-y-5 p-5">
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-sage-200 bg-sage-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <SanabelLogo size={64} showText institutionOverride={previewInst} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-brand bg-white px-3 text-xs font-bold text-emerald-brand transition hover:bg-emerald-soft">
              <ImagePlus className="h-4 w-4" />
              <span>رفع / استبدال الشعار</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </label>
            {logoDataUrl && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setLogoDataUrl(null)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                استعادة الشعار الافتراضي
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-emerald-deep">
              اسم المؤسسة بالعربية *
            </label>
            <input
              type="text"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-emerald-deep">
              Nom de l'établissement (الفرنسية) *
            </label>
            <input
              type="text"
              value={nameFr}
              onChange={(e) => setNameFr(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-emerald-deep">
              Institution Name (الإنجليزية — اختياري)
            </label>
            <input
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              dir="ltr"
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-emerald-deep">
              عنوان المؤسسة (يظهر في تسجيل الدخول والتقارير الرسمية) *
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm"
              required
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sage-100 pt-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Building2 className="h-4 w-4 text-sage-600" />
            <span>تنعكس التغييرات فوراً على كل الوثائق والتقارير الجديدة.</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={
                saving ||
                (nameAr === initial.nameAr &&
                  nameFr === initial.nameFr &&
                  nameEn === (initial.nameEn || '') &&
                  address === (initial.address || '') &&
                  logoDataUrl === initial.logoDataUrl)
              }
              onClick={() => {
                setNameAr(initial.nameAr);
                setNameFr(initial.nameFr);
                setNameEn(initial.nameEn || '');
                setAddress(initial.address || '');
                setLogoDataUrl(initial.logoDataUrl);
                notify('تم إلغاء التعديلات غير المحفوظة.');
              }}
            >
              إلغاء
            </Button>
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'جاري الحفظ...' : 'حفظ إعدادات المؤسسة'}
            </Button>
          </div>
        </div>
      </form>
    </Card>

    <Card>
      <CardHeader
        title="النسخ الاحتياطي الآمن لقاعدة البيانات — Sauvegarde sécurisée"
        subtitle="تصدير نسخة احتياطية كاملة وموثقة ببصمة SHA-256 (متاحة للإدارة فقط دون كشف رموز الجلسات)"
      />
      <div className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="text-xs leading-6 text-slate-600">
            <p className="font-bold text-emerald-deep">
              نسخة شاملة للجداول الـ 19 (الأطفال، الأقسام، التقييمات، المهارات، والإعدادات)
            </p>
            <p>
              احتفظ بالملف في مكان آمن على حاسوب الإدارة لاسترجاعه عند الحاجة.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={exportingBackup}
          onClick={handleExportBackup}
        >
          <Download className="h-4 w-4" />
          {exportingBackup ? 'جاري التصدير...' : 'تصدير نسخة احتياطية (JSON)'}
        </Button>
      </div>
    </Card>
    </div>
  );
}
