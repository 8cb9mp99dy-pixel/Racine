import type { ReactNode } from 'react';
import type { ContactRow } from '../lib/db';
import type { ContactStatus } from '../lib/logic/status';

export function Section(props: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {props.title}
        </h2>
        {props.action}
      </div>
      {props.children}
    </section>
  );
}

export function Card(props: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <div
      onClick={props.onClick}
      className={`rounded-xl bg-white p-3 shadow-sm ring-1 ring-gray-200/70 dark:bg-gray-900 dark:ring-gray-800 ${
        props.onClick ? 'cursor-pointer active:bg-gray-50 dark:active:bg-gray-800' : ''
      } ${props.className ?? ''}`}
    >
      {props.children}
    </div>
  );
}

export function Chip(props: {
  label: string;
  active?: boolean;
  onClick?: () => void;
  tone?: 'default' | 'accent';
}) {
  const active = props.active ?? false;
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors ${
        active
          ? 'bg-accent-600 text-white'
          : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
      }`}
    >
      {props.label}
    </button>
  );
}

const STATUS_COLORS: Record<ContactStatus, string> = {
  active: 'bg-emerald-500',
  drifting: 'bg-amber-500',
  lost: 'bg-rose-500',
};

export const STATUS_LABELS: Record<ContactStatus, string> = {
  active: 'Active',
  drifting: 'Drifting',
  lost: 'Lost touch',
};

export function StatusDot(props: { status: ContactStatus }) {
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${STATUS_COLORS[props.status]}`}
      title={STATUS_LABELS[props.status]}
    />
  );
}

export function contactDisplayName(c: ContactRow): string {
  const full = [c.first_name, c.last_name].filter(Boolean).join(' ');
  return c.nickname ? `${full || c.nickname} ${full ? `“${c.nickname}”` : ''}`.trim() : full;
}

const AVATAR_COLORS = [
  'bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-sky-500',
  'bg-violet-500', 'bg-fuchsia-500', 'bg-teal-500', 'bg-indigo-500',
];

export function Avatar(props: { contact: ContactRow; size?: 'sm' | 'md' | 'lg' }) {
  const { contact } = props;
  const size = props.size ?? 'md';
  const cls = size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-16 w-16 text-xl' : 'h-11 w-11 text-sm';
  if (contact.photo) {
    return <img src={contact.photo} alt="" className={`${cls} shrink-0 rounded-full object-cover`} />;
  }
  const initials = (contact.first_name[0] ?? '?') + (contact.last_name?.[0] ?? '');
  let hash = 0;
  for (const ch of contact.id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  const color = AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  return (
    <div
      className={`${cls} flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${color}`}
    >
      {initials.toUpperCase()}
    </div>
  );
}

export function EmptyState(props: { icon?: string; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 py-10 text-center">
      {props.icon && <div className="text-3xl">{props.icon}</div>}
      <div className="font-medium text-gray-700 dark:text-gray-300">{props.title}</div>
      {props.hint && <div className="max-w-xs text-sm text-gray-500">{props.hint}</div>}
    </div>
  );
}

/** Full-screen sheet used for detail views, forms and flows. */
export function Sheet(props: { title: string; onClose: () => void; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-gray-50 dark:bg-gray-950">
      <header
        className="flex items-center justify-between gap-2 border-b border-gray-200 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-900"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}
      >
        <button
          type="button"
          onClick={props.onClose}
          className="rounded-lg px-2 py-1 text-accent-600 dark:text-accent-400"
        >
          ← Back
        </button>
        <h1 className="min-w-0 flex-1 truncate text-center font-semibold">{props.title}</h1>
        <div className="min-w-[3rem] text-right">{props.action}</div>
      </header>
      <div className="flex-1 overflow-y-auto p-3 pb-24">{props.children}</div>
    </div>
  );
}

export const inputCls =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-accent-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';

export function Field(props: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">
        {props.label}
      </span>
      {props.children}
    </label>
  );
}

export function PrimaryButton(props: {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={props.type ?? 'button'}
      onClick={props.onClick}
      disabled={props.disabled}
      className={`rounded-xl bg-accent-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm active:bg-accent-700 disabled:opacity-40 ${props.className ?? ''}`}
    >
      {props.children}
    </button>
  );
}

export function GhostButton(props: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 dark:border-gray-700 dark:text-gray-300 ${props.className ?? ''}`}
    >
      {props.children}
    </button>
  );
}
