// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup } from '@servix/types';
import { MoreHorizontal } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type GroupAction = 'members' | 'add-member' | 'delete';

export function GroupRowMenu({ g, canManage, onAction }: { g: HostGroup; canManage: boolean; onAction: (a: GroupAction) => void }) {
  const items: [GroupAction, string, boolean, string?][] = [
    ['members', 'Show members', true],
    ['add-member', 'Add member…', canManage],
    ['delete', 'Delete group…', canManage && !g.system, 'text-red'],
  ];
  return (
    <MenuButton label={t('Actions for group {name}', { name: g.name })} trigger={<MoreHorizontal className="h-[0.85rem] w-[0.85rem]" />} className="flex h-[1.2rem] w-[1.8rem] items-center justify-center rounded-[0.25rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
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
