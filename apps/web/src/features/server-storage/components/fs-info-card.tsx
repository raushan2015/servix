// Author: RAUSHAN KUMAR CHAUDHARY
import type { FsInfo, StoragePartition } from '@servix/types';
import { FileText } from 'lucide-react';
import { bytes, fsLabel, pct } from '../storage-format';
import { Panel } from './panel';
import { t } from '@/lib/i18n';

/** Filesystem, mount point, sizes and inodes of the selected partition. */
export function FsInfoCard({ part, info }: { part: StoragePartition | null; info?: FsInfo }) {
  const total = info?.totalBytes ?? part?.sizeBytes ?? 0;
  const used = info?.usedBytes ?? 0;
  const rows: [string, string][] = part
    ? [
        ['File System', part.mountedFs && part.mountedFs !== part.fsType ? `${part.mountedFs} (${fsLabel(part.fsType)})` : fsLabel(part.fsType)],
        ['Mount Point', part.mountPoint && part.mountPoint !== 'swap' ? part.mountPoint : 'Not mounted'],
        ['Total Space', bytes(total)],
        ['Used Space', info && part.mountPoint ? `${bytes(used)} (${pct(used, total)}%)` : '—'],
        ['Free Space', info && part.mountPoint ? `${bytes(info.freeBytes)} (${pct(info.freeBytes, total)}%)` : '—'],
        ['Inodes', info?.inodes != null ? info.inodes.toLocaleString() : '—'],
        ['Inodes Used', info?.inodes != null && info.inodesUsed != null ? `${info.inodesUsed.toLocaleString()} (${pct(info.inodesUsed, info.inodes)}%)` : '—'],
      ]
    : [];
  return (
    <Panel title={t('File System Info')} right={part && <span className="text-[0.84rem] text-link">{part.path}</span>}>
      {part ? (
        <div className="flex flex-1 flex-col px-[0.85rem] pb-[0.7rem]">
          <div className="flex gap-[0.9rem]">
            <span className="flex h-[3.4rem] w-[2.9rem] shrink-0 items-center justify-center rounded-[0.4rem] bg-[#1c5fd6]">
              <FileText className="h-[1.7rem] w-[1.7rem] text-white" />
            </span>
            <dl className="grid min-w-0 flex-1 grid-cols-[6.2rem_minmax(0,1fr)] gap-y-[0.15rem] text-[0.76rem]">
              {rows.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-ink">{k}</dt>
                  <dd className="truncate text-white" title={v}>
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <span className="mt-auto block h-[0.5rem] rounded-full bg-[#1d2f4a]">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${part.mountPoint ? pct(used, total) : 0}%` }} />
          </span>
        </div>
      ) : (
        <p className="px-[0.85rem] text-[0.8rem] text-ink-2">{t('Select a partition.')}</p>
      )}
    </Panel>
  );
}
