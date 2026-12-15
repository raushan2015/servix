// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { RefreshCw, Search, Trash2 } from 'lucide-react';
import type { Ref } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '@/features/server/settings/components/btn';
import { KIND_OPTIONS, STATE_OPTIONS, type KindFilter, type ProcessFilter, type StateFilter } from '../process-filters';
import { t } from '@/lib/i18n';

const select = 'h-[2.1rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.78rem] text-white';

/** Search, user/state/kind filters, "my processes", Refresh and bulk Terminate. */
export function ProcessFiltersBar({ f, users, selected, canManage, refreshing, searchRef, onChange, onRefresh, onTerminate }: { f: ProcessFilter; users: string[]; selected: number; canManage: boolean; refreshing: boolean; searchRef: Ref<HTMLInputElement>; onChange: (f: ProcessFilter) => void; onRefresh: () => void; onTerminate: () => void }) {
  return (
    <div className="flex h-[3rem] shrink-0 items-center gap-[0.55rem] rounded-card border border-line bg-panel px-[0.6rem]">
      <label className="flex h-[2.1rem] w-[19rem] max-lg:max-w-full items-center gap-[0.5rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem]">
        <Search className="h-[1rem] w-[1rem] text-ink-2" />
        <input ref={searchRef} value={f.q} onChange={(e) => onChange({ ...f, q: e.target.value })} placeholder={t('Search processes (name, PID, user, command...)')} aria-label={t('Search processes')} className="min-w-0 flex-1 bg-transparent text-[0.78rem] text-ink outline-none placeholder:text-ink-2" />
      </label>
      <select aria-label={t('User')} value={f.user} onChange={(e) => onChange({ ...f, user: e.target.value })} className={`${select} w-[6.3rem]`}>
        <option value="">{t('All Users')}</option>
        {users.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
      <select aria-label={t('State')} value={f.state} onChange={(e) => onChange({ ...f, state: e.target.value as StateFilter })} className={`${select} w-[6.5rem]`}>
        {STATE_OPTIONS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <select aria-label={t('Process kind')} value={f.kind} onChange={(e) => onChange({ ...f, kind: e.target.value as KindFilter })} className={`${select} w-[7.5rem]`}>
        {KIND_OPTIONS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <span className="ml-[0.5rem] flex items-center gap-[0.6rem] text-[0.78rem] whitespace-nowrap text-ink" title={t('Processes of root and login users (hides kernel threads and service accounts)')}>
        <Toggle checked={f.mine} onChange={(v) => onChange({ ...f, mine: v })} label={t('Show only my processes')} />
        {t('Show only my processes')}
      </span>
      <Btn variant="primary" size="md" className="ml-auto w-[5.8rem]" onClick={onRefresh} icon={<RefreshCw className={`h-[1rem] w-[1rem] ${refreshing ? 'animate-spin' : ''}`} />}>
        {t('Refresh')}
      </Btn>
      <Btn variant="danger" size="md" className="w-[6.5rem]" disabled={!selected || !canManage} title={selected ? t('Terminate {selected} selected', { selected }) : t('Select processes to terminate')} onClick={onTerminate} icon={<Trash2 className="h-[0.95rem] w-[0.95rem]" />}>
        {t('Terminate')}{selected ? ` (${selected})` : ''}
      </Btn>
    </div>
  );
}
