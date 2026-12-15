// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Paperclip, X } from 'lucide-react';
import { useRef } from 'react';
import { t } from '@/lib/i18n';

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** The files of a feedback message: add, remove, and how much of the allowed size they take together. */
export function FeedbackAttachments({ files, onChange, maxBytes, maxFiles }: { files: File[]; onChange: (files: File[]) => void; maxBytes: number; maxFiles: number }) {
  const input = useRef<HTMLInputElement>(null);
  const total = files.reduce((sum, f) => sum + f.size, 0);
  const tooBig = total > maxBytes;
  const tooMany = files.length > maxFiles;
  return (
    <div>
      <div className="mb-[0.35rem] flex items-center justify-between gap-[0.6rem] text-[0.8rem] text-ink-2">
        <span>{t('Attachments')}</span>
        <span className={tooBig ? 'text-red' : 'text-muted'}>{t('{used} of {max}', { used: size(total), max: size(maxBytes) })}</span>
      </div>
      <div className="h-[0.25rem] overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full ${tooBig ? 'bg-red' : 'bg-brand'}`} style={{ width: `${Math.min(100, (total / maxBytes) * 100)}%` }} />
      </div>
      {files.length > 0 && (
        <ul className="mt-[0.6rem] space-y-[0.3rem]">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}-${f.lastModified}`} className="flex items-center gap-[0.6rem] rounded-[0.4rem] border border-line bg-field px-[0.7rem] py-[0.4rem] text-[0.8rem]">
              <Paperclip className="h-[0.9rem] w-[0.9rem] shrink-0 text-ink-2" />
              <span className="min-w-0 flex-1 truncate text-ink">{f.name}</span>
              <span className="shrink-0 text-muted">{size(f.size)}</span>
              <button type="button" aria-label={t('Remove {name}', { name: f.name })} onClick={() => onChange(files.filter((_, j) => j !== i))} className="shrink-0 text-ink-2 hover:text-white">
                <X className="h-[0.9rem] w-[0.9rem]" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          // The same file twice is one file.
          const added = [...(e.target.files ?? [])].filter((n) => !files.some((f) => f.name === n.name && f.size === n.size && f.lastModified === n.lastModified));
          onChange([...files, ...added]);
          e.target.value = '';
        }}
      />
      <button type="button" onClick={() => input.current?.click()} className="mt-[0.6rem] inline-flex h-[2.1rem] items-center gap-[0.5rem] rounded-[0.4rem] border border-line-strong px-[0.8rem] text-[0.8rem] text-ink hover:bg-white/5">
        <Paperclip className="h-[0.9rem] w-[0.9rem]" /> {t('Add files')}
      </button>
      {tooBig ? (
        <p role="alert" className="mt-[0.4rem] text-[0.72rem] text-red">{t('The attachments are too big together. Remove some: many mail providers take no more than {max}.', { max: size(maxBytes) })}</p>
      ) : tooMany ? (
        <p role="alert" className="mt-[0.4rem] text-[0.72rem] text-red">{t('Up to {count} files can be attached.', { count: maxFiles })}</p>
      ) : (
        <p className="mt-[0.4rem] text-[0.72rem] text-muted">{t('Screenshots, logs or anything that shows what you mean.')}</p>
      )}
    </div>
  );
}
