import { useState } from 'react';
import {
  Check,
  Copy,
  Mail,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { useSanabel } from '../../application/context/SanabelContext';
import {
  APP_ROLE_META,
  INSTITUTION_INFO,
} from '../../domain/constants/catalog';
import { SanabelLogo } from '../brand/SanabelLogo';
import { Button, Modal } from '../ui/Primitives';

export function CredentialsCardModal() {
  const {
    issuedCredentials,
    setIssuedCredentials,
    emailDeliveryAvailable,
    notify,
  } = useSanabel();
  const [copiedField, setCopiedField] = useState<
    'user' | 'pass' | 'invite' | 'all' | null
  >(null);

  if (!issuedCredentials) return null;

  const roleMeta = APP_ROLE_META[issuedCredentials.role];

  const copyText = async (
    text: string,
    field: 'user' | 'pass' | 'invite' | 'all'
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      notify('تم النسخ إلى الحافظة.');
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      notify('تعذّر النسخ التلقائي، يمكنك تحديد النص ونسخه يدوياً.', 'warning');
    }
  };

  const mailtoHref =
    issuedCredentials.email &&
    issuedCredentials.invitationSubject &&
    issuedCredentials.invitationBody
      ? `mailto:${encodeURIComponent(
          issuedCredentials.email
        )}?subject=${encodeURIComponent(
          issuedCredentials.invitationSubject
        )}&body=${encodeURIComponent(issuedCredentials.invitationBody)}`
      : null;

  const handlePrintCard = () => {
    const win = window.open('', '_blank', 'width=540,height=520');
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>بطاقة بيانات الدخول — مؤسسة السنابل</title>
<style>
  body { font-family: "Noto Sans Arabic", "Segoe UI", Tahoma, sans-serif; padding: 28px; background: #fff; color: #1c2b26; }
  .card { border: 2px solid #0B6B53; border-radius: 14px; padding: 22px; max-width: 440px; margin: 0 auto; }
  .top { border-bottom: 2px solid #C89B3C; padding-bottom: 12px; margin-bottom: 16px; }
  .title { font-size: 16px; font-weight: 700; color: #064E3B; margin: 0; }
  .sub { font-size: 11px; color: #9F7723; margin: 4px 0 0; }
  .row { display: flex; justify-content: space-between; margin: 10px 0; font-size: 13px; }
  .box { background: #FAF8F3; border: 1px solid #C8DBD1; border-radius: 10px; padding: 12px; margin: 14px 0; }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-weight: 700; font-size: 14px; direction: ltr; color: #064E3B; }
  .note { font-size: 11px; color: #64748B; margin-top: 14px; line-height: 1.5; }
</style>
</head>
<body>
  <div class="card">
    <div class="top">
      <h1 class="title">${INSTITUTION_INFO.nameAr}</h1>
      <p class="sub">بطاقة بيانات الحساب — ${roleMeta.labelAr}</p>
    </div>
    <div class="row"><span>الاسم:</span><strong>${issuedCredentials.fullName}</strong></div>
    <div class="row"><span>التفاصيل:</span><strong>${issuedCredentials.contextLabel}</strong></div>
    <div class="box">
      <div class="row"><span>اسم المستخدم:</span><span class="mono">${issuedCredentials.username}</span></div>
      ${
        issuedCredentials.email
          ? `<div class="row"><span>البريد الإلكتروني:</span><span class="mono">${issuedCredentials.email}</span></div>`
          : ''
      }
      ${
        issuedCredentials.temporaryPassword
          ? `<div class="row"><span>كلمة المرور المؤقتة (محلي):</span><span class="mono">${issuedCredentials.temporaryPassword}</span></div>`
          : ''
      }
    </div>
    <p class="note">تُسلَّم هذه البطاقة بشكل شخصي وآمن. لا نرسل كلمات المرور كنص مكشوف عبر البريد الإلكتروني. يُرجى تغيير كلمة المرور المؤقتة عند أول دخول.</p>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <Modal
      open={Boolean(issuedCredentials)}
      onClose={() => setIssuedCredentials(null)}
      title="بيانات الحساب ومسودة الدعوة"
      subtitle="دون إنشاء عناوين بريد وهمية ودون إرسال كلمات مرور مكشوفة عبر البريد"
      size="md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-sage-200 bg-ivory p-3.5">
          <SanabelLogo size={40} />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-emerald-deep">
              {issuedCredentials.fullName}
            </div>
            <div className="mt-0.5 text-xs text-sage-600">
              {issuedCredentials.contextLabel}
            </div>
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-emerald-muted bg-emerald-soft/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-sage-600">
                اسم المستخدم
              </div>
              <div
                className="font-mono text-base font-bold text-emerald-deep"
                dir="ltr"
              >
                {issuedCredentials.username}
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyText(issuedCredentials.username, 'user')}
            >
              {copiedField === 'user' ? (
                <Check className="h-3.5 w-3.5 text-emerald-brand" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              نسخ
            </Button>
          </div>

          {issuedCredentials.email && (
            <div className="border-t border-emerald-muted/80 pt-2 text-xs">
              <span className="text-sage-600">البريد الإلكتروني الحقيقي: </span>
              <strong className="font-mono text-emerald-deep" dir="ltr">
                {issuedCredentials.email}
              </strong>
            </div>
          )}

          {issuedCredentials.temporaryPassword && (
            <div className="border-t border-emerald-muted/80 pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium text-sage-600">
                    كلمة المرور المؤقتة (للاختبار المحلي / التسليم الشخصي فقط)
                  </div>
                  <div
                    className="font-mono text-base font-bold tracking-wider text-gold-dark"
                    dir="ltr"
                  >
                    {issuedCredentials.temporaryPassword}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    copyText(issuedCredentials.temporaryPassword!, 'pass')
                  }
                >
                  {copiedField === 'pass' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-brand" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  نسخ
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* مسودة دعوة البريد الإلكتروني الآمنة (خالية من كلمة المرور) */}
        {issuedCredentials.invitationBody && (
          <div className="rounded-xl border border-sage-200 bg-white p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-deep">
                <Mail className="h-4 w-4 text-emerald-brand" />
                مسودة دعوة البريد (خالية من كلمة المرور)
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  copyText(
                    `${issuedCredentials.invitationSubject ?? ''}\n\n${issuedCredentials.invitationBody ?? ''}`,
                    'invite'
                  )
                }
              >
                {copiedField === 'invite' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                نسخ النص
              </Button>
            </div>
            <pre className="max-h-36 overflow-y-auto rounded-lg bg-ivory p-2.5 font-sans text-[11px] leading-relaxed whitespace-pre-wrap text-slate-700">
              {issuedCredentials.invitationBody}
            </pre>
            {!emailDeliveryAvailable && (
              <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-gold-light bg-gold-soft/70 p-2.5 text-[11px] text-gold-dark">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>لم تُرسل الرسالة تلقائياً:</strong> تكامل Gmail غير
                  متصل في هذه الجلسة حالياً. يمكنك فتح مسودة البريد عبر تطبيقك
                  أو نسخ النص وإرساله بعد ربط Gmail أو Supabase Auth.
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {mailtoHref && (
            <a href={mailtoHref} className="flex-1">
              <Button className="w-full" variant="primary">
                <Mail className="h-4 w-4" />
                فتح المسودة في البريد
              </Button>
            </a>
          )}
          <Button
            className={mailtoHref ? '' : 'flex-1'}
            variant="gold"
            onClick={handlePrintCard}
          >
            <Printer className="h-4 w-4" />
            طباعة البطاقة
          </Button>
        </div>
      </div>
    </Modal>
  );
}
