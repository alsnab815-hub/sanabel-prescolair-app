import { useState } from 'react';
import {
  Copy,
  KeyRound,
  Mail,
  Power,
  Printer,
  Search,
  UserCheck,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  APP_ROLE_META,
  INVITATION_STATUS_META,
} from '../../domain/constants/catalog';
import type { AppRole, IssuedCredentials } from '../../domain/models/types';
import { Button, Card, PageHeader } from '../../components/ui/Primitives';
import { BatchCredentialsModal } from './BatchCredentialsModal';

export function AccountsPage() {
  const {
    dataset,
    session,
    resetAccountPassword,
    issueActivationCodeBatch,
    resendInvitation,
    toggleAccountActive,
    notify,
  } = useSanabel();

  const [roleFilter, setRoleFilter] = useState<AppRole | 'all'>('all');
  const [search, setSearch] = useState('');
  const [batchRole, setBatchRole] = useState<'parent' | 'teacher'>('parent');
  const [batchItems, setBatchItems] = useState<IssuedCredentials[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);

  if (!dataset) return null;

  const q = search.trim().toLowerCase();
  const accounts = dataset.accounts.filter((a) => {
    if (roleFilter !== 'all' && a.role !== roleFilter) return false;
    if (
      q &&
      !a.fullName.toLowerCase().includes(q) &&
      !a.username.toLowerCase().includes(q) &&
      !(a.email ?? '').toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const handleOpenBatch = async (role: 'parent' | 'teacher') => {
    try {
      const list = await issueActivationCodeBatch(role);
      setBatchRole(role);
      setBatchItems(list);
      setBatchOpen(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تجهيز البطاقات.', 'error');
    }
  };

  const copyUsername = async (username: string) => {
    try {
      await navigator.clipboard.writeText(username);
      notify(`تم نسخ اسم المستخدم: ${username}`);
    } catch {
      notify('تعذّر النسخ التلقائي.', 'warning');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="إدارة حسابات الدخول وطباعة البطاقات"
        subtitle="طباعة بطاقات التفعيل القابلة للقص أو تصديرها كـ Excel لأولياء الأمور والمربيات دون كشف كلمات المرور السرية"
        actions={
          <>
            <Button variant="gold" onClick={() => handleOpenBatch('parent')}>
              <Printer className="h-4 w-4" />
              بطاقات أولياء الأمور (PDF / Excel)
            </Button>
            <Button variant="secondary" onClick={() => handleOpenBatch('teacher')}>
              <Printer className="h-4 w-4" />
              بطاقات المربيات
            </Button>
          </>
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 md:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو اسم المستخدم..."
              className="h-10 w-full rounded-xl border border-sage-200 bg-ivory/60 pr-9 pl-3 text-sm focus:border-emerald-brand focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'admin', 'teacher', 'parent'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  roleFilter === r
                    ? 'border-emerald-brand bg-emerald-brand text-white'
                    : 'border-sage-200 bg-white text-slate-600'
                }`}
              >
                {r === 'all' ? 'الكل' : APP_ROLE_META[r].labelAr}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-right text-xs">
            <thead className="border-b border-sage-200 bg-sage-50/80 text-emerald-deep">
              <tr>
                <th className="px-4 py-3 font-semibold">الاسم</th>
                <th className="px-4 py-3 font-semibold">الدور</th>
                <th className="px-4 py-3 font-semibold">اسم المستخدم</th>
                <th className="px-4 py-3 font-semibold">البريد الحقيقي</th>
                <th className="px-4 py-3 font-semibold">الحالة</th>
                <th className="px-4 py-3 font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sage-100">
              {accounts.map((acc) => {
                const roleMeta = APP_ROLE_META[acc.role];
                const invMeta = INVITATION_STATUS_META[acc.invitationStatus];
                return (
                  <tr key={acc.id} className="hover:bg-ivory/70">
                    <td className="px-4 py-3.5 font-semibold text-emerald-deep">
                      <div className="flex items-center gap-2">
                        <UserCheck className="h-4 w-4 text-sage-600" />
                        {acc.fullName}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${roleMeta.badgeClass}`}
                      >
                        {roleMeta.labelAr}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => copyUsername(acc.username)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sage-50 px-2 py-1 font-mono font-semibold text-emerald-deep hover:bg-emerald-soft"
                        dir="ltr"
                      >
                        {acc.username}
                        <Copy className="h-3 w-3 opacity-60" />
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {acc.email ? (
                        <span className="font-mono text-[11px]" dir="ltr">
                          {acc.email}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          غير مسجّل
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${invMeta.className}`}
                      >
                        {invMeta.labelAr}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => resendInvitation(acc.id)}
                        >
                          <Mail className="h-3.5 w-3.5" />
                          دعوة
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => resetAccountPassword(acc.id)}
                          title="إصدار كود تفعيل جديد"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </Button>
                        {acc.id !== session?.accountId && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              toggleAccountActive(acc.id, !acc.isActive)
                            }
                            title={acc.isActive ? 'تعطيل الحساب' : 'تفعيل الحساب'}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <BatchCredentialsModal
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        role={batchRole}
        items={batchItems}
      />
    </div>
  );
}
