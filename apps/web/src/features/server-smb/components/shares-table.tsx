// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbShare } from '@servix/types';
import { EllipsisVertical, ExternalLink, Pencil } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { bytes, folderColor } from '../smb-format';
import { FolderIcon } from './folder-icon';
import { t } from '@/lib/i18n';

export type ShareAction = 'open' | 'edit' | 'browse' | 'toggle' | 'permissions' | 'delete' | 'copy';

const WHO_TONE: Record<string, string> = { Everyone: 'text-link', 'Owner Only': 'text-amber' };

/** SMB Shares list: checkbox, folder, path, description, status, connections, size, permissions, actions. */
export function SharesTable({ shares, selected, checked, onCheck, onSelect, onAction, loading }: { shares: SmbShare[]; selected: string | null; checked: Set<string>; onCheck: (names: string[], on: boolean) => void; onSelect: (name: string) => void; onAction: (s: SmbShare, a: ShareAction) => void; loading: boolean }) {
  const th = 'px-[0.5rem] pb-[0.5rem] text-left text-[0.8rem] font-normal text-ink';
  const all = shares.length > 0 && shares.every((s) => checked.has(s.name));
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <table className="w-full table-fixed text-[0.82rem]">
        <colgroup>
          <col className="w-[2.6rem]" />
          <col className="w-[8rem]" />
          <col className="w-[8.2rem]" />
          <col />
          <col className="w-[5.4rem]" />
          <col className="w-[5.6rem]" />
          <col className="w-[4.9rem]" />
          <col className="w-[6.3rem]" />
          <col className="w-[6.4rem]" />
        </colgroup>
        <thead className="sticky top-0 z-10 bg-panel">
          <tr className="border-b border-line">
            <th className="pb-[0.5rem] pl-[0.95rem] text-left max-lg:pl-[0.5rem]">
              <input type="checkbox" aria-label={t('Select all shares')} checked={all} onChange={(e) => onCheck(shares.map((s) => s.name), e.target.checked)} className="h-[1rem] w-[1rem] accent-[#2f7bff] max-lg:h-[1.75rem] max-lg:w-[1.75rem]" />
            </th>
            <th className={th}>{t('Name')}</th>
            <th className={th}>{t('Path')}</th>
            <th className={th}>{t('Description')}</th>
            <th className={th}>{t('Status')}</th>
            <th className={th}>{t('Connections')}</th>
            <th className={th}>{t('Size')}</th>
            <th className={th}>{t('Permissions')}</th>
            <th className={th}>{t('Actions')}</th>
          </tr>
        </thead>
        <tbody>
          {loading && !shares.length && (
            <tr>
              <td colSpan={9} className="px-[1rem] py-[1.2rem] text-ink-2">
                {t('Reading shares…')}
              </td>
            </tr>
          )}
          {!loading && !shares.length && (
            <tr>
              <td colSpan={9} className="px-[1rem] py-[1.2rem] text-ink-2">
                {t('No shares match.')}
              </td>
            </tr>
          )}
          {shares.map((s) => {
            const active = s.name === selected;
            const btn = 'flex h-[1.9rem] w-[1.9rem] items-center justify-center rounded-[0.3rem] text-ink hover:bg-white/10 hover:text-white';
            return (
              <tr key={s.name} onClick={() => onSelect(s.name)} aria-selected={active} className={`h-[2.2rem] cursor-pointer border-b border-line/60 ${active ? 'bg-[#0b2447]' : 'hover:bg-white/[0.03]'}`}>
                <td className="pl-[0.95rem] max-lg:pl-[0.5rem]" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" aria-label={t('Select {name}', { name: s.name })} checked={checked.has(s.name)} onChange={(e) => onCheck([s.name], e.target.checked)} className="h-[1rem] w-[1rem] accent-[#2f7bff] max-lg:h-[1.75rem] max-lg:w-[1.75rem]" />
                </td>
                <td className="px-[0.5rem]">
                  <span className="flex items-center gap-[0.6rem]">
                    <FolderIcon color={folderColor(s.name)} />
                    <span className="truncate font-medium text-white">{s.name}</span>
                  </span>
                </td>
                <td className={`truncate px-[0.5rem] ${s.pathExists ? 'text-ink' : 'text-red'}`} title={s.pathExists ? s.path : t('{path} does not exist', { path: s.path })}>
                  {s.path}
                </td>
                <td className="truncate px-[0.5rem] text-ink" title={s.comment}>
                  {s.comment || '—'}
                </td>
                <td className="px-[0.5rem]">
                  <span className={`flex items-center gap-[0.45rem] ${s.enabled ? 'text-green' : 'text-red'}`}>
                    <span className={`h-[0.6rem] w-[0.6rem] rounded-full ${s.enabled ? 'bg-green' : 'bg-red'}`} />
                    {s.enabled ? t('Active') : t('Disabled')}
                  </span>
                </td>
                <td className="px-[0.5rem] pl-[1.8rem] text-white">{s.connections}</td>
                <td className="truncate px-[0.5rem] text-white">{s.sizeBytes == null ? (s.pathExists ? '…' : '—') : bytes(s.sizeBytes, 1)}</td>
                <td className="px-[0.5rem] leading-[1rem]">
                  <span className={`block truncate ${s.accessLabel === 'Read Only' ? 'text-amber' : 'text-ink'}`}>{s.accessLabel}</span>
                  <span className={`block truncate text-[0.74rem] ${WHO_TONE[s.whoLabel] ?? (s.whoLabel === 'Family' ? 'text-green' : 'text-ink-2')}`}>{s.whoLabel}</span>
                </td>
                <td className="px-[0.5rem]" onClick={(e) => e.stopPropagation()}>
                  <span className="flex items-center gap-[0.2rem]">
                    <button type="button" aria-label={t('Open {name}', { name: s.name })} title={t('Open on this computer (smb://)')} onClick={() => onAction(s, 'open')} className={btn}>
                      <ExternalLink className="h-[0.95rem] w-[0.95rem]" />
                    </button>
                    <button type="button" aria-label={t('Edit {name}', { name: s.name })} title={t('Edit share')} onClick={() => onAction(s, 'edit')} className={btn}>
                      <Pencil className="h-[0.95rem] w-[0.95rem]" />
                    </button>
                    <MenuButton label={t('More for {name}', { name: s.name })} className={btn} trigger={<EllipsisVertical className="h-[1rem] w-[1rem]" />}>
                      {(close) =>
                        (
                          [
                            ['browse', 'Browse files'],
                            ['copy', 'Copy network path'],
                            ['toggle', s.enabled ? 'Disable share' : 'Enable share'],
                            ['permissions', 'Fix folder permissions…'],
                            ['delete', 'Delete share…'],
                          ] as const
                        ).map(([a, label]) => (
                          <button
                            key={a}
                            type="button"
                            role="menuitem"
                            className={`${menuItem} ${a === 'delete' ? 'text-red' : ''}`}
                            onClick={() => {
                              close();
                              onAction(s, a);
                            }}
                          >
                            {label}
                          </button>
                        ))
                      }
                    </MenuButton>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
