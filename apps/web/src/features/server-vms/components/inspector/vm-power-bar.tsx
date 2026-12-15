// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmItem } from '@servix/types';
import { ChevronDown, MonitorPlay, Power, RotateCw } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { isPaused, isRunning } from '../../vm-format';
import { t } from '@/lib/i18n';

export type PowerAction =
  'start' | 'suspend' | 'resume' | 'force-off' | 'reboot' | 'shutdown' | 'console';

/** Power ▾ · Restart · Shutdown · Open Console. */
export function VmPowerBar({
  vm,
  busy,
  onAction,
}: {
  vm: VmItem;
  busy: boolean;
  onAction: (a: PowerAction) => void;
}) {
  const on = isRunning(vm);
  const paused = isPaused(vm);
  const menu: [PowerAction, string, boolean][] = [
    ['start', 'Start', !on && !paused],
    ['suspend', 'Pause', on],
    ['resume', 'Resume', paused],
    ['force-off', 'Force off…', on || paused],
  ];
  const btn =
    'flex h-[2.2rem] items-center justify-center gap-[0.45rem] rounded-[0.4rem] border border-line-strong text-[0.78rem] text-ink hover:border-brand/60 disabled:opacity-50';
  return (
    <div className="grid grid-cols-2 gap-[0.5rem] lg:grid-cols-[1fr_1fr_1.1fr_1.4fr]">
      <MenuButton
        up
        align="left"
        label={t('Power')}
        disabled={busy}
        trigger={
          <>
            {t('Power')} <ChevronDown className="h-[0.8rem] w-[0.8rem]" />
          </>
        }
        className={`${btn} w-full`}
        menuClassName="w-[9rem]"
      >
        {(close) =>
          menu
            .filter(([, , show]) => show)
            .map(([a, label]) => (
              <button
                key={a}
                role="menuitem"
                type="button"
                onClick={() => {
                  close();
                  onAction(a);
                }}
                className={`${menuItem} ${a === 'force-off' ? 'text-red' : ''}`}
              >
                {label}
              </button>
            ))
        }
      </MenuButton>
      <button
        type="button"
        disabled={busy || !on}
        onClick={() => onAction('reboot')}
        className={btn}
      >
        <RotateCw className="h-[0.85rem] w-[0.85rem]" /> {t('Restart')}
      </button>
      <button
        type="button"
        disabled={busy || !on}
        onClick={() => onAction('shutdown')}
        className={btn}
      >
        <Power className="h-[0.85rem] w-[0.85rem]" /> {t('Shutdown')}
      </button>
      <button
        type="button"
        disabled={!on}
        onClick={() => onAction('console')}
        className="flex h-[2.2rem] items-center justify-center gap-[0.45rem] rounded-[0.4rem] bg-brand-deep text-[0.78rem] font-medium text-white shadow-[0_0_1rem_rgba(30,107,255,0.35)] hover:bg-brand disabled:opacity-50"
      >
        <MonitorPlay className="h-[0.9rem] w-[0.9rem]" /> {t('Open Console')}
      </button>
    </div>
  );
}
