import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ASSESSMENT_LEVELS } from '../../domain/constants/catalog';
import type { LevelCounts } from '../../domain/calculations/progress';

export function StatusDistributionDonut({ counts }: { counts: LevelCounts }) {
  const data = ASSESSMENT_LEVELS.map((meta) => ({
    name: meta.labelAr,
    value: counts[meta.id],
    color: meta.color,
  })).filter((d) => d.value > 0);

  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-slate-400">
        لا توجد بيانات تقييم للعرض بعد
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="flex h-[200px] w-[200px] shrink-0 items-center justify-center" dir="ltr">
        <PieChart width={200} height={200}>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={54}
            outerRadius={84}
            paddingAngle={2}
            strokeWidth={0}
            isAnimationActive={false}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value: number) => [`${value} تقييم`, 'العدد']}
            contentStyle={{
              borderRadius: 12,
              border: '1px solid #c8dbd1',
              fontSize: 12,
              direction: 'rtl',
            }}
          />
        </PieChart>
      </div>

      <div className="w-full flex-1 space-y-2.5">
        {ASSESSMENT_LEVELS.map((meta) => {
          const val = counts[meta.id];
          const pct = counts.total > 0 ? Math.round((val / counts.total) * 100) : 0;
          return (
            <div key={meta.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  {meta.labelAr}
                </span>
                <span className="tabular-nums font-semibold text-emerald-deep">
                  {val} <span className="font-normal text-slate-400">({pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-sage-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: meta.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ClassroomDistributionChart({
  items,
}: {
  items: Array<{ label: string; shortCode: string; count: number; acquisitionRate: number }>;
}) {
  return (
    <div className="h-60 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={items} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5eee9" vertical={false} />
          <XAxis
            dataKey="shortCode"
            tick={{ fill: '#064e3b', fontSize: 12, fontWeight: 600 }}
            axisLine={{ stroke: '#c8dbd1' }}
            tickLine={false}
          />
          <YAxis
            yAxisId="count"
            orientation="left"
            allowDecimals={false}
            domain={[0, (max: number) => Math.max(max + 2, 6)]}
            tick={{ fill: '#0B6B53', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            yAxisId="rate"
            orientation="right"
            domain={[0, 100]}
            tick={{ fill: '#9f7723', fontSize: 11 }}
            tickFormatter={(v) => `${v}%`}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(val: number, name: string) =>
              name === 'count' ? [`${val} أطفال`, 'عدد الأطفال'] : [`${val}%`, 'نسبة الاكتساب']
            }
            contentStyle={{
              borderRadius: 12,
              border: '1px solid #c8dbd1',
              fontSize: 12,
              direction: 'rtl',
            }}
          />
          <Legend
            formatter={(v) => (v === 'count' ? 'عدد الأطفال' : 'نسبة الاكتساب (%)')}
            wrapperStyle={{ fontSize: 12 }}
          />
          <Bar
            yAxisId="count"
            dataKey="count"
            fill="#0B6B53"
            radius={[8, 8, 0, 0]}
            maxBarSize={42}
            isAnimationActive={false}
          />
          <Bar
            yAxisId="rate"
            dataKey="acquisitionRate"
            fill="#C89B3C"
            radius={[8, 8, 0, 0]}
            maxBarSize={42}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PeriodComparisonBarChart({
  data,
}: {
  data: Array<{ name: string; period1: number; period2: number }>;
}) {
  return (
    <div className="h-72 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5eee9" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: '#334155', fontSize: 11 }}
            axisLine={{ stroke: '#c8dbd1' }}
            tickLine={false}
            interval={0}
            angle={-15}
            textAnchor="end"
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}%`}
          />
          <Tooltip
            formatter={(val: number, name: string) => [
              `${val}%`,
              name === 'period1' ? 'الدورة الأولى' : 'الدورة الثانية',
            ]}
            contentStyle={{
              borderRadius: 12,
              border: '1px solid #c8dbd1',
              fontSize: 12,
              direction: 'rtl',
            }}
          />
          <Legend
            formatter={(v) => (v === 'period1' ? 'الدورة الأولى' : 'الدورة الثانية')}
            wrapperStyle={{ fontSize: 12, paddingTop: 10 }}
          />
          <Bar dataKey="period1" fill="#C89B3C" radius={[6, 6, 0, 0]} maxBarSize={28} />
          <Bar dataKey="period2" fill="#0B6B53" radius={[6, 6, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
