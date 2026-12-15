// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StorageInfo } from '@servix/types';
import { ChevronDown, FolderOpen, Server } from 'lucide-react';
import { useServers } from '@/features/server/api/queries';
import { bytes } from '../files-format';
import { t } from '@/lib/i18n';

/** Title, server picker, online state and storage of the current folder's filesystem. */
export function FilesHeader({ path, storage }: { path: string; storage?: StorageInfo }) {
  const servers = useServers();
  const s = servers.data?.[0];
  const pct = storage ? Math.round((storage.used / storage.total) * 100) : 0;
  return (
    <div className="flex items-center gap-[1rem]">
      <FolderOpen className="h-[3.1rem] w-[3.1rem] fill-brand/40 text-brand-2" />
      <div className="mr-auto">
        <h1 className="text-[1.95rem] leading-[2.2rem] font-bold text-white">{t('Files')}</h1>
        <p className="text-[0.86rem] text-ink-2">{t('Manage your server files, folders, and directories. Edit, upload, download, and organize files.')}</p>
      </div>
      <div className="flex h-[3rem] w-[12rem] max-lg:max-w-full items-center gap-[0.7rem] rounded-card border border-line-strong bg-panel px-[0.7rem]">
        <Server className="h-[1.3rem] w-[1.3rem] text-brand-2" />
        <span className="min-w-0 flex-1 leading-[1rem]">
          <span className="block truncate text-[0.82rem] font-medium text-white">{s?.name ?? '—'}</span>
          <span className="block truncate text-[0.7rem] text-ink-2">{path}</span>
        </span>
        <ChevronDown className="h-[0.9rem] w-[0.9rem] text-ink-2" />
      </div>
      <span className={`flex h-[3rem] items-center gap-[0.5rem] rounded-card border px-[1rem] text-[1rem] font-medium ${s?.online ? 'border-green/30 bg-green/10 text-green' : 'border-red/30 bg-red/10 text-red'}`}>
        <span className={`h-[0.75rem] w-[0.75rem] rounded-full ${s?.online ? 'bg-green' : 'bg-red'}`} /> {s?.online ? t('Online') : t('Offline')}
      </span>
      <div className="w-[16.3rem] max-lg:max-w-full rounded-card border border-line bg-panel px-[0.8rem] py-[0.5rem]" title={storage ? t('{mount} filesystem', { mount: storage.mount }) : undefined}>
        <p className="text-[0.7rem] text-ink-2">{t('Storage Usage')}</p>
        <p className="text-[1rem] text-white">{storage ? `${bytes(storage.used)} / ${bytes(storage.total)} (${pct}%)` : '—'}</p>
        <span className="mt-[0.3rem] block h-[0.4rem] rounded-full bg-[#1d2f4a]">
          <span className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
        </span>
      </div>
    </div>
  );
}
