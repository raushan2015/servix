// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Download, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { t } from '@/lib/i18n';
import { downloadUrl } from '../../api/queries';
import { nameOf } from '../../files-format';

export function MediaDialog({ path, type, onClose }: {
  path: string;
  type: 'image' | 'video';
  onClose: () => void;
}) {
  const { activeId } = useActiveServer();
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const src = downloadUrl(path, true, activeId);
  const name = nameOf(path);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={t('Preview {name}', { name })}
      onCancel={onClose}
      closedby="any"
      className="m-auto h-[92dvh] max-h-none w-[94vw] max-w-none overflow-hidden rounded-card border border-line bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/80"
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-2">
          <h2 className="min-w-0 flex-1 truncate text-sm font-medium text-white">{name}</h2>
          <a href={downloadUrl(path, false, activeId)} aria-label={t('Download')} className="rounded p-2 hover:bg-white/10">
            <Download className="size-5" />
          </a>
          <button type="button" aria-label={t('Close preview')} onClick={onClose} className="rounded p-2 hover:bg-white/10">
            <X className="size-5" />
          </button>
        </header>
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black">
          {status === 'loading' && <p role="status" className="pointer-events-none absolute z-10 text-sm">{t('Loading…')}</p>}
          {status === 'error' ? (
            <p role="alert" className="p-4 text-center text-sm">{t('This file could not be previewed. Try downloading it instead.')}</p>
          ) : type === 'video' ? (
            // oxlint-disable-next-line jsx-a11y/media-has-caption -- User files may have embedded tracks. No separate caption source is available.
            <video src={src} controls playsInline preload="metadata" aria-label={name} onLoadedMetadata={() => setStatus('ready')} onError={() => setStatus('error')} className="h-full w-full object-contain" />
          ) : (
            <img src={src} alt={name} onLoad={() => setStatus('ready')} onError={() => setStatus('error')} className="h-full w-full object-contain" />
          )}
        </div>
      </div>
    </dialog>
  );
}
