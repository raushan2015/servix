// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootKernel } from '@servix/types';
import { FileCode2, MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type KernelAction = 'config' | 'boot-once' | 'remove';

export function KernelRowMenu({ k, canRemove, onAction }: { k: BootKernel; canRemove: boolean; onAction: (a: KernelAction) => void }) {
  return (
    <MenuButton label={t('Actions for {version}', { version: k.version })} trigger={<MoreHorizontal className="h-[1rem] w-[1rem]" />} className="flex h-[1.6rem] w-[2.3rem] items-center justify-center rounded-[0.3rem] border border-line-strong bg-[#071d39] text-white hover:border-brand/60">
      {(close) => (
        <>
          <button type="button" role="menuitem" className={menuItem} onClick={() => (close(), onAction('config'))}>
            <FileCode2 className="h-[0.9rem] w-[0.9rem]" /> {t('View kernel config')}
          </button>
          <button type="button" role="menuitem" className={menuItem} disabled={!k.entryId} onClick={() => (close(), onAction('boot-once'))}>
            <RotateCcw className="h-[0.9rem] w-[0.9rem]" /> {t('Reboot into this kernel once')}
          </button>
          <button type="button" role="menuitem" className={`${menuItem} text-red`} disabled={!canRemove || k.running || !k.package} title={k.running ? t('The running kernel cannot be removed') : !k.package ? t('Not installed by a package manager') : undefined} onClick={() => (close(), onAction('remove'))}>
            <Trash2 className="h-[0.9rem] w-[0.9rem]" /> {t('Remove kernel…')}
          </button>
        </>
      )}
    </MenuButton>
  );
}
