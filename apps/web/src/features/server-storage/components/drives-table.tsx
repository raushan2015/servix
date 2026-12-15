// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StorageDrive } from '@servix/types';
import { Ellipsis } from 'lucide-react';
import { bytes, driveTitle, fsLabel } from '../storage-format';
import { MenuButton, menuItem } from '@/components/menu-button';
import { Panel } from './panel';
import { StatusDot } from './status-dot';
import { t } from '@/lib/i18n';

/** The mount that describes a drive best: '/', else the shortest path. */
const mainMount = (mps: string[]) => (mps.includes('/') ? '/' : ([...mps].filter((m) => m !== 'swap').sort((a, b) => a.length - b.length)[0] ?? (mps.length ? 'swap' : '')));

export type DriveAction = 'details' | 'mount' | 'unmount' | 'partition' | 'benchmark' | 'smart' | 'format' | 'wipe' | 'rename';

const HEALTH = { good: ['green', 'Good'], warning: ['amber', 'Warning'], failing: ['red', 'Failing'], unknown: ['gray', 'Unknown'] } as const;
const STATUS = { mounted: ['green', 'Mounted'], partial: ['amber', 'Partly Mounted'], not_mounted: ['red', 'Not Mounted'] } as const;

/** Drives Overview: one row per disk; the selected row drives the rest of the page. */
export function DrivesTable({ drives, selected, loading, error, onSelect, onAction }: { drives: StorageDrive[]; selected: string | null; loading: boolean; error?: string; onSelect: (name: string) => void; onAction: (d: StorageDrive, a: DriveAction) => void }) {
  const th = 'px-[0.5rem] pb-[0.45rem] text-left text-[0.76rem] font-normal text-ink-2';
  return (
    <Panel title={t('Drives Overview')}>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <table className="w-full table-fixed text-[0.8rem]">
          <colgroup>
            <col className="w-[2.2rem]" />
            <col className="w-[6.4rem]" />
            <col className="w-[8.6rem]" />
            <col className="w-[5rem]" />
            <col className="w-[4.4rem]" />
            <col className="w-[4.6rem]" />
            <col className="w-[6.4rem]" />
            <col className="w-[6.4rem]" />
            <col className="w-[6.9rem]" />
            <col className="w-[5.6rem]" />
            <col className="w-[3.9rem]" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-panel">
            <tr className="border-b border-line">
              <th className={`${th} pl-[0.85rem]`}>#</th>
              <th className={th}>{t('Device')}</th>
              <th className={th}>{t('Model')}</th>
              <th className={th}>{t('Type')}</th>
              <th className={th}>{t('Size')}</th>
              <th className={th}>{t('Partitions')}</th>
              <th className={th}>{t('File System')}</th>
              <th className={th}>{t('Mount Point')}</th>
              <th className={th}>{t('Status')}</th>
              <th className={th}>{t('Health')}</th>
              <th className={th}>{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {loading && !drives.length && (
              <tr>
                <td colSpan={11} className="px-[0.85rem] py-[1.2rem] text-ink-2">
                  {t('Reading drives…')}
                </td>
              </tr>
            )}
            {error && !drives.length && (
              <tr>
                <td colSpan={11} className="px-[0.85rem] py-[1.2rem] text-red">
                  {error}
                </td>
              </tr>
            )}
            {drives.map((d, i) => {
              const [st, sl] = STATUS[d.status];
              const [ht, hl] = HEALTH[d.health];
              const active = d.name === selected;
              const mountable = d.partitions.some((p) => p.fsType && !p.mountPoint && !['swap', 'LVM2_member'].includes(p.fsType));
              return (
                <tr key={d.name} aria-selected={active} onClick={() => onSelect(d.name)} className={`h-[2.85rem] cursor-pointer border-b border-line/60 ${active ? 'bg-[#0b2447]' : 'hover:bg-white/[0.03]'}`}>
                  <td className="pl-[0.85rem] text-ink">{i + 1}</td>
                  <td className="truncate px-[0.5rem] text-white">{d.path}</td>
                  <td className="px-[0.5rem] leading-[1rem]">
                    <span className="block truncate text-white" title={driveTitle(d)}>
                      {driveTitle(d)}
                    </span>
                    <span className="block truncate text-[0.72rem] text-ink-2">{d.serial ?? '—'}</span>
                  </td>
                  <td className="px-[0.5rem] leading-[1rem]">
                    <span className="block text-white">{d.typeLabel}</span>
                    <span className="block text-[0.72rem] text-ink-2">{d.internal ? t('Internal') : t('External')}</span>
                  </td>
                  <td className="px-[0.5rem] text-white">{bytes(d.sizeBytes)}</td>
                  <td className="px-[0.5rem] pl-[1.6rem] text-white">{d.partitions.length}</td>
                  <td className="truncate px-[0.5rem] text-white" title={d.fileSystems.join(', ')}>
                    {d.fileSystems.map(fsLabel).join(', ') || '—'}
                  </td>
                  <td className="truncate px-[0.5rem] text-white" title={d.mountPoints.join(', ')}>
                    {mainMount(d.mountPoints)}
                  </td>
                  <td className="px-[0.5rem]">
                    <StatusDot tone={st}>{sl}</StatusDot>
                  </td>
                  <td className="px-[0.5rem]">
                    <StatusDot tone={ht}>{hl}</StatusDot>
                  </td>
                  {/* Row clicks select; the menu must not. */}
                  <td className="px-[0.5rem]" onClick={(e) => e.stopPropagation()}>
                    <MenuButton label={t('Actions for {path}', { path: d.path })} className="flex h-[1.9rem] w-[2.3rem] items-center justify-center rounded-[0.35rem] border border-brand/60 text-white hover:bg-brand/15" trigger={<Ellipsis className="h-[1rem] w-[1rem]" />}>
                      {(close) =>
                        (
                          [
                            ['details', 'View details', false],
                            ['rename', 'Rename drive', false],
                            ['mount', 'Mount…', !mountable],
                            ['unmount', 'Unmount…', !d.mountPoints.length || d.system],
                            ['partition', 'Create partition…', d.system || (!d.free.length && !!d.partitionTable)],
                            ['benchmark', 'Benchmark', false],
                            ['smart', 'SMART info', false],
                            ['format', 'Format drive…', d.system],
                            ['wipe', 'Wipe drive…', d.system],
                          ] as const
                        ).map(([a, label, off]) => (
                          <button
                            key={a}
                            type="button"
                            role="menuitem"
                            disabled={off}
                            title={off && d.system ? t('Holds the running system') : undefined}
                            className={`${menuItem} ${a === 'format' || a === 'wipe' ? 'text-red' : ''}`}
                            onClick={() => {
                              close();
                              onAction(d, a);
                            }}
                          >
                            {label}
                          </button>
                        ))
                      }
                    </MenuButton>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
