// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { KernelInfo } from '@servix/types';
import { Layers, SlidersHorizontal, SquareArrowOutUpRight, SquarePen } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { StatusDot } from '@/features/server/settings/components/status-dot';
import { shortDate } from '@/features/server/settings/settings-format';
import { TuxIcon } from './tux-icon';
import { t as tr } from '@/lib/i18n';

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[10.8rem_minmax(0,1fr)] text-[0.78rem] leading-[1.18rem]">
      <span className="text-ink">{k}</span>
      <span className="truncate text-ink" title={v}>
        {v}
      </span>
    </div>
  );
}

/** The running kernel (version, build, parameters) or, on the second tab, what the hardware supports. */
export function KernelInfoCard({ info, onConfig, onModules, onLogs }: { info?: KernelInfo; onConfig: () => void; onModules: () => void; onLogs: () => void }) {
  const [tab, setTab] = useState<'kernel' | 'hardware'>('kernel');
  const hw = info?.hardware;
  return (
    <Panel icon={SlidersHorizontal} title={tr('Kernel Information')} className="[grid-area:info]">
      <div role="tablist" className="mx-[0.8rem] mt-[0.5rem] grid h-[2rem] shrink-0 grid-cols-2 overflow-hidden rounded-[0.35rem] border border-line-strong text-[0.78rem]">
        {(['kernel', 'hardware'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={tab === t ? 'bg-brand-deep text-white' : 'bg-[#071d39] text-ink hover:text-white'}>
            {t === 'kernel' ? tr('Current Kernel') : tr('Hardware Compatibility')}
          </button>
        ))}
      </div>
      {tab === 'kernel' ? (
        <>
          <div className="mx-[0.8rem] mt-[0.5rem] flex items-center gap-[1rem] border-b border-line-soft pb-[0.3rem]">
            <TuxIcon color="full" className="h-[3rem] w-[3rem] shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[1rem] font-semibold text-white">{info?.version ?? '—'}</p>
              <p className="truncate text-[0.78rem] text-ink">{info?.osName ?? ''}</p>
            </div>
            <StatusDot tone="green" className="self-start pt-[0.3rem] text-[0.8rem]">
              {tr('Running')}
            </StatusDot>
          </div>
          <div className="mx-[0.8rem] mt-[0.35rem] min-h-0 flex-1">
            <Row k="Architecture" v={info?.arch ?? '—'} />
            <Row k="Build Date" v={info?.buildDate ? shortDate(info.buildDate) : '—'} />
            <Row k="Compiler" v={info?.compiler ?? '—'} />
            <Row k="Boot Parameters" v={info?.bootParams || '(none)'} />
            <Row k="Modules Loaded" v={info ? String(info.modulesLoaded) : '—'} />
            <Row k="Kernel Features" v={info?.features.join(', ') ?? '—'} />
          </div>
        </>
      ) : (
        <div className="mx-[0.8rem] mt-[0.5rem] min-h-0 flex-1">
          <Row k="Processor" v={hw?.cpu ?? '—'} />
          {hw?.checks.map((c) => (
            <div key={c.label} className="grid grid-cols-1 lg:grid-cols-[10.8rem_minmax(0,1fr)] text-[0.78rem] leading-[1.28rem]">
              <span className="text-ink">{c.label}</span>
              <StatusDot tone={c.ok ? 'green' : 'gray'}>{c.value}</StatusDot>
            </div>
          ))}
          <Row k="Microcode" v={hw?.microcode ?? '—'} />
        </div>
      )}
      <div className="mx-[0.8rem] mt-[0.4rem] mb-[0.6rem] grid shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.6rem]">
        <Btn size="md" className="!h-[2.1rem] !text-[0.74rem]" onClick={onConfig} icon={<SquarePen className="h-[0.95rem] w-[0.95rem]" />}>
          {tr('View Kernel Config')}
        </Btn>
        <Btn size="md" className="!h-[2.1rem] !text-[0.74rem]" onClick={onModules} icon={<Layers className="h-[0.95rem] w-[0.95rem]" />}>
          {tr('View Modules')}
        </Btn>
        <Btn size="md" className="!h-[2.1rem] !text-[0.74rem]" onClick={onLogs} icon={<SquareArrowOutUpRight className="h-[0.95rem] w-[0.95rem]" />}>
          {tr('View Logs')}
        </Btn>
      </div>
    </Panel>
  );
}
