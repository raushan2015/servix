// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostProcess, ProcessSignal } from '@servix/types';
import { ChevronDown, FileText, ScrollText, SquareTerminal, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { useProcessDetail, useProcessEnv, useProcessFiles, useProcessSockets } from '../api/queries';
import { ChildrenTab } from './details/children-tab';
import { EnvironmentTab } from './details/environment-tab';
import { NetworkTab } from './details/network-tab';
import { OpenFilesTab } from './details/open-files-tab';
import { OverviewTab } from './details/overview-tab';
import { t as tr, tk } from '@/lib/i18n';

type Tab = 'overview' | 'env' | 'files' | 'network' | 'children';
const TABS: [Tab, string][] = [
  ['overview', tk('Overview')],
  ['env', tk('Environment')],
  ['files', tk('Open Files')],
  ['network', tk('Network')],
  ['children', tk('Children')],
];
const SIGNALS: [ProcessSignal, string][] = [
  ['HUP', tk('SIGHUP — reload')],
  ['INT', tk('SIGINT — interrupt')],
  ['QUIT', tk('SIGQUIT — quit')],
  ['TERM', tk('SIGTERM — terminate')],
  ['KILL', tk('SIGKILL — kill')],
  ['STOP', tk('SIGSTOP — pause')],
  ['CONT', tk('SIGCONT — continue')],
  ['USR1', 'SIGUSR1'],
  ['USR2', 'SIGUSR2'],
];

/** Tabs about the selected process, and Open in Terminal / View Logs / Send Signal / Terminate. */
export function ProcessDetailsCard({ pid, all, cores, memTotal, canManage, onSelect, onTerminal, onLogs, onSignal }: { pid: number | null; all: HostProcess[]; cores: number; memTotal: number; canManage: boolean; onSelect: (pid: number) => void; onTerminal: () => void; onLogs: (p: { name: string; unit: string | null }) => void; onSignal: (p: HostProcess, s: ProcessSignal) => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  const detail = useProcessDetail(pid);
  const env = useProcessEnv(pid, tab === 'env' && canManage);
  const files = useProcessFiles(pid, tab === 'files');
  const sockets = useProcessSockets(pid, tab === 'network');
  const p = detail.data?.pid === pid ? detail.data : undefined;
  const locked = !p || !canManage || p.kernelThread || p.pid <= 2;
  return (
    <Panel icon={FileText} title={tr('Process Details')} subtitle={tr('Detailed information about the selected process.')} className="min-h-0">
      <div role="tablist" className="mx-[0.55rem] mt-[0.45rem] grid h-[2rem] shrink-0 grid-cols-1 lg:grid-cols-[1.15fr_1fr_1fr_0.95fr_0.95fr] overflow-hidden rounded-[0.35rem] border border-line-strong text-[0.74rem]">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`border-r border-line-strong last:border-0 ${tab === t ? 'bg-brand-deep text-white' : 'bg-[#071d39] text-ink hover:text-white'}`}>
            {tr(label)}
          </button>
        ))}
      </div>
      <div className="scrollbar-thin mx-[0.7rem] mt-[0.55rem] min-h-0 flex-1 overflow-y-auto">
        {pid == null && <p className="text-[0.78rem] text-ink-2">{tr('Select a process in the list.')}</p>}
        {pid != null && !p && (detail.error ? <p className="text-[0.78rem] text-ink-2">{tr('This process has exited.')}</p> : <p className="text-[0.78rem] text-ink-2">{tr('Loading…')}</p>)}
        {p && tab === 'overview' && <OverviewTab p={p} cores={cores} memTotal={memTotal} onSelect={onSelect} />}
        {p && tab === 'env' && <EnvironmentTab vars={env.data} loading={env.isLoading} error={!canManage ? 'Only the server owner can see environment variables.' : env.error?.message} />}
        {p && tab === 'files' && <OpenFilesTab files={files.data} loading={files.isLoading} error={files.error?.message} />}
        {p && tab === 'network' && <NetworkTab sockets={sockets.data} loading={sockets.isLoading} error={sockets.error?.message} />}
        {p && tab === 'children' && <ChildrenTab kids={all.filter((c) => c.ppid === p.pid)} onSelect={onSelect} />}
      </div>
      <div className="mx-[0.55rem] mt-[0.5rem] mb-[0.55rem] grid shrink-0 grid-cols-1 lg:grid-cols-[1.25fr_0.85fr_0.95fr_0.85fr] gap-[0.45rem]">
        <Btn variant="primary" size="md" className="!h-[2.2rem] !px-[0.4rem] !text-[0.72rem]" disabled={!canManage} onClick={onTerminal} icon={<SquareTerminal className="h-[0.95rem] w-[0.95rem]" />}>
          {tr('Open in Terminal')}
        </Btn>
        <Btn variant="primary" size="md" className="!h-[2.2rem] !px-[0.4rem] !text-[0.72rem]" disabled={!p} onClick={() => p && onLogs({ name: p.name, unit: p.unit })} icon={<ScrollText className="h-[0.95rem] w-[0.95rem]" />}>
          {tr('View Logs')}
        </Btn>
        <MenuButton
          label={tr('Send signal')}
          align="right"
          className="flex h-[2.2rem] w-full items-center justify-center gap-[0.35rem] rounded-[0.35rem] border border-brand-deep bg-brand-deep px-[0.4rem] text-[0.7rem] leading-[0.8rem] font-medium text-white hover:bg-brand disabled:opacity-45"
          trigger={
            <>
              <Zap className="h-[0.95rem] w-[0.95rem]" />
              <span className="text-left">
                {tr('Send')}
                <br />
                {tr('Signal')}
              </span>
              <ChevronDown className="ml-[0.2rem] h-[0.9rem] w-[0.9rem] border-l border-white/30 pl-[0.15rem]" />
            </>
          }
        >
          {(close) =>
            SIGNALS.map(([s, label]) => (
              <button key={s} type="button" role="menuitem" disabled={locked} className={`${menuItem} ${s === 'KILL' ? 'text-red' : ''}`} onClick={() => (close(), p && onSignal(p, s))}>
                {tr(label)}
              </button>
            ))
          }
        </MenuButton>
        <Btn variant="danger" size="md" className="!h-[2.2rem] !px-[0.4rem] !text-[0.72rem]" disabled={locked} onClick={() => p && onSignal(p, 'TERM')} icon={<Trash2 className="h-[0.95rem] w-[0.95rem]" />}>
          {tr('Terminate')}
        </Btn>
      </div>
    </Panel>
  );
}
