// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, ChevronDown, EllipsisVertical, RefreshCw } from 'lucide-react';
import { MenuButton, menuItem as item } from '@/components/menu-button';
import { t } from '@/lib/i18n';

export type StorageMenuAction = 'pools' | 'encrypted' | 'network' | 'nfs' | 'swap' | 'smart' | 'files';

export interface ViewOptions {
  images: boolean;
  free: boolean;
}

/** Database-stack mark (page icon). */
function StorageMark() {
  return (
    <svg viewBox="0 0 48 52" width="3.1rem" height="3.3rem" aria-hidden>
      <defs>
        <linearGradient id="stor" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#35b3ff" />
          <stop offset="1" stopColor="#1467e6" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="8" rx="21" ry="7" fill="url(#stor)" />
      <path d="M3 13c0 4 9 7.5 21 7.5S45 17 45 13v9c0 4-9 7.5-21 7.5S3 26 3 22z" fill="url(#stor)" />
      <path d="M3 27c0 4 9 7.5 21 7.5S45 31 45 27v9c0 4-9 7.5-21 7.5S3 40 3 36z" fill="url(#stor)" />
      <path d="M3 41c0 4 9 7.5 21 7.5S45 45 45 41v2c0 4-9 7.5-21 7.5S3 47 3 43z" fill="url(#stor)" />
    </svg>
  );
}

/** Title, Rescan Drives, View Options and the page menu. */
export function StorageHeader({
  rescanning,
  onRescan,
  view,
  onView,
  onMenu,
}: {
  rescanning: boolean;
  onRescan: () => void;
  view: ViewOptions;
  onView: (v: ViewOptions) => void;
  onMenu: (a: StorageMenuAction) => void;
}) {
  const btn = 'flex h-[2.55rem] items-center gap-[0.55rem] rounded-[0.45rem] border border-line-strong bg-panel px-[0.95rem] text-[0.86rem] text-ink hover:border-brand/60';
  return (
    <div className="flex items-center gap-[0.95rem]">
      <StorageMark />
      <div className="mr-auto">
        <h1 className="text-[1.95rem] leading-[2.2rem] font-bold text-white">{t('Storage')}</h1>
        <p className="text-[0.9rem] text-ink">{t('Manage all storage devices, partitions, and filesystems. View, mount, format, and configure your drives.')}</p>
      </div>
      <button type="button" disabled={rescanning} onClick={onRescan} className="flex h-[2.55rem] items-center gap-[0.55rem] rounded-[0.45rem] bg-brand-deep px-[1rem] text-[0.88rem] font-medium text-white hover:bg-brand disabled:opacity-70">
        <RefreshCw className={`h-[1rem] w-[1rem] ${rescanning ? 'animate-spin' : ''}`} /> {rescanning ? t('Scanning…') : t('Rescan Drives')}
      </button>
      <MenuButton
        label={t('View options')}
        className={`${btn} w-[8.5rem] justify-between`}
        trigger={
          <>
            {t('View Options')} <ChevronDown className="h-[0.9rem] w-[0.9rem]" />
          </>
        }
      >
        {() =>
          (
            [
              ['images', 'Show disk images (loop)'],
              ['free', 'Show unallocated space'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" role="menuitemcheckbox" aria-checked={view[k]} className={item} onClick={() => onView({ ...view, [k]: !view[k] })}>
              <Check className={`h-[0.85rem] w-[0.85rem] ${view[k] ? 'text-brand-2' : 'opacity-0'}`} /> {label}
            </button>
          ))
        }
      </MenuButton>
      <MenuButton label={t('More')} className={`${btn} w-[2.55rem] justify-center px-0`} trigger={<EllipsisVertical className="h-[1.1rem] w-[1.1rem]" />}>
        {(close) =>
          (
            [
              ['pools', 'RAID, ZFS, Btrfs and LVM…'],
              ['encrypted', 'Encrypted drives…'],
              ['network', 'Network drives…'],
              ['nfs', 'NFS shares…'],
              ['swap', 'Swap…'],
              ['smart', 'Refresh SMART data'],
              ['files', 'Open in Files'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="menuitem"
              className={item}
              onClick={() => {
                close();
                onMenu(k);
              }}
            >
              {label}
            </button>
          ))
        }
      </MenuButton>
    </div>
  );
}
