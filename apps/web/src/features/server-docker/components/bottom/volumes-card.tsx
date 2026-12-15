// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VolumeItem } from '@servix/types';
import { HardDrive, Plus, Trash2 } from 'lucide-react';
import { size } from '../../docker-format';
import { t } from '@/lib/i18n';

export function VolumesCard({ items, onCreate, onRemove }: { items: VolumeItem[]; onCreate: () => void; onRemove: (v: VolumeItem) => void }) {
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.65rem]">
      <header className="flex items-center gap-[0.6rem]">
        <HardDrive className="h-[1.2rem] w-[1.2rem] text-brand-2" />
        <h2 className="text-[0.95rem] font-semibold text-white">{t('Volumes ({length})', { length: items.length })}</h2>
        <button type="button" onClick={onCreate} className="ml-auto flex h-[1.8rem] items-center gap-[0.35rem] rounded-[0.3rem] bg-brand-deep px-[0.8rem] text-[0.72rem] text-white hover:bg-brand">
          <Plus className="h-[0.85rem] w-[0.85rem]" /> {t('Create Volume')}
        </button>
      </header>
      <div className="mt-[0.45rem] grid grid-cols-[minmax(0,1.3fr)_3.4rem_4rem_minmax(0,1.2fr)_1.2rem] max-lg:min-w-[24rem] gap-x-[0.4rem] border-b border-line pb-[0.25rem] text-[0.64rem] text-muted uppercase">
        <span>{t('Name')}</span>
        <span>{t('Driver')}</span>
        <span>{t('Size')}</span>
        <span>{t('Mounted at')}</span>
        <span />
      </div>
      <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-[0.4rem] max-lg:max-h-[19rem]">
        {items.map((v) => (
          <li key={v.name} className="grid h-[1.55rem] grid-cols-[minmax(0,1.3fr)_3.4rem_4rem_minmax(0,1.2fr)_1.2rem] max-lg:min-w-[24rem] items-center gap-x-[0.4rem] text-[0.72rem]">
            <span className="truncate text-white" title={v.name}>
              {v.name}
            </span>
            <span className="text-ink-2">{v.driver}</span>
            <span className="text-ink">{v.size == null ? '—' : size(v.size, 0)}</span>
            <span className="truncate font-mono text-[0.66rem] text-ink-2">{v.usedBy[0]?.destination ?? 'unused'}</span>
            <button type="button" aria-label={t('Remove volume {name}', { name: v.name })} disabled={v.usedBy.length > 0} title={v.usedBy.length ? t('In use') : t('Remove volume')} onClick={() => onRemove(v)} className="text-ink-2 hover:text-red disabled:opacity-30">
              <Trash2 className="h-[0.8rem] w-[0.8rem]" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
