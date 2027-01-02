import { useCallback, useEffect, useState } from 'react';
import { Activity, Cpu, Save, ShieldCheck, Sparkles } from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import { useAuth } from '../../application/AuthContext';
import { Button, Card, CardHeader } from '../../components/ui/Primitives';

interface AiGovernanceResponse {
  settings: {
    isEnabled: boolean;
    allowTeacher: boolean;
    allowParent: boolean;
    allowChild: boolean;
    dailyLimitAdmin: number;
    dailyLimitTeacher: number;
    dailyLimitParent: number;
    dailyLimitChild: number;
    retentionDays: number;
  };
  providerInfo: {
    provider: string;
    model: string;
    externalConfigured: boolean;
    estimatedCostPer1kRequestsUsd: number;
  };
  usage: {
    totalRequests: number;
    totalTokens: number;
    totalCostUsd: number;
    todayRequests: number;
    todayCostUsd: number;
    bySpace: Array<{ spaceMode: string; count: number }>;
  };
}

export function AdminAiGovernancePanel() {
  const { notify } = useAuth();
  const [data, setData] = useState<AiGovernanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<AiGovernanceResponse>('/api/admin/ai/governance');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل إعدادات Sanabel AI.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (!data) return;
    try {
      setSaving(true);
      const res = await apiRequest<AiGovernanceResponse>('/api/admin/ai/settings', {
        method: 'PUT',
        body: JSON.stringify(data.settings),
      });
      setData(res);
      notify('تم حفظ إعدادات وحدود استعمال Sanabel AI بنجاح.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ الإعدادات.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return (
      <Card>
        <div className="p-8 text-center text-xs text-slate-500">
          جارٍ تحميل لوحة تحكم Sanabel AI...
        </div>
      </Card>
    );
  }

  const s = data.settings;
  const p = data.providerInfo;
  const u = data.usage;

  return (
    <div className="space-y-5" dir="rtl">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E4D4B7] bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <Cpu className="h-3.5 w-3.5 text-[#7A1C32]" />
            <span>مزود الذكاء الاصطناعي النشط</span>
          </div>
          <div className="mt-1 text-base font-black text-[#5C1224]" dir="ltr">
            {p.provider} ({p.model})
          </div>
          <div className="mt-0.5 text-[10px] font-bold text-emerald-700">
            {p.externalConfigured
              ? 'مربوط بمفتاح API سري على الخادم'
              : 'الوضع الاقتصادي المدمج (0$ تكلفة)'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E4D4B7] bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <Activity className="h-3.5 w-3.5 text-[#5B21B6]" />
            <span>طلبات اليوم / الإجمالي</span>
          </div>
          <div className="mt-1 text-2xl font-black text-[#5B21B6]">
            {u.todayRequests} <span className="text-xs font-bold text-slate-400">/ {u.totalRequests}</span>
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500">محادثات مؤقتة بدون تخزين نصوص</div>
        </div>

        <div className="rounded-2xl border border-[#E4D4B7] bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-[#8F641B]" />
            <span>التكلفة التقديرية (اليوم / الإجمالي)</span>
          </div>
          <div className="mt-1 text-2xl font-black text-[#8F641B]" dir="ltr">
            ${u.todayCostUsd.toFixed(4)} / ${u.totalCostUsd.toFixed(4)}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500">
            إجمالي التوكنز: {u.totalTokens.toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>حماية البيانات والتخزين</span>
          </div>
          <div className="mt-1 text-sm font-black text-emerald-900">Ephemeral Mode</div>
          <div className="mt-0.5 text-[10px] font-bold text-emerald-700">
            0 بايت تخزين محادثات في Supabase
          </div>
        </div>
      </div>

      <Card>
        <CardHeader
          title="التحكم وحوكمة Sanabel AI"
          subtitle="تفعيل أو تعطيل المساعد مؤقتاً، وتحديد الحد اليومي للأسئلة لكل فئة للتحكم الكامل في التكلفة والموارد."
          action={
            <Button onClick={handleSave} disabled={saving}>
              <Save className="h-4 w-4" />
              <span>{saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}</span>
            </Button>
          }
        />

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-[#E4D4B7] bg-[#FFFDF9] p-4">
            <div className="text-xs font-black text-[#5C1224]">تفعيل الفضاءات</div>
            {[
              { key: 'isEnabled', label: 'تفعيل Sanabel AI على مستوى المؤسسة بالكامل' },
              { key: 'allowTeacher', label: 'السماح في فضاء المربية والأستاذ' },
              { key: 'allowParent', label: 'السماح في فضاء ولي الأمر' },
              { key: 'allowChild', label: 'السماح بوضع الطفل الآمن (تعليم وألعاب)' },
            ].map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center gap-2.5 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(s[item.key as keyof typeof s])}
                  onChange={(e) =>
                    setData((prev) =>
                      prev
                        ? {
                            ...prev,
                            settings: { ...prev.settings, [item.key]: e.target.checked },
                          }
                        : prev
                    )
                  }
                  className="h-4 w-4 accent-[#7A1C32]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="space-y-3 rounded-2xl border border-[#E4D4B7] bg-[#FFFDF9] p-4">
            <div className="text-xs font-black text-[#5C1224]">الحد اليومي للأسئلة لكل مستخدم</div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                { key: 'dailyLimitAdmin', label: 'الإدارة (سؤال/يوم)' },
                { key: 'dailyLimitTeacher', label: 'المربية (سؤال/يوم)' },
                { key: 'dailyLimitParent', label: 'ولي الأمر (سؤال/يوم)' },
                { key: 'dailyLimitChild', label: 'وضع الطفل (سؤال/يوم)' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    {f.label}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={Number(s[f.key as keyof typeof s])}
                    onChange={(e) =>
                      setData((prev) =>
                        prev
                          ? {
                              ...prev,
                              settings: { ...prev.settings, [f.key]: Number(e.target.value) },
                            }
                          : prev
                      )
                    }
                    className="w-full rounded-xl border border-[#D9C39E] bg-white px-3 py-1.5 font-bold text-[#5C1224]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
