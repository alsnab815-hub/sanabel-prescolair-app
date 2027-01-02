import { useEffect, useState } from 'react';
import { BookHeart, Moon, Sparkles, Square, Sun, Utensils, Volume2 } from 'lucide-react';

type DuaCategory = 'all' | 'morning_evening' | 'food' | 'restroom' | 'sleep' | 'quran';

interface ChildDuaItem {
  id: string;
  title: string;
  category: Exclude<DuaCategory, 'all'>;
  occasionLabel: string;
  text: string;
  meaning: string;
  isQuran?: boolean;
}

const CHILDREN_DUAS: ChildDuaItem[] = [
  // أ. الأدعية اليومية (8)
  {
    id: 'dua_wakeup',
    title: 'دعاء الاستيقاظ من النوم',
    category: 'morning_evening',
    occasionLabel: 'الصباح والاستيقاظ',
    text: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
    meaning: 'نشكر الله كل صباح لأنه أيقظنا بخير ومنحنا يوماً جديداً.',
  },
  {
    id: 'dua_morning',
    title: 'دعاء الصباح',
    category: 'morning_evening',
    occasionLabel: 'الصباح',
    text: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ',
    meaning: 'نبدأ صباحنا بذكر الله وشكره وتوكّلنا عليه.',
  },
  {
    id: 'dua_evening',
    title: 'دعاء المساء',
    category: 'morning_evening',
    occasionLabel: 'المساء',
    text: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ',
    meaning: 'نذكر الله في المساء ونحمده على نعمه طوال اليوم.',
  },
  {
    id: 'dua_before_eat',
    title: 'دعاء قبل الأكل',
    category: 'food',
    occasionLabel: 'الأكل',
    text: 'بِسْمِ اللَّهِ',
    meaning: 'نبدأ طعامنا باسم الله ليبارك لنا فيه.',
  },
  {
    id: 'dua_after_eat',
    title: 'دعاء بعد الأكل',
    category: 'food',
    occasionLabel: 'الأكل',
    text: 'الْحَمْدُ لِلَّهِ',
    meaning: 'نشكر الله بعد الأكل على نعمة الطعام والشراب.',
  },
  {
    id: 'dua_enter_restroom',
    title: 'دعاء دخول الخلاء',
    category: 'restroom',
    occasionLabel: 'الخلاء',
    text: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْخُبُثِ وَالْخَبَائِثِ',
    meaning: 'نطلب من الله أن يحفظنا من كل سوء وأذى.',
  },
  {
    id: 'dua_exit_restroom',
    title: 'دعاء الخروج من الخلاء',
    category: 'restroom',
    occasionLabel: 'الخلاء',
    text: 'غُفْرَانَكَ',
    meaning: 'نطلب من الله المغفرة ونحمده على العافية والنظافة.',
  },
  {
    id: 'dua_sleep',
    title: 'دعاء النوم',
    category: 'sleep',
    occasionLabel: 'النوم',
    text: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    meaning: 'ننام باسم الله مطمئنين في حفظه ورعايته.',
  },
  {
    id: 'dua_leave_home',
    title: 'دعاء الخروج من المنزل',
    category: 'morning_evening',
    occasionLabel: 'الخروج من المنزل',
    text: 'بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    meaning: 'نتوكل على الله عند خروجنا إلى المؤسسة ليحفظنا في طريقنا.',
  },
  {
    id: 'dua_riding',
    title: 'دعاء ركوب السيارة أو النقل',
    category: 'morning_evening',
    occasionLabel: 'الركوب والتنقل',
    text: 'سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَٰذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ',
    meaning: 'نشكر الله على نعمة وسائل النقل ونسأله السلامة في الطريق.',
  },
  // ب. أدعية قرآنية قصيرة (7)
  {
    id: 'dua_quran_knowledge',
    title: 'دعاء طلب العلم (قرآني)',
    category: 'quran',
    occasionLabel: 'دعاء قرآني',
    text: 'رَبِّ زِدْنِي عِلْمًا',
    meaning: 'ندعو الله أن يزيدنا علماً نافعاً وفهماً جميلاً كل يوم.',
    isQuran: true,
  },
  {
    id: 'dua_quran_parents',
    title: 'دعاء للوالدين (قرآني)',
    category: 'quran',
    occasionLabel: 'دعاء قرآني',
    text: 'رَبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا',
    meaning: 'ندعو الله أن يرحم والدينا ويحفظهما جزاء تربيتهما ومحبتهما لنا.',
    isQuran: true,
  },
  {
    id: 'dua_quran_patience',
    title: 'دعاء الصبر والثبات (قرآني)',
    category: 'quran',
    occasionLabel: 'دعاء قرآني',
    text: 'رَبَّنَا أَفْرِغْ عَلَيْنَا صَبْرًا وَتَوَفَّنَا مُسْلِمِينَ',
    meaning: 'نطلب من الله الصبر والهدوء والثبات في كل أعمالنا.',
    isQuran: true,
  },
  {
    id: 'dua_quran_guidance',
    title: 'دعاء الرحمة والهداية (قرآني)',
    category: 'quran',
    occasionLabel: 'دعاء قرآني',
    text: 'رَبَّنَا آتِنَا مِنْ لَدُنْكَ رَحْمَةً وَهَيِّئْ لَنَا مِنْ أَمْرِنَا رَشَدًا',
    meaning: 'ندعو الله أن يرزقنا الرحمة والتوفيق للصواب في كل أمورنا.',
    isQuran: true,
  },
  {
    id: 'dua_quran_moussa',
    title: 'دعاء موسى عليه السلام',
    category: 'quran',
    occasionLabel: 'دعاء قرآني',
    text: 'رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي وَاحْلُلْ عُقْدَةً مِنْ لِسَانِي يَفْقَهُوا قَوْلِي',
    meaning: 'ندعو الله أن يفتح قلوبنا للتعلم ويسهّل علينا الفهم والكلام.',
    isQuran: true,
  },
  {
    id: 'dua_quran_forgive',
    title: 'دعاء طلب العفو عند النسيان',
    category: 'quran',
    occasionLabel: 'دعاء قرآني',
    text: 'رَبَّنَا لَا تُؤَاخِذْنَا إِنْ نَسِينَا أَوْ أَخْطَأْنَا',
    meaning: 'ندعو الله أن يسامحنا إذا نسينا أو أخطأنا دون قصد.',
    isQuran: true,
  },
  {
    id: 'dua_quran_hasana',
    title: 'دعاء الخير في الدنيا والآخرة',
    category: 'quran',
    occasionLabel: 'دعاء قرآني',
    text: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
    meaning: 'نطلب من الله الخير والنجاح في حياتنا وأن يحفظنا برحمته.',
    isQuran: true,
  },
];

const CATEGORIES: Array<{
  id: DuaCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: `جميع الأدعية (${CHILDREN_DUAS.length})`, icon: BookHeart },
  { id: 'morning_evening', label: 'الصباح والمساء', icon: Sun },
  { id: 'food', label: 'الأكل', icon: Utensils },
  { id: 'sleep', label: 'النوم', icon: Moon },
  { id: 'restroom', label: 'دخول وخروج الخلاء', icon: Sparkles },
  { id: 'quran', label: 'أدعية قرآنية قصيرة', icon: BookHeart },
];

export function ChildrenDuasSection({ compact = false }: { compact?: boolean }) {
  const [selectedCat, setSelectedCat] = useState<DuaCategory>('all');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleSpeak = (dua: ChildDuaItem) => {
    if (!canSpeak) return;
    if (speakingId === dua.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(dua.text);
    utter.lang = 'ar-SA';
    utter.rate = 0.8;
    const voices = window.speechSynthesis.getVoices();
    const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
    if (arVoice) utter.voice = arVoice;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(dua.id);
    window.speechSynthesis.speak(utter);
  };

  const visibleDuas =
    selectedCat === 'all'
      ? CHILDREN_DUAS
      : CHILDREN_DUAS.filter((d) => d.category === selectedCat);

  return (
    <section
      dir="rtl"
      className={`rounded-2xl border border-sage-200 bg-white shadow-xs ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sage-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDF2F4] text-[#7A1C32]">
            <BookHeart className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-emerald-deep sm:text-lg">
              أدعية الأطفال اليومية والقرآنية
            </h2>
            <p className="text-xs text-slate-500">
              أذكار وأدعية قصيرة مختارة ومبسّطة لأطفال التعليم الأولي
            </p>
          </div>
        </div>
      </div>

      {/* أزرار التصفية حسب المناسبة */}
      <div className="mt-4 flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = selectedCat === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                active
                  ? 'border-[#7A1C32] bg-[#7A1C32] text-white shadow-xs'
                  : 'border-sage-200 bg-sage-50/60 text-slate-700 hover:bg-sage-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* بطاقات الأدعية */}
      <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {visibleDuas.map((dua) => (
          <article
            key={dua.id}
            className={`flex flex-col justify-between rounded-2xl border p-4 transition hover:shadow-sm ${
              dua.isQuran
                ? 'border-[#BAE6FD] bg-gradient-to-b from-[#F0F9FF]/80 to-white'
                : 'border-sage-200/90 bg-gradient-to-b from-[#FFFDF9] to-white'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#5C1224]">
                  {dua.title}
                </h3>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    dua.isQuran
                      ? 'bg-[#E0F2FE] text-[#0369A1]'
                      : 'bg-[#FDF2F4] text-[#7A1C32]'
                  }`}
                >
                  {dua.occasionLabel}
                </span>
              </div>

              <p
                className="mt-3 rounded-xl border border-sage-100 bg-white px-3.5 py-3 text-center text-base leading-loose font-bold text-slate-900 sm:text-lg"
              >
                «{dua.text}»
              </p>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-2">
              <p className="text-xs leading-relaxed text-slate-600">
                <strong className="text-emerald-deep">المعنى المبسّط:</strong>{' '}
                {dua.meaning}
              </p>
              {canSpeak && (
                <button
                  type="button"
                  onClick={() => handleToggleSpeak(dua)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                    speakingId === dua.id
                      ? 'border-[#7A1C32] bg-[#7A1C32] text-white'
                      : 'border-[#E4D4B7] bg-[#FAF6EE] text-[#5C1224] hover:bg-[#FBF4E4]'
                  }`}
                  title="الاستماع إلى نطق الدعاء بصوت هادئ لتسهيل الحفظ"
                >
                  {speakingId === dua.id ? (
                    <>
                      <Square className="h-3 w-3 fill-current" />
                      <span>إيقاف</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-[#8F641B]" />
                      <span>استماع</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
