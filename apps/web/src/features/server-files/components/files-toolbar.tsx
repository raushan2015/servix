// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronDown, Copy, Download, FilePlus, FolderInput, FolderPlus, LayoutGrid, List, MoreHorizontal, PenLine, Search, Share2, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { t } from '@/lib/i18n';

export type ToolAction = 'upload' | 'folder' | 'file' | 'download' | 'copy' | 'move' | 'delete' | 'rename' | 'share' | 'versions' | 'terminal';

/** Upload · New Folder · New File · Download · Copy · Move · Delete · Rename · More, view toggle, folder search. */
export function FilesToolbar({ hasSelection, isFile, view, onView, q, onQ, onAction }: { hasSelection: boolean; isFile: boolean; view: 'list' | 'grid'; onView: (v: 'list' | 'grid') => void; q: string; onQ: (q: string) => void; onAction: (a: ToolAction) => void }) {
  const [more, setMore] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!more) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setMore(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [more]);
  const btn = 'flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.35rem] border border-line-strong bg-panel px-[0.8rem] text-[0.78rem] text-ink hover:border-brand/60 disabled:opacity-40';
  return (
    <div className="flex items-center gap-[0.5rem]">
      <button type="button" onClick={() => onAction('upload')} className="flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.35rem] bg-brand-deep px-[0.9rem] text-[0.8rem] font-medium text-white hover:bg-brand">
        <Upload className="h-[0.95rem] w-[0.95rem]" /> {t('Upload')}
      </button>
      <button type="button" onClick={() => onAction('folder')} className={btn}>
        <FolderPlus className="h-[0.95rem] w-[0.95rem]" /> {t('New Folder')}
      </button>
      <button type="button" onClick={() => onAction('file')} className={btn}>
        <FilePlus className="h-[0.95rem] w-[0.95rem]" /> {t('New File')} <ChevronDown className="h-[0.8rem] w-[0.8rem]" />
      </button>
      <button type="button" disabled={!isFile} onClick={() => onAction('download')} className={btn}>
        <Download className="h-[0.95rem] w-[0.95rem]" /> {t('Download')}
      </button>
      <button type="button" disabled={!hasSelection} onClick={() => onAction('copy')} className={btn}>
        <Copy className="h-[0.95rem] w-[0.95rem]" /> {t('Copy')}
      </button>
      <button type="button" disabled={!hasSelection} onClick={() => onAction('move')} className={btn}>
        <FolderInput className="h-[0.95rem] w-[0.95rem]" /> {t('Move')}
      </button>
      <button type="button" disabled={!hasSelection} onClick={() => onAction('delete')} className="flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.35rem] border border-red/50 bg-red/15 px-[0.8rem] text-[0.78rem] text-red hover:bg-red/25 disabled:opacity-40">
        <Trash2 className="h-[0.95rem] w-[0.95rem]" /> {t('Delete')}
      </button>
      <button type="button" disabled={!hasSelection} onClick={() => onAction('rename')} className={btn}>
        <PenLine className="h-[0.95rem] w-[0.95rem]" /> {t('Rename')}
      </button>
      <div ref={ref} className="relative">
        <button type="button" aria-label={t('More')} aria-expanded={more} onClick={() => setMore((m) => !m)} className={btn}>
          <MoreHorizontal className="h-[0.95rem] w-[0.95rem]" />
        </button>
        {more && (
          <div role="menu" className="absolute top-[2.4rem] left-0 z-40 w-[11rem] rounded-[0.45rem] border border-line-strong bg-[#0a1a30] p-[0.25rem] shadow-2xl shadow-black/60">
            {(
              [
                ['share', 'Share link…', Share2, isFile],
                ['versions', 'Versions', Copy, isFile],
                ['terminal', 'Terminal here', Upload, true],
              ] as const
            ).map(([a, l, , enabled]) => (
              <button key={a} type="button" role="menuitem" disabled={!enabled} onClick={() => (setMore(false), onAction(a))} className="flex w-full rounded-[0.3rem] px-[0.6rem] py-[0.4rem] text-left text-[0.78rem] text-ink hover:bg-white/5 disabled:opacity-40">
                {l}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="ml-auto flex gap-[0.4rem]">
        {(['list', 'grid'] as const).map((v) => (
          <button key={v} type="button" aria-label={t('{v} view', { v })} aria-pressed={view === v} onClick={() => onView(v)} className={`flex h-[2.1rem] w-[2.3rem] items-center justify-center rounded-[0.35rem] border ${view === v ? 'border-brand bg-brand/15 text-white' : 'border-line-strong text-ink-2'}`}>
            {v === 'list' ? <List className="h-[1rem] w-[1rem]" /> : <LayoutGrid className="h-[1rem] w-[1rem]" />}
          </button>
        ))}
      </div>
      <label className="relative ml-[0.9rem] h-[2.1rem] w-[16.3rem] max-lg:max-w-full">
        <Search className="pointer-events-none absolute top-1/2 left-[0.7rem] h-[0.95rem] w-[0.95rem] -translate-y-1/2 text-ink-2" />
        <input value={q} onChange={(e) => onQ(e.target.value)} placeholder={t('Search in this folder...')} aria-label={t('Search in this folder')} className="h-full w-full rounded-[0.35rem] border border-line-strong bg-panel pl-[2.2rem] text-[0.78rem] text-ink outline-none placeholder:text-muted focus:border-brand" />
      </label>
    </div>
  );
}
