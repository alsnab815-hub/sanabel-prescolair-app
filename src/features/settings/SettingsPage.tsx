import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  ImagePlus,
  Moon,
  Palette,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  Type,
  LayoutTemplate,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import { applyAppSettingsToDocument } from '../../app/theme/applySettings';
import {
  ARABIC_FONT_OPTIONS,
  DEFAULT_APP_SETTINGS,
  LATIN_FONT_OPTIONS,
} from '../../domain/constants/catalog';
import type { AppSettings } from '../../domain/models/types';
import {
  Button,
  Card,
  CardHeader,
  PageHeader,
} from '../../components/ui/Primitives';

export function SettingsPage() {
  const { dataset, updateSettings, resetSettings, notify } = useSanabel();
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState<AppSettings>(
    dataset?.settings ?? DEFAULT_APP_SETTINGS
  );
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (dataset?.settings) {
      setDraft(dataset.settings);
    }
  }, [dataset?.settings]);

  // عند الخروج من الصفحة دون حفظ، نعيد المظهر المحفوظ فعلياً
  useEffect(() => {
    return () => {
      if (dataset?.settings) {
        applyAppSettingsToDocument(dataset.settings);
      }
    };
  }, [dataset?.settings]);

  const updateField = <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (previewing) applyAppSettingsToDocument(next);
      return next;
    });
  };

  const handleTogglePreview = () => {
    if (!previewing) {
      applyAppSettingsToDocument(draft);
      setPreviewing(true);
      notify('المعاينة الحية مفعّلة — اضغط «حفظ الإعدادات» لتثبيتها.', 'info');
    } else {
      if (dataset?.settings) applyAppSettingsToDocument(dataset.settings);
      setPreviewing(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 450 * 1024) {
      notify('يرجى اختيار شعار بحجم أقل من 450 كيلوبايت.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateField('logoUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateSettings(draft);
      setPreviewing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      await resetSettings();
      setPreviewing(false);
    } finally {
      setSaving(false);
    }
  };

  const colorFields: Array<{ key: keyof AppSettings; label: string }> = [
    { key: 'primaryColor', label: 'اللون الأساسي (الهوية)' },
    { key: 'secondaryColor', label: 'اللون الثانوي (الذهبي)' },
    { key: 'buttonColor', label: 'لون الأزرار الرئيسية' },
    { key: 'textColor', label: 'لون النصوص' },
    { key: 'iconColor', label: 'لون الأيقونات' },
    { key: 'appBgColor', label: 'خلفية التطبيق' },
    { key: 'cardBgColor', label: 'خلفية البطاقات' },
    { key: 'menuBgColor', label: 'خلفية القوائم' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="إعدادات التطبيق وتخصيص المظهر"
        subtitle="خاصة بالإدارة — تنعكس التغييرات المحفوظة على جميع واجهات التطبيق والتقارير"
        actions={
          <>
            <Button
              variant={previewing ? 'gold' : 'outline'}
              onClick={handleTogglePreview}
            >
              <Eye className="h-4 w-4" />
              {previewing ? 'إيقاف المعاينة' : 'معاينة قبل الحفظ'}
            </Button>
            <Button variant="outline" onClick={handleReset} disabled={saving}>
              <RotateCcw className="h-4 w-4" />
              استعادة الافتراضي
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              <Save className="h-4 w-4" />
              حفظ الإعدادات
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* 1. الشعار والهوية */}
        <Card>
          <CardHeader
            title="الشعار والهوية المؤسسية"
            subtitle="رفع أو استبدال الشعار وتعديل اسم المؤسسة والتطبيق"
            icon={<ImagePlus className="h-4 w-4" />}
          />
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-sage-200 bg-ivory/70 p-4">
              {draft.logoUrl ? (
                <img
                  src={draft.logoUrl}
                  alt="شعار المؤسسة"
                  className="h-16 w-16 rounded-xl bg-white object-contain p-1 ring-1 ring-sage-200"
                />
              ) : (
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-xl text-xs font-bold text-white"
                  style={{ backgroundColor: draft.primaryColor }}
                >
                  السنابل
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {draft.logoUrl ? 'استبدال الشعار' : 'رفع شعار المؤسسة'}
                </Button>
                {draft.logoUrl && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => updateField('logoUrl', undefined)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    الشعار الافتراضي
                  </Button>
                )}
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                اسم المؤسسة بالعربية
              </label>
              <input
                type="text"
                value={draft.institutionNameAr}
                onChange={(e) =>
                  updateField('institutionNameAr', e.target.value)
                }
                className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                  اسم التطبيق
                </label>
                <input
                  type="text"
                  value={draft.appNameAr}
                  onChange={(e) => updateField('appNameAr', e.target.value)}
                  className="h-10 w-full rounded-xl border border-sage-200 px-3 text-sm focus:border-emerald-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-emerald-deep">
                  الاسم بالفرنسية
                </label>
                <input
                  type="text"
                  value={draft.institutionNameFr}
                  onChange={(e) =>
                    updateField('institutionNameFr', e.target.value)
                  }
                  dir="ltr"
                  className="h-10 w-full rounded-xl border border-sage-200 px-3 text-left text-sm focus:border-emerald-brand focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-1 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.showLogoInApp}
                  onChange={(e) =>
                    updateField('showLogoInApp', e.target.checked)
                  }
                  className="h-4 w-4 accent-emerald-brand"
                />
                <span>إظهار الشعار في صفحات التطبيق</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.showLogoInReports}
                  onChange={(e) =>
                    updateField('showLogoInReports', e.target.checked)
                  }
                  className="h-4 w-4 accent-emerald-brand"
                />
                <span>إظهار الشعار في التقارير و PDF</span>
              </label>
            </div>
          </div>
        </Card>

        {/* 2. الألوان */}
        <Card>
          <CardHeader
            title="الألوان"
            subtitle="الافتراضي: الأخضر الزمردي والذهبي والأبيض والعاجي مع حرية التخصيص"
            icon={<Palette className="h-4 w-4" />}
          />
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
            {colorFields.map(({ key, label }) => {
              const val = String(draft[key] ?? '#0B6B53');
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-sage-200 bg-ivory/50 px-3 py-2.5"
                >
                  <label className="text-xs font-medium text-slate-700">
                    {label}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500" dir="ltr">
                      {val}
                    </span>
                    <input
                      type="color"
                      value={val}
                      onChange={(e) =>
                        updateField(key, e.target.value as never)
                      }
                      className="h-7 w-9 cursor-pointer rounded border border-sage-200 bg-transparent"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* 3. الخطوط والأحجام */}
        <Card>
          <CardHeader
            title="الخطوط وأحجام الكتابة"
            subtitle="مجموعة خطوط عربية واضحة ومريحة للعين مع تحكم في أحجام النصوص والعناوين"
            icon={<Type className="h-4 w-4" />}
          />
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  الخط العربي
                </label>
                <select
                  value={draft.arabicFont}
                  onChange={(e) =>
                    updateField(
                      'arabicFont',
                      e.target.value as AppSettings['arabicFont']
                    )
                  }
                  className="h-10 w-full rounded-xl border border-sage-200 px-3 text-xs font-medium"
                >
                  {ARABIC_FONT_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  خط اللغات الأجنبية (الفرنسية / الإنجليزية)
                </label>
                <select
                  value={draft.latinFont}
                  onChange={(e) =>
                    updateField(
                      'latinFont',
                      e.target.value as AppSettings['latinFont']
                    )
                  }
                  className="h-10 w-full rounded-xl border border-sage-200 px-3 text-xs font-medium"
                >
                  {LATIN_FONT_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  حجم الكتابة العام
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['sm', 'مدمج'],
                      ['md', 'متوسط'],
                      ['lg', 'كبير'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => updateField('fontScale', val)}
                      className={`cursor-pointer rounded-xl border py-2 text-xs font-semibold ${
                        draft.fontScale === val
                          ? 'border-emerald-brand bg-emerald-brand text-white'
                          : 'border-sage-200 bg-white text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  حجم العناوين
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['normal', 'قياسي'],
                      ['large', 'بارز'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => updateField('headingScale', val)}
                      className={`cursor-pointer rounded-xl border py-2 text-xs font-semibold ${
                        draft.headingScale === val
                          ? 'border-emerald-brand bg-emerald-brand text-white'
                          : 'border-sage-200 bg-white text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* 4. التصميم والوضع الفاتح/الداكن */}
        <Card>
          <CardHeader
            title="التصميم والحواف والوضع"
            subtitle="التحكم في شكل البطاقات والأزرار والأيقونات والمسافات"
            icon={<LayoutTemplate className="h-4 w-4" />}
          />
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  الوضع اللوني
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateField('themeMode', 'light')}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                      draft.themeMode === 'light'
                        ? 'border-emerald-brand bg-emerald-brand text-white'
                        : 'border-sage-200 bg-white text-slate-600'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    فاتح
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField('themeMode', 'dark')}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                      draft.themeMode === 'dark'
                        ? 'border-emerald-brand bg-emerald-brand text-white'
                        : 'border-sage-200 bg-white text-slate-600'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    داكن
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  المسافات والكثافة
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['comfortable', 'مريح'],
                      ['compact', 'مدمج'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => updateField('spacingDensity', val)}
                      className={`cursor-pointer rounded-xl border py-2 text-xs font-semibold ${
                        draft.spacingDensity === val
                          ? 'border-emerald-brand bg-emerald-brand text-white'
                          : 'border-sage-200 bg-white text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  شكل البطاقات
                </label>
                <select
                  value={draft.cardStyle}
                  onChange={(e) =>
                    updateField(
                      'cardStyle',
                      e.target.value as AppSettings['cardStyle']
                    )
                  }
                  className="h-9 w-full rounded-xl border border-sage-200 px-2.5 text-xs"
                >
                  <option value="rounded">دائري متوازن</option>
                  <option value="soft">ناعم جداً</option>
                  <option value="sharp">زوايا رسمية</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  شكل الأزرار
                </label>
                <select
                  value={draft.buttonStyle}
                  onChange={(e) =>
                    updateField(
                      'buttonStyle',
                      e.target.value as AppSettings['buttonStyle']
                    )
                  }
                  className="h-9 w-full rounded-xl border border-sage-200 px-2.5 text-xs"
                >
                  <option value="rounded">مستدير</option>
                  <option value="pill">كبسولي</option>
                  <option value="square">مربع رسمي</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-emerald-deep">
                  نمط الأيقونات
                </label>
                <select
                  value={draft.iconStyle}
                  onChange={(e) =>
                    updateField(
                      'iconStyle',
                      e.target.value as AppSettings['iconStyle']
                    )
                  }
                  className="h-9 w-full rounded-xl border border-sage-200 px-2.5 text-xs"
                >
                  <option value="thin">رفيع</option>
                  <option value="regular">متوازن</option>
                  <option value="bold">واضح سميك</option>
                </select>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
