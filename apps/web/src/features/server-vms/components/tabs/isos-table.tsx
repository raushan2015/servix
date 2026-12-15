// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmIso } from '@servix/types';
import { Disc3, Download, Trash2 } from 'lucide-react';
import { size } from '../../vm-format';
import { iconBtn, primaryBtn, rowClass, TableShell } from './table-shell';
import { t } from '@/lib/i18n';

const COLS = 'grid-cols-[minmax(0,1.6fr)_7rem_6rem_minmax(0,1.6fr)_8.5rem] max-lg:min-w-[37rem]';

/** Install media in the storage pools. */
export function IsosTable({
  items,
  onDownload,
  onCreate,
  onDelete,
}: {
  items: VmIso[];
  onDownload: () => void;
  onCreate: (i: VmIso) => void;
  onDelete: (i: VmIso) => void;
}) {
  return (
    <TableShell
      cols={COLS}
      head={['ISO', 'Location', 'Size', 'Path', '']}
      empty={!items.length && t('No ISOs yet.')}
      toolbar={
        <>
          <p className="mr-auto text-[0.78rem] text-ink-2">
            {t('ISOs are .iso files in a storage location. Download one by link (or pick a template) and it is saved there.')}
          </p>
          <button type="button" onClick={onDownload} className={primaryBtn}>
            <Download className="h-[0.85rem] w-[0.85rem]" /> {t('Download ISO')}
          </button>
        </>
      }
    >
      {items.map((i) => (
        <li key={i.path} className={`${rowClass} ${COLS}`}>
          <span className="flex min-w-0 flex-nowrap items-center gap-[0.5rem] text-white">
            <Disc3 className="h-[1rem] w-[1rem] shrink-0 text-brand-2" />
            <span className="truncate">{i.name}</span>
          </span>
          <span>{i.pool}</span>
          <span>{size(i.size)}</span>
          <span className="truncate font-mono text-[0.68rem] text-ink-2">{i.path}</span>
          <span className="flex flex-nowrap justify-end gap-[0.4rem]">
            <button
              type="button"
              onClick={() => onCreate(i)}
              className="h-[1.7rem] rounded-[0.3rem] bg-brand-deep px-[0.8rem] text-[0.72rem] text-white hover:bg-brand"
            >
              {t('Create VM')}
            </button>
            <button
              type="button"
              aria-label={t('Delete {name}', { name: i.name })}
              onClick={() => onDelete(i)}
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
