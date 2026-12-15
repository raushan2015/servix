// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostProcess } from '@servix/types';
import { MoreHorizontal } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type ProcessAction = 'details' | 'TERM' | 'KILL' | 'STOP' | 'CONT' | 'renice' | 'logs';

export function ProcessRowMenu({ p, canManage, onAction }: { p: HostProcess; canManage: boolean; onAction: (a: ProcessAction) => void }) {
  const locked = !canManage || p.kernelThread || p.pid <= 2;
  const items: [ProcessAction, string, boolean, string?][] = [
    ['details', 'Details', true],
    ['logs', 'View logs', true],
    ['TERM', 'Terminate (SIGTERM)', !locked],
    ['KILL', 'Kill (SIGKILL)', !locked, 'text-red'],
    [p.state === 'T' ? 'CONT' : 'STOP', p.state === 'T' ? 'Continue (SIGCONT)' : 'Pause (SIGSTOP)', !locked],
    ['renice', 'Change priority…', !locked],
  ];
  return (
    <MenuButton label={t('Actions for {name} ({pid})', { name: p.name, pid: p.pid })} trigger={<MoreHorizontal className="h-[0.95rem] w-[0.95rem]" />} className="flex h-[1.4rem] w-[2.3rem] items-center justify-center rounded-[0.3rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
      {(close) =>
        items.map(([a, label, enabled, cls]) => (
          <button key={a} type="button" role="menuitem" disabled={!enabled} className={`${menuItem} ${cls ?? ''}`} onClick={() => (close(), onAction(a))}>
            {label}
          </button>
        ))
      }
    </MenuButton>
  );
}
