import {
  CheckCircle2,
  CircleDashed,
  Clock3,
  AlertCircle,
  TrendingUp,
  Minus,
  TrendingDown,
  Sparkles,
} from 'lucide-react';
import {
  ASSESSMENT_LEVELS,
  ASSESSMENT_LEVEL_MAP,
} from '../../domain/constants/catalog';
import type { AssessmentLevel } from '../../domain/models/types';
import type { ComparisonTrend } from '../../domain/calculations/progress';

export function LevelIcon({
  level,
  className = 'h-3.5 w-3.5',
}: {
  level: AssessmentLevel;
  className?: string;
}) {
  switch (level) {
    case 'acquired':
      return <CheckCircle2 className={className} />;
    case 'in_progress':
      return <Clock3 className={className} />;
    case 'not_acquired':
      return <AlertCircle className={className} />;
    default:
      return <CircleDashed className={className} />;
  }
}

export function LevelBadge({
  level,
  compact = false,
  showFrench = false,
}: {
  level: AssessmentLevel;
  compact?: boolean;
  showFrench?: boolean;
}) {
  const meta = ASSESSMENT_LEVEL_MAP[level];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{
        backgroundColor: meta.bgColor,
        color: meta.color,
        borderColor: meta.borderColor,
      }}
      title={`${meta.labelAr} (${meta.labelFr})`}
    >
      <LevelIcon level={level} className="h-3.5 w-3.5 shrink-0" />
      <span>{compact ? meta.shortLabelAr : meta.labelAr}</span>
      {showFrench && (
        <span className="text-[10px] opacity-80" dir="ltr">
          ({meta.labelFr})
        </span>
      )}
    </span>
  );
}

/**
 * أداة اختيار مستوى التقييم — تلتزم حصراً بالمستويات الأربعة المعتمدة.
 */
export function LevelSelector({
  value,
  onChange,
  compact = false,
}: {
  value: AssessmentLevel;
  onChange: (next: AssessmentLevel) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-wrap items-center ${compact ? 'gap-1' : 'gap-1.5'}`}
      role="radiogroup"
      aria-label="مستوى التقييم"
    >
      {ASSESSMENT_LEVELS.map((meta) => {
        const active = value === meta.id;
        return (
          <button
            key={meta.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(meta.id)}
            title={`${meta.labelAr} — ${meta.description}`}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border font-medium transition-all ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
            } ${
              active
                ? 'shadow-xs ring-1'
                : 'border-sage-200/80 bg-white text-slate-600 hover:bg-sage-50'
            }`}
            style={
              active
                ? {
                    backgroundColor: meta.bgColor,
                    color: meta.color,
                    borderColor: meta.borderColor,
                    boxShadow: `0 0 0 1px ${meta.borderColor}`,
                  }
                : undefined
            }
          >
            <LevelIcon level={meta.id} className="h-3.5 w-3.5 shrink-0" />
            <span>{compact ? meta.shortLabelAr : meta.labelAr}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AssessmentLegend({ showFrench = false }: { showFrench?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {ASSESSMENT_LEVELS.map((meta) => (
        <span
          key={meta.id}
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium"
          style={{
            backgroundColor: meta.bgColor,
            color: meta.color,
            borderColor: meta.borderColor,
          }}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: meta.color }}
          />
          <span>{meta.labelAr}</span>
          {showFrench && (
            <span className="text-[10px] opacity-80" dir="ltr">
              {meta.labelFr}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

export function TrendBadge({ trend }: { trend: ComparisonTrend }) {
  const config: Record<
    ComparisonTrend,
    { label: string; className: string; icon: React.ReactNode }
  > = {
    improved: {
      label: 'تحسّن',
      className: 'bg-emerald-soft text-emerald-deep border-lvl-acquired-border',
      icon: <TrendingUp className="h-3.5 w-3.5" />,
    },
    stable: {
      label: 'ثبات',
      className: 'bg-sage-50 text-sage-600 border-sage-200',
      icon: <Minus className="h-3.5 w-3.5" />,
    },
    needs_attention: {
      label: 'يحتاج دعم',
      className: 'bg-lvl-not-acquired-bg text-lvl-not-acquired border-lvl-not-acquired-border',
      icon: <TrendingDown className="h-3.5 w-3.5" />,
    },
    new: {
      label: 'تقييم جديد',
      className: 'bg-gold-soft text-gold-dark border-gold-light',
      icon: <Sparkles className="h-3.5 w-3.5" />,
    },
    pending: {
      label: 'قيد الاستكمال',
      className: 'bg-slate-100 text-slate-600 border-slate-200',
      icon: <CircleDashed className="h-3.5 w-3.5" />,
    },
  };
  const item = config[trend];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${item.className}`}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function ProgressBar({
  value,
  color = '#0B6B53',
  height = 'h-2',
}: {
  value: number;
  color?: string;
  height?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={`w-full overflow-hidden rounded-full bg-sage-100 ${height}`}>
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${clamped}%`, backgroundColor: color }}
      />
    </div>
  );
}
