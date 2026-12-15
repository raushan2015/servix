// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetInterface } from '@servix/types';
import { MoreHorizontal } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type InterfaceAction = 'details' | 'enable' | 'disable' | 'restart' | 'configure' | 'logs' | 'remove' | 'wifi';

export function InterfaceRowMenu({ i, canManage, onAction }: { i: NetInterface; canManage: boolean; onAction: (a: InterfaceAction) => void }) {
  const own = canManage && !i.managedBy;
  const items: [InterfaceAction, string, boolean, string?][] = [
    ['details', 'Details', true],
    ...(i.kind === 'wifi' ? [['wifi', 'Wi-Fi networks…', true] as [InterfaceAction, string, boolean]] : []),
    ['configure', 'Configure IP…', own && !i.master],
    [i.adminUp ? 'disable' : 'enable', i.adminUp ? 'Disable' : 'Enable', own],
    ['restart', 'Restart', own && i.adminUp],
    ['logs', 'View logs', true],
    ...(['vlan', 'bridge', 'bond'].includes(i.kind) ? [['remove', `Remove ${i.typeLabel.split(' ')[0]}`, own, 'text-red'] as [InterfaceAction, string, boolean, string]] : []),
  ];
  return (
    <MenuButton label={t('Actions for {name}', { name: i.name })} trigger={<MoreHorizontal className="h-[0.95rem] w-[0.95rem]" />} className="flex h-[1.6rem] w-[2.3rem] items-center justify-center rounded-[0.3rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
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
