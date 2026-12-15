// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatAttachment } from '@servix/types';
import { Download, Expand, File as FileIcon, FileArchive, FileCode, FileSpreadsheet, FileText, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { t } from '@/lib/i18n';

const PREVIEWABLE_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp']);

export function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function isPreviewableImageMime(mimeType: string): boolean {
  return PREVIEWABLE_IMAGE_MIMES.has(mimeType.toLowerCase());
}

function fileIcon(att: ChatAttachment) {
  const name = att.name.toLowerCase();
  if (/\.(zip|tar|gz|tgz|xz|7z|rar)$/.test(name)) return FileArchive;
  if (/\.(csv|tsv|xlsx|xls)$/.test(name)) return FileSpreadsheet;
  if (/\.(ts|tsx|js|mjs|cjs|py|sh|bash|json|yml|yaml|toml|xml|sql|conf|ini|css|html)$/.test(name)) return FileCode;
  if (/\.(md|txt|log|pdf|doc|docx)$/.test(name) || att.mimeType === 'application/pdf') return FileText;
  return FileIcon;
}

function OriginBadge({ origin }: { origin: ChatAttachment['origin'] }) {
  if (origin === 'modified') {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full border border-amber/40 bg-amber/15 px-[0.45rem] py-[0.08rem] text-[0.66rem] font-medium text-amber">
        {t('Modified')}
      </span>
    );
  }
  if (origin === 'created') {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full border border-green/40 bg-green/15 px-[0.45rem] py-[0.08rem] text-[0.66rem] font-medium text-green">
        {t('Generated')}
      </span>
    );
  }
  return null;
}

/** Displays uploaded user attachments or assistant modified/generated deliverables with inline image preview and 1-click download. */
export function ChatAttachments({ chatId, attachments, sender }: { chatId: string; attachments: ChatAttachment[]; sender: 'user' | 'assistant' }) {
  const { isRemote } = useActiveServer();
  const [lightbox, setLightbox] = useState<ChatAttachment | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  if (!attachments.length) return null;

  const images = attachments.filter((a) => isPreviewableImageMime(a.mimeType));
  const files = attachments.filter((a) => !isPreviewableImageMime(a.mimeType));
  const urlFor = (id: string, inline = false) => `/api/v1/chats/${chatId}/attachments/${id}${inline ? '?inline=1' : ''}`;

  return (
    <div className={sender === 'assistant' ? 'mt-[0.65rem] border-t border-line pt-[0.6rem]' : 'mt-[0.45rem]'}>
      {sender === 'assistant' && (
        <p className="mb-[0.45rem] text-[0.72rem] font-medium text-ink-2">
          {t('Modified & generated files')} ({attachments.length})
        </p>
      )}
      {images.length > 0 && (
        <div className={`grid gap-[0.55rem] ${images.length === 1 ? 'max-w-[20rem] grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
          {images.map((att) => (
            <div key={att.id} className="overflow-hidden rounded-[0.5rem] border border-line bg-[#04101f]">
              {!isRemote && (
                <button
                  type="button"
                  onClick={() => setLightbox(att)}
                  aria-label={t('Preview {name}', { name: att.name })}
                  className="group relative block w-full overflow-hidden bg-[#020a14]"
                >
                  {/* Authenticated image fetched via same-origin API cookie proxy */}
                  <img src={urlFor(att.id, true)} alt={att.name} loading="lazy" className="max-h-[14rem] w-full object-contain" />
                  <span className="absolute right-[0.4rem] bottom-[0.4rem] flex h-[1.7rem] w-[1.7rem] items-center justify-center rounded-[0.35rem] bg-[#041020]/80 text-ink opacity-0 transition-opacity group-hover:opacity-100">
                    <Expand className="h-[0.85rem] w-[0.85rem]" />
                  </span>
                </button>
              )}
              <div className="flex items-center gap-[0.45rem] border-t border-line px-[0.6rem] py-[0.4rem] text-[0.74rem]">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-[0.35rem]">
                    <span className="truncate font-medium text-ink" title={att.relPath}>
                      {att.name}
                    </span>
                    <OriginBadge origin={att.origin} />
                  </div>
                  <span className="text-[0.68rem] text-muted">{formatAttachmentSize(att.size)}</span>
                </div>
                {isRemote ? (
                  <span className="shrink-0 text-[0.68rem] text-muted">{t('Remote download unavailable')}</span>
                ) : (
                  <a
                    href={urlFor(att.id, false)}
                    download={att.name}
                    className="inline-flex h-[1.8rem] shrink-0 items-center gap-[0.3rem] rounded-[0.35rem] border border-line-strong bg-[#0a1a30] px-[0.55rem] text-[0.72rem] font-medium text-ink hover:border-brand/60 hover:text-white"
                  >
                    <Download className="h-[0.78rem] w-[0.78rem]" />
                    <span>{t('Download')}</span>
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {files.length > 0 && (
        <div className={`${images.length > 0 ? 'mt-[0.5rem]' : ''} flex flex-wrap gap-[0.45rem]`}>
          {files.map((att) => {
            const Icon = fileIcon(att);
            return (
              <div key={att.id} className="flex max-w-full min-w-[14rem] items-center gap-[0.55rem] rounded-[0.45rem] border border-line bg-[#04101f] px-[0.65rem] py-[0.45rem] text-[0.78rem]">
                <span className="flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-[0.35rem] bg-[#0a1a30] text-brand-2">
                  <Icon className="h-[1rem] w-[1rem]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-[0.35rem]">
                    <span className="truncate font-medium text-ink" title={att.relPath}>
                      {att.name}
                    </span>
                    <OriginBadge origin={att.origin} />
                  </div>
                  <span className="block text-[0.68rem] text-muted">{formatAttachmentSize(att.size)}</span>
                </div>
                {isRemote ? (
                  <span className="shrink-0 text-[0.68rem] text-muted">{t('Remote download unavailable')}</span>
                ) : (
                  <a
                    href={urlFor(att.id, false)}
                    download={att.name}
                    className="inline-flex h-[1.85rem] shrink-0 items-center gap-[0.3rem] rounded-[0.35rem] border border-line-strong bg-[#0a1a30] px-[0.6rem] text-[0.72rem] font-medium text-ink hover:border-brand/60 hover:text-white"
                  >
                    <Download className="h-[0.8rem] w-[0.8rem]" />
                    <span>{t('Download')}</span>
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.name}
          className="fixed inset-0 z-50 flex items-center justify-center p-[1.2rem]"
        >
          <button
            type="button"
            aria-label={t('Close preview')}
            onClick={() => setLightbox(null)}
            className="fixed inset-0 bg-black/80"
          />
          <div className="relative z-10 flex max-h-[90vh] max-w-[90vw] flex-col overflow-hidden rounded-card border border-line-strong bg-[#041020]">
            <div className="flex items-center justify-between gap-[0.8rem] border-b border-line px-[0.9rem] py-[0.65rem]">
              <div className="flex min-w-0 items-center gap-[0.5rem]">
                <span className="truncate text-[0.88rem] font-semibold text-white">{lightbox.name}</span>
                <OriginBadge origin={lightbox.origin} />
                <span className="shrink-0 text-[0.75rem] text-ink-2">{formatAttachmentSize(lightbox.size)}</span>
              </div>
              <div className="flex shrink-0 items-center gap-[0.45rem]">
                <a
                  href={urlFor(lightbox.id, false)}
                  download={lightbox.name}
                  className="inline-flex h-[2rem] items-center gap-[0.35rem] rounded-[0.4rem] bg-brand-deep px-[0.75rem] text-[0.78rem] font-medium text-white hover:bg-brand"
                >
                  <Download className="h-[0.85rem] w-[0.85rem]" /> {t('Download')}
                </a>
                <button
                  type="button"
                  aria-label={t('Close preview')}
                  onClick={() => setLightbox(null)}
                  className="flex h-[2rem] w-[2rem] items-center justify-center rounded-[0.4rem] border border-line text-ink-2 hover:text-white"
                >
                  <X className="h-[1rem] w-[1rem]" />
                </button>
              </div>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#020a14] p-[0.75rem]">
              <img src={urlFor(lightbox.id, true)} alt={lightbox.name} className="max-h-[75vh] max-w-full object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
