// Author: RAUSHAN KUMAR CHAUDHARY
import type { ScheduledJob } from '@servix/types';
import { Copy, Pencil, Play, Power, Trash2 } from 'lucide-react';
import { monthDayTime, relative } from '@/features/server/settings/settings-format';
import { JobCategoryIcon } from './job-category-icon';
import { t } from '@/lib/i18n';

export const JOB_COLS = 'grid grid-cols-[2rem_2.6rem_minmax(0,1.25fr)_minmax(0,1.45fr)_6.8rem_7.2rem_7.3rem_6.4rem_14.8rem] max-lg:min-w-[65rem] items-center';

export type JobAction = 'run' | 'toggle' | 'edit' | 'duplicate' | 'delete';

const iconBtn = 'flex h-[1.6rem] w-[2.45rem] items-center justify-center rounded-[0.3rem] border disabled:cursor-not-allowed disabled:opacity-35';

export function JobRow({ n, j, now, selected, checked, canManage, canRun = canManage, onSelect, onCheck, onAction }: { n: number; j: ScheduledJob; now: number; selected: boolean; checked: boolean; canManage: boolean; canRun?: boolean; onSelect: () => void; onCheck: (v: boolean) => void; onAction: (a: JobAction) => void }) {
  const editable = canManage && j.managed;
  return (
    <div
      role="row"
      aria-selected={selected}
      tabIndex={0}
      onClick={(e) => !(e.target as HTMLElement).closest('input,button') && onSelect()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && (e.preventDefault(), onSelect())}
      className={`${JOB_COLS} h-[2.05rem] cursor-pointer border-t border-line-soft text-[0.76rem] ${selected ? 'bg-[#0c2a55]' : 'hover:bg-white/[0.03]'}`}>
      <span className="flex justify-center">
        <input type="checkbox" aria-label={t('Select {name}', { name: j.name })} checked={checked} onChange={(e) => onCheck(e.target.checked)} className="h-[0.8rem] w-[0.8rem] accent-brand-deep" />
      </span>
      <span className="text-center text-ink">{n}</span>
      <span className="flex min-w-0 items-center gap-[0.55rem] text-white">
        <JobCategoryIcon category={j.category} />
        <span className="truncate" title={j.managed ? j.name : t('{name} — from {source}', { name: j.name, source: j.source })}>
          {j.name}
        </span>
      </span>
      <span className="truncate text-ink" title={j.description}>
        {j.description}
      </span>
      <span className="truncate font-mono text-[0.74rem] text-[#4aa8ff]" title={j.schedule}>
        {j.schedule}
      </span>
      <span className="text-ink">{j.lastRun ? monthDayTime(j.lastRun.startedAt) : '—'}</span>
      <span className="text-ink">{j.nextRun ? relative(j.nextRun, now) : j.schedule === '@reboot' ? t('At startup') : '—'}</span>
      <span className="flex items-center gap-[0.35rem]">
        <span className={`h-[0.7rem] w-[0.7rem] rounded-full ${j.enabled ? 'bg-green' : 'bg-red'}`} />
        <span className={`rounded-[0.25rem] border px-[0.35rem] text-[0.7rem] ${j.enabled ? 'border-green/40 bg-green/10 text-green' : 'border-red/50 bg-red/15 text-[#ff8a9a]'}`}>{j.enabled ? t('Enabled') : t('Disabled')}</span>
      </span>
      <span className="flex justify-end gap-[0.35rem] pr-[0.4rem]">
        <button type="button" aria-label={t('Run {name} now', { name: j.name })} title={t('Run now')} disabled={!canRun || (!j.managed && j.user !== 'root')} onClick={() => onAction('run')} className={`${iconBtn} border-green/30 bg-green/10 text-green hover:bg-green/20`}>
          <Play className="h-[0.85rem] w-[0.85rem]" fill="currentColor" />
        </button>
        <button
          type="button"
          aria-label={j.enabled ? t('Disable {name}', { name: j.name }) : t('Enable {name}', { name: j.name })}
          title={j.managed ? (j.enabled ? t('Disable') : t('Enable')) : t('Defined in {source} — duplicate it to manage it here', { source: j.source })}
          disabled={!editable}
          onClick={() => onAction('toggle')}
          className={`${iconBtn} ${j.enabled ? 'border-amber/40 bg-amber/10 text-amber hover:bg-amber/20' : 'border-green/40 bg-green/10 text-green hover:bg-green/20'}`}
        >
          <Power className="h-[0.8rem] w-[0.8rem]" />
        </button>
        <button type="button" aria-label={t('Edit {name}', { name: j.name })} title={j.managed ? t('Edit') : t('Defined in {source} — duplicate it to manage it here', { source: j.source })} disabled={!editable} onClick={() => onAction('edit')} className={`${iconBtn} border-brand/60 bg-brand/15 text-white hover:bg-brand/25`}>
          <Pencil className="h-[0.8rem] w-[0.8rem]" />
        </button>
        <button type="button" aria-label={t('Duplicate {name}', { name: j.name })} title={t('Duplicate')} disabled={!canManage} onClick={() => onAction('duplicate')} className={`${iconBtn} border-brand/60 bg-brand/15 text-white hover:bg-brand/25`}>
          <Copy className="h-[0.8rem] w-[0.8rem]" />
        </button>
        <button type="button" aria-label={t('Delete {name}', { name: j.name })} title={t('Delete')} disabled={!editable} onClick={() => onAction('delete')} className={`${iconBtn} border-red/50 bg-[#5a1422] text-[#ff8a9a] hover:bg-[#7a1a2e]`}>
          <Trash2 className="h-[0.8rem] w-[0.8rem]" />
        </button>
      </span>
    </div>
  );
}
