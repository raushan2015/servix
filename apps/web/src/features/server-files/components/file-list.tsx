// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FileEntry } from '@servix/types';
import { MoreVertical } from 'lucide-react';
import { useIsPhone } from '@/lib/use-is-phone';
import { bytes, iconFor, modified } from '../files-format';
import { t } from '@/lib/i18n';

/** Folder contents (list or grid). Click selects, double-click opens; on a touch screen a second tap on the selected entry opens it. */
export function FileList({ entries, view, selected, onSelect, onOpen, loading }: { entries: FileEntry[]; view: 'list' | 'grid'; selected: string | null; onSelect: (e: FileEntry) => void; onOpen: (e: FileEntry) => void; loading: boolean }) {
  const phone = useIsPhone();
  const tap = (e: FileEntry) => {
    const dir = e.type === 'dir' || (e.type === 'symlink' && e.kind === 'Folder');
    if (selected === e.path && (phone || dir)) onOpen(e);
    else onSelect(e);
  };
  if (view === 'grid') {
    return (
      <ul className="scrollbar-thin grid min-h-0 flex-1 auto-rows-[5.6rem] grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.4rem] overflow-y-auto p-[0.5rem]">
        {entries.map((e) => {
          const [Icon, tone] = iconFor(e.kind, e.type === 'dir');
          return (
            <li key={e.path}>
              <button type="button" onClick={() => tap(e)} onDoubleClick={() => onOpen(e)} className={`flex h-full w-full flex-col items-center justify-center gap-[0.35rem] rounded-[0.4rem] p-[0.3rem] text-[0.7rem] ${selected === e.path ? 'bg-brand/20 text-white' : 'text-ink hover:bg-white/5'}`}>
                <Icon className={`h-[1.8rem] w-[1.8rem] ${tone}`} />
                <span className="w-full truncate text-center">{e.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col text-[0.76rem]">
      <div className="grid h-[1.9rem] shrink-0 grid-cols-[minmax(0,1fr)_4.3rem_5.4rem_7.6rem_1.4rem] max-lg:min-w-[28rem] items-center border-b border-line px-[0.6rem] text-[0.72rem] text-ink">
        <span>{t('Name')}</span>
        <span>{t('Size')}</span>
        <span>{t('Type')}</span>
        <span>{t('Modified')}</span>
        <span />
      </div>
      <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        {entries.map((e) => {
          const dir = e.type === 'dir' || (e.type === 'symlink' && e.kind === 'Folder');
          const [Icon, tone] = iconFor(e.kind, dir);
          return (
            <li key={e.path}>
              <button
                type="button"
                onClick={() => tap(e)}
                onDoubleClick={() => onOpen(e)}
                onKeyDown={(k) => k.key === 'Enter' && onOpen(e)}
                className={`grid h-[1.7rem] max-lg:h-[2.2rem] w-full grid-cols-[minmax(0,1fr)_4.3rem_5.4rem_7.6rem_1.4rem] max-lg:min-w-[28rem] items-center px-[0.6rem] text-left ${selected === e.path ? 'bg-brand/20' : 'hover:bg-white/[0.03]'}`}
              >
                <span className="flex min-w-0 items-center gap-[0.5rem] text-white">
                  <Icon className={`h-[0.95rem] w-[0.95rem] shrink-0 ${tone}`} />
                  <span className="truncate">{e.name}</span>
                  {e.type === 'symlink' && <span className="text-[0.62rem] text-muted">{t('link')}</span>}
                </span>
                <span className="text-ink-2">{dir ? '--' : bytes(e.size)}</span>
                <span className="truncate text-ink-2">{e.kind}</span>
                <span className="text-ink-2">{modified(e.modifiedAt)}</span>
                <MoreVertical className="h-[0.85rem] w-[0.85rem] text-ink-2" />
              </button>
            </li>
          );
        })}
        {!loading && !entries.length && <li className="py-[1.5rem] text-center text-ink-2">{t('Empty folder')}</li>}
      </ul>
    </div>
  );
}
