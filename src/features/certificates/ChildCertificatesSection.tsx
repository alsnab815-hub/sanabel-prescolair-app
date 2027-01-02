import { useState } from 'react';
import { Award, Calendar, Download, Eye, Printer, Sparkles, X } from 'lucide-react';
import type {
  ChildCertificateDto,
  ChildPeriodCertificateArchiveDto,
  InstitutionSettingsDto,
} from '../../domain/officialTypes';
import {
  downloadChildCertificatePdfDirect,
  printChildCertificate,
} from '../reports/officialPdfBuilder';
import { Button } from '../../components/ui/Primitives';
import { OfficialInstitutionStamp } from '../../components/ui/OfficialInstitutionStamp';

interface ChildCertificatesSectionProps {
  institution: InstitutionSettingsDto;
  childName: string;
  levelNameFr: string;
  classCode: string;
  schoolYearLabel: string;
  periodLabelAr: string;
  periodLabelFr: string;
  certificates: ChildCertificateDto[];
  certificateHistory?: ChildPeriodCertificateArchiveDto[];
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'warning') => void;
}

export function ChildCertificatesSection({
  institution,
  childName,
  levelNameFr,
  classCode,
  schoolYearLabel,
  periodLabelAr,
  periodLabelFr,
  certificates,
  certificateHistory,
  onNotify,
}: ChildCertificatesSectionProps) {
  const [previewCert, setPreviewCert] = useState<ChildCertificateDto | null>(null);
  const [lang, setLang] = useState<'ar' | 'fr'>('ar');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const hasCurrentCerts = certificates && certificates.length > 0;
  const previousPeriodsArchive = (certificateHistory || []).filter(
    (entry) =>
      entry.certificates.length > 0 &&
      entry.periodNameAr !== periodLabelAr
  );

  if (!hasCurrentCerts && previousPeriodsArchive.length === 0) {
    return null;
  }

  const formatIssueDate = (iso?: string | null) => {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-MA' : 'fr-FR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const handleDownload = async (cert: ChildCertificateDto, chosenLang: 'ar' | 'fr') => {
    try {
      setDownloadingId(`${cert.id}_${chosenLang}`);
      const ok = await downloadChildCertificatePdfDirect({
        inst: institution,
        childName,
        levelNameFr,
        classCode,
        schoolYearLabel,
        periodLabelAr,
        periodLabelFr,
        certificate: cert,
        lang: chosenLang,
      });
      if (ok) {
        onNotify?.(`تم تنزيل «${cert.titleAr}» بصيغة PDF بنجاح.`, 'success');
      }
    } catch {
      onNotify?.('تعذّر تنزيل الشهادة بصيغة PDF. يمكنك استخدام خيار الطباعة.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePrint = (cert: ChildCertificateDto, chosenLang: 'ar' | 'fr') => {
    const opened = printChildCertificate({
      inst: institution,
      childName,
      levelNameFr,
      classCode,
      schoolYearLabel,
      periodLabelAr,
      periodLabelFr,
      certificate: cert,
      lang: chosenLang,
    });
    if (!opened) {
      onNotify?.('يرجى السماح بالنوافذ المنبثقة لطباعة الشهادة.', 'warning');
    }
  };

  return (
    <section className="mt-5 rounded-2xl border border-[#F5B8C6] bg-gradient-to-l from-[#FDF2F4] via-white to-[#F0F9FF] p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sage-200/80 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7A1C32] text-white shadow-xs">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-emerald-deep sm:text-base">
              الشهادات التقديرية المستحقة ({certificates.length})
            </h2>
            <p className="text-[11px] text-slate-600">
              ممنوحة تلقائياً بناءً على نتائج التقييم الفعلية ونقاط تميّز الطفل في المجالات المقوَّمة.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-sage-200 bg-white p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setLang('ar')}
            className={`cursor-pointer rounded-lg px-3 py-1 transition ${
              lang === 'ar'
                ? 'bg-[#7A1C32] text-white'
                : 'text-slate-600 hover:text-emerald-deep'
            }`}
          >
            العربية
          </button>
          <button
            type="button"
            onClick={() => setLang('fr')}
            className={`cursor-pointer rounded-lg px-3 py-1 transition ${
              lang === 'fr'
                ? 'bg-[#0284C7] text-white'
                : 'text-slate-600 hover:text-emerald-deep'
            }`}
          >
            Français
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {certificates.map((cert) => {
          const isBusy = downloadingId === `${cert.id}_${lang}`;
          const issueText = formatIssueDate(cert.issuedAt);
          return (
            <article
              key={cert.id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-2xs transition hover:border-[#7A1C32]/40 ${
                cert.isPrimary
                  ? 'border-[#F5B8C6] ring-1 ring-[#F5B8C6]/60 sm:col-span-2'
                  : 'border-sage-200'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                      style={{ backgroundColor: cert.accentColor }}
                    >
                      {cert.isPrimary ? (
                        <Award className="h-5 w-5" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-extrabold text-emerald-deep">
                          {lang === 'ar' ? cert.titleAr : cert.titleFr}
                        </h3>
                        {cert.isPrimary && (
                          <span className="rounded-full bg-[#FDF2F4] px-2 py-0.5 text-[10px] font-bold text-[#7A1C32]">
                            الشهادة الرئيسية للدورة
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[11px] font-semibold text-sage-600"
                        dir={lang === 'ar' ? 'ltr' : 'rtl'}
                      >
                        {lang === 'ar' ? cert.titleFr : cert.titleAr}
                      </div>
                    </div>
                  </div>
                  {issueText && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sage-200 bg-sage-50 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                      <Calendar className="h-3 w-3" />
                      {issueText}
                    </span>
                  )}
                </div>

                <p
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="mt-2.5 text-xs leading-relaxed font-medium text-slate-800"
                >
                  {lang === 'ar' ? cert.messageAr : cert.messageFr}
                </p>
                <div
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="mt-2 rounded-lg bg-sage-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600"
                >
                  {lang === 'ar' ? cert.reasonAr : cert.reasonFr}
                </div>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-sage-100 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewCert(cert)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>معاينة</span>
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void handleDownload(cert, lang)}
                  disabled={isBusy}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isBusy ? 'جارٍ الإعداد...' : 'تنزيل PDF'}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handlePrint(cert, lang)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>طباعة</span>
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      {/* أرشيف شهادات الدورات السابقة (للاحتفاظ بجميع شهادات الطفل عبر الدورات) */}
      {previousPeriodsArchive.length > 0 && (
        <div className="mt-4 rounded-xl border border-sage-200 bg-white/90 p-3.5">
          <div className="text-xs font-extrabold text-emerald-deep">
            شهادات الدورات السابقة المحفوظة ({previousPeriodsArchive.length})
          </div>
          <div className="mt-2.5 space-y-2">
            {previousPeriodsArchive.map((entry) => {
              const primary = entry.certificates[0];
              if (!primary) return null;
              return (
                <div
                  key={entry.periodId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-100 bg-sage-50/50 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-emerald-deep">
                      {lang === 'ar' ? primary.titleAr : primary.titleFr}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {entry.periodNameAr} ({entry.schoolYearLabel})
                      {entry.issuedAt ? ` • ${formatIssueDate(entry.issuedAt)}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewCert(primary)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>معاينة</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => void handleDownload(primary, lang)}
                      disabled={downloadingId !== null}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* نافذة معاينة الشهادة التقديرية */}
      {previewCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-3 flex items-center justify-between border-b border-sage-100 pb-3">
              <div className="text-sm font-extrabold text-emerald-deep">
                معاينة الشهادة التقديرية — {childName}
              </div>
              <button
                type="button"
                onClick={() => setPreviewCert(null)}
                aria-label="إغلاق المعاينة"
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-sage-50 hover:text-emerald-deep"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="rounded-2xl border-4 border-double border-[#7A1C32] bg-gradient-to-br from-[#FFFDF9] via-[#FDF2F4] to-[#F0F9FF] p-5 text-center"
            >
              <div className="rounded-xl border border-[#0284C7] bg-white/95 p-5">
                <div className="text-xs font-extrabold text-[#5C1224]">
                  {institution.nameAr}
                </div>
                <div dir="ltr" className="text-[11px] font-semibold text-[#0369A1]">
                  {institution.nameFr}
                </div>

                <div className="mt-4 text-xs font-bold text-[#0369A1]">
                  {lang === 'ar' ? 'شهادة تقديرية' : "CERTIFICAT D'ENCOURAGEMENT"}
                </div>
                <div
                  className="mx-auto mt-2 inline-block rounded-full px-5 py-1.5 text-base font-extrabold text-white shadow-xs"
                  style={{ backgroundColor: previewCert.accentColor }}
                >
                  {lang === 'ar' ? previewCert.titleAr : previewCert.titleFr}
                </div>

                <div className="mt-4 text-2xl font-black text-[#5C1224]">{childName}</div>
                <div className="mt-1 text-xs font-semibold text-[#0369A1]">
                  {levelNameFr} — {classCode} • {lang === 'ar' ? periodLabelAr : periodLabelFr} ({schoolYearLabel})
                </div>

                <p className="mx-auto mt-4 max-w-lg rounded-xl border border-sage-200 bg-sage-50/70 p-3.5 text-xs leading-relaxed font-semibold text-slate-800">
                  {lang === 'ar' ? previewCert.messageAr : previewCert.messageFr}
                </p>
                <div
                  className="mt-2 text-[11px] font-bold"
                  style={{ color: previewCert.accentColor }}
                >
                  ★ {lang === 'ar' ? previewCert.reasonAr : previewCert.reasonFr} ★
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-dashed border-sage-200 pt-3">
                  <div className="text-[11px] font-semibold text-slate-500">
                    {previewCert.issuedAt
                      ? `${lang === 'ar' ? 'تاريخ الإصدار:' : 'Délivré le :'} ${formatIssueDate(previewCert.issuedAt)}`
                      : ''}
                  </div>
                  <div className="flex items-center gap-2">
                    <OfficialInstitutionStamp institution={institution} size={82} />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={lang === 'ar' ? 'primary' : 'outline'}
                  onClick={() => setLang('ar')}
                >
                  العربية
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={lang === 'fr' ? 'primary' : 'outline'}
                  onClick={() => setLang('fr')}
                >
                  Français
                </Button>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => void handleDownload(previewCert, lang)}
                  disabled={downloadingId !== null}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>تنزيل PDF</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handlePrint(previewCert, lang)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>طباعة</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
