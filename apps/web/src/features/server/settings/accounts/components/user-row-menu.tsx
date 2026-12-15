// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostUser } from '@servix/types';
import { MoreHorizontal } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type UserAction = 'details' | 'edit' | 'password' | 'lock' | 'unlock' | 'sudo-on' | 'sudo-off' | 'delete';

export function UserRowMenu({ u, canManage, onAction }: { u: HostUser; canManage: boolean; onAction: (a: UserAction) => void }) {
  const own = canManage && u.uid !== 0;
  const items: [UserAction, string, boolean, string?][] = [
    ['details', 'Details', true],
    ['edit', 'Edit…', canManage],
    ['password', 'Change password…', canManage],
    [u.sudo ? 'sudo-off' : 'sudo-on', u.sudo ? 'Remove sudo' : 'Give sudo', own],
    [u.locked ? 'unlock' : 'lock', u.locked ? 'Enable account' : 'Disable account', own],
    ['delete', 'Delete…', own && !u.system, 'text-red'],
  ];
  return (
    <MenuButton label={t('Actions for {name}', { name: u.name })} trigger={<MoreHorizontal className="h-[0.95rem] w-[0.95rem]" />} className="flex h-[1.5rem] w-[2.1rem] items-center justify-center rounded-[0.3rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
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
