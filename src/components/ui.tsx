import { useEffect, useRef, type ReactNode } from 'react';
import type { ContactRow } from '../lib/db';
import type { ContactStatus } from '../lib/logic/status';
import { Icon } from './Icon';
import { Logo } from './Logo';

export function Section(props: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    // break-inside-avoid keeps a section whole when a screen lays its
    // sections out in desktop columns (see .masonry in index.css).
    <section className="mb-7 break-inside-avoid">
      <div className="mb-2 flex items-center justify-between px-0.5">
        <h2 className="text-2xs font-semibold uppercase tracking-[0.14em] text-muted">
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
      className={`rounded-xl border border-line bg-surface p-3.5 ${
        props.onClick ? 'cursor-pointer transition-colors active:bg-soft' : ''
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
      className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs transition-colors ${
        active
          ? 'border-ink bg-ink text-page font-medium'
          : 'border-line bg-surface text-muted'
      }`}
    >
      {props.label}
    </button>
  );
}

const STATUS_COLORS: Record<ContactStatus, string> = {
  active: 'bg-ok',
  drifting: 'bg-warn',
  lost: 'bg-alert',
  memory: 'bg-muted',
};

export const STATUS_LABELS: Record<ContactStatus, string> = {
  active: 'Active',
  drifting: 'Drifting',
  lost: 'Lost touch',
  memory: 'In memory',
};

export function StatusDot(props: { status: ContactStatus }) {
  return (
    <span
      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_COLORS[props.status]}`}
      title={STATUS_LABELS[props.status]}
    />
  );
}

export function contactDisplayName(c: ContactRow): string {
  const full = [c.first_name, c.last_name].filter(Boolean).join(' ');
  if (!full) return c.nickname ?? 'Unnamed';
  return c.nickname ? `${full} (${c.nickname})` : full;
}

export function Avatar(props: { contact: ContactRow; size?: 'sm' | 'md' | 'lg' }) {
  const { contact } = props;
  const size = props.size ?? 'md';
  const cls =
    size === 'sm' ? 'h-8 w-8 text-2xs' : size === 'lg' ? 'h-16 w-16 text-lg' : 'h-10 w-10 text-xs';
  if (contact.photo) {
    return (
      <img
        src={contact.photo}
        alt=""
        className={`${cls} shrink-0 rounded-full object-cover ${
          contact.deceased ? 'grayscale' : ''
        }`}
      />
    );
  }
  const initials = (contact.first_name[0] ?? '?') + (contact.last_name?.[0] ?? '');
  return (
    <div
      className={`${cls} flex shrink-0 items-center justify-center rounded-full border border-line bg-soft font-medium tracking-wide text-muted`}
    >
      {initials.toUpperCase()}
    </div>
  );
}

export function EmptyState(props: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 py-12 text-center">
      <Logo size={48} className="mb-2 text-muted/50" />
      <div className="text-sm font-medium">{props.title}</div>
      {props.hint && <div className="max-w-xs text-xs leading-relaxed text-muted">{props.hint}</div>}
    </div>
  );
}

/**
 * Escape closes the topmost open sheet only. Sheets come from two places —
 * the nav overlay stack and local pickers such as the location picker — so
 * the order is tracked here, by mount order, rather than in the nav stack.
 */
const sheetStack: { current: () => void }[] = [];

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || sheetStack.length === 0) return;
    // A native <select> or date picker handles its own Escape first.
    if (e.defaultPrevented) return;
    e.preventDefault();
    sheetStack[sheetStack.length - 1].current();
  });
}

function useEscapeToClose(onClose: () => void): void {
  const handler = useRef(onClose);
  handler.current = onClose;
  useEffect(() => {
    sheetStack.push(handler);
    return () => {
      const index = sheetStack.lastIndexOf(handler);
      if (index >= 0) sheetStack.splice(index, 1);
    };
  }, []);
}

/** Full-screen sheet used for detail views, forms and flows. */
export function Sheet(props: {
  title: string;
  onClose: () => void;
  action?: ReactNode;
  /** Wider desktop panel, for screens that lay their content out in columns. */
  wide?: boolean;
  /** Sits above another open sheet, for a picker opened from a form. */
  elevated?: boolean;
  children: ReactNode;
}) {
  useEscapeToClose(props.onClose);
  return (
    // Full-screen on a phone; a centred panel over a dimmed page on desktop.
    <div
      className={`fixed inset-0 flex flex-col bg-page lg:items-center lg:justify-center lg:bg-ink/25 lg:p-8 lg:backdrop-blur-sm ${
        props.elevated ? 'z-50' : 'z-40'
      }`}
      onClick={(e) => {
        // Desktop only: clicking the backdrop closes, like any macOS sheet.
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div
        className={`flex min-h-0 flex-1 flex-col lg:h-auto lg:max-h-[88vh] lg:w-full lg:flex-none lg:overflow-hidden lg:rounded-2xl lg:border lg:border-line lg:bg-page lg:shadow-2xl ${
          props.wide ? 'lg:max-w-5xl' : 'lg:max-w-3xl'
        }`}
      >
        {/* Equal side columns keep the logo on the sheet's true centre line. */}
        <header
          className="grid grid-cols-[minmax(3.5rem,1fr)_minmax(0,auto)_minmax(3.5rem,1fr)] items-center gap-2 border-b border-line bg-surface/90 px-2 py-2 backdrop-blur-xl lg:px-4 lg:py-3"
          style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}
        >
          <button
            type="button"
            onClick={props.onClose}
            className="flex items-center gap-0.5 justify-self-start rounded-lg px-1.5 py-1 text-sm text-muted"
          >
            <Icon name="chevron-left" size={18} />
            <span className="lg:hidden">Back</span>
            <span className="hidden lg:inline">Close</span>
          </button>
          <div className="flex min-w-0 flex-col items-center gap-0.5">
            <Logo size={24} />
            <h1 className="w-full truncate text-center text-sm font-semibold">{props.title}</h1>
          </div>
          <div className="text-right text-sm">{props.action}</div>
        </header>
        <div className="mx-auto w-full max-w-lg flex-1 overflow-y-auto px-3 pb-28 pt-4 lg:max-w-none lg:px-6 lg:pb-8">
          {props.children}
        </div>
      </div>
    </div>
  );
}

export const inputCls =
  'w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder-muted outline-none transition-colors focus:border-ink';

export function Field(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-2xs font-medium uppercase tracking-[0.1em] text-muted">
        {props.label}
      </span>
      {props.children}
      {props.hint && <span className="mt-1 block text-2xs text-muted">{props.hint}</span>}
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
      className={`rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-page transition-opacity active:opacity-80 disabled:opacity-25 ${
        props.className ?? ''
      }`}
    >
      {props.children}
    </button>
  );
}

export function GhostButton(props: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`rounded-lg border border-line px-4 py-2.5 text-sm text-ink transition-colors active:bg-soft ${
        props.className ?? ''
      }`}
    >
      {props.children}
    </button>
  );
}

/** Small inline segmented control — the app's only "tabs within a screen". */
export function Segmented<T extends string>(props: {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={`inline-flex rounded-lg border border-line p-0.5 ${props.className ?? ''}`}>
      {props.options.map(([value, label]) => (
        <button
          key={value}
          type="button"
          onClick={() => props.onChange(value)}
          className={`rounded-[7px] px-3 py-1.5 text-xs transition-colors ${
            props.value === value ? 'bg-ink font-medium text-page' : 'text-muted'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Choice grid used across the capture and edit forms. */
export function ChoiceGrid<T extends string>(props: {
  value: T | null;
  options: [T, string][];
  onChange: (value: T | null) => void;
  columns?: number;
  clearable?: boolean;
}) {
  const columns = props.columns ?? 2;
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` }}>
      {props.options.map(([value, label]) => {
        const active = props.value === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => props.onChange(active && props.clearable !== false ? null : value)}
            className={`rounded-lg border px-3 py-2.5 text-sm transition-colors ${
              active ? 'border-ink bg-ink font-medium text-page' : 'border-line text-ink active:bg-soft'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
