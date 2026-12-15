// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmDetail, VmIso } from '@servix/types';
import { X } from 'lucide-react';
import { STATE_LOOK } from '../../vm-format';
import { OsMark } from '../os-icon';
import { VmRowMenu, type VmRowAction } from '../vm-row-menu';
import { VmConsole } from './vm-console';
import { VmLogs } from './vm-logs';
import { VmOverview } from './vm-overview';
import { VmPowerBar, type PowerAction } from './vm-power-bar';
import { VmSettings } from './vm-settings';
import { VmSnapshots } from './vm-snapshots';
import { t as tr, tk } from '@/lib/i18n';

export type InspectorTab = 'overview' | 'console' | 'settings' | 'snapshots' | 'logs';
const TABS: [InspectorTab, string][] = [
  ['overview', tk('Overview')],
  ['console', tk('Console')],
  ['settings', tk('Settings')],
  ['snapshots', tk('Snapshots')],
  ['logs', tk('Logs')],
];

export function VmInspector({
  vm,
  isos,
  tab,
  onTab,
  now,
  busy,
  onClose,
  onPower,
  onMenu,
  onSnapshot,
}: {
  vm: VmDetail;
  isos: VmIso[];
  tab: InspectorTab;
  onTab: (t: InspectorTab) => void;
  now: number;
  busy: boolean;
  onClose: () => void;
  onPower: (a: PowerAction) => void;
  onMenu: (a: VmRowAction) => void;
  onSnapshot: (kind: 'revert' | 'delete', snapshot: string) => void;
}) {
  const [label, text, dot] = STATE_LOOK[vm.state] ?? STATE_LOOK.other!;
  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.8rem] pb-[0.7rem]">
      <header className="flex flex-nowrap items-start gap-[0.7rem]">
        <OsMark family={vm.osFamily} size="2.4rem" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-[0.7rem]">
            <span className="truncate text-[1.05rem] font-semibold text-white">{vm.name}</span>
            <span
              className={`inline-flex items-center gap-[0.3rem] rounded-[0.3rem] bg-current/10 px-[0.45rem] py-[0.05rem] text-[0.7rem] ${text}`}
            >
              <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${dot}`} /> {label}
            </span>
          </p>
          <p className="truncate text-[0.74rem] text-ink-2">{vm.description || vm.os}</p>
        </div>
        <VmRowMenu
          vm={vm}
          onAction={onMenu}
          className="flex h-[1.6rem] w-[1.6rem] items-center justify-center text-ink hover:text-white"
        />
        <button
          type="button"
          aria-label={tr('Close')}
          onClick={onClose}
          className="mt-[0.2rem] text-ink-2 hover:text-white"
        >
          <X className="h-[1.05rem] w-[1.05rem]" />
        </button>
      </header>
      <div
        role="tablist"
        className="mt-[0.75rem] grid grid-cols-5 gap-[0.15rem] rounded-[0.4rem] border border-line bg-panel-2/40"
      >
        {TABS.map(([id, l]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className={`h-[2rem] rounded-[0.35rem] text-[0.74rem] ${tab === id ? 'bg-brand/20 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:bg-white/5'}`}
          >
            {tr(l)}
          </button>
        ))}
      </div>
      <div className="mt-[0.7rem] flex min-h-0 flex-1 flex-col">
        {tab === 'overview' && <VmOverview vm={vm} now={now} />}
        {tab === 'console' && <VmConsole vm={vm} />}
        {tab === 'settings' && (
          <VmSettings key={vm.name} vm={vm} isos={isos} onEdit={() => onMenu('edit')} onDelete={() => onMenu('delete')} />
        )}
        {tab === 'snapshots' && (
          <VmSnapshots
            name={vm.name}
            now={now}
            onTake={() => onMenu('snapshot')}
            onRevert={(s) => onSnapshot('revert', s)}
            onDelete={(s) => onSnapshot('delete', s)}
          />
        )}
        {tab === 'logs' && <VmLogs name={vm.name} />}
      </div>
      <div className="mt-[0.6rem]">
        <VmPowerBar vm={vm} busy={busy} onAction={onPower} />
      </div>
    </section>
  );
}
