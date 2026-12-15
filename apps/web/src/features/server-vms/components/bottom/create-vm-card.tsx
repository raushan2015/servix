// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmIso, VmTemplate } from '@servix/types';
import { Disc3, Layers, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { size } from '../../vm-format';
import { OsTile } from '../os-icon';
import { t as tr } from '@/lib/i18n';

type Tab = 'template' | 'iso' | 'custom';
export type CreateStart =
  | { source: 'template'; template: string }
  | { source: 'iso'; isoPath: string }
  | { source: 'custom' };

/** Create New Virtual Machine: From Template / From ISO / Custom. */
export function CreateVmCard({
  templates,
  isos,
  onCreate,
}: {
  templates: VmTemplate[];
  isos: VmIso[];
  onCreate: (s: CreateStart) => void;
}) {
  const [tab, setTab] = useState<Tab>('template');
  const create =
    'h-[1.75rem] rounded-[0.3rem] bg-brand-deep px-[1rem] text-[0.74rem] text-white hover:bg-brand';
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] py-[0.7rem]">
      <header className="mb-[0.55rem] flex items-center gap-[0.6rem]">
        <Layers className="h-[1.1rem] w-[1.1rem] text-ink" />
        <h2 className="text-[0.95rem] font-semibold text-white">{tr('Create New Virtual Machine')}</h2>
      </header>
      <div role="tablist" className="mb-[0.3rem] grid w-[16.2rem] max-lg:max-w-full grid-cols-3 border-b border-line">
        {(
          [
            ['template', 'From Template'],
            ['iso', 'From ISO'],
            ['custom', 'Custom'],
          ] as [Tab, string][]
        ).map(([id, l]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-[1.8rem] text-[0.72rem] ${tab === id ? 'rounded-t-[0.3rem] bg-brand/20 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:bg-white/5'}`}
          >
            {l}
          </button>
        ))}
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-line-soft overflow-y-auto scrollbar-thin">
        {tab === 'template' &&
          templates.map((t) => (
            <li key={t.key} className="flex items-center gap-[0.6rem] py-[0.28rem]">
              <OsTile family={t.osFamily} size="1.6rem" />
              <span className="min-w-0 flex-1 leading-[0.9rem]">
                <span className="block truncate text-[0.74rem] text-white">{t.name}</span>
                <span className="block truncate text-[0.62rem] text-ink-2">{t.description}</span>
              </span>
              <button
                type="button"
                onClick={() => onCreate({ source: 'template', template: t.key })}
                className={create}
              >
                {tr('Create')}
              </button>
            </li>
          ))}
        {tab === 'iso' &&
          isos.map((i) => (
            <li key={i.path} className="flex items-center gap-[0.6rem] py-[0.35rem]">
              <Disc3 className="h-[1.3rem] w-[1.3rem] shrink-0 text-brand-2" />
              <span className="min-w-0 flex-1 leading-[0.9rem]">
                <span className="block truncate text-[0.74rem] text-white">{i.name}</span>
                <span className="block truncate text-[0.62rem] text-ink-2">
                  {i.pool} · {size(i.size)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onCreate({ source: 'iso', isoPath: i.path })}
                className={create}
              >
                {tr('Create')}
              </button>
            </li>
          ))}
        {tab === 'iso' && !isos.length && (
          <li className="py-[1.2rem] text-center text-[0.76rem] text-ink-2">
            {tr('No ISOs on the server yet — download one under ISOs.')}
          </li>
        )}
        {tab === 'custom' && (
          <li className="flex flex-col items-start gap-[0.6rem] py-[0.8rem] text-[0.76rem] text-ink-2">
            <Settings2 className="h-[1.3rem] w-[1.3rem] text-brand-2" />
            {tr('Pick the ISO, vCPUs, memory, disk size, storage location and network yourself, or boot an existing disk image.')}
            <button type="button" onClick={() => onCreate({ source: 'custom' })} className={create}>
              {tr('Configure VM')}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
