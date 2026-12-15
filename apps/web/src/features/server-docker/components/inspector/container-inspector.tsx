// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerDetail } from '@servix/types';
import { X } from 'lucide-react';
import { STATE_LOOK } from '../../docker-format';
import { ContainerRowMenu, type RowAction } from '../container-row-menu';
import { ImageIcon } from '../image-icon';
import { InspectorFiles } from './inspector-files';
import { InspectorInspect } from './inspector-inspect';
import { InspectorLogs } from './inspector-logs';
import { InspectorTerminal } from './inspector-terminal';
import { InspectorOverview } from './inspector-overview';
import { t as tr, tk } from '@/lib/i18n';

export type InspectorTab = 'overview' | 'logs' | 'inspect' | 'terminal' | 'files';
const TABS: [InspectorTab, string][] = [
  ['overview', tk('Overview')],
  ['logs', tk('Logs')],
  ['inspect', tk('Inspect')],
  ['terminal', tk('Terminal')],
  ['files', tk('Files')],
];

export function ContainerInspector({ c, tab, onTab, onMenu, onClose, now }: { c: ContainerDetail; tab: InspectorTab; onTab: (t: InspectorTab) => void; onMenu: (a: RowAction) => void; onClose: () => void; now: number }) {
  const [label, text, dot] = STATE_LOOK[c.state] ?? ['Unknown', 'text-ink-2', 'bg-subtle'];
  const running = c.state === 'running';
  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.8rem] pb-[0.7rem]">
      <header className="flex flex-nowrap items-start gap-[0.7rem]">
        <ImageIcon image={c.image} size="2.6rem" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-nowrap items-center gap-[0.6rem]">
            <span className="truncate text-[1.05rem] font-semibold text-white">{c.name}</span>
            <span className={`inline-flex items-center gap-[0.3rem] rounded-[0.3rem] border border-current/30 px-[0.4rem] text-[0.66rem] ${text}`}>
              <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${dot}`} /> {label}
            </span>
          </p>
          <p className="truncate text-[0.72rem] text-ink-2">
            {c.description} • {c.image}
          </p>
        </div>
        <ContainerRowMenu c={c} onAction={onMenu} className="flex h-[1.4rem] w-[1.4rem] items-center justify-center text-ink hover:text-white" />
        <button type="button" aria-label={tr('Close')} onClick={onClose} className="text-ink-2 hover:text-white">
          <X className="h-[1.05rem] w-[1.05rem]" />
        </button>
      </header>
      <div role="tablist" className="mt-[0.7rem] grid grid-cols-5 border-b border-line">
        {TABS.map(([id, l]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)} className={`h-[2rem] text-[0.74rem] ${tab === id ? 'rounded-t-[0.35rem] bg-brand/15 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:bg-white/5'}`}>
            {tr(l)}
          </button>
        ))}
      </div>
      <div className="mt-[0.6rem] flex min-h-0 flex-1 flex-col">
        {tab === 'overview' && <InspectorOverview c={c} now={now} />}
        {tab === 'logs' && <InspectorLogs id={c.id} />}
        {tab === 'inspect' && <InspectorInspect id={c.id} />}
        {tab === 'terminal' && (running ? <InspectorTerminal c={c} /> : <p className="text-[0.8rem] text-ink-2">{tr('Start the container to open a terminal in it.')}</p>)}
        {tab === 'files' && (running ? <InspectorFiles id={c.id} name={c.name} /> : <p className="text-[0.8rem] text-ink-2">{tr('Start the container to browse its files.')}</p>)}
      </div>
    </section>
  );
}
