// Author: RAUSHAN KUMAR CHAUDHARY
import type { MountContents } from '@servix/types';
import { ChevronLeft, File, Folder, Link2 } from 'lucide-react';
import { useNow } from '@/lib/use-now';
import { bytes } from '../storage-format';
import { Panel } from './panel';
import { t } from '@/lib/i18n';

const when = (iso: string | null, now: Date | null) => {
  // Dates render on the client only (server time zone and locale differ).
  if (!iso || !now) return '—';
  const d = new Date(iso);
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit', hour12: false });
};

/** Top-level folders and files of the selected mount point; folders open in place. */
export function MountContentsCard({ mountPoint, path, data, loading, error, onOpen }: { mountPoint: string | null; path: string; data?: MountContents; loading: boolean; error?: string; onOpen: (sub: string) => void }) {
  const now = useNow();
  const th = 'pb-[0.3rem] text-left text-[0.7rem] font-normal text-ink-2';
  return (
    <Panel
      title={t('Mount Point Contents')}
      extra={
        mountPoint && (
          <span className="flex min-w-0 items-center gap-[0.3rem] text-[0.84rem] text-ink">
            {path && (
              <button type="button" aria-label={t('Up one folder')} onClick={() => onOpen(path.split('/').slice(0, -1).join('/'))} className="text-ink-2 hover:text-white">
                <ChevronLeft className="h-[0.95rem] w-[0.95rem]" />
              </button>
            )}
            <span className="truncate" title={data?.path}>
              {path ? `${mountPoint.replace(/\/$/, '')}/${path}` : mountPoint}
            </span>
          </span>
        )
      }
    >
      {!mountPoint ? (
        <p className="px-[0.85rem] text-[0.8rem] text-ink-2">{t('Select a mounted partition to see its contents.')}</p>
      ) : error ? (
        <p className="px-[0.85rem] text-[0.8rem] text-red">{error}</p>
      ) : (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-[0.85rem] pb-[0.5rem]">
          <table className="w-full table-fixed text-[0.76rem]">
            <colgroup>
              <col className="w-[1.4rem]" />
              <col />
              <col className="w-[4.4rem]" />
              <col className="w-[3.4rem]" />
              <col className="w-[7.4rem]" />
            </colgroup>
            <thead className="sticky top-0 bg-panel">
              <tr>
                <th className={th}>
                  <span className="sr-only">{t('Kind')}</span>
                </th>
                <th className={th}>{t('Name')}</th>
                <th className={th}>{t('Size')}</th>
                <th className={th}>{t('Type')}</th>
                <th className={th}>{t('Modified')}</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data && (
                <tr>
                  <td colSpan={5} className="py-[0.5rem] text-ink-2">
                    {t('Loading…')}
                  </td>
                </tr>
              )}
              {data?.entries.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-[0.5rem] text-ink-2">
                    {t('Empty folder.')}
                  </td>
                </tr>
              )}
              {data?.entries.map((e) => {
                const Icon = e.type === 'folder' ? Folder : e.type === 'link' ? Link2 : File;
                const open = e.type === 'folder' ? () => onOpen(path ? `${path}/${e.name}` : e.name) : undefined;
                return (
                  <tr key={e.name} onDoubleClick={open} className={`h-[1.25rem] ${open ? 'cursor-pointer hover:bg-white/[0.03]' : ''}`}>
                    <td>
                      <Icon className={`h-[0.85rem] w-[0.85rem] ${e.type === 'folder' ? 'fill-amber text-amber' : 'text-ink-2'}`} />
                    </td>
                    <td className="truncate text-white">
                      {open ? (
                        <button type="button" onClick={open} className="truncate hover:underline">
                          {e.name}
                        </button>
                      ) : (
                        e.name
                      )}
                    </td>
                    <td className="truncate text-ink">{e.type === 'folder' ? t('{v1}{v2} items', { v1: e.items ?? '—', v2: (e.items ?? 0) >= 10_000 ? '+' : '' }) : bytes(e.sizeBytes)}</td>
                    <td className="text-ink">{e.type === 'folder' ? t('Folder') : e.type === 'link' ? t('Link') : t('File')}</td>
                    <td className="truncate text-ink">{when(e.modifiedAt, now)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
