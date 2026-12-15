// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ImageItem } from '@servix/types';
import { Boxes, CloudDownload, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { ago, size } from '../../docker-format';
import { ImageRowMenu, type ImageAction } from '../image-row-menu';
import { t } from '@/lib/i18n';

/** Docker Images (n): compact table with search and Pull Image. */
export function ImagesCard({ items, now, onPull, onAction }: { items: ImageItem[]; now: number; onPull: () => void; onAction: (i: ImageItem, a: ImageAction) => void }) {
  const [q, setQ] = useState('');
  const list = items.filter((i) => `${i.repository}:${i.tag}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.65rem]">
      <header className="flex items-center gap-[0.6rem]">
        <Boxes className="h-[1.2rem] w-[1.2rem] text-brand-2" />
        <h2 className="text-[0.95rem] font-semibold text-white">{t('Docker Images ({length})', { length: items.length })}</h2>
        <label className="relative ml-auto h-[1.8rem] w-[7.8rem] max-lg:ml-0 max-lg:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-[0.5rem] h-[0.8rem] w-[0.8rem] -translate-y-1/2 text-ink-2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search images...')} aria-label={t('Search images')} className="h-full w-full rounded-[0.3rem] border border-line-strong bg-field pl-[1.6rem] text-[0.7rem] text-ink outline-none" />
        </label>
        <button type="button" onClick={onPull} className="flex h-[1.8rem] items-center gap-[0.35rem] rounded-[0.3rem] bg-brand-deep px-[0.7rem] text-[0.72rem] text-white hover:bg-brand">
          <Plus className="h-[0.85rem] w-[0.85rem]" /> {t('Pull Image')}
        </button>
      </header>
      <div className="mt-[0.45rem] grid grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_4rem_5.4rem_1.4rem_1.2rem] max-lg:min-w-[28rem] gap-x-[0.4rem] border-b border-line pb-[0.25rem] text-[0.64rem] text-muted uppercase">
        <span>{t('Repository')}</span>
        <span>{t('Tag')}</span>
        <span>{t('Size')}</span>
        <span>{t('Created')}</span>
        <span />
        <span />
      </div>
      <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-[0.4rem] max-lg:max-h-[19rem]">
        {list.map((i) => (
          <li key={`${i.id}-${i.repository}-${i.tag}`} className="grid h-[1.55rem] grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_4rem_5.4rem_1.4rem_1.2rem] max-lg:min-w-[28rem] items-center gap-x-[0.4rem] text-[0.72rem]">
            <span className="truncate text-white" title={i.repository}>
              {i.repository.split('/').slice(-2).join('/')}
            </span>
            <span className="truncate text-ink">{i.tag}</span>
            <span className="text-ink">{size(i.size, 0)}</span>
            <span className="text-ink-2">{ago(i.createdAt, now)}</span>
            <button type="button" aria-label={t('Pull {repository}:{tag} again', { repository: i.repository, tag: i.tag })} title={t('Pull again (update)')} disabled={i.tag === '<none>'} onClick={() => onAction(i, 'pull')} className="text-ink-2 hover:text-white disabled:opacity-30">
              <CloudDownload className="h-[0.9rem] w-[0.9rem]" />
            </button>
            <ImageRowMenu i={i} onAction={(a) => onAction(i, a)} className="flex h-[1.4rem] w-[1.2rem] items-center justify-center text-ink-2 hover:text-white" />
          </li>
        ))}
      </ul>
    </section>
  );
}
