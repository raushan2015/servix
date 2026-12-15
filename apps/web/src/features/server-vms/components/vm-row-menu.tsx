// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmItem } from '@servix/types';
import { MoreVertical } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { isPaused, isRunning } from '../vm-format';
import { t } from '@/lib/i18n';

export type VmRowAction =
  | 'reboot'
  | 'suspend'
  | 'resume'
  | 'force-off'
  | 'snapshot'
  | 'clone'
  | 'console'
  | 'logs'
  | 'settings'
  | 'edit'
  | 'autostart'
  | 'delete';

/** ⋮ menu of a VM row (and the inspector header). */
export function VmRowMenu({
  vm,
  onAction,
  className,
}: {
  vm: VmItem;
  onAction: (a: VmRowAction) => void;
  className?: string;
}) {
  const on = isRunning(vm);
  const off = !on && !isPaused(vm);
  const items: [VmRowAction, string, boolean][] = [
    ['reboot', 'Reboot', on],
    ['suspend', 'Pause', on],
    ['resume', 'Resume', isPaused(vm)],
    ['snapshot', 'Take snapshot', true],
    ['clone', 'Clone…', off],
    ['console', 'Console', on],
    ['logs', 'View logs', true],
    ['edit', 'Edit…', true],
    ['settings', 'Settings', true],
    ['autostart', vm.autostart ? 'Disable autostart' : 'Enable autostart', true],
    ['force-off', 'Force off…', !off],
    ['delete', 'Delete…', off],
  ];
  // "[IP]" in the address is the VM's own address, known once it runs.
  const webUi = vm.webUi && (vm.ip || !vm.webUi.includes('[IP]')) ? vm.webUi.replaceAll('[IP]', vm.ip ?? '') : null;
  return (
    <MenuButton
      label={t('More actions for {name}', { name: vm.name })}
      trigger={<MoreVertical className="h-[0.95rem] w-[0.95rem]" />}
      className={
        className ??
        'flex h-[1.75rem] w-[1.75rem] items-center justify-center rounded-[0.3rem] border border-line-strong text-ink hover:border-brand/60'
      }
      menuClassName="w-[10.5rem]"
    >
      {(close) => [
        on && webUi && (
          <a key="webui" role="menuitem" href={webUi} target="_blank" rel="noreferrer" onClick={close} className={menuItem}>
            {t('Open WebUI')}
          </a>
        ),
        ...items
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
              className={`${menuItem} ${a === 'delete' || a === 'force-off' ? 'text-red' : ''}`}
            >
              {label}
            </button>
          )),
      ]}
    </MenuButton>
  );
}
