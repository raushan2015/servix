// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LogLevel, LogSource } from '@servix/types';
import { CalendarDays, Download, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '@/features/server/settings/components/btn';
import { RANGES, toLocalInput, type RangeId } from '../logs-format';
import { t } from '@/lib/i18n';

export interface LogFilterState {
  q: string;
  level: '' | LogLevel;
  source: string;
  range: RangeId;
  since: number | null;
  until: number | null;
  autoRefresh: boolean;
  timestamps: boolean;
  highlight: boolean;
  follow: boolean;
}

const select = 'h-[2.1rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.78rem] text-white';

function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-[0.55rem] text-[0.78rem] text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-[1rem] w-[1rem] accent-brand-deep" />
      {label}
    </label>
  );
}

/** Search, level, source, time range, the four view switches, and Export / Clear Filters / Delete Logs. */
export function LogFilters({ f, sources, allLabel, canDelete, onChange, onExport, onClear, onDelete }: { f: LogFilterState; sources: LogSource[]; allLabel: string | null; canDelete: boolean; onChange: (patch: Partial<LogFilterState>) => void; onExport: () => void; onClear: () => void; onDelete: () => void }) {
  // An open-ended range shows when the page was opened as its end.
  const [openedAt] = useState(() => Date.now());
  return (
    <div className="shrink-0 rounded-card border border-line bg-panel px-[0.6rem] py-[0.55rem]">
      <div className="flex items-center gap-[0.55rem]">
        <label className="flex h-[2.1rem] w-[18.4rem] max-lg:max-w-full items-center gap-[0.5rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem]">
          <Search className="h-[1rem] w-[1rem] text-ink-2" />
          <input value={f.q} onChange={(e) => onChange({ q: e.target.value })} placeholder={t('Search logs (e.g. error, docker, ssh, user...)')} aria-label={t('Search logs')} className="min-w-0 flex-1 bg-transparent text-[0.78rem] text-ink outline-none placeholder:text-ink-2" />
        </label>
        <select aria-label={t('Level')} value={f.level} onChange={(e) => onChange({ level: e.target.value as LogFilterState['level'] })} className={`${select} w-[7rem]`}>
          <option value="">{t('All Levels')}</option>
          <option value="critical">{t('Critical')}</option>
          <option value="error">{t('Error')}</option>
          <option value="warning">{t('Warning')}</option>
          <option value="info">{t('Info')}</option>
          <option value="debug">{t('Debug')}</option>
        </select>
        <select aria-label={t('Source')} value={f.source} onChange={(e) => onChange({ source: e.target.value })} className={`${select} w-[7.3rem]`}>
          {allLabel && <option value="">{allLabel}</option>}
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          aria-label={t('Time range')}
          value={f.range}
          onChange={(e) => {
            const range = e.target.value as RangeId;
            const span = RANGES.find((r) => r[0] === range)?.[2];
            onChange(range === 'custom' ? { range, since: f.since ?? Date.now() - 86_400_000, until: f.until ?? Date.now() } : { range, since: span ? Date.now() - span : null, until: null });
          }}
          className={`${select} w-[8.5rem]`}
        >
          {RANGES.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <div className="flex h-[2.1rem] min-w-0 flex-1 items-center gap-[0.5rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.78rem] text-white">
          <CalendarDays className="h-[0.95rem] w-[0.95rem] shrink-0 text-ink" />
          <input type="datetime-local" aria-label={t('From')} value={f.since ? toLocalInput(f.since) : ''} onChange={(e) => onChange({ range: 'custom', since: e.target.value ? Date.parse(e.target.value) : null })} className="min-w-0 flex-1 bg-transparent text-[0.76rem] text-white outline-none [color-scheme:dark]" />
          <span className="text-ink-2">~</span>
          <input type="datetime-local" aria-label={t('To')} value={toLocalInput(f.until ?? openedAt)} onChange={(e) => onChange({ range: 'custom', until: e.target.value ? Date.parse(e.target.value) : null })} className="min-w-0 flex-1 bg-transparent text-[0.76rem] text-white outline-none [color-scheme:dark]" />
        </div>
      </div>
      <div className="mt-[0.5rem] flex items-center gap-[1.6rem]">
        <span className="flex items-center gap-[0.6rem] text-[0.78rem] text-ink">
          <Toggle checked={f.autoRefresh} onChange={(v) => onChange({ autoRefresh: v })} label={t('Auto Refresh (5s)')} />
          {t('Auto Refresh (5s)')}
        </span>
        <Check checked={f.timestamps} onChange={(v) => onChange({ timestamps: v })} label={t('Show Timestamps')} />
        <Check checked={f.highlight} onChange={(v) => onChange({ highlight: v })} label={t('Highlight Errors')} />
        <span className="flex items-center gap-[0.6rem] text-[0.78rem] text-ink">
          <Toggle checked={f.follow} onChange={(v) => onChange({ follow: v })} label={t('Follow Latest Logs')} />
          {t('Follow Latest Logs')}
        </span>
        <span className="ml-auto flex gap-[0.5rem]">
          <Btn size="md" className="w-[7.7rem]" onClick={onExport} icon={<Download className="h-[0.95rem] w-[0.95rem]" />}>
            {t('Export Logs')}
          </Btn>
          <Btn size="md" className="w-[7.7rem]" onClick={onClear} icon={<RotateCcw className="h-[0.95rem] w-[0.95rem]" />}>
            {t('Clear Filters')}
          </Btn>
          <Btn variant="danger" size="md" className="w-[7.7rem]" disabled={!canDelete} title={canDelete ? undefined : t('This log cannot be deleted from here')} onClick={onDelete} icon={<Trash2 className="h-[0.95rem] w-[0.95rem]" />}>
            {t('Delete Logs')}
          </Btn>
        </span>
      </div>
    </div>
  );
}
