import { useMemo, useState } from 'react';
import { Cake, ChevronDown, ChevronUp, MessageCircle, PartyPopper } from 'lucide-react';

export interface BirthdayChildItem {
  id: string;
  fullName: string;
  classCode: string;
  levelCode?: string;
  birthDate?: string | null;
}

interface ComputedBirthday extends BirthdayChildItem {
  daysUntil: number;
  turningAge: number;
  dayMonthLabel: string;
}

function computeUpcomingBirthdays(childrenList: BirthdayChildItem[], maxDays = 30): ComputedBirthday[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out: ComputedBirthday[] = [];

  for (const ch of childrenList) {
    if (!ch.birthDate || !/^\d{4}-\d{2}-\d{2}/.test(ch.birthDate)) continue;
    const [y, m, d] = ch.birthDate.slice(0, 10).split('-').map(Number);
    let next = new Date(today.getFullYear(), m - 1, d);
    if (next < today) {
      next = new Date(today.getFullYear() + 1, m - 1, d);
    }
    const daysUntil = Math.round((next.getTime() - today.getTime()) / 86_400_000);
    if (daysUntil <= maxDays) {
      const turningAge = next.getFullYear() - y;
      const dayMonthLabel = next.toLocaleDateString('ar-MA', { day: 'numeric', month: 'long' });
      out.push({ ...ch, daysUntil, turningAge, dayMonthLabel });
    }
  }

  return out.sort((a, b) => a.daysUntil - b.daysUntil || a.fullName.localeCompare(b.fullName));
}

export function UpcomingBirthdaysCard({
  childrenList,
  institutionName = 'مؤسسة السنابل للتربية والتعليم الأولي',
  title = 'أعياد ميلاد الأطفال القريبة (خلال 30 يوماً)',
}: {
  childrenList: BirthdayChildItem[];
  institutionName?: string;
  title?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const upcoming = useMemo(() => computeUpcomingBirthdays(childrenList, 30), [childrenList]);

  if (upcoming.length === 0) return null;

  const todayCount = upcoming.filter((u) => u.daysUntil === 0).length;
  const weekCount = upcoming.filter((u) => u.daysUntil <= 7).length;
  const visible = expanded ? upcoming : upcoming.slice(0, 4);

  const openWhatsAppGreeting = (item: ComputedBirthday) => {
    const msg = `السلام عليكم ورحمة الله 🌷\nتتقدم أسرة ${institutionName} بأحرّ التهاني للبطل(ة) ${item.fullName} (قسم ${item.classCode}) بمناسبة عيد ميلاده الـ ${item.turningAge} 🎂🎉\nنتمنى له دوام الصحة والتألق والسعادة! 🌟`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <section
      dir="rtl"
      className="overflow-hidden rounded-2xl border border-[#F5B8C6] bg-gradient-to-l from-[#FDF2F4] via-white to-[#FAF6EE] p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7A1C32] text-[#E8C97E] shadow-xs">
            <Cake className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-xs font-black text-[#5C1224] sm:text-sm">{title}</h3>
            <p className="text-[11px] text-slate-600">
              {todayCount > 0
                ? `🎉 اليوم عيد ميلاد ${todayCount} طفل(أطفال)! • `
                : ''}
              {weekCount} خلال هذا الأسبوع • {upcoming.length} خلال 30 يوماً
            </p>
          </div>
        </div>
        {upcoming.length > 4 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E4D4B7] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A1C32] hover:bg-[#FAF6EE]"
          >
            <span>{expanded ? 'إظهار أقل' : `عرض الكل (${upcoming.length})`}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visible.map((item) => (
          <div
            key={item.id}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
              item.daysUntil === 0
                ? 'border-[#B8862D] bg-[#FBF4E4]'
                : 'border-[#E4D4B7] bg-white'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-extrabold text-[#5C1224]">
                {item.daysUntil === 0 && <PartyPopper className="h-3.5 w-3.5 text-[#B8862D]" />}
                <span className="truncate">{item.fullName}</span>
                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                  {item.classCode}
                </span>
              </div>
              <div className="mt-0.5 text-[10.5px] text-slate-600">
                {item.daysUntil === 0
                  ? `🎂 اليوم! يُتمّ ${item.turningAge} سنوات`
                  : `بعد ${item.daysUntil} يوماً (${item.dayMonthLabel}) — ${item.turningAge} سنوات`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => openWhatsAppGreeting(item)}
              title="إرسال تهنئة عيد ميلاد عبر واتساب"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#15803D] px-2.5 py-1.5 text-[10.5px] font-bold text-white transition hover:bg-[#166534]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>تهنئة</span>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
