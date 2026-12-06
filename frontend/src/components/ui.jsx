import React from 'react';
import Tooltip from './Tooltip';

export function Card({ title, icon: Icon, actions, children, className = '', bodyClassName = '', ...rest }) {
  return (
    <section className={`card ${className}`} {...rest}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 mb-3">
          {title && (
            <h3 className="card-title min-w-0">
              {Icon && <Icon className="w-4 h-4 shrink-0 text-ocean-600 dark:text-ocean-300" />}
              <span className="truncate">{title}</span>
            </h3>
          )}
          {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** Says where a number came from: a live service or an offline model. */
export function SourceBadge({ source, liveLabel = 'Live', modelLabel = 'Model' }) {
  if (!source) return null;
  const live = source === 'live';
  return (
    <Tooltip
      position="bottom-left"
      tag="DATA SOURCE"
      content={
        live
          ? 'Returned by the PhotonX backend (live service with modelled fallback).'
          : 'Produced by an in-browser physical model, not read from SPHEREx archive files.'
      }
    >
      <span className={live ? 'badge-ocean' : 'badge-muted'}>{live ? liveLabel : modelLabel}</span>
    </Tooltip>
  );
}

export function Stat({ label, value, unit, tone = 'default', hint }) {
  const toneCls =
    tone === 'good'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'warn'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'bad'
          ? 'text-red-600 dark:text-red-400'
          : 'text-slate-900 dark:text-slate-100';
  const body = (
    <div className="inset px-2.5 py-2 min-w-0">
      <div className="stat-label truncate">{label}</div>
      <div className={`font-mono text-[13px] font-semibold truncate ${toneCls}`}>
        {value ?? '—'}
        {unit && value !== null && value !== undefined && <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400"> {unit}</span>}
      </div>
    </div>
  );
  return hint ? (
    <Tooltip content={hint} tag={label} position="top">
      <div className="w-full">{body}</div>
    </Tooltip>
  ) : (
    body
  );
}

export function EmptyState({ children }) {
  return (
    <div className="px-4 py-6 rounded-xl border border-dashed border-sand-300 dark:border-white/10 text-center text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
      {children}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-xl bg-sand-200/80 dark:bg-white/[0.06] ${className}`} />;
}

export function ErrorNote({ error, onRetry }) {
  return (
    <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
      <span>{error?.message || 'Something went wrong loading this data.'}</span>
      {onRetry && (
        <button type="button" className="btn-ghost !px-2 !py-1" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function downloadFile(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slugify = (s) =>
  String(s || 'target')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'target';
