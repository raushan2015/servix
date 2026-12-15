// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostService, HostServiceDetail, InitSystem } from '@servix/types';
import { FileCog, Play, RotateCw, Square, SquareCheck, UserCog } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { Badge, StatusDot } from '../../components/status-dot';
import { STATE } from '../services-format';
import { ConfigTab } from './details/config-tab';
import { DepsTab } from './details/deps-tab';
import { LogsTab } from './details/logs-tab';
import { OverviewTab } from './details/overview-tab';
import { t as tr, tk } from '@/lib/i18n';

type Tab = 'overview' | 'config' | 'logs' | 'deps';
const TABS: [Tab, string][] = [
  ['overview', tk('Overview')],
  ['config', tk('Configuration')],
  ['logs', tk('Logs')],
  ['deps', tk('Dependencies')],
];

/** Service Details: the selected service, four tabs, Start / Stop / Restart / Reload. */
export function ServiceDetailsCard({
  s,
  d,
  init,
  loading,
  busy,
  canManage,
  onAction,
  onEdit,
  onLogs,
  onPick,
}: {
  s: HostService | null;
  d: HostServiceDetail | undefined;
  init: InitSystem | null;
  loading: boolean;
  busy: boolean;
  canManage: boolean;
  onAction: (a: 'start' | 'stop' | 'restart' | 'reload') => void;
  onEdit: () => void;
  onLogs: () => void;
  onPick: (unit: string) => void;
}) {
  const [tab, setTab] = useState<Tab>('overview');
  const synced: HostServiceDetail | undefined =
    d && s
      ? {
          ...d,
          state: s.state,
          sub: s.sub,
          startup: s.startup,
          ...(s.state !== 'running' && {
            activeSince: null,
            mainPid: null,
            memoryBytes: null,
            cpuPct: null,
            tasks: null,
          }),
        }
      : d;
  const cur = synced ?? s;
  const running = cur?.state === 'running';
  const kind = !cur ? '' : cur.custom ? 'custom service' : cur.protected ? 'core service' : 'system service';
  return (
    <Panel icon={UserCog} title={tr('Service Details')} subtitle={tr('Detailed information and control for the selected service.')} tight actions={cur && <StatusDot tone={STATE[cur.state][1]} className="text-[0.74rem]">{STATE[cur.state][0]}</StatusDot>}>
      {!cur ? (
        <p className="px-[0.8rem] py-[1rem] text-[0.78rem] text-ink-2">{tr('Select a service in the list.')}</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-[0.7rem] pt-[0.55rem] pb-[0.6rem]">
          <div className="flex shrink-0 items-center gap-[0.6rem]">
            <span className="flex h-[2.3rem] w-[2.3rem] shrink-0 items-center justify-center rounded-[0.35rem] bg-white/90 text-[#0a1f3f]">
              <FileCog className="h-[1.45rem] w-[1.45rem]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.92rem] font-semibold text-white" title={cur.unit}>
                {init === 'systemd' ? cur.unit : cur.name}
              </p>
              <p className="truncate text-[0.72rem] text-ink-2">{cur.description || (init === 'systemd' ? '' : cur.unit)}</p>
            </div>
            <Badge tone="gray">{kind}</Badge>
          </div>
          <div role="tablist" className="mt-[0.5rem] grid shrink-0 grid-cols-4 overflow-hidden rounded-[0.3rem] border border-line-strong">
            {TABS.map(([t, label]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`h-[1.85rem] border-r border-line-strong text-[0.74rem] last:border-r-0 ${tab === t ? 'bg-brand-deep text-white' : 'bg-[#071d39] text-ink hover:text-white'}`}>
                {tr(label)}
              </button>
            ))}
          </div>
          <div className="mt-[0.55rem] flex min-h-0 flex-1 flex-col">
            {tab === 'logs' ? (
              <LogsTab name={cur.name} onOpen={onLogs} />
            ) : !synced ? (
              <p className="text-[0.74rem] text-ink-2">{loading ? tr('Loading…') : tr('Details unavailable.')}</p>
            ) : tab === 'overview' ? (
              <OverviewTab d={synced} />
            ) : tab === 'config' ? (
              <ConfigTab d={synced} systemd={init === 'systemd'} canManage={canManage} onEdit={onEdit} />
            ) : (
              <DepsTab d={synced} onPick={onPick} />
            )}
          </div>
          <div className="mt-[0.55rem] grid shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.45rem]">
            <Btn size="md" variant="success" disabled={!canManage || busy || running} onClick={() => onAction('start')} icon={<Play className="h-[0.85rem] w-[0.85rem]" />}>
              {tr('Start')}
            </Btn>
            <Btn size="md" variant="danger" disabled={!canManage || busy || !running || cur.protected} title={cur.protected ? tr('Keeps the server or Servix running') : undefined} onClick={() => onAction('stop')} icon={<Square className="h-[0.8rem] w-[0.8rem]" />}>
              {tr('Stop')}
            </Btn>
            <Btn size="md" variant="primary" disabled={!canManage || busy || cur.protected} title={cur.protected ? tr('Keeps the server or Servix running') : undefined} onClick={() => onAction('restart')} icon={<RotateCw className="h-[0.85rem] w-[0.85rem]" />}>
              {tr('Restart')}
            </Btn>
            <Btn size="md" disabled={!canManage || busy || !running || (!!d && init === 'systemd' && !d.canReload)} title={d && init === 'systemd' && !d.canReload ? tr('This service has no reload action') : tr('Re-read configuration without stopping')} onClick={() => onAction('reload')} icon={<SquareCheck className="h-[0.85rem] w-[0.85rem]" />}>
              {tr('Reload')}
            </Btn>
          </div>
        </div>
      )}
    </Panel>
  );
}
