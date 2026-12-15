// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, File, Folder, FolderOpen, HardDrive } from 'lucide-react';
import type { FileContent, FileEntry, FileRoot } from '@servix/types';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { t } from '@/lib/i18n';

/** A light real file browser over the same /server/files API the Files page uses. */
export function FileManagerTab({ onRun }: { onRun: (command: string) => void }) {
  const { activeId } = useActiveServer();
  const [rootPath, setRootPath] = useState<string | null>(null);
  /** Folder below the root, relative ('' = the root itself). */
  const [dir, setDir] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  const { data: roots } = useQuery({
    queryKey: qk.scoped(activeId, ['server', 'files', 'roots']),
    queryFn: () => serverAwareApi<FileRoot[]>(activeId, '/server/files/roots'),
    staleTime: 60_000,
  });
  const root = (roots ?? []).find((r) => r.path === rootPath) ?? (roots ?? [])[0];
  /** Absolute host path of a path relative to the current root (the API addresses files by absolute path). */
  const abs = (rel: string) => (rel ? `${root?.path.replace(/\/$/, '')}/${rel}` : (root?.path ?? ''));

  const { data: entries } = useQuery({
    queryKey: qk.scoped(activeId, ['server', 'files', 'list', abs(dir ?? '')]),
    queryFn: () => serverAwareApi<FileEntry[]>(activeId, `/server/files/list?path=${encodeURIComponent(abs(dir ?? ''))}`),
    enabled: !!root,
    refetchInterval: 15_000,
  });

  const { data: fileText } = useQuery({
    queryKey: qk.scoped(activeId, ['server', 'files', 'text', abs(selectedFile ?? '')]),
    queryFn: () => serverAwareApi<FileContent>(activeId, `/server/files/read?path=${encodeURIComponent(abs(selectedFile!))}`),
    enabled: !!root && !!selectedFile,
    staleTime: Infinity,
    retry: false,
  });

  const path = (name: string) => (dir ? `${dir}/${name}` : name);
  const up = () => {
    if (!dir) return;
    const parent = dir.split('/').slice(0, -1).join('/');
    setDir(parent || null);
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[14rem_minmax(0,1fr)_minmax(0,1fr)] gap-[0.8rem]">
      <div className="rounded-lg border border-line bg-panel/40 p-3">
        <div className="mb-2 flex items-center gap-2 text-xs text-ink-2">
          <HardDrive className="h-3.5 w-3.5" /> {t('Roots')}
        </div>
        <div className="space-y-1">
          {(roots ?? []).map((r) => (
            <button
              key={r.path}
              onClick={() => {
                setRootPath(r.path);
                setDir(null);
                setSelectedFile(null);
              }}
              className={`w-full truncate rounded px-2 py-1.5 text-left text-xs ${root?.path === r.path ? 'bg-brand/10 text-white' : 'text-ink-2 hover:bg-white/5'}`}
              title={r.path}
            >
              {r.path}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-col rounded-lg border border-line bg-panel/40 p-3">
        <div className="mb-2 flex items-center gap-2 text-xs">
          <button disabled={!dir} onClick={up} className="rounded border border-line px-1.5 py-0.5 text-ink-2 disabled:opacity-40">
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="truncate font-mono text-[0.7rem] text-white">{root ? abs(dir ?? '') : '…'}</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {(entries ?? []).map((e) => (
            <button
              key={e.name}
              onClick={() => (e.type === 'dir' ? setDir(path(e.name)) : setSelectedFile(path(e.name)))}
              className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-white/5 ${selectedFile === path(e.name) ? 'bg-brand/10' : ''}`}
            >
              {e.type === 'dir' ? <Folder className="h-3.5 w-3.5 text-amber-400" /> : <File className="h-3.5 w-3.5 text-ink-2" />}
              <span className="truncate text-white">{e.name}</span>
            </button>
          ))}
          {!entries?.length && <p className="p-3 text-center text-xs text-ink-2">{t('Empty folder.')}</p>}
        </div>
      </div>

      <div className="flex min-h-0 flex-col rounded-lg border border-line bg-panel/40 p-3">
        <div className="mb-2 flex items-center gap-2 text-xs text-ink-2">
          <FolderOpen className="h-3.5 w-3.5" /> {selectedFile ?? t('Select a file to view')}
        </div>
        <div className="min-h-0 flex-1 overflow-auto rounded border border-line bg-black/30 p-2">
          {selectedFile ? (
            <pre className="h-full font-mono text-[0.68rem] whitespace-pre-wrap text-ink">{fileText ? (fileText.binary ? 'Binary file — not shown.' : fileText.content) : 'Reading…'}</pre>
          ) : (
            <p className="p-3 text-center text-xs text-ink-2">{t('Click a file on the left to view its content (read-only).')}</p>
          )}
        </div>
        {selectedFile && (
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => onRun(`cat "${abs(selectedFile)}" | head -100`)}
              className="flex-1 rounded border border-line bg-brand/10 px-2 py-1 text-xs text-brand hover:bg-brand/20"
            >
              {t('Open in terminal (head -100)')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
