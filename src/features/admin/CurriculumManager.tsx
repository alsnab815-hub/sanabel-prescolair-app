import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { apiRequest } from '../../data/apiClient';
import {
  SPECIALTIES,
  type AdminBootstrapResponse,
  type DomainDto,
  type ScaleType,
  type SkillDto,
  type Specialty,
  type SubdomainDto,
} from '../../domain/officialTypes';
import { Button, Modal } from '../../components/ui/Primitives';

type FormState =
  | { kind: 'domain'; mode: 'create' | 'edit'; item?: DomainDto }
  | {
      kind: 'subdomain';
      mode: 'create' | 'edit';
      domainId: string;
      item?: SubdomainDto;
    }
  | {
      kind: 'skill';
      mode: 'create' | 'edit';
      domainId: string;
      subdomainId: string | null;
      item?: SkillDto;
    };

const inputCls =
  'w-full rounded-xl border border-sage-200 px-3 py-2 text-sm focus:border-emerald-brand focus:outline-none';

export function CurriculumManager({
  data,
  onReload,
}: {
  data: AdminBootstrapResponse;
  onReload: () => Promise<void>;
}) {
  const { notify } = useAuth();
  const [specialty, setSpecialty] = useState<Specialty>('Arabe');
  const [form, setForm] = useState<FormState | null>(null);

  const [titleAr, setTitleAr] = useState('');
  const [titleFr, setTitleFr] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [supportTipAr, setSupportTipAr] = useState('');
  const [scaleType, setScaleType] = useState<ScaleType>('skill_3');
  const [levels, setLevels] = useState<string[]>([]);

  const levelCodes = data.levels.map((l) => l.code);

  const domains = useMemo(
    () => data.domains.filter((d) => d.specialty === specialty),
    [data.domains, specialty]
  );

  const openForm = (f: FormState) => {
    setForm(f);
    const item = f.item;
    setTitleAr(item?.titleAr ?? '');
    setTitleFr(item?.titleFr ?? '');
    setDescriptionAr(item?.descriptionAr ?? '');
    setSupportTipAr(
      f.kind === 'skill' && f.item ? (f.item as SkillDto).supportTipAr : ''
    );
    setScaleType(
      f.kind === 'domain' && f.item
        ? f.item.scaleType
        : specialty === 'Coran'
          ? 'quran_3'
          : 'skill_3'
    );
    setLevels(
      f.kind === 'skill' && f.item
        ? (f.item as SkillDto).targetLevels
        : levelCodes
    );
  };

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    try {
      await fn();
      notify(okMsg);
      await onReload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّرت العملية.', 'error');
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const common = { titleAr, titleFr, descriptionAr };
    let path = '';
    let body: Record<string, unknown> = {};
    if (form.kind === 'domain') {
      path = '/api/admin/domains';
      body = { ...common, specialty, scaleType };
    } else if (form.kind === 'subdomain') {
      path = '/api/admin/subdomains';
      body = { ...common, domainId: form.domainId };
    } else {
      path = '/api/admin/skills';
      body = {
        ...common,
        supportTipAr,
        domainId: form.domainId,
        subdomainId: form.subdomainId,
        targetLevels: levels,
      };
    }
    const isEdit = form.mode === 'edit' && form.item;
    await run(
      () =>
        apiRequest(isEdit ? `${path}/${form.item!.id}` : path, {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(body),
        }),
      'تم الحفظ بنجاح.'
    );
    setForm(null);
  };

  const toggle = (path: string, isActive: boolean) =>
    run(
      () =>
        apiRequest(path, {
          method: 'PUT',
          body: JSON.stringify({ isActive: !isActive }),
        }),
      isActive ? 'تم إيقاف العنصر.' : 'تم تفعيل العنصر.'
    );

  const reorder = (path: string, direction: 'up' | 'down') =>
    run(
      () =>
        apiRequest(`${path}/reorder`, {
          method: 'PUT',
          body: JSON.stringify({ direction }),
        }),
      'تم تغيير الترتيب.'
    );

  const remove = (path: string, label: string) => {
    if (
      !window.confirm(
        `حذف «${label}»؟ إذا كان مستعملاً في تقويمات سابقة فسيتم إخفاؤه فقط مع الاحتفاظ بنتائج الأطفال.`
      )
    )
      return;
    void run(() => apiRequest(path, { method: 'DELETE' }), 'تمت العملية.');
  };

  const IconBtn = ({
    title,
    onClick,
    children,
    danger,
  }: {
    title: string;
    onClick: () => void;
    children: React.ReactNode;
    danger?: boolean;
  }) => (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`cursor-pointer rounded p-1 text-slate-400 ${
        danger ? 'hover:bg-red-50 hover:text-red-600' : 'hover:bg-sage-100 hover:text-emerald-deep'
      }`}
    >
      {children}
    </button>
  );

  const formTitle = form
    ? `${form.mode === 'edit' ? 'تعديل' : 'إضافة'} ${
        form.kind === 'domain'
          ? 'مجال رئيسي'
          : form.kind === 'subdomain'
            ? 'مجال فرعي'
            : 'مهارة'
      }`
    : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SPECIALTIES.map((sp) => (
            <button
              key={sp.code}
              type="button"
              onClick={() => setSpecialty(sp.code)}
              className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold ${
                specialty === sp.code
                  ? 'border-emerald-brand bg-emerald-brand text-white'
                  : 'border-sage-200 bg-white text-slate-700'
              }`}
            >
              {sp.labelAr}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => openForm({ kind: 'domain', mode: 'create' })}
        >
          <Plus className="h-3.5 w-3.5" />
          إضافة مجال رئيسي
        </Button>
      </div>

      {domains.map((dom, di) => {
        const subs = data.subdomains.filter((s) => s.domainId === dom.id);
        return (
          <div
            key={dom.id}
            className={`rounded-2xl border bg-white shadow-xs ${
              dom.isActive ? 'border-sage-200' : 'border-dashed border-slate-300 opacity-70'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-sage-100 px-5 py-3">
              <div>
                <h3 className="text-sm font-bold text-emerald-deep">{dom.titleAr}</h3>
                <p className="text-[11px] text-slate-500" dir="ltr">
                  {dom.titleFr}
                </p>
              </div>
              <div className="flex items-center gap-0.5">
                <IconBtn title="أعلى" onClick={() => reorder(`/api/admin/domains/${dom.id}`, 'up')}>
                  <ArrowUp className={`h-3.5 w-3.5 ${di === 0 ? 'opacity-30' : ''}`} />
                </IconBtn>
                <IconBtn title="أسفل" onClick={() => reorder(`/api/admin/domains/${dom.id}`, 'down')}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </IconBtn>
                <IconBtn title="تعديل" onClick={() => openForm({ kind: 'domain', mode: 'edit', item: dom })}>
                  <Edit3 className="h-3.5 w-3.5" />
                </IconBtn>
                <IconBtn
                  title={dom.isActive ? 'إيقاف' : 'تفعيل'}
                  onClick={() => toggle(`/api/admin/domains/${dom.id}`, dom.isActive)}
                >
                  {dom.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </IconBtn>
                <IconBtn danger title="حذف" onClick={() => remove(`/api/admin/domains/${dom.id}`, dom.titleAr)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </IconBtn>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openForm({ kind: 'subdomain', mode: 'create', domainId: dom.id })}
                >
                  <Plus className="h-3.5 w-3.5" />
                  مجال فرعي
                </Button>
              </div>
            </div>

            {subs.length === 0 && (
              <div className="px-5 py-3 text-xs text-slate-500">
                لا توجد مجالات فرعية بعد.
              </div>
            )}

            {subs.map((sub, si) => {
              const skills = data.skills.filter((s) => s.subdomainId === sub.id);
              return (
                <div key={sub.id} className="border-b border-sage-100 last:border-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-ivory/60 px-5 py-2">
                    <div className="text-xs font-bold text-slate-800">
                      {sub.titleAr}{' '}
                      <span className="font-normal text-slate-500">({skills.length})</span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <IconBtn title="أعلى" onClick={() => reorder(`/api/admin/subdomains/${sub.id}`, 'up')}>
                        <ArrowUp className={`h-3.5 w-3.5 ${si === 0 ? 'opacity-30' : ''}`} />
                      </IconBtn>
                      <IconBtn title="أسفل" onClick={() => reorder(`/api/admin/subdomains/${sub.id}`, 'down')}>
                        <ArrowDown className="h-3.5 w-3.5" />
                      </IconBtn>
                      <IconBtn
                        title="تعديل"
                        onClick={() =>
                          openForm({ kind: 'subdomain', mode: 'edit', domainId: dom.id, item: sub })
                        }
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </IconBtn>
                      <IconBtn
                        title={sub.isActive ? 'إيقاف' : 'تفعيل'}
                        onClick={() => toggle(`/api/admin/subdomains/${sub.id}`, sub.isActive)}
                      >
                        {sub.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </IconBtn>
                      <IconBtn danger title="حذف" onClick={() => remove(`/api/admin/subdomains/${sub.id}`, sub.titleAr)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconBtn>
                      <Button
                        size="sm"
                        onClick={() =>
                          openForm({
                            kind: 'skill',
                            mode: 'create',
                            domainId: dom.id,
                            subdomainId: sub.id,
                          })
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        مهارة
                      </Button>
                    </div>
                  </div>

                  {skills.map((sk, ki) => (
                    <div
                      key={sk.id}
                      className={`flex items-start justify-between gap-3 px-5 py-2 text-xs ${
                        sk.isActive ? '' : 'opacity-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="ml-2 font-mono text-slate-400">{ki + 1}.</span>
                        <strong className="text-slate-800">{sk.titleAr}</strong>
                        {sk.targetLevels.map((c) => (
                          <span
                            key={c}
                            className="mr-1 rounded bg-gold-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-gold-dark"
                          >
                            {c}
                          </span>
                        ))}
                        {sk.descriptionAr && (
                          <p className="mt-0.5 text-[11px] text-slate-500">{sk.descriptionAr}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <IconBtn title="أعلى" onClick={() => reorder(`/api/admin/skills/${sk.id}`, 'up')}>
                          <ArrowUp className="h-3.5 w-3.5" />
                        </IconBtn>
                        <IconBtn title="أسفل" onClick={() => reorder(`/api/admin/skills/${sk.id}`, 'down')}>
                          <ArrowDown className="h-3.5 w-3.5" />
                        </IconBtn>
                        <IconBtn
                          title="تعديل"
                          onClick={() =>
                            openForm({
                              kind: 'skill',
                              mode: 'edit',
                              domainId: dom.id,
                              subdomainId: sub.id,
                              item: sk,
                            })
                          }
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </IconBtn>
                        <IconBtn
                          title={sk.isActive ? 'إيقاف' : 'تفعيل'}
                          onClick={() => toggle(`/api/admin/skills/${sk.id}`, sk.isActive)}
                        >
                          {sk.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        </IconBtn>
                        <IconBtn danger title="حذف" onClick={() => remove(`/api/admin/skills/${sk.id}`, sk.titleAr)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </IconBtn>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        );
      })}

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={formTitle} size="md">
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">العنوان بالعربية *</label>
            <input className={inputCls} value={titleAr} onChange={(e) => setTitleAr(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">العنوان بالفرنسية / الإنجليزية</label>
            <input className={inputCls} dir="ltr" value={titleFr} onChange={(e) => setTitleFr(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              {form?.kind === 'skill' ? 'وصف المهارة (يظهر لولي الأمر بلغة بسيطة)' : 'الوصف'}
            </label>
            <textarea className={inputCls} rows={2} value={descriptionAr} onChange={(e) => setDescriptionAr(e.target.value)} />
          </div>
          {form?.kind === 'skill' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">توصية الدعم للأسرة</label>
                <textarea className={inputCls} rows={2} value={supportTipAr} onChange={(e) => setSupportTipAr(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">المستويات المناسبة</label>
                <div className="flex gap-2">
                  {levelCodes.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        setLevels((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))
                      }
                      className={`cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-xs font-bold ${
                        levels.includes(c)
                          ? 'border-emerald-brand bg-emerald-brand text-white'
                          : 'border-sage-200 bg-white text-slate-600'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {form?.kind === 'domain' && (
            <div>
              <label className="mb-1 block text-xs font-semibold">سلم التقويم</label>
              <select className={inputCls} value={scaleType} onChange={(e) => setScaleType(e.target.value as ScaleType)}>
                <option value="skill_3">مكتسب / في طور الاكتساب / غير مكتسب</option>
                <option value="quran_3">حفظها وأتقنها / في طور الحفظ / لم يحفظها</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 border-t border-sage-100 pt-3">
            <Button variant="outline" onClick={() => setForm(null)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
