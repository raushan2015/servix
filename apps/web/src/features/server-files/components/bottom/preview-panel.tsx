// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { fileMediaType, type FileContent, type FileStat } from '@servix/types';
import { useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { downloadUrl } from '../../api/queries';
import { MarkdownView } from '../markdown-view';
import { t } from '@/lib/i18n';

type Tab = 'file' | 'image' | 'markdown' | 'json';

function JsonPreview({ text }: { text: string }) {
  let pretty: string | null = null;
  let problem = '';
  try {
    pretty = JSON.stringify(JSON.parse(text), null, 2);
  } catch (e) {
    problem = e instanceof Error ? e.message : '';
  }
  return pretty != null ? <pre className="font-mono text-[0.68rem] leading-[1rem] text-ink">{pretty}</pre> : <p className="text-[0.76rem] text-amber">{t('Not valid JSON: {problem}', { problem })}</p>;
}

/** File / Image / Markdown / JSON preview of the selected (or edited) file — follows unsaved edits. */
export function PreviewPanel({ stat, content, onOpen }: { onOpen: (entry: FileStat) => void; stat: FileStat | null; content: FileContent | { content: string; binary: boolean } | null }) {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canDownload = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:download'));
  const media = stat && fileMediaType(stat);
  const preferred: Tab = !stat ? 'file' : media ? 'image' : stat.kind === 'Markdown' ? 'markdown' : stat.kind === 'JSON' ? 'json' : 'file';
  const [chosen, setChosen] = useState<Tab | null>(null);
  const tab = chosen ?? preferred;
  const text = content && !content.binary ? content.content : null;
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel">
      <div role="tablist" className="flex h-[2rem] shrink-0 border-b border-line px-[0.4rem]">
        {(
          [
            ['file', t('File Preview')],
            ['image', media === 'video' ? t('Video Preview') : t('Image Preview')],
            ['markdown', t('Markdown Preview')],
            ['json', t('JSON Preview')],
          ] as const
        ).map(([id, l]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setChosen(id)} className={`px-[0.5rem] text-[0.66rem] whitespace-nowrap ${tab === id ? 'bg-brand/15 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:text-white'}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-auto p-[0.7rem]">
        {!stat || stat.type !== 'file' ? (
          <p className="text-[0.76rem] text-ink-2">{t('Select a file to preview it.')}</p>
        ) : tab === 'image' ? (
          media ? (
            canDownload ? (
              <button type="button" onClick={() => onOpen(stat)} aria-label={t('Preview {name}', { name: stat.name })} className="flex h-full w-full items-center justify-center text-sm text-brand-2">
                {media === 'image' ? (
                  <img src={downloadUrl(stat.path, true, activeId)} alt={stat.name} className="max-h-full max-w-full" />
                ) : t('Play video')}
              </button>
            ) : (
              <p className="text-[0.76rem] text-ink-2">{t('Download permission required to preview.')}</p>
            )
          ) : (
            <p className="text-[0.76rem] text-ink-2">{t('Not an image.')}</p>
          )
        ) : text == null ? (
          <p className="text-[0.76rem] text-ink-2">{content?.binary ? t('Binary file.') : t('Loading…')}</p>
        ) : tab === 'markdown' ? (
          <MarkdownView text={text} />
        ) : tab === 'json' ? (
          <JsonPreview text={text} />
        ) : (
          <pre className="font-mono text-[0.68rem] leading-[1rem] whitespace-pre-wrap text-ink">{text.slice(0, 20_000)}</pre>
        )}
      </div>
    </section>
  );
}
