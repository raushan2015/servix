// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmItem } from '@servix/types';
import { MonitorPlay, Play, Square } from 'lucide-react';
import { isPaused, isRunning } from '../vm-format';
import { VmRowMenu, type VmRowAction } from './vm-row-menu';
import { t } from '@/lib/i18n';

export type VmPrimary = 'start' | 'resume' | 'shutdown' | 'console';

/** Console-or-start, stop and ⋮ — the Actions cell of a VM. */
export function VmActions({
  vm,
  busy,
  onPrimary,
  onAction,
}: {
  vm: VmItem;
  busy: boolean;
  onPrimary: (a: VmPrimary) => void;
  onAction: (a: VmRowAction) => void;
}) {
  const on = isRunning(vm);
  const btn =
    'flex h-[1.75rem] w-[1.75rem] items-center justify-center rounded-[0.3rem] border disabled:opacity-50';
  return (
    <span className="flex shrink-0 flex-nowrap items-center justify-center gap-[0.35rem]">
      {on ? (
        <button
          type="button"
          aria-label={t('Console of {name}', { name: vm.name })}
          onClick={() => onPrimary('console')}
          className={`${btn} border-line-strong text-white hover:border-brand/60`}
        >
          <MonitorPlay className="h-[0.9rem] w-[0.9rem]" />
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          aria-label={isPaused(vm) ? t('Resume {name}', { name: vm.name }) : t('Start {name}', { name: vm.name })}
          onClick={() => onPrimary(isPaused(vm) ? 'resume' : 'start')}
          className={`${btn} border-brand/50 bg-brand/10 text-white hover:bg-brand/25`}
        >
          <Play className="h-[0.8rem] w-[0.8rem] fill-white" />
        </button>
      )}
      <button
        type="button"
        disabled={busy || !on}
        aria-label={t('Shut down {name}', { name: vm.name })}
        onClick={() => onPrimary('shutdown')}
        className={`${btn} border-red/40 bg-red/10 text-red`}
      >
        <Square className="h-[0.75rem] w-[0.75rem] fill-red" />
      </button>
      <VmRowMenu vm={vm} onAction={onAction} />
    </span>
  );
}
