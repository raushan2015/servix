// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { fileMediaType, type FileStat } from '@servix/types';
import { Copy, Download, ExternalLink, FolderInput, PenLine, Share2, SquarePen, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useFileText, useVersions, downloadUrl } from '../../api/queries';
import { bytes, iconFor, modified } from '../../files-format';
import { MarkdownView } from '../markdown-view';
import { VersionsList } from './versions-list';
import { t } from '@/lib/i18n';

export type DetailAction = 'open' | 'download' | 'edit' | 'rename' | 'move' | 'copy' | 'delete' | 'share';

/** Right panel: file identity, metadata, actions, and Preview / Details / Versions. */
export function FileDetails({ stat, onAction, onClose }: { stat: FileStat; onAction: (a: DetailAction) => void; onClose: () => void }) {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canDownload = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:download'));
  const canWrite = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:write'));
  const canDelete = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:delete'));
  const [tab, setTab] = useState<'preview' | 'details' | 'versions'>('preview');
  const isFile = stat.type === 'file';
  const media = fileMediaType(stat);
  const text = useFileText(isFile && !media && stat.size < 2 * 1024 * 1024 && !/Archive|PDF/.test(stat.kind) ? stat.path : null);
  const versions = useVersions(isFile ? stat.path : null);
  const [Icon, tone] = iconFor(stat.kind, !isFile);
  const btn = 'flex h-[2rem] items-center justify-center gap-[0.35rem] rounded-[0.35rem] border border-line-strong text-[0.72rem] text-ink hover:border-brand/60 disabled:opacity-40';

  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.7rem] pt-[0.7rem] pb-[0.5rem]">
      <header className="flex items-start gap-[0.6rem]">
        <span className="flex h-[2.8rem] w-[2.6rem] items-center justify-center rounded-[0.35rem] bg-white/90">
          <Icon className={`h-[1.5rem] w-[1.5rem] ${tone === 'text-ink' ? 'text-[#1b2433]' : tone}`} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[1rem] font-semibold text-white" title={stat.path}>
            {stat.name}
          </p>
          <p className="text-[0.72rem] text-ink-2">{stat.kind === 'Folder' ? t('Folder') : t('{kind} File', { kind: stat.kind })}</p>
        </div>
        <button type="button" aria-label={t('Close details')} onClick={onClose} className="text-ink-2 hover:text-white">
          <X className="h-[1rem] w-[1rem]" />
        </button>
      </header>
      <dl className="mt-[0.6rem] grid grid-cols-[5.6rem_minmax(0,1fr)] gap-y-[0.2rem] text-[0.74rem]">
        <dt className="text-ink-2">{t('Modified:')}</dt>
        <dd className="text-ink">{modified(stat.modifiedAt)}</dd>
        <dt className="text-ink-2">{t('Permissions:')}</dt>
        <dd className="font-mono text-[0.7rem] text-ink">
          {stat.mode} ({stat.octal})
        </dd>
        <dt className="text-ink-2">{t('Owner:')}</dt>
        <dd className="text-ink">{stat.owner}</dd>
        <dt className="text-ink-2">{t('Group:')}</dt>
        <dd className="text-ink">{stat.group}</dd>
      </dl>
      <div className="mt-[0.6rem] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.35rem]">
        <button type="button" className={btn} onClick={() => onAction('open')}>
          <ExternalLink className="h-[0.8rem] w-[0.8rem]" /> {t('Open')}
        </button>
        <button type="button" className={btn} disabled={!isFile} onClick={() => onAction('download')}>
          <Download className="h-[0.8rem] w-[0.8rem]" /> {t('Download')}
        </button>
        <button type="button" className={btn} disabled={!isFile || !stat.writable || (!!media && stat.mime !== 'image/svg+xml')} onClick={() => onAction('edit')}>
          <SquarePen className="h-[0.8rem] w-[0.8rem]" /> {t('Edit')}
        </button>
        <button type="button" className={btn} disabled={!stat.writable || !canWrite} onClick={() => onAction('rename')}>
          <PenLine className="h-[0.8rem] w-[0.8rem]" /> {t('Rename')}
        </button>
        <button type="button" className={btn} disabled={!stat.writable || !canWrite} onClick={() => onAction('move')}>
          <FolderInput className="h-[0.8rem] w-[0.8rem]" /> {t('Move')}
        </button>
        <button type="button" className={btn} disabled={!canWrite} onClick={() => onAction('copy')}>
          <Copy className="h-[0.8rem] w-[0.8rem]" /> {t('Copy')}
        </button>
        <button type="button" disabled={!stat.writable || !canDelete} onClick={() => onAction('delete')} className="flex h-[2rem] items-center justify-center gap-[0.35rem] rounded-[0.35rem] border border-red/50 bg-red/15 text-[0.72rem] text-red hover:bg-red/25 disabled:opacity-40">
          <Trash2 className="h-[0.8rem] w-[0.8rem]" /> {t('Delete')}
        </button>
        <button type="button" className={`${btn} lg:col-span-2`} disabled={!isFile || !canWrite} onClick={() => onAction('share')}>
          <Share2 className="h-[0.8rem] w-[0.8rem]" /> {t('Share')}
        </button>
      </div>
      <div role="tablist" className="mt-[0.7rem] grid grid-cols-3 border-b border-line">
        {(
          [
            ['preview', 'Preview'],
            ['details', 'Details'],
            ['versions', `Versions (${versions.data?.length ?? 0})`],
          ] as const
        ).map(([id, l]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`h-[1.9rem] text-[0.72rem] ${tab === id ? 'rounded-t-[0.3rem] bg-brand/15 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:bg-white/5'}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="scrollbar-thin mt-[0.5rem] min-h-0 flex-1 overflow-y-auto">
        {tab === 'preview' &&
          (!isFile ? (
            <p className="text-[0.76rem] text-ink-2">{t('Folder — double-click to open it.')}</p>
          ) : media ? (
            canDownload ? (
              <button type="button" onClick={() => onAction('open')} aria-label={t('Preview {name}', { name: stat.name })} className="w-full text-sm text-brand-2">
                {media === 'image' ? (
                  <img src={downloadUrl(stat.path, true, activeId)} alt={stat.name} className="mx-auto max-w-full rounded-[0.3rem]" />
                ) : t('Play video')}
              </button>
            ) : (
              <p className="text-[0.76rem] text-ink-2">{t('Download permission required to preview.')}</p>
            )
          ) : text.data ? (
            text.data.binary ? (
              <p className="text-[0.76rem] text-ink-2">{t('Binary file ({v1}).', { v1: bytes(stat.size) })}</p>
            ) : stat.kind === 'Markdown' ? (
              <MarkdownView text={text.data.content} />
            ) : (
              <pre className="font-mono text-[0.66rem] leading-[1rem] whitespace-pre-wrap text-ink">{text.data.content.slice(0, 6000)}</pre>
            )
          ) : text.error ? (
            <p className="text-[0.76rem] text-amber">{text.error.message}</p>
          ) : (
            <p className="text-[0.76rem] text-ink-2">{stat.size >= 2 * 1024 * 1024 ? t('Too large to preview — download it.') : t('Loading…')}</p>
          ))}
        {tab === 'details' && (
          <dl className="grid grid-cols-[5.6rem_minmax(0,1fr)] gap-y-[0.3rem] text-[0.74rem]">
            <dt className="text-ink-2">{t('Path')}</dt>
            <dd className="font-mono text-[0.68rem] break-all text-ink">{stat.path}</dd>
            <dt className="text-ink-2">{t('Size')}</dt>
            <dd className="text-ink">{isFile ? t('{v1} ({v2} bytes)', { v1: bytes(stat.size), v2: stat.size.toLocaleString() }) : '—'}</dd>
            <dt className="text-ink-2">{t('Type')}</dt>
            <dd className="text-ink">{stat.mime}</dd>
            <dt className="text-ink-2">{t('Access')}</dt>
            <dd className="text-ink">{stat.writable ? t('Read & write') : t('Read-only folder')}</dd>
          </dl>
        )}
        {tab === 'versions' && <VersionsList path={stat.path} versions={versions.data ?? []} />}
      </div>
    </section>
  );
}
