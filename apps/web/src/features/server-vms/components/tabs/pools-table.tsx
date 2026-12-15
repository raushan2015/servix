// Author: RAUSHAN KUMAR CHAUDHARY
import type { StoragePool } from '@servix/types';
import { HardDrive, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { pct, size } from '../../vm-format';
import { iconBtn, primaryBtn, rowClass, TableShell } from './table-shell';
import { t } from '@/lib/i18n';

const COLS = 'grid-cols-[minmax(0,1fr)_5.5rem_4rem_minmax(0,1.5fr)_minmax(0,1.3fr)_10rem] max-lg:min-w-[42rem]';

/** libvirt storage pools. */
export function PoolsTable({
  items,
  onCreate,
  onAction,
  onRemove,
}: {
  items: StoragePool[];
  onCreate: () => void;
  onAction: (p: StoragePool, a: 'start' | 'stop' | 'refresh') => void;
  onRemove: (p: StoragePool) => void;
}) {
  return (
    <TableShell
      cols={COLS}
      head={['Location', 'State', 'Type', 'Path', 'Usage', '']}
      empty={!items.length && t('No storage locations yet.')}
      toolbar={
        <>
          <p className="mr-auto text-[0.78rem] text-ink-2">
            {t('A pool is a folder (or disk) where VM disks and ISOs live.')}
          </p>
          <button type="button" onClick={onCreate} className={primaryBtn}>
            <Plus className="h-[0.85rem] w-[0.85rem]" /> {t('Add Storage')}
          </button>
        </>
      }
    >
      {items.map((p) => {
        const used = p.capacity - p.available;
        const active = p.state === 'active';
        return (
          <li key={p.name} className={`${rowClass} ${COLS}`}>
            <span className="flex min-w-0 flex-nowrap items-center gap-[0.5rem] text-white">
              <HardDrive className="h-[1rem] w-[1rem] shrink-0 text-brand-2" />
              <span className="truncate">{p.name}</span>
            </span>
            <span className={active ? 'text-green' : 'text-ink-2'}>
              {active ? t('Active') : p.state}
            </span>
            <span>{p.type ?? '—'}</span>
            <span className="truncate font-mono text-[0.68rem] text-ink-2">{p.path ?? '—'}</span>
            <span>
              <span className="block text-[0.7rem]">
                {size(used)} / {size(p.capacity)} ({pct(used, p.capacity)}%)
              </span>
              <span className="mt-[0.2rem] block h-[0.3rem] rounded-full bg-[#1d2f4a]">
                <span
                  className="block h-full rounded-full bg-[#1e8bff]"
                  style={{ width: `${pct(used, p.capacity)}%` }}
                />
              </span>
            </span>
            <span className="flex flex-nowrap justify-end gap-[0.4rem]">
              {active && (
                <button
                  type="button"
                  aria-label={t('Refresh {name}', { name: p.name })}
                  onClick={() => onAction(p, 'refresh')}
                  className={iconBtn}
                >
                  <RefreshCw className="h-[0.8rem] w-[0.8rem]" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onAction(p, active ? 'stop' : 'start')}
                className={iconBtn}
              >
                {active ? t('Stop') : t('Start')}
              </button>
              <button
                type="button"
                aria-label={t('Remove {name}', { name: p.name })}
                onClick={() => onRemove(p)}
                className={`${iconBtn} hover:text-red`}
              >
                <Trash2 className="h-[0.8rem] w-[0.8rem]" />
              </button>
            </span>
          </li>
        );
      })}
    </TableShell>
  );
}
