// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePool } from '@servix/types';
import { Database, HardDrive, Plus } from 'lucide-react';
import { pct, size } from '../../vm-format';
import { t } from '@/lib/i18n';

const COLORS = ['#22c55e', '#a855f7', '#1e8bff', '#f59e0b'];

/** Pools with capacity bars; Add Storage opens the pool dialog. */
export function StoragePoolsCard({
  pools,
  onAdd,
  onOpen,
}: {
  pools: StoragePool[];
  onAdd: () => void;
  onOpen: () => void;
}) {
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] py-[0.7rem]">
      <header className="mb-[0.5rem] flex items-center gap-[0.5rem]">
        <Database className="h-[1.1rem] w-[1.1rem] text-ink" />
        <button
          type="button"
          onClick={onOpen}
          className="mr-auto text-[0.95rem] font-semibold whitespace-nowrap text-white hover:text-brand-2"
        >
          {t('Storage Locations')}
        </button>
        <button
          type="button"
          onClick={onAdd}
          className="flex h-[1.9rem] items-center gap-[0.3rem] rounded-[0.35rem] bg-brand-deep px-[0.6rem] text-[0.72rem] whitespace-nowrap text-white hover:bg-brand"
        >
          <Plus className="h-[0.85rem] w-[0.85rem]" /> {t('Add Storage')}
        </button>
      </header>
      <ul className="min-h-0 flex-1 divide-y divide-line-soft overflow-hidden">
        {pools.slice(0, 4).map((p, i) => {
          const used = p.capacity - p.available;
          const v = pct(used, p.capacity);
          return (
            <li key={p.name} className="flex items-center gap-[0.7rem] py-[0.45rem]">
              <span className="flex h-[2.2rem] w-[2.2rem] shrink-0 items-center justify-center rounded-[0.4rem] border border-line-strong bg-panel-2">
                <HardDrive className="h-[1rem] w-[1rem] text-ink" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.8rem] text-white">
                  {p.name}{' '}
                  {p.state !== 'active' && (
                    <span className="text-[0.66rem] text-amber">({p.state})</span>
                  )}
                </span>
                <span className="block text-[0.68rem] text-ink-2">
                  {size(used)} / {size(p.capacity)} ({v}%)
                </span>
                <span className="mt-[0.25rem] block h-[0.35rem] rounded-full bg-[#1d2f4a]">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${v}%`, background: COLORS[i % COLORS.length] }}
                  />
                </span>
              </span>
            </li>
          );
        })}
        {!pools.length && (
          <li className="py-[1.5rem] text-center text-[0.78rem] text-ink-2">
            {t('No storage locations yet.')}
          </li>
        )}
      </ul>
    </section>
  );
}
