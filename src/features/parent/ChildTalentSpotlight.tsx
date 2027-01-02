import { useMemo, useState } from 'react';
import { Award, Sparkles, Star, X } from 'lucide-react';
import type { ChildPedagogicalInsightsDto } from '../../domain/officialTypes';

interface DiscoveredTalent {
  key: string;
  emoji: string;
  titleAr: string;
  titleFr: string;
  domainAr: string;
  domainFr: string;
  percent: number;
  tipAr: string;
  tipFr: string;
}

const DOMAIN_TALENT_MAP: Record<
  number,
  Omit<DiscoveredTalent, 'key' | 'percent'>
> = {
  1: {
    emoji: '🌟',
    titleAr: 'موهبة الاستقلالية والمسؤولية',
    titleFr: 'Talent d’autonomie et de responsabilité',
    domainAr: 'السلوك المدرسي والاستقلالية',
    domainFr: 'Comportement scolaire et autonomie',
    tipAr: 'امنحوا طفلكم مهاماً منزلية صغيرة وممتعة (ترتيب ألعابه، اختيار ملابسه) لتنمية ثقته بنفسه.',
    tipFr: 'Confiez-lui de petites responsabilités valorisantes à la maison pour renforcer sa confiance.',
  },
  2: {
    emoji: '🔬',
    titleAr: 'موهبة الاستكشاف والفضول العلمي',
    titleFr: 'Talent d’exploration et de curiosité scientifique',
    domainAr: 'استكشاف الذات والمحيط',
    domainFr: 'Découverte de soi et de son environnement',
    tipAr: 'أشركوه في تجارب طبيعية بسيطة (زراعة بذرة، ملاحظة الطقس والحيوانات) والإجابة عن أسئلته بحب.',
    tipFr: 'Encouragez ses questions et proposez-lui de petites observations de la nature et du quotidien.',
  },
  3: {
    emoji: '🧮',
    titleAr: 'موهبة التفكير الرياضي والمنطقي',
    titleFr: 'Talent mathématique et logique',
    domainAr: 'أدوات التفكير الرياضي والمنطقي',
    domainFr: 'Raisonnement mathématique et logique',
    tipAr: 'العبوا معه ألعاب العدّ والتركيب (البازل، المكعبات، تصنيف الأشكال) لتنمية ذكائه المنطقي.',
    tipFr: 'Proposez-lui des puzzles, jeux de tri, de comptage et de construction pour nourrir sa logique.',
  },
  4: {
    emoji: '🎤',
    titleAr: 'موهبة الفصاحة والتعبير والتواصل',
    titleFr: 'Talent d’expression et d’éloquence',
    domainAr: 'التعبير اللغوي والتواصل',
    domainFr: 'Expression linguistique et communication',
    tipAr: 'خصصوا 10 دقائق يومياً للقصص المصورة واطلبوا منه إعادة حكي القصة بأسلوبه الجميل.',
    tipFr: 'Lisez ensemble des histoires illustrées et invitez-le à raconter sa journée avec ses propres mots.',
  },
  5: {
    emoji: '🎨',
    titleAr: 'موهبة الرسم والإبداع الفني',
    titleFr: 'Talent artistique, dessin et créativité',
    domainAr: 'الحس الحركي وتنمية الذوق الفني',
    domainFr: 'Développement sensorimoteur et goût artistique',
    tipAr: 'وفّروا له أوراقاً وألواناً وعجيناً للتشكيل واعرضوا رسوماته في البيت لتشجيع إبداعه.',
    tipFr: 'Mettez à sa disposition feuilles, crayons et pâte à modeler et valorisez ses créations.',
  },
  6: {
    emoji: '🤝',
    titleAr: 'موهبة القيادة وروح التعاون',
    titleFr: 'Talent de leadership et d’entraide',
    domainAr: 'القيم وقواعد العيش المشترك',
    domainFr: 'Valeurs et règles du vivre-ensemble',
    tipAr: 'شجّعوا اللعب الجماعي والمشاركة مع إخوته وأصدقائه وأثنوا على مبادراته اللطيفة.',
    tipFr: 'Encouragez les jeux collectifs et félicitez ses gestes d’entraide et de partage.',
  },
  7: {
    emoji: '🧩',
    titleAr: 'موهبة التنظيم والابتكار',
    titleFr: 'Talent d’organisation et d’innovation',
    domainAr: 'التخطيط والتنظيم والوظائف التنفيذية',
    domainFr: 'Planification, organisation et fonctions exécutives',
    tipAr: 'اقترحوا عليه ألعاب التتابع والتركيب الحر لابتكار أشكال وأفكار جديدة بخطوات منظمة.',
    tipFr: 'Proposez-lui des jeux de construction libre et de séquences pour stimuler son esprit organisé.',
  },
  8: {
    emoji: '🔎',
    titleAr: 'موهبة دقة الملاحظة والذكاء البصري',
    titleFr: 'Talent d’observation fine et d’acuité visuelle',
    domainAr: 'الملاحظة التربوية وملكات الطفل',
    domainFr: 'Observation pédagogique et facultés de l’enfant',
    tipAr: 'العبوا معه ألعاب البحث عن الفروقات والذاكرة البصرية لتنمية سرعة بديهته.',
    tipFr: 'Amusez-vous avec des jeux de différences et de mémoire visuelle pour affûter son regard.',
  },
};

export function ChildTalentSpotlight({
  childId,
  childName,
  insights,
  quranMemorizedCount = 0,
  quranEvaluatedCount = 0,
  uiLang = 'ar',
}: {
  childId: string;
  childName: string;
  insights?: ChildPedagogicalInsightsDto | null;
  quranMemorizedCount?: number;
  quranEvaluatedCount?: number;
  uiLang?: 'ar' | 'fr';
}) {
  const isFr = uiLang === 'fr';

  const talents = useMemo<DiscoveredTalent[]>(() => {
    const list: DiscoveredTalent[] = [];
    for (const ax of insights?.radarAxes ?? []) {
      if (ax.evaluatedCount > 0 && ax.percent !== null && ax.percent >= 75) {
        const meta = DOMAIN_TALENT_MAP[ax.domainIndex];
        if (meta) {
          list.push({
            key: `dom_${ax.domainIndex}`,
            percent: ax.percent,
            ...meta,
          });
        }
      }
    }
    if (quranEvaluatedCount > 0) {
      const qPct = Math.round((quranMemorizedCount / quranEvaluatedCount) * 100);
      if (qPct >= 75) {
        list.push({
          key: 'quran',
          emoji: '📖',
          titleAr: 'موهبة الحفظ والترتيل القرآني',
          titleFr: 'Talent de mémorisation du Saint Coran',
          domainAr: 'القرآن الكريم',
          domainFr: 'Saint Coran',
          percent: qPct,
          tipAr: 'واظبوا على الاستماع الهادئ للسور القصيرة وترديدها مع الطفل في جو محبب ومشجع.',
          tipFr: 'Poursuivez l’écoute douce et la répétition quotidienne des courtes sourates avec bienveillance.',
        });
      }
    }
    return list.sort((a, b) => b.percent - a.percent).slice(0, 2);
  }, [insights, quranMemorizedCount, quranEvaluatedCount]);

  const storageKey = `sanabel_talent_popup_${childId}`;
  const [popupOpen, setPopupOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(storageKey) !== '1';
    } catch {
      return false;
    }
  });

  if (talents.length === 0) return null;

  const primary = talents[0];
  const closePopup = () => {
    setPopupOpen(false);
    try {
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      // ignore
    }
  };

  return (
    <>
      {/* بطاقة دائمة أنيقة في فضاء ولي الأمر تعرض موهبة الطفل المكتشفة */}
      <section className="no-print relative mt-5 overflow-hidden rounded-2xl border border-[#E8C97E] bg-gradient-to-l from-[#FBF4E4] via-white to-[#FDF2F4] p-5 shadow-[0_6px_22px_-10px_rgba(184,134,45,0.28)]">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#B8862D] via-[#7A1C32] to-[#5B21B6]"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4D4B7]/80 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#B8862D] to-[#8F641B] text-white shadow-xs">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold text-[#8F641B]">
                {isFr
                  ? 'Découverte automatique basée sur les acquis réels'
                  : 'اكتشاف تلقائي مستند إلى المجالات التي يتقنها طفلكم فعلياً'}
              </div>
              <h2 className="text-sm font-black text-[#5C1224] sm:text-base">
                {isFr
                  ? `Talent découvert chez ${childName}`
                  : `موهبة طفلكم المكتشفة — ${childName}`}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPopupOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E8C97E] bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#8F641B] transition hover:bg-[#FAF6EE]"
          >
            <Award className="h-3.5 w-3.5" />
            <span>{isFr ? 'Voir la carte talent' : 'عرض بطاقة الموهبة'}</span>
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {talents.map((t) => (
            <div
              key={t.key}
              className="rounded-xl border border-[#E4D4B7] bg-white/90 p-3.5 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{t.emoji}</span>
                  <div>
                    <div className="text-sm font-black text-[#5C1224]">
                      {isFr ? t.titleFr : t.titleAr}
                    </div>
                    <div className="text-[11px] font-semibold text-[#5B21B6]">
                      {isFr ? t.domainFr : t.domainAr}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#6EE7B7] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-black text-[#047857] tabular-nums">
                  <Star className="h-3 w-3 fill-current" />
                  {t.percent}%
                </span>
              </div>
              <p className="mt-2.5 rounded-lg bg-[#FAF6EE] px-3 py-2 text-[11.5px] leading-relaxed text-[#14161D]/85">
                <strong className="text-[#8F641B]">
                  {isFr ? 'Conseil pour la cultiver : ' : 'كيف ننمّيها في البيت: '}
                </strong>
                {isFr ? t.tipFr : t.tipAr}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* نافذة منبثقة احتفالية لطيفة تظهر لولي الأمر عند اكتشاف موهبة طفله */}
      {popupOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl border-2 border-[#E8C97E] bg-white shadow-2xl">
            <div className="bg-gradient-to-l from-[#7A1C32] via-[#4C1D95] to-[#14161D] px-5 py-5 text-center text-white">
              <button
                type="button"
                onClick={closePopup}
                aria-label="إغلاق"
                className="absolute top-3 left-3 cursor-pointer rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="text-4xl">{primary.emoji}</div>
              <div className="mt-2 text-[11px] font-bold text-[#E8C97E]">
                {isFr ? '✦ Talent découvert ✦' : '✦ موهبة طفلكم المكتشفة ✦'}
              </div>
              <h3 className="mt-1 text-lg font-black text-[#FAF7F0]">
                {isFr ? primary.titleFr : primary.titleAr}
              </h3>
              <div className="mt-1 text-xs font-semibold text-[#F4ECDD]">
                {childName} • {primary.percent}% ({isFr ? primary.domainFr : primary.domainAr})
              </div>
            </div>

            <div className="space-y-3 p-5 text-center text-xs leading-relaxed text-[#14161D]">
              <p>
                {isFr
                  ? `D’après les résultats réels de ${childName}, votre enfant se distingue particulièrement dans le domaine « ${primary.domainFr} » avec un taux de maîtrise de ${primary.percent}%.`
                  : `بناءً على النتائج الفعلية لـ ${childName}، يبرز طفلكم بشكل لافت في مجال «${primary.domainAr}» بنسبة إتقان بلغت ${primary.percent}%.`}
              </p>
              <div className="rounded-xl border border-[#E4D4B7] bg-[#FAF6EE] p-3 text-right">
                <strong className="text-[#8F641B]">
                  {isFr ? '💡 Conseil à la maison : ' : '💡 نصيحة لتنمية هذه الموهبة في البيت: '}
                </strong>
                <span>{isFr ? primary.tipFr : primary.tipAr}</span>
              </div>
              <button
                type="button"
                onClick={closePopup}
                className="w-full cursor-pointer rounded-xl bg-gradient-to-l from-[#7A1C32] to-[#5C1224] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110"
              >
                {isFr ? 'Merveilleux ! Découvrir la fiche complète' : 'رائع! متابعة الاطلاع على التقييم'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
