import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Inbox, Search, X } from 'lucide-react';
import { useEscape, useClickOutside } from '../../hooks/useDismiss';
import { useLanguage } from '../../context/LanguageContext';

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ */
/* Page header                                                         */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  description,
  actions,
  meta,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{title}</h1>
        {description && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>}
        {meta && <div className="mt-2">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">{actions}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog                                                              */
/* ------------------------------------------------------------------ */

const sizes = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
};

/**
 * Accessible dialog: Escape and backdrop close it, the page behind stays
 * still, it slides up as a sheet on phones and centres on larger screens.
 */
export function Modal({
  open = true,
  onClose,
  title,
  description,
  icon,
  size = 'md',
  footer,
  children,
  dismissible = true,
}: {
  open?: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  size?: keyof typeof sizes;
  footer?: React.ReactNode;
  children: React.ReactNode;
  dismissible?: boolean;
}) {
  const { t } = useLanguage();
  useEscape(open && dismissible, onClose);
  const titleId = React.useId();
  if (!open) return null;
  return createPortal(
    <div
      className="modal-overlay items-end p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cx('modal-panel', sizes[size])}>
        <div className="flex items-start gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          {icon && (
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-semibold text-gray-900 dark:text-white">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="icon-btn -me-2 -mt-1" aria-label={t('Close')}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-gray-100 bg-gray-50/70 px-5 py-3.5 dark:border-gray-800 dark:bg-gray-900 sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ */
/* Dropdown menu                                                       */
/* ------------------------------------------------------------------ */

export function Menu({
  trigger,
  children,
  align = 'end',
  className,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: 'start' | 'end';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const ref = useClickOutside<HTMLDivElement>(open, close);
  useEscape(open, close);
  return (
    <div ref={ref} className={cx('relative', className)}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div role="menu" className={cx('menu', align === 'start' && 'end-auto start-0')}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{children}</div>;
}

export function MenuDivider() {
  return <div className="my-1.5 h-px bg-gray-100 dark:bg-gray-700" />;
}

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input pe-9 ps-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute end-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-700"
          aria-label={t('Clear search')}
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center', compact ? 'py-8' : 'py-14')}>
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-gray-800">
        {icon || <Inbox className="h-5 w-5" />}
      </div>
      <p className="text-sm font-semibold text-gray-900 dark:text-white">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Pagination({
  page,
  pageCount,
  onPage,
  pageSize,
  pageSizes = [10, 20, 50, 100],
  onPageSize,
  total,
}: {
  page: number;
  pageCount: number;
  onPage: (p: number) => void;
  pageSize: number;
  pageSizes?: number[];
  onPageSize?: (n: number) => void;
  total: number;
}) {
  const { t, isRtl } = useLanguage();
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const Prev = isRtl ? ChevronRight : ChevronLeft;
  const Next = isRtl ? ChevronLeft : ChevronRight;
  return (
    <div className="flex flex-col gap-3 border-t border-gray-100 px-4 py-3 text-sm dark:border-gray-800 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-gray-500 dark:text-gray-400">
        <span className="tabular font-medium text-gray-900 dark:text-white">
          {from}–{to}
        </span>{' '}
        {t('of')} <span className="tabular font-medium text-gray-900 dark:text-white">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        {onPageSize && (
          <label className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
            <span className="hidden sm:inline">{t('Rows')}</span>
            <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} className="input h-8 w-[4.5rem] text-xs">
              {pageSizes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="btn btn-secondary btn-sm px-2" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label={t('Previous page')}>
          <Prev className="h-4 w-4" />
        </button>
        <span className="tabular min-w-[4.5rem] text-center text-gray-600 dark:text-gray-300">
          {page} / {Math.max(1, pageCount)}
        </span>
        <button className="btn btn-secondary btn-sm px-2" onClick={() => onPage(page + 1)} disabled={page >= pageCount} aria-label={t('Next page')}>
          <Next className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

const tones = {
  neutral: 'badge-neutral',
  info: 'badge-info',
  success: 'badge-success',
  warning: 'badge-warning',
  danger: 'badge-danger',
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = 'neutral', children, dot, className }: { tone?: Tone; children: React.ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx('badge', tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
}

const patientTone: Record<string, Tone> = { pending: 'neutral', in_progress: 'info', completed: 'success', cancelled: 'danger' };
const registrationTone: Record<string, Tone> = { registered: 'success', pending: 'warning', unregistered: 'neutral' };

export function PatientStatusBadge({ status }: { status: string }) {
  const { t } = useLanguage();
  return (
    <Badge tone={patientTone[status] || 'neutral'} dot>
      {t(status)}
    </Badge>
  );
}

export function RegistrationBadge({ status }: { status: string }) {
  const { t } = useLanguage();
  return (
    <Badge tone={registrationTone[status] || 'neutral'} dot>
      {t(status)}
    </Badge>
  );
}

/** "used / limit" capacity pill coloured by how full the student is. */
export function CapacityPill({ used, limit }: { used: number; limit: number }) {
  const ratio = limit > 0 ? used / limit : 1;
  const tone: Tone = used === 0 ? 'success' : ratio >= 1 ? 'danger' : ratio >= 0.5 ? 'warning' : 'info';
  return (
    <span dir="ltr" className={cx('badge tabular', tones[tone])}>
      {used}
      <span className="opacity-60">/</span>
      {limit}
    </span>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = (name || '?')
    .replace(/^(د\.|dr\.?)\s*/i, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('');
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800 dark:bg-brand-900 dark:text-brand-200',
        className
      )}
    >
      {initials}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'brand',
  onClick,
  to,
  active,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'brand' | 'success' | 'warning' | 'danger' | 'neutral';
  onClick?: () => void;
  /** Makes the whole card a link. */
  to?: string;
  active?: boolean;
}) {
  const iconTone = {
    brand: 'bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300',
    success: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    warning: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    danger: 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
    neutral: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300',
  }[tone];
  const className = cx(
    'card flex items-start justify-between gap-3 p-4 text-start',
    (onClick || to) && 'transition-colors hover:border-brand-300 dark:hover:border-brand-700',
    active && 'border-brand-500 ring-1 ring-brand-500 dark:border-brand-500'
  );
  const body = (
    <>
      <div className="min-w-0">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-gray-500 dark:text-gray-400">{label}</p>
        <p className="tabular mt-1.5 text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
        {hint && <p className="mt-1 truncate text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
      </div>
      {icon && <div className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', iconTone)}>{icon}</div>}
    </>
  );
  if (to)
    return (
      <Link to={to} className={className}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={className}>
        {body}
      </button>
    );
  return <div className={className}>{body}</div>;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: React.ReactNode; count?: number }>;
  className?: string;
}) {
  return (
    <div className={cx('inline-flex max-w-full overflow-x-auto rounded-lg bg-gray-100 p-1 dark:bg-gray-800', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors',
            value === o.value
              ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white'
              : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span className={cx('tabular text-xs', value === o.value ? 'text-brand-700 dark:text-brand-300' : 'text-gray-400')}>{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  hint,
  required,
  children,
  className,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="label">
        {label}
        {required && <span className="ms-0.5 text-rose-600">*</span>}
      </label>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-gray-100 dark:divide-gray-800">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-6 px-4 py-4">
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="skeleton h-3.5" style={{ width: c === 0 ? '22%' : `${10 + ((r + c) % 3) * 4}%` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Small round badge on top of an icon button. */
export function CountDot({ value, tone = 'danger' }: { value?: number | string; tone?: 'danger' | 'warning' }) {
  const bg = tone === 'danger' ? 'bg-rose-600' : 'bg-amber-500';
  if (value === undefined)
    return <span className={cx('absolute end-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-gray-900', bg)} />;
  return (
    <span className={cx('tabular absolute -end-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-gray-900', bg)}>
      {value}
    </span>
  );
}

export { cx };
