import { useMemo, useState } from 'react';
import {
  Cake,
  Check,
  Copy,
  GraduationCap,
  IdCard,
  MapPin,
  PartyPopper,
  ShieldPlus,
} from 'lucide-react';

interface ChildMilestonesCardProps {
  childName: string;
  massarCode?: string;
  birthDate?: string | null;
  birthPlace?: string;
  gender?: string;
  uiLang?: 'ar' | 'fr';
}

function parseIsoDate(iso?: string | null): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function computeAgeInfo(dob: Date) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let years = today.getFullYear() - dob.getFullYear();
  let months = today.getMonth() - dob.getMonth();
  let days = today.getDate() - dob.getDate();

  if (days < 0) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  // Next birthday calculation
  let nextBday = new Date(today.getFullYear(), dob.getMonth(), dob.getDate());
  if (nextBday < today) {
    nextBday = new Date(today.getFullYear() + 1, dob.getMonth(), dob.getDate());
  }
  const daysUntilBirthday = Math.round((nextBday.getTime() - today.getTime()) / 86_400_000);
  const turningAge = nextBday.getFullYear() - dob.getFullYear();
  const isBirthdayToday = daysUntilBirthday === 0;
  const isBirthdaySoon = daysUntilBirthday > 0 && daysUntilBirthday <= 14;

  // Moroccan Primary School entry year (children turning 6 around Sept school year)
  const primaryEntryYear = dob.getMonth() <= 2 ? dob.getFullYear() + 6 : dob.getFullYear() + 6;
  const primarySchoolLabel = `${primaryEntryYear}/${primaryEntryYear + 1}`;

  return {
    years,
    months,
    totalMonths: years * 12 + months,
    daysUntilBirthday,
    turningAge,
    isBirthdayToday,
    isBirthdaySoon,
    primarySchoolLabel,
  };
}

export function ChildMilestonesCard({
  childName,
  massarCode,
  birthDate,
  birthPlace,
  uiLang = 'ar',
}: ChildMilestonesCardProps) {
  const [copiedMassar, setCopiedMassar] = useState(false);
  const isFr = uiLang === 'fr';
  const dob = useMemo(() => parseIsoDate(birthDate), [birthDate]);
  const ageInfo = useMemo(() => (dob ? computeAgeInfo(dob) : null), [dob]);

  if (!massarCode && !dob) return null;

  const formattedDob = dob
    ? dob.toLocaleDateString(isFr ? 'fr-MA' : 'ar-MA', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  const handleCopyMassar = async () => {
    if (!massarCode) return;
    try {
      await navigator.clipboard.writeText(massarCode);
      setCopiedMassar(true);
      window.setTimeout(() => setCopiedMassar(false), 1800);
    } catch {
      // ignore
    }
  };

  // دليل التلقيح الوطني المغربي (إرشادي عام حسب العمر — وزارة الصحة والحماية الاجتماعية)
  const vaccineGuidance = useMemo(() => {
    if (!ageInfo) return null;
    if (ageInfo.totalMonths < 24) {
      return {
        stageAr: 'مرحلة التذكير الأول (18 شهراً)',
        stageFr: '1er rappel national (18 mois)',
        detailAr: 'جرعة التذكير الأولى (DTC + الشلل + الحصبة/الحميراء RR) — يُرجى مراجعة الدفتر الصحي.',
        detailFr: '1er rappel (DTC + Polio + RR) selon le Programme National d’Immunisation.',
        tone: 'bg-sky-50 border-sky-200 text-sky-900',
      };
    }
    if (ageInfo.years < 5) {
      return {
        stageAr: 'الموعد القادم: تذكير سن 5 سنوات (قبل الابتدائي)',
        stageFr: 'Prochain rappel : 5 ans (pré-scolaire)',
        detailAr: `الطفل حالياً بعمر ${ageInfo.years} سنوات و${ageInfo.months} أشهر. الجرعة التذكيرية الوطنية القادمة تكون عند بلوغ 5 سنوات (DTC + الشلل) استعداداً للمدرسة الابتدائية.`,
        detailFr: `Âge actuel : ${ageInfo.years} ans et ${ageInfo.months} mois. Prochain rappel national à 5 ans (DTC + Polio) avant le primaire.`,
        tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      };
    }
    return {
      stageAr: 'مرحلة تذكير 5 سنوات (التذكير المدرسي الوطني)',
      stageFr: 'Rappel des 5 ans (entrée au primaire)',
      detailAr: 'يُستحب التأكد من استكمال جرعة التذكير لسن 5 سنوات (DTC + الشلل) في الدفتر الصحي الوطني للطفل قبل التسجيل بالتعليم الابتدائي.',
      detailFr: 'Pensez à vérifier le rappel vaccinal des 5 ans (DTC + Polio) dans le carnet de santé avant le primaire.',
      tone: 'bg-amber-50 border-amber-200 text-amber-900',
    };
  }, [ageInfo]);

  return (
    <section
      dir={isFr ? 'ltr' : 'rtl'}
      className="overflow-hidden rounded-3xl border border-[#E4D4B7] bg-white shadow-xs"
    >
      {/* تهنئة خاصة يوم أو أسبوع عيد الميلاد */}
      {ageInfo?.isBirthdayToday && (
        <div className="flex items-center justify-center gap-2.5 bg-gradient-to-l from-[#7A1C32] via-[#B8862D] to-[#5B21B6] px-4 py-3 text-center text-white">
          <PartyPopper className="h-5 w-5 text-[#FDE68A]" />
          <span className="text-sm font-black">
            {isFr
              ? `Joyeux anniversaire ${childName} ! 🎉 (${ageInfo.years} ans aujourd'hui)`
              : `عيد ميلاد سعيد للبطل(ة) ${childName}! 🎂🎉 كل عام وأنت بألف خير (${ageInfo.years} سنوات اليوم)`}
          </span>
          <PartyPopper className="h-5 w-5 text-[#FDE68A]" />
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. بطاقة رمز مسار الرسمي وتاريخ الازدياد */}
        {massarCode && (
          <div className="flex flex-col justify-between rounded-2xl border border-[#E4D4B7] bg-[#FFFDF9] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#5C1224]">
                <IdCard className="h-4 w-4 text-[#7A1C32]" />
                <span>{isFr ? 'Code Massar officiel' : 'رمز مسار الرسمي (Massar)'}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyMassar()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E4D4B7] bg-white px-2 py-1 text-[10.5px] font-bold text-[#7A1C32] transition hover:bg-[#FDF2F4]"
              >
                {copiedMassar ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    <span className="text-emerald-700">{isFr ? 'Copié' : 'تم النسخ'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>{isFr ? 'Copier' : 'نسخ'}</span>
                  </>
                )}
              </button>
            </div>
            <div className="mt-2 font-mono text-base font-black tracking-wider text-[#14161D]" dir="ltr">
              {massarCode}
            </div>
            {(formattedDob || birthPlace) && (
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600">
                {formattedDob && <span>{formattedDob}</span>}
                {birthPlace && (
                  <span className="inline-flex items-center gap-0.5 text-slate-500">
                    <MapPin className="h-3 w-3 text-[#B8862D]" />
                    {birthPlace}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. عدّاد عيد الميلاد القادم والعمر الدقيق */}
        {ageInfo && (
          <div className="flex flex-col justify-between rounded-2xl border border-[#F5B8C6] bg-gradient-to-br from-[#FDF2F4] to-[#FAF6EE] p-3.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#7A1C32]">
              <Cake className="h-4 w-4 text-[#B8862D]" />
              <span>{isFr ? 'Âge & Prochain anniversaire' : 'العمر الدقيق وعيد الميلاد القادم'}</span>
            </div>
            <div className="mt-2 text-sm font-black text-[#5C1224]">
              {isFr
                ? `${ageInfo.years} ans et ${ageInfo.months} mois`
                : `${ageInfo.years} سنوات و ${ageInfo.months} أشهر`}
            </div>
            <div className="mt-1.5 text-[11px] font-bold text-[#8F641B]">
              {ageInfo.isBirthdayToday
                ? isFr
                  ? '🎂 C’est aujourd’hui son anniversaire !'
                  : '🎂 اليوم هو يوم عيد ميلاده السعيد!'
                : isFr
                  ? `Dans ${ageInfo.daysUntilBirthday} jour(s) il/elle fêtera ses ${ageInfo.turningAge} ans 🎈`
                  : `باقي ${ageInfo.daysUntilBirthday} يوماً لإتمام عامه الـ ${ageInfo.turningAge} 🎈`}
            </div>
          </div>
        )}

        {/* 3. دليل التلقيح الوطني الإرشادي + أفق الدخول للابتدائي */}
        {ageInfo && vaccineGuidance && (
          <div className={`flex flex-col justify-between rounded-2xl border p-3.5 sm:col-span-2 lg:col-span-1 ${vaccineGuidance.tone}`}>
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <ShieldPlus className="h-4 w-4 shrink-0" />
              <span>{isFr ? vaccineGuidance.stageFr : vaccineGuidance.stageAr}</span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed opacity-90">
              {isFr ? vaccineGuidance.detailFr : vaccineGuidance.detailAr}
            </p>
            <div className="mt-2 flex items-center gap-1.5 border-t border-current/15 pt-1.5 text-[10.5px] font-extrabold">
              <GraduationCap className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isFr
                  ? `Entrée estimée au primaire : ${ageInfo.primarySchoolLabel}`
                  : `الأفق التربوي للدخول للابتدائي: موسم ${ageInfo.primarySchoolLabel}`}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
