// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmSnapshot } from '@servix/types';
import { RotateCcw, Trash2 } from 'lucide-react';
import { ago } from '../../vm-format';
import { iconBtn, rowClass, TableShell } from './table-shell';
import { t } from '@/lib/i18n';

const COLS = 'grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7rem_6rem_minmax(0,1.4fr)_9rem] max-lg:min-w-[44rem]';
type Snap = VmSnapshot & { vm: string };

/** Every snapshot on the server. */
export function SnapshotsTable({
  items,
  now,
  onRevert,
  onDelete,
}: {
  items: Snap[];
  now: number;
  onRevert: (s: Snap) => void;
  onDelete: (s: Snap) => void;
}) {
  return (
    <TableShell
      cols={COLS}
      head={['Snapshot', 'VM', 'Taken', 'VM state', 'Description', '']}
      empty={!items.length && t('No snapshots yet — take one from a VM’s ⋮ menu.')}
    >
      {items.map((s) => (
        <li key={`${s.vm}/${s.name}`} className={`${rowClass} ${COLS}`}>
          <span className="truncate text-white">
            {s.name}{' '}
            {s.current && (
              <span className="ml-[0.3rem] rounded-[0.25rem] bg-green/15 px-[0.3rem] text-[0.62rem] text-green">
                {t('current')}
              </span>
            )}
          </span>
          <span className="truncate">{s.vm}</span>
          <span>{s.createdAt ? ago(s.createdAt, now) : '—'}</span>
          <span>{s.state}</span>
          <span className="truncate text-ink-2">{s.description ?? '—'}</span>
          <span className="flex flex-nowrap justify-end gap-[0.4rem]">
            <button type="button" onClick={() => onRevert(s)} className={iconBtn}>
              <RotateCcw className="h-[0.8rem] w-[0.8rem]" /> {t('Revert')}
            </button>
            <button
              type="button"
              aria-label={t('Delete {name}', { name: s.name })}
              onClick={() => onDelete(s)}
              className={`${iconBtn} hover:text-red`}
            >
              <Trash2 className="h-[0.8rem] w-[0.8rem]" />
            </button>
          </span>
        </li>
      ))}
    </TableShell>
  );
}
