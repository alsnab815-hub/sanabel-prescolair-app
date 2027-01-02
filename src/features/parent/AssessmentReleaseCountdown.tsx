import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Sparkles } from 'lucide-react';

// 24 يناير 2027 — منتصف الليل بتوقيت المغرب (UTC+1)
const RELEASE_TARGET_MS = new Date('2027-01-24T00:00:00+01:00').getTime();

interface CountdownParts {
  remainingMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function computeRemaining(nowMs: number): CountdownParts {
  const diff = Math.max(0, RELEASE_TARGET_MS - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { remainingMs: diff, days, hours, minutes, seconds };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function AssessmentReleaseCountdown({
  uiLang = 'ar',
  hasPublishedReport = false,
  childName,
}: {
  uiLang?: 'ar' | 'fr';
  hasPublishedReport?: boolean;
  childName?: string;
}) {
  const isFr = uiLang === 'fr';
  const [timeLeft, setTimeLeft] = useState<CountdownParts>(() =>
    computeRemaining(Date.now())
  );

  useEffect(() => {
    const update = () => setTimeLeft(computeRemaining(Date.now()));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  const isAvailableNow = timeLeft.remainingMs <= 0 || hasPublishedReport;

  const scrollToReport = () => {
    const el = document.getElementById('parent-summary');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (isAvailableNow) {
    return (
      <section className="no-print relative mb-5 overflow-hidden rounded-2xl border border-[#6EE7B7] bg-gradient-to-l from-[#ECFDF5] via-[#FAF7F0] to-[#FBF4E4] p-5 shadow-[0_6px_22px_-10px_rgba(4,120,87,0.22)]">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#047857] via-[#B8862D] to-[#7A1C32]"
        />
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#6EE7B7] bg-gradient-to-br from-[#065F46] to-[#047857] text-white shadow-xs">
              <CheckCircle2 className="h-5 w-5 text-[#A7F3D0]" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold text-[#047857]">
                {isFr
                  ? '1re période — Évaluation disponible'
                  : 'الدورة الأولى — متاحة الآن'}
              </div>
              <h2 className="mt-0.5 text-sm font-black text-[#14161D] sm:text-base">
                {isFr
                  ? 'La fiche d’évaluation de votre enfant est désormais disponible'
                  : 'أصبحت استمارة تقييم طفلكم متاحة'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {isFr
                  ? `Découvrez dès maintenant les acquis, les progrès et les points forts de ${childName || 'votre enfant'} ainsi que son certificat.`
                  : `يمكنكم الآن الاطلاع على استمارة تقييم مكتسبات ${childName ? `طفلكم ${childName}` : 'طفلكم'} واكتشاف تقدمه ونقاط قوته وشهادته التقديرية.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={scrollToReport}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-[#34D399]/40 bg-gradient-to-l from-[#044732] via-[#065F46] to-[#047857] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 active:scale-[0.99]"
          >
            <Sparkles className="h-4 w-4 text-[#A7F3D0]" />
            <span>
              {isFr ? 'Consulter la fiche maintenant' : 'الاطلاع على الاستمارة الآن'}
            </span>
          </button>
        </div>
      </section>
    );
  }

  const units = isFr
    ? [
        { label: 'Jours', value: String(timeLeft.days) },
        { label: 'Heures', value: pad2(timeLeft.hours) },
        { label: 'Minutes', value: pad2(timeLeft.minutes) },
        { label: 'Secondes', value: pad2(timeLeft.seconds) },
      ]
    : [
        { label: 'أيام', value: String(timeLeft.days) },
        { label: 'ساعات', value: pad2(timeLeft.hours) },
        { label: 'دقائق', value: pad2(timeLeft.minutes) },
        { label: 'ثوانٍ', value: pad2(timeLeft.seconds) },
      ];

  return (
    <section className="no-print relative mb-5 overflow-hidden rounded-2xl border border-[#E4D4B7] bg-gradient-to-l from-[#FDF2F4] via-[#FAF7F0] to-[#FBF4E4] p-5 shadow-[0_8px_24px_-12px_rgba(92,18,36,0.2)] sm:p-6">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#7A1C32] via-[#B8862D] to-[#5B21B6]"
      />

      <div className="flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E8C97E] bg-white/90 px-3.5 py-1 text-[11px] font-extrabold text-[#8F641B] shadow-2xs">
          <CalendarClock className="h-3.5 w-3.5 text-[#7A1C32]" />
          <span>
            {isFr ? '24 janvier 2027 • 1re période' : '24 يناير 2027 • الدورة الأولى'}
          </span>
        </div>

        <h2 className="mt-3 text-base font-black text-[#5C1224] sm:text-lg">
          {isFr
            ? 'Rendez-vous pour découvrir l’évaluation de votre enfant'
            : 'موعد الاطلاع على تقييم طفلكم'}
        </h2>

        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#14161D]/85 sm:text-[13px]">
          {isFr
            ? 'Nous avons le plaisir de vous informer que les fiches d’évaluation des acquis de la première période seront disponibles à partir du 24 janvier 2027. Vous pourrez y découvrir les progrès de votre enfant, ses acquis et ses points forts dans les différents domaines.'
            : 'يسعدنا إخباركم بأن استمارات تقييم مكتسبات أطفالكم الخاصة بالدورة الأولى ستتوفر ابتداءً من 24 يناير 2027، وستتمكنون من خلالها من اكتشاف مستوى تقدم أطفالكم ومكتسباتهم ونقاط قوتهم في مختلف المجالات.'}
        </p>

        {/* العدّاد التنازلي الحقيقي بالثواني */}
        <div
          dir="ltr"
          className="mt-4 grid w-full max-w-md grid-cols-4 gap-2 sm:gap-3"
          aria-live="off"
        >
          {units.map((u) => (
            <div
              key={u.label}
              className="flex flex-col items-center justify-center rounded-xl border border-[#E8C97E]/70 bg-gradient-to-b from-[#7A1C32] to-[#5C1224] px-2 py-3 text-white shadow-[0_6px_14px_-6px_rgba(92,18,36,0.45)]"
            >
              <span className="font-mono text-xl font-black tracking-tight text-[#FAF7F0] tabular-nums sm:text-2xl">
                {u.value}
              </span>
              <span className="mt-0.5 text-[10px] font-bold text-[#E8C97E] sm:text-[11px]">
                {u.label}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-4 max-w-xl rounded-xl border border-[#E4D4B7]/80 bg-white/80 px-4 py-2.5 text-xs font-bold leading-relaxed text-[#5C1224]">
          <Sparkles className="ml-1 inline h-3.5 w-3.5 text-[#B8862D]" />
          {isFr
            ? '« Chaque pas accompli par votre enfant est une réussite qui mérite d’être célébrée ; notre rendez-vous approche pour découvrir le fruit de ses efforts durant cette période. »'
            : '« كل خطوة يخطوها طفلكم هي إنجاز يستحق أن نحتفي به، وموعدنا قريب لاكتشاف ثمرة جهوده خلال هذه الدورة »'}
        </p>
      </div>
    </section>
  );
}
