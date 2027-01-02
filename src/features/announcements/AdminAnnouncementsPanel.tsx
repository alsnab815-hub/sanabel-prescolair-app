import { useCallback, useEffect, useState } from 'react';
import { Bell, Megaphone, Send, Trash2 } from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import type {
  AnnouncementDto,
  ClassDto,
  LevelDto,
} from '../../domain/officialTypes';
import { Button, Card, CardHeader, EmptyState } from '../../components/ui/Primitives';

interface AdminAnnouncementsPanelProps {
  levels: LevelDto[];
  classes: ClassDto[];
  onNotify: (msg: string, tone?: 'success' | 'error' | 'warning') => void;
}

export function AdminAnnouncementsPanel({
  levels,
  classes,
  onNotify,
}: AdminAnnouncementsPanelProps) {
  const [items, setItems] = useState<AnnouncementDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetAudience, setTargetAudience] = useState<
    'all' | 'parents' | 'teachers' | 'level' | 'class'
  >('all');
  const [targetLevelId, setTargetLevelId] = useState('');
  const [targetClassId, setTargetClassId] = useState('');
  const [priority, setPriority] = useState<'normal' | 'important'>('normal');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ announcements: AnnouncementDto[] }>(
        '/api/admin/announcements'
      );
      setItems(res.announcements || []);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'تعذّر تحميل الإعلانات.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      onNotify('يرجى إدخال عنوان ونص الإعلان.', 'warning');
      return;
    }
    try {
      setSubmitting(true);
      await apiRequest('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          targetAudience,
          targetLevelId: targetAudience === 'level' ? targetLevelId : null,
          targetClassId: targetAudience === 'class' ? targetClassId : null,
          priority,
        }),
      });
      setTitle('');
      setBody('');
      setPriority('normal');
      onNotify('تم نشر الإعلان بنجاح وسيظهر فوراً للفئة المستهدفة.');
      await load();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'تعذّر نشر الإعلان.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('هل تريد حذف هذا الإعلان نهائياً؟')) return;
    try {
      await apiRequest(`/api/admin/announcements/${id}`, { method: 'DELETE' });
      onNotify('تم حذف الإعلان بنجاح.');
      await load();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'تعذّر حذف الإعلان.',
        'error'
      );
    }
  };

  const audienceLabel = (a: AnnouncementDto) => {
    if (a.targetAudience === 'all') return 'الجميع (الأولياء والمربيات)';
    if (a.targetAudience === 'parents') return 'أولياء الأمور فقط';
    if (a.targetAudience === 'teachers') return 'المربيات والأساتذة فقط';
    if (a.targetAudience === 'level') return `المستوى: ${a.targetLevelCode || ''}`;
    if (a.targetAudience === 'class') return `القسم: ${a.targetClassCode || ''}`;
    return a.targetAudience;
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="نشر إعلان أو إشعار رسمي جديد"
          subtitle="يظهر تلقائياً في أعلى فضاء أولياء الأمور و/أو المربيات حسب الفئة المستهدفة"
        />
        <form onSubmit={handleCreate} className="space-y-3 p-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-emerald-deep">
                عنوان الإعلان
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: موعد تسليم استمارات الفترة الأولى"
                className="h-10 w-full rounded-xl border border-sage-200 bg-ivory/40 px-3 text-xs font-semibold text-slate-900 focus:border-emerald-brand focus:bg-white focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-emerald-deep">
                الفئة المستهدفة
              </label>
              <select
                value={targetAudience}
                onChange={(e) =>
                  setTargetAudience(
                    e.target.value as 'all' | 'parents' | 'teachers' | 'level' | 'class'
                  )
                }
                className="h-10 w-full rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
              >
                <option value="all">الجميع (أولياء الأمور + المربيات)</option>
                <option value="parents">أولياء الأمور فقط</option>
                <option value="teachers">المربيات والأساتذة فقط</option>
                <option value="level">مستوى محدد (PS / MS / GS)</option>
                <option value="class">قسم محدد</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-emerald-deep">
                الأولوية
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'normal' | 'important')}
                className="h-10 w-full rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
              >
                <option value="normal">عادي</option>
                <option value="important">هام (يظهر في المقدمة)</option>
              </select>
            </div>

            {targetAudience === 'level' && (
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-emerald-deep">
                  اختر المستوى
                </label>
                <select
                  value={targetLevelId}
                  onChange={(e) => setTargetLevelId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
                  required
                >
                  <option value="">— اختر المستوى —</option>
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.nameFr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetAudience === 'class' && (
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-emerald-deep">
                  اختر القسم
                </label>
                <select
                  value={targetClassId}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-sage-200 bg-white px-3 text-xs font-semibold text-emerald-deep"
                  required
                >
                  <option value="">— اختر القسم —</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.levelCode}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-emerald-deep">
                نص الإعلان
              </label>
              <textarea
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="اكتب نص الإعلان بوضوح..."
                className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-3 text-xs leading-relaxed text-slate-900 focus:border-emerald-brand focus:bg-white focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting || (!title.trim() && !body.trim())}
              onClick={() => {
                setTitle('');
                setBody('');
                setTargetAudience('all');
                setTargetLevelId('');
                setTargetClassId('');
                setPriority('normal');
              }}
            >
              إلغاء
            </Button>
            <Button type="submit" disabled={submitting}>
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? 'جارٍ الحفظ والنشر...' : 'حفظ ونشر الإعلان'}</span>
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader
          title={`الإعلانات المنشورة (${items.length})`}
          subtitle="يمكنك حذف أي إعلان في أي وقت ليختفي فوراً من فضاء الأولياء والمربيات"
        />
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">جاري التحميل...</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-6 w-6" />}
            title="لا توجد إعلانات منشورة حالياً"
            description="استخدم النموذج أعلاه لإرسال إعلان أو تذكير سريع لأولياء الأمور أو المربيات."
          />
        ) : (
          <div className="divide-y divide-sage-100">
            {items.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-start justify-between gap-3 p-4 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {a.priority === 'important' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#7A1C32] px-2 py-0.5 text-[10px] font-bold text-white">
                        <Bell className="h-2.5 w-2.5" />
                        هام
                      </span>
                    )}
                    <strong className="text-sm text-emerald-deep">{a.title}</strong>
                    <span className="rounded-full border border-sage-200 bg-sage-50 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                      {audienceLabel(a)}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line leading-relaxed text-slate-700">
                    {a.body}
                  </p>
                  <div className="mt-1 text-[10px] text-slate-400">
                    نُشر بتاريخ:{' '}
                    {new Date(a.createdAt).toLocaleString('ar-MA', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-600 hover:bg-red-50"
                  onClick={() => void handleDelete(a.id)}
                  title="حذف الإعلان"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
