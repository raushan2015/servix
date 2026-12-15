// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostService, InitSystem } from '@servix/types';
import { MoreHorizontal } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type ServiceMenuAction = 'details' | 'logs' | 'reload' | 'enable' | 'disable' | 'mask' | 'unmask' | 'override' | 'delete';

/** "···" on a Service List row. */
export function ServiceRowMenu({ s, init, canManage, up, onAction }: { s: HostService; up?: boolean; init: InitSystem | null; canManage: boolean; onAction: (a: ServiceMenuAction) => void }) {
  const systemd = init === 'systemd';
  const items: [ServiceMenuAction, string, boolean, string?][] = [
    ['details', 'Details', true],
    ['logs', 'View logs', true],
    ['reload', 'Reload configuration', canManage && s.state === 'running'],
    s.startup === 'enabled' ? ['disable', 'Disable at boot', canManage && !s.protected] : ['enable', 'Enable at boot', canManage && s.startup !== 'static'],
    ...(systemd ? ([s.startup === 'masked' ? ['unmask', 'Unmask', canManage] : ['mask', 'Mask (never start)', canManage && !s.protected]] as [ServiceMenuAction, string, boolean][]) : []),
    ...(systemd ? ([['override', 'Edit override…', canManage]] as [ServiceMenuAction, string, boolean][]) : []),
    ...(s.custom ? ([['delete', 'Delete service…', canManage, 'text-red']] as [ServiceMenuAction, string, boolean, string][]) : []),
  ];
  return (
    <MenuButton up={up} label={t('More actions for {name}', { name: s.name })} trigger={<MoreHorizontal className="h-[0.85rem] w-[0.85rem]" />} className="flex h-[1.3rem] w-[1.55rem] items-center justify-center rounded-[0.25rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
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
