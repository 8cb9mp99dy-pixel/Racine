// A tiny chart kit: inline SVG, currentColor, no library (port of
// charts.tsx). Everything is drawn from the data passed in, so the charts
// always reflect what is stored. A point is { label, value }.

import { cls, html } from './core.js';

let gradientSeq = 0;

function niceTop(max) {
  if (max <= 4) return Math.max(1, max);
  const magnitude = 10 ** Math.floor(Math.log10(max));
  return Math.ceil(max / magnitude) * magnitude;
}

/** Area + line chart over evenly spaced periods. */
export function AreaChart({ data, height = 130, showEvery = 1 }) {
  if (data.length === 0) return '';
  const gradientId = `area-${(gradientSeq += 1)}`;
  const width = 320;
  const padY = 14;
  const padX = 2;
  const top = niceTop(Math.max(...data.map((d) => d.value), 0));
  const stepX = (width - padX * 2) / Math.max(1, data.length - 1);
  const y = (v) => height - padY - (v / (top || 1)) * (height - padY * 2);
  const coords = data.map((d, i) => [padX + i * stepX, y(d.value)]);
  const line = coords.map(([x, yy], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yy.toFixed(1)}`).join(' ');
  const area = `${line} L${coords[coords.length - 1][0].toFixed(1)},${height - padY} L${coords[0][0].toFixed(1)},${height - padY} Z`;
  return html`<div>
    <svg viewBox="0 0 ${width} ${height}" class="w-full text-ink" preserveAspectRatio="none">
      <defs>
        <linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="currentColor" stop-opacity="0.14"/>
          <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" x2="${width - padX}" y1="${height - padY}" y2="${height - padY}" stroke="currentColor" stroke-opacity="0.12" stroke-width="1" vector-effect="non-scaling-stroke"/>
      <path d="${area}" fill="url(#${gradientId})"/>
      <path d="${line}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      ${coords.map(([x, yy]) => html`<circle cx="${x}" cy="${yy}" r="2.2" fill="currentColor"/>`)}
    </svg>
    <div class="mt-1 flex justify-between px-0.5 text-2xs tabular-nums text-muted">
      ${data.map((d, i) => html`<span class="${i % showEvery === 0 ? '' : 'invisible'}">${d.label}</span>`)}
    </div>
  </div>`;
}

/** Horizontal bars — the readable default for categories with long names. */
export function BarList({ data, suffix = '', max = null }) {
  if (data.length === 0) return html`<p class="text-xs text-muted">Nothing yet.</p>`;
  const top = max ?? Math.max(...data.map((d) => d.value), 1);
  return html`<ul class="space-y-2">
    ${data.map(
      (d) => html`<li class="flex items-center gap-3">
        <span class="w-24 shrink-0 truncate text-xs">${d.label}</span>
        <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-soft">
          <span class="block h-full rounded-full bg-ink transition-[width] duration-500" style="width: ${(d.value / top) * 100}%"></span>
        </span>
        <span class="w-8 text-right text-2xs tabular-nums text-muted">${d.value}${suffix}</span>
      </li>`,
    )}
  </ul>`;
}

/** Vertical bars for short period labels (months, weekdays). */
export function ColumnChart({ data, height = 110 }) {
  if (data.length === 0) return '';
  const top = niceTop(Math.max(...data.map((d) => d.value), 0));
  return html`<div>
    <div class="flex items-end gap-1.5" style="height: ${height}px">
      ${data.map(
        (d) => html`<div class="flex flex-1 flex-col items-center justify-end gap-1">
          <span class="text-2xs tabular-nums text-muted">${d.value || ''}</span>
          <div class="w-full rounded-sm bg-ink transition-[height] duration-500" style="height: ${top ? (d.value / top) * (height - 22) : 0}px; min-height: ${d.value ? 3 : 1}px; opacity: ${d.value ? 1 : 0.12}"></div>
        </div>`,
      )}
    </div>
    <div class="mt-1.5 flex gap-1.5">
      ${data.map((d) => html`<span class="flex-1 text-center text-2xs text-muted">${d.label}</span>`)}
    </div>
  </div>`;
}

/** Proportional stacked bar with a legend. A segment is { label, value, className }. */
export function StackedBar({ segments }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return html`<p class="text-xs text-muted">Nothing yet.</p>`;
  return html`<div>
    <div class="flex h-2 gap-0.5 overflow-hidden rounded-full">
      ${segments
        .filter((s) => s.value > 0)
        .map(
          (s) => html`<div class="${cls(s.className, 'transition-[width] duration-500')}" style="width: ${(s.value / total) * 100}%" title="${s.label}: ${s.value}"></div>`,
        )}
    </div>
    <div class="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
      ${segments.map(
        (s) => html`<span class="flex items-center gap-1.5 text-2xs text-muted">
          <span class="${cls('h-1.5 w-1.5 rounded-full', s.className)}"></span>
          ${s.label}
          <span class="tabular-nums text-ink">${s.value}</span>
        </span>`,
      )}
    </div>
  </div>`;
}

/** A single ring, used for one headline ratio. */
export function Ring({ value, label, caption = '', size = 84 }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value));
  return html`<div class="flex items-center gap-3">
    <svg width="${size}" height="${size}" class="shrink-0 -rotate-90 text-ink">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.1" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${circumference * pct} ${circumference}" class="transition-[stroke-dasharray] duration-700"/>
    </svg>
    <div>
      <div class="text-xl font-semibold tabular-nums">${label}</div>
      ${caption ? html`<div class="text-2xs text-muted">${caption}</div>` : ''}
    </div>
  </div>`;
}

/** Year-long activity grid (GitHub-style), one cell per week. */
export function WeekHeatStrip({ weeks }) {
  const top = Math.max(...weeks.map((w) => w.value), 1);
  return html`<div class="flex flex-wrap gap-[3px]">
    ${weeks.map(
      (w) => html`<span title="${w.label}: ${w.value}" class="h-3 w-3 rounded-[3px] bg-ink" style="opacity: ${w.value === 0 ? 0.07 : 0.25 + (w.value / top) * 0.75}"></span>`,
    )}
  </div>`;
}
