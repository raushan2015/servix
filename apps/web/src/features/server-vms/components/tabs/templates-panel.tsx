// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmIso, VmTemplate } from '@servix/types';
import { Download } from 'lucide-react';
import { isosFor } from '../../vm-format';
import { OsTile } from '../os-icon';
import { iconBtn, rowClass, TableShell } from './table-shell';
import { t as tr } from '@/lib/i18n';

const COLS = 'grid-cols-[minmax(0,1.6fr)_4rem_5rem_4.5rem_minmax(0,1.3fr)_12rem] max-lg:min-w-[42rem]';

/** Template catalogue: sizes, whether its ISO is on the server, download / create. */
export function TemplatesPanel({
  templates,
  isos,
  q,
  onDownload,
  onCreate,
}: {
  templates: VmTemplate[];
  isos: VmIso[];
  q: string;
  onDownload: (t: VmTemplate) => void;
  onCreate: (t: VmTemplate) => void;
}) {
  const items = templates.filter((t) =>
    `${t.name} ${t.description}`.toLowerCase().includes(q.toLowerCase()),
  );
  const isoFor = (t: VmTemplate) => isosFor(t, isos)[0];
  return (
    <TableShell
      cols={COLS}
      head={['Template', 'vCPUs', 'Memory', 'Disk', 'Install media', '']}
      empty={!items.length && tr('No templates match.')}
    >
      {items.map((t) => {
        const iso = isoFor(t);
        return (
          <li key={t.key} className={`${rowClass} ${COLS}`}>
            <span className="flex min-w-0 flex-nowrap items-center gap-[0.6rem]">
              <OsTile family={t.osFamily} size="1.6rem" />
              <span className="min-w-0 leading-[0.95rem]">
                <span className="block truncate text-white">{t.name}</span>
                <span className="block truncate text-[0.66rem] text-ink-2">{t.description}</span>
              </span>
            </span>
            <span>{t.vcpus}</span>
            <span>{t.memoryMb / 1024} {tr('GB')}</span>
            <span>{tr('{diskGb} GB', { diskGb: t.diskGb })}</span>
            <span className="truncate text-[0.72rem]">
              {iso ? (
                <span className="text-green">{iso.name}</span>
              ) : t.isoUrl ? (
                <span className="text-ink-2">{tr('Not downloaded')}</span>
              ) : (
                <span className="text-amber">{tr('Bring your own ISO')}</span>
              )}
            </span>
            <span className="flex flex-nowrap justify-end gap-[0.4rem]">
              {!iso && t.isoUrl && (
                <button type="button" onClick={() => onDownload(t)} className={iconBtn}>
                  <Download className="h-[0.8rem] w-[0.8rem]" /> {tr('ISO')}
                </button>
              )}
              <button
                type="button"
                onClick={() => onCreate(t)}
                className="h-[1.7rem] rounded-[0.3rem] bg-brand-deep px-[0.9rem] text-[0.72rem] text-white hover:bg-brand"
              >
                {tr('Create')}
              </button>
            </span>
          </li>
        );
      })}
    </TableShell>
  );
}
