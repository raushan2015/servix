// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmNetwork } from '@servix/types';
import { Network, Plus, Trash2 } from 'lucide-react';
import { Toggle } from '@/components/form/toggle';
import { iconBtn, primaryBtn, rowClass, TableShell } from './table-shell';
import { t } from '@/lib/i18n';

const COLS = 'grid-cols-[minmax(0,1.3fr)_6rem_6rem_minmax(0,1fr)_minmax(0,1.1fr)_5rem_9rem] max-lg:min-w-[49rem]';

/** libvirt virtual networks. */
export function NetworksTable({
  items,
  onCreate,
  onToggle,
  onAutostart,
  onRemove,
}: {
  items: VmNetwork[];
  onCreate: () => void;
  onToggle: (n: VmNetwork) => void;
  onAutostart: (n: VmNetwork, on: boolean) => void;
  onRemove: (n: VmNetwork) => void;
}) {
  return (
    <TableShell
      cols={COLS}
      head={['Network', 'State', 'Mode', 'Bridge', 'Subnet', 'Autostart', '']}
      empty={!items.length && t('No virtual networks.')}
      toolbar={
        <>
          <p className="mr-auto text-[0.78rem] text-ink-2">
            {t('VMs on a NAT network reach the internet through the server and get an address by DHCP.')}
          </p>
          <button type="button" onClick={onCreate} className={primaryBtn}>
            <Plus className="h-[0.85rem] w-[0.85rem]" /> {t('Add Network')}
          </button>
        </>
      }
    >
      {items.map((n) => (
        <li key={n.name} className={`${rowClass} ${COLS}`}>
          <span className="flex min-w-0 flex-nowrap items-center gap-[0.5rem] text-white">
            <Network className="h-[1rem] w-[1rem] shrink-0 text-brand-2" />
            <span className="truncate">{n.name}</span>
          </span>
          <span
            className={`flex flex-nowrap items-center gap-[0.35rem] ${n.active ? 'text-green' : 'text-ink-2'}`}
          >
            <span
              className={`h-[0.5rem] w-[0.5rem] rounded-full ${n.active ? 'bg-green' : 'bg-subtle'}`}
            />{' '}
            {n.active ? t('Active') : t('Inactive')}
          </span>
          <span className="uppercase">{n.forward}</span>
          <span>{n.bridge ?? '—'}</span>
          <span>{n.subnet ?? '—'}</span>
          <span>
            <Toggle
              label={t('Autostart {name}', { name: n.name })}
              checked={n.autostart}
              onChange={(v) => onAutostart(n, v)}
            />
          </span>
          <span className="flex flex-nowrap justify-end gap-[0.4rem]">
            <button type="button" onClick={() => onToggle(n)} className={iconBtn}>
              {n.active ? t('Stop') : t('Start')}
            </button>
            <button
              type="button"
              aria-label={t('Remove {name}', { name: n.name })}
              onClick={() => onRemove(n)}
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
