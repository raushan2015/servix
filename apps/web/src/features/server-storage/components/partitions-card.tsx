// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StorageDrive, StoragePartition } from '@servix/types';
import { CircleDot, CircleOff, HardDriveDownload, Pencil, Plus, Trash2 } from 'lucide-react';
import { bytes, fsLabel, mountable, pct } from '../storage-format';
import { Panel } from './panel';
import { PartitionBar } from './partition-bar';
import { t } from '@/lib/i18n';

export type PartitionAction = 'create' | 'label' | 'delete' | 'format' | 'mount' | 'unmount';

const tool = 'flex h-[1.95rem] items-center gap-[0.4rem] rounded-[0.35rem] border px-[0.7rem] text-[0.78rem] disabled:cursor-not-allowed disabled:opacity-40';

/** Why a partition action is unavailable (null = allowed). */
export function blocked(p: StoragePartition | null, a: PartitionAction): string | null {
  if (a === 'create') return null;
  if (!p) return 'Select a partition';
  if (a === 'mount') return p.mountPoint ? 'Already mounted' : mountable(p) ? null : 'No mountable filesystem';
  if (a === 'unmount') return !p.mountPoint ? 'Not mounted' : p.system ? 'Used by the running system' : null;
  if (a === 'label') return mountable(p) ? null : 'No filesystem label to change';
  if (p.system) return 'Holds the running system';
  if (p.mountPoint) return 'Unmount it first';
  return null;
}

/** Partitions of the selected drive: layout bar, table and the actions on the selected partition. */
export function PartitionsCard({ drive, selected, showFree, onSelect, onAction }: { drive: StorageDrive | null; selected: StoragePartition | null; showFree: boolean; onSelect: (path: string) => void; onAction: (a: PartitionAction, p: StoragePartition | null) => void }) {
  const th = 'px-[0.5rem] pb-[0.35rem] text-left text-[0.76rem] font-normal text-ink-2';
  const act = (a: PartitionAction, p: StoragePartition | null = selected) => onAction(a, p);
  const createBlocked = !drive ? 'Select a drive' : drive.system ? 'Holds the running system' : drive.wholeDiskFs ? 'Filesystem on the whole disk — wipe it first' : drive.partitionTable && !drive.free.length ? 'No unallocated space' : null;
  return (
    <Panel
      title={drive ? t('Partitions - {path} ({v2})', { path: drive.path, v2: bytes(drive.sizeBytes) }) : t('Partitions')}
      right={
        <>
          <button type="button" disabled={!!createBlocked} title={createBlocked ?? undefined} onClick={() => act('create', null)} className={`${tool} border-brand bg-brand-deep font-medium text-white hover:bg-brand`}>
            <Plus className="h-[0.9rem] w-[0.9rem]" /> {t('Create Partition')}
          </button>
          <button type="button" disabled={!!blocked(selected, 'label')} title={blocked(selected, 'label') ?? t('Change the label')} onClick={() => act('label')} className={`${tool} border-line-strong text-ink hover:border-brand/60`}>
            <Pencil className="h-[0.85rem] w-[0.85rem]" /> {t('Edit')}
          </button>
          <button type="button" disabled={!!blocked(selected, 'delete')} title={blocked(selected, 'delete') ?? undefined} onClick={() => act('delete')} className={`${tool} border-red/60 bg-red/15 text-red hover:bg-red/25`}>
            <Trash2 className="h-[0.85rem] w-[0.85rem]" /> {t('Delete')}
          </button>
          <button type="button" disabled={!!blocked(selected, 'format')} title={blocked(selected, 'format') ?? undefined} onClick={() => act('format')} className={`${tool} border-line-strong text-ink hover:border-brand/60`}>
            <HardDriveDownload className="h-[0.85rem] w-[0.85rem]" /> {t('Format')}
          </button>
          <button
            type="button"
            disabled={!selected || (!!blocked(selected, 'mount') && !!blocked(selected, 'unmount'))}
            onClick={() => act(selected?.mountPoint ? 'unmount' : 'mount')}
            title={selected ? (blocked(selected, selected.mountPoint ? 'unmount' : 'mount') ?? undefined) : t('Select a partition')}
            className={`${tool} border-line-strong text-ink hover:border-brand/60`}
          >
            <CircleDot className="h-[0.85rem] w-[0.85rem]" /> {t('Mount / Unmount')}
          </button>
        </>
      }
    >
      {drive ? (
        <>
          <PartitionBar drive={drive} showFree={showFree} selected={selected?.path ?? null} onSelect={onSelect} />
          <div className="scrollbar-thin mt-[0.5rem] min-h-0 flex-1 overflow-y-auto border-t border-line">
            <table className="w-full table-fixed text-[0.8rem]">
              <colgroup>
                <col className="w-[2.2rem]" />
                <col className="w-[6.6rem]" />
                <col className="w-[5rem]" />
                <col className="w-[5.2rem]" />
                <col className="w-[4.8rem]" />
                <col className="w-[5.6rem]" />
                <col className="w-[6.4rem]" />
                <col className="w-[5rem]" />
                <col className="w-[8.2rem]" />
                <col className="w-[8.2rem]" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-panel">
                <tr>
                  <th className={`${th} pt-[0.45rem] pl-[0.85rem]`}>#</th>
                  <th className={th}>{t('Partition')}</th>
                  <th className={th}>{t('Size')}</th>
                  <th className={th}>{t('File System')}</th>
                  <th className={th}>{t('Label')}</th>
                  <th className={th}>{t('Mount Point')}</th>
                  <th className={th}>{t('Used')}</th>
                  <th className={th}>{t('Free')}</th>
                  <th className={th}>{t('Type')}</th>
                  <th className={th}>{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {drive.partitions.map((p, i) => {
                  const active = p.path === selected?.path;
                  const iconBtn = 'flex h-[1.75rem] w-[2.3rem] items-center justify-center rounded-[0.35rem] border disabled:cursor-not-allowed disabled:opacity-35';
                  const mountA: PartitionAction = p.mountPoint ? 'unmount' : 'mount';
                  return (
                    <tr key={p.path} onClick={() => onSelect(p.path)} aria-selected={active} className={`h-[2.2rem] cursor-pointer border-t border-line/60 ${active ? 'bg-[#0b2447]' : 'hover:bg-white/[0.03]'}`}>
                      <td className="pl-[0.85rem] text-ink">{p.number ?? i + 1}</td>
                      <td className="truncate px-[0.5rem] text-white">{p.path}</td>
                      <td className="px-[0.5rem] text-white">{bytes(p.sizeBytes)}</td>
                      <td className="truncate px-[0.5rem] text-white" title={p.mountedFs && p.mountedFs !== p.fsType ? `${p.mountedFs} on ${fsLabel(p.fsType)}` : undefined}>
                        {p.mountedFs && p.mountedFs !== p.fsType ? p.mountedFs : fsLabel(p.fsType)}
                      </td>
                      <td className="truncate px-[0.5rem] text-white">{p.label ?? (p.fsType === 'swap' ? 'swap' : '—')}</td>
                      <td className="truncate px-[0.5rem] text-white" title={p.via ? `via ${p.via}` : undefined}>
                        {p.mountPoint && p.mountPoint !== 'swap' ? p.mountPoint : '-'}
                      </td>
                      <td className="truncate px-[0.5rem] text-white">{p.usedBytes != null && p.mountPoint ? `${bytes(p.usedBytes)} (${pct(p.usedBytes, p.usedBytes + (p.freeBytes ?? 0))}%)` : p.mountPoint === 'swap' ? '0 B (0%)' : '—'}</td>
                      <td className="truncate px-[0.5rem] text-white">{p.freeBytes != null && p.mountPoint ? bytes(p.freeBytes) : p.mountPoint === 'swap' ? bytes(p.sizeBytes) : '—'}</td>
                      <td className="truncate px-[0.5rem] text-white">{p.typeName ?? '—'}</td>
                      <td className="px-[0.5rem]" onClick={(e) => e.stopPropagation()}>
                        <span className="flex gap-[0.45rem]">
                          <button type="button" aria-label={`${mountA === 'mount' ? 'Mount' : 'Unmount'} ${p.path}`} title={blocked(p, mountA) ?? (mountA === 'mount' ? t('Mount') : t('Unmount'))} disabled={!!blocked(p, mountA)} onClick={() => act(mountA, p)} className={`${iconBtn} border-brand/60 text-white hover:bg-brand/15`}>
                            {mountA === 'mount' ? <CircleDot className="h-[0.9rem] w-[0.9rem]" /> : <CircleOff className="h-[0.9rem] w-[0.9rem]" />}
                          </button>
                          <button type="button" aria-label={t('Edit label of {path}', { path: p.path })} title={blocked(p, 'label') ?? t('Edit label')} disabled={!!blocked(p, 'label')} onClick={() => act('label', p)} className={`${iconBtn} border-brand/60 text-white hover:bg-brand/15`}>
                            <Pencil className="h-[0.85rem] w-[0.85rem]" />
                          </button>
                          <button type="button" aria-label={t('Delete {path}', { path: p.path })} title={blocked(p, 'delete') ?? t('Delete')} disabled={!!blocked(p, 'delete') || p.number == null} onClick={() => act('delete', p)} className={`${iconBtn} border-red/60 bg-red/15 text-red hover:bg-red/25`}>
                            <Trash2 className="h-[0.85rem] w-[0.85rem]" />
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="px-[0.85rem] text-[0.8rem] text-ink-2">{t('Select a drive.')}</p>
      )}
    </Panel>
  );
}
