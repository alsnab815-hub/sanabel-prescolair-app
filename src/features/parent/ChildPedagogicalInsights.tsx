import { Compass, GraduationCap, HeartHandshake, Sparkles } from 'lucide-react';
import type { ChildPedagogicalInsightsDto } from '../../domain/officialTypes';
import { renderEightDomainRadarSvgHtml } from '../reports/pedagogicalRadarSvg';

interface ChildPedagogicalInsightsProps {
  insights: ChildPedagogicalInsightsDto | null | undefined;
  childName: string;
  uiLang?: 'ar' | 'fr';
}

export function ChildPedagogicalInsights({
  insights,
  childName,
  uiLang = 'ar',
}: ChildPedagogicalInsightsProps) {
  if (!insights) return null;
  const isFr = uiLang === 'fr';

  const hasEvaluatedRadar = insights.radarAxes.some((a) => a.percent !== null);
  if (!hasEvaluatedRadar && insights.supportPlan.length === 0 && !insights.gsReadiness) {
    return null;
  }

  const radarSvg = hasEvaluatedRadar
    ? renderEightDomainRadarSvgHtml(insights.radarAxes, 290)
    : '';

  return (
    <div className="mt-5 space-y-4">
      {/* 1. مؤشر التوازن التربوي للطفل (رادار المجالات الثمانية) */}
      {hasEvaluatedRadar && (
        <section className="rounded-2xl border border-sage-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sage-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#7A1C32]">
                <Compass className="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-emerald-deep">
                  {isFr
                    ? 'Profil pédagogique — Radar des 8 domaines'
                    : 'مؤشر التوازن التربوي — رادار المجالات الثمانية'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {isFr
                    ? `Vue globale des points forts de ${childName} et des domaines à consolider`
                    : `نظرة بصرية شاملة على نقاط قوة ${childName} والمجالات التي تحتاج مواكبة`}
                </p>
              </div>
            </div>
            <span dir="ltr" className="text-[11px] font-bold text-[#0369A1]">
              Profil des 8 domaines
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 items-center gap-4 md:grid-cols-2">
            <div
              className="flex justify-center rounded-2xl border border-sage-100 bg-sage-50/40 p-2"
              dangerouslySetInnerHTML={{ __html: radarSvg }}
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-1">
              {insights.radarAxes.map((ax) => {
                const pct = ax.percent;
                const barCls =
                  pct === null
                    ? 'bg-slate-200'
                    : pct >= 75
                      ? 'bg-[#15803d]'
                      : pct >= 45
                        ? 'bg-[#0284C7]'
                        : 'bg-[#ea580c]';
                return (
                  <div
                    key={ax.domainIndex}
                    className="rounded-xl border border-sage-100 bg-ivory/40 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-emerald-deep">
                        {ax.domainIndex}. {isFr ? ax.shortLabelFr : ax.shortLabelAr}
                      </span>
                      <span className="font-extrabold tabular-nums text-slate-700">
                        {pct !== null ? `${pct}%` : isFr ? 'Non évalué' : 'لم يُقوَّم بعد'}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-sage-100">
                      <div
                        className={`h-full rounded-full ${barCls}`}
                        style={{ width: `${pct ?? 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 2. مؤشر جاهزية الانتقال إلى التعليم الابتدائي (خاص بمستوى Grande Section - GS فقط) */}
      {insights.gsReadiness && (
        <section className="rounded-2xl border border-[#BAE6FD] bg-gradient-to-l from-[#F0F9FF] via-white to-[#FDF2F4] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sage-200/80 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0284C7] text-white shadow-xs">
                <GraduationCap className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-emerald-deep sm:text-base">
                  مؤشر جاهزية الانتقال إلى التعليم الابتدائي (Grande Section)
                </h2>
                <p className="text-[11px] font-semibold text-[#0369A1]" dir="ltr">
                  Bilan de maturité et de préparation au primaire — GS
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-[#7A1C32] px-3.5 py-1.5 text-center text-white shadow-xs">
              <div className="text-lg leading-none font-black tabular-nums">
                {insights.gsReadiness.overallPercent}%
              </div>
              <div className="mt-0.5 text-[10px] font-semibold text-sky-100">
                المؤشر العام
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-sage-200 bg-white/90 px-4 py-3 text-xs">
            <div className="font-extrabold text-[#5C1224]">
              {isFr ? insights.gsReadiness.levelLabelFr : insights.gsReadiness.levelLabelAr}
            </div>
            <p className="mt-1 leading-relaxed text-slate-700">
              {isFr ? insights.gsReadiness.summaryFr : insights.gsReadiness.summaryAr}
            </p>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {insights.gsReadiness.pillars.map((p) => {
              const pct = p.percent;
              return (
                <div
                  key={p.key}
                  className="rounded-xl border border-sage-200 bg-white p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-emerald-deep">{p.labelAr}</div>
                      <div className="text-[10px] text-slate-500" dir="ltr">
                        {p.labelFr}
                      </div>
                    </div>
                    <span className="text-sm font-black tabular-nums text-[#7A1C32]">
                      {pct !== null ? `${pct}%` : '—'}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sage-100">
                    <div
                      className={`h-full rounded-full ${
                        pct === null
                          ? 'bg-slate-200'
                          : pct >= 75
                            ? 'bg-[#15803d]'
                            : pct >= 50
                              ? 'bg-[#0284C7]'
                              : 'bg-[#ea580c]'
                      }`}
                      style={{ width: `${pct ?? 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. خطة الدعم الفردية التلقائية للطفل (أنشطة منزلية مبسّطة لمدة أسبوعين) */}
      {insights.supportPlan.length > 0 ? (
        <section className="rounded-2xl border border-amber-200 bg-gradient-to-l from-amber-50/70 via-white to-ivory p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white shadow-xs">
                <HeartHandshake className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-emerald-deep sm:text-base">
                  {isFr
                    ? "Plan d'accompagnement personnalisé à la maison (2 semaines)"
                    : 'خطة الدعم الفردية المنزلية (لمدة أسبوعين)'}
                </h2>
                <p className="text-[11px] text-slate-600">
                  {isFr
                    ? 'Activités ludiques simples adaptées aux compétences en cours d’acquisition'
                    : 'أنشطة لعبية بسيطة وموجهة خصيصاً للمهارات التي ما زالت في طور الاكتساب'}
                </p>
              </div>
            </div>
            <span dir="ltr" className="text-[11px] font-bold text-amber-800">
              Plan d&apos;accompagnement personnalisé
            </span>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {insights.supportPlan.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-amber-200/80 bg-white p-3.5 text-xs shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] font-bold text-amber-700">
                      {isFr ? item.domainTitleFr : item.domainTitleAr}
                    </div>
                    <h3 className="mt-0.5 text-sm font-extrabold text-emerald-deep">
                      {isFr ? item.activityTitleFr : item.activityTitleAr}
                    </h3>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                    {item.frequencyAr}
                  </span>
                </div>
                <p className="mt-2 leading-relaxed text-slate-700">
                  {isFr ? item.homeTipFr : item.homeTipAr}
                </p>
                {item.relatedSkills.length > 0 && (
                  <div className="mt-2 rounded-lg bg-sage-50 px-2.5 py-1.5 text-[10.5px] text-slate-600">
                    <strong className="text-emerald-deep">المهارات المستهدفة: </strong>
                    {item.relatedSkills.slice(0, 3).join(' • ')}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      ) : (
        hasEvaluatedRadar && (
          <section className="flex items-center gap-3 rounded-2xl border border-[#86efac] bg-[#f0fdf4] px-4 py-3.5 text-xs text-[#14532d]">
            <Sparkles className="h-5 w-5 shrink-0 text-[#15803d]" />
            <div>
              <strong>توازن تربوي ممتاز!</strong> جميع المهارات المقوَّمة في مستوى متقدّم — استمروا في تشجيع {childName} بالقراءة اليومية والألعاب الإبداعية.
            </div>
          </section>
        )
      )}
    </div>
  );
}
