import { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronUp, Clock, FileSpreadsheet, UserCheck } from 'lucide-react';
import type { AbsenceSessionPeriod, ChildAbsenceSummaryDto } from '../../domain/officialTypes';

function formatPeriodLabel(period: AbsenceSessionPeriod, lang: 'ar' | 'fr') {
  if (lang === 'fr') {
    if (period === 'morning') return 'Matin';
    if (period === 'afternoon') return 'Après-midi';
    return 'Journée entière';
  }
  if (period === 'morning') return 'الفترة الصباحية';
  if (period === 'afternoon') return 'الفترة المسائية';
  return 'يوم كامل';
}

function formatDays(days: number, lang: 'ar' | 'fr') {
  const num = Number.isInteger(days) ? String(days) : days.toFixed(1);
  return lang === 'fr' ? `${num} j` : `${num} يوم`;
}

export function ChildAbsenceSummaryCard({
  summary,
  lang = 'ar',
  compact = false,
}: {
  summary: ChildAbsenceSummaryDto | null | undefined;
  lang?: 'ar' | 'fr';
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const isFr = lang === 'fr';
  const totalDays = summary?.totalDays ?? 0;
  const totalSessions = summary?.totalSessions ?? 0;
  const weeksCount = summary?.weeksCount ?? 0;
  const weeklyBreakdown = summary?.weeklyBreakdown ?? [];
  const records = summary?.records ?? [];

  return (
    <div
      dir={isFr ? 'ltr' : 'rtl'}
      className="rounded-2xl border border-[#e7d8c5] bg-gradient-to-br from-[#fffdf9] via-[#faf5ee] to-[#f6efe5] p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7b1e3a]/10 text-[#7b1e3a]">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-sm font-black text-[#4b1024]">
              {isFr ? 'Suivi des absences de l’enfant' : 'سجل غياب الطفل (مرتبط تلقائياً)'}
            </h4>
            <p className="text-[11px] text-[#6d595f]">
              {isFr
                ? 'Mise à jour automatique à partir du registre des absences'
                : 'يُحدّث تلقائياً من السجل الموحّد للغيابات (Excel + تسجيلات المربيات)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xl border border-[#7b1e3a]/20 bg-white px-3 py-1.5 text-xs font-black text-[#7b1e3a]">
            {isFr ? `Total : ${formatDays(totalDays, 'fr')}` : `مجموع الغياب: ${formatDays(totalDays, 'ar')}`}
          </span>
          <span className="rounded-xl border border-[#b6893b]/30 bg-white px-3 py-1.5 text-xs font-bold text-[#7a581c]">
            {isFr ? `${weeksCount} semaine(s)` : `${weeksCount} أسابيع`}
          </span>
          <span className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600">
            {isFr ? `${totalSessions} séance(s)` : `${totalSessions} حصة`}
          </span>
        </div>
      </div>

      {totalSessions === 0 ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-bold text-emerald-800">
          <UserCheck className="h-4 w-4 shrink-0" />
          <span>
            {isFr
              ? 'Aucune absence enregistrée pour cet enfant — assiduité exemplaire.'
              : 'لم يُسجّل أي غياب لهذا الطفل — مواظبة ممتازة.'}
          </span>
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {/* الأسابيع التي سُجّل فيها غياب مع عدد الأيام في كل أسبوع */}
          <div className="flex flex-wrap gap-1.5">
            {weeklyBreakdown.slice(0, expanded ? weeklyBreakdown.length : compact ? 4 : 6).map((w) => (
              <div
                key={w.weekKey}
                className="flex items-center gap-1.5 rounded-lg border border-[#e3d2bc] bg-white px-2.5 py-1 text-[11px]"
              >
                <span className="font-black text-[#4b1024]">{w.weekKey}</span>
                <span className="rounded bg-[#7b1e3a]/10 px-1.5 py-0.5 font-bold text-[#7b1e3a]">
                  {formatDays(w.days, lang)}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7b1e3a] hover:underline"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>
              {expanded
                ? isFr
                  ? 'Masquer le détail des dates'
                  : 'إخفاء تواريخ الغياب المفصلة'
                : isFr
                  ? `Afficher toutes les dates et semaines (${records.length})`
                  : `عرض جميع تواريخ الغياب والأسابيع بالتفصيل (${records.length})`}
            </span>
          </button>

          {expanded && (
            <div className="mt-2 space-y-2 rounded-xl border border-[#e8dccb] bg-white p-3">
              {weeklyBreakdown.map((w) => (
                <div
                  key={w.weekKey}
                  className="border-b border-slate-100 pb-2 last:border-b-0 last:pb-0"
                >
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-black text-[#4b1024]">
                      {isFr ? `Semaine ${w.weekKey}` : `الأسبوع ${w.weekKey}`}
                    </span>
                    <span className="font-bold text-[#7b1e3a]">
                      {formatDays(w.days, lang)} ({w.sessions} {isFr ? 'séance(s)' : 'حصة'})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {w.dates.map((d) => (
                      <span
                        key={`${w.weekKey}-${d.date}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                      >
                        <Clock className="h-3 w-3 text-[#7b1e3a]" />
                        <span className="font-bold">{d.date}</span>
                        <span className="text-[10px] text-slate-500">
                          ({d.periods.map((p) => formatPeriodLabel(p, lang)).join(' + ')})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}

              {records.some((r) => r.reason) && (
                <div className="pt-2 text-[11px] text-slate-600">
                  <div className="mb-1 font-bold text-[#4b1024]">
                    {isFr ? 'Motifs / Remarques :' : 'أسباب وملاحظات الغياب:'}
                  </div>
                  <ul className="space-y-1">
                    {records
                      .filter((r) => r.reason)
                      .map((r) => (
                        <li key={r.id} className="flex items-center gap-2">
                          <FileSpreadsheet className="h-3 w-3 text-[#b6893b]" />
                          <span className="font-bold">{r.absenceDate}:</span>
                          <span>{r.reason}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
