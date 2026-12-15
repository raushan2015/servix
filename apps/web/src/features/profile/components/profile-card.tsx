// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';

/** Card used by every profile panel: title, optional right action, body. */
export function ProfileCard({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`flex min-h-0 flex-col rounded-card border border-line bg-panel px-[1.15rem] pt-[0.95rem] pb-[0.9rem] ${className ?? ''}`}>
      <header className="flex shrink-0 items-center justify-between">
        <h3 className="text-[1.02rem] font-semibold text-white">{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

export function EditButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[1.9rem] items-center gap-[0.4rem] rounded-[0.35rem] border border-brand/60 bg-brand/10 px-[0.65rem] text-[0.8rem] text-ink hover:bg-brand/20"
    >
      <svg viewBox="0 0 24 24" className="h-[0.85rem] w-[0.85rem]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.4 2.6a2 2 0 0 1 3 3L12 15l-4 1 1-4Z" />
      </svg>
      {t('Edit')}
    </button>
  );
}

/** Label / value rows (Personal and Professional information). */
export function InfoRows({ rows, labelWidth }: { rows: [string, ReactNode][]; labelWidth: string }) {
  return (
    <dl className="mt-[0.9rem] flex min-h-0 flex-1 flex-col justify-between">
      {rows.map(([label, value]) => (
        <div key={label} className="grid items-start text-[0.88rem]" style={{ gridTemplateColumns: `${labelWidth} minmax(0,1fr)` }}>
          <dt className="text-ink-2">{label}</dt>
          <dd className="text-ink">{value || <span className="text-subtle">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
