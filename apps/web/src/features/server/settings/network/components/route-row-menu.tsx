// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetRoute } from '@servix/types';
import { MoreHorizontal } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

const AUTO = ['kernel', 'dhcp', 'ra', 'redirect'];

export function RouteRowMenu({ r, canManage, onDelete, onCopy }: { r: NetRoute; canManage: boolean; onDelete: () => void; onCopy: () => void }) {
  const auto = AUTO.includes(r.protocol ?? '');
  return (
    <MenuButton label={t('Actions for route {destination}', { destination: r.destination })} trigger={<MoreHorizontal className="h-[0.95rem] w-[0.95rem]" />} className="flex h-[1.5rem] w-[2.1rem] items-center justify-center rounded-[0.3rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
      {(close) => (
        <>
          <button type="button" role="menuitem" className={menuItem} onClick={() => (close(), onCopy())}>
            {t('Copy as command')}
          </button>
          <button type="button" role="menuitem" disabled={!canManage || auto} title={auto ? t('Added automatically for an address or by DHCP') : undefined} className={`${menuItem} text-red`} onClick={() => (close(), onDelete())}>
            {r.saved ? t('Delete (and remove from config)') : t('Delete route')}
          </button>
        </>
      )}
    </MenuButton>
  );
}
