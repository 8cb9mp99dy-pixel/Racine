import { useId } from 'react';

/**
 * A tiny chart kit: inline SVG, currentColor, no library. Everything is
 * drawn from live data passed by the screens, so the charts always reflect
 * what is in the database.
 */

export type Point = { label: string; value: number };

function niceTop(max: number): number {
  if (max <= 4) return Math.max(1, max);
  const magnitude = 10 ** Math.floor(Math.log10(max));
  return Math.ceil(max / magnitude) * magnitude;
}

/** Area + line chart over evenly spaced periods. */
export function AreaChart(props: {
  data: Point[];
  height?: number;
  suffix?: string;
  showEvery?: number;
}) {
  const gradientId = useId();
  const height = props.height ?? 130;
  const width = 320;
  const padY = 14;
  const padX = 2;
  const data = props.data;
  if (data.length === 0) return null;

  const top = niceTop(Math.max(...data.map((d) => d.value), 0));
  const stepX = (width - padX * 2) / Math.max(1, data.length - 1);
  const y = (v: number) => height - padY - (v / (top || 1)) * (height - padY * 2);
  const coords = data.map((d, i) => [padX + i * stepX, y(d.value)] as const);
  const line = coords.map(([x, yy], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yy.toFixed(1)}`).join(' ');
  const area = `${line} L${coords[coords.length - 1][0].toFixed(1)},${height - padY} L${coords[0][0].toFixed(
    1,
  )},${height - padY} Z`;
  const showEvery = props.showEvery ?? 1;

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full text-ink" preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.14" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1={padX}
          x2={width - padX}
          y1={height - padY}
          y2={height - padY}
          stroke="currentColor"
          strokeOpacity="0.12"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        <path d={area} fill={`url(#${gradientId})`} />
        <path
          d={line}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {coords.map(([x, yy], i) => (
          <circle key={i} cx={x} cy={yy} r={2.2} fill="currentColor" />
        ))}
      </svg>
      <div className="mt-1 flex justify-between px-0.5 text-2xs tabular-nums text-muted">
        {data.map((d, i) => (
          <span key={d.label + i} className={i % showEvery === 0 ? '' : 'invisible'}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars — the readable default for categories with long names. */
export function BarList(props: { data: Point[]; suffix?: string; max?: number }) {
  const data = props.data;
  if (data.length === 0) return <p className="text-xs text-muted">Nothing yet.</p>;
  const top = props.max ?? Math.max(...data.map((d) => d.value), 1);
  return (
    <ul className="space-y-2">
      {data.map((d) => (
        <li key={d.label} className="flex items-center gap-3">
          <span className="w-24 shrink-0 truncate text-xs">{d.label}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-soft">
            <span
              className="block h-full rounded-full bg-ink transition-[width] duration-500"
              style={{ width: `${(d.value / top) * 100}%` }}
            />
          </span>
          <span className="w-8 text-right text-2xs tabular-nums text-muted">
            {d.value}
            {props.suffix ?? ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars for short period labels (months, weekdays). */
export function ColumnChart(props: { data: Point[]; height?: number }) {
  const height = props.height ?? 110;
  const data = props.data;
  if (data.length === 0) return null;
  const top = niceTop(Math.max(...data.map((d) => d.value), 0));
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {data.map((d, i) => (
          <div key={d.label + i} className="flex flex-1 flex-col items-center justify-end gap-1">
            <span className="text-2xs tabular-nums text-muted">{d.value || ''}</span>
            <div
              className="w-full rounded-sm bg-ink transition-[height] duration-500"
              style={{
                height: `${top ? (d.value / top) * (height - 22) : 0}px`,
                minHeight: d.value ? 3 : 1,
                opacity: d.value ? 1 : 0.12,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {data.map((d, i) => (
          <span key={d.label + i} className="flex-1 text-center text-2xs text-muted">
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Proportional stacked bar with a legend — for status or circle splits. */
export function StackedBar(props: {
  segments: { label: string; value: number; className: string }[];
}) {
  const total = props.segments.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return <p className="text-xs text-muted">Nothing yet.</p>;
  return (
    <div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {props.segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <div
              key={s.label}
              className={`${s.className} transition-[width] duration-500`}
              style={{ width: `${(s.value / total) * 100}%` }}
              title={`${s.label}: ${s.value}`}
            />
          ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
        {props.segments.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5 text-2xs text-muted">
            <span className={`h-1.5 w-1.5 rounded-full ${s.className}`} />
            {s.label}
            <span className="tabular-nums text-ink">{s.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** A single ring, used for one headline ratio. */
export function Ring(props: { value: number; label: string; caption?: string; size?: number }) {
  const size = props.size ?? 84;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, props.value));
  return (
    <div className="flex items-center gap-3">
      <svg width={size} height={size} className="shrink-0 -rotate-90 text-ink">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference * pct} ${circumference}`}
          className="transition-[stroke-dasharray] duration-700"
        />
      </svg>
      <div>
        <div className="text-xl font-semibold tabular-nums">{props.label}</div>
        {props.caption && <div className="text-2xs text-muted">{props.caption}</div>}
      </div>
    </div>
  );
}

/** Year-long activity grid (GitHub-style), one cell per week. */
export function WeekHeatStrip(props: { weeks: { label: string; value: number }[] }) {
  const top = Math.max(...props.weeks.map((w) => w.value), 1);
  return (
    <div className="flex flex-wrap gap-[3px]">
      {props.weeks.map((w, i) => (
        <span
          key={i}
          title={`${w.label}: ${w.value}`}
          className="h-3 w-3 rounded-[3px] bg-ink"
          style={{ opacity: w.value === 0 ? 0.07 : 0.25 + (w.value / top) * 0.75 }}
        />
      ))}
    </div>
  );
}
