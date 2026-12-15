// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshUser } from '@servix/types';
import { MoreHorizontal } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type SshUserAction = 'allow' | 'deny' | 'sftp-on' | 'sftp-off' | 'key';

export function SshUserRowMenu({ u, canManage, onAction }: { u: SshUser; canManage: boolean; onAction: (a: SshUserAction) => void }) {
  const items: [SshUserAction, string, boolean][] = [
    [u.access === 'disabled' ? 'allow' : 'deny', u.access === 'disabled' ? 'Allow SSH login' : 'Deny SSH login', canManage],
    [u.access === 'sftp' ? 'sftp-off' : 'sftp-on', u.access === 'sftp' ? 'Remove SFTP-only limit' : 'Limit to SFTP only', canManage && u.uid !== 0],
    ['key', 'Add a key for this user…', canManage],
  ];
  return (
    <MenuButton label={t('Actions for {name}', { name: u.name })} trigger={<MoreHorizontal className="h-[0.95rem] w-[0.95rem]" />} className="flex h-[1.45rem] w-[2rem] items-center justify-center rounded-[0.3rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
      {(close) =>
        items.map(([a, label, enabled]) => (
          <button key={a} type="button" role="menuitem" disabled={!enabled} className={menuItem} onClick={() => (close(), onAction(a))}>
            {label}
          </button>
        ))
      }
    </MenuButton>
  );
}
